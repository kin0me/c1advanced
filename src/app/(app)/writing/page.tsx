import type { Metadata } from 'next';
import Link from 'next/link';
import { and, asc, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { getDb, tests, writings } from '@/db';
import { localDay, showDay } from '@/lib/plan';
import { countWords } from '@/lib/text';
import { requireUser } from '@/server/auth';

export const metadata: Metadata = { title: 'Writing' };
export default async function Writing() {
  await requireUser();
  const db = await getDb();
  const [sets, mine] = await Promise.all([
    db.select({ id: tests.id, title: tests.title, kind: tests.kind, writing: tests.writing }).from(tests).where(and(isNotNull(tests.writing), eq(tests.reserved, false))).orderBy(asc(tests.position)),
    db.select().from(writings).where(isNull(writings.examiner)).orderBy(desc(writings.createdAt)),
  ]);
  return (
    <div className="space-y-8"><div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto">Writing</h1><Link className="btn" href="/guides">Writing guides</Link></div>
      {mine.length > 0 && <section><h2 className="mb-2">Your texts</h2><ul className="divide-y divide-line">{mine.map((w) => { const f = w.feedback; const total = f?.language !== undefined && f.content !== undefined ? f.content + f.communicative! + f.organisation! + f.language : null; return (
        <li key={w.id}><Link href={`/writing/${w.id}`} className="flex flex-wrap items-center gap-x-4 rounded py-2.5 hover:bg-sunken"><span className="mr-auto capitalize">{w.genre} <span className="muted text-sm normal-case">{showDay(localDay(w.createdAt))}, {countWords(w.text)} words</span></span><span className="num">{total !== null ? `${total} of 20` : 'Being marked'}</span></Link></li>); })}</ul></section>}
      <section className="space-y-3"><h2>Choose a task</h2><p className="muted text-sm">45 minutes per text in the exam. The tasks of the reserved mock exams appear here once you have taken them.</p>
        {sets.map((s) => <details key={s.id} className="card p-0"><summary className="min-h-12 px-4 py-3 font-semibold">{s.title}{s.kind === 'extra' && <span className="muted font-normal"> (written for this app, not official)</span>}</summary>
          <ul className="divide-y divide-line border-t border-line">{[s.writing!.part1, ...s.writing!.part2].map((t) => <li key={t.n} className="flex items-center gap-4 p-4"><div className="mr-auto min-w-0"><p className="font-semibold capitalize">{t.genre}</p><p className="muted line-clamp-2">{t.prompt}</p></div><Link className="btn btn-small shrink-0" href={`/writing/new?set=${s.id}&task=${t.n}`}>Write</Link></li>)}</ul></details>)}</section></div>
  );
}
