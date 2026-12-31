'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { answerAction, finishPracticeAction, guessedAction, overrideAction } from '@/app/actions';
import type { Checked, PublicPart, PublicQuestion } from '@/lib/session';
import { topicLabel } from '@/lib/topics';
import { Dialog } from './dialog';
import { Feedback } from './feedback';
import { Icon } from './icons';
import { Meter } from './meter';
import { AudioPlayer } from './audio-player';
import { PartView } from './parts/part-view';
import { SaveWord } from './save-word';

export interface PracticePart { part: PublicPart; active: string[]; filled: Record<string, string>; right: string[]; source: string; transcript?: string; notes?: string }
const TYPED = new Set(['open-cloze', 'word-formation', 'transformation', 'sentence-completion']);
/** The letters can be changed until the whole exercise is checked with one button. */
const CHECKED_AT_END = new Set(['cross-text', 'multiple-matching']);

const firstOpen = (p: PracticePart, results: Record<string, Checked>) => p.active.find((id) => !results[id]) ?? p.active[0];
/** The letters that answer a question. Grammar options show no letters. */
const lettersOf = (part: PublicPart, q: PublicQuestion) => part.type === 'grammar' ? [] : part.sections && !q.options ? part.sections.map((s) => s.letter) : part.type === 'gapped-text' ? part.options!.map((o) => o.letter) : (q.options ?? []).map((_, i) => 'ABCDEFGH'[i]!);

export function PracticeRunner({ session, title, parts, initial, finished }: { session: string; title: string; parts: PracticePart[]; initial: Record<string, Checked>; finished: boolean }) {
  const [results, setResults] = useState(initial);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(Object.values(initial).map((r) => [r.id, r.value])));
  const [index, setIndex] = useState(() => Math.max(0, parts.findIndex((p) => p.active.some((id) => !initial[id]))));
  const [current, setCurrent] = useState(() => firstOpen(parts[index]!, initial));
  const [jump, setJump] = useState<{ id: string }>(), [confirm, setConfirm] = useState(false), [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(finished);
  const [pending, start] = useTransition();
  const clock = useRef(0);
  const busy = useRef(new Set<string>());
  const { part, active, filled, right, source, transcript } = parts[index]!;
  const all = useMemo(() => parts.flatMap((p) => p.active), [parts]);
  const answered = all.filter((id) => results[id]);
  const score = answered.reduce((a, id) => a + results[id]!.score, 0), max = answered.reduce((a, id) => a + results[id]!.max, 0);
  /** Letters chosen in exercises that are checked at the end, and not checked yet. */
  const waiting = parts.filter((p) => CHECKED_AT_END.has(p.part.type)).flatMap((p) => p.active.filter((id) => !results[id] && values[id]));
  const unanswered = all.length - answered.length - waiting.length;
  // The first answer includes the time spent reading the text.
  useEffect(() => { clock.current = performance.now(); }, [index]);
  const partDone = active.every((id) => results[id]);

  const submit = useCallback(async (id: string, value: string, share?: number): Promise<boolean> => {
    if (busy.current.has(id)) return false;
    busy.current.add(id); setError('');
    const now = performance.now(), spent = share ?? now - clock.current;
    clock.current = now;
    try { const r = await answerAction(session, id, value, spent); setResults((x) => ({ ...x, [id]: r }));
      // The explanation opens under the question: keep it on the screen.
      if (share === undefined && (!TYPED.has(part.type) || part.type === 'transformation')) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`q-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })));
      return true; }
    catch { setError('Your answer was not saved. Check your connection and try again.'); if (share === undefined && !TYPED.has(part.type)) setValues(({ [id]: _gone, ...rest }) => rest); return false; }
    finally { busy.current.delete(id); }
  }, [session, part.type]);

  /** Checks several answers at once: each one gets an equal share of the time. */
  const submitAll = async (ids: string[]) => {
    const share = (performance.now() - clock.current) / ids.length;
    return (await Promise.all(ids.map((id) => submit(id, values[id]!.trim(), share)))).every(Boolean);
  };

  const change = (id: string, value: string) => {
    if (results[id] || busy.current.has(id)) return;
    setValues((v) => ({ ...v, [id]: value })); setCurrent(id);
    const q = part.questions.find((x) => x.id === id)!;
    if (!TYPED.has(part.type) && !CHECKED_AT_END.has(part.type) && !(part.type === 'grammar' && !q.options) && value) void submit(id, value);
  };
  const feedback = (q: PublicQuestion) => results[q.id] && (
    <Feedback r={results[q.id]!}
      onOverride={() => overrideAction(session, q.id).then((r) => setResults((x) => ({ ...x, [q.id]: r }))).catch(() => setError('This was not saved. Try again.'))}
      onGuessed={() => guessedAction(session, q.id).then(() => setResults((x) => ({ ...x, [q.id]: { ...x[q.id]!, guessed: true } }))).catch(() => setError('This was not saved. Try again.'))} />
  );
  const remaining = active.filter((id) => !results[id] && !values[id]?.trim());
  const open = active.filter((id) => !results[id]), last = index === parts.length - 1;
  const go = (id: string) => { setCurrent(id); setJump({ id }); };
  const show = (i: number) => { setIndex(i); setCurrent(firstOpen(parts[i]!, results)); setJump(undefined); window.scrollTo(0, 0); };
  const nextOpen = () => { const from = active.indexOf(current ?? ''); const id = active.slice(from + 1).find((x) => !results[x]) ?? open[0]; if (id) go(id); };
  const checkExercise = async () => {
    setChecking(true);
    const saved = await submitAll(open);
    setChecking(false);
    if (saved && open[0]) go(open[0]);
  };
  const finish = () => start(async () => {
    // Letters chosen but not checked yet count too.
    if (waiting.length && !(await submitAll(waiting))) { setConfirm(false); return; }
    try { await finishPracticeAction(session); setConfirm(false); setDone(true); window.scrollTo(0, 0); } catch { setConfirm(false); setError('The session was not closed. Your answers are saved: try again.'); }
  });
  const askFinish = () => (unanswered > 0 ? setConfirm(true) : finish());
  const byLetter = active.some((id) => lettersOf(part, part.questions.find((q) => q.id === id)!).length > 0);

  // A to D answer the current question, Enter goes to the next one.
  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
      if (t.closest('textarea, select, summary, a') || (t instanceof HTMLInputElement && !t.readOnly)) return;
      if (e.key === 'Enter') { if (!t.closest('button') && open.length) { e.preventDefault(); nextOpen(); } return; }
      const q = part.questions.find((x) => x.id === current), letter = e.key.toUpperCase();
      if (q && active.includes(q.id) && !results[q.id] && lettersOf(part, q).includes(letter)) { e.preventDefault(); change(q.id, letter); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (done) return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="card space-y-3"><h1 className="text-xl">{title}</h1>
        {answered.length ? <><p className="flex flex-wrap items-baseline gap-x-3"><span className="num text-5xl font-semibold tracking-tight">{Math.round((score / max) * 100)}%</span><span className="num">{score} of {max} marks on {answered.length} {answered.length === 1 ? 'question' : 'questions'}</span></p><Meter value={score / max} className="h-2" /></> : <p>You have not answered any question.</p>}
        {answered.length < all.length && <p className="muted">{all.length - answered.length} left without an answer.</p>}
      </div>
      <ul className="space-y-3">{parts.map((p, i) => { const wrong = p.active.filter((id) => results[id] && (!results[id]!.correct || results[id]!.guessed)); const topics = [...new Set(wrong.flatMap((id) => results[id]!.topics.slice(0, 1)))]; return (
        <li key={p.part.id} className="card"><div className="flex items-center justify-between gap-3"><h2>{p.source}</h2><button type="button" className="btn btn-small" onClick={() => { show(i); setDone(false); }}>Look again</button></div>
          {wrong.length ? <><p className="muted">{wrong.length} to review: {wrong.length === 1 ? 'it comes' : 'they come'} back tomorrow.</p><p className="mt-2 flex flex-wrap gap-1.5">{topics.map((t) => <span key={t} className="tag">{topicLabel(t)}</span>)}</p></> : <p className="muted">Nothing to review.</p>}</li>); })}</ul>
      <div className="flex flex-wrap gap-3"><Link className="btn btn-main" href="/practice">More practice</Link><Link className="btn" href="/">Home</Link></div>
    </div>
  );

  const finishButton = (className: string) => <button type="button" className={`btn ${className}`} disabled={pending} aria-busy={pending} onClick={askFinish}>Finish</button>;
  return (
    <div className="md:flex md:h-[calc(100dvh-7.5rem)] md:flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="mr-auto text-xl">{parts.length > 1 ? title : title.replace(/^.* · /, '')}{(parts.length > 1 || source) && <span className="muted block text-sm font-normal tracking-normal">{parts.length > 1 ? `Exercise ${index + 1} of ${parts.length}: ${source}` : title.includes(' · ') ? title.split(' · ')[0] : source}</span>}</h1>
        <p className="muted num text-sm" aria-live="polite">{answered.length + waiting.length} of {all.length} answered{max > 0 && `, ${score}/${max} marks`}</p>
        <div className="flex gap-2">
          {index > 0 && <button type="button" className="btn btn-small" onClick={() => show(index - 1)}>Previous exercise</button>}
          {!last && <button type="button" className={`btn btn-small ${partDone ? 'btn-main' : ''}`} onClick={() => show(index + 1)}>Next exercise</button>}
          {(last || answered.length === all.length) && finishButton(`btn-small ${partDone ? 'btn-main' : ''}`)}
        </div>
      </div>
      <nav aria-label="Questions" className="mb-3 flex items-center gap-1.5 overflow-x-auto p-1">{active.map((id) => { const r = results[id], q = part.questions.find((x) => x.id === id)!; return (
        <button key={id} type="button" onClick={() => go(id)} aria-current={current === id ? 'true' : undefined} aria-label={`Question ${q.n}${r ? (r.correct ? ', right' : ', wrong') : waiting.includes(id) ? ', answered' : ''}`}
          className={`num flex h-9 min-w-9 shrink-0 items-center justify-center gap-0.5 rounded-lg border px-1.5 text-sm font-semibold ${r ? (r.correct ? 'border-ok bg-ok-soft text-ok' : 'border-bad bg-bad-soft text-bad') : waiting.includes(id) ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-sunken'} ${current === id ? 'ring-2 ring-accent' : ''}`}>{q.n}{r && <Icon name={r.correct ? 'right' : 'wrong'} className="size-3.5" />}</button>); })}
        {byLetter && !partDone && <span className="muted ml-auto pl-3 text-sm whitespace-nowrap max-lg:hidden">Keys: letter to answer, Enter for the next question</span>}</nav>
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft p-3 text-bad">{error}</p>}
      {part.audio && <AudioPlayer key={part.id} tracks={part.audio} />}
      <div className="card md:min-h-0 md:flex-1 md:overflow-y-auto">
        {parts[index]!.notes && <details className="mb-5 rounded-lg bg-sunken p-3"><summary className="font-semibold">Key points of this unit</summary><div className="mt-2 space-y-2">{parts[index]!.notes!.split('\n\n').map((p, i) => <p key={i}>{p.split(/(\*\*.+?\*\*)/).map((t, k) => (t.startsWith('**') ? <strong key={k}>{t.slice(2, -2)}</strong> : t.replace(/\*/g, '')))}</p>)}</div></details>}
        <PartView key={part.id} part={part} active={active} values={values} filled={filled} right={right} results={results} current={current} jump={jump} onChange={change} onFocus={setCurrent}
          onCheck={(id) => void submit(id, values[id]!.trim())} feedback={feedback}
          footer={CHECKED_AT_END.has(part.type) && !partDone && <div className="mt-4 flex flex-wrap items-center gap-3 bg-surface p-3 md:sticky md:bottom-0 md:border-t md:border-line"><button type="button" className="btn btn-main" disabled={checking || pending || remaining.length > 0} aria-busy={checking} onClick={() => void checkExercise()}>Check answers</button>
            {remaining.length > 0 && <span className="muted text-sm">{remaining.length} {remaining.length === 1 ? 'question' : 'questions'} left to answer</span>}</div>} />
        {TYPED.has(part.type) && !partDone && remaining.length === 0 && <button type="button" className="btn btn-main mt-4" onClick={() => active.filter((id) => !results[id]).forEach((id) => void submit(id, values[id]!.trim()))}>Check all answers</button>}
        {transcript && partDone && <details className="mt-6 rounded-lg bg-sunken p-4"><summary className="font-semibold">Transcript</summary><div className="prose-text mt-3">{transcript.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div></details>}
      </div>
      {partDone && <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-accent-soft p-3 md:hidden"><p className="mr-auto font-semibold">{last ? 'All answered' : 'This exercise is done'}</p>{last ? finishButton('btn-main') : <button type="button" className="btn btn-main" onClick={() => show(index + 1)}>Next exercise</button>}</div>}
      <SaveWord source={source} />
      {confirm && <Dialog label="Finish now?" onClose={() => setConfirm(false)}>
        <p className="mb-5">{unanswered} {unanswered === 1 ? 'question has' : 'questions have'} no answer yet. Only the questions you have answered count.</p>
        <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn" onClick={() => setConfirm(false)}>Go on practising</button><button type="button" className="btn btn-main" disabled={pending} aria-busy={pending} onClick={finish}>Finish</button></div></Dialog>}
    </div>
  );
}
