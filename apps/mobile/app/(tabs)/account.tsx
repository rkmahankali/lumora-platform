import { CREW_ROLES, creatorRating, type CrewRole } from '@lumora/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, Switch, ScrollView, View } from 'react-native';
import { devMode, useLoad, useRuntime } from '@/lib/runtime';
import { Button, Card, Chip, Field, row, Screen, T, useTheme } from '@/lib/ui';

export default function Account() {
  const t = useTheme();
  const { api, auth, session } = useRuntime();
  const { data, error, reload } = useLoad((a) => (session ? a.me() : Promise.resolve(null)), [session?.userId]);
  const [name, setName] = useState('');
  const [roles, setRoles] = useState<CrewRole[]>(['photographer']);
  const [city, setCity] = useState('London');
  const [rate, setRate] = useState('150');
  const [bio, setBio] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [legalName, setLegalName] = useState('');
  const [dbs, setDbs] = useState(false);
  const [consent, setConsent] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  useEffect(() => {
    const c = data?.creator;
    setName(c?.name ?? data?.user.name ?? '');
    if (c) {
      setRoles(c.roles);
      setCity(c.city);
      setRate(String(c.hourlyRatePence / 100));
      setBio(c.bio);
    }
  }, [data]);

  if (!session) {
    return (
      <Screen>
        <T kind="muted">Sign in to manage your account or start earning as a creator.</T>
        <Button title="Sign in" onPress={() => router.push('/signin')} />
      </Screen>
    );
  }

  const save = async () => {
    setMsg(null);
    try {
      await api.saveCreatorProfile({ ...(data?.creator ?? {}), name, roles, city, bio, hourlyRatePence: Math.round(Number(rate) * 100) });
      setMsg('Saved.');
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <T kind="h2">{data?.user.name ?? session.name}</T>
      <T kind="faint">{session.email}{devMode ? ' · local dev' : ''}</T>
      {error && <T kind="error">{error}</T>}
      <Card>
        <T kind="h2">{data?.creator ? 'Creator profile' : 'Become a creator'}</T>
        {data?.creator && <T kind="faint">Rating {creatorRating(data.creator) ?? '—'} · {data.creator.completedBookings} completed</T>}
        <Field label="Display name" value={name} onChangeText={setName} />
        <View style={row}>
          {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
            <Chip key={k} label={v} on={roles.includes(k)} onPress={() => setRoles(roles.includes(k) ? roles.filter((r) => r !== k) : [...roles, k])} />
          ))}
        </View>
        <Field label="City" value={city} onChangeText={setCity} />
        <Field label="£ per hour" value={rate} onChangeText={setRate} keyboardType="number-pad" />
        <Field label="Bio" value={bio} onChangeText={setBio} multiline style={{ minHeight: 80 }} />
        <Button title={data?.creator ? 'Save profile' : 'Create creator profile'} onPress={save} />
        {msg && <T kind="faint">{msg}</T>}
      </Card>
      {data?.creator && (
        <Card>
          <T kind="h2">Verification and referrals</T>
          {data.creator.verified ? (
            <T style={{ color: t.ok, fontWeight: '700' }}>Verified</T>
          ) : data.creator.verification?.status === 'pending' ? (
            <T kind="muted">Verification in review. The Verified badge appears once it is approved.</T>
          ) : (
            <View style={{ gap: 10 }}>
              <Field label="Legal name, as on your ID" value={legalName || data.user.name} onChangeText={setLegalName} />
              <View style={[row, { justifyContent: 'space-between', flexWrap: 'nowrap' }]}>
                <T style={{ flex: 1 }}>Also request a basic DBS check (for shoots with children)</T>
                <Switch value={dbs} onValueChange={setDbs} />
              </View>
              <View style={[row, { justifyContent: 'space-between', flexWrap: 'nowrap' }]}>
                <T style={{ flex: 1 }}>I agree to Lumora checking my identity</T>
                <Switch value={consent} onValueChange={setConsent} />
              </View>
              <Button
                title="Submit for verification"
                disabled={!consent}
                onPress={async () => {
                  try {
                    await api.submitVerification({ legalName: legalName || data.user.name, dbs, consent: true });
                    setVerifyMsg('Submitted. We will review it shortly.');
                    reload();
                  } catch (e) {
                    setVerifyMsg((e as Error).message);
                  }
                }}
              />
              {verifyMsg && <T kind="faint">{verifyMsg}</T>}
            </View>
          )}
          {data.creator.referralCode && (
            <View style={{ gap: 6, marginTop: 6 }}>
              <T kind="muted">Referral code {data.creator.referralCode} · {data.referrals} joined</T>
              <Button small kind="ghost" title="Share invite" onPress={() => Share.share({ message: `Join me on Lumora and use my code ${data.creator!.referralCode} when you sign up.` })} />
            </View>
          )}
        </Card>
      )}
      <Button kind="ghost" title="Sign out" onPress={() => auth.signOut()} />
    </ScrollView>
  );
}
