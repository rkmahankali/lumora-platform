'use client';

import { OCCASIONS, SERVICE_CATEGORIES, SERVICE_CATEGORY_IDS, servesPlace, type Occasion, type PublicPartner, type ServiceCategory } from '@lumora/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { QuoteConsent, serviceImage, ServicePicker } from '@/components/EventServices';
import { ErrorText } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

function PartnerCard({ p }: { p: PublicPartner }) {
  return (
    <article className="svc-card">
      <div className="svc-card-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.image || serviceImage(p.category)} alt="" loading="lazy" />
        <div className="svc-badges">
          {p.sponsored && <span className="badge svc-sponsored">Sponsored</span>}
          {p.verified && <span className="badge ok">✓ Vetted</span>}
          {p.sample && <span className="badge plain">Sample listing</span>}
        </div>
      </div>
      <div className="stack" style={{ gap: 6, padding: 16 }}>
        <span className="eyebrow" style={{ margin: 0 }}>{SERVICE_CATEGORIES[p.category].name}</span>
        <strong style={{ fontSize: 17 }}>{p.name}</strong>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>{p.blurb}</p>
        <div className="row faint" style={{ gap: 10 }}>
          {p.priceFrom && <span style={{ color: 'var(--text)', fontWeight: 600 }}>{p.priceFrom}</span>}
          {p.rating ? <span>★ {p.rating.toFixed(1)}</span> : null}
          <span>{p.cities.join(', ')}</span>
        </div>
        {p.verified && <span className="faint">✓ {SERVICE_CATEGORIES[p.category].check}{/insurance/i.test(SERVICE_CATEGORIES[p.category].check) ? '' : ' · insured'}</span>}
        {p.website && <a className="faint" href={p.website} target="_blank" rel="noreferrer sponsored">Website ↗</a>}
      </div>
    </article>
  );
}

function QuoteForm({ initial }: { initial: ServiceCategory[] }) {
  const { api, session } = useRuntime();
  const [f, setF] = useState({ occasion: 'wedding' as Occasion, date: '', place: '', notes: '' });
  const [picked, setPicked] = useState<ServiceCategory[]>(initial);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="card stack svc-quote" id="quote">
        <h3 style={{ margin: 0 }}>Get quotes</h3>
        <p className="muted" style={{ margin: 0 }}>Tell us about your event and we’ll ask up to 3 vetted partners per service to quote. Free, and nothing is booked.</p>
        <Link className="btn gold" href="/signin/?next=/services/%23quote" style={{ justifySelf: 'start' }}>Sign in to get quotes</Link>
      </div>
    );
  }
  if (sent) {
    return (
      <div className="card stack svc-quote" id="quote">
        <h3 style={{ margin: 0 }}>Request sent</h3>
        <p className="muted" style={{ margin: 0 }}>{sent}</p>
        <button className="btn ghost" style={{ justifySelf: 'start' }} onClick={() => (setSent(null), setPicked([]), setConsent(false))}>Ask for something else</button>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { quote } = await api.requestQuotes({ ...f, categories: picked, phone, consent: true });
      const n = quote.matches.reduce((s, m) => s + m.partners.length, 0);
      setSent(n ? `We’ve passed your request to ${n} partner${n > 1 ? 's' : ''}. They’ll contact you by email${phone ? ' or phone' : ''}.` : 'We’re finding partners near you and will be in touch by email.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card stack svc-quote" id="quote" onSubmit={submit}>
      <h3 style={{ margin: 0 }}>Get quotes</h3>
      <div className="row">
        <label style={{ flex: 1, minWidth: 180 }}>
          Occasion
          <select value={f.occasion} onChange={(e) => setF({ ...f, occasion: e.target.value as Occasion })}>
            {Object.entries(OCCASIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label style={{ width: 170 }}>Date<input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      </div>
      <label>Town or venue<input required minLength={2} value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} placeholder="e.g. Troxy, London E1" /></label>
      <ServicePicker occasion={f.occasion} selected={picked} onChange={setPicked} limit={6} />
      <label>Anything partners should know<textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Guest numbers, timings, budget…" /></label>
      <QuoteConsent phone={phone} onPhone={setPhone} consent={consent} onConsent={setConsent} />
      <ErrorText error={error} />
      <button className="btn gold" disabled={busy || !consent || !picked.length} style={{ justifySelf: 'start' }}>
        {busy ? 'Sending…' : picked.length ? `Get quotes for ${picked.length} service${picked.length > 1 ? 's' : ''}` : 'Pick at least one service'}
      </button>
    </form>
  );
}

function ServicesInner() {
  const params = useSearchParams();
  const initial = params.get('category') as ServiceCategory | null;
  const [category, setCategory] = useState<ServiceCategory | 'all'>(initial && initial in SERVICE_CATEGORIES ? initial : 'all');
  const [city, setCity] = useState('');
  const { data, error } = useLoad((a) => a.listPartners(), []);

  const shown = useMemo(
    () => (data?.partners ?? []).filter((p) => (category === 'all' || p.category === category) && (!city.trim() || servesPlace(p, city.trim()))),
    [data, category, city],
  );

  return (
    <main>
      <section className="svc-hero">
        <div className="wrap">
          <span className="eyebrow">Lumora Partners</span>
          <h1 className="serif-display" style={{ maxWidth: 820 }}>Everything around the shoot.</h1>
          <p className="svc-hero-sub">Makeup, stages, catering, DJs, hosts, venues, transport and security from vetted local partners. Ask once, get up to three quotes per service.</p>
          <a className="btn gold" href="#quote">Get quotes</a>
        </div>
      </section>

      <div className="wrap stack" style={{ paddingTop: 28, paddingBottom: 60 }}>
        <div className="svc-cats" role="tablist" aria-label="Services">
          <button role="tab" aria-selected={category === 'all'} className={`svc-cat${category === 'all' ? ' on' : ''}`} onClick={() => setCategory('all')}>
            <span className="svc-cat-all">All</span>
            <span>All services</span>
          </button>
          {SERVICE_CATEGORY_IDS.map((c) => (
            <button key={c} role="tab" aria-selected={category === c} className={`svc-cat${category === c ? ' on' : ''}`} onClick={() => setCategory(c)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={serviceImage(c)} alt="" loading="lazy" />
              <span>{SERVICE_CATEGORIES[c].name}</span>
            </button>
          ))}
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ margin: 0 }}>{category === 'all' ? 'All partners' : SERVICE_CATEGORIES[category].name}</h2>
            <p className="muted" style={{ margin: '4px 0 0' }}>{category === 'all' ? 'Vetted for insurance and the licences their work needs.' : `${SERVICE_CATEGORIES[category].blurb} Partners are checked for: ${SERVICE_CATEGORIES[category].check.toLowerCase()}.`}</p>
          </div>
          <label style={{ width: 220 }}>Town or city<input value={city} onChange={(e) => setCity(e.target.value)} placeholder="London" /></label>
        </div>

        <ErrorText error={error} />
        <div className="split svc-split">
          <div>
            {data && !shown.length && (
              <div className="card stack">
                <strong>No partners listed here yet</strong>
                <p className="muted" style={{ margin: 0 }}>We’re onboarding partners in this area. Ask for quotes anyway and we’ll find someone for you.</p>
              </div>
            )}
            <div className="svc-grid">{shown.map((p) => <PartnerCard key={p.id} p={p} />)}</div>
            <p className="faint" style={{ marginTop: 16 }}>Sponsored listings are paid placements. They’re shown first here but never change which partners we send your request to.</p>
          </div>
          <QuoteForm initial={category === 'all' ? [] : [category]} />
        </div>
      </div>
    </main>
  );
}

export default function ServicesPage() {
  return (
    <Suspense>
      <ServicesInner />
    </Suspense>
  );
}
