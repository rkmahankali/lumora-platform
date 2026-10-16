'use client';

import { CREW_ROLES, OCCASIONS, type CrewRole } from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const CITIES = ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds', 'Liverpool', 'Cardiff'];

export default function Home() {
  const router = useRouter();
  const [occasion, setOccasion] = useState('wedding');
  const [city, setCity] = useState('London');
  const [date, setDate] = useState('');
  const [role, setRole] = useState<CrewRole>('photographer');

  const search = () => {
    const qs = new URLSearchParams({ occasion, city, role, ...(date ? { date } : {}) });
    router.push(`/creators/?${qs}`);
  };

  return (
    <main className="wrap stack" style={{ gap: 48 }}>
      <section className="stack" style={{ paddingTop: 32 }}>
        <span className="eyebrow">Book a creator</span>
        <h1>
          Your moments of glory,
          <br />
          captured by the best.
        </h1>
        <p className="lede">Vetted photographers and videographers near you — one creator or a whole crew — booked in under a minute.</p>

        <div className="card search-panel">
          <label>
            What are you capturing?
            <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
              {Object.entries(OCCASIONS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Location
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button className="btn" onClick={search}>See creators</button>
          <div className="chips" style={{ gridColumn: '1 / -1' }}>
            {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
              <button key={k} className={`chip ${role === k ? 'on' : ''}`} onClick={() => setRole(k)}>{v}</button>
            ))}
            <span className="faint" style={{ alignSelf: 'center' }}>Build a crew of up to 5</span>
          </div>
        </div>
      </section>

      <section className="row faint" style={{ gap: 24 }}>
        <span>✓ Verified &amp; insured creators</span>
        <span>✓ Ratings go both ways</span>
        <span>✓ Crews of up to five</span>
        <span>✓ Live arrival tracking</span>
      </section>

      <section className="grid">
        {([
          ['For you', 'Weddings, birthdays, portraits', 'Compare real portfolios, prices and availability. Book one creator or a full crew, then track them to your door.', '/creators/', 'Book a creator'],
          ['For creators', 'Photographers & videographers', 'Get booked, keep more — 12% standard, 9% on Premium, nothing on your first three bookings.', '/earn/', 'Become a creator'],
          ['The app', 'Book it like a ride', 'Request, match, track, done. Chat, shot lists and two-way ratings in one thread.', '/bookings/', 'My bookings'],
        ] as const).map(([eyebrow, title, body, href, cta]) => (
          <div key={title} className="card stack">
            <span className="eyebrow">{eyebrow}</span>
            <h3>{title}</h3>
            <p className="muted" style={{ margin: 0 }}>{body}</p>
            <Link className="btn ghost small" href={href} style={{ justifySelf: 'start' }}>{cta}</Link>
          </div>
        ))}
      </section>
    </main>
  );
}
