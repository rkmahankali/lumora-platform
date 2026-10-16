'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRuntime } from '@/lib/runtime';

const LINKS = [
  ['/creators/', 'Book a creator'],
  ['/earn/', 'Earn as a creator'],
  ['/bookings/', 'My bookings'],
] as const;

export function Header() {
  const { session, devMode } = useRuntime();
  const path = usePathname();
  return (
    <header className="header">
      <div className="wrap">
        <Link className="logo" href="/">
          Lumora<span>.</span>
        </Link>
        <nav className="nav">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className={path.startsWith(href) ? 'active' : ''}>
              {label}
            </Link>
          ))}
        </nav>
        {devMode && <span className="badge plain">local dev</span>}
        <Link className="btn small ghost" href={session ? '/account/' : '/signin/'}>
          {session ? session.name.split(' ')[0] : 'Sign in'}
        </Link>
      </div>
    </header>
  );
}
