'use client';
import { useState } from 'react';
import { selfMarkAction } from '@/app/actions';
const ITEMS = [['pronunciation', 'Pronunciation', 'Clear at all times, with stress and intonation that help the meaning: 5. Clear, with some effective stress: 3. Mostly understandable: 1.'], ['interaction', 'Interactive communication', 'Develops the discussion with ease and links to what others say: 5. Starts and responds, keeps going without help: 3. Needs some help: 1.']] as const;
export function SelfMarks({ id, initial }: { id: string; initial: { pronunciation?: number; interaction?: number } }) {
  const [marks, setMarks] = useState(initial), [error, setError] = useState(false);
  return <div className="space-y-2">{ITEMS.map(([k, label, help]) => <label key={k} className="block"><span className="flex items-center gap-3"><span className="mr-auto font-semibold">{label}</span><select className="field min-h-10" value={marks[k] ?? ''} onChange={(e) => { const next = { ...marks, [k]: e.target.value === '' ? undefined : Number(e.target.value) }; setMarks(next); selfMarkAction(id, next).then(() => setError(false), () => setError(true)); }}><option value="">Your mark</option>{[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></span><span className="muted text-sm">{help}</span></label>)}{error && <p role="alert" className="text-bad">Not saved. Try again.</p>}</div>;
}
