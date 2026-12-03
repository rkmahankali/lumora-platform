import Ionicons from '@expo/vector-icons/Ionicons';
import { CREW_ROLES, computeFee, formatBytes, formatPence, FREE_BOOKINGS, isFinal, OCCASIONS, STATUS_LABELS, type Booking, type Creator, type CrewRole } from '@lumora/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native';
import { useLoad, useRuntime, webLink } from '@/lib/runtime';
import { Button, Card, Chip, Field, Headline, row, SERIF, T, useTheme } from '@/lib/ui';

/** What a creator earns from one booking: their own hours at their own rate. */
const shareOf = (b: Booking, creatorId: string) => {
  const m = b.crew.find((x) => x.creatorId === creatorId);
  return m ? m.hourlyRatePence * b.hours : 0;
};

function QuickStart({ onCreated }: { onCreated: () => void }) {
  const t = useTheme();
  const { api, session } = useRuntime();
  const [name, setName] = useState(session?.name ?? '');
  const [roles, setRoles] = useState<CrewRole[]>(['photographer']);
  const [city, setCity] = useState('London');
  const [rate, setRate] = useState(90);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const keep = computeFee(rate * 100, 'standard', 0).payoutPence;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={{ fontFamily: 'monospace', fontSize: 12, letterSpacing: 1.5, color: t.goldInk }}>LUMORA FOR CREATORS</Text>
      <Headline text="Get booked. Get better. Get seen." size={40} />
      <T kind="muted">Free to join. 0% fees on your first {FREE_BOOKINGS} bookings. Set up in under two minutes; you can add your portfolio and get verified later.</T>
      <Card>
        <Field label="Display name" value={name} onChangeText={setName} />
        <T kind="faint">What do you shoot?</T>
        <View style={row}>
          {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
            <Chip key={k} label={v} on={roles.includes(k)} onPress={() => setRoles(roles.includes(k) ? roles.filter((r) => r !== k) : [...roles, k])} />
          ))}
        </View>
        <Field label="City" value={city} onChangeText={setCity} />
        <T kind="faint">Your hourly rate</T>
        <View style={[row, { justifyContent: 'space-between' }]}>
          <Button small kind="ghost" title="− £5" onPress={() => setRate(Math.max(30, rate - 5))} />
          <Text style={{ fontFamily: SERIF, fontSize: 40, color: t.text }}>{formatPence(rate * 100)}</Text>
          <Button small kind="ghost" title="+ £5" onPress={() => setRate(Math.min(300, rate + 5))} />
        </View>
        <T kind="faint">You keep {formatPence(keep)} an hour on your first {FREE_BOOKINGS} bookings. UK event photographers typically charge £125–£175.</T>
        {error && <T kind="error">{error}</T>}
        <Button
          title={busy ? 'Creating…' : 'Start getting booked'}
          disabled={busy || !roles.length || !name.trim() || !city.trim()}
          onPress={async () => {
            setBusy(true);
            setError(null);
            try {
              await api.saveCreatorProfile({ name: name.trim(), roles, city: city.trim(), hourlyRatePence: rate * 100, languages: ['English'] });
              onCreated();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </Card>
    </ScrollView>
  );
}

function JobCard({ b, creatorId, onChanged }: { b: Booking; creatorId: string; onChanged: () => void }) {
  const t = useTheme();
  const { api } = useRuntime();
  const me = b.crew.find((m) => m.creatorId === creatorId);
  const pending = b.status === 'requested' && me?.response === 'pending';
  const respond = (r: 'accepted' | 'declined') => api.respond(b.id, r).then(onChanged, () => onChanged());
  return (
    <Pressable onPress={() => router.push(`/booking/${b.id}`)} style={{ backgroundColor: t.card, borderRadius: 18, padding: 16, gap: 8, borderWidth: pending ? 2 : 0, borderColor: t.gold }}>
      <View style={[row, { justifyContent: 'space-between' }]}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{OCCASIONS[b.occasion]}</Text>
        <Text style={{ color: pending ? t.goldInk : t.muted, fontWeight: '700', fontSize: 12 }}>{pending ? 'NEW REQUEST' : STATUS_LABELS[b.status].toUpperCase()}</Text>
      </View>
      <T kind="muted">{b.date} at {b.startTime} · {b.hours}h · {b.address}</T>
      <View style={[row, { justifyContent: 'space-between' }]}>
        <T kind="faint">Client: {b.clientName}{b.crew.length > 1 ? ` · crew of ${b.crew.length}` : ''}</T>
        <Text style={{ color: t.text, fontFamily: SERIF, fontSize: 24 }}>{formatPence(shareOf(b, creatorId))}</Text>
      </View>
      {pending && (
        <View style={row}>
          <Button small title="Accept" onPress={() => respond('accepted')} />
          <Button small kind="danger" title="Decline" onPress={() => respond('declined')} />
        </View>
      )}
    </Pressable>
  );
}

function Dashboard({ creator, referrals, reload }: { creator: Creator; referrals: number; reload: () => void }) {
  const t = useTheme();
  const { api } = useRuntime();
  const jobs = useLoad((a) => a.listBookings(), [creator.id], 15_000);
  useFocusEffect(useCallback(() => jobs.reload(), [jobs.reload]));
  const [instant, setInstant] = useState(creator.instantConfirm);

  const mine = (jobs.data?.bookings ?? []).filter((b) => b.crew.some((m) => m.creatorId === creator.id));
  const requests = mine.filter((b) => b.status === 'requested' && b.crew.find((m) => m.creatorId === creator.id)?.response === 'pending');
  const upcoming = mine.filter((b) => !isFinal(b.status) && !requests.includes(b) && b.crew.find((m) => m.creatorId === creator.id)?.response === 'accepted');
  const delivered = mine.filter((b) => b.status === 'delivered');
  const gross = delivered.reduce((s, b) => s + shareOf(b, creator.id), 0);
  const verified = creator.verified ? 'Verified' : creator.verification?.status === 'pending' ? 'Verification in review' : 'Not verified yet';

  async function toggleInstant(on: boolean) {
    setInstant(on);
    try {
      await api.saveCreatorProfile({ name: creator.name, roles: creator.roles, city: creator.city, hourlyRatePence: creator.hourlyRatePence, instantConfirm: on });
      reload();
    } catch {
      setInstant(!on);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontFamily: 'monospace', fontSize: 12, letterSpacing: 1.5, color: t.muted }}>{verified.toUpperCase()}</Text>
        <Headline text={`Hello, ${creator.name.split(' ')[0]}.`} size={38} />
      </View>

      <View style={{ backgroundColor: '#15110D', borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: '#FBF8F3', fontWeight: '700', fontSize: 17 }}>{instant ? 'Taking instant bookings' : 'Instant confirm is off'}</Text>
          <Text style={{ color: '#B9ADA0' }}>{instant ? 'New requests are accepted for you automatically.' : 'You accept or decline each request.'}</Text>
        </View>
        <Switch value={instant} onValueChange={toggleInstant} trackColor={{ true: t.gold }} />
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          ['Requests', String(requests.length)],
          ['Upcoming', String(upcoming.length)],
          ['Earned', formatPence(gross)],
        ].map(([label, value]) => (
          <View key={label} style={{ flex: 1, backgroundColor: t.surface, borderRadius: 16, padding: 14, gap: 2 }}>
            <Text style={{ color: t.text, fontFamily: SERIF, fontSize: 28 }} numberOfLines={1}>{value}</Text>
            <T kind="faint">{label}</T>
          </View>
        ))}
      </View>
      <T kind="faint">Earned is your share of delivered jobs, before Lumora&apos;s fee ({FREE_BOOKINGS} fee-free bookings first).</T>

      <Headline text="New requests" size={28} />
      {requests.length ? requests.map((b) => <JobCard key={b.id} b={b} creatorId={creator.id} onChanged={jobs.reload} />) : <T kind="muted">No new requests right now. Turning on instant confirm wins more jobs.</T>}

      <Headline text="Upcoming shoots" size={28} />
      {upcoming.length ? upcoming.map((b) => <JobCard key={b.id} b={b} creatorId={creator.id} onChanged={jobs.reload} />) : <T kind="muted">Nothing booked yet.</T>}

      {creator.referralCode && (
        <Card>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '700' }}>Invite creators you rate</T>
              <T kind="faint">Code {creator.referralCode} · {referrals} joined</T>
            </View>
            <Pressable onPress={() => Share.share({ message: `Join me on Lumora and use my code ${creator.referralCode} when you sign up.` })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="share-outline" size={22} color="#15110D" />
            </Pressable>
          </View>
        </Card>
      )}
      <GalleriesCard />
      <Button kind="ghost" title="Edit profile and verification" onPress={() => router.push('/account')} />
    </ScrollView>
  );
}

/** Client galleries live on the website; the app shows the totals and opens the manager. */
function GalleriesCard() {
  const t = useTheme();
  const galleries = useLoad((a) => a.listGalleries(), []);
  const list = galleries.data?.galleries ?? [];
  const storage = galleries.data?.storage;
  const pct = storage ? Math.min(100, (storage.usedBytes / storage.quotaBytes) * 100) : 0;
  return (
    <View style={{ backgroundColor: '#15110D', borderRadius: 20, padding: 18, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="images-outline" size={22} color="#15110D" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FBF8F3', fontWeight: '700', fontSize: 17 }}>Client galleries</Text>
          <Text style={{ color: '#B9ADA0' }}>
            {list.length ? `${list.filter((g) => g.published).length} live · ${list.reduce((s, g) => s + g.views, 0)} views · ${list.reduce((s, g) => s + g.downloads, 0)} downloads` : 'Deliver photos and videos with one live link.'}
          </Text>
        </View>
      </View>
      {storage && (
        <View style={{ gap: 6 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(251,248,243,0.12)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(pct, storage.usedBytes ? 1 : 0)}%`, height: '100%', backgroundColor: t.gold }} />
          </View>
          <Text style={{ color: '#B9ADA0', fontSize: 12 }}>{formatBytes(storage.usedBytes)} of {formatBytes(storage.quotaBytes)} used</Text>
        </View>
      )}
      <Button kind="gold" title={list.length ? 'Manage galleries' : 'Create a gallery'} onPress={() => Linking.openURL(webLink('/galleries/'))} />
    </View>
  );
}

export default function Studio() {
  const t = useTheme();
  const { session } = useRuntime();
  const me = useLoad((a) => (session ? a.me() : Promise.resolve(null)), [session?.userId]);

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: 16, gap: 14, justifyContent: 'center' }}>
        <Headline text="Earn with your camera." size={40} />
        <T kind="muted">Sign in to set up your creator profile and start taking bookings.</T>
        <Button title="Sign in or create an account" onPress={() => router.push('/signin')} />
      </View>
    );
  }
  if (!me.data) return <View style={{ flex: 1, backgroundColor: t.bg, padding: 16 }}>{me.error && <T kind="error">{me.error}</T>}</View>;
  if (!me.data.creator) return <QuickStart onCreated={me.reload} />;
  return <Dashboard creator={me.data.creator} referrals={me.data.referrals} reload={me.reload} />;
}
