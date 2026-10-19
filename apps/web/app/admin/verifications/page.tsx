'use client';

import { ApiError, CREW_ROLES, type PendingVerification, type VerificationDecision } from '@lumora/shared';
import Link from 'next/link';
import { useState } from 'react';
import { ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

interface Decided {
  creatorId: string;
  name: string;
  decision: VerificationDecision;
}

function ReviewCard({ v, onDecided }: { v: PendingVerification; onDecided: (d: Decided) => void }) {
  const { api } = useRuntime();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handle = v.instagram?.replace(/^@/, '');

  async function decide(decision: VerificationDecision) {
    setBusy(true);
    setError(null);
    try {
      await api.reviewVerification(v.creatorId, decision, note.trim() || undefined);
      onDecided({ creatorId: v.creatorId, name: v.name, decision });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong>{v.name}</strong>
          <div className="faint">{v.roles.map((r) => CREW_ROLES[r]).join(' · ')} — {v.city}</div>
        </div>
        <div className="chips">
          {v.dbsRequested ? <span className="badge">ID + basic DBS</span> : <span className="badge plain">ID check</span>}
        </div>
      </div>
      <div className="muted">
        Legal name <strong>{v.legalName ?? '—'}</strong>
        {v.submittedAt && <span className="faint"> · submitted {new Date(v.submittedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>}
      </div>
      <div className="row">
        <Link className="btn small ghost" href={`/creator/?id=${v.creatorId}`}>Profile</Link>
        {v.portfolioUrl && <a className="btn small ghost" href={v.portfolioUrl} target="_blank" rel="noopener noreferrer">Portfolio ↗</a>}
        {handle && <a className="btn small ghost" href={`https://instagram.com/${handle}`} target="_blank" rel="noopener noreferrer">@{handle} ↗</a>}
      </div>
      <label>
        Note (optional, kept with the decision)
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. ID matched passport" />
      </label>
      <ErrorText error={error} />
      <div className="row">
        <button className="btn small" disabled={busy} onClick={() => decide('approve')}>Approve</button>
        <button className="btn small danger" disabled={busy} onClick={() => decide('reject')}>Reject</button>
      </div>
    </div>
  );
}

function VerificationsInner() {
  const { data, error, reload } = useLoad((api) => api.listPendingVerifications().catch((e: Error) => {
    throw e instanceof ApiError && e.status === 403 ? new Error('This page is for Lumora admins only.') : e;
  }), []);
  const [decided, setDecided] = useState<Decided[]>([]);

  return (
    <main className="wrap stack">
      <div>
        <h2>Creator verification</h2>
        <p className="muted" style={{ margin: 0 }}>
          Check each creator&apos;s ID{data?.verifications.some((v) => v.dbsRequested) ? ' and DBS certificate' : ''} before approving. Approval adds the Verified badge to their profile.
        </p>
      </div>
      <ErrorText error={error} />
      {decided.map((d) => (
        <p key={d.creatorId} className="notice" style={{ margin: 0 }}>
          {d.name} {d.decision === 'approve' ? 'is now verified' : 'was rejected'}.{' '}
          <Link href={`/creator/?id=${d.creatorId}`}>View profile</Link>
        </p>
      ))}
      {data && !data.verifications.length && <div className="card muted">Nothing waiting for review.</div>}
      {data?.verifications.map((v) => (
        <ReviewCard
          key={v.creatorId}
          v={v}
          onDecided={(d) => {
            setDecided((prev) => [d, ...prev.filter((p) => p.creatorId !== d.creatorId)]);
            reload();
          }}
        />
      ))}
    </main>
  );
}

export default function AdminVerificationsPage() {
  return <RequireAuth><VerificationsInner /></RequireAuth>;
}
