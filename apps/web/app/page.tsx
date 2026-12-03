'use client';

import {
  CREW_ROLES,
  FEE_RATES,
  OCCASIONS,
  cheapestRate,
  computeQuote,
  creatorRating,
  describeOffers,
  formatPence,
  gallery,
  type Creator,
  type CrewRole,
  type Occasion,
} from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { DroneMonitor } from '@/components/DroneMonitor';
import { ArrivingCard, HeroStack, PolaroidPile, Prism, useRandomTurns } from '@/components/Motion3D';
import { ServiceRing } from '@/components/ServiceRing';
import { PLAN_AHEAD_IMAGE } from '@/lib/media';
import { useLoad, useRuntime } from '@/lib/runtime';

const CITIES = ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds', 'Liverpool', 'Cardiff'];

type Mode = CrewRole | 'crew';
const MODES: { id: Mode; label: string; icon: IconName }[] = [
  { id: 'photographer', label: 'Photo', icon: 'camera' },
  { id: 'videographer', label: 'Video', icon: 'video' },
  { id: 'drone', label: 'Drone', icon: 'drone' },
  { id: 'crew', label: 'Full crew', icon: 'crew' },
];

function searchUrl(p: Record<string, string | number | undefined>) {
  const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]));
  return `/creators/?${qs}`;
}

/** Sets the headline's last word in italic serif, the brand's signature flourish. */
function Headline({ text }: { text: string }) {
  const i = text.trimEnd().lastIndexOf(' ');
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)} <em>{text.slice(i + 1)}</em>
    </>
  );
}

const sprockets = <div className="sprockets" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <span key={i} />)}</div>;

export default function Home() {
  const router = useRouter();
  const { session, content } = useRuntime();
  const [mode, setMode] = useState<Mode>('photographer');
  const [occasion, setOccasion] = useState<Occasion>('wedding');
  const [city, setCity] = useState('London');
  const [date, setDate] = useState('');
  const [planDate, setPlanDate] = useState('');
  const [planTime, setPlanTime] = useState('14:00');
  const { data } = useLoad((api) => api.listCreators({}), []);
  const creators: Creator[] = data?.creators ?? [];
  const offers = describeOffers(content.offers);
  const explore = content.explore.filter((e) => e.enabled);
  const prisms = useRandomTurns(explore.length, 1300);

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
    <main className="v3">
      {/* ── Hero: booking console + viewfinder ─────────────────────────────── */}
      <section className="wrap hero3">
        <div className="hero3-copy">
          <p className="eyebrow3">{content.hero.eyebrow}</p>
          <h1 className="serif-display"><Headline text={content.hero.headline} /></h1>
          <p className="lede">{content.hero.subhead}</p>

          <form className="console" onSubmit={submit}>
            <div className="mode-tabs" role="tablist" aria-label="What do you need?">
              {MODES.map((m) => (
                <button type="button" key={m.id} role="tab" aria-selected={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}>
                  <Icon name={m.icon} size={18} />
                  {m.label}
                </button>
              ))}
            </div>
            <label className="field">
              <Icon name="sparkle" />
              <span className="sr-only">Occasion</span>
              <select value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion)}>
                {Object.entries(OCCASIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <div className="console-row">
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
            </div>
            <button className="btn btn-lg console-cta" type="submit">{content.hero.ctaLabel} <Icon name="arrow" size={18} /></button>
            <div className="console-foot">
              {offers.firstBooking.enabled && <span className="offer-inline"><Icon name="sparkle" size={16} /> {offers.firstBooking.label}, applied automatically</span>}
              <Link href={session ? '/bookings/' : '/signin/'} className="link-muted">{session ? 'Your bookings' : 'Log in'}</Link>
            </div>
          </form>
        </div>
        <HeroStack images={gallery(content.hero)}>
          <ArrivingCard />
        </HeroStack>
      </section>

      {/* ── Exposure meter: live numbers ─────────────────────────────────── */}
      <section className="wrap">
        <div className="meter">
          <div><strong>{stats ? stats.count : '—'}</strong><span>vetted creators</span></div>
          <div><strong>{stats ? stats.cities : '—'}</strong><span>UK cities</span></div>
          <div><strong>{stats?.rating ? stats.rating.toFixed(1) : '—'}<small>★</small></strong><span>average rating</span></div>
          <div><strong>{fromRate('photographer') ? formatPence(fromRate('photographer')!) : '—'}</strong><span>an hour, from</span></div>
        </div>
      </section>

      {/* ── Contact sheet: what are you capturing? ────────────────────────── */}
      <section className="section contact">
        <div className="wrap">
          <div className="section-head">
            <h2 className="serif-title">What are you <em>capturing?</em></h2>
            <p className="muted">Pick a frame. Every creator shows their real hourly rate before you share a single detail.</p>
          </div>
        </div>
        <div className="contact-strip">
          {sprockets}
          <div className="wrap contact-grid">
            {explore.map((e, i) => (
              <Link key={`${e.occasion}-${i}`} className="frame" href={searchUrl({ occasion: e.occasion, role: e.role, city })} onMouseEnter={() => prisms.bump(i)}>
                <div className="frame-img">
                  <Prism images={gallery(e)} turn={prisms.turns[i] ?? 0} />
                  <span className="frame-no">{String(i + 1).padStart(2, '0')}A</span>
                  <span className="grease" aria-hidden="true" />
                </div>
                <strong>{e.title}</strong>
                <span>{e.blurb}</span>
                <span className="frame-price">{fromRate(e.role) ? `From ${formatPence(fromRate(e.role)!)}/hr` : 'See creators'} →</span>
              </Link>
            ))}
          </div>
          {sprockets}
        </div>
      </section>

      {/* ── Dronography: preview the drone shot before you book ─────────── */}
      {content.drone?.enabled && (
        <section className="darkroom" id="drone">
          <div className="wrap drone3">
            <div className="stack" style={{ alignContent: 'start', gap: 18 }}>
              <p className="eyebrow3" style={{ color: 'var(--gold)' }}>{content.drone.eyebrow}</p>
              <h2 className="serif-title" style={{ color: '#fff' }}><Headline text={content.drone.headline} /></h2>
              <p className="lede band-muted" style={{ margin: 0 }}>{content.drone.subhead}</p>
              <ul className="drone-perks">
                <li><Icon name="drone" size={18} /> Five signature moves: orbit, dronie, top-down, reveal and fly-over.</li>
                <li><Icon name="crew" size={18} /> Add a pilot to your photographer or videographer on one booking.</li>
                <li><Icon name="sparkle" size={18} /> {fromRate('drone') ? `Pilots from ${formatPence(fromRate('drone')!)} an hour, shown before you book.` : 'Every pilot’s hourly rate shown before you book.'}</li>
              </ul>
              <div className="row">
                <Link href={searchUrl({ role: 'drone', occasion: 'drone', city })} className="btn gold btn-lg">{content.drone.ctaLabel}</Link>
              </div>
            </div>
            <DroneMonitor images={gallery(content.drone)} />
          </div>
        </section>
      )}

      {/* ── Lumora Partners: the rest of the event ───────────────────────── */}
      <section className="section svc-band">
        <div className="wrap svc-band-grid">
          <div>
            <span className="eyebrow">Lumora Partners</span>
            <h2 className="serif-title">Plan the <em>whole</em> event.</h2>
            <p className="muted">Makeup, stages, catering, DJs, hosts, venues, transport and security from vetted local partners. Tick what you need when you book, and get up to three quotes for each.</p>
            <div className="row">
              <Link className="btn" href="/services/">Explore services</Link>
              <Link className="btn ghost" href="/services/#quote">Get quotes</Link>
            </div>
          </div>
          <ServiceRing />
        </div>
      </section>

      {/* ── Rate cards as price tickets ───────────────────────────────────── */}
      <section className="wrap section">
        <div className="section-head">
          <h2 className="serif-title">Prices, <em>upfront.</em></h2>
          <p className="muted">Starting prices from creators on Lumora today. No quote forms, no email first. Your total is fixed when you send the request.</p>
        </div>
        <div className="tickets">
          {content.rateCards.filter((c) => c.enabled).map((card, i) => {
            const rate = fromRate(card.role);
            const plain = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: false, offers: content.offers }) : null;
            const offer = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: true, offers: content.offers }) : null;
            const discounted = offer && plain && offer.totalPence < plain.totalPence;
            return (
              <article key={`${card.occasion}-${i}`} className="ticket">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={card.image} alt="" loading="lazy" />
                <div className="ticket-body">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong className="ticket-name">{card.name}</strong>
                    <span className="badge plain">{card.hours}h · {CREW_ROLES[card.role]}</span>
                  </div>
                  <ul>{card.includes.map((x) => <li key={x}><Icon name="shield" size={15} /> {x}</li>)}</ul>
                </div>
                <div className="ticket-stub">
                  {offer && plain ? (
                    <div>
                      <span className="faint">from</span>
                      <strong className="serif-price">{formatPence(offer.totalPence)}</strong>
                      {discounted && <s className="faint">{formatPence(plain.totalPence)}</s>}
                      {discounted && <span className="rate-offer">First booking</span>}
                    </div>
                  ) : (
                    <span className="faint">Prices loading…</span>
                  )}
                  <Link className="btn small" href={searchUrl({ occasion: card.occasion, role: card.role, city, hours: card.hours })}>Choose a creator</Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── The Lumora difference ─────────────────────────────────────────── */}
      <section className="wrap section">
        <div className="difference">
          {[
            ['sparkle', 'Prices before your email', 'See every creator’s rate and your total before you sign up. No quote forms, no sales calls.'],
            ['route', 'Watch them arrive', 'Your creator’s arrival on a live map, with the shot list and chat in one place.'],
            ['star', 'Creators keep more', `0% fees on their first three jobs and ${Math.round(FEE_RATES.premium * 100)}–${Math.round(FEE_RATES.standard * 100)}% after, so the best people stay.`],
          ].map(([icon, title, body]) => (
            <div key={title}>
              <span className="diff-icon"><Icon name={icon as IconName} size={22} /></span>
              <strong>{title}</strong>
              <span>{body}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Darkroom offers band ──────────────────────────────────────────── */}
      {(offers.firstBooking.enabled || offers.crew.enabled) && (
        <section className="darkroom">
          <div className="wrap offers3">
            <h2 className="serif-title" style={{ color: '#fff' }}>Offers, <em>developing now.</em></h2>
            <div className="offers3-grid">
              {offers.firstBooking.enabled && (
                <div className="canister">
                  <span className="offer-code">{offers.firstBooking.code}</span>
                  <strong>{offers.firstBooking.label}</strong>
                  <span>Applied automatically, up to {formatPence(offers.firstBooking.capPence)}. No code needed.</span>
                  <Link href={searchUrl({ city })} className="btn gold">Book your first shoot</Link>
                </div>
              )}
              {offers.crew.enabled && (
                <div className="canister">
                  <span className="offer-code">{offers.crew.code}</span>
                  <strong>{offers.crew.label}</strong>
                  <span>Photo, video and drone on one booking, with one chat and one total.</span>
                  <Link href={searchUrl({ city })} className="btn ghost-light">Build a crew</Link>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── From request to reveal: a film strip ─────────────────────────── */}
      <section className="section">
        <div className="wrap"><h2 className="serif-title">From request to <em>reveal.</em></h2></div>
        <div className="filmstrip">
          {sprockets}
          <ol className="wrap film-frames">
            {[
              ['Request', 'Pick the moment, place and time. One creator, or a crew of five.'],
              ['Match', 'Instant-confirm creators lock in straight away. Others reply from their app.'],
              ['Track', 'Follow your creator to the door, with the shot list in one chat.'],
              ['Reveal', 'Get your shots, then rate each other. Everyone shows up at their best.'],
            ].map(([t, d], i) => (
              <li key={t}>
                <span className="film-no">{String(i + 1).padStart(2, '0')}</span>
                <strong>{t}</strong>
                <p>{d}</p>
              </li>
            ))}
          </ol>
          {sprockets}
        </div>
      </section>

      {/* ── Plan ahead ────────────────────────────────────────────────────── */}
      <section className="wrap section">
        <div className="plan">
          <div className="plan-form">
            <h2 className="serif-title" style={{ marginBottom: 8 }}>Plan your shoot <em>ahead.</em></h2>
            <p className="muted" style={{ marginTop: 0 }}>Pick the date and time, and we&apos;ll show who&apos;s free.</p>
            <div className="plan-fields">
              <label className="field"><Icon name="calendar" /><input type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} aria-label="Shoot date" /></label>
              <label className="field"><Icon name="route" /><input type="time" value={planTime} onChange={(e) => setPlanTime(e.target.value)} aria-label="Start time" /></label>
            </div>
            <button className="btn btn-lg" style={{ width: '100%' }} onClick={() => router.push(searchUrl({ date: planDate, time: planTime, city }))}>Next</button>
          </div>
          <div className="plan-benefits">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PLAN_AHEAD_IMAGE} alt="" loading="lazy" />
            <ul>
              <li><Icon name="calendar" size={20} /> Lock in your date and creator weeks in advance.</li>
              <li><Icon name="shield" size={20} /> Your total is fixed when you send the request.</li>
              <li><Icon name="route" size={20} /> Cancel free any time before the shoot starts.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ── Creators ──────────────────────────────────────────────────────── */}
      <section className="darkroom">
        <div className="wrap split-2">
          <div className="stack" style={{ alignContent: 'start' }}>
            <p className="eyebrow3" style={{ color: 'var(--gold)' }}>For creators</p>
            <h2 className="serif-title" style={{ color: '#fff' }}><Headline text={content.creators.headline} /></h2>
            <p className="lede band-muted">{content.creators.subhead}</p>
            <div className="row">
              <Link href="/join/" className="btn gold btn-lg">{content.creators.ctaLabel}</Link>
              <Link href="/earn/" className="link-muted band-muted">See creator benefits</Link>
            </div>
          </div>
          <div className="stack" style={{ gap: 24 }}>
            <PolaroidPile images={gallery(content.creators)} />
            <div className="fee-cards">
              <div><strong>0%</strong><span>on your first 3 bookings</span></div>
              <div><strong>{Math.round(FEE_RATES.premium * 100)}%</strong><span>on Premium</span></div>
              <div><strong>{Math.round(FEE_RATES.standard * 100)}%</strong><span>standard fee</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Apps ──────────────────────────────────────────────────────────── */}
      <section className="wrap section" style={{ paddingBottom: 96 }}>
        <h2 className="serif-title">It&apos;s easier in <em>the app.</em></h2>
        <div className="grid apps">
          <div className="app-card">
            <span className="app-icon"><Icon name="camera" size={26} /></span>
            <div><strong>Lumora</strong><span className="muted">Book, track and chat with your creator.</span></div>
            <span className="badge plain">Try it in your phone&apos;s browser today · stores coming soon</span>
          </div>
          <div className="app-card">
            <span className="app-icon gold"><Icon name="route" size={26} /></span>
            <div><strong>Lumora for creators</strong><span className="muted">Accept jobs, share your arrival and get rated.</span></div>
            <span className="badge plain">Same app · switch to creator mode</span>
          </div>
        </div>
      </section>
    </main>
  );
}
