import 'server-only';
import { and, desc, eq, isNotNull, lt } from 'drizzle-orm';
import { getDb, recordings } from '@/db';
import { deleteMedia } from './media';

export async function listRecordings() { return (await getDb()).select().from(recordings).orderBy(desc(recordings.createdAt)).limit(60); }
export async function saveSelfMarks(id: string, marks: { pronunciation?: number; interaction?: number }) { await (await getDb()).update(recordings).set({ selfMarks: marks }).where(eq(recordings.id, id)); }
export async function deleteRecording(id: string) {
  const db = await getDb();
  const [row] = await db.delete(recordings).where(eq(recordings.id, id)).returning({ key: recordings.blobKey });
  if (row?.key) await deleteMedia(row.key);
}
/** Audio is kept for 30 days (free storage is small); transcripts and feedback stay. */
export async function removeOldAudio() {
  const db = await getDb();
  const old = await db.select({ id: recordings.id, key: recordings.blobKey }).from(recordings).where(and(isNotNull(recordings.blobKey), lt(recordings.createdAt, new Date(Date.now() - 30 * 86_400_000)))).limit(20);
  for (const r of old) { await deleteMedia(r.key!); await db.update(recordings).set({ blobKey: null }).where(eq(recordings.id, r.id)); }
}
