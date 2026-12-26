import 'server-only';
import { and, asc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { aiJobs, answers, getDb, parts, questions, sessions, tests, writings } from '@/db';
import { scoreAnswer } from '@/lib/scoring';
import { toScale } from '@/lib/scale';
import { PAPER_MINUTES, PAPER_NAME, type ExamPaper, type SessionResult, type SessionState } from '@/lib/session';
import { check, loadParts } from './content';
import { scheduleReview } from './practice';

const GRACE = 45_000;
const EMPTY: SessionState = { values: {} };

export async function papersOf(testId: string): Promise<ExamPaper[]> {
  const db = await getDb();
  const [t] = await db.select({ writing: sql<boolean>`${tests.writing} is not null` }).from(tests).where(eq(tests.id, testId));
  const rows = await db.selectDistinct({ paper: parts.paper }).from(parts).where(eq(parts.testId, testId));
  const has = (p: string) => rows.some((r) => r.paper === p);
  return [...(has('rue') ? ['rue' as const] : []), ...(t?.writing ? ['writing' as const] : []), ...(has('listening') ? ['listening' as const] : [])];
}

export async function startExam(testId: string, paper: ExamPaper, groupId?: string): Promise<string> {
  const db = await getDb();
  if (!(await papersOf(testId)).includes(paper)) throw new Error('This paper does not exist');
  const [open] = await db.select().from(sessions).where(and(eq(sessions.mode, 'exam'), eq(sessions.testId, testId), eq(sessions.paper, paper), isNull(sessions.submittedAt)));
  if (open) return open.id;
  const [t] = await db.select({ title: tests.title }).from(tests).where(eq(tests.id, testId));
  const ids = paper === 'writing' ? [] : (await db.select({ id: questions.id }).from(questions).innerJoin(parts, eq(parts.id, questions.partId))
    .where(and(eq(parts.testId, testId), eq(parts.paper, paper))).orderBy(asc(parts.number), asc(questions.position))).map((q) => q.id);
  // The recordings set the pace of the Listening paper: the limit only closes a forgotten test.
  const minutes = paper === 'listening' ? 90 : PAPER_MINUTES[paper];
  const now = new Date();
  const [row] = await db.insert(sessions).values({
    mode: 'exam', testId, paper, groupId: groupId ?? null, title: `${t!.title} · ${PAPER_NAME[paper]}`, questionIds: ids,
    state: paper === 'writing' ? { ...EMPTY, writing: { part1: '', part2: '', choice: '' } } : EMPTY, startedAt: now, endsAt: new Date(now.getTime() + minutes * 60_000),
  }).returning({ id: sessions.id });
  return row!.id;
}

/** Keeps the work in progress. Refused once the time is over. */
export async function saveExam(id: string, state: SessionState): Promise<boolean> {
  const db = await getDb();
  const saved = await db.update(sessions).set({ state })
    .where(and(eq(sessions.id, id), eq(sessions.mode, 'exam'), isNull(sessions.submittedAt), sql`${sessions.endsAt} > ${new Date(Date.now() - GRACE)}`)).returning({ id: sessions.id });
  return saved.length > 0;
}

export async function submitExam(id: string, state?: SessionState): Promise<void> {
  if (state) await saveExam(id, state);
  const db = await getDb();
  // Whoever closes the session marks it: a second submission does nothing.
  const [closed] = await db.update(sessions).set({ submittedAt: sql`least(now(), ${sessions.endsAt})` }).where(and(eq(sessions.id, id), eq(sessions.mode, 'exam'), isNull(sessions.submittedAt))).returning();
  // Closed but not marked: an earlier request stopped half-way. Marking can be repeated safely.
  const s = closed ?? (await db.select().from(sessions).where(and(eq(sessions.id, id), eq(sessions.mode, 'exam'), ne(sessions.paper, 'writing'), isNull(sessions.result))))[0];
  if (!s) return;

  if (s.paper === 'writing') {
    const [t] = await db.select({ writing: tests.writing }).from(tests).where(eq(tests.id, s.testId!));
    const w = s.state.writing ?? { part1: '', part2: '', choice: '' };
    const chosen = t!.writing!.part2.find((x) => x.n === w.choice);
    const texts = [{ task: t!.writing!.part1, text: w.part1 }, ...(chosen ? [{ task: chosen, text: w.part2 }] : [])].filter((x) => x.text.trim());
    if (texts.length) {
      const rows = await db.insert(writings).values(texts.map(({ task, text }) => ({ sessionId: id, testId: s.testId, taskN: task.n, genre: task.genre, prompt: taskText(task), text }))).returning({ id: writings.id });
      await db.insert(aiJobs).values(rows.flatMap((r) => [{ kind: 'writing-marks' as const, target: r.id }, { kind: 'writing-errors' as const, target: r.id }]));
    }
  } else {
    const loaded = await loadParts(s.questionIds);
    const totals = { reading: [0, 0], useOfEnglish: [0, 0], listening: [0, 0] };
    const rows = loaded.flatMap((p) => p.questions.map((q) => {
      const value = s.state.values[q.id] ?? '';
      const r = check(p, q.id, value, { guessed: s.state.guessed?.[q.id] });
      const key = scalePaper(p.row);
      totals[key][0]! += r.score; totals[key][1]! += r.max;
      const first = s.state.first?.[q.id];
      return {
        sessionId: id, questionId: q.id, value, score: r.score, max: r.max, correct: r.correct, guessed: r.guessed, timeMs: Math.round(s.state.times?.[q.id] ?? 0),
        changedFromRight: !r.correct && first !== undefined && first !== value && scoreAnswer(p.row.type, q.data, first).correct,
      };
    }));
    const papers: SessionResult['papers'] = {};
    for (const [k, [score, max]] of Object.entries(totals) as [keyof typeof totals, [number, number]][]) if (max) papers[k] = { score, max, scale: toScale(k, score) };
    await db.insert(answers).values(rows).onConflictDoNothing();
    await scheduleReview(rows.map((r) => ({ id: r.questionId, correct: r.correct, guessed: r.guessed })));
    await db.update(sessions).set({ result: { score: rows.reduce((a, r) => a + r.score, 0), max: rows.reduce((a, r) => a + r.max, 0), papers } }).where(eq(sessions.id, id));
  }

  // Once every marked paper has been taken, the test is open for practice.
  const taken = (await db.selectDistinct({ paper: sessions.paper }).from(sessions).where(and(eq(sessions.testId, s.testId!), eq(sessions.mode, 'exam'), isNotNull(sessions.submittedAt)))).map((r) => r.paper);
  if ((await papersOf(s.testId!)).filter((p) => p !== 'writing').every((p) => taken.includes(p))) await db.update(tests).set({ reserved: false }).where(eq(tests.id, s.testId!));
}

/** After an answer has been accepted by hand. */
export async function recomputeResult(id: string): Promise<void> {
  const db = await getDb();
  const rows = await db.select({ score: answers.score, max: answers.max, paper: parts.paper, number: parts.number }).from(answers)
    .innerJoin(sessions, and(eq(sessions.id, answers.sessionId), eq(sessions.mode, 'exam'))).innerJoin(questions, eq(questions.id, answers.questionId)).innerJoin(parts, eq(parts.id, questions.partId)).where(eq(answers.sessionId, id));
  if (!rows.length) return;
  const papers: SessionResult['papers'] = {};
  for (const r of rows) { const k = scalePaper(r); const p = (papers[k] ??= { score: 0, max: 0, scale: 0 }); p.score += r.score; p.max += r.max; }
  for (const [k, p] of Object.entries(papers)) p.scale = toScale(k as keyof typeof papers, p.score);
  await db.update(sessions).set({ result: { score: rows.reduce((a, r) => a + r.score, 0), max: rows.reduce((a, r) => a + r.max, 0), papers } }).where(eq(sessions.id, id));
}
const scalePaper = (p: { paper: string; number: number }) => (p.paper === 'listening' ? 'listening' : [2, 3, 4].includes(p.number) ? 'useOfEnglish' : 'reading');

export const taskText = (t: { prompt: string; notes?: string[]; notesTitle?: string; opinions?: string[] }) =>
  [t.prompt, t.notes?.length ? `${t.notesTitle ?? 'Notes'}\n${t.notes.map((n) => `• ${n}`).join('\n')}` : '', t.opinions?.length ? `Some opinions expressed in the discussion:\n${t.opinions.map((o) => `“${o}”`).join('\n')}` : ''].filter(Boolean).join('\n\n');
