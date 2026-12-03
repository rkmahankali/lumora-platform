'use client';

import { SERVICE_CATEGORIES, SERVICE_CATEGORY_IDS, UK_WIDE, type Partner, type PartnerInput, type ServiceCategory } from '@lumora/shared';
import { useState } from 'react';
import { serviceImage } from '@/components/EventServices';
import { BackLink, ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

const EMPTY: PartnerInput = { name: '', category: 'makeup', cities: ['London'], blurb: '', email: '', sponsored: false, enabled: true, verified: false };

function PartnerForm({ partner, onDone }: { partner: Partner | null; onDone: () => void }) {
  const { api } = useRuntime();
  const [f, setF] = useState<PartnerInput>(partner ? { ...partner } : EMPTY);
  const [cities, setCities] = useState((partner?.cities ?? EMPTY.cities).join(', '));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = (k: keyof PartnerInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const flag = (k: 'sponsored' | 'enabled' | 'verified' | 'sample') => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.checked });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const rating = f.rating === undefined || (f.rating as unknown) === '' ? undefined : Number(f.rating);
      await api.savePartner({ ...f, rating, cities: cities.split(',').map((c) => c.trim()).filter(Boolean) }, partner?.id);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="card stack" onSubmit={save}>
      <h3 style={{ margin: 0 }}>{partner ? `Edit ${partner.name}` : 'Add a partner'}</h3>
      <div className="row">
        <label style={{ flex: 2, minWidth: 220 }}>Business name<input required value={f.name} onChange={text('name')} /></label>
        <label style={{ flex: 1, minWidth: 200 }}>
          Service
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ServiceCategory })}>
            {SERVICE_CATEGORY_IDS.map((c) => <option key={c} value={c}>{SERVICE_CATEGORIES[c].name}</option>)}
          </select>
        </label>
      </div>
      <label>Short description (shown publicly)<textarea required minLength={10} maxLength={280} value={f.blurb} onChange={text('blurb')} style={{ minHeight: 70 }} /></label>
      <div className="row">
        <label style={{ flex: 2, minWidth: 220 }}>Cities served, comma separated (or “{UK_WIDE}”)<input required value={cities} onChange={(e) => setCities(e.target.value)} /></label>
        <label style={{ flex: 1, minWidth: 140 }}>Price from<input value={f.priceFrom ?? ''} onChange={text('priceFrom')} placeholder="From £450" /></label>
        <label style={{ width: 100 }}>Rating<input type="number" min={0} max={5} step={0.1} value={f.rating ?? ''} onChange={(e) => setF({ ...f, rating: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
      </div>
      <div className="row">
        <label style={{ flex: 1, minWidth: 220 }}>Website<input type="url" value={f.website ?? ''} onChange={text('website')} placeholder="https://" /></label>
        <label style={{ flex: 1, minWidth: 220 }}>Image URL (optional)<input value={f.image ?? ''} onChange={text('image')} placeholder={serviceImage(f.category)} /></label>
      </div>
      <h4 style={{ margin: '8px 0 0' }}>Private: where quote requests go</h4>
      <div className="row">
        <label style={{ flex: 1, minWidth: 200 }}>Contact name<input value={f.contactName ?? ''} onChange={text('contactName')} /></label>
        <label style={{ flex: 1, minWidth: 220 }}>Email<input type="email" required value={f.email} onChange={text('email')} /></label>
        <label style={{ flex: 1, minWidth: 160 }}>Phone<input type="tel" value={f.phone ?? ''} onChange={text('phone')} /></label>
      </div>
      <label>Checks done (licence numbers, insurance expiry; never shown publicly)<textarea value={f.checksNote ?? ''} onChange={text('checksNote')} style={{ minHeight: 60 }} placeholder={`Needs: ${SERVICE_CATEGORIES[f.category].check.toLowerCase()}${/insurance/i.test(SERVICE_CATEGORIES[f.category].check) ? '' : ' and public liability insurance'}`} /></label>
      <div className="row" style={{ gap: 18 }}>
        <label className="svc-consent"><input type="checkbox" checked={!!f.enabled} onChange={flag('enabled')} /><span>Listed</span></label>
        <label className="svc-consent"><input type="checkbox" checked={!!f.verified} onChange={flag('verified')} /><span>Vetted (checks done)</span></label>
        <label className="svc-consent"><input type="checkbox" checked={!!f.sponsored} onChange={flag('sponsored')} /><span>Sponsored placement (paid)</span></label>
        <label className="svc-consent"><input type="checkbox" checked={!!f.sample} onChange={flag('sample')} /><span>Sample listing</span></label>
      </div>
      <ErrorText error={error} />
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save partner'}</button>
        <button type="button" className="btn ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function PartnersInner() {
  const { api } = useRuntime();
  const me = useLoad((a) => a.me(), []);
  const { data, error, reload } = useLoad((a) => a.adminPartners(), []);
  const [editing, setEditing] = useState<Partner | 'new' | null>(null);
  if (me.data && !me.data.isAdmin) return <main className="wrap"><h2>Admins only</h2></main>;
  const done = () => (setEditing(null), reload());

  return (
    <main className="wrap stack">
      <BackLink href="/admin/">Admin</BackLink>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0 }}>Lumora Partners</h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>Event-service partners shown in the directory and matched to quote requests. Sponsored ones are shown first in the directory but never change matching.</p>
        </div>
        {!editing && <button className="btn" onClick={() => setEditing('new')}>Add partner</button>}
      </div>
      <ErrorText error={error} />
      {editing && <PartnerForm key={editing === 'new' ? 'new' : editing.id} partner={editing === 'new' ? null : editing} onDone={done} />}
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="admin-table">
          <thead>
            <tr><th>Partner</th><th>Service</th><th>Cities</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {data?.partners.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.name}</strong><div className="faint">{p.email}</div></td>
                <td>{SERVICE_CATEGORIES[p.category].name}</td>
                <td className="faint">{p.cities.join(', ')}</td>
                <td>
                  <div className="row" style={{ gap: 4 }}>
                    {!p.enabled && <span className="badge plain">Hidden</span>}
                    {p.verified ? <span className="badge ok">Vetted</span> : <span className="badge bad">Not vetted</span>}
                    {p.sponsored && <span className="badge">Sponsored</span>}
                    {p.sample && <span className="badge plain">Sample</span>}
                  </div>
                </td>
                <td>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <button className="btn small ghost" onClick={() => setEditing(p)}>Edit</button>
                    <button className="btn small danger" onClick={async () => confirm(`Remove ${p.name} from Lumora Partners?`) && (await api.deletePartner(p.id), reload())}>Remove</button>
                  </div>
                </td>
              </tr>
            ))}
            {data && !data.partners.length && <tr><td colSpan={5} className="muted">No partners yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export default function AdminPartnersPage() {
  return <RequireAuth><PartnersInner /></RequireAuth>;
}
