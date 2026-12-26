import type { Metadata } from 'next';
import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { WritingPractice } from '@/components/writing-practice';
import { getDb, tests } from '@/db';
import { requireUser } from '@/server/auth';
import { taskText } from '@/server/exam';

export const metadata: Metadata = { title: 'Write' };
export default async function NewWriting({ searchParams }: { searchParams: Promise<{ set?: string; task?: string }> }) {
  await requireUser();
  const { set, task } = await searchParams;
  const [t] = await (await getDb()).select({ writing: tests.writing }).from(tests).where(and(eq(tests.id, set ?? ''), eq(tests.reserved, false)));
  const chosen = t?.writing && [t.writing.part1, ...t.writing.part2].find((x) => x.n === task);
  if (!chosen) notFound();
  return <WritingPractice testId={set!} task={chosen} prompt={taskText(chosen)} />;
}
