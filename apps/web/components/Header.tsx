'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLoad, useRuntime } from '@/lib/runtime';

const LINKS = [
  ['/creators/', 'Book'],
  ['/earn/', 'Earn'],
  ['/bookings/', 'Bookings'],
] as const;

export function Header() {
  const { session, devMode, ready } = useRuntime();
  const path = usePathname();
  const me = useLoad((a) => (session ? a.me() : Promise.resolve(null)), [session?.userId]);
  return (
    <header className="header">
      <div className="wrap">
        <Link className="logo" href="/">
          Lumora
        </Link>
        <nav className="nav">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className={path.startsWith(href) ? 'active' : ''}>
              {label}
            </Link>
          ))}
        </nav>
        {ready && devMode && <span className="badge plain">local dev</span>}
        {me.data?.creator && <Link className={`nav-plain${path.startsWith('/galleries') ? ' active' : ''}`} href="/galleries/">Galleries</Link>}
        {me.data?.isAdmin && <Link className="nav-plain" href="/admin/">Admin</Link>}
        {session ? (
          <Link className="nav-pill" href="/account/">{session.name.split(' ')[0]}</Link>
        ) : (
          <>
            <Link className="nav-plain" href="/signin/">Log in</Link>
            <Link className="nav-pill" href="/signin/">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
