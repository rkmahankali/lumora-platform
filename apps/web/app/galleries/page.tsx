'use client';

import { formatBytes, OCCASIONS, type Gallery } from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { StorageMeter } from '@/components/GalleryBits';
import { ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

function NewGallery({ onCancel }: { onCancel: () => void }) {
  const { api } = useRuntime();
  const router = useRouter();
  // Bookings this creator worked on, so a gallery can be delivered to that client's bookings too.
  const bookings = useLoad(async (a) => {
    const [{ bookings }, me] = await Promise.all([a.listBookings(), a.me()]);
    return bookings.filter((b) => b.clientId !== me.user.id && b.status !== 'cancelled' && b.status !== 'declined');
  }, []);
  const [f, setF] = useState({ title: '', clientName: '', clientEmail: '', eventDate: '', bookingId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const pickBooking = (id: string) => {
    const b = bookings.data?.find((x) => x.id === id);
    setF({
      ...f,
      bookingId: id,
      ...(b ? { clientName: f.clientName || b.clientName, eventDate: f.eventDate || b.date, title: f.title || `${b.clientName} · ${OCCASIONS[b.occasion]}` } : {}),
    });
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { gallery } = await api.createGallery({ ...f, bookingId: f.bookingId || undefined });
      router.push(`/galleries/edit/?id=${gallery.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="card stack" onSubmit={create}>
      <h3>New client gallery</h3>
      {!!bookings.data?.length && (
        <label>
          Deliver a Lumora booking (optional)
          <select value={f.bookingId} onChange={(e) => pickBooking(e.target.value)}>
            <option value="">Not a Lumora booking</option>
            {bookings.data.map((b) => (
              <option key={b.id} value={b.id}>{b.clientName} · {OCCASIONS[b.occasion]} · {b.date}</option>
            ))}
          </select>
        </label>
      )}
      <label>Gallery title<input required maxLength={80} value={f.title} onChange={set('title')} placeholder="Ana & Leo · Kew Gardens wedding" /></label>
      <div className="row">
        <label style={{ flex: 1, minWidth: 200 }}>Client name<input required maxLength={80} value={f.clientName} onChange={set('clientName')} /></label>
        <label style={{ flex: 1, minWidth: 200 }}>Client email (optional)<input type="email" value={f.clientEmail} onChange={set('clientEmail')} /></label>
        <label style={{ width: 180 }}>Event date<input type="date" value={f.eventDate} onChange={set('eventDate')} /></label>
      </div>
      <ErrorText error={error} />
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create gallery'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function GalleryCard({ g }: { g: Gallery }) {
  const expired = g.expiresAt && g.expiresAt < new Date().toISOString().slice(0, 10);
  return (
    <Link href={`/galleries/edit/?id=${g.id}`} className="card gm-card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>{g.title}</strong>
        {expired ? <span className="badge bad">Expired</span> : g.published ? <span className="badge ok">Live</span> : <span className="badge plain">Draft</span>}
      </div>
      <div className="faint">{g.clientName}{g.eventDate ? ` · ${g.eventDate}` : ''}{g.bookingId ? ' · Lumora booking' : ''}</div>
      <div className="gm-stats">
        <span><strong>{g.itemCount}</strong> items</span>
        <span><strong>{formatBytes(g.bytes || 0)}</strong></span>
        <span><strong>{g.views}</strong> views</span>
        <span><strong>{g.downloads}</strong> downloads</span>
      </div>
    </Link>
  );
}

function GalleriesInner() {
  const { data, error } = useLoad(async (a) => {
    const me = await a.me();
    return me.creator ? { ...(await a.listGalleries()), isCreator: true } : { galleries: [], storage: null, isCreator: false };
  }, []);
  const [creating, setCreating] = useState(false);

  if (data && !data.isCreator) {
    return (
      <main className="wrap stack">
        <h2>Client galleries</h2>
        <div className="card stack">
          <p className="muted" style={{ margin: 0 }}>Client galleries are for Lumora creators. Set up your creator profile to deliver photos and videos to your clients with one live link.</p>
          <Link className="btn" href="/account/" style={{ justifySelf: 'start' }}>Set up creator profile</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0 }}>Client galleries</h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>Deliver photos and videos to any client with one live link: favourites, downloads and all.</p>
        </div>
        {!creating && <button className="btn" onClick={() => setCreating(true)}>New gallery</button>}
      </div>
      <ErrorText error={error} />
      {data?.storage && <StorageMeter used={data.storage.usedBytes} quota={data.storage.quotaBytes} />}
      {creating && <NewGallery onCancel={() => setCreating(false)} />}
      {data && !data.galleries.length && !creating && (
        <div className="card stack gm-empty">
          <strong>No galleries yet</strong>
          <p className="muted" style={{ margin: 0 }}>Create one, drop in the shoot, and send your client the link. You have 50 GB to fill.</p>
        </div>
      )}
      <div className="grid">{data?.galleries.map((g) => <GalleryCard key={g.id} g={g} />)}</div>
    </main>
  );
}

export default function GalleriesPage() {
  return <RequireAuth><GalleriesInner /></RequireAuth>;
}
