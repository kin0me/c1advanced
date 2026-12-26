import type { Metadata } from 'next';
import { startPracticeAction, targetedAction } from '../../actions';
import { ActionForm } from '@/components/buttons';
import { ScaleBar } from '@/components/meter';
import { Bars, Trend } from '@/components/charts';
import { showDay } from '@/lib/plan';
import { grade, PAPER_LABEL, type ScalePaper } from '@/lib/scale';
import { PART_NAMES } from '@/lib/session';
import { TEACHABLE, topicLabel } from '@/lib/topics';
import { topicStats } from '@/lib/weakness';
import { requestedTopics } from '@/server/ai';
import { requireUser } from '@/server/auth';
import { topicEvents } from '@/server/practice';
import { calibration, estimate, overview } from '@/server/stats';

export const metadata: Metadata = { title: 'Statistics' };
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
export default async function Stats() {
  await requireUser();
  const [{ byWeek, byPart, sum }, events, est, cal, asked] = await Promise.all([overview(), topicEvents(), estimate(), calibration(), requestedTopics()]);
  const topics = topicStats(events);
  if (!sum.total) return <div className="space-y-3"><h1>Statistics</h1><div className="card space-y-3"><p>Answer some questions first. This page then shows what you get wrong most often.</p><ActionForm action={startPracticeAction} fields={{ kind: 'daily' }} button="btn btn-main">Start a 15-minute session</ActionForm></div></div>;
  const worst = topics.filter((t) => t.total >= 3 && t.wrong).sort((a, b) => b.wrong / b.total - a.wrong / a.total || b.wrong - a.wrong).slice(0, 12);
  const weeks = byWeek.map((w) => ({ label: showDay(w.week, { day: 'numeric', month: 'short' }), value: w.right / w.total, detail: `${w.right} of ${w.total} right` }));
  return (
    <div className="space-y-8">
      <h1>Statistics</h1>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{([['Questions answered', String(sum.total)], ['Right', pct(sum.right, sum.total)], ['Right answers changed to wrong', String(sum.changed)], ['Right by a guess', String(sum.guessed)]] as const).map(([k, v]) => <div key={k} className="card flex flex-col justify-between"><p className="muted text-sm">{k}</p><p className="num text-3xl font-semibold">{v}</p></div>)}</section>

      <section className="grid items-start gap-5 lg:grid-cols-2">
        <div className="card"><h2>Most often wrong</h2><p className="muted mb-4 text-sm">Share of wrong answers by topic. A lucky guess counts as wrong. Topics with fewer than three answers are left out.</p>
          {worst.length ? <Bars name="Share of wrong answers by topic" data={worst.map((t) => ({ label: topicLabel(t.topic), value: t.wrong / t.total, detail: `${t.wrong} wrong of ${t.total}` }))} /> : <p>Not enough answers yet.</p>}</div>
        <div className="space-y-5"><div className="card"><h2>Progress</h2><p className="muted mb-4 text-sm">Share of right answers, by week.</p><Trend name="Share of right answers by week" data={weeks} /></div>
          <section id="score" className="card scroll-mt-20"><h2>Estimated exam score</h2>{est.overall && <><p className="mt-1 flex items-baseline gap-2"><span className="num text-4xl font-semibold">{est.overall}</span><span>{grade(est.overall).pass ? `Grade ${grade(est.overall).grade} range` : 'Below the pass mark of 180'}, from {Object.keys(est.papers).length} of 5 papers</span></p><ScaleBar value={est.overall} /></>}{Object.keys(est.papers).length ? <ul className="my-2 divide-y divide-line">{(Object.entries(est.papers) as [ScalePaper, { scale: number; score: number; max: number }][]).map(([k, p]) => <li key={k} className="flex justify-between gap-3 py-2"><span>{PAPER_LABEL[k]}</span><span className="num">{p.score} of {p.max} marks, <strong>{p.scale === 142 ? '≤142' : p.scale}</strong></span></li>)}</ul> : <p>Take a mock exam to see an estimate.</p>}
        <p className="muted text-sm">180 is a pass (grade C), 193 is a B, 200 is an A. This is an indication, not a prediction: Cambridge advises aiming a few points above each boundary.{cal.count > 0 && ` The AI marker was tested on ${cal.count} scripts marked by Cambridge examiners: ${(Object.entries(cal.gaps) as [string, { bias: number; error: number } | null][]).filter(([, g]) => g).map(([k, g]) => `${k} is off by ${g!.error.toFixed(1)} on average (${g!.bias >= 0 ? '+' : ''}${g!.bias.toFixed(1)})`).join(', ')}, out of 5.`}</p></section>
        </div>
      </section>

      {topics.some((t) => t.weak) && <section className="card"><h2>Repeated mistakes</h2><p className="muted mb-2 text-sm">At least three errors in your last ten answers on a topic. New exercises are prepared every night; you can also ask for a set now.</p>
        <ul className="divide-y divide-line">{topics.filter((t) => t.weak).map((t) => <li key={t.topic} className="flex flex-wrap items-center gap-2 py-2"><span className="mr-auto">{topicLabel(t.topic)} <span className="muted num text-sm">{t.recentWrong} wrong in the last {t.recentTotal}</span></span>
          <ActionForm action={startPracticeAction} fields={{ kind: 'topic', topic: t.topic }} button="btn btn-small" label={`Practise: ${topicLabel(t.topic)}`}>Practise</ActionForm>
          {TEACHABLE.includes(t.topic) && (asked.includes(t.topic) ? <span className="tag min-h-9" role="status">New exercises on the way</span> : <ActionForm action={targetedAction} fields={{ topic: t.topic }} button="btn btn-small" label={`Make new exercises: ${topicLabel(t.topic)}`}>Make new exercises</ActionForm>)}</li>)}</ul></section>}

      {byPart.length > 0 && <section className="card overflow-x-auto"><h2 className="mb-2">By exam part</h2><table className="w-full min-w-[32rem] text-left"><thead className="muted text-sm"><tr><th className="py-1 font-normal">Part</th><th className="pl-4 text-right font-normal">Answered</th><th className="pl-4 text-right font-normal">Right</th><th className="pl-4 text-right font-normal">Usual time per question</th></tr></thead>
        <tbody className="num">{byPart.map((p) => <tr key={`${p.paper}${p.number}`} className="border-t border-line"><td className="py-2">{p.paper === 'rue' ? 'Reading and Use of English' : 'Listening'} {p.number} <span className="muted">{PART_NAMES[p.type]}</span></td><td className="pl-4 text-right">{p.total}</td><td className="pl-4 text-right">{pct(p.right, p.total)}</td><td className="pl-4 text-right">{p.seconds ? `${Math.round(p.seconds)} s` : '–'}</td></tr>)}</tbody></table></section>}

      <details className="card"><summary className="font-semibold">All topics as a table</summary><div className="overflow-x-auto"><table className="mt-3 w-full text-left"><thead className="muted text-sm"><tr><th className="font-normal">Topic</th><th className="pl-4 text-right font-normal">Answers</th><th className="pl-4 text-right font-normal">Wrong</th><th className="pl-4 text-right font-normal">Wrong, last 10</th></tr></thead><tbody className="num">{topics.map((t) => <tr key={t.topic} className="border-t border-line"><td className="py-1.5">{topicLabel(t.topic)}</td><td className="pl-4 text-right">{t.total}</td><td className="pl-4 text-right">{t.wrong}</td><td className="pl-4 text-right">{t.recentWrong} of {t.recentTotal}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
