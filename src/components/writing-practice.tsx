'use client';
import { useEffect, useState, useTransition } from 'react';
import { submitWritingAction } from '@/app/actions';
import type { WritingSet } from '@/lib/content-schema';
import { Editor, Task } from './exam/writing-paper';
import { Timer } from './exam/timer';

export function WritingPractice({ testId, task, prompt }: { testId: string; task: WritingSet['part1']; prompt: string }) {
  const key = `draft-${testId}-${task.n}`;
  const [text, setText] = useState(''), [end, setEnd] = useState<number | null>(null), [over, setOver] = useState(false), [pending, start] = useTransition(), [error, setError] = useState(false);
  useEffect(() => { setText(localStorage.getItem(key) ?? ''); }, [key]);
  const change = (v: string) => { setText(v); try { localStorage.setItem(key, v); } catch { /* storage blocked */ } };
  return (
    <div className="space-y-4"><div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto capitalize">{task.genre}</h1>
      {over ? <span className="font-semibold text-bad">45 minutes are over</span> : end ? <Timer endsAt={end} offset={0} onEnd={() => setOver(true)} /> : <button type="button" className="btn" onClick={() => setEnd(Date.now() + 45 * 60_000)}>Start a 45-minute timer</button>}
      <button type="button" className="btn btn-main" disabled={pending || !text.trim()} onClick={() => start(async () => { try { await submitWritingAction({ testId, taskN: task.n, genre: task.genre, prompt, text }); localStorage.removeItem(key); } catch (e) { if (e instanceof Error && e.message.includes('NEXT_REDIRECT')) { localStorage.removeItem(key); throw e; } setError(true); } })}>{pending ? 'Sending' : 'Hand in for marking'}</button></div>
      {error && <p role="alert" className="rounded-lg bg-bad-soft p-3 text-bad">Your text was not sent. It is kept on this device: try again.</p>}
      <div className="grid gap-5 md:grid-cols-2"><div className="card"><Task task={task} /></div><div className="h-[60dvh]"><Editor label="Your answer" value={text} onChange={change} disabled={pending} /></div></div></div>
  );
}
