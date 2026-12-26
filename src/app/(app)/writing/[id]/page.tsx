import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Meter } from '@/components/meter';
import { Refresh } from '@/components/refresh';
import { getDb, writings } from '@/db';
import { countWords } from '@/lib/text';
import { topicLabel } from '@/lib/topics';
import { workerStatus } from '@/server/ai';
import { requireUser } from '@/server/auth';

export const metadata: Metadata = { title: 'Writing feedback' };
const CRITERIA = { content: 'Content', communicative: 'Communicative achievement', organisation: 'Organisation', language: 'Language' } as const;
type Key = keyof typeof CRITERIA;

/** The text with each error marked in place. A quote that cannot be found is still in the list below. */
function Marked({ text, quotes }: { text: string; quotes: string[] }) {
  const spots = quotes.map((q, i) => ({ i, start: text.indexOf(q), length: q.length })).filter((s) => s.start >= 0 && s.length).sort((a, b) => a.start - b.start);
  const out: React.ReactNode[] = []; let at = 0;
  for (const s of spots) { if (s.start < at) continue; out.push(text.slice(at, s.start), <a key={s.i} href={`#error-${s.i}`} className="rounded-sm bg-bad-soft text-bad underline decoration-2 underline-offset-4">{text.slice(s.start, s.start + s.length)}<sup className="num ml-0.5">{s.i + 1}</sup></a>); at = s.start + s.length; }
  out.push(text.slice(at));
  return <div className="max-w-[75ch] whitespace-pre-wrap leading-relaxed">{out}</div>;
}
export default async function WritingFeedback({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [[w], worker] = await Promise.all([(await getDb()).select().from(writings).where(eq(writings.id, id)), workerStatus()]);
  if (!w) notFound();
  const f = w.feedback, marked = f?.content !== undefined, words = countWords(w.text), checked = !!f && Array.isArray(f.errors);
  return (
    <div className="space-y-6"><div><Link href="/writing" className="muted text-sm underline">All writing</Link><h1 className="capitalize">{w.genre}</h1></div>
      {(!marked || !checked) && <div className="card" role="status"><p>{worker.online ? 'The AI marker is working on this text. It usually takes a few minutes.' : 'The worker at home is not running. Your text will be marked when it is back.'}</p><Refresh /></div>}
      {marked && <section className="space-y-4"><p className="num text-5xl font-semibold tracking-tight">{f.content! + f.communicative! + f.organisation! + f.language!} <span className="muted text-xl font-normal tracking-normal">of 20</span></p>
        <div className="grid gap-3 md:grid-cols-2">{(Object.keys(CRITERIA) as Key[]).map((k) => <div key={k} className="card"><h2 className="flex justify-between"><span>{CRITERIA[k]}</span><span className="num">{f[k]} of 5</span></h2><Meter value={f[k]! / 5} className="my-2" /><p>{f.comments?.[k]}</p></div>)}</div>
        <div className="grid gap-3 md:grid-cols-2"><div className="card"><h2>What works</h2><ul className="mt-1 list-disc pl-5">{f.strengths?.map((s) => <li key={s}>{s}</li>)}</ul></div><div className="card"><h2>What to work on</h2><ul className="mt-1 list-disc pl-5">{f.improvements?.map((s) => <li key={s}>{s}</li>)}</ul></div></div>
        <p className="muted text-sm">Marked by AI with the official assessment scales. See Statistics for how close it comes to Cambridge examiners.</p></section>}
      <section className="card"><h2 className="mb-3">Your text <span className="muted num text-sm font-normal">{words} words{words < 220 ? ', below the range of 220 to 260' : words > 260 ? ', above the range of 220 to 260' : ''}</span></h2><Marked text={w.text} quotes={(f?.errors ?? []).map((e) => e.quote)} /></section>
      {checked && f.errors!.length > 0 && <section><h2 className="mb-2">Corrections</h2><ol className="space-y-3">{f.errors!.map((e, i) => <li key={i} id={`error-${i}`} className="card scroll-mt-20 target:border-accent"><p><span className="num mr-2 font-semibold">{i + 1}</span><s className="text-bad">{e.quote}</s> <span aria-hidden>→</span> <strong className="text-ok">{e.correction}</strong></p><p>{e.explanation}</p><p className="muted text-sm">{topicLabel(e.topic)}</p></li>)}</ol></section>}
      <details className="card"><summary className="font-semibold">Task</summary><p className="mt-2 whitespace-pre-wrap">{w.prompt}</p></details></div>
  );
}
