'use client';

import { computeFee, formatPence, FREE_BOOKINGS, type FeePlan } from '@lumora/shared';
import Link from 'next/link';
import { useState } from 'react';

type Choice = FeePlan | 'intro';

export default function EarnPage() {
  const [value, setValue] = useState(1500);
  const [plan, setPlan] = useState<Choice>('standard');
  const fee = computeFee(value * 100, plan === 'intro' ? 'standard' : plan, plan === 'intro' ? 0 : FREE_BOOKINGS);

  return (
    <main className="wrap stack" style={{ gap: 32 }}>
      <section className="stack">
        <span className="eyebrow">For creators</span>
        <h1>Built to grow creators — not just list them.</h1>
        <p className="lede">12% standard, 9% on Premium — and nothing at all on your first three bookings. No listing fees, no lead fees.</p>
      </section>
      <section className="card stack" style={{ maxWidth: 560 }}>
        <h3>See what you keep</h3>
        <div className="chips">
          {([['standard', 'Standard · 12%'], ['premium', 'Premium · 9%'], ['intro', 'First 3 bookings · 0%']] as [Choice, string][]).map(([k, v]) => (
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
        <Link className="btn" href="/account/" style={{ justifySelf: 'start' }}>Become a creator</Link>
      </section>
    </main>
  );
}
