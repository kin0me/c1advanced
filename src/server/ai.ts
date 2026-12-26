import 'server-only';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { aiJobs, getDb, recordings, settings, writings } from '@/db';
import type { Topic } from '@/lib/topics';

type Kind = (typeof aiJobs.$inferInsert)['kind'];
/** Adds jobs that are not already waiting. The worker at home picks them up. */
export async function enqueue(kind: Kind, target: string, payload: Record<string, unknown> = {}) {
  const db = await getDb();
  const [open] = await db.select({ id: aiJobs.id }).from(aiJobs).where(and(eq(aiJobs.kind, kind), eq(aiJobs.target, target), inArray(aiJobs.status, ['queued', 'running'])));
  if (!open) await db.insert(aiJobs).values({ kind, target, payload });
}
export const requestTargeted = (topic: Topic) => enqueue('generate', topic);
/** Topics for which new exercises have been asked for and are not ready yet. */
export async function requestedTopics(): Promise<string[]> {
  const db = await getDb();
  return (await db.select({ topic: aiJobs.target }).from(aiJobs).where(and(eq(aiJobs.kind, 'generate'), inArray(aiJobs.status, ['queued', 'running'])))).map((r) => r.topic);
}

/** Wakes the worker up: it looks more often when the app is in use. */
export async function touch() {
  const db = await getDb();
  await db.insert(settings).values({ key: 'activity', value: true, updatedAt: new Date() }).onConflictDoUpdate({ target: settings.key, set: { updatedAt: new Date() } });
}
export async function workerStatus(): Promise<{ online: boolean; lastSeen: Date | null; waiting: number; failed: number }> {
  const db = await getDb();
  const [[beat], counts] = await Promise.all([
    db.select().from(settings).where(eq(settings.key, 'worker')),
    db.select({ status: aiJobs.status, n: sql<number>`count(*)::int` }).from(aiJobs).where(inArray(aiJobs.status, ['queued', 'running', 'failed'])).groupBy(aiJobs.status),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?.n ?? 0;
  return { online: !!beat && Date.now() - beat.updatedAt.getTime() < 35 * 60_000, lastSeen: beat?.updatedAt ?? null, waiting: n('queued') + n('running'), failed: n('failed') };
}
export async function createWriting(input: { testId: string; taskN: string; genre: string; prompt: string; text: string }): Promise<string> {
  const db = await getDb();
  const [row] = await db.insert(writings).values(input).returning({ id: writings.id });
  await enqueue('writing-marks', row!.id); await enqueue('writing-errors', row!.id);
  return row!.id;
}
export async function createRecording(input: typeof recordings.$inferInsert): Promise<string> {
  const db = await getDb();
  const [row] = await db.insert(recordings).values(input).returning({ id: recordings.id });
  await enqueue('transcribe', row!.id);
  return row!.id;
}
export async function retryFailed() {
  const db = await getDb();
  await db.update(aiJobs).set({ status: 'queued', attempts: 0, runAfter: new Date(), error: null }).where(eq(aiJobs.status, 'failed'));
}
