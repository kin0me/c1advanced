import type { Metadata } from 'next';
import Link from 'next/link';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb, sessions, tests } from '@/db';
import { startExamAction } from '../../actions';
import { MOCKS, showDay } from '@/lib/plan';
import { PAPER_MINUTES, PAPER_NAME } from '@/lib/session';
import { requireUser } from '@/server/auth';
import { papersOf } from '@/server/exam';

export const metadata: Metadata = { title: 'Mock exams' };
export default async function Exams() {
  await requireUser();
  const db = await getDb();
  const [list, past] = await Promise.all([
    db.select({ id: tests.id, title: tests.title, reserved: tests.reserved }).from(tests).where(eq(tests.kind, 'exam')).orderBy(asc(tests.position)),
    db.select().from(sessions).where(eq(sessions.mode, 'exam')).orderBy(desc(sessions.startedAt)),
  ]);
  const papers = await Promise.all(list.map((t) => papersOf(t.id)));
  const order = (id: string) => { const i = MOCKS.findIndex((m) => m.testId === id); return i < 0 ? 99 : i; };
  const rows = list.map((t, i) => ({ ...t, papers: papers[i]!, plan: MOCKS.find((m) => m.testId === t.id) })).sort((a, b) => order(a.id) - order(b.id));
  return (
    <div className="space-y-6">
      <h1>Mock exams</h1>
      <div className="max-w-prose space-y-2"><p>Same time, same tools and no help, as in the digital test. The clock keeps running if you close the page, and your answers are saved as you go.</p>
        <p className="muted">Take the mocks on a computer with a keyboard: the real exam is on one. <a className="underline" href="https://www.cambridgeenglish.org/exams-and-tests/qualifications/advanced/preparation/" target="_blank" rel="noreferrer">Cambridge also has official digital sample tests</a>; try one at least once to see the real screen.</p></div>
      <ul className="grid gap-4 lg:grid-cols-2">{rows.map((t) => (
        <li key={t.id} className="card space-y-3">
          <div><h2>{t.title}</h2><p className="muted text-sm">{t.plan ? `Planned for ${showDay(t.plan.from)} to ${showDay(t.plan.to)}. ` : ''}{t.reserved ? 'Kept out of practice until you have taken it.' : 'Also open in practice, so you may have seen some questions.'}</p></div>
          <ul className="space-y-2">{t.papers.map((p) => {
            const s = past.find((x) => x.testId === t.id && x.paper === p);
            return <li key={p} className="flex flex-wrap items-center gap-2"><span className="mr-auto">{PAPER_NAME[p]} <span className="muted num text-sm">{PAPER_MINUTES[p]} min</span></span>
              {s?.submittedAt && <Link className="btn btn-small" href={`/results/${s.id}`}>Result</Link>}
              <form action={startExamAction}><input type="hidden" name="test" value={t.id} /><input type="hidden" name="paper" value={p} /><button className={`btn btn-small ${s ? '' : 'btn-main'}`}>{s && !s.submittedAt ? 'Go on' : s ? 'Take again' : 'Start'}</button></form></li>;
          })}
          {t.plan?.full && <li className="flex items-center gap-2"><span className="mr-auto">Speaking <span className="muted num text-sm">15 min</span></span><Link className="btn btn-small" href={`/speaking?set=${t.id}`}>Open</Link></li>}</ul>
        </li>
      ))}</ul>
    </div>
  );
}
