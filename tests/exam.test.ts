import { and, eq } from 'drizzle-orm';
import { beforeAll, expect, test } from 'vitest';
import { answers, getDb, parts, questions, sessions, tests, writings, aiJobs, type Db } from '@/db';
import { saveExam, startExam, submitExam } from '@/server/exam';

let db: Db;
beforeAll(async () => {
  process.env.DATABASE_URL = 'pglite:memory://';
  db = await getDb();
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
  await db.insert(tests).values({ id: 't', title: 'T', kind: 'exam', position: 1, reserved: true, writing: { part1: { n: '1', genre: 'essay', prompt: 'P1' }, part2: [{ n: '2', genre: 'report', prompt: 'P2' }], samples: [] } as never });
  await db.insert(parts).values({ id: 't-rue-2', testId: 't', paper: 'rue', number: 2, type: 'open-cloze', body: { text: 'x' } });
  await db.insert(questions).values([1, 2].map((n) => ({ id: `t-rue-2-${n}`, partId: 't-rue-2', position: n, topics: ['linkers' as const], data: { n: String(n), answers: ['but'], topics: ['linkers' as const], explanation: 'x' } })));
}, 30_000);
const row = async (id: string) => (await db.select().from(sessions).where(eq(sessions.id, id)))[0]!;
const endedAgo = (id: string, ms: number) => db.update(sessions).set({ endsAt: new Date(Date.now() - ms) }).where(eq(sessions.id, id));

test('work sent after the time limit is refused, the last saved state is marked', async () => {
  const id = await startExam('t', 'rue');
  expect(await startExam('t', 'rue')).toBe(id);
  expect(await saveExam(id, { values: { 't-rue-2-1': 'but' } })).toBe(true);
  await endedAgo(id, 60_000);
  expect(await saveExam(id, { values: { 't-rue-2-1': 'but', 't-rue-2-2': 'but' } })).toBe(false);
  await submitExam(id, { values: { 't-rue-2-1': 'but', 't-rue-2-2': 'but' } });
  const s = await row(id);
  expect(s.result).toMatchObject({ score: 1, max: 2 });
  expect(s.submittedAt).toEqual(s.endsAt);
  expect((await db.select().from(tests))[0]!.reserved).toBe(false);
});
test('the automatic submission at the end of the time is accepted, once', async () => {
  const id = await startExam('t', 'rue');
  await endedAgo(id, 2_000);
  const all = { values: { 't-rue-2-1': 'but', 't-rue-2-2': 'but' } };
  await Promise.all([submitExam(id, all), submitExam(id, all)]);
  await submitExam(id, { values: {} });
  expect((await row(id)).result).toMatchObject({ score: 2, max: 2 });
  expect((await db.select().from(answers).where(eq(answers.sessionId, id))).length).toBe(2);
});
test('a paper that was closed but not marked is marked later', async () => {
  const id = await startExam('t', 'rue');
  await db.update(sessions).set({ submittedAt: new Date(), state: { values: { 't-rue-2-1': 'but' } } }).where(eq(sessions.id, id));
  await submitExam(id);
  expect((await row(id)).result).toMatchObject({ score: 1, max: 2 });
});
test('writing: both texts are handed in once and queued for marking', async () => {
  const id = await startExam('t', 'writing');
  await submitExam(id, { values: {}, writing: { part1: 'One', part2: 'Two', choice: '2' } });
  await submitExam(id);
  expect((await db.select().from(writings).where(eq(writings.sessionId, id))).map((w) => w.genre).sort()).toEqual(['essay', 'report']);
  expect((await db.select().from(aiJobs).where(and(eq(aiJobs.status, 'queued')))).length).toBe(4);
});
