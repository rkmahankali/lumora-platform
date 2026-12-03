'use client';

import { AuthError } from '@lumora/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ErrorText } from '@/components/ui';
import { useRuntime } from '@/lib/runtime';

type Step = 'signin' | 'signup' | 'confirm';

function SignInInner() {
  const { auth, devMode } = useRuntime();
  const router = useRouter();
  const next = useSearchParams().get('next') ?? '/bookings/';
  const [step, setStep] = useState<Step>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = (fn: () => Promise<void>) => async (e: React.FormEvent) => {
    e.preventDefault();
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
  const done = () => router.replace(next);

  return (
    <main className="wrap" style={{ maxWidth: 440 }}>
      <h2>{step === 'signup' ? 'Create your account' : step === 'confirm' ? 'Check your email' : 'Sign in'}</h2>
      {devMode && <p className="notice">Local dev mode: any email and password signs you in. Use two emails to try the client and creator sides.</p>}

      {step === 'confirm' ? (
        <form className="stack" onSubmit={run(async () => {
          await auth.confirmSignUp(email, code);
          await auth.signIn(email, password);
          done();
        })}>
          <p className="muted">We sent a 6-digit code to {email}.</p>
          <label>Code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <ErrorText error={error} />
          <button className="btn" disabled={busy}>Confirm</button>
          <button type="button" className="btn ghost" onClick={() => auth.resendCode(email)}>Resend code</button>
        </form>
      ) : (
        <form className="stack" onSubmit={run(async () => {
          if (step === 'signup') {
            const { needsConfirmation } = await auth.signUp(email, password, name);
            if (needsConfirmation) return setStep('confirm');
          } else {
            try {
              await auth.signIn(email, password);
            } catch (e) {
              // Sign-up was started but the email code never entered: send a fresh code and ask for it.
              if (e instanceof AuthError && e.code === 'UserNotConfirmedException') {
                await auth.resendCode(email);
                return setStep('confirm');
              }
              throw e;
            }
          }
          done();
        })}>
          {step === 'signup' && <label>Full name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></label>}
          <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>Password<input type="password" autoComplete={step === 'signup' ? 'new-password' : 'current-password'} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <ErrorText error={error} />
          <button className="btn" disabled={busy}>{step === 'signup' ? 'Create account' : 'Sign in'}</button>
          <button type="button" className="btn ghost" onClick={() => setStep(step === 'signup' ? 'signin' : 'signup')}>
            {step === 'signup' ? 'I already have an account' : 'New to Lumora? Create an account'}
          </button>
        </form>
      )}
    </main>
  );
}

export default function SignInPage() {
  return <Suspense><SignInInner /></Suspense>;
}
