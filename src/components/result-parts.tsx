'use client';
import { useState } from 'react';
import { guessedAction, overrideAction } from '@/app/actions';
import { PART_NAMES, type Checked, type PublicPart, type PublicQuestion } from '@/lib/session';
import { Feedback } from './feedback';
import { AudioPlayer } from './audio-player';
import { PartView } from './parts/part-view';
import { SaveWord } from './save-word';

interface Item { part: PublicPart; transcript?: string; results: Record<string, Checked>; times: Record<string, number> }
export function ResultParts({ session, parts }: { session: string; parts: Item[] }) {
  const [open, setOpen] = useState<string>();
  const [changed, setChanged] = useState<Record<string, Checked>>({});
  return (
    <section className="space-y-3"><h2>Answers and explanations</h2>
      {parts.map(({ part, results, times, transcript }) => {
        const all = { ...results, ...Object.fromEntries(Object.entries(changed).filter(([id]) => results[id])) };
        const list = Object.values(all), minutes = Math.round(part.questions.reduce((a, q) => a + (times[q.id] ?? 0), 0) / 60_000), on = open === part.id;
        const feedback = (q: PublicQuestion) => all[q.id] && <Feedback r={all[q.id]!} onOverride={() => overrideAction(session, q.id).then((r) => setChanged((c) => ({ ...c, [q.id]: r })))} onGuessed={() => guessedAction(session, q.id).then(() => setChanged((c) => ({ ...c, [q.id]: { ...all[q.id]!, guessed: true } })))} />;
        return (
          <div key={part.id} className="card p-0">
            <button type="button" aria-expanded={on} onClick={() => setOpen(on ? undefined : part.id)} className="flex min-h-12 w-full flex-wrap items-center gap-x-4 px-4 py-2 text-left"><span className="mr-auto"><strong>Part {part.number}</strong> <span className="muted">{PART_NAMES[part.type]}</span></span>
              <span className="num">{list.reduce((a, r) => a + r.score, 0)} of {list.reduce((a, r) => a + r.max, 0)} marks</span>{minutes > 0 && <span className="muted num text-sm">{minutes} min</span>}</button>
            {on && <div className="border-t border-line p-4 md:h-[80dvh] md:overflow-y-auto">
              {part.audio && <AudioPlayer tracks={part.audio} />}
              <PartView part={part} active={part.questions.map((q) => q.id)} values={Object.fromEntries(list.map((r) => [r.id, r.value]))} results={all} disabled onChange={() => undefined} feedback={feedback} />
              {transcript && <details className="mt-6 rounded-lg bg-sunken p-4"><summary className="font-semibold">Transcript</summary><div className="prose-text mt-3">{transcript.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div></details>}
              <SaveWord source={part.title ?? `Part ${part.number}`} />
            </div>}
          </div>
        );
      })}
    </section>
  );
}
