'use client';

import { CREW_ROLES, creatorRating, type Creator, type CrewRole, type FeePlan } from '@lumora/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

function CreatorForm({ creator, onSaved }: { creator: Creator | null; onSaved: () => void }) {
  const { api, session } = useRuntime();
  const [f, setF] = useState({
    name: creator?.name ?? session?.name ?? '',
    roles: creator?.roles ?? (['photographer'] as CrewRole[]),
    city: creator?.city ?? 'London',
    area: creator?.area ?? '',
    specialties: creator?.specialties.join(', ') ?? '',
    bio: creator?.bio ?? '',
    rate: String((creator?.hourlyRatePence ?? 15_000) / 100),
    equipment: creator?.equipment.join(', ') ?? '',
    languages: creator?.languages.join(', ') ?? 'English',
    plan: creator?.plan ?? ('standard' as FeePlan),
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setError(null);
    try {
      await api.saveCreatorProfile({
        name: f.name, roles: f.roles, city: f.city, area: f.area, bio: f.bio, plan: f.plan,
        hourlyRatePence: Math.round(Number(f.rate) * 100),
        specialties: list(f.specialties), equipment: list(f.equipment), languages: list(f.languages),
      });
      setSaved(true);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="card stack">
      <h3>{creator ? 'Your creator profile' : 'Become a creator'}</h3>
      {creator && <p className="faint">Rating {creatorRating(creator) ?? '—'} · {creator.completedBookings} completed bookings</p>}
      <label>Display name<input value={f.name} onChange={set('name')} /></label>
      <div className="chips">
        {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
          <button key={k} type="button" className={`chip ${f.roles.includes(k) ? 'on' : ''}`}
            onClick={() => setF({ ...f, roles: f.roles.includes(k) ? f.roles.filter((r) => r !== k) : [...f.roles, k] })}>{v}</button>
        ))}
      </div>
      <div className="row">
        <label style={{ flex: 1 }}>City<input value={f.city} onChange={set('city')} /></label>
        <label style={{ flex: 1 }}>Area<input value={f.area} onChange={set('area')} placeholder="Shoreditch, London" /></label>
        <label style={{ width: 140 }}>£ per hour<input type="number" min={10} value={f.rate} onChange={set('rate')} /></label>
      </div>
      <label>Specialties (comma separated)<input value={f.specialties} onChange={set('specialties')} placeholder="Weddings, Portraits" /></label>
      <label>Bio<textarea value={f.bio} onChange={set('bio')} /></label>
      <label>Kit (comma separated)<input value={f.equipment} onChange={set('equipment')} /></label>
      <label>Languages<input value={f.languages} onChange={set('languages')} /></label>
      <label>Plan
        <select value={f.plan} onChange={set('plan')}>
          <option value="standard">Standard · 12% fee</option>
          <option value="premium">Premium · 9% fee</option>
        </select>
      </label>
      <ErrorText error={error} />
      <button className="btn" onClick={save}>{creator ? 'Save profile' : 'Create creator profile'}</button>
      {saved && <span className="faint">Saved.</span>}
    </div>
  );
}

function AccountInner() {
  const { api, auth } = useRuntime();
  const router = useRouter();
  const { data, error, reload } = useLoad((a) => a.me(), []);
  const [name, setName] = useState('');
  useEffect(() => setName(data?.user.name ?? ''), [data]);

  return (
    <main className="wrap stack" style={{ maxWidth: 760 }}>
      <h2>Account</h2>
      <ErrorText error={error} />
      {data && (
        <>
          <div className="card stack">
            <div className="faint">{data.user.email}</div>
            <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'end' }}>
              <label style={{ flex: 1 }}>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
              <button className="btn ghost" onClick={() => api.updateMe(name).then(reload)}>Save</button>
            </div>
            <div className="row">
              <span className="faint">Client rating: {data.user.ratingCount ? (data.user.ratingSum / data.user.ratingCount).toFixed(1) : '—'}</span>
              <button className="btn small ghost" style={{ marginLeft: 'auto' }} onClick={async () => { await auth.signOut(); router.replace('/'); }}>Sign out</button>
            </div>
          </div>
          {data.creator ? (
            <div className="card stack">
              <h3>Verification and referrals</h3>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>Verified badge</span>
                {data.creator.verified ? (
                  <span className="status-pill live">Verified</span>
                ) : data.creator.verification?.status === 'pending' ? (
                  <span className="status-pill soon">In review</span>
                ) : (
                  <Link className="btn small" href="/join/">Get verified</Link>
                )}
              </div>
              {data.creator.referralCode && (
                <>
                  <span className="muted">Your referral code <strong>{data.creator.referralCode}</strong> · {data.referrals} creator{data.referrals === 1 ? '' : 's'} joined with it</span>
                  <div className="copy-box">
                    <code>{`${location.origin}/join/?ref=${data.creator.referralCode}`}</code>
                    <button className="btn small" onClick={() => navigator.clipboard?.writeText(`${location.origin}/join/?ref=${data.creator!.referralCode}`)}>Copy</button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="card stack">
              <h3>Earn with Lumora</h3>
              <p className="muted" style={{ margin: 0 }}>Set up a creator profile in five minutes and start getting booked.</p>
              <Link className="btn" href="/join/" style={{ justifySelf: 'start' }}>Become a creator</Link>
            </div>
          )}
          {data.creator && <CreatorForm key={data.creator.id} creator={data.creator} onSaved={reload} />}
        </>
      )}
    </main>
  );
}

export default function AccountPage() {
  return <RequireAuth><AccountInner /></RequireAuth>;
}
