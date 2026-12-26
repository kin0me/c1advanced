import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { ExamRunner } from '@/components/exam/exam-runner';
import { getDb, sessions, tests } from '@/db';
import { requireUser } from '@/server/auth';
import { loadParts, toPublic } from '@/server/content';
import { submitExam } from '@/server/exam';

export const metadata: Metadata = { title: 'Mock exam' };
export const dynamic = 'force-dynamic';
export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await getDb();
  const [s] = await db.select().from(sessions).where(eq(sessions.id, id));
  if (!s || s.mode !== 'exam') notFound();
  if (s.submittedAt) redirect(`/results/${id}`);
  if (s.endsAt! <= new Date()) { await submitExam(id); redirect(`/results/${id}`); }
  const [parts, [test]] = await Promise.all([loadParts(s.questionIds), db.select({ writing: tests.writing }).from(tests).where(eq(tests.id, s.testId!))]);
  // The marked sample scripts stay on the server.
  const writing = s.paper === 'writing' ? { ...test!.writing!, samples: [] } : undefined;
  return <ExamRunner session={id} title={s.title} paper={s.paper!} parts={parts.map(toPublic)} writing={writing} initial={s.state} endsAt={s.endsAt!.getTime()} serverNow={Date.now()} />;
}
