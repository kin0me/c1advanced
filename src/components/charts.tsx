'use client';
import { useRef, useState } from 'react';

export interface Bar { label: string; value: number; detail: string }
/** Horizontal bars, one series: share in percent. The value is printed at the tip, details on hover and in the table. */
export function Bars({ data, name }: { data: Bar[]; name: string }) {
  const [on, setOn] = useState<number | null>(null);
  return (
    <ul aria-label={name} className="viz space-y-1">{data.map((d, i) => (
      <li key={d.label} tabIndex={0} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} className="relative grid min-h-8 grid-cols-[minmax(7rem,13rem)_1fr] items-center gap-3 rounded" aria-label={`${d.label}: ${Math.round(d.value * 100)}%, ${d.detail}`}>
        <span className="text-sm">{d.label}</span>
        <span className="flex items-center gap-2 border-l border-line py-1"><span className="block h-4 rounded-r" style={{ width: `calc((100% - 3rem) * ${d.value})`, minWidth: d.value ? 3 : 0, background: 'var(--series-1)', filter: on === i ? 'brightness(1.15)' : undefined }} /><span className="num text-sm">{Math.round(d.value * 100)}%</span></span>
        {on === i && <span role="tooltip" className="pointer-events-none absolute right-0 -top-7 z-10 rounded-md border border-line bg-surface px-2 py-1 text-sm shadow"><strong>{Math.round(d.value * 100)}%</strong> <span className="muted">{d.detail}</span></span>}
      </li>))}</ul>
  );
}

export interface Point { label: string; value: number; detail: string }
/** One line over time, from 0 to 100%. */
export function Trend({ data, name }: { data: Point[]; name: string }) {
  const [on, setOn] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const W = 640, H = 220, L = 40, R = 48, T = 14, B = 28;
  const x = (i: number) => (data.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (data.length - 1)), y = (v: number) => T + (1 - v) * (H - T - B);
  const pick = (clientX: number) => { const r = svg.current!.getBoundingClientRect(); const px = ((clientX - r.left) / r.width) * W; setOn(data.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0)); };
  const last = data.length - 1, every = Math.ceil(data.length / 6), hit = on === null ? null : data[on]!;
  return (
    <div className="viz relative">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${name}. ${data.map((d) => `${d.label}: ${Math.round(d.value * 100)}%`).join('; ')}`} tabIndex={0} onPointerMove={(e) => pick(e.clientX)} onPointerLeave={() => setOn(null)} onBlur={() => setOn(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') setOn((o) => Math.min(last, (o ?? -1) + 1)); if (e.key === 'ArrowLeft') setOn((o) => Math.max(0, (o ?? last + 1) - 1)); }}>
        {[0, 0.5, 1].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">{v * 100}%</text></g>)}
        {data.map((d, i) => (last - i) % every === 0 && <text key={d.label} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">{d.label}</text>)}
        {hit && <line x1={x(on!)} x2={x(on!)} y1={T} y2={H - B} stroke="var(--muted)" />}
        <polyline points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ')} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {[last, ...(on !== null && on !== last ? [on] : [])].map((i) => <circle key={i} cx={x(i)} cy={y(data[i]!.value)} r="4.5" fill="var(--series-1)" stroke="var(--surface)" strokeWidth="2" />)}
        <text x={x(last) + 10} y={y(data[last]!.value) + 4} fontSize="13" fontWeight="600" fill="var(--ink)">{Math.round(data[last]!.value * 100)}%</text>
      </svg>
      {hit && <div role="tooltip" className="pointer-events-none absolute top-0 rounded-md border border-line bg-surface px-2 py-1 text-sm shadow" style={{ left: `${Math.min(70, (x(on!) / W) * 100)}%` }}><strong>{Math.round(hit.value * 100)}%</strong> <span className="muted">{hit.label}, {hit.detail}</span></div>}
    </div>
  );
}
