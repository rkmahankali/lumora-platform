'use client';

import { OCCASION_SERVICES, QUOTE_CONSENT_TEXT, SERVICE_CATEGORIES, SERVICE_CATEGORY_IDS, type Occasion, type ServiceCategory } from '@lumora/shared';
import { useState } from 'react';

export const serviceImage = (c: ServiceCategory) => `/images/services/${c}.jpg`;

/** Photo tiles to tick the services a customer wants quotes for. */
export function ServicePicker({
  occasion,
  selected,
  onChange,
  exclude = [],
  limit = 4,
}: {
  occasion?: Occasion;
  selected: ServiceCategory[];
  onChange: (next: ServiceCategory[]) => void;
  /** Services already requested. */
  exclude?: ServiceCategory[];
  /** How many suggestions to show before "More services". */
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  const suggested = occasion ? OCCASION_SERVICES[occasion] : SERVICE_CATEGORY_IDS;
  const pool = (all ? [...suggested, ...SERVICE_CATEGORY_IDS.filter((c) => !suggested.includes(c))] : suggested.slice(0, limit)).filter((c) => !exclude.includes(c));
  const toggle = (c: ServiceCategory) => onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c]);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="svc-pick">
        {pool.map((c) => {
          const on = selected.includes(c);
          return (
            <button key={c} type="button" className={`svc-tile${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(c)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={serviceImage(c)} alt="" loading="lazy" />
              <span className="svc-tick" aria-hidden="true">{on ? '✓' : '+'}</span>
              <span className="svc-name">{SERVICE_CATEGORIES[c].name}</span>
            </button>
          );
        })}
      </div>
      {!all && SERVICE_CATEGORY_IDS.filter((c) => !exclude.includes(c)).length > pool.length && (
        <button type="button" className="chip" style={{ justifySelf: 'start' }} onClick={() => setAll(true)}>More services</button>
      )}
    </div>
  );
}

/** Phone number and the customer's consent to share their details with matched partners. */
export function QuoteConsent({ phone, onPhone, consent, onConsent }: { phone: string; onPhone: (v: string) => void; consent: boolean; onConsent: (v: boolean) => void }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <label>Phone for partners (optional)<input type="tel" value={phone} onChange={(e) => onPhone(e.target.value)} placeholder="07700 900123" /></label>
      <label className="svc-consent">
        <input type="checkbox" checked={consent} onChange={(e) => onConsent(e.target.checked)} />
        <span>{QUOTE_CONSENT_TEXT}</span>
      </label>
    </div>
  );
}
