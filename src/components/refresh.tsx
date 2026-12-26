'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
/** Looks again every 15 seconds while the page is visible, for 10 minutes at most. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => { let n = 0; const t = setInterval(() => { if (++n > 40) clearInterval(t); else if (document.visibilityState === 'visible') router.refresh(); }, 15_000); return () => clearInterval(t); }, [router]);
  return null;
}
