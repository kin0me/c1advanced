'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [['/', 'Home'], ['/practice', 'Practice'], ['/exam', 'Mock exams'], ['/writing', 'Writing'], ['/speaking', 'Speaking'], ['/vocabulary', 'Vocabulary'], ['/stats', 'Statistics'], ['/guides', 'Guides']] as const;
export function Nav() {
  const path = usePathname();
  const link = ([href, label]: (typeof LINKS)[number]) => {
    const on = href === '/' ? path === '/' : path.startsWith(href);
    return <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 ${on ? 'bg-accent-soft font-semibold' : 'hover:bg-sunken'}`}>{label}</Link>;
  };
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 py-1.5 [scrollbar-width:none]">{LINKS.map(link)}</nav>
    </header>
  );
}
