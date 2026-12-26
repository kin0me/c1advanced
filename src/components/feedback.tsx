'use client';
import { topicLabel, type Topic } from '@/lib/topics';
import type { Checked } from '@/lib/session';
import { Icon } from './icons';

/** Result, right answer and explanation of one question. */
export function Feedback({ r, onOverride, onGuessed }: { r: Checked; onOverride?: () => void; onGuessed?: () => void }) {
  return (
    <div className={`mt-3 rounded-lg p-3 ${r.correct ? 'bg-ok-soft' : 'bg-bad-soft'}`} role="status">
      <p className={`flex items-center gap-1.5 font-semibold ${r.correct ? 'text-ok' : 'text-bad'}`}>
        <Icon name={r.correct ? 'right' : 'wrong'} /><span>{r.overridden ? 'Accepted by you' : r.correct ? 'Right' : r.score ? `Half right: ${r.score} of ${r.max} marks` : r.value ? 'Wrong' : 'No answer'}{r.guessed && r.correct ? ', but guessed: it will come back for review' : ''}</span>
      </p>
      {!r.correct && r.value && !/^[A-H]$/.test(r.value) && <p>You wrote: <span className="italic">{r.value}</span></p>}
      {(!r.correct || r.overridden) && <p>Answer: <strong>{r.solution}</strong></p>}
      {r.note && !r.correct && <p>{r.note}</p>}
      <p className="mt-1">{r.explanation}</p>
      <p className="muted mt-1 text-sm">{r.topics.map((t) => topicLabel(t as Topic)).join(' · ')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {r.evidence && <button type="button" className="btn btn-small" onClick={() => document.getElementById(`evidence-${r.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Show in the text</button>}
        {onOverride && !r.correct && !!r.value && !/^[A-H]$/.test(r.value) && <button type="button" className="btn btn-small" onClick={onOverride}>{r.selfCheck ? 'My sentence is right' : 'My answer should be accepted'}</button>}
        {onGuessed && r.correct && !r.guessed && <button type="button" className="btn btn-small" onClick={onGuessed}>I guessed</button>}
      </div>
    </div>
  );
}
