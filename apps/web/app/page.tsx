'use client';

import { CREW_ROLES, FEE_RATES, formatPence, OCCASIONS, creatorRating, type Creator, type CrewRole, type Occasion } from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { LiveTrackHero } from '@/components/LiveTrackHero';
import { useLoad, useRuntime } from '@/lib/runtime';

const CITIES = ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds', 'Liverpool', 'Cardiff'];

type Mode = CrewRole | 'crew';
const MODES: { id: Mode; label: string; icon: IconName }[] = [
  { id: 'photographer', label: 'Photo', icon: 'camera' },
  { id: 'videographer', label: 'Video', icon: 'video' },
  { id: 'drone', label: 'Drone', icon: 'drone' },
  { id: 'crew', label: 'Full crew', icon: 'crew' },
];

const SUGGESTIONS: { occasion: Occasion; role: CrewRole; blurb: string; icon: IconName }[] = [
  { occasion: 'wedding', role: 'photographer', blurb: 'Ceremony to first dance', icon: 'sparkle' },
  { occasion: 'birthday', role: 'photographer', blurb: 'Parties and milestones', icon: 'camera' },
  { occasion: 'portraits', role: 'photographer', blurb: 'Headshots and families', icon: 'camera' },
  { occasion: 'corporate', role: 'videographer', blurb: 'Conferences and launches', icon: 'briefcase' },
  { occasion: 'product', role: 'photographer', blurb: 'Packshots and lifestyle', icon: 'sparkle' },
  { occasion: 'real-estate', role: 'drone', blurb: 'Listings, drone and tours', icon: 'drone' },
  { occasion: 'food', role: 'photographer', blurb: 'Menus and signature dishes', icon: 'camera' },
  { occasion: 'music-video', role: 'videographer', blurb: 'Performances and promos', icon: 'video' },
];

const ROLE_PLURAL: Record<CrewRole, string> = {
  photographer: 'Photographers',
  videographer: 'Videographers',
  drone: 'Drone pilots',
  editor: 'Editors',
};

function searchUrl(p: { occasion?: string; city?: string; role?: string; date?: string }) {
  const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]);
  return `/creators/?${qs}`;
}

export default function Home() {
  const router = useRouter();
  const { session } = useRuntime();
  const [mode, setMode] = useState<Mode>('photographer');
  const [occasion, setOccasion] = useState<Occasion>('wedding');
  const [city, setCity] = useState('London');
  const [date, setDate] = useState('');
  const { data } = useLoad((api) => api.listCreators({}), []);

  const stats = useMemo(() => {
    const creators: Creator[] = data?.creators ?? [];
    if (!creators.length) return null;
    const rated = creators.filter((c) => c.ratingCount);
    const fromByRole = (Object.keys(CREW_ROLES) as CrewRole[]).map((role) => {
      const list = creators.filter((c) => c.roles.includes(role));
      return { role, count: list.length, from: list.length ? Math.min(...list.map((c) => c.hourlyRatePence)) : null };
    });
    return {
      count: creators.length,
      cities: new Set(creators.map((c) => c.city)).size,
      rating: rated.length ? rated.reduce((s, c) => s + (creatorRating(c) ?? 0), 0) / rated.length : null,
      fromByRole,
    };
  }, [data]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(searchUrl({ occasion, city, date, role: mode === 'crew' ? '' : mode }));
  };

  return (
    <main style={{ paddingBottom: 96 }}>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="wrap hero">
        <div className="hero-copy">
          <h1 className="display">Your moments, captured by the best.</h1>
          <p className="lede">Vetted photographers and videographers near you. See real prices, book one creator or a crew of five, and track them to your door.</p>

          <div className="mode-tabs" role="tablist" aria-label="What do you need?">
            {MODES.map((m) => (
              <button key={m.id} role="tab" aria-selected={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}>
                <Icon name={m.icon} size={18} />
                {m.label}
              </button>
            ))}
          </div>

          <form className="book-form" onSubmit={submit}>
            <label className="field">
              <Icon name="sparkle" />
              <span className="sr-only">Occasion</span>
              <select value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion)}>
                {Object.entries(OCCASIONS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <Icon name="pin" />
              <span className="sr-only">City</span>
              <input list="cities" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Where's the shoot?" />
              <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="field">
              <Icon name="calendar" />
              <span className="sr-only">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
            </label>
            <div className="row" style={{ marginTop: 4 }}>
              <button className="btn btn-lg" type="submit">See creators and prices</button>
              {!session && <Link href="/signin/" className="link-muted">Log in to see your bookings</Link>}
              {session && <Link href="/bookings/" className="link-muted">Your bookings</Link>}
            </div>
          </form>
        </div>
        <LiveTrackHero />
      </section>

      {/* ── Proof strip (live data) ──────────────────────────── */}
      <section className="wrap">
        <div className="proof">
          <div><strong>{stats ? stats.count : '—'}</strong><span>vetted creators</span></div>
          <div><strong>{stats ? stats.cities : '—'}</strong><span>UK cities</span></div>
          <div><strong>{stats?.rating ? `${stats.rating.toFixed(1)}★` : '—'}</strong><span>average rating</span></div>
          <div><strong>£0</strong><span>to request a booking</span></div>
        </div>
      </section>

      {/* ── Suggestions ─────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">What are you capturing?</h2>
        <div className="tiles">
          {SUGGESTIONS.map((s) => (
            <Link key={s.occasion} className="tile" href={searchUrl({ occasion: s.occasion, role: s.role, city })}>
              <div>
                <strong>{OCCASIONS[s.occasion]}</strong>
                <span>{s.blurb}</span>
              </div>
              <span className="tile-icon"><Icon name={s.icon} size={26} /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Upfront prices ──────────────────────────────────── */}
      <section className="wrap section split-2">
        <div className="stack" style={{ alignContent: 'start' }}>
          <h2 className="section-title">Know the price before you book.</h2>
          <p className="lede">No quotes to wait for and no demo calls. Every creator shows an hourly rate, and your total is calculated before you send a request.</p>
          <Link href={searchUrl({ city })} className="btn ghost" style={{ justifySelf: 'start' }}>
            Browse creators <Icon name="arrow" size={18} />
          </Link>
        </div>
        <div className="price-list">
          {(stats?.fromByRole ?? (Object.keys(CREW_ROLES) as CrewRole[]).map((role) => ({ role, count: 0, from: null }))).map((r) => (
            <Link key={r.role} href={searchUrl({ role: r.role, city })} className="price-row">
              <span>
                <strong>{ROLE_PLURAL[r.role]}</strong>
                <span className="faint">{r.count ? `${r.count} available` : 'Coming soon'}</span>
              </span>
              <span className="price">{r.from ? <>from <strong>{formatPence(r.from)}</strong>/hr</> : '—'}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── How it works ────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">Book it like a ride.</h2>
        <ol className="steps">
          {[
            ['Request', 'Pick the moment, place and time. Add one creator or build a crew of up to five.'],
            ['Match', 'Instant-confirm creators lock in straight away. Others accept from their app.'],
            ['Track', 'Follow your creator to the door and keep the shot list in one chat.'],
            ['Rate', 'Ratings go both ways, so everyone shows up at their best.'],
          ].map(([t, d], i) => (
            <li key={t}>
              <span className="step-num">{i + 1}</span>
              <strong>{t}</strong>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Earn ────────────────────────────────────────────── */}
      <section className="band">
        <div className="wrap split-2">
          <div className="stack" style={{ alignContent: 'start' }}>
            <h2 className="section-title">Make money behind the lens.</h2>
            <p className="lede band-muted">Set your own rate and hours. Get booked by people near you, and keep more of every job.</p>
            <div className="row">
              <Link href="/account/" className="btn gold btn-lg">Become a creator</Link>
              <Link href="/earn/" className="link-muted band-muted">See what you keep</Link>
            </div>
          </div>
          <div className="fee-cards">
            <div><strong>0%</strong><span>on your first 3 bookings</span></div>
            <div><strong>{Math.round(FEE_RATES.premium * 100)}%</strong><span>on Premium</span></div>
            <div><strong>{Math.round(FEE_RATES.standard * 100)}%</strong><span>standard fee</span></div>
          </div>
        </div>
      </section>

      {/* ── Business ────────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">Lumora for business.</h2>
        <p className="lede" style={{ marginTop: -4 }}>On-brand content for menus, listings and launches, from creators who already shoot your category.</p>
        <div className="grid" style={{ marginTop: 24 }}>
          {([
            ['food', 'Restaurants and cafés', 'Menus, signature dishes and the room at its best.', 'camera'],
            ['real-estate', 'Property', 'Listings, floor plans and drone exteriors.', 'drone'],
            ['product', 'E-commerce', 'Packshots on white and lifestyle sets.', 'sparkle'],
          ] as [Occasion, string, string, IconName][]).map(([occ, title, body, icon]) => (
            <Link key={occ} href={searchUrl({ occasion: occ, city })} className="biz-card">
              <Icon name={icon} size={28} />
              <strong>{title}</strong>
              <span className="muted">{body}</span>
              <span className="biz-link">Find creators <Icon name="arrow" size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Apps ────────────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">It&apos;s easier in the app.</h2>
        <div className="grid apps">
          <div className="app-card">
            <span className="app-icon"><Icon name="camera" size={26} /></span>
            <div>
              <strong>Lumora</strong>
              <span className="muted">Book, track and chat with your creator.</span>
            </div>
            <span className="badge plain">iOS and Android · coming soon</span>
          </div>
          <div className="app-card">
            <span className="app-icon gold"><Icon name="route" size={26} /></span>
            <div>
              <strong>Lumora for creators</strong>
              <span className="muted">Accept jobs, share your arrival and get rated.</span>
            </div>
            <span className="badge plain">iOS and Android · coming soon</span>
          </div>
        </div>
      </section>
    </main>
  );
}
