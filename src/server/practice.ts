import 'server-only';
import { and, asc, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { answers, getDb, parts, questions, reviews, sessions, tests, writings } from '@/db';
import { DAILY_TYPES, pickExercises, secondsPer, type Pace } from '@/lib/daily';
import { localDay } from '@/lib/plan';
import { PART_NAMES, type Checked } from '@/lib/session';
import { nextReview } from '@/lib/srs';
import { TOPICS, type Topic } from '@/lib/topics';
import { topicStats, type TopicEvent } from '@/lib/weakness';
import { check, loadParts } from './content';

export type PracticeRequest = { kind: 'part'; id: string } | { kind: 'topic'; topic: Topic } | { kind: 'review' } | { kind: 'daily' };

/** Updates the review queue. A lucky guess counts as something to review. */
export async function scheduleReview(results: Pick<Checked, 'id' | 'correct' | 'guessed'>[], now = new Date()): Promise<void> {
  if (!results.length) return;
  const db = await getDb();
  const current = new Map((await db.select().from(reviews).where(inArray(reviews.questionId, results.map((r) => r.id)))).map((r) => [r.questionId, r]));
  const upserts: { questionId: string; step: number; dueAt: Date }[] = [], done: string[] = [];
  for (const r of results) {
    const before = current.get(r.id) ?? null;
    const next = nextReview(before, r.correct && !r.guessed, now);
    if (next) upserts.push({ questionId: r.id, ...next }); else if (before) done.push(r.id);
  }
  if (upserts.length) await db.insert(reviews).values(upserts).onConflictDoUpdate({ target: reviews.questionId, set: { step: sql`excluded.step`, dueAt: sql`excluded.due_at` } });
  if (done.length) await db.delete(reviews).where(inArray(reviews.questionId, done));
}

/** Answers and mistakes found in writing, one event per question. */
export async function topicEvents(): Promise<TopicEvent[]> {
  const db = await getDb();
  const [rows, texts] = await Promise.all([
    db.select({ topics: questions.topics, correct: answers.correct, guessed: answers.guessed, at: answers.createdAt }).from(answers).innerJoin(questions, eq(questions.id, answers.questionId)),
    db.select({ feedback: writings.feedback, at: writings.createdAt }).from(writings).where(and(isNull(writings.examiner), sql`${writings.feedback} is not null`)),
  ]);
  return [
    ...rows.map((r) => ({ topics: r.topics, correct: r.correct && !r.guessed, at: r.at })),
    ...texts.flatMap((t) => (t.feedback?.errors ?? []).map((e) => ({ topics: [e.topic], correct: false, at: t.at }))),
  ];
}

export async function dueReviews(limit: number): Promise<string[]> {
  const db = await getDb();
  return (await db.select({ id: reviews.questionId }).from(reviews).where(lte(reviews.dueAt, new Date())).orderBy(asc(reviews.dueAt)).limit(limit)).map((r) => r.id);
}

/** Questions on some topics: never seen first, then those last answered wrongly, then the oldest. */
async function pickByTopic(topics: Topic[], limit: number, maxParts: number, exclude: string[] = []): Promise<string[]> {
  const db = await getDb();
  const latest = db.selectDistinctOn([answers.questionId], { questionId: answers.questionId, correct: answers.correct, at: answers.createdAt }).from(answers).orderBy(answers.questionId, desc(answers.createdAt)).as('latest');
  const rows = await db.select({ id: questions.id, partId: questions.partId, topics: questions.topics, correct: latest.correct, at: latest.at })
    .from(questions).innerJoin(parts, eq(parts.id, questions.partId)).innerJoin(tests, eq(tests.id, parts.testId)).leftJoin(latest, eq(latest.questionId, questions.id))
    .where(and(eq(tests.reserved, false), sql`${questions.topics} && ${sql.param(topics, questions.topics)}`)).orderBy(asc(tests.position), asc(questions.position));
  const rank = (r: (typeof rows)[number]) => (r.correct === null ? 0 : r.correct ? 2 : 1);
  // Its first topic is what a question mainly tests.
  const main = (r: (typeof rows)[number]) => (topics.includes(r.topics[0]!) ? 0 : 1);
  const picked: string[] = [], used = new Set<string>();
  for (const r of rows.filter((x) => !exclude.includes(x.id)).sort((a, b) => rank(a) - rank(b) || main(a) - main(b) || (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))) {
    if (picked.length >= limit) break;
    if (!used.has(r.partId) && used.size >= maxParts) continue;
    used.add(r.partId); picked.push(r.id);
  }
  return picked;
}

/** Seconds and answers so far, by type of exercise. A long break counts as five minutes at most. */
async function pace(): Promise<Pace> {
  const db = await getDb();
  const rows = await db.select({ type: parts.type, answers: sql<number>`count(*)::int`, seconds: sql<number>`sum(least(${answers.timeMs}, 300000))::float / 1000` })
    .from(answers).innerJoin(questions, eq(questions.id, answers.questionId)).innerJoin(parts, eq(parts.id, questions.partId)).where(sql`${answers.timeMs} > 0`).groupBy(parts.type);
  return Object.fromEntries(rows.map(({ type, ...r }) => [type, r]));
}

/** Whole exercises for the daily session. Those that share a text with the reviews are left out. */
async function dailyExercises(reviewed: string[]): Promise<string[]> {
  const db = await getDb();
  const [rows, own] = await Promise.all([
    db.select({ id: questions.id, partId: questions.partId, type: parts.type, lastAt: sql<string | null>`(select max(${answers.createdAt}) from ${answers} where ${answers.questionId} = ${questions.id})` })
      .from(questions).innerJoin(parts, eq(parts.id, questions.partId)).innerJoin(tests, eq(tests.id, parts.testId))
      .where(and(eq(tests.reserved, false), inArray(tests.kind, ['exam', 'extra']), inArray(parts.type, DAILY_TYPES))).orderBy(asc(tests.position), asc(parts.number), asc(questions.position)),
    pace(),
  ]);
  const candidates = [...Map.groupBy(rows, (r) => r.partId)].filter(([, list]) => !list.some((q) => reviewed.includes(q.id))).map(([id, list]) => {
    const times = list.flatMap((q) => (q.lastAt ? [new Date(q.lastAt).getTime()] : []));
    return { id, type: list[0]!.type, questions: list.map((q) => q.id), answered: times.length, lastAt: times.length ? new Date(Math.max(...times)) : null };
  });
  const typeOf = reviewed.length ? await db.select({ type: parts.type }).from(questions).innerJoin(parts, eq(parts.id, questions.partId)).where(inArray(questions.id, reviewed)) : [];
  return pickExercises(candidates, own, typeOf.reduce((a, r) => a + secondsPer(r.type, own), 0)).flatMap((c) => c.questions);
}

export async function createPractice(req: PracticeRequest): Promise<string | null> {
  const db = await getDb();
  let ids: string[] = [], title = '', mode: 'practice' | 'review' | 'daily' = 'practice', testId: string | null = null;
  if (req.kind === 'part') {
    const [row] = await db.select({ part: parts, test: tests }).from(parts).innerJoin(tests, eq(tests.id, parts.testId)).where(and(eq(parts.id, req.id), eq(tests.reserved, false)));
    if (!row) return null;
    // Go on with the same part rather than starting again.
    const [open] = await db.select({ id: sessions.id }).from(sessions).where(and(isNull(sessions.submittedAt), eq(sessions.mode, 'practice'), sql`${sessions.state}->>'part' = ${req.id}`)).orderBy(desc(sessions.startedAt)).limit(1);
    if (open) return open.id;
    ids = (await db.select({ id: questions.id }).from(questions).where(eq(questions.partId, req.id)).orderBy(asc(questions.position))).map((q) => q.id);
    title = row.test.kind === 'exam' || row.test.kind === 'extra' ? `${row.test.title} · Part ${row.part.number}, ${PART_NAMES[row.part.type]}` : `${row.test.title} · ${row.part.title ?? ''}`;
    testId = row.test.id;
  } else if (req.kind === 'topic') {
    ids = await pickByTopic([req.topic], 10, 5); title = `Topic: ${TOPICS[req.topic].label}`;
  } else if (req.kind === 'review') {
    ids = await dueReviews(20); title = 'Review of past mistakes'; mode = 'review';
  } else {
    // Go on with the session begun today rather than losing half of it.
    const [open] = await db.select({ id: sessions.id, at: sessions.startedAt }).from(sessions).where(and(isNull(sessions.submittedAt), eq(sessions.mode, 'daily'))).orderBy(desc(sessions.startedAt)).limit(1);
    if (open && localDay(open.at) === localDay(new Date())) return open.id;
    // About 15 minutes: what is due, then weak topics, then at least two whole exercises.
    const due = await dueReviews(8);
    const weak = topicStats(await topicEvents()).filter((s) => s.weak).slice(0, 3).map((s) => s.topic);
    const targeted = weak.length ? await pickByTopic(weak, 6, 3, due) : [];
    ids = [...due, ...targeted, ...(await dailyExercises([...due, ...targeted]))]; title = "Today's session"; mode = 'daily';
  }
  if (!ids.length) return null;
  const [created] = await db.insert(sessions).values({ mode, title, testId, questionIds: ids, state: { values: {}, ...(req.kind === 'part' ? { part: req.id } : {}) } }).returning({ id: sessions.id });
  return created!.id;
}

export async function answerInSession(sessionId: string, questionId: string, value: string, guessed: boolean, timeMs: number): Promise<Checked> {
  const db = await getDb();
  const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
  if (!session || session.mode === 'exam' || !session.questionIds.includes(questionId)) throw new Error('This question is not part of the session');
  const [part] = await loadParts([questionId]);
  const result = check(part!, questionId, value, { guessed });
  const inserted = await db.insert(answers).values({
    sessionId, questionId, value, score: result.score, max: result.max, correct: result.correct, guessed, timeMs: Math.min(Math.max(0, Math.round(timeMs)), 1_800_000),
  }).onConflictDoNothing().returning({ id: answers.questionId });
  if (inserted.length) { await scheduleReview([result]); return result; }
  const [old] = await db.select().from(answers).where(and(eq(answers.sessionId, sessionId), eq(answers.questionId, questionId)));
  return check(part!, questionId, old!.value, old!);
}

/** "My answer should be accepted", or "I had it right" on open questions. */
export async function overrideAnswer(sessionId: string, questionId: string): Promise<Checked> {
  const db = await getDb();
  const [row] = await db.update(answers).set({ overridden: true, correct: true, score: sql`${answers.max}` })
    .where(and(eq(answers.sessionId, sessionId), eq(answers.questionId, questionId))).returning();
  if (!row) throw new Error('No answer to correct');
  // The mistake had put the question in the review queue.
  await db.delete(reviews).where(and(eq(reviews.questionId, questionId), eq(reviews.step, 0)));
  const [part] = await loadParts([questionId]);
  return check(part!, questionId, row.value, row);
}

/** A right answer that was a guess: it goes to the review queue and counts as a mistake in the statistics. */
export async function markGuessed(sessionId: string, questionId: string): Promise<void> {
  const db = await getDb();
  const rows = await db.update(answers).set({ guessed: true }).where(and(eq(answers.sessionId, sessionId), eq(answers.questionId, questionId))).returning({ id: answers.questionId });
  if (rows.length) await scheduleReview([{ id: questionId, correct: true, guessed: true }]);
}

export async function finishPractice(sessionId: string): Promise<void> {
  const db = await getDb();
  const [sum] = await db.select({ score: sql<number>`coalesce(sum(${answers.score}),0)::int`, max: sql<number>`coalesce(sum(${answers.max}),0)::int` }).from(answers).where(eq(answers.sessionId, sessionId));
  await db.update(sessions).set({ submittedAt: new Date(), result: sum! }).where(and(eq(sessions.id, sessionId), isNull(sessions.submittedAt)));
}
