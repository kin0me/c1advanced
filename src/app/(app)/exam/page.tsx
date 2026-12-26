import type { Metadata } from 'next';
import Link from 'next/link';
import { asc, desc, eq } from 'drizzle-orm';
import { ActionForm, ConfirmButton } from '@/components/buttons';
import { Icon } from '@/components/icons';
import { getDb, sessions, tests } from '@/db';
import { startExamAction } from '../../actions';
import { MOCKS, showDay } from '@/lib/plan';
import { PAPER_MINUTES, PAPER_NAME, type ExamPaper } from '@/lib/session';
import { requireUser } from '@/server/auth';
import { papersOf } from '@/server/exam';

export const metadata: Metadata = { title: 'Mock exams' };
const CLOCK = 'The clock starts now and keeps running if you close the page.', SAVED = 'Your answers are saved as you go.';
const BEFORE: Record<ExamPaper, string[]> = { rue: [CLOCK, SAVED], writing: [CLOCK, SAVED, 'You write two texts of 220 to 260 words, without a spell checker.'], listening: ['Have your headphones ready.', 'Once the recording starts, it cannot be paused.', SAVED] };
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
  const taken = (test: string, paper: string) => past.some((x) => x.testId === test && x.paper === paper && x.submittedAt);
  const next = rows.find((t) => t.plan && !t.papers.every((p) => taken(t.id, p)));
  const card = (t: (typeof rows)[number]) => { const done = t.papers.filter((p) => taken(t.id, p)).length; return (
    <li key={t.id} className={`card mb-4 break-inside-avoid space-y-3 ${t === next ? 'border-accent' : ''}`}>
      <div><div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto">{t.title}</h2>{t === next && <span className="tag bg-accent-soft">Next</span>}{done > 0 && <span className="tag num">{done === t.papers.length && <Icon name="right" className="size-4 text-ok" />}{done} of {t.papers.length} taken</span>}</div>
        {!t.plan && t.reserved && <p className="muted text-sm">Kept out of practice until you have taken it.</p>}{t.plan && <p>{showDay(t.plan.from)} to {showDay(t.plan.to)}</p>}</div>
      <ul className="divide-y divide-line">{t.papers.map((p) => {
        const s = past.find((x) => x.testId === t.id && x.paper === p), fields = { test: t.id, paper: p };
        return <li key={p} className="flex items-center gap-2 py-2.5 last:pb-0"><span className="min-w-0 flex-1">{PAPER_NAME[p]} <span className="muted num text-sm whitespace-nowrap">{PAPER_MINUTES[p]} min</span></span>
          {s?.submittedAt && <Link className="btn btn-small" href={`/results/${s.id}`}>Result</Link>}
          {s && !s.submittedAt ? <ActionForm action={startExamAction} fields={fields} button="btn btn-small btn-main" label={`Go on: ${PAPER_NAME[p]}, ${t.title}`}>Go on</ActionForm>
            : <ConfirmButton action={startExamAction} fields={fields} button={`btn btn-small ${t === next && !s ? 'btn-main' : ''}`} label={`${s ? 'Take again' : 'Start'}: ${PAPER_NAME[p]}, ${t.title}`} title={`${PAPER_NAME[p]}, ${PAPER_MINUTES[p]} minutes`} confirm="Start the test"
              text={<ul className="list-disc space-y-1 pl-5">{BEFORE[p].map((x) => <li key={x}>{x}</li>)}</ul>}>{s ? 'Take again' : 'Start'}</ConfirmButton>}</li>;
      })}
      {t.plan?.full && <li className="flex items-center gap-2 py-2.5 last:pb-0"><span className="mr-auto">Speaking <span className="muted num text-sm">15 min</span></span><Link className="btn btn-small" href={`/speaking?set=${t.id}`}>Open</Link></li>}</ul>
    </li>); };
  const planned = rows.filter((t) => t.plan), others = rows.filter((t) => !t.plan);
  return (
    <div className="space-y-8">
      <div className="max-w-prose space-y-2"><h1>Mock exams</h1><p>Same time, same tools and no help, as in the digital test. Take them on a computer with a keyboard, like the real exam.</p>
        <p className="muted text-sm"><a className="underline" href="https://www.cambridgeenglish.org/exams-and-tests/qualifications/advanced/preparation/" target="_blank" rel="noreferrer">Cambridge also has official digital sample tests</a>; try one at least once to see the real screen.</p></div>
      {planned.length > 0 && <section className="space-y-3"><div><h2>Your plan</h2><p className="muted text-sm">Kept out of practice until you have taken them, so every question is new.</p></div><ul className="gap-4 lg:columns-2">{planned.map(card)}</ul></section>}
      {others.length > 0 && <section className="space-y-3"><div><h2>Other tests</h2><p className="muted text-sm">Open in practice too, so you may have seen some questions.</p></div><ul className="gap-4 lg:columns-2">{others.map(card)}</ul></section>}
    </div>
  );
}
