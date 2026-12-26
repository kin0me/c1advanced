'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { answerAction, finishPracticeAction, guessedAction, overrideAction } from '@/app/actions';
import type { Checked, PublicPart, PublicQuestion } from '@/lib/session';
import { Feedback } from './feedback';
import { AudioPlayer } from './audio-player';
import { PartView } from './parts/part-view';
import { SaveWord } from './save-word';

export interface PracticePart { part: PublicPart; active: string[]; filled: Record<string, string>; source: string; transcript?: string; notes?: string }
const TYPED = new Set(['open-cloze', 'word-formation', 'transformation', 'sentence-completion']);

export function PracticeRunner({ session, title, parts, initial, finished }: { session: string; title: string; parts: PracticePart[]; initial: Record<string, Checked>; finished: boolean }) {
  const [results, setResults] = useState(initial);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(Object.values(initial).map((r) => [r.id, r.value])));
  const [index, setIndex] = useState(() => Math.max(0, parts.findIndex((p) => p.active.some((id) => !initial[id]))));
  const [current, setCurrent] = useState<string>();
  const [error, setError] = useState('');
  const [done, setDone] = useState(finished);
  const [pending, start] = useTransition();
  const clock = useRef(0);
  const busy = useRef(new Set<string>());
  const { part, active, filled, source, transcript } = parts[index]!;
  const all = useMemo(() => parts.flatMap((p) => p.active), [parts]);
  const answered = all.filter((id) => results[id]);
  const score = answered.reduce((a, id) => a + results[id]!.score, 0), max = answered.reduce((a, id) => a + results[id]!.max, 0);
  // The first answer includes the time spent reading the text.
  useEffect(() => { clock.current = performance.now(); }, [index]);
  const partDone = active.every((id) => results[id]);

  const submit = useCallback(async (id: string, value: string) => {
    if (busy.current.has(id)) return;
    busy.current.add(id); setError('');
    const now = performance.now(), spent = now - clock.current;
    clock.current = now;
    try { const r = await answerAction(session, id, value, spent); setResults((x) => ({ ...x, [id]: r })); }
    catch { setError('Your answer was not saved. Check your connection and try again.'); if (!TYPED.has(part.type)) setValues(({ [id]: _gone, ...rest }) => rest); }
    finally { busy.current.delete(id); }
  }, [session, part.type]);

  const change = (id: string, value: string) => {
    if (results[id] || busy.current.has(id)) return;
    setValues((v) => ({ ...v, [id]: value })); setCurrent(id);
    const q = part.questions.find((x) => x.id === id)!;
    if (!TYPED.has(part.type) && !(part.type === 'grammar' && !q.options) && value) void submit(id, value);
  };
  const feedback = (q: PublicQuestion) => results[q.id] && (
    <Feedback r={results[q.id]!}
      onOverride={() => overrideAction(session, q.id).then((r) => setResults((x) => ({ ...x, [q.id]: r }))).catch(() => setError('This was not saved. Try again.'))}
      onGuessed={() => guessedAction(session, q.id).then(() => setResults((x) => ({ ...x, [q.id]: { ...x[q.id]!, guessed: true } }))).catch(() => setError('This was not saved. Try again.'))} />
  );
  const remaining = active.filter((id) => !results[id] && !values[id]?.trim());

  if (done) return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1>{title}</h1>
      <p className="card text-lg"><strong className="num">{score} of {max}</strong> marks on {answered.length} questions.</p>
      <ul className="space-y-3">{parts.map((p, i) => { const wrong = p.active.filter((id) => results[id] && (!results[id]!.correct || results[id]!.guessed)); return (
        <li key={p.part.id} className="card"><div className="flex items-center justify-between gap-3"><h2>{p.source}</h2><button type="button" className="btn btn-small" onClick={() => { setIndex(i); setDone(false); }}>Look again</button></div>
          {wrong.length ? <p className="muted">{wrong.length} to review: they come back tomorrow.</p> : <p className="muted">Nothing to review.</p>}</li>); })}</ul>
      <div className="flex flex-wrap gap-3"><Link className="btn btn-main" href="/practice">More practice</Link><Link className="btn" href="/">Home</Link></div>
    </div>
  );

  return (
    <div className="md:flex md:h-[calc(100dvh-7.5rem)] md:flex-col">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="mr-auto text-xl">{parts.length > 1 ? `${title}: ${source}` : title}</h1>
        <p className="muted num" aria-live="polite">{answered.length} of {all.length} answered{max > 0 && `, ${score}/${max} marks`}</p>
        {parts.length > 1 && index > 0 && <button type="button" className="btn btn-small" onClick={() => setIndex(index - 1)}>Previous text</button>}
        {index < parts.length - 1 && <button type="button" className={`btn btn-small ${partDone ? 'btn-main' : ''}`} onClick={() => { setIndex(index + 1); window.scrollTo(0, 0); }}>Next text</button>}
        {(index === parts.length - 1 || answered.length === all.length) && <button type="button" className={`btn btn-small ${partDone ? 'btn-main' : ''}`} disabled={pending} onClick={() => start(async () => { await finishPracticeAction(session); setDone(true); window.scrollTo(0, 0); })}>Finish</button>}
      </div>
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft p-3 text-bad">{error}</p>}
      {part.audio && <AudioPlayer key={part.id} tracks={part.audio} />}
      <div className="card md:min-h-0 md:flex-1 md:overflow-y-auto">
        {parts[index]!.notes && <details className="mb-5 rounded-lg bg-sunken p-3"><summary className="font-semibold">Key points of this unit</summary><div className="mt-2 space-y-2">{parts[index]!.notes!.split('\n\n').map((p, i) => <p key={i}>{p.split(/(\*\*.+?\*\*)/).map((t, k) => (t.startsWith('**') ? <strong key={k}>{t.slice(2, -2)}</strong> : t.replace(/\*/g, '')))}</p>)}</div></details>}
        <PartView key={part.id} part={part} active={active} values={values} filled={filled} results={results} current={current} onChange={change} onFocus={setCurrent}
          onCheck={(id) => void submit(id, values[id]!.trim())} feedback={feedback} />
        {TYPED.has(part.type) && !partDone && remaining.length === 0 && <button type="button" className="btn btn-main mt-4" onClick={() => active.filter((id) => !results[id]).forEach((id) => void submit(id, values[id]!.trim()))}>Check all answers</button>}
        {transcript && partDone && <details className="mt-6 rounded-lg bg-sunken p-4"><summary className="font-semibold">Transcript</summary><div className="prose-text mt-3">{transcript.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div></details>}
      </div>
      <SaveWord source={source} />
    </div>
  );
}
