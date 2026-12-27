import Link from 'next/link';
import { inArray } from 'drizzle-orm';
import { retryAction, startPracticeAction } from '../actions';
import { ActionForm } from '@/components/buttons';
import { Icon } from '@/components/icons';
import { Meter, ScaleBar } from '@/components/meter';
import { getDb, sessions } from '@/db';
import { daysBetween, EXAM_DAY, MOCKS, showDay, weeklyGoals } from '@/lib/plan';
import { grade } from '@/lib/scale';
import { topicLabel } from '@/lib/topics';
import { topicStats } from '@/lib/weakness';
import { touch, workerStatus } from '@/server/ai';
import { requireUser } from '@/server/auth';
import { dueReviews, topicEvents } from '@/server/practice';
import { estimate, thisWeek } from '@/server/stats';
import { dueWords } from '@/server/vocab';

export default async function Home() {
  await requireUser();
  const db = await getDb();
  const [week, events, due, words, est, worker, mocks] = await Promise.all([
    thisWeek(), topicEvents(), dueReviews(50), dueWords(), estimate(), workerStatus(),
    db.select({ testId: sessions.testId, submittedAt: sessions.submittedAt }).from(sessions).where(inArray(sessions.testId, MOCKS.map((m) => m.testId))), touch(),
  ]);
  const left = daysBetween(week.today, EXAM_DAY);
  const weak = topicStats(events).filter((t) => t.weak).slice(0, 4);
  const goals = weeklyGoals(week.today);
  const next = MOCKS.find((m) => !mocks.some((s) => s.testId === m.testId && s.submittedAt));
  const reviews = due.length === 50 ? '50+' : String(due.length);
  return (
    <div className="space-y-5">
      <h1 className="sr-only">Home</h1>
      <section className="grid items-center gap-x-10 gap-y-6 rounded-2xl bg-hero p-5 text-hero-ink sm:p-7 md:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div><h2 className="text-2xl font-bold tracking-tight">{week.sessionToday ? 'Today’s session is done' : 'Today’s session'}</h2>
            <p className="mt-1 text-hero-muted">{week.sessionToday ? 'You can stop here, or do another 15 minutes.' : `About 15 minutes: ${[due.length && `${Math.min(8, due.length)} past ${due.length === 1 ? 'mistake' : 'mistakes'}`, weak.length && 'your weak topics', 'at least two different exercises'].filter(Boolean).join(', ')}.`}</p></div>
          <ActionForm action={startPracticeAction} fields={{ kind: 'daily' }} button="btn btn-hero min-h-12 px-6 text-lg max-sm:w-full">{week.sessionToday ? 'Start another' : 'Start'}</ActionForm>
        </div>
        <div className="flex items-baseline gap-x-3 border-t border-white/20 pt-4 md:block md:border-t-0 md:border-l md:pt-0 md:pl-10">
          <p className="num text-4xl font-bold tracking-tight md:text-6xl">{left > 0 ? left : left === 0 ? 'Today' : 'Done'}</p>
          <div className="text-hero-muted"><p>{left > 0 ? `${left === 1 ? 'day' : 'days'} until the exam, ${showDay(EXAM_DAY, { weekday: 'long', day: 'numeric', month: 'long' })}` : left === 0 ? 'is the day of your exam. Good luck!' : 'The exam is behind you.'}</p>
            {week.streak > 1 && <p>{week.streak} days of practice in a row</p>}</div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <section className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <ActionForm action={startPracticeAction} fields={{ kind: 'review' }} disabled={!due.length} button="btn h-full w-full justify-start gap-3 p-4 text-left"><Icon name="repeat" className="size-6 text-accent" /><span><span className="block">Past mistakes</span><span className="muted num block text-sm font-normal">{due.length ? `${reviews} due for review` : 'None due today'}</span></span></ActionForm>
            <Link className="btn justify-start gap-3 p-4 text-left" href="/vocabulary"><Icon name="vocabulary" className="size-6 text-accent" /><span><span className="block">Vocabulary</span><span className="muted num block text-sm font-normal">{words.length ? `${words.length} ${words.length === 1 ? 'word' : 'words'} to revise` : 'No words due today'}</span></span></Link>
          </div>
          {weak.length > 0 ? <div className="card"><div className="mb-1 flex items-baseline justify-between gap-3"><h2>Repeated mistakes</h2><Link href="/stats" className="text-sm underline">All statistics</Link></div><ul className="divide-y divide-line">{weak.map((t) => (
            <li key={t.topic} className="flex items-center gap-4 py-3 last:pb-0"><div className="min-w-0 flex-1"><p className="font-medium">{topicLabel(t.topic)}</p><div className="mt-1 flex items-center gap-3"><Meter value={t.recentWrong / t.recentTotal} tone="bg-bad" className="w-10 shrink-0 sm:w-24" /><span className="muted num text-sm">{t.recentWrong} wrong in the last {t.recentTotal}</span></div></div>
              <ActionForm action={startPracticeAction} fields={{ kind: 'topic', topic: t.topic }} button="btn btn-small" label={`Practise: ${topicLabel(t.topic)}`}>Practise</ActionForm></li>))}</ul></div>
            : <div className="card"><h2>Repeated mistakes</h2><p className="muted">None at the moment. A topic appears here after three errors in your last ten answers on it.</p></div>}
        </section>
        <aside className="space-y-5">
          {goals.length > 0 && <div className="card"><h2 className="mb-2">This week</h2><ul className="-mx-2">{goals.map((g) => { const done = week.done[g.id], full = done >= g.target; return (
            <li key={g.id}><Link href={g.href} className="block rounded-lg p-2 hover:bg-sunken"><span className="mb-1.5 flex justify-between gap-3"><span>{g.label}</span><span className={`num flex items-center gap-1 ${full ? 'font-semibold text-ok' : ''}`}>{done} of {g.target}{full && <><Icon name="right" className="size-4" /><span className="sr-only">, done</span></>}</span></span><Meter value={done / g.target} tone={full ? 'bg-ok' : 'bg-accent'} /></Link></li>); })}</ul></div>}
          <div className="card"><div className="flex items-baseline justify-between gap-3"><h2>Estimated score</h2>{est.overall && <Link className="text-sm underline" href="/stats#score">Details</Link>}</div>{est.overall ? <><p className="mt-1 flex items-baseline gap-2"><span className="num text-4xl font-semibold">{est.overall}</span><span>{grade(est.overall).pass ? `Grade ${grade(est.overall).grade} range` : 'Below the pass mark of 180'}</span></p><ScaleBar value={est.overall} /></> : <p className="muted">Take a mock exam with Reading, Use of English and one more paper to see it.</p>}</div>
          {next && left > 0 && <div className="card"><h2>Next mock exam</h2><p>{next.title}</p><p className="muted">{next.to < week.today ? `Was planned for ${showDay(next.from)}. Take it as soon as you can.` : `${showDay(next.from)} to ${showDay(next.to)}`}</p><Link className="btn btn-small mt-3" href="/exam">Open mock exams</Link></div>}
          {(worker.waiting > 0 || worker.failed > 0) && <div className="rounded-xl border border-line p-4 text-sm"><p className="muted">{worker.waiting > 0 && `${worker.waiting} AI ${worker.waiting === 1 ? 'task is' : 'tasks are'} waiting. `}{!worker.online && 'The worker at home is not running: they will be done when it is back.'}</p>
            {worker.failed > 0 && <ActionForm action={retryAction} fields={{}} className="mt-2" button="btn btn-small">Try {worker.failed} failed {worker.failed === 1 ? 'task' : 'tasks'} again</ActionForm>}</div>}
        </aside>
      </div>
    </div>
  );
}
