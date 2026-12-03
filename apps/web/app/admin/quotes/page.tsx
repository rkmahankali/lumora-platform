'use client';

import { OCCASIONS, QUOTE_STATUSES, SERVICE_CATEGORIES, type Partner, type QuoteRequest, type QuoteStatus } from '@lumora/shared';
import { useState } from 'react';
import { BackLink, ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

/** The email a partner receives about a request, for staff to send from their own mail app. */
function partnerEmail(q: QuoteRequest, p: Partner) {
  const subject = `Quote request via Lumora: ${SERVICE_CATEGORIES[p.category].name}, ${q.date}`;
  const body = [
    `Hello${p.contactName ? ` ${p.contactName}` : ''},`,
    '',
    `A Lumora customer would like a quote for ${SERVICE_CATEGORIES[p.category].name.toLowerCase()}.`,
    '',
    `Event: ${OCCASIONS[q.occasion]}`,
    `Date: ${q.date}`,
    `Where: ${q.place}`,
    q.notes ? `Notes: ${q.notes}` : '',
    '',
    `Customer: ${q.name}`,
    `Email: ${q.email}`,
    q.phone ? `Phone: ${q.phone}` : '',
    '',
    'They agreed to share these details with up to three Lumora Partners. Please reply to them directly within 2 working days.',
    '',
    'Thanks,',
    'Lumora Partners team',
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  return `mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function QuoteCard({ q, partners, onChange }: { q: QuoteRequest; partners: Map<string, Partner>; onChange: (q: QuoteRequest) => void }) {
  const { api } = useRuntime();
  const [note, setNote] = useState(q.adminNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const update = async (input: { status?: QuoteStatus; adminNote?: string }) => {
    setError(null);
    try {
      onChange((await api.updateQuote(q.id, input)).quote);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong>{q.name}</strong> <span className="faint">· {q.email}{q.phone ? ` · ${q.phone}` : ''}</span>
          <div className="faint">{OCCASIONS[q.occasion]} · {q.date} · {q.place}{q.bookingId ? ' · from a booking' : ''} · asked {new Date(q.createdAt).toLocaleString('en-GB')}</div>
        </div>
        <span className={`badge ${q.status === 'new' ? '' : q.status === 'forwarded' ? 'ok' : 'plain'}`}>{QUOTE_STATUSES[q.status]}</span>
      </div>
      {q.notes && <p className="muted" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>“{q.notes}”</p>}
      {q.matches.map((m) => (
        <div key={m.category} className="stack" style={{ gap: 6 }}>
          <strong style={{ fontSize: 14 }}>{SERVICE_CATEGORIES[m.category].name}</strong>
          {!m.partnerIds.length && <span className="error" style={{ margin: 0 }}>No partner matched. Find one, add them under Partners, then email them.</span>}
          <div className="row" style={{ gap: 8 }}>
            {m.partnerIds.map((id) => {
              const p = partners.get(id);
              return p ? (
                <a key={id} className="btn small ghost" href={partnerEmail(q, p)} title={p.email}>✉ {p.name}</a>
              ) : (
                <span key={id} className="badge plain">Removed partner</span>
              );
            })}
          </div>
        </div>
      ))}
      <div className="row" style={{ alignItems: 'end' }}>
        <label style={{ flex: 1, minWidth: 240 }}>Team note<input value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (q.adminNote ?? '') && update({ adminNote: note })} placeholder="e.g. Emailed all three on 3 Dec" /></label>
        {q.status !== 'forwarded' && <button className="btn small" onClick={() => update({ status: 'forwarded' })}>Mark as sent</button>}
        {q.status !== 'closed' && <button className="btn small ghost" onClick={() => update({ status: 'closed' })}>Close</button>}
        {q.status === 'closed' && <button className="btn small ghost" onClick={() => update({ status: 'new' })}>Reopen</button>}
      </div>
      <ErrorText error={error} />
    </div>
  );
}

function QuotesInner() {
  const me = useLoad((a) => a.me(), []);
  const { data, error } = useLoad((a) => a.adminQuotes(), [], 30_000);
  const [filter, setFilter] = useState<QuoteStatus | 'all'>('new');
  const [overrides, setOverrides] = useState<Record<string, QuoteRequest>>({});
  if (me.data && !me.data.isAdmin) return <main className="wrap"><h2>Admins only</h2></main>;
  const partners = new Map((data?.partners ?? []).map((p) => [p.id, p]));
  const quotes = (data?.quotes ?? []).map((q) => overrides[q.id] ?? q);
  const shown = quotes.filter((q) => filter === 'all' || q.status === filter);

  return (
    <main className="wrap stack">
      <BackLink href="/admin/">Admin</BackLink>
      <div>
        <h2 style={{ margin: 0 }}>Quote requests</h2>
        <p className="muted" style={{ margin: '4px 0 0' }}>Each request lists up to three matched partners per service. Click a partner to open a ready-written email in your mail app, then mark the request as sent.</p>
      </div>
      <div className="row" style={{ gap: 6 }}>
        {(['new', 'forwarded', 'closed', 'all'] as const).map((s) => (
          <button key={s} className={`chip ${filter === s ? 'on' : ''}`} onClick={() => setFilter(s)}>
            {s === 'all' ? 'All' : QUOTE_STATUSES[s]} {s !== 'all' && <span style={{ opacity: 0.6 }}>{quotes.filter((q) => q.status === s).length}</span>}
          </button>
        ))}
      </div>
      <ErrorText error={error} />
      {data && !shown.length && <p className="muted">Nothing here.</p>}
      {shown.map((q) => <QuoteCard key={q.id} q={q} partners={partners} onChange={(n) => setOverrides((o) => ({ ...o, [n.id]: n }))} />)}
    </main>
  );
}

export default function AdminQuotesPage() {
  return <RequireAuth><QuotesInner /></RequireAuth>;
}
