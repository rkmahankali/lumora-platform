'use client';

import { creatorRating, STATUS_LABELS, STATUS_TIMELINE, type BookingStatus, type Creator } from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useRuntime } from '@/lib/runtime';

export function Avatar({ name, accent, size = 48 }: { name: string; accent?: [string, string]; size?: number }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const [a, b] = accent ?? ['#0B0B0C', '#E9B84A'];
  return (
    <div className="avatar" style={{ width: size, height: size, background: `linear-gradient(135deg, ${a}, ${b})` }}>
      {initials}
    </div>
  );
}

export function Rating({ creator }: { creator: Pick<Creator, 'ratingSum' | 'ratingCount'> }) {
  const r = creatorRating(creator);
  return r ? (
    <span>
      ★ {r.toFixed(1)} <span className="faint">({creator.ratingCount})</span>
    </span>
  ) : (
    <span className="faint">New</span>
  );
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  const cls = status === 'delivered' ? 'ok' : ['declined', 'cancelled'].includes(status) ? 'bad' : '';
  return <span className={`badge ${cls}`}>{STATUS_LABELS[status]}</span>;
}

export function Timeline({ status }: { status: BookingStatus }) {
  const idx = STATUS_TIMELINE.indexOf(status);
  return (
    <div className="timeline">
      {STATUS_TIMELINE.map((s, i) => (
        <div key={s} className={i <= idx ? 'done' : ''}>
          {STATUS_LABELS[s]}
        </div>
      ))}
    </div>
  );
}

/** Renders children only for signed-in users; otherwise sends them to sign in and back. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, sessionReady } = useRuntime();
  const router = useRouter();
  useEffect(() => {
    if (sessionReady && !session) router.replace(`/signin/?next=${encodeURIComponent(location.pathname + location.search)}`);
  }, [session, sessionReady, router]);
  return session ? <>{children}</> : <main className="wrap muted">Checking your session…</main>;
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p className="error">{error}</p> : null;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="faint" style={{ textDecoration: 'none' }}>
      ← {children}
    </Link>
  );
}
