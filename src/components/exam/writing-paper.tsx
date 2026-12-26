'use client';
import { useState } from 'react';
import type { WritingSet } from '@/lib/content-schema';
import { countWords } from '@/lib/text';

type Value = { part1: string; part2: string; choice: string };
export function Task({ task }: { task: WritingSet['part1'] }) {
  return (
    <div className="space-y-3">
      <div className="space-y-2">{task.prompt.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div>
      {task.notes && <div className="rounded-lg border border-line p-3"><p className="font-semibold">{task.notesTitle}</p><ul className="my-2 list-disc pl-5">{task.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        {task.opinions && <><p className="mt-3">Some opinions expressed in the discussion:</p><ul className="mt-1 space-y-1">{task.opinions.map((o) => <li key={o}>“{o}”</li>)}</ul></>}</div>}
      <p className="font-semibold">Write 220&ndash;260 words.</p>
    </div>
  );
}
/** Word counter, copy and paste, and no spell checker: as in the digital test. */
export function Editor({ value, onChange, disabled, label, meter }: { value: string; onChange: (v: string) => void; disabled?: boolean; label: string; /** Practice only: how far the text is from the range. */ meter?: boolean }) {
  const words = countWords(value);
  return (
    <div className="flex h-full min-h-80 flex-col">
      <textarea aria-label={label} className="field min-h-72 w-full flex-1 resize-none rounded-lg p-4 leading-relaxed" value={value} readOnly={disabled} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off" data-gramm="false" data-lt-active="false" />
      {meter && <span aria-hidden className="relative mt-2 block h-1.5 overflow-hidden rounded-full bg-sunken"><span className="absolute inset-y-0 bg-ok/40" style={{ left: `${(220 / 300) * 100}%`, width: `${(40 / 300) * 100}%` }} /><span className={`absolute inset-y-0 left-0 rounded-full ${words >= 220 && words <= 260 ? 'bg-ok' : 'bg-accent'}`} style={{ width: `${Math.min(1, words / 300) * 100}%` }} /></span>}
      <p className="num mt-1 text-right" aria-live="off">{words} words{words > 0 && (words < 220 ? <span className="muted"> ({220 - words} below the range)</span> : words > 260 ? <span className="muted"> ({words - 260} above the range)</span> : '')}</p>
    </div>
  );
}
export function WritingPaper({ set, value, onChange, disabled }: { set: WritingSet; value: Value; onChange: (v: Value) => void; disabled?: boolean }) {
  const [part, setPart] = useState<1 | 2>(1);
  const chosen = set.part2.find((t) => t.n === value.choice);
  return (
    <div className="flex flex-col gap-4 md:h-full">
      <div className="flex gap-2" role="tablist">{([1, 2] as const).map((p) => <button key={p} type="button" role="tab" aria-selected={part === p} className={`btn ${part === p ? 'btn-main' : ''}`} onClick={() => setPart(p)}>Part {p} <span className="num font-normal">{countWords(p === 1 ? value.part1 : value.part2)} words</span></button>)}</div>
      <div className="grid min-h-0 flex-1 gap-5 md:grid-cols-2">
        <div className="md:overflow-y-auto md:pr-2">
          {part === 1 ? <><p className="muted mb-3">You must answer this question. Use an appropriate style.</p><Task task={set.part1} /></> : (
            <><p className="muted mb-3">Answer one of these questions.</p><div className="space-y-3">{set.part2.map((t) => (
              <label key={t.n} className={`block cursor-pointer rounded-lg border p-3 ${value.choice === t.n ? 'border-accent bg-accent-soft' : 'border-line'}`}><span className="mb-2 flex items-center gap-2 font-semibold"><input type="radio" name="choice" className="size-4 accent-[var(--accent)]" checked={value.choice === t.n} disabled={disabled} onChange={() => onChange({ ...value, choice: t.n })} />Question {t.n}</span><Task task={t} /></label>
            ))}</div></>)}
        </div>
        {part === 1 ? <Editor key="1" label="Part 1 answer" value={value.part1} disabled={disabled} onChange={(v) => onChange({ ...value, part1: v })} />
          : chosen ? <Editor key="2" label="Part 2 answer" value={value.part2} disabled={disabled} onChange={(v) => onChange({ ...value, part2: v })} /> : <p className="muted self-center text-center">Choose a question to start writing.</p>}
      </div>
    </div>
  );
}
