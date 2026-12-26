/** A share of a whole. The number is always printed beside it, so the bar itself is decorative. */
export function Meter({ value, className = '', tone = 'bg-accent' }: { value: number; className?: string; tone?: string }) {
  return <span aria-hidden className={`block h-1.5 overflow-hidden rounded-full bg-sunken ${className}`}><span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} /></span>;
}

const LOW = 142, HIGH = 210, at = (v: number) => `${((Math.min(HIGH, Math.max(LOW, v)) - LOW) / (HIGH - LOW)) * 100}%`;
/** Where a score stands on the Cambridge English Scale, with the three grade boundaries. */
export function ScaleBar({ value }: { value: number }) {
  return (
    <div role="img" aria-label={`${value} on the Cambridge English Scale. Grade C starts at 180, B at 193, A at 200.`} className="mt-3 pr-2 text-xs">
      <div className="relative h-2 rounded-full bg-sunken">
        <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: at(value) }} />
        {[180, 193, 200].map((v) => <span key={v} className="absolute -inset-y-0.5 w-0.5 bg-ink" style={{ left: at(v) }} />)}
      </div>
      <div className="num muted relative mt-1.5 h-8">{([[180, 'C'], [193, 'B'], [200, 'A']] as const).map(([v, g]) => <span key={v} className="absolute -translate-x-1/2 text-center leading-tight" style={{ left: at(v) }}><strong className="block text-ink">{g}</strong>{v}</span>)}</div>
    </div>
  );
}
