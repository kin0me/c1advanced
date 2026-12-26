'use client';
import { useEffect, useRef, useState } from 'react';

/** Like the digital test: minutes, then minutes and seconds for the last five, then a warning for the last minute. */
export function timeLabel(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s > 300) return `${Math.ceil(s / 60)} minutes left`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`;
}
export function Timer({ endsAt, offset, onEnd }: { endsAt: number; offset: number; onEnd: () => void }) {
  const [left, setLeft] = useState<number | null>(null), [hidden, setHidden] = useState(false);
  const ended = useRef(false), end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    const tick = () => { const ms = endsAt - (Date.now() + offset); setLeft(ms); if (ms <= 0 && !ended.current) { ended.current = true; end.current(); } };
    tick(); const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [endsAt, offset]);
  if (left === null) return <span className="min-w-28" />;
  const last = left <= 60_000;
  return (
    <button type="button" onClick={() => setHidden(!hidden)} title={hidden ? 'Show the time' : 'Hide the time'} className={`num min-h-10 rounded-lg px-3 font-semibold ${last ? 'bg-bad-soft text-bad' : 'hover:bg-sunken'}`}>
      {hidden && !last ? 'Show time' : timeLabel(left)}
      <span className="sr-only" role="status">{left <= 300_000 && left > 299_000 ? 'Five minutes left' : left <= 60_000 && left > 59_000 ? 'One minute left' : ''}</span>
    </button>
  );
}
