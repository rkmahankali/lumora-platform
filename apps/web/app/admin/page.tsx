'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/ui';
import { useLoad } from '@/lib/runtime';

function AdminHome() {
  const me = useLoad((a) => a.me(), []);
  const queue = useLoad((a) => (me.data?.isAdmin ? a.listPendingVerifications() : Promise.resolve(null)), [me.data?.isAdmin]);
  const quotes = useLoad((a) => (me.data?.isAdmin ? a.adminQuotes() : Promise.resolve(null)), [me.data?.isAdmin]);
  const newQuotes = quotes.data?.quotes.filter((q) => q.status === 'new').length;
  if (me.data && !me.data.isAdmin) return <main className="wrap"><h2>Admins only</h2></main>;
  return (
    <main className="wrap stack">
      <span className="eyebrow">Admin</span>
      <h2 style={{ margin: 0 }}>Lumora admin</h2>
      <div className="grid">
        <Link href="/admin/content/" className="biz-card">
          <strong>Website and app content</strong>
          <span className="muted">Hero, announcement, offers, explore cards, rate cards, creators page and app promo. Changes go live in seconds.</span>
        </Link>
        <Link href="/admin/verifications/" className="biz-card">
          <strong>Creator verifications</strong>
          <span className="muted">{queue.data ? `${queue.data.verifications.length} waiting for review.` : 'Approve or reject ID and DBS checks.'}</span>
        </Link>
        <Link href="/admin/quotes/" className="biz-card">
          <strong>Quote requests</strong>
          <span className="muted">{newQuotes !== undefined ? `${newQuotes} new request${newQuotes === 1 ? '' : 's'} to pass to partners.` : 'Customers asking Lumora Partners for quotes.'}</span>
        </Link>
        <Link href="/admin/partners/" className="biz-card">
          <strong>Lumora Partners</strong>
          <span className="muted">{quotes.data ? `${quotes.data.partners.length} event-service partners. Add, vet and sponsor them.` : 'Event-service partners: add, vet and sponsor.'}</span>
        </Link>
      </div>
    </main>
  );
}

export default function AdminPage() {
  return <RequireAuth><AdminHome /></RequireAuth>;
}
