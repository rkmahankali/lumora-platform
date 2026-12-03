'use client';

import {
  formatPence,
  isFinal,
  nextCrewStatus,
  OCCASIONS,
  STATUS_LABELS,
  CREW_ROLES,
  type Booking,
  type Rating,
} from '@lumora/shared';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { TrackingMap } from '@/components/TrackingMap';
import { BackLink, ErrorText, RequireAuth, StatusBadge, Timeline } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

function BookingInner() {
  const id = useSearchParams().get('id') ?? '';
  const { api } = useRuntime();
  const detail = useLoad((a) => a.getBooking(id), [id], 5000);
  const me = useLoad((a) => a.me(), []);
  const [error, setError] = useState<string | null>(null);

  const booking = detail.data?.booking;
  if (!booking || !me.data) {
    return (
      <main className="wrap">
        <ErrorText error={detail.error ?? me.error} />
      </main>
    );
  }

  const isClient = booking.clientId === me.data.user.id;
  const member = booking.crew.find((m) => m.creatorId === me.data!.creator?.id);
  const act = (fn: () => Promise<unknown>) => async () => {
    setError(null);
    try {
      await fn();
      detail.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const next = nextCrewStatus(booking.status);
  const names = Object.fromEntries(booking.crew.map((m) => [m.creatorId, m.name]));

  return (
    <main className="wrap stack">
      <BackLink href="/bookings/">My bookings</BackLink>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0 }}>{OCCASIONS[booking.occasion]} · {booking.address}</h2>
          <div className="muted">
            {booking.date} at {booking.startTime} · {booking.hours}h · {formatPence(booking.totalPence)}
            {booking.discounts?.length ? <> (saved {formatPence(booking.discounts.reduce((s, d) => s + d.amountPence, 0))})</> : null}
          </div>
        </div>
        <StatusBadge status={booking.status} />
      </div>
      {!['requested', 'declined', 'cancelled'].includes(booking.status) && <Timeline status={booking.status} />}
      <ErrorText error={error} />

      <div className="split">
        <div className="stack">
          {['booked', 'en_route', 'shooting'].includes(booking.status) && (
            <TrackingMap locations={detail.data!.locations} names={names} />
          )}
          <Chat bookingId={booking.id} myId={member?.creatorId ?? me.data.user.id} />
          {booking.status === 'delivered' && (
            <Ratings booking={booking} ratings={detail.data!.ratings} raterId={isClient ? me.data.user.id : member?.creatorId} isClient={isClient} onDone={detail.reload} />
          )}
        </div>

        <aside className="stack">
          <BookingGalleries bookingId={booking.id} isClient={isClient} status={booking.status} />
          {member && (
            <div className="card stack">
              <h3>Your job</h3>
              {booking.status === 'requested' && member.response === 'pending' && (
                <div className="row">
                  <button className="btn" onClick={act(() => api.respond(booking.id, 'accepted'))}>Accept</button>
                  <button className="btn danger" onClick={act(() => api.respond(booking.id, 'declined'))}>Decline</button>
                </div>
              )}
              {member.response === 'accepted' && next && (
                <button className="btn" onClick={act(() => api.setStatus(booking.id, next))}>Mark as {STATUS_LABELS[next].toLowerCase()}</button>
              )}
              {member.response === 'accepted' && ['booked', 'en_route', 'shooting'].includes(booking.status) && (
                <LocationSharer bookingId={booking.id} />
              )}
              {member.response === 'declined' && <p className="muted">You declined this job.</p>}
            </div>
          )}
          <div className="card stack">
            <h3>Crew</h3>
            {booking.crew.map((m) => (
              <div key={m.creatorId} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{m.name} <span className="faint">· {CREW_ROLES[m.role]}</span></span>
                <span className={`badge ${m.response === 'accepted' ? 'ok' : m.response === 'declined' ? 'bad' : 'plain'}`}>{m.response}</span>
              </div>
            ))}
            {booking.notes && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{booking.notes}</p>}
            {isClient && ['requested', 'booked'].includes(booking.status) && (
              <button className="btn danger small" onClick={act(() => api.setStatus(booking.id, 'cancelled'))}>Cancel booking</button>
            )}
            {!isClient && <p className="faint">Client: {booking.clientName}</p>}
          </div>
        </aside>
      </div>
    </main>
  );
}

/** Galleries the crew delivered for this booking; creators can start one from here. */
function BookingGalleries({ bookingId, isClient, status }: { bookingId: string; isClient: boolean; status: Booking['status'] }) {
  const { data } = useLoad((a) => a.bookingGalleries(bookingId), [bookingId]);
  const galleries = data?.galleries ?? [];
  if (isClient && !galleries.length) return null;
  if (!isClient && !galleries.length && !['shooting', 'delivered'].includes(status)) return null;
  return (
    <div className="card stack">
      <h3>{isClient ? 'Your photos are ready' : 'Client gallery'}</h3>
      {galleries.map((g) => (
        <a
          key={g.id}
          className="row"
          style={{ justifyContent: 'space-between', textDecoration: 'none', color: 'inherit' }}
          href={isClient ? `/g/${g.token}${g.accessCode ? `#code=${encodeURIComponent(g.accessCode)}` : ''}` : `/galleries/edit/?id=${g.id}`}
          target={isClient ? '_blank' : undefined}
          rel="noreferrer"
        >
          <span><strong>{g.title}</strong> <span className="faint">· {g.itemCount} items</span></span>
          {isClient ? <span className="btn small gold">Open gallery</span> : <span className={`badge ${g.published ? 'ok' : 'plain'}`}>{g.published ? 'Live' : 'Draft'}</span>}
        </a>
      ))}
      {!isClient && !galleries.length && (
        <>
          <p className="muted" style={{ margin: 0 }}>Deliver the photos and videos to your client with a live gallery link.</p>
          <a className="btn small" href="/galleries/" style={{ justifySelf: 'start' }}>Create gallery</a>
        </>
      )}
    </div>
  );
}

function LocationSharer({ bookingId }: { bookingId: string }) {
  const { api } = useRuntime();
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');
  const last = useRef(0);

  useEffect(() => {
    if (!on) return;
    if (!navigator.geolocation) return setMsg('Location is not available in this browser.');
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        if (Date.now() - last.current < 10_000) return;
        last.current = Date.now();
        api.shareLocation(bookingId, pos.coords.latitude, pos.coords.longitude).then(
          () => setMsg(`Shared at ${new Date().toLocaleTimeString()}`),
          (e: Error) => setMsg(e.message),
        );
      },
      (err) => setMsg(err.message),
      { enableHighAccuracy: true },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [on, api, bookingId]);

  return (
    <div className="stack" style={{ gap: 6 }}>
      <button className={`btn small ${on ? 'gold' : 'ghost'}`} onClick={() => setOn(!on)}>
        {on ? 'Sharing live location' : 'Share live location'}
      </button>
      {msg && <span className="faint">{msg}</span>}
    </div>
  );
}

function Chat({ bookingId, myId }: { bookingId: string; myId: string }) {
  const { api } = useRuntime();
  const { data, reload } = useLoad((a) => a.listMessages(bookingId), [bookingId], 4000);
  const [text, setText] = useState('');
  const send = async () => {
    if (!text.trim()) return;
    await api.sendMessage(bookingId, text);
    setText('');
    reload();
  };
  return (
    <div className="card stack">
      <h3>Chat &amp; shot list</h3>
      <div className="chat">
        {data?.messages.map((m) => (
          <div key={m.id} className={`bubble ${m.senderId === myId ? 'mine' : ''}`}>
            {m.senderId !== myId && <div className="faint">{m.senderName}</div>}
            {m.body}
          </div>
        ))}
        {data && !data.messages.length && <span className="faint">No messages yet.</span>}
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Message the crew" />
        <button className="btn small" onClick={send}>Send</button>
      </div>
    </div>
  );
}

function Ratings({ booking, ratings, raterId, isClient, onDone }: { booking: Booking; ratings: Rating[]; raterId?: string; isClient: boolean; onDone: () => void }) {
  const targets = isClient
    ? booking.crew.filter((m) => m.response === 'accepted').map((m) => ({ id: m.creatorId, name: m.name }))
    : [{ id: booking.clientId, name: booking.clientName }];
  return (
    <div className="card stack">
      <h3>{isClient ? 'Rate your crew' : 'Rate your client'}</h3>
      {targets.map((t) => {
        const done = ratings.find((r) => r.raterId === raterId && r.targetId === t.id);
        return <RateOne key={t.id} bookingId={booking.id} target={t} done={done?.score} onDone={onDone} />;
      })}
      {isFinal(booking.status) && <p className="faint">Ratings go both ways — everyone behaves.</p>}
    </div>
  );
}

function RateOne({ bookingId, target, done, onDone }: { bookingId: string; target: { id: string; name: string }; done?: number; onDone: () => void }) {
  const { api } = useRuntime();
  const [score, setScore] = useState(done ?? 0);
  const [error, setError] = useState<string | null>(null);
  const submit = async (s: number) => {
    setScore(s);
    try {
      await api.rate(bookingId, target.id, s);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <span>{target.name}</span>
      <span className="stars">
        {[1, 2, 3, 4, 5].map((s) => (
          <button key={s} className={s <= score ? 'on' : ''} disabled={!!done} onClick={() => submit(s)} aria-label={`${s} stars`}>★</button>
        ))}
      </span>
      <ErrorText error={error} />
    </div>
  );
}

export default function BookingPage() {
  return <Suspense><RequireAuth><BookingInner /></RequireAuth></Suspense>;
}
