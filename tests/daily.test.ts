import { beforeAll, describe, expect, it, test, vi } from 'vitest';
import { answers, getDb, parts, questions, sessions, tests, type Db } from '@/db';
import type { PartType } from '../src/lib/content-schema';
import { pickExercises, secondsPer, type Candidate } from '../src/lib/daily';
import { createPractice, finishPractice } from '@/server/practice';

const COUNT = { 'mc-cloze': 8, 'open-cloze': 8, 'word-formation': 8, transformation: 6, 'reading-mc': 6, 'cross-text': 4, 'gapped-text': 6, 'multiple-matching': 10 } as const;
const exercise = (id: string, type: keyof typeof COUNT, daysAgo?: number): Candidate => ({
  id, type, questions: Array.from({ length: COUNT[type] }, (_, i) => `${id}-${i}`), answered: daysAgo === undefined ? 0 : COUNT[type], lastAt: daysAgo === undefined ? null : new Date(Date.now() - daysAgo * 86_400_000),
});
const all = (name: string, daysAgo?: number) => (Object.keys(COUNT) as (keyof typeof COUNT)[]).map((t) => exercise(`${name}-${t}`, t, daysAgo));
const minutes = (list: Candidate[]) => list.reduce((a, c) => a + c.questions.length * secondsPer(c.type, {}), 0) / 60;

describe('daily session', () => {
  it('lasts about 15 minutes, with different types of exercise and one text to read', () => {
    const picked = pickExercises([...all('a'), ...all('b')], {});
    expect(minutes(picked)).toBeGreaterThan(12.5); expect(minutes(picked)).toBeLessThan(19);
    expect(new Set(picked.map((c) => c.type)).size).toBe(picked.length);
    expect(picked.filter((c) => ['reading-mc', 'cross-text', 'gapped-text', 'multiple-matching'].includes(c.type)).length).toBe(1);
  });
  it('has two different exercises even when the reviews fill the time', () => {
    const picked = pickExercises(all('a'), {}, 15 * 60);
    expect(picked.length).toBe(2); expect(picked[0]!.type).not.toBe(picked[1]!.type);
  });
  it('gives more to a fast learner', () => {
    const fast = Object.fromEntries((Object.keys(COUNT) as PartType[]).map((t) => [t, { answers: 100, seconds: 1000 }]));
    expect(pickExercises(all('a'), fast).length).toBeGreaterThan(pickExercises(all('a'), {}).length);
  });
  it('starts with new exercises, then repeats the oldest', () => {
    expect(pickExercises([...all('old', 3), ...all('new')], {}).every((c) => c.id.startsWith('new'))).toBe(true);
    const again = pickExercises([...all('recent', 2), ...all('older', 30)], {});
    expect(again.length).toBeGreaterThanOrEqual(2); expect(again.every((c) => c.id.startsWith('older'))).toBe(true);
  });
});

describe('daily session in the database', () => {
  let db: Db;
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', 'pglite:memory://');
    db = await getDb();
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    await migrate(db as never, { migrationsFolder: 'drizzle' });
    await db.insert(tests).values([{ id: 'x', title: 'X', kind: 'extra', position: 1 }, { id: 'r', title: 'R', kind: 'exam', position: 0, reserved: true }]);
    for (const t of ['x', 'r']) for (const c of all(t)) {
      await db.insert(parts).values({ id: c.id, testId: t, paper: 'rue', number: 1, type: c.type, body: {} });
      await db.insert(questions).values(c.questions.map((id, i) => ({ id, partId: c.id, position: i, topics: ['linkers' as const], data: { n: String(i), answers: ['a'], topics: ['linkers' as const], explanation: '-' } })));
    }
  }, 30_000);
  const partsOf = async (id: string) => {
    const s = (await db.select().from(sessions)).find((x) => x.id === id)!;
    return [...new Set(s.questionIds.map((q) => q.replace(/-\d+$/, '')))];
  };
  test('takes whole exercises, never from a reserved mock exam, and can be resumed', async () => {
    const id = (await createPractice({ kind: 'daily' }))!, first = await partsOf(id);
    expect(first.length).toBeGreaterThanOrEqual(2);
    expect(first.every((p) => p.startsWith('x-'))).toBe(true);
    expect(await createPractice({ kind: 'daily' })).toBe(id);
    const s = (await db.select().from(sessions))[0]!;
    await db.insert(answers).values(s.questionIds.map((questionId) => ({ sessionId: id, questionId, value: 'a', score: 1, max: 1, correct: true, guessed: false, timeMs: 10_000 })));
    await finishPractice(id);
    const second = await partsOf((await createPractice({ kind: 'daily' }))!);
    expect(second.length).toBeGreaterThanOrEqual(2);
    expect(second.some((p) => first.includes(p))).toBe(false);
  });
});
