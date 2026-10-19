'use client';

import { computeFee, CREW_ROLES, FREE_BOOKINGS, formatPence, type Creator, type CrewRole, type FeePlan } from '@lumora/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ErrorText } from '@/components/ui';
import { useRuntime } from '@/lib/runtime';

type Step = 'account' | 'confirm' | 'craft' | 'place' | 'work' | 'verify' | 'done';
const PROGRESS: Record<Step, number> = { account: 0, confirm: 0, craft: 1, place: 2, work: 3, verify: 4, done: 5 };

const SPECIALTIES = ['Weddings', 'Portraits', 'Events', 'Corporate', 'Families', 'Product', 'Food', 'Real estate', 'Fashion', 'Sports', 'Music', 'Aerial'];
const CITIES = ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds', 'Liverpool', 'Cardiff', 'Glasgow'];

interface Draft {
  roles: CrewRole[];
  specialties: string[];
  city: string;
  area: string;
  rate: number;
  plan: FeePlan;
  portfolioUrl: string;
  instagram: string;
  bio: string;
  referralCode: string;
}

const EMPTY: Draft = { roles: ['photographer'], specialties: [], city: 'London', area: '', rate: 90, plan: 'standard', portfolioUrl: '', instagram: '', bio: '', referralCode: '' };
const DRAFT_KEY = 'lumora.joinDraft';

function JoinInner() {
  const params = useSearchParams();
  const { auth, api, session, sessionReady, ready, devMode } = useRuntime();
  const [step, setStep] = useState<Step>('account');
  const [draft, setDraftState] = useState<Draft>({ ...EMPTY, referralCode: params.get('ref') ?? '' });
  const [account, setAccount] = useState({ name: '', email: '', password: '', code: '' });
  const [verify, setVerify] = useState({ legalName: '', dbs: false, consent: false });
  const [creator, setCreator] = useState<Creator | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Restore an unfinished draft (for example after checking email for the code).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) setDraftState((d) => ({ ...d, ...(JSON.parse(saved) as Draft), referralCode: d.referralCode || (JSON.parse(saved) as Draft).referralCode }));
    } catch {
      /* storage unavailable */
    }
  }, []);
  const setDraft = (patch: Partial<Draft>) =>
    setDraftState((d) => {
      const next = { ...d, ...patch };
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });

  // Signed-in visitors skip account creation; existing creators jump to verification.
  useEffect(() => {
    if (!ready || !sessionReady || !session || step !== 'account') return;
    api.me().then(({ creator: existing }) => {
      setVerify((v) => ({ ...v, legalName: v.legalName || session.name }));
      if (!existing) return setStep('craft');
      setCreator(existing);
      setStep(existing.verification?.status === 'not_started' || !existing.verification ? 'verify' : 'done');
    }, () => setStep('craft'));
  }, [ready, sessionReady, session, step, api]);

  const run = (fn: () => Promise<void>) => async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const ratePence = draft.rate * 100;
  const keepNow = computeFee(ratePence, draft.plan, 0).payoutPence;
  const keepLater = computeFee(ratePence, draft.plan).payoutPence;

  const saveProfile = run(async () => {
    const name = session?.name || account.name;
    const { creator: saved } = await api.saveCreatorProfile({
      name,
      roles: draft.roles,
      city: draft.city,
      area: draft.area,
      specialties: draft.specialties,
      bio: draft.bio,
      hourlyRatePence: ratePence,
      plan: draft.plan,
      portfolioUrl: draft.portfolioUrl,
      instagram: draft.instagram.replace(/^@/, ''),
      referralCode: draft.referralCode.trim() || undefined,
      languages: ['English'],
    });
    setCreator(saved);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* storage unavailable */
    }
    setVerify((v) => ({ ...v, legalName: v.legalName || name }));
    setStep('verify');
  });

  const referralLink = creator?.referralCode && typeof window !== 'undefined' ? `${location.origin}/join/?ref=${creator.referralCode}` : '';

  return (
    <main className="join">
      {step !== 'done' && (
        <div className="join-progress" aria-label={`Step ${PROGRESS[step] + 1} of 5`}>
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className={i <= PROGRESS[step] ? 'on' : ''} />)}
        </div>
      )}

      {step === 'account' && (
        <form className="join-card" onSubmit={run(async () => {
          const { needsConfirmation } = await auth.signUp(account.email.trim(), account.password, account.name.trim());
          if (needsConfirmation) return setStep('confirm');
          if (!devMode) await auth.signIn(account.email.trim(), account.password);
          setStep('craft');
        })}>
          <h1>Join Lumora as a creator</h1>
          <p className="muted" style={{ margin: 0 }}>Free to join. Your profile can be live in five minutes.</p>
          {devMode && <p className="notice">Local dev mode: any email and password works.</p>}
          <label>Your name<input autoComplete="name" required value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} /></label>
          <label>Email<input type="email" autoComplete="email" required value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} /></label>
          <label>Password<input type="password" autoComplete="new-password" minLength={8} required value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} />
            <span className="hint">At least 8 characters.</span>
          </label>
          <ErrorText error={error} />
          <div className="join-actions">
            <button className="btn btn-lg" disabled={busy || !ready}>Continue</button>
            <Link href="/signin/?next=/join/" className="link-muted">I already have an account</Link>
          </div>
        </form>
      )}

      {step === 'confirm' && (
        <form className="join-card" onSubmit={run(async () => {
          await auth.confirmSignUp(account.email.trim(), account.code.trim());
          await auth.signIn(account.email.trim(), account.password);
          setStep('craft');
        })}>
          <h1>Check your email</h1>
          <p className="muted" style={{ margin: 0 }}>We sent a 6-digit code to {account.email}.</p>
          <label>Code<input inputMode="numeric" autoComplete="one-time-code" required value={account.code} onChange={(e) => setAccount({ ...account, code: e.target.value })} /></label>
          <ErrorText error={error} />
          <div className="join-actions">
            <button className="btn btn-lg" disabled={busy}>Confirm</button>
            <button type="button" className="link-muted" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => auth.resendCode(account.email.trim())}>Resend code</button>
          </div>
        </form>
      )}

      {step === 'craft' && (
        <div className="join-card">
          <h1>What do you shoot?</h1>
          <p className="muted" style={{ margin: 0 }}>Pick everything that applies. Clients filter by these.</p>
          <div className="chips">
            {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
              <button key={k} type="button" className={`chip ${draft.roles.includes(k) ? 'on' : ''}`} onClick={() => setDraft({ roles: toggle(draft.roles, k) })}>{v}</button>
            ))}
          </div>
          <strong>Specialties</strong>
          <div className="chips">
            {SPECIALTIES.map((s) => (
              <button key={s} type="button" className={`chip ${draft.specialties.includes(s) ? 'on' : ''}`} onClick={() => setDraft({ specialties: toggle(draft.specialties, s) })}>{s}</button>
            ))}
          </div>
          <div className="join-actions">
            <button className="btn btn-lg" disabled={!draft.roles.length} onClick={() => setStep('place')}>Continue</button>
          </div>
        </div>
      )}

      {step === 'place' && (
        <div className="join-card">
          <h1>Where and how much?</h1>
          <div className="row" style={{ alignItems: 'end' }}>
            <label style={{ flex: 1, minWidth: 160 }}>City
              <input list="join-cities" value={draft.city} onChange={(e) => setDraft({ city: e.target.value })} />
              <datalist id="join-cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label style={{ flex: 1, minWidth: 160 }}><span>Area <span className="hint">(optional)</span></span>
              <input value={draft.area} placeholder="Shoreditch" onChange={(e) => setDraft({ area: e.target.value })} />
            </label>
          </div>
          <label><span>Your hourly rate: <strong>{formatPence(ratePence)}</strong></span>
            <input type="range" min={30} max={300} step={5} value={draft.rate} onChange={(e) => setDraft({ rate: Number(e.target.value) })} />
            <span className="hint">UK event photographers typically charge £125–£175 an hour. Pricing a little below that helps you win your first jobs.</span>
          </label>
          <div className="chips">
            <button type="button" className={`chip ${draft.plan === 'standard' ? 'on' : ''}`} onClick={() => setDraft({ plan: 'standard' })}>Standard · 12%</button>
            <button type="button" className={`chip ${draft.plan === 'premium' ? 'on' : ''}`} onClick={() => setDraft({ plan: 'premium' })}>Premium · 9%</button>
          </div>
          <p className="notice" style={{ margin: 0 }}>
            You keep <strong>{formatPence(keepNow)}</strong> an hour on your first {FREE_BOOKINGS} bookings, then {formatPence(keepLater)} an hour.
          </p>
          <div className="join-actions">
            <button className="btn btn-lg" disabled={!draft.city.trim()} onClick={() => setStep('work')}>Continue</button>
            <button type="button" className="link-muted" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setStep('craft')}>Back</button>
          </div>
        </div>
      )}

      {step === 'work' && (
        <form className="join-card" onSubmit={saveProfile}>
          <h1>Show your work</h1>
          <p className="muted" style={{ margin: 0 }}>All optional. You can add these later from your account.</p>
          <label>Portfolio website<input type="url" placeholder="https://yourname.com" value={draft.portfolioUrl} onChange={(e) => setDraft({ portfolioUrl: e.target.value })} /></label>
          <label>Instagram<input placeholder="@yourhandle" value={draft.instagram} onChange={(e) => setDraft({ instagram: e.target.value })} /></label>
          <label>A line about you<textarea maxLength={1000} placeholder="Relaxed, documentary-style wedding photographer. Eight years, 200+ weddings." value={draft.bio} onChange={(e) => setDraft({ bio: e.target.value })} /></label>
          <label><span>Referral code <span className="hint">(if another creator invited you)</span></span>
            <input value={draft.referralCode} placeholder="SOPHIE-7K2Q" onChange={(e) => setDraft({ referralCode: e.target.value.toUpperCase() })} />
          </label>
          <ErrorText error={error} />
          <div className="join-actions">
            <button className="btn btn-lg" disabled={busy}>{busy ? 'Creating your profile…' : 'Create my profile'}</button>
            <button type="button" className="link-muted" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setStep('place')}>Back</button>
          </div>
        </form>
      )}

      {step === 'verify' && (
        <form className="join-card" onSubmit={run(async () => {
          const { creator: saved } = await api.submitVerification({ legalName: verify.legalName, dbs: verify.dbs, consent: verify.consent as true });
          setCreator(saved);
          setStep('done');
        })}>
          <h1>Get your Verified badge</h1>
          <p className="muted" style={{ margin: 0 }}>Your profile is live. A quick check adds the Verified badge clients look for.</p>
          <label>Your legal name, as on your ID<input required autoComplete="name" value={verify.legalName} onChange={(e) => setVerify({ ...verify, legalName: e.target.value })} /></label>
          <label className="toggle">
            <input type="checkbox" checked={verify.dbs} onChange={(e) => setVerify({ ...verify, dbs: e.target.checked })} />
            <span><strong>Also request a basic DBS check</strong><br /><span className="hint">Only needed for shoots involving children or vulnerable adults.</span></span>
          </label>
          <label className="toggle">
            <input type="checkbox" required checked={verify.consent} onChange={(e) => setVerify({ ...verify, consent: e.target.checked })} />
            <span>I agree to Lumora checking my identity{verify.dbs ? ' and arranging a basic DBS check' : ''}.</span>
          </label>
          <ErrorText error={error} />
          <div className="join-actions">
            <button className="btn btn-lg" disabled={busy || !verify.consent}>Submit for verification</button>
            <button type="button" className="link-muted" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setStep('done')}>Do this later</button>
          </div>
        </form>
      )}

      {step === 'done' && (
        <div className="join-card">
          <span className="status-pill live" style={{ justifySelf: 'start' }}>You&apos;re live</span>
          <h1>Welcome to Lumora{creator ? `, ${creator.name.split(' ')[0]}` : ''}.</h1>
          <p className="muted" style={{ margin: 0 }}>
            {creator?.verification?.status === 'pending'
              ? 'Your verification is with our team. The Verified badge appears once it is approved.'
              : creator?.verification?.status === 'verified'
                ? 'You are verified.'
                : 'You can submit your verification any time from your account.'}
          </p>
          {referralLink && (
            <>
              <strong>Invite creators you rate</strong>
              <div className="copy-box">
                <code>{referralLink}</code>
                <button className="btn small" onClick={() => navigator.clipboard?.writeText(referralLink)}>Copy</button>
              </div>
            </>
          )}
          <div className="join-actions">
            {creator && <Link className="btn btn-lg" href={`/creator/?id=${creator.id}`}>View my profile</Link>}
            <Link className="link-muted" href="/bookings/">Go to my bookings</Link>
          </div>
        </div>
      )}
    </main>
  );
}

export default function JoinPage() {
  return <Suspense><JoinInner /></Suspense>;
}
