import type { Metadata } from 'next';
import { eq, inArray, sql } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { answers, getDb, sessions, tests } from '@/db';
import { PracticeRunner, type PracticePart } from '@/components/practice-runner';
import { solution } from '@/lib/scoring';
import type { Checked } from '@/lib/session';
import { requireUser } from '@/server/auth';
import { check, loadParts, toPublic } from '@/server/content';

export const metadata: Metadata = { title: 'Practice' };
export default async function PracticePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await getDb();
  const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
  if (!session) notFound();
  if (session.mode === 'exam') redirect(`/exam/${id}`);
  const loaded = await loadParts(session.questionIds);
  const [mine, before, titles] = await Promise.all([
    db.select().from(answers).where(eq(answers.sessionId, id)),
    db.selectDistinctOn([answers.questionId], { id: answers.questionId, value: answers.value, correct: answers.correct }).from(answers)
      .where(inArray(answers.questionId, loaded.flatMap((p) => p.questions.map((q) => q.id)))).orderBy(answers.questionId, sql`${answers.createdAt} desc`),
    db.select({ id: tests.id, title: tests.title, notes: tests.notes, kind: tests.kind }).from(tests).where(inArray(tests.id, [...new Set(loaded.map((p) => p.row.testId))])),
  ]);
  const latest = new Map(before.map((b) => [b.id, b]));
  const results: Record<string, Checked> = {};
  const parts: PracticePart[] = loaded.map((p) => {
    const active = p.questions.filter((q) => session.questionIds.includes(q.id)).map((q) => q.id);
    for (const a of mine) if (active.includes(a.questionId)) results[a.questionId] = check(p, a.questionId, a.value, a);
    const others = p.questions.filter((q) => !active.includes(q.id) && latest.has(q.id));
    const right = others.filter((q) => latest.get(q.id)!.correct).map((q) => q.id);
    const test = titles.find((t) => t.id === p.row.testId)!;
    return {
      part: toPublic(p), active, source: `${test.title}${test.kind === 'exam' || test.kind === 'extra' ? `, Part ${p.row.number}` : ''}`,
      // Other gaps show their answer only if the question has already been done: no spoilers.
      // A right answer that was typed is shown as it was written.
      filled: Object.fromEntries(others.map((q) => [q.id, right.includes(q.id) && !('answer' in q.data) ? latest.get(q.id)!.value : solution(q.data)])),
      right,
      transcript: typeof p.row.body.transcript === 'string' && active.every((q) => results[q]) ? p.row.body.transcript : undefined,
      notes: test.kind === 'grammar' && session.mode === 'practice' && session.testId ? test.notes ?? undefined : undefined,
    };
  });
  return <PracticeRunner session={id} title={session.title} parts={parts} initial={results} finished={!!session.submittedAt} />;
}
