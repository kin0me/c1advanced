import 'server-only';
import { asc, desc, eq, lte, sql } from 'drizzle-orm';
import { getDb, vocab } from '@/db';
import { nextReview } from '@/lib/srs';

export async function addWord(input: { word: string; sentence: string; source: string; note: string }) {
  const db = await getDb();
  const [same] = await db.select({ id: vocab.id }).from(vocab).where(sql`lower(${vocab.word}) = lower(${input.word})`);
  if (!same) await db.insert(vocab).values(input);
}
export async function gradeWord(id: string, known: boolean) {
  const db = await getDb();
  const [w] = await db.select().from(vocab).where(eq(vocab.id, id));
  if (!w) return;
  const next = known ? nextReview({ step: w.step, dueAt: w.dueAt ?? new Date() }, true) : nextReview(null, false);
  await db.update(vocab).set({ step: next?.step ?? w.step, dueAt: next?.dueAt ?? null }).where(eq(vocab.id, id));
}
export async function deleteWord(id: string) { await (await getDb()).delete(vocab).where(eq(vocab.id, id)); }
export async function listWords() { return (await getDb()).select().from(vocab).orderBy(desc(vocab.createdAt)); }
export async function dueWords() { return (await getDb()).select().from(vocab).where(lte(vocab.dueAt, new Date())).orderBy(asc(vocab.dueAt)).limit(30); }
