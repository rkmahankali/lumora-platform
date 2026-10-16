'use client';

import { CREW_ROLES, formatPence, MAX_CREW, type Creator, type CrewRole } from '@lumora/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Avatar, ErrorText, Rating } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

function CreatorsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [city, setCity] = useState(params.get('city') ?? '');
  const [role, setRole] = useState<CrewRole | ''>((params.get('role') as CrewRole) ?? '');
  const [q, setQ] = useState('');
  const { crew, setCrew } = useRuntime();
  const { data, error } = useLoad((api) => api.listCreators({ city, role: role || undefined, q }), [city, role, q]);

  const inCrew = (id: string) => crew.some((m) => m.creatorId === id);
  const toggle = (c: Creator) => {
    if (inCrew(c.id)) return setCrew(crew.filter((m) => m.creatorId !== c.id));
    if (crew.length >= MAX_CREW) return;
    const pick = role && c.roles.includes(role) ? role : c.roles[0]!;
    setCrew([...crew, { creatorId: c.id, name: c.name, role: pick, hourlyRatePence: c.hourlyRatePence }]);
  };
  const qs = params.toString();

  return (
    <main className="wrap stack">
      <h2>Creators{city ? ` in ${city}` : ''}</h2>
      <div className="row">
        <input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} style={{ maxWidth: 200 }} />
        <input placeholder="Search style, specialty…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} />
        <div className="chips">
          <button className={`chip ${role === '' ? 'on' : ''}`} onClick={() => setRole('')}>All</button>
          {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
            <button key={k} className={`chip ${role === k ? 'on' : ''}`} onClick={() => setRole(k)}>{v}</button>
          ))}
        </div>
      </div>
      <ErrorText error={error} />
      {data && !data.creators.length && <p className="muted">No creators match yet — try another city or role.</p>}
      <div className="grid">
        {data?.creators.map((c) => (
          <div key={c.id} className="card stack" style={{ gap: 12 }}>
            <div className="row">
              <Avatar name={c.name} accent={c.accent} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link href={`/creator/?id=${c.id}&${qs}`} style={{ fontWeight: 600, textDecoration: 'none' }}>{c.name}</Link>
                <div className="faint">{c.area}</div>
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 14 }}>
              <Rating creator={c} />
              <strong>{formatPence(c.hourlyRatePence)}/hr</strong>
            </div>
            <div className="chips">
              {c.verified && <span className="badge">Verified</span>}
              {c.instantConfirm && <span className="badge plain">Instant confirm</span>}
              {c.specialties.slice(0, 3).map((s) => <span key={s} className="badge plain">{s}</span>)}
            </div>
            <button className={`btn small ${inCrew(c.id) ? 'gold' : 'ghost'}`} onClick={() => toggle(c)} disabled={!inCrew(c.id) && crew.length >= MAX_CREW}>
              {inCrew(c.id) ? '✓ In your crew' : 'Add to crew'}
            </button>
          </div>
        ))}
      </div>
      {crew.length > 0 && (
        <div className="crew-bar">
          <span>
            <strong>{crew.length}</strong> of {MAX_CREW} in your crew
          </span>
          <button className="btn small" onClick={() => router.push(`/book/?${qs}`)}>Continue</button>
        </div>
      )}
    </main>
  );
}

export default function CreatorsPage() {
  return <Suspense><CreatorsInner /></Suspense>;
}
