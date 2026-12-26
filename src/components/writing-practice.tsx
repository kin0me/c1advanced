'use client';
import { useEffect, useState, useTransition } from 'react';
import { submitWritingAction } from '@/app/actions';
import type { WritingSet } from '@/lib/content-schema';
import { countWords } from '@/lib/text';
import { Dialog } from './dialog';
import { Editor, Task } from './exam/writing-paper';
import { Timer } from './exam/timer';

export function WritingPractice({ testId, task, prompt }: { testId: string; task: WritingSet['part1']; prompt: string }) {
  const key = `draft-${testId}-${task.n}`;
  const [text, setText] = useState(''), [end, setEnd] = useState<number | null>(null), [over, setOver] = useState(false), [pending, start] = useTransition(), [error, setError] = useState(false), [ask, setAsk] = useState(false);
  useEffect(() => { setText(localStorage.getItem(key) ?? ''); }, [key]);
  const change = (v: string) => { setText(v); try { localStorage.setItem(key, v); } catch { /* storage blocked */ } };
  const words = countWords(text), hand = () => (words < 220 || words > 260 ? setAsk(true) : send());
  const send = () => start(async () => { setAsk(false); try { await submitWritingAction({ testId, taskN: task.n, genre: task.genre, prompt, text }); localStorage.removeItem(key); } catch (e) { if (e instanceof Error && e.message.includes('NEXT_REDIRECT')) { localStorage.removeItem(key); throw e; } setError(true); } });
  return (
    <div className="flex flex-col gap-4 md:h-[calc(100dvh-7.5rem)]"><div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto capitalize">{task.genre}</h1>
      {over ? <span role="status" className="font-semibold text-bad">45 minutes are over</span> : end ? <Timer endsAt={end} offset={0} onEnd={() => setOver(true)} /> : <button type="button" className="btn" onClick={() => setEnd(Date.now() + 45 * 60_000)}>Start a 45-minute timer</button>}
      <button type="button" className="btn btn-main max-md:hidden" disabled={pending || !words} aria-busy={pending} onClick={hand}>Hand in for marking</button></div>
      {error && <p role="alert" className="rounded-lg bg-bad-soft p-3 text-bad">Your text was not sent. It is kept on this device: try again.</p>}
      <div className="grid min-h-0 flex-1 gap-5 md:grid-cols-2"><div className="card md:overflow-y-auto"><Task task={task} /></div>
        <div className="flex h-[70dvh] flex-col md:h-auto md:min-h-0"><Editor meter label="Your answer" value={text} onChange={change} disabled={pending} /><p className="muted text-sm">Your draft is kept on this device until you hand it in.</p></div></div>
      <button type="button" className="btn btn-main md:hidden" disabled={pending || !words} aria-busy={pending} onClick={hand}>Hand in for marking</button>
      {ask && <Dialog label="Hand in this text?" onClose={() => setAsk(false)}><p className="mb-5">It has {words} {words === 1 ? 'word' : 'words'}: {words < 220 ? `${220 - words} below` : `${words - 260} above`} the range of 220 to 260.</p>
        <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn" onClick={() => setAsk(false)}>Go on writing</button><button type="button" className="btn btn-main" onClick={send}>Hand in</button></div></Dialog>}</div>
  );
}
