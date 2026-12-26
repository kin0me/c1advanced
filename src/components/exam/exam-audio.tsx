'use client';
import { useEffect, useRef, useState } from 'react';

const CHECK_SECONDS = 120;
/** No pause and no way back, as in the exam. The recordings contain the pauses and both plays. */
export function ExamAudio({ tracks, session, start, onTrack, onEnd }: { tracks: { src: string; part: number }[]; session: string; start: number; onTrack: (track: number, part: number) => void; onEnd: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'check'>(start >= tracks.length ? 'check' : 'ready');
  const [track, setTrack] = useState(start), [volume, setVolume] = useState(1), [left, setLeft] = useState(CHECK_SECONDS), [problem, setProblem] = useState(false);
  const key = `exam-audio-${session}`, end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });

  const play = async () => {
    const a = audio.current!;
    // Goes on where a reload stopped it.
    const at = Number(sessionStorage.getItem(key) ?? 0);
    if (a.currentTime < 1 && at > 3) a.currentTime = at - 3;
    try { await a.play(); setPhase('playing'); setProblem(false); } catch { setProblem(true); }
  };
  useEffect(() => {
    if (phase !== 'check') return;
    const until = Date.now() + CHECK_SECONDS * 1000;
    const t = setInterval(() => { const s = Math.ceil((until - Date.now()) / 1000); setLeft(Math.max(0, s)); if (s <= 0) { clearInterval(t); end.current(); } }, 500);
    return () => clearInterval(t);
  }, [phase]);
  const next = () => {
    sessionStorage.removeItem(key);
    const n = track + 1;
    if (n >= tracks.length) { onTrack(n, tracks.at(-1)!.part); setPhase('check'); return; }
    setTrack(n); onTrack(n, tracks[n]!.part);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line bg-sunken px-3 py-2">
      {track < tracks.length && <audio ref={audio} src={`/api/media/${tracks[track]!.src}`} preload="auto" autoPlay={phase === 'playing'} onEnded={next} onTimeUpdate={(e) => sessionStorage.setItem(key, String(e.currentTarget.currentTime))}
        onPause={(e) => { if (phase === 'playing' && !e.currentTarget.ended) void e.currentTarget.play().catch(() => setProblem(true)); }} onError={() => setProblem(true)} onPlaying={() => setProblem(false)} />}
      {phase === 'ready' && <><button type="button" className="btn btn-main" onClick={() => void play()}>{start ? 'Go on with the recording' : 'Start the recording'}</button><span>{start ? '' : 'Use headphones. Once it starts, the recording cannot be paused.'}</span></>}
      {phase === 'playing' && !problem && <span className="font-semibold">Playing Part {tracks[track]!.part}</span>}
      {phase === 'check' && <span className="num font-semibold" role="status">The recording is over. You have {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} to check your answers.</span>}
      {problem && phase !== 'check' && <span role="alert" className="flex items-center gap-2 text-bad">The recording stopped. <button type="button" className="btn btn-small" onClick={() => void play()}>Play again</button></span>}
      <label className="ml-auto flex items-center gap-2">Volume<input type="range" min={0} max={1} step={0.05} value={volume} className="accent-[var(--accent)]" onChange={(e) => { const v = Number(e.target.value); setVolume(v); if (audio.current) audio.current.volume = v; }} /></label>
    </div>
  );
}
