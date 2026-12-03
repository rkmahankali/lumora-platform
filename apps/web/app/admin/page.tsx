'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/ui';
import { useLoad } from '@/lib/runtime';

function AdminHome() {
  const me = useLoad((a) => a.me(), []);
  const queue = useLoad((a) => (me.data?.isAdmin ? a.listPendingVerifications() : Promise.resolve(null)), [me.data?.isAdmin]);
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
      </div>
    </main>
  );
}

export default function AdminPage() {
  return <RequireAuth><AdminHome /></RequireAuth>;
}
