'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveExamAction, submitExamAction } from '@/app/actions';
import type { WritingSet } from '@/lib/content-schema';
import { PAPER_NAME, type ExamPaper, type Highlight, type PublicPart, type SessionState } from '@/lib/session';
import { countWords } from '@/lib/text';
import { PartView } from '../parts/part-view';
import { selectionRanges } from '../parts/passage';
import { ExamAudio } from './exam-audio';
import { applyPrefs, clearPrefs, type Contrast, type Size } from './prefs';
import { Timer } from './timer';
import { WritingPaper } from './writing-paper';

interface Props { session: string; title: string; paper: ExamPaper; parts: PublicPart[]; writing?: WritingSet; initial: SessionState; endsAt: number; serverNow: number }

export function ExamRunner({ session, title, paper, parts, writing, initial, endsAt, serverNow }: Props) {
  const [state, setState] = useState(initial);
  const [index, setIndex] = useState(0);
  const [current, setCurrent] = useState(parts[0]?.questions[0]?.id);
  const [offset] = useState(() => serverNow - Date.now());
  const [status, setStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [confirm, setConfirm] = useState(false), [sending, setSending] = useState(false), [settings, setSettings] = useState(false);
  const [size, setSize] = useState<Size>('normal'), [contrast, setContrast] = useState<Contrast>('standard');
  const [selection, setSelection] = useState<{ x: number; y: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const latest = useRef(state), dirty = useRef(false), closed = useRef(false);
  const key = `exam-${session}`;

  const update = useCallback((change: (s: SessionState) => SessionState) => {
    setState((s) => { const next = { ...change(s), at: Date.now() }; latest.current = next; dirty.current = true; try { localStorage.setItem(key, JSON.stringify({ state: next })); } catch { /* storage may be full or blocked */ } return next; });
  }, [key]);

  // A crash or a lost connection must not lose work: the local copy is used when it holds more.
  useEffect(() => {
    try {
      const local = JSON.parse(localStorage.getItem(key) ?? 'null') as { state: SessionState } | null;
      if (local && (local.state.at ?? 0) > (initial.at ?? 0)) { latest.current = local.state; dirty.current = true; setState(local.state); }
    } catch { /* ignore a damaged copy */ }
  }, [key, initial.at]);

  const save = useCallback(async () => {
    if (!dirty.current || closed.current) return;
    dirty.current = false; setStatus('saving');
    try { await saveExamAction(session, latest.current); setStatus('saved'); } catch { dirty.current = true; setStatus('offline'); }
  }, [session]);
  useEffect(() => {
    const t = setInterval(() => void save(), 4000);
    const onHide = () => { if (document.visibilityState === 'hidden') void save(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onHide); };
  }, [save]);
  useEffect(() => {
    if (!current || paper === 'writing') return;
    const t = setInterval(() => { if (document.visibilityState === 'visible' && !closed.current) update((s) => ({ ...s, times: { ...s.times, [current]: (s.times?.[current] ?? 0) + 5000 } })); }, 5000);
    return () => clearInterval(t);
  }, [current, paper, update]);
  useEffect(() => { applyPrefs(size, contrast); return clearPrefs; }, [size, contrast]);

  const submit = useCallback(async () => {
    if (closed.current) return;
    closed.current = true; setSending(true);
    for (let attempt = 0; ; attempt++) {
      try { await submitExamAction(session, latest.current); localStorage.removeItem(key); return; }
      catch (e) {
        if (e instanceof Error && e.message.includes('NEXT_REDIRECT')) { localStorage.removeItem(key); throw e; }
        setStatus('offline'); await new Promise((r) => setTimeout(r, Math.min(15_000, 2000 * (attempt + 1))));
      }
    }
  }, [key, session]);

  const answer = (id: string, value: string) => {
    if (sending) return;
    const choice = !!value && /^[A-H]$/.test(value);
    update((s) => ({ ...s, values: { ...s.values, [id]: value }, first: choice && s.first?.[id] === undefined ? { ...s.first, [id]: value } : s.first }));
    setCurrent(id);
  };
  const go = (id: string) => {
    const i = parts.findIndex((p) => p.questions.some((q) => q.id === id));
    setIndex(i); setCurrent(id); setSelection(null);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.getElementById(`q-${id}`) ?? document.querySelector<HTMLElement>(`[data-q="${id}"]`);
      el?.scrollIntoView({ block: 'center' });
      document.querySelector<HTMLElement>(`input[data-q="${id}"], select[data-q="${id}"]`)?.focus({ preventScroll: true });
    }));
  };
  const all = useMemo(() => parts.flatMap((p) => p.questions.map((q) => q.id)), [parts]);
  const step = (d: number) => { const next = all[all.indexOf(current ?? '') + d]; if (next) go(next); };
  const answered = (id: string) => !!state.values[id]?.trim();
  const missing = paper === 'writing' ? 0 : all.filter((id) => !answered(id)).length;

  const onPointerUp = () => setTimeout(() => {
    if (paper === 'listening' || !selectionRanges().length) { setSelection(null); return; }
    const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
    setSelection({ x: Math.min(window.innerWidth - 190, Math.max(8, r.left)), y: Math.max(60, r.top - 48) });
  }, 10);
  const highlight = (withNote: boolean) => {
    const made: Highlight[] = selectionRanges().map((r) => ({ id: crypto.randomUUID(), ...r }));
    if (made.length) { update((s) => ({ ...s, highlights: [...(s.highlights ?? []), ...made] })); if (withNote) setNote(made[0]!.id); }
    window.getSelection()?.removeAllRanges(); setSelection(null);
  };
  const editing = state.highlights?.find((h) => h.id === note);
  const part = parts[index];

  return (
    <div className="flex h-dvh flex-col bg-bg" onPointerUp={onPointerUp}>
      <header className="flex flex-wrap items-center gap-x-2 border-b border-line bg-surface px-3 py-1.5 sm:gap-x-3">
        <p className="mr-auto min-w-0 truncate font-semibold"><span className="hidden sm:inline">{title}</span><span className="sr-only sm:hidden">{PAPER_NAME[paper]}</span></p>
        {status === 'offline' && <span className="text-sm text-bad" role="alert">Not saved: check your connection</span>}
        {paper !== 'listening' && <Timer endsAt={endsAt} offset={offset} onEnd={() => void submit()} />}
        <button type="button" className="btn btn-small" aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
        <button type="button" className="btn btn-small btn-main" disabled={sending} onClick={() => setConfirm(true)}>{sending ? 'Sending' : <span>Finish<span className="max-sm:sr-only"> test</span></span>}</button>
      </header>
      {settings && (
        <div className="flex flex-wrap gap-4 border-b border-line bg-surface px-3 py-2">
          <label className="flex items-center gap-2">Text size<select className="field min-h-10" value={size} onChange={(e) => setSize(e.target.value as Size)}><option value="normal">Standard</option><option value="large">Large</option><option value="xlarge">Extra large</option></select></label>
          <label className="flex items-center gap-2">Contrast<select className="field min-h-10" value={contrast} onChange={(e) => setContrast(e.target.value as Contrast)}><option value="standard">Black on white</option><option value="black">White on black</option><option value="yellow">Yellow on black</option></select></label>
        </div>
      )}
      {paper === 'listening' && <ExamAudio tracks={parts.flatMap((p) => p.audio!.map((src) => ({ src, part: p.number })))} session={session} start={state.track ?? 0} onTrack={(track, partNumber) => { update((s) => ({ ...s, track })); const i = parts.findIndex((p) => p.number === partNumber); setIndex((old) => (i > old ? i : old)); }} onEnd={() => void submit()} />}

      <main className="min-h-0 flex-1 overflow-y-auto bg-surface p-4 md:p-5">
        {paper === 'writing' ? <WritingPaper set={writing!} value={state.writing!} disabled={sending} onChange={(w) => update((s) => ({ ...s, writing: w }))} />
          : <><h1 className="mb-3 text-lg md:hidden">Part {part!.number}</h1><div className="md:h-full"><PartView key={part!.id} part={part!} active={part!.questions.map((q) => q.id)} values={state.values} current={current} disabled={sending} onChange={answer} onFocus={setCurrent} highlights={state.highlights} onHighlight={setNote} pane="text" /></div></>}
      </main>

      {paper !== 'writing' && (
        <nav aria-label="Questions" className="flex items-center gap-2 border-t border-line bg-surface px-2 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))]">
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {parts.map((p, i) => (
              <div key={p.id} className="flex shrink-0 items-center">
                <button type="button" onClick={() => go(p.questions[0]!.id)} className={`min-h-11 rounded-lg px-2 text-sm font-semibold ${i === index ? '' : 'muted hover:bg-sunken'}`}>Part {p.number}{i !== index && <span className="num ml-1 font-normal">{p.questions.filter((q) => answered(q.id)).length}/{p.questions.length}</span>}</button>
                {i === index && p.questions.map((q) => (
                  <button key={q.id} type="button" onClick={() => go(q.id)} aria-label={`Question ${q.n}${answered(q.id) ? ', answered' : ''}`} aria-current={current === q.id ? 'true' : undefined} className={`num min-h-11 min-w-8 text-sm ${current === q.id ? 'rounded bg-accent text-accent-ink' : 'hover:bg-sunken'}`}>
                    <span className={`mx-auto mb-1 block h-1 w-5 rounded-full ${answered(q.id) ? (current === q.id ? 'bg-accent-ink' : 'bg-ink') : 'bg-line'}`} />{q.n}</button>
                ))}
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-small" aria-label="Previous question" disabled={current === all[0]} onClick={() => step(-1)}>←</button>
          <button type="button" className="btn btn-small" aria-label="Next question" disabled={current === all.at(-1)} onClick={() => step(1)}>→</button>
        </nav>
      )}

      {selection && <div className="fixed z-30 flex gap-1 rounded-lg border border-line bg-surface p-1 shadow-lg" style={{ left: selection.x, top: selection.y }} onPointerUp={(e) => e.stopPropagation()} onPointerDown={(e) => e.preventDefault()}>
        <button type="button" className="btn btn-small" onClick={() => highlight(false)}>Highlight</button><button type="button" className="btn btn-small" onClick={() => highlight(true)}>Note</button></div>}
      {editing && <Dialog label="Highlight" onClose={() => setNote(null)}>
        <p className="mb-3 line-clamp-3 italic">{editing.text}</p>
        <textarea autoFocus aria-label="Note" className="field h-28 w-full" placeholder="Write a note" value={editing.note ?? ''} spellCheck={false} onChange={(e) => update((s) => ({ ...s, highlights: s.highlights!.map((h) => (h.id === editing.id ? { ...h, note: e.target.value } : h)) }))} />
        <div className="mt-3 flex justify-between gap-2"><button type="button" className="btn" onClick={() => { update((s) => ({ ...s, highlights: s.highlights!.filter((h) => h.id !== editing.id) })); setNote(null); }}>Remove highlight</button><button type="button" className="btn btn-main" onClick={() => setNote(null)}>Close</button></div>
      </Dialog>}
      {confirm && !sending && <Dialog label="Finish the test?" onClose={() => setConfirm(false)}>
        <p className="mb-4">{paper === 'writing' ? `Part 1 has ${countWords(state.writing!.part1)} words and Part 2 has ${countWords(state.writing!.part2)}.` : missing ? `${missing} ${missing === 1 ? 'question has' : 'questions have'} no answer. A wrong answer costs nothing, so answer them all.` : 'You have answered every question.'} You cannot come back after this.</p>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setConfirm(false)}>Go back to the test</button><button type="button" className="btn btn-main" onClick={() => void submit()}>Finish test</button></div>
      </Dialog>}
    </div>
  );
}

export function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return <dialog ref={ref} aria-label={label} onClose={onClose} onPointerUp={(e) => e.stopPropagation()} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-ink backdrop:bg-black/50"><h2 className="mb-3">{label}</h2>{children}</dialog>;
}
