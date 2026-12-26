import type { ReactNode } from 'react';
import { Nav } from '@/components/nav';
import { requireUser } from '@/server/auth';
export const dynamic = 'force-dynamic';
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return <><Nav /><main className="mx-auto max-w-6xl px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">{children}</main></>;
}
