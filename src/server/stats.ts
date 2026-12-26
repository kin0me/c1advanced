import 'server-only';
import { and, desc, eq, gte, isNotNull, isNull, sql } from 'drizzle-orm';
import { answers, getDb, parts, questions, recordings, sessions, tests, writings } from '@/db';
import { addDays, localDay, monday, TIME_ZONE } from '@/lib/plan';
import type { ScalePaper } from '@/lib/scale';
import { overall, toScale } from '@/lib/scale';
import type { Part } from '@/lib/content-schema';

const official = and(sql`${tests.kind} <> 'ai'`);
const good = sql`(${answers.correct} and not ${answers.guessed})`;

export async function overview() {
  const db = await getDb();
  const week = sql<string>`to_char(date_trunc('week', ${answers.createdAt} at time zone ${sql.raw(`'${TIME_ZONE}'`)}), 'YYYY-MM-DD')`;
  const [byWeek, byPart, [sum]] = await Promise.all([
    db.select({ week, total: sql<number>`count(*)::int`, right: sql<number>`count(*) filter (where ${good})::int` }).from(answers).groupBy(sql`1`).orderBy(sql`1`),
    db.select({
      paper: parts.paper, number: parts.number, type: parts.type, total: sql<number>`count(*)::int`, right: sql<number>`count(*) filter (where ${good})::int`,
      seconds: sql<number>`coalesce(percentile_cont(0.5) within group (order by ${answers.timeMs}) filter (where ${answers.timeMs} > 0), 0)::float / 1000`,
    }).from(answers).innerJoin(questions, eq(questions.id, answers.questionId)).innerJoin(parts, eq(parts.id, questions.partId)).innerJoin(tests, eq(tests.id, parts.testId))
      .where(and(official, sql`${parts.paper} <> 'grammar'`)).groupBy(parts.paper, parts.number, parts.type),
    db.select({ total: sql<number>`count(*)::int`, right: sql<number>`count(*) filter (where ${good})::int`, changed: sql<number>`count(*) filter (where ${answers.changedFromRight})::int`, guessed: sql<number>`count(*) filter (where ${answers.guessed})::int` }).from(answers),
  ]);
  return { byWeek, byPart: byPart.sort((a, b) => (a.paper === b.paper ? a.number - b.number : a.paper === 'rue' ? -1 : 1)) as { paper: string; number: number; type: Part['type']; total: number; right: number; seconds: number }[], sum: sum! };
}

/** Latest estimate for each paper. The overall score needs at least Reading, Use of English and one more paper. */
export async function estimate(): Promise<{ papers: Partial<Record<ScalePaper, { scale: number; score: number; max: number; at: Date }>>; overall: number | null }> {
  const db = await getDb();
  const [exams, texts, talks] = await Promise.all([
    db.select({ result: sessions.result, at: sessions.submittedAt }).from(sessions).where(and(eq(sessions.mode, 'exam'), isNotNull(sessions.submittedAt))).orderBy(sessions.submittedAt),
    db.select({ sessionId: writings.sessionId, feedback: writings.feedback, at: writings.createdAt }).from(writings).where(and(isNull(writings.examiner), isNotNull(writings.sessionId))).orderBy(writings.createdAt),
    db.select({ feedback: recordings.feedback, self: recordings.selfMarks, at: recordings.createdAt }).from(recordings).where(isNotNull(recordings.feedback)).orderBy(desc(recordings.createdAt)).limit(5),
  ]);
  const papers: Partial<Record<ScalePaper, { scale: number; score: number; max: number; at: Date }>> = {};
  for (const e of exams) for (const [k, p] of Object.entries(e.result?.papers ?? {}) as [ScalePaper, { score: number; max: number; scale: number }][]) papers[k] = { ...p, at: e.at! };
  for (const [, pair] of Map.groupBy(texts, (t) => t.sessionId)) {
    const marks = pair.map((t) => t.feedback).filter((f) => f?.content !== undefined).map((f) => f!.content! + f!.communicative! + f!.organisation! + f!.language!);
    if (marks.length === 2) { const score = marks[0]! + marks[1]!; papers.writing = { score, max: 40, scale: toScale('writing', score), at: pair[0]!.at }; }
  }
  // Speaking: only when the user has also marked the two criteria that the AI cannot hear.
  const spoken = talks.filter((t) => t.self?.pronunciation !== undefined && t.self.interaction !== undefined);
  if (spoken.length >= 3) {
    const per = spoken.map((t) => { const five = [t.feedback!.grammar, t.feedback!.vocabulary, t.feedback!.discourse, t.self!.pronunciation!, t.self!.interaction!]; const total = five.reduce((a, b) => a + b, 0); return total * 2 + total; });
    const score = Math.round(per.reduce((a, b) => a + b, 0) / per.length);
    papers.speaking = { score, max: 75, scale: toScale('speaking', score), at: spoken[0]!.at };
  }
  const scales = Object.values(papers).map((p) => p.scale);
  return { papers, overall: papers.reading && papers.useOfEnglish && scales.length >= 3 ? overall(scales) : null };
}

/** What has been done since Monday, for the weekly goals. */
export async function thisWeek() {
  const db = await getDb();
  const today = localDay(new Date()), start = monday(today), since = new Date(`${addDays(start, -1)}T22:00:00Z`);
  const mondayMidnight = (d: Date) => localDay(d) >= start;
  const [s, w, r, days] = await Promise.all([
    db.select({ mode: sessions.mode, at: sessions.startedAt, done: sql<boolean>`${sessions.submittedAt} is not null` }).from(sessions).where(gte(sessions.startedAt, since)),
    db.select({ at: writings.createdAt }).from(writings).where(and(gte(writings.createdAt, since), isNull(writings.examiner))),
    db.select({ at: recordings.createdAt }).from(recordings).where(gte(recordings.createdAt, since)),
    db.selectDistinct({ day: sql<string>`to_char(${answers.createdAt} at time zone ${sql.raw(`'${TIME_ZONE}'`)}, 'YYYY-MM-DD')` }).from(answers).orderBy(sql`1 desc`),
  ]);
  let streak = 0;
  for (let d = days.some((x) => x.day === today) ? today : addDays(today, -1); days.some((x) => x.day === d); d = addDays(d, -1)) streak++;
  return { today, streak, sessionToday: s.some((x) => x.done && x.mode === 'daily' && localDay(x.at) === today), done: { daily: s.filter((x) => x.done && x.mode !== 'exam' && mondayMidnight(x.at)).length, writing: w.filter((x) => mondayMidnight(x.at)).length, speaking: r.filter((x) => mondayMidnight(x.at)).length, listening: 0 } };
}

/** Average gap between the AI marker and Cambridge examiners, on the marked sample scripts. */
export async function calibration() {
  const db = await getDb();
  const rows = (await db.select({ prompt: writings.prompt, ai: writings.feedback, ex: writings.examiner }).from(writings).where(isNotNull(writings.examiner))).filter((r) => r.ai?.language !== undefined);
  const keys = ['content', 'communicative', 'organisation', 'language'] as const;
  return { count: rows.length, gaps: Object.fromEntries(keys.map((k) => {
    // Content cannot be judged without the task, which is missing for the older scripts.
    const use = rows.filter((r) => k !== 'content' || r.prompt);
    const diff = use.map((r) => r.ai![k]! - r.ex![k]);
    return [k, use.length ? { bias: diff.reduce((a, b) => a + b, 0) / use.length, error: diff.reduce((a, b) => a + Math.abs(b), 0) / use.length } : null];
  })) as Record<(typeof keys)[number], { bias: number; error: number } | null> };
}
