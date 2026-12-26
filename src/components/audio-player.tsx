'use client';
import { useRef, useState } from 'react';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Practice player: pause, go back 5 seconds, change the speed. */
export function AudioPlayer({ tracks }: { tracks: string[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [track, setTrack] = useState(0), [time, setTime] = useState(0), [length, setLength] = useState(0), [playing, setPlaying] = useState(false), [rate, setRate] = useState(1), [error, setError] = useState(false);
  const jump = (s: number) => { const a = audio.current!; a.currentTime = Math.min(Math.max(0, a.currentTime + s), a.duration || 0); };
  return (
    <div className="card mb-4 flex flex-wrap items-center gap-2">
      <audio ref={audio} src={`/api/media/${tracks[track]}`} preload="metadata" onLoadedMetadata={(e) => { setLength(e.currentTarget.duration); e.currentTarget.playbackRate = rate; }} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => { setPlaying(true); setError(false); }} onPause={() => setPlaying(false)} onError={() => setError(true)} />
      {tracks.length > 1 && <select aria-label="Recording" className="field min-h-11" value={track} onChange={(e) => { setTrack(Number(e.target.value)); setTime(0); }}>{tracks.map((_, i) => <option key={i} value={i}>Extract {i + 1}</option>)}</select>}
      <button type="button" className="btn btn-main min-w-20" onClick={() => (playing ? audio.current!.pause() : void audio.current!.play().catch(() => setError(true)))}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" className="btn" onClick={() => jump(-5)}>Back 5 s</button>
      <button type="button" className="btn" onClick={() => jump(5)}>On 5 s</button>
      <select aria-label="Speed" className="field min-h-11" value={rate} onChange={(e) => { const r = Number(e.target.value); setRate(r); audio.current!.playbackRate = r; }}>{[0.75, 0.9, 1, 1.15, 1.3].map((r) => <option key={r} value={r}>Speed {r}×</option>)}</select>
      <input type="range" aria-label="Position" className="min-w-40 flex-1 accent-[var(--accent)]" min={0} max={length || 1} step={1} value={time} onChange={(e) => { audio.current!.currentTime = Number(e.target.value); }} />
      <span className="muted num text-sm">{clock(time)} / {clock(length)}</span>
      {error && <p role="alert" className="w-full text-bad">The recording cannot be played. Check your connection, then press Play again.</p>}
    </div>
  );
}
