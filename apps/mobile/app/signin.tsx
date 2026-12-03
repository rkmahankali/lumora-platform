import { AuthError } from '@lumora/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { devMode, useRuntime } from '@/lib/runtime';
import { Button, Card, Field, T, useTheme } from '@/lib/ui';

export default function SignIn() {
  const t = useTheme();
  const { auth } = useRuntime();
  const [step, setStep] = useState<'signin' | 'signup' | 'confirm'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <T kind="h2">{step === 'signup' ? 'Create your account' : step === 'confirm' ? 'Check your email' : 'Welcome back'}</T>
      {devMode && (
        <Card>
          <T kind="faint">Local dev mode: any email and password signs you in.</T>
        </Card>
      )}
      {step === 'confirm' ? (
        <>
          <T kind="muted">Enter the 6-digit code we sent to {email}.</T>
          <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" />
          <Button title="Confirm" disabled={busy} onPress={() => run(async () => { await auth.confirmSignUp(email, code); await auth.signIn(email, password); done(); })} />
          <Button kind="ghost" title="Resend code" onPress={() => auth.resendCode(email)} />
        </>
      ) : (
        <>
          {step === 'signup' && <Field label="Full name" value={name} onChangeText={setName} textContentType="name" />}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType={step === 'signup' ? 'newPassword' : 'password'} />
          <Button
            title={step === 'signup' ? 'Create account' : 'Sign in'}
            disabled={busy}
            onPress={() =>
              run(async () => {
                if (step === 'signup') {
                  const { needsConfirmation } = await auth.signUp(email.trim(), password, name);
                  if (needsConfirmation) return setStep('confirm');
                } else {
                  try {
                    await auth.signIn(email.trim(), password);
                  } catch (e) {
                    // Sign-up was started but never confirmed: send a fresh code and ask for it.
                    if (e instanceof AuthError && e.code === 'UserNotConfirmedException') {
                      await auth.resendCode(email.trim());
                      return setStep('confirm');
                    }
                    throw e;
                  }
                }
                done();
              })
            }
          />
          <Button kind="ghost" title={step === 'signup' ? 'I already have an account' : 'New to Lumora? Create an account'} onPress={() => setStep(step === 'signup' ? 'signin' : 'signup')} />
        </>
      )}
      {error && <T kind="error">{error}</T>}
    </ScrollView>
  );
}
