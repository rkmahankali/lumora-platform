'use client';

import { computeQuote, CREW_ROLES, formatPence, OCCASIONS, OFFERS, type CrewRole, type Occasion } from '@lumora/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { BackLink, ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

function BookInner() {
  const params = useSearchParams();
  const router = useRouter();
  const { api, crew, setCrew } = useRuntime();
  const [occasion, setOccasion] = useState<Occasion>((params.get('occasion') as Occasion) ?? 'wedding');
  const [date, setDate] = useState(params.get('date') ?? '');
  const [startTime, setStartTime] = useState(params.get('time') ?? '14:00');
  const [hours, setHours] = useState(Number(params.get('hours')) || 3);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const history = useLoad((a) => a.listBookings(), []);
  const isFirstBooking = !history.data?.bookings.some((b) => !['cancelled', 'declined'].includes(b.status));
  const quote = computeQuote({ hourlyRatesPence: crew.map((m) => m.hourlyRatePence), hours, isFirstBooking: !!history.data && isFirstBooking });
  const total = quote.totalPence;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { booking } = await api.createBooking({
        occasion, date, startTime, hours, address, notes,
        crew: crew.map(({ creatorId, role }) => ({ creatorId, role })),
      });
      setCrew([]);
      router.push(`/booking/?id=${booking.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (!crew.length) {
    return (
      <main className="wrap stack">
        <h2>Your crew is empty</h2>
        <Link className="btn" href="/creators/" style={{ justifySelf: 'start' }}>Find creators</Link>
      </main>
    );
  }

  return (
    <main className="wrap stack">
      <BackLink href={`/creators/?${params}`}>Keep browsing</BackLink>
      <h2>Book your crew</h2>
      <div className="split">
        <div className="card stack">
          <label>
            Occasion
            <select value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion)}>
              {Object.entries(OCCASIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <div className="row" style={{ alignItems: 'end' }}>
            <label style={{ flex: 1 }}>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label style={{ flex: 1 }}>Start<input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></label>
            <label style={{ width: 110 }}>Hours<input type="number" min={1} max={12} value={hours} onChange={(e) => setHours(Number(e.target.value))} /></label>
          </div>
          <label>Address<input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Venue or street address" /></label>
          <label>Shot list &amp; notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Must-have shots, timings, dress code…" /></label>
          <ErrorText error={error} />
          <button className="btn" onClick={submit} disabled={busy || !date || address.length < 3}>
            {busy ? 'Sending request…' : `Request booking · ${formatPence(total)}`}
          </button>
          <p className="faint">Creators with instant confirm are booked straight away; others confirm from their app.</p>
        </div>
        <aside className="card stack">
          <h3>Crew ({crew.length})</h3>
          {crew.map((m) => (
            <div key={m.creatorId} className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <div>{m.name}</div>
                <select
                  value={m.role}
                  onChange={(e) => setCrew(crew.map((x) => (x.creatorId === m.creatorId ? { ...x, role: e.target.value as CrewRole } : x)))}
                  style={{ padding: '4px 8px', width: 'auto', fontSize: 13 }}
                >
                  {Object.entries(CREW_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="row">
                <span className="faint">{formatPence(m.hourlyRatePence * hours)}</span>
                <button className="chip" onClick={() => setCrew(crew.filter((x) => x.creatorId !== m.creatorId))} aria-label={`Remove ${m.name}`}>✕</button>
              </div>
            </div>
          ))}
          <table>
            <tbody>
              <tr><td>Subtotal ({hours}h)</td><td>{formatPence(quote.subtotalPence)}</td></tr>
              {quote.discounts.map((d) => (
                <tr key={d.code}><td style={{ color: 'var(--ok)' }}>{d.label}</td><td style={{ color: 'var(--ok)' }}>−{formatPence(d.amountPence)}</td></tr>
              ))}
              <tr><td><strong>Total</strong></td><td><strong>{formatPence(total)}</strong></td></tr>
            </tbody>
          </table>
          {crew.length < OFFERS.crew.minCrew && (
            <p className="faint" style={{ margin: 0 }}>Add {OFFERS.crew.minCrew - crew.length} more to get {OFFERS.crew.label.toLowerCase()}.</p>
          )}
        </aside>
      </div>
    </main>
  );
}

export default function BookPage() {
  return <Suspense><RequireAuth><BookInner /></RequireAuth></Suspense>;
}
