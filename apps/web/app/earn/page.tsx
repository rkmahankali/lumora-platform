'use client';

import { computeFee, FEE_RATES, formatPence, FREE_BOOKINGS, MAX_CREW, type FeePlan } from '@lumora/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { CREATOR_IMAGES } from '@/lib/media';

type Status = 'live' | 'soon';

const BENEFITS: { icon: IconName; title: string; body: string; status: Status }[] = [
  { icon: 'pin', title: 'Get booked near you', body: 'Clients find you by city, occasion and style, and see your rate upfront. No bidding for leads.', status: 'live' },
  { icon: 'sparkle', title: 'Keep more of every job', body: `0% on your first ${FREE_BOOKINGS} bookings, then ${Math.round(FEE_RATES.standard * 100)}%, or ${Math.round(FEE_RATES.premium * 100)}% on Premium. No joining or listing fees.`, status: 'live' },
  { icon: 'calendar', title: 'Your rate, your hours', body: 'Set your hourly rate, accept the jobs you want and turn on instant confirm when you are free.', status: 'live' },
  { icon: 'crew', title: 'Shoot as a crew', body: `Join bookings of up to ${MAX_CREW} creators, so photo, video and drone work together on bigger jobs.`, status: 'live' },
  { icon: 'route', title: 'Live arrival and chat', body: 'Share your arrival, agree the shot list and keep every detail in one thread.', status: 'live' },
  { icon: 'star', title: 'Ratings both ways', body: 'You rate every client too, so you know who you are working with before you say yes.', status: 'live' },
  { icon: 'arrow', title: 'Refer and earn', body: 'Share your personal code with photographers you rate and see who joined with it. Bonuses are paid once in-app payouts launch.', status: 'live' },
  { icon: 'edit', title: 'AI editing studio', body: 'Cull, colour-match and retouch whole shoots in minutes with AI tools included in membership.', status: 'soon' },
  { icon: 'phone', title: '50 GB of client galleries', body: 'Upload photos and videos, then send one live link: favourites, downloads, sets, access codes and expiry dates included.', status: 'live' },
  { icon: 'camera', title: 'Rent gear from partners', body: 'Bodies, lenses, drones and lighting by the day at partner prices, delivered to the shoot.', status: 'soon' },
  { icon: 'shield', title: 'Masterclasses and training', body: 'Live sessions from working pros on lighting, drone licensing, editing and running your business.', status: 'soon' },
  { icon: 'sparkle', title: 'Competitions and awards', body: 'Monthly themes, judged showcases and featured spots on Lumora for the winners.', status: 'soon' },
];

const SPOTLIGHTS: { img: keyof typeof CREATOR_IMAGES; eyebrow: string; title: string; body: string; points: string[]; status: Status }[] = [
  {
    img: 'gear',
    eyebrow: 'Gear library',
    title: 'The kit you need, without buying it',
    body: 'Rent or lease camera bodies, lenses, drones and lighting from Lumora partners at member rates, by the day or for the season.',
    points: ['Partner pricing for members', 'Delivered to the shoot', 'Try before you buy'],
    status: 'soon',
  },
  {
    img: 'ai',
    eyebrow: 'Lumora AI studio',
    title: 'From shutter to client in one flow',
    body: 'Upload from your camera or phone, let AI flag the keepers, apply your look to the whole set and share a private gallery.',
    points: ['AI culling and colour matching', 'Cloud storage for every shoot', 'One-link client galleries'],
    status: 'soon',
  },
  {
    img: 'learn',
    eyebrow: 'Learn and compete',
    title: 'Get better, then get seen',
    body: 'Masterclasses from working professionals, plus competitions that put the best work in front of clients and brands.',
    points: ['Live and on-demand masterclasses', 'Monthly competitions', 'Featured creator spots'],
    status: 'soon',
  },
  {
    img: 'global',
    eyebrow: 'Global exposure',
    title: 'Grow from your city to the world',
    body: 'Brand field-tests, travel assignments and profiles shown to clients in other cities and countries as Lumora expands.',
    points: ['Brand Lab field tests', 'Travel and destination work', 'Profiles beyond your home city'],
    status: 'soon',
  },
  {
    img: 'referral',
    eyebrow: 'Refer and earn',
    title: 'Bring your best people with you',
    body: 'Every creator gets a personal referral code the moment they join. Share it, and earn a bonus for each creator who joins with it and completes a booking.',
    points: ['Your code is ready the moment you join', 'See how many creators joined with your code', 'Bonuses paid once in-app payouts launch'],
    status: 'live',
  },
];

const FAQ: [string, string][] = [
  ['What does it cost to join?', `Nothing. There are no joining, listing or lead fees. Lumora takes 0% on your first ${FREE_BOOKINGS} bookings, then ${Math.round(FEE_RATES.standard * 100)}% on Standard or ${Math.round(FEE_RATES.premium * 100)}% on Premium.`],
  ['What checks do you do?', 'A quick ID check for every creator, so clients know you are who you say you are. A basic DBS check is only needed if you want shoots involving children or vulnerable adults. You can start your profile straight away and add the checks when you are ready.'],
  ['How long does verification take?', 'You submit your legal name and consent in under a minute. Our team reviews it, usually within two working days, and the Verified badge appears on your profile.'],
  ['Can I take bookings before I am verified?', 'Yes. Your profile goes live as soon as you finish onboarding. The Verified badge is added once your checks pass, so clients can see it when they choose who to book.'],
  ['Do I need my own equipment?', 'You need the kit for the jobs you accept. The partner gear library, launching soon, will let you rent bodies, lenses, drones and lighting when you need more.'],
  ['When do the AI studio, storage and gear library launch?', 'They are rolling out in stages. Creators who join now are first in line, and we will email you as each one opens.'],
];

export default function EarnPage() {
  const [value, setValue] = useState(1500);
  const [plan, setPlan] = useState<FeePlan | 'intro'>('standard');
  const fee = computeFee(value * 100, plan === 'intro' ? 'standard' : plan, plan === 'intro' ? 0 : FREE_BOOKINGS);

  return (
    <main style={{ paddingBottom: 96 }}>
      {/* ── Hero ───────────────────────────────────────────────── */}
      <section className="band creator-hero">
        <div className="wrap split-2">
          <div className="stack" style={{ alignContent: 'start' }}>
            <span className="eyebrow" style={{ color: 'var(--gold)' }}>Lumora for creators</span>
            <h1 className="display">Get booked. Get better. Get seen.</h1>
            <p className="lede band-muted">
              One membership for photographers, videographers and drone pilots: paid work near you, the tools to deliver it and the exposure to grow.
            </p>
            <div className="row">
              <Link href="/join/" className="btn gold btn-lg">Join in 5 minutes</Link>
              <a href="#calculator" className="link-muted band-muted">See what you keep</a>
            </div>
            <p className="band-muted" style={{ margin: 0, fontSize: 14 }}>No joining fee · No lead fees · 0% on your first {FREE_BOOKINGS} bookings</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="creator-hero-img" src={CREATOR_IMAGES.hero} alt="" />
        </div>
      </section>

      <section className="wrap">
        <div className="proof">
          <div><strong>£0</strong><span>to join</span></div>
          <div><strong>0%</strong><span>fees on your first {FREE_BOOKINGS} jobs</span></div>
          <div><strong>{Math.round(FEE_RATES.premium * 100)}–{Math.round(FEE_RATES.standard * 100)}%</strong><span>after that</span></div>
          <div><strong>5 min</strong><span>to set up your profile</span></div>
        </div>
      </section>

      {/* ── Benefits ───────────────────────────────────────────── */}
      <section className="wrap section">
        <div className="section-head">
          <h2 className="section-title">Everything you pay for elsewhere, in one membership</h2>
          <p className="muted"><span className="status-pill live">Live</span> available today · <span className="status-pill soon">Soon</span> rolling out to members</p>
        </div>
        <div className="benefits">
          {BENEFITS.map((b) => (
            <div key={b.title} className="benefit">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="benefit-icon"><Icon name={b.icon} size={22} /></span>
                <span className={`status-pill ${b.status}`}>{b.status === 'live' ? 'Live' : 'Soon'}</span>
              </div>
              <strong>{b.title}</strong>
              <span>{b.body}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Spotlights (alternating) ───────────────────────────── */}
      {SPOTLIGHTS.map((s, i) => (
        <section key={s.title} className={`wrap section spotlight ${i % 2 ? 'flip' : ''}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={CREATOR_IMAGES[s.img]} alt="" loading="lazy" />
          <div className="stack" style={{ alignContent: 'center', gap: 12 }}>
            <div className="row">
              <span className="eyebrow">{s.eyebrow}</span>
              <span className={`status-pill ${s.status}`}>{s.status === 'live' ? 'Live' : 'Soon'}</span>
            </div>
            <h2 className="section-title" style={{ margin: 0 }}>{s.title}</h2>
            <p className="lede" style={{ margin: 0 }}>{s.body}</p>
            <ul className="checklist">
              {s.points.map((p) => <li key={p}><Icon name="shield" size={18} /> {p}</li>)}
            </ul>
          </div>
        </section>
      ))}

      {/* ── Calculator ─────────────────────────────────────────── */}
      <section className="wrap section" id="calculator">
        <div className="split-2">
          <div className="stack" style={{ alignContent: 'start' }}>
            <h2 className="section-title" style={{ margin: 0 }}>See what you keep</h2>
            <p className="lede" style={{ margin: 0 }}>Pick a booking value and your plan. No listing fees, no lead fees, no surprises.</p>
          </div>
          <div className="card stack" style={{ background: 'var(--surface-2)', border: 0 }}>
            <div className="chips">
              {([['standard', 'Standard · 12%'], ['premium', 'Premium · 9%'], ['intro', 'First 3 bookings · 0%']] as [FeePlan | 'intro', string][]).map(([k, v]) => (
                <button key={k} className={`chip ${plan === k ? 'on' : ''}`} onClick={() => setPlan(k)}>{v}</button>
              ))}
            </div>
            <label>
              Booking value: <strong>{formatPence(value * 100)}</strong>
              <input type="range" min={100} max={5000} step={50} value={value} onChange={(e) => setValue(Number(e.target.value))} />
            </label>
            <table>
              <tbody>
                <tr><td>Booking value</td><td>{formatPence(value * 100)}</td></tr>
                <tr><td>Lumora fee</td><td>−{formatPence(fee.feePence)}</td></tr>
                <tr><td><strong>You keep</strong></td><td><strong>{formatPence(fee.payoutPence)}</strong></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── Onboarding + vetting ───────────────────────────────── */}
      <section className="wrap section">
        <h2 className="section-title">Live in minutes. Verified in days.</h2>
        <ol className="steps">
          {[
            ['Create your account', 'Name, email and password. That is it.'],
            ['Tell us what you shoot', 'Roles, specialties, city and your hourly rate.'],
            ['Show your work', 'Add a portfolio link or Instagram. Optional, but clients love it.'],
            ['Get verified', 'A quick ID check for everyone. Basic DBS only for shoots with children.'],
          ].map(([t, d], i) => (
            <li key={t}>
              <span className="step-num">{i + 1}</span>
              <strong>{t}</strong>
              <p>{d}</p>
            </li>
          ))}
        </ol>
        <div className="vetting">
          <div>
            <Icon name="shield" size={24} />
            <strong>ID check</strong>
            <span>Every creator. Confirms your legal name matches your ID. Takes under a minute to submit.</span>
          </div>
          <div>
            <Icon name="crew" size={24} />
            <strong>Basic DBS</strong>
            <span>Optional. Only needed for shoots involving children or vulnerable adults. We help you arrange it.</span>
          </div>
          <div>
            <Icon name="star" size={24} />
            <strong>Verified badge</strong>
            <span>Shown on your profile once checks pass, so clients book you with confidence.</span>
          </div>
        </div>
      </section>

      {/* ── FAQ ───────────────────────────────────────────────── */}
      <section className="wrap section" style={{ maxWidth: 860 }}>
        <h2 className="section-title">Questions creators ask</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap section">
        <div className="offer-card dark" style={{ textAlign: 'center', justifyItems: 'center', padding: 48 }}>
          <strong style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>Your next client is already looking.</strong>
          <span>Join free. Your profile can be live in five minutes.</span>
          <Link href="/join/" className="btn gold btn-lg">Join Lumora</Link>
        </div>
      </section>
    </main>
  );
}
