'use client';

import {
  CREW_ROLES,
  FEE_RATES,
  OCCASIONS,
  OFFERS,
  RATE_CARDS,
  cheapestRate,
  computeQuote,
  creatorRating,
  formatPence,
  type Creator,
  type CrewRole,
  type Occasion,
} from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { LiveTrackHero } from '@/components/LiveTrackHero';
import { OCCASION_IMAGES, PLAN_AHEAD_IMAGE } from '@/lib/media';
import { useLoad, useRuntime } from '@/lib/runtime';

const CITIES = ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds', 'Liverpool', 'Cardiff'];

type Mode = CrewRole | 'crew';
const MODES: { id: Mode; label: string; icon: IconName }[] = [
  { id: 'photographer', label: 'Photo', icon: 'camera' },
  { id: 'videographer', label: 'Video', icon: 'video' },
  { id: 'drone', label: 'Drone', icon: 'drone' },
  { id: 'crew', label: 'Full crew', icon: 'crew' },
];

const EXPLORE: { occasion: Occasion; role: CrewRole; blurb: string }[] = [
  { occasion: 'wedding', role: 'photographer', blurb: 'Ceremony, portraits and the first dance, by one creator or a full crew.' },
  { occasion: 'birthday', role: 'photographer', blurb: 'Parties and milestones, with candids your guests will actually share.' },
  { occasion: 'real-estate', role: 'drone', blurb: 'Interiors and aerial exteriors that get listings noticed.' },
  { occasion: 'corporate', role: 'photographer', blurb: 'Conferences, launches and team days, covered start to finish.' },
  { occasion: 'portraits', role: 'photographer', blurb: 'Headshots, couples and families, at home or on location.' },
  { occasion: 'food', role: 'photographer', blurb: 'Menus and signature dishes that make people hungry.' },
  { occasion: 'product', role: 'photographer', blurb: 'Packshots and lifestyle sets for your shop and socials.' },
  { occasion: 'music-video', role: 'videographer', blurb: 'Performances, promos and behind-the-scenes reels.' },
];

function searchUrl(p: Record<string, string | number | undefined>) {
  const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]));
  return `/creators/?${qs}`;
}

export default function Home() {
  const router = useRouter();
  const { session } = useRuntime();
  const [mode, setMode] = useState<Mode>('photographer');
  const [occasion, setOccasion] = useState<Occasion>('wedding');
  const [city, setCity] = useState('London');
  const [date, setDate] = useState('');
  const [planDate, setPlanDate] = useState('');
  const [planTime, setPlanTime] = useState('14:00');
  const { data } = useLoad((api) => api.listCreators({}), []);
  const creators: Creator[] = data?.creators ?? [];

  const stats = useMemo(() => {
    if (!creators.length) return null;
    const rated = creators.filter((c) => c.ratingCount);
    return {
      count: creators.length,
      cities: new Set(creators.map((c) => c.city)).size,
      rating: rated.length ? rated.reduce((s, c) => s + (creatorRating(c) ?? 0), 0) / rated.length : null,
    };
  }, [creators]);

  const fromRate = (role: CrewRole) => cheapestRate(creators, role);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(searchUrl({ occasion, city, date, role: mode === 'crew' ? '' : mode }));
  };

  return (
    <main style={{ paddingBottom: 96 }}>
      {/* ── Hero: one form on the left, the product promise on the right ───────── */}
      <section className="wrap hero">
        <div className="hero-copy">
          <p className="hero-city"><Icon name="pin" size={16} /> {city || 'Anywhere in the UK'}</p>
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
              <Link href={session ? '/bookings/' : '/signin/'} className="link-muted">
                {session ? 'Your bookings' : 'Log in to see your bookings'}
              </Link>
            </div>
            <p className="offer-inline"><Icon name="sparkle" size={16} /> {OFFERS.firstBooking.label}, applied automatically.</p>
          </form>
        </div>
        <LiveTrackHero />
      </section>

      <section className="wrap">
        <div className="proof">
          <div><strong>{stats ? stats.count : '—'}</strong><span>vetted creators</span></div>
          <div><strong>{stats ? stats.cities : '—'}</strong><span>UK cities</span></div>
          <div><strong>{stats?.rating ? `${stats.rating.toFixed(1)}★` : '—'}</strong><span>average rating</span></div>
          <div><strong>{fromRate('photographer') ? formatPence(fromRate('photographer')!) : '—'}</strong><span>photographers per hour, from</span></div>
        </div>
      </section>

      {/* ── Explore: Uber's "Explore what you can do" cards ───────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">Explore what Lumora can capture</h2>
        <div className="explore">
          {EXPLORE.map((e) => (
            <Link key={e.occasion} className="explore-card" href={searchUrl({ occasion: e.occasion, role: e.role, city })}>
              <div className="explore-text">
                <strong>{OCCASIONS[e.occasion]}</strong>
                <span>{e.blurb}</span>
                <span className="details-pill">
                  {fromRate(e.role) ? `From ${formatPence(fromRate(e.role)!)}/hr` : 'Details'}
                </span>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={OCCASION_IMAGES[e.occasion]} alt="" loading="lazy" />
            </Link>
          ))}
        </div>
      </section>

      {/* ── Rate cards: real prices from live creator rates, offer applied ─────── */}
      <section className="wrap section">
        <div className="section-head">
          <h2 className="section-title">Rate cards</h2>
          <p className="muted">Starting prices from creators on Lumora today. Your total is fixed when you send the request.</p>
        </div>
        <div className="rate-cards">
          {RATE_CARDS.map((card) => {
            const rate = fromRate(card.role);
            const plain = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: false }) : null;
            const offer = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: true }) : null;
            return (
              <article key={card.occasion} className="rate-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={OCCASION_IMAGES[card.image]} alt="" loading="lazy" />
                <div className="rate-body">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong className="rate-name">{card.name}</strong>
                    <span className="badge plain">{CREW_ROLES[card.role]}</span>
                  </div>
                  <ul>
                    {card.includes.map((i) => (
                      <li key={i}><Icon name="shield" size={16} /> {i}</li>
                    ))}
                  </ul>
                  <div className="rate-price">
                    {offer && plain ? (
                      <>
                        <span className="rate-from">From</span>
                        <strong>{formatPence(offer.totalPence)}</strong>
                        <s>{formatPence(plain.totalPence)}</s>
                        <span className="rate-offer">First booking</span>
                      </>
                    ) : (
                      <span className="faint">Prices loading…</span>
                    )}
                  </div>
                  <Link className="btn" href={searchUrl({ occasion: card.occasion, role: card.role, city, hours: card.hours })}>
                    Choose a creator
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── Offers: Uber One style savings band ───────────────────────────────── */}
      <section className="wrap section">
        <div className="offers">
          <div className="offer-card dark">
            <span className="offer-code">{OFFERS.firstBooking.code}</span>
            <strong>15% off your first booking</strong>
            <span>Applied automatically at checkout, up to {formatPence(OFFERS.firstBooking.capPence)}. No code needed.</span>
            <Link href={searchUrl({ city })} className="btn gold">Book your first shoot</Link>
          </div>
          <div className="offer-card">
            <span className="offer-code">{OFFERS.crew.code}</span>
            <strong>10% off crews of three or more</strong>
            <span>Photo, video and drone on one booking, with one chat and one total.</span>
            <Link href={searchUrl({ city })} className="btn ghost">Build a crew</Link>
          </div>
        </div>
      </section>

      {/* ── Plan ahead: Uber Reserve style ────────────────────────────────────── */}
      <section className="wrap section">
        <div className="plan">
          <div className="plan-form">
            <h2 className="section-title" style={{ marginBottom: 8 }}>Plan your shoot ahead</h2>
            <p className="muted" style={{ marginTop: 0 }}>Pick the date and time, and we&apos;ll show who&apos;s free.</p>
            <div className="plan-fields">
              <label className="field">
                <Icon name="calendar" />
                <input type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} aria-label="Shoot date" />
              </label>
              <label className="field">
                <Icon name="route" />
                <input type="time" value={planTime} onChange={(e) => setPlanTime(e.target.value)} aria-label="Start time" />
              </label>
            </div>
            <button className="btn btn-lg" style={{ width: '100%' }} onClick={() => router.push(searchUrl({ date: planDate, time: planTime, city }))}>
              Next
            </button>
          </div>
          <div className="plan-benefits">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PLAN_AHEAD_IMAGE} alt="" loading="lazy" />
            <strong>Benefits</strong>
            <ul>
              <li><Icon name="calendar" size={20} /> Lock in your date and creator weeks in advance.</li>
              <li><Icon name="shield" size={20} /> Your total is fixed when you send the request.</li>
              <li><Icon name="route" size={20} /> Cancel free any time before the shoot starts.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ── How it works ──────────────────────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">Book it like a ride</h2>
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

      {/* ── Earn ──────────────────────────────────────────────────────────────── */}
      <section className="band">
        <div className="wrap split-2">
          <div className="stack" style={{ alignContent: 'start' }}>
            <h2 className="section-title">Make money behind the lens</h2>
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

      {/* ── Business ──────────────────────────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">Lumora for business</h2>
        <p className="lede" style={{ marginTop: -4 }}>On-brand content for menus, listings and launches, from creators who already shoot your category.</p>
        <div className="grid" style={{ marginTop: 24 }}>
          {([
            ['food', 'Restaurants and cafés', 'Menus, signature dishes and the room at its best.'],
            ['real-estate', 'Property', 'Listings, floor plans and drone exteriors.'],
            ['product', 'E-commerce', 'Packshots on white and lifestyle sets.'],
          ] as [Occasion, string, string][]).map(([occ, title, body]) => (
            <Link key={occ} href={searchUrl({ occasion: occ, city })} className="biz-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={OCCASION_IMAGES[occ]} alt="" loading="lazy" />
              <strong>{title}</strong>
              <span className="muted">{body}</span>
              <span className="biz-link">Find creators <Icon name="arrow" size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Apps ──────────────────────────────────────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">It&apos;s easier in the app</h2>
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
