'use client';

import { formatPence, OCCASIONS } from '@lumora/shared';
import Link from 'next/link';
import { ErrorText, RequireAuth, StatusBadge } from '@/components/ui';
import { useLoad } from '@/lib/runtime';

function BookingsInner() {
  const { data, error } = useLoad(async (api) => ({ ...(await api.listBookings()), me: await api.me() }), [], 15_000);
  return (
    <main className="wrap stack">
      <h2>My bookings</h2>
      <ErrorText error={error} />
      {data && !data.bookings.length && (
        <div className="card stack">
          <p className="muted" style={{ margin: 0 }}>No bookings yet.</p>
          <Link className="btn" href="/creators/" style={{ justifySelf: 'start' }}>Book a creator</Link>
        </div>
      )}
      {data?.bookings.map((b) => {
        const asCreator = b.clientId !== data.me.user.id;
        return (
          <Link key={b.id} href={`/booking/?id=${b.id}`} className="card row" style={{ textDecoration: 'none', justifyContent: 'space-between' }}>
            <div>
              <strong>{OCCASIONS[b.occasion]}</strong> · {b.date} {b.startTime}
              <div className="faint">
                {asCreator ? `Client: ${b.clientName}` : b.crew.map((m) => m.name).join(', ')} · {b.address}
              </div>
            </div>
            <div className="row">
              {asCreator && <span className="badge plain">As creator</span>}
              <span className="faint">{formatPence(b.totalPence)}</span>
              <StatusBadge status={b.status} />
            </div>
          </Link>
        );
      })}
    </main>
  );
}

export default function BookingsPage() {
  return <RequireAuth><BookingsInner /></RequireAuth>;
}
