'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Dialog } from './dialog';
import { Icon, type IconName } from './icons';

interface Item { href: string; label: string; short?: string; icon: IconName; also?: string }
const LINKS: Item[] = [
  { href: '/', label: 'Home', icon: 'home' }, { href: '/practice', label: 'Practice', icon: 'practice' }, { href: '/exam', label: 'Mock exams', short: 'Exams', icon: 'exam', also: '/results' },
  { href: '/writing', label: 'Writing', icon: 'writing' }, { href: '/speaking', label: 'Speaking', icon: 'speaking' }, { href: '/vocabulary', label: 'Vocabulary', icon: 'vocabulary' },
  { href: '/stats', label: 'Statistics', short: 'Stats', icon: 'stats' }, { href: '/guides', label: 'Guides', icon: 'guides' },
];
/** Phones: four pages in the bar, the others one tap away. */
const BAR = ['/', '/practice', '/exam', '/stats'];

export function Nav() {
  const path = usePathname(), [more, setMore] = useState(false);
  const on = (l: Item) => (l.href === '/' ? path === '/' : path.startsWith(l.href) || (!!l.also && path.startsWith(l.also)));
  const rest = LINKS.filter((l) => !BAR.includes(l.href));
  const tab = (active: boolean) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${active ? 'font-semibold text-accent' : 'muted'}`;
  return (
    <>
      <a href="#content" className="btn btn-main fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">Skip to the content</a>
      <header className="sticky top-0 z-20 hidden border-b border-line bg-surface lg:block">
        <div className="mx-auto flex max-w-6xl items-center gap-5 px-4 py-1.5">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="C1 Advanced, home"><span aria-hidden className="grid size-8 place-items-center rounded-lg bg-hero text-sm font-bold text-hero-ink">C1</span>Advanced</Link>
          <nav aria-label="Main" className="flex flex-1 justify-end gap-0.5">{LINKS.map((l) => <Link key={l.href} href={l.href} aria-current={on(l) ? 'page' : undefined} className={`flex min-h-11 items-center rounded-lg px-3 ${on(l) ? 'bg-accent-soft font-semibold' : 'hover:bg-sunken'}`}>{l.label}</Link>)}</nav>
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {LINKS.filter((l) => BAR.includes(l.href)).map((l) => <Link key={l.href} href={l.href} aria-current={on(l) ? 'page' : undefined} className={tab(on(l))}><Icon name={l.icon} className="size-6" />{l.short ?? l.label}</Link>)}
          <button type="button" aria-haspopup="dialog" aria-expanded={more} className={tab(rest.some(on))} onClick={() => setMore(true)}><Icon name="more" className="size-6" />More</button>
        </div>
      </nav>
      {more && <Dialog sheet label="More" onClose={() => setMore(false)}><ul className="mx-auto grid max-w-xl grid-cols-2 gap-2">{rest.map((l) => <li key={l.href}><Link href={l.href} onClick={() => setMore(false)} aria-current={on(l) ? 'page' : undefined} className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 ${on(l) ? 'border-accent bg-accent-soft font-semibold' : 'border-line'}`}><Icon name={l.icon} />{l.label}</Link></li>)}</ul></Dialog>}
    </>
  );
}
