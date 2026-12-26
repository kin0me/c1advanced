import type { ReactNode } from 'react';
import { Nav } from '@/components/nav';
import { requireUser } from '@/server/auth';
export const dynamic = 'force-dynamic';
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return <><Nav /><main id="content" className="mx-auto max-w-6xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8">{children}</main></>;
}
