'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog } from './dialog';
import { Icon } from './icons';
import { Meter } from './meter';

export interface SpeakingTask { id: string; testId: string; title: string; about: string; prep: number; steps: { text: string; seconds: number }[]; prompts?: { centre: string; around: string[] }; images?: string[]; questions?: string[] }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s % 60))).padStart(2, '0')}`;
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

export function SpeakingRunner({ task, onClose }: { task: SpeakingTask; onClose: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<'ready' | 'prep' | 'recording' | 'review' | 'sending'>('ready');
  const [step, setStep] = useState(0), [left, setLeft] = useState(0), [error, setError] = useState(''), [url, setUrl] = useState('');
  const recorder = useRef<MediaRecorder | null>(null), chunks = useRef<Blob[]>([]), blob = useRef<Blob | null>(null), started = useRef(0), seconds = useRef(0), stream = useRef<MediaStream | null>(null);
  const [speak, setSpeak] = useState(true), [leave, setLeave] = useState(false);

  const release = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => () => { recorder.current?.state === 'recording' && recorder.current.stop(); release(); speechSynthesis?.cancel(); }, []);
  const say = useCallback((text: string) => {
    if (!speak || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-GB';
    const voice = speechSynthesis.getVoices().find((v) => v.lang === 'en-GB'); if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }, [speak]);

  const stop = useCallback(() => { if (recorder.current?.state === 'recording') recorder.current.stop(); }, []);
  const record = useCallback(() => {
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream.current!, { mimeType: type, audioBitsPerSecond: 48_000 });
    chunks.current = []; recorder.current = r;
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onstop = () => { seconds.current = (Date.now() - started.current) / 1000; blob.current = new Blob(chunks.current, { type: (r.mimeType || 'audio/webm').split(';')[0] }); setUrl(URL.createObjectURL(blob.current)); setPhase('review'); release(); };
    r.start(1000); started.current = Date.now(); setStep(0); setLeft(task.steps[0]!.seconds); setPhase('recording');
  }, [task]);
  const begin = async () => {
    setError('');
    try { stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { setError('The microphone is not available. Allow it for this site in your browser, then try again.'); return; }
    say(task.steps[0]!.text);
    if (task.prep) { setLeft(task.prep); setPhase('prep'); } else record();
  };
  const nextStep = useCallback(() => { if (step + 1 < task.steps.length) { setStep(step + 1); setLeft(task.steps[step + 1]!.seconds); say(task.steps[step + 1]!.text); } else stop(); }, [say, step, stop, task]);
  useEffect(() => {
    if (phase !== 'prep' && phase !== 'recording') return;
    const t = setTimeout(() => { if (left > 1) setLeft(left - 1); else if (phase === 'prep') record(); else nextStep(); }, 1000);
    return () => clearTimeout(t);
  }, [left, phase, record, nextStep]);

  const send = async () => {
    setPhase('sending'); setError('');
    const form = new FormData();
    form.set('audio', blob.current!, 'audio'); form.set('testId', task.testId); form.set('task', task.title); form.set('seconds', String(Math.max(1, seconds.current)));
    form.set('prompt', [task.about, ...task.steps.map((s) => s.text), ...(task.prompts ? [`${task.prompts.centre} ${task.prompts.around.join('; ')}`] : [])].join('\n'));
    try { const r = await fetch('/api/recordings', { method: 'POST', body: form }); if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error); router.refresh(); onClose(); }
    catch (e) { setError((e instanceof Error && e.message) || 'The recording was not sent. Try again.'); setPhase('review'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto">{task.title}</h1><button type="button" className="btn" onClick={() => (phase === 'recording' || phase === 'review' ? setLeave(true) : onClose())} disabled={phase === 'sending'}>Close</button></div>
      <div className="card space-y-4">
        <p className="muted text-sm">{task.about}</p>
        {phase !== 'ready' && <p className="text-lg">{task.steps[step]!.text}</p>}
        {task.images && phase !== 'ready' && <><ul className="grid gap-3 sm:grid-cols-3">{task.images.map((src, i) => <li key={src}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/media/${src}`} alt={`Photo ${i + 1} of the task`} className="w-full rounded-lg" /></li>)}</ul>{task.questions && <ul className="list-disc pl-5 font-semibold">{task.questions.map((q) => <li key={q}>{q}</li>)}</ul>}</>}
        {task.prompts && phase !== 'ready' && <div className="rounded-lg bg-sunken p-4 text-center"><p className="font-semibold">{task.prompts.centre}</p><ul className="mt-3 flex flex-wrap justify-center gap-2">{task.prompts.around.map((p) => <li key={p} className="rounded-lg border border-line bg-surface px-3 py-2">{p}</li>)}</ul></div>}
        {phase === 'ready' && <><label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={speak} onChange={(e) => setSpeak(e.target.checked)} />Read the examiner&rsquo;s questions aloud (use headphones, or your microphone records them)</label><button type="button" className="btn btn-main" onClick={() => void begin()}>Start</button></>}
        {phase === 'prep' && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-sunken p-3"><p className="num mr-auto"><span className="block text-sm">Look at the task</span><span className="text-3xl font-semibold" role="timer">{clock(left)}</span></p><button type="button" className="btn" onClick={record}>Speak now</button></div>}
        {phase === 'recording' && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-bad-soft p-3"><div className="mr-auto min-w-40 flex-1"><p className="flex items-center gap-2 text-sm font-semibold text-bad"><span aria-hidden className="size-2.5 animate-pulse rounded-full bg-bad" />Recording{task.steps.length > 1 && <span className="num font-normal">Question {step + 1} of {task.steps.length}</span>}</p><p className="num text-3xl font-semibold" role="timer" aria-label={`${left} seconds left`}>{clock(left)}</p><Meter value={left / task.steps[step]!.seconds} tone="bg-bad" className="mt-1 max-w-xs" /></div>{step + 1 < task.steps.length && <button type="button" className="btn" onClick={nextStep}>Next question</button>}<button type="button" className="btn btn-main" onClick={stop}>Stop</button></div>}
        {(phase === 'review' || phase === 'sending') && <div className="space-y-3"><audio controls src={url} className="w-full" /><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-main" disabled={phase === 'sending'} aria-busy={phase === 'sending'} onClick={() => void send()}>Send for feedback</button><button type="button" className="btn" disabled={phase === 'sending'} onClick={() => { setPhase('ready'); setStep(0); }}>Record again</button></div></div>}
        {error && <p role="alert" className="text-bad">{error}</p>}
        {leave && <Dialog label="Close without sending?" onClose={() => setLeave(false)}><p className="mb-5">This recording will be lost.</p><div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn" onClick={() => setLeave(false)}>Go back</button><button type="button" className="btn btn-danger" onClick={onClose}>Close and lose it</button></div></Dialog>}
      </div>
    </div>
  );
}

export function SpeakingTasks({ sets, children }: { sets: { id: string; title: string; note?: string; tasks: SpeakingTask[] }[]; children: React.ReactNode }) {
  const [task, setTask] = useState<SpeakingTask | null>(null);
  if (task) return <SpeakingRunner key={task.id} task={task} onClose={() => { setTask(null); window.scrollTo(0, 0); }} />;
  return <div className="space-y-8"><div className="space-y-2"><h1>Speaking</h1><p className="max-w-prose">Record your answer with the timing of the exam. You get a transcript and feedback on grammar, vocabulary and organisation. Pronunciation and interaction cannot be judged from a transcript: mark them yourself.</p></div>
    <section className="grid items-start gap-4 lg:grid-cols-2">{sets.map((s) => <div key={s.id} className="card"><h2>{s.title}</h2>{s.note && <p className="muted text-sm">{s.note}</p>}<div className="mt-3 grid gap-2">{s.tasks.map((t) => <button key={t.id} type="button" className="btn justify-start gap-3 text-left" onClick={() => { setTask(t); window.scrollTo(0, 0); }}><Icon name="speaking" className="size-5 text-accent" /><span className="flex-1">{t.title}</span><span className="muted num text-sm font-normal">{clock(t.steps.reduce((a, x) => a + x.seconds, 0))}</span></button>)}</div></div>)}</section>{children}</div>;
}
