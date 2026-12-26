'use client';
import { useEffect, useRef, type ReactNode } from 'react';

export function Dialog({ label, onClose, sheet, children }: { label: string; onClose: () => void; /** At the bottom of the screen, within reach of the thumb. */ sheet?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onPointerUp={(e) => e.stopPropagation()} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className={`border border-line bg-surface p-0 text-left text-ink backdrop:bg-black/50 ${sheet ? 'mx-0 mt-auto mb-0 w-full max-w-none rounded-t-2xl pb-[env(safe-area-inset-bottom)]' : 'm-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl'}`}>
      <div className="p-5"><h2 className="mb-3">{label}</h2>{children}</div>
    </dialog>
  );
}
