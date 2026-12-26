import Link from 'next/link';
import { inArray } from 'drizzle-orm';
import { retryAction, startPracticeAction } from '../actions';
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
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      <section className="space-y-5">
        <div><p className="text-5xl font-semibold tracking-tight">{left > 0 ? `${left} days` : left === 0 ? 'Today' : 'Done'}</p>
          <p className="muted">{left > 0 ? 'until C1 Advanced, Tuesday 2 March 2027' : left === 0 ? 'is the day of your exam. Good luck!' : 'The exam is behind you.'}{week.streak > 1 ? `. ${week.streak} days of practice in a row` : ''}</p></div>
        <form action={startPracticeAction} className="card flex flex-wrap items-center gap-4"><input type="hidden" name="kind" value="daily" />
          <div className="mr-auto"><h2>Today&rsquo;s session</h2><p className="muted">About 15 minutes: {[due.length && `${Math.min(8, due.length)} past mistakes`, weak.length && 'your weak topics', 'a new text'].filter(Boolean).join(', ')}</p></div><button className="btn btn-main">Start</button></form>
        {weak.length > 0 && <div className="card"><h2 className="mb-2">Repeated mistakes</h2><ul className="divide-y divide-line">{weak.map((t) => (
          <li key={t.topic} className="flex items-center gap-3 py-2"><span className="mr-auto">{topicLabel(t.topic)} <span className="muted num text-sm">{t.recentWrong} wrong in the last {t.recentTotal}</span></span>
            <form action={startPracticeAction}><input type="hidden" name="kind" value="topic" /><input type="hidden" name="topic" value={t.topic} /><button className="btn btn-small">Practise</button></form></li>))}</ul></div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <form action={startPracticeAction}><input type="hidden" name="kind" value="review" /><button className="btn w-full" disabled={!due.length}>{due.length ? `Review ${due.length} past ${due.length === 1 ? 'mistake' : 'mistakes'}` : 'No mistakes due today'}</button></form>
          <Link className="btn" href="/vocabulary">{words.length ? `Revise ${words.length} ${words.length === 1 ? 'word' : 'words'}` : 'Vocabulary notebook'}</Link>
        </div>
      </section>
      <aside className="space-y-5">
        {goals.length > 0 && <div className="card"><h2 className="mb-2">This week</h2><ul className="space-y-2">{goals.map((g) => { const done = week.done[g.id]; return (
          <li key={g.id}><Link href={g.href} className="flex justify-between gap-3 hover:underline"><span>{g.label}</span><span className={`num ${done >= g.target ? 'font-semibold text-ok' : ''}`}>{done} of {g.target}{done >= g.target ? ' ✓' : ''}</span></Link></li>); })}</ul></div>}
        {next && left > 0 && <div className="card"><h2>Next mock exam</h2><p>{next.title}</p><p className="muted">{next.to < week.today ? `Was planned for ${showDay(next.from)}. Take it as soon as you can.` : `${showDay(next.from)} to ${showDay(next.to)}`}</p><Link className="btn btn-small mt-3" href="/exam">Open mock exams</Link></div>}
        <div className="card"><h2>Estimated score</h2>{est.overall ? <><p className="text-4xl font-semibold">{est.overall}</p><p>{grade(est.overall).pass ? `Grade ${grade(est.overall).grade} range` : 'Below the pass mark of 180'}</p></> : <p className="muted">Take a mock exam with Reading, Use of English and one more paper to see it.</p>}<Link className="mt-2 inline-block underline" href="/stats">Statistics</Link></div>
        {(worker.waiting > 0 || worker.failed > 0) && <div className="card text-sm"><p>{worker.waiting > 0 && `${worker.waiting} AI ${worker.waiting === 1 ? 'task is' : 'tasks are'} waiting. `}{!worker.online && 'The worker at home is not running: they will be done when it is back.'}</p>
          {worker.failed > 0 && <form action={retryAction} className="mt-2"><button className="btn btn-small">Try {worker.failed} failed {worker.failed === 1 ? 'task' : 'tasks'} again</button></form>}</div>}
      </aside>
    </div>
  );
}
