import 'server-only';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { answers, getDb, parts, questions, tests } from '@/db';
import type { Part, Question } from '@/lib/content-schema';
import { publicPart, type Checked, type PublicPart } from '@/lib/session';
import { scoreAnswer, solution } from '@/lib/scoring';

export type PartRow = typeof parts.$inferSelect;
export interface LoadedPart { row: PartRow; questions: { id: string; data: Question; topics: string[] }[] }

/** Parts that contain the given questions, with all their questions, in the order of the list. */
export async function loadParts(questionIds: string[]): Promise<LoadedPart[]> {
  if (!questionIds.length) return [];
  const db = await getDb();
  const owners = await db.select({ id: questions.id, partId: questions.partId }).from(questions).where(inArray(questions.id, questionIds));
  const ownerOf = new Map(owners.map((o) => [o.id, o.partId]));
  const partIds = [...new Set(questionIds.map((id) => ownerOf.get(id)).filter((x): x is string => !!x))];
  if (!partIds.length) return [];
  const [rows, all] = await Promise.all([
    db.select().from(parts).where(inArray(parts.id, partIds)),
    db.select().from(questions).where(inArray(questions.partId, partIds)).orderBy(asc(questions.position)),
  ]);
  return partIds.map((id) => ({ row: rows.find((r) => r.id === id)!, questions: all.filter((q) => q.partId === id) }));
}

export const toPublic = (p: LoadedPart): PublicPart => publicPart(p.row.id, p.row as Pick<Part, 'paper' | 'number' | 'type'>, p.row.body, p.questions.map((q) => q.data));

export function check(p: LoadedPart, questionId: string, value: string, extra: { guessed?: boolean; overridden?: boolean } = {}): Checked {
  const q = p.questions.find((x) => x.id === questionId)!.data;
  const s = scoreAnswer(p.row.type, q, value);
  const overridden = !!extra.overridden;
  return {
    id: questionId, value, score: overridden ? s.max : s.score, max: s.max, correct: overridden || s.correct, guessed: !!extra.guessed, overridden, note: s.note,
    solution: solution(q), answer: 'answer' in q ? q.answer : 'answers' in q ? q.answers[0]! : '', explanation: q.explanation, evidence: q.evidence, topics: q.topics,
    selfCheck: 'open' in q && !!q.open,
  };
}

export interface PartSummary { id: string; testId: string; testTitle: string; kind: 'exam' | 'grammar' | 'extra' | 'ai'; paper: string; number: number; type: Part['type']; title: string | null; total: number; answered: number; right: number }

/** Every part open for practice, with the latest result of each question. */
export async function listParts(): Promise<PartSummary[]> {
  const db = await getDb();
  const latest = db.selectDistinctOn([answers.questionId], { questionId: answers.questionId, correct: answers.correct }).from(answers).orderBy(answers.questionId, sql`${answers.createdAt} desc`).as('latest');
  return db.select({
    id: parts.id, testId: tests.id, testTitle: tests.title, kind: tests.kind, paper: parts.paper, number: parts.number, type: parts.type, title: parts.title,
    total: sql<number>`count(${questions.id})::int`, answered: sql<number>`count(${latest.questionId})::int`, right: sql<number>`count(*) filter (where ${latest.correct})::int`,
  }).from(parts).innerJoin(tests, eq(tests.id, parts.testId)).innerJoin(questions, eq(questions.partId, parts.id)).leftJoin(latest, eq(latest.questionId, questions.id))
    .where(and(eq(tests.reserved, false))).groupBy(parts.id, tests.id).orderBy(asc(tests.position), asc(parts.paper), asc(parts.number)) as Promise<PartSummary[]>;
}
/** Topics with at least one question open for practice. */
export async function openTopics(): Promise<string[]> {
  const db = await getDb();
  return (await db.selectDistinct({ topic: sql<string>`unnest(${questions.topics})` }).from(questions).innerJoin(parts, eq(parts.id, questions.partId)).innerJoin(tests, eq(tests.id, parts.testId)).where(eq(tests.reserved, false))).map((r) => r.topic);
}
