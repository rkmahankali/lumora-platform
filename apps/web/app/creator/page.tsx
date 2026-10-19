'use client';

import { CREW_ROLES, formatPence, MAX_CREW } from '@lumora/shared';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Avatar, BackLink, ErrorText, Rating } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

function CreatorInner() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const { crew, setCrew } = useRuntime();
  const { data, error } = useLoad((api) => api.getCreator(id), [id]);
  const c = data?.creator;
  const back = new URLSearchParams(params);
  back.delete('id');

  return (
    <main className="wrap stack">
      <BackLink href={`/creators/?${back}`}>All creators</BackLink>
      <ErrorText error={error} />
      {c && (
        <div className="split">
          <div className="stack">
            <div className="row">
              <Avatar name={c.name} accent={c.accent} size={72} />
              <div>
                <h2 style={{ margin: 0 }}>{c.name}</h2>
                <div className="muted">{c.roles.map((r) => CREW_ROLES[r]).join(' · ')} — {c.area}</div>
              </div>
            </div>
            <p className="lede">{c.bio}</p>
            <div className="chips">{c.specialties.map((s) => <span key={s} className="badge plain">{s}</span>)}</div>
            {c.equipment.length > 0 && (
              <div>
                <h3>Kit</h3>
                <p className="muted">{c.equipment.join(' · ')}</p>
              </div>
            )}
            {c.languages.length > 0 && <p className="faint">Speaks {c.languages.join(', ')}</p>}
            {(c.portfolioUrl || c.instagram) && (
              <div className="row">
                {c.portfolioUrl && <a className="btn small ghost" href={c.portfolioUrl} target="_blank" rel="noopener noreferrer">Portfolio ↗</a>}
                {c.instagram && <a className="btn small ghost" href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noopener noreferrer">@{c.instagram} ↗</a>}
              </div>
            )}
          </div>
          <aside className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 24 }}>{formatPence(c.hourlyRatePence)}<span className="faint">/hr</span></strong>
              <Rating creator={c} />
            </div>
            <div className="chips">
              {c.verified && <span className="badge">Verified</span>}
              {c.insured && <span className="badge">Insured</span>}
              {c.instantConfirm && <span className="badge plain">Instant confirm</span>}
            </div>
            <p className="faint">{c.completedBookings} bookings completed</p>
            {crew.some((m) => m.creatorId === c.id) ? (
              <button className="btn gold" onClick={() => setCrew(crew.filter((m) => m.creatorId !== c.id))}>✓ In your crew</button>
            ) : (
              <button
                className="btn"
                disabled={crew.length >= MAX_CREW}
                onClick={() => setCrew([...crew, { creatorId: c.id, name: c.name, role: c.roles[0]!, hourlyRatePence: c.hourlyRatePence }])}
              >
                Add to crew
              </button>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}

export default function CreatorPage() {
  return <Suspense><CreatorInner /></Suspense>;
}
