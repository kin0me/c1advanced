import type { Metadata } from 'next';
import { startPracticeAction } from '../../actions';
import { ActionForm } from '@/components/buttons';
import { Icon } from '@/components/icons';
import { Meter } from '@/components/meter';
import { PART_NAMES } from '@/lib/session';
import { TOPICS, type Topic } from '@/lib/topics';
import { topicStats } from '@/lib/weakness';
import { requireUser } from '@/server/auth';
import { listParts, openTopics, type PartSummary } from '@/server/content';
import { dueReviews, topicEvents } from '@/server/practice';

export const metadata: Metadata = { title: 'Practice' };

const share = (right: number, answered: number) => `${Math.round((right / answered) * 100)}%`;
function PartButton({ p, label }: { p: PartSummary; label: string }) {
  return (
    <ActionForm action={startPracticeAction} fields={{ kind: 'part', id: p.id }} button="btn w-full justify-between gap-3 text-left">
      <span className="flex min-w-0 items-center gap-2">{p.answered === p.total && <Icon name="right" className="size-4 text-ok" />}<span>{label}</span></span>
      <span className="muted num shrink-0 text-sm font-normal">{p.answered === p.total ? `${p.right}/${p.total} right` : p.answered ? `${p.answered} of ${p.total} done` : `${p.total} questions`}</span>
    </ActionForm>
  );
}
function Fold({ title, list, label }: { title: React.ReactNode; list: PartSummary[]; label: (p: PartSummary) => string }) {
  const answered = list.reduce((a, p) => a + p.answered, 0), right = list.reduce((a, p) => a + p.right, 0);
  return (
    <details className="card p-0"><summary className="min-h-14 px-4 py-2 hover:bg-sunken"><span className="min-w-0 flex-1">{title}</span>
      {answered > 0 ? <span className="flex shrink-0 items-center gap-2"><Meter value={right / answered} className="w-16 max-sm:hidden" /><span className="num muted w-20 text-right text-sm">{share(right, answered)} right</span></span> : <span className="muted text-sm">New</span>}</summary>
      <div className="grid gap-2 border-t border-line p-3">{list.map((p) => <PartButton key={p.id} p={p} label={label(p)} />)}</div></details>
  );
}

export default async function Practice({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  await requireUser();
  const [{ empty }, parts, due, events, open] = await Promise.all([searchParams, listParts(), dueReviews(50), topicEvents(), openTopics()]);
  const stats = topicStats(events);
  const exam = parts.filter((p) => p.kind === 'exam' || p.kind === 'extra'), units = parts.filter((p) => p.kind === 'grammar'), ai = parts.filter((p) => p.kind === 'ai');
  const papers = ([['rue', 'Reading and Use of English'], ['listening', 'Listening']] as const).map(([paper, name]) => { const list = exam.filter((p) => p.paper === paper); return { name, list, numbers: [...new Set(list.map((p) => p.number))].sort((a, b) => a - b) }; }).filter((p) => p.list.length);
  // Repeated mistakes first in each group. A topic without questions would lead nowhere.
  const topics = (Object.entries(TOPICS) as [Topic, (typeof TOPICS)[Topic]][]).filter(([id]) => open.includes(id)).map(([id, t]) => ({ id, ...t, stat: stats.find((x) => x.topic === id) })).sort((a, b) => Number(!!b.stat?.weak) - Number(!!a.stat?.weak));
  const groups = [...new Set(Object.values(TOPICS).map((t) => t.group))].filter((g) => topics.some((t) => t.group === g));
  const jumps = [ai.length && ['made', 'Made for you'], papers.length && ['parts', 'Exam parts'], units.length && ['units', 'Grammar units'], groups.length && ['topics', 'Topics']].filter((x): x is string[] => !!x);
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h1>Practice</h1>
        {empty && <p role="status" className="rounded-lg bg-sunken p-3">There is nothing to practise there yet. Choose another part.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <ActionForm action={startPracticeAction} fields={{ kind: 'daily' }} button="btn btn-main min-h-14 w-full">Start today&rsquo;s 15-minute session</ActionForm>
          <ActionForm action={startPracticeAction} fields={{ kind: 'review' }} disabled={!due.length} button="btn min-h-14 w-full">{due.length ? `Review past mistakes (${due.length === 50 ? '50+' : due.length} due)` : 'No past mistakes due today'}</ActionForm>
        </div>
        {jumps.length > 1 && <nav aria-label="On this page" className="flex flex-wrap gap-2">{jumps.map(([id, label]) => <a key={id} href={`#${id}`} className="flex min-h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-sunken">{label}</a>)}</nav>}
      </div>

      {ai.length > 0 && <section id="made" className="scroll-mt-20 space-y-3"><div><h2>Made for your repeated mistakes</h2><p className="muted text-sm">Written by AI and checked by a second blind answer. Never counted in your estimated exam score.</p></div>
        <div className="grid gap-2 md:grid-cols-2">{ai.slice(-8).reverse().map((p) => <PartButton key={p.id} p={p} label={p.title ?? 'Targeted practice'} />)}</div></section>}

      {papers.length > 0 && <section id="parts" className="scroll-mt-20 space-y-5">
        <div><h2>By exam part</h2><p className="muted text-sm">&ldquo;Original exercises&rdquo; were written for this app in the style of the exam. They are not official.</p></div>
        {papers.map((paper) => (
          <div key={paper.name}><h3 className="muted mb-2 font-semibold">{paper.name}</h3>
            <div className="grid items-start gap-2 lg:grid-cols-2">{paper.numbers.map((n) => { const list = paper.list.filter((p) => p.number === n); return (
              <Fold key={n} list={list} title={<><span className="block font-semibold">Part {n}</span><span className="muted block text-sm">{PART_NAMES[list[0]!.type]}</span></>} label={(p) => `${p.testTitle}${p.title ? `: ${p.title}` : ''}`} />); })}</div></div>))}
      </section>}

      {units.length > 0 && <section id="units" className="scroll-mt-20 space-y-3">
        <h2>Grammar units</h2>
        <div className="grid items-start gap-2 lg:grid-cols-2">{[...new Set(units.map((u) => u.testId))].map((id) => { const list = units.filter((u) => u.testId === id); return <Fold key={id} list={list} title={<span className="font-semibold">{list[0]!.testTitle.replace(/^Grammar: /, '')}</span>} label={(p) => `${p.number}. ${p.title ?? ''}`} />; })}</div>
      </section>}

      {groups.length > 0 && <section id="topics" className="scroll-mt-20 space-y-4">
        <div><h2>By topic</h2><p className="muted text-sm">Ten questions, starting with those you have not seen. The percentage is your share of right answers in the last ten.</p></div>
        {groups.map((g) => (
          <div key={g}><h3 className="muted mb-2 font-semibold">{g}</h3><div className="flex flex-wrap gap-2">{topics.filter((t) => t.group === g).map(({ id, label, stat }) => (
            <ActionForm key={id} action={startPracticeAction} fields={{ kind: 'topic', topic: id }} button={`btn px-3 text-sm ${stat?.weak ? 'border-bad' : ''}`}>
              {stat?.weak && <Icon name="repeat" className="size-4 text-bad" />}<span className="text-left">{label}{stat?.weak && <span className="sr-only">, repeated mistake</span>}</span>{stat && <span className={`num font-normal ${stat.weak ? 'text-bad' : 'muted'}`}>{share(stat.recentAccuracy, 1)}</span>}</ActionForm>))}
          </div></div>
        ))}
        {topics.some((t) => t.stat?.weak) && <p className="muted flex items-center gap-2 text-sm"><Icon name="repeat" className="size-4 text-bad" />Repeated mistake: three errors or more in the last ten answers.</p>}
      </section>}
    </div>
  );
}
