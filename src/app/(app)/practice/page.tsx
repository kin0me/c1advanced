import type { Metadata } from 'next';
import { startPracticeAction } from '../../actions';
import { PART_NAMES } from '@/lib/session';
import { TOPICS, type Topic } from '@/lib/topics';
import { topicStats } from '@/lib/weakness';
import { requireUser } from '@/server/auth';
import { listParts, type PartSummary } from '@/server/content';
import { dueReviews, topicEvents } from '@/server/practice';

export const metadata: Metadata = { title: 'Practice' };

function Start({ fields, children, main, className = '' }: { fields: Record<string, string>; children: React.ReactNode; main?: boolean; className?: string }) {
  return <form action={startPracticeAction} className={className}>{Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<button className={`btn w-full ${main ? 'btn-main' : ''}`}>{children}</button></form>;
}
function PartButton({ p, label }: { p: PartSummary; label: string }) {
  return (
    <Start fields={{ kind: 'part', id: p.id }}>
      <span className="flex w-full items-center justify-between gap-3 text-left"><span>{label}</span>
        <span className="muted num shrink-0 text-sm font-normal">{p.answered ? `${p.right}/${p.total} right` : `${p.total} questions`}</span></span>
    </Start>
  );
}

export default async function Practice({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  await requireUser();
  const [{ empty }, parts, due, events] = await Promise.all([searchParams, listParts(), dueReviews(50), topicEvents()]);
  const stats = topicStats(events);
  const exam = parts.filter((p) => p.kind === 'exam'), units = parts.filter((p) => p.kind === 'grammar'), ai = parts.filter((p) => p.kind === 'ai');
  const types = [...new Map(exam.map((p) => [`${p.paper}-${p.number}`, p])).values()].sort((a, b) => (a.paper === b.paper ? a.number - b.number : a.paper === 'rue' ? -1 : 1));
  const groups = [...new Set(Object.values(TOPICS).map((t) => t.group))];
  return (
    <div className="space-y-8">
      <h1>Practice</h1>
      {empty && <p role="status" className="rounded-lg bg-sunken p-3">There is nothing to practise there yet. Choose another part.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Start main fields={{ kind: 'daily' }}>Start today&rsquo;s 15-minute session</Start>
        <Start fields={{ kind: 'review' }}>Review past mistakes ({due.length === 50 ? '50+' : due.length} due)</Start>
      </div>

      {ai.length > 0 && <section className="space-y-3"><h2>Made for your repeated mistakes</h2><p className="muted text-sm">Written by AI and checked by a second blind answer. Never counted in your estimated exam score.</p>
        <div className="grid gap-2 md:grid-cols-2">{ai.slice(-8).reverse().map((p) => <PartButton key={p.id} p={p} label={p.title ?? 'Targeted practice'} />)}</div></section>}

      <section className="space-y-3">
        <h2>By exam part</h2>
        <div className="space-y-2">{types.map((t) => {
          const list = exam.filter((p) => p.paper === t.paper && p.number === t.number);
          const answered = list.reduce((a, p) => a + p.answered, 0), right = list.reduce((a, p) => a + p.right, 0);
          return (
            <details key={`${t.paper}-${t.number}`} className="card p-0">
              <summary className="flex min-h-12 items-center justify-between gap-3 px-4 py-2"><span><span className="font-semibold">{t.paper === 'rue' ? 'Reading and Use of English' : 'Listening'} {t.number}</span> <span className="muted">{PART_NAMES[t.type]}</span></span>
                {answered > 0 && <span className="num muted shrink-0 text-sm">{Math.round((right / answered) * 100)}% right</span>}</summary>
              <div className="grid gap-2 border-t border-line p-3 md:grid-cols-2">{list.map((p) => <PartButton key={p.id} p={p} label={`${p.testTitle}${p.title ? `: ${p.title}` : ''}`} />)}</div>
            </details>
          );
        })}</div>
      </section>

      <section className="space-y-3">
        <h2>Grammar units</h2>
        {[...new Set(units.map((u) => u.testId))].map((id) => { const list = units.filter((u) => u.testId === id); return (
          <details key={id} className="card p-0"><summary className="min-h-12 px-4 py-3 font-semibold">{list[0]!.testTitle}</summary>
            <div className="grid gap-2 border-t border-line p-3 md:grid-cols-2">{list.map((p) => <PartButton key={p.id} p={p} label={`${p.number}. ${p.title ?? ''}`} />)}</div></details>); })}
      </section>

      <section className="space-y-4">
        <h2>By topic</h2>
        <p className="muted text-sm">Ten questions, starting with those you have not seen.</p>
        {groups.map((g) => (
          <div key={g}><h3 className="mb-2 font-semibold">{g}</h3><div className="flex flex-wrap gap-2">
            {(Object.entries(TOPICS) as [Topic, (typeof TOPICS)[Topic]][]).filter(([, t]) => t.group === g).map(([id, t]) => { const s = stats.find((x) => x.topic === id); return (
              <Start key={id} fields={{ kind: 'topic', topic: id }}><span className={s?.weak ? 'text-bad' : ''}>{t.label}{s && <span className="num ml-2 font-normal opacity-75">{Math.round(s.recentAccuracy * 100)}%</span>}</span></Start>); })}
          </div></div>
        ))}
      </section>
    </div>
  );
}
