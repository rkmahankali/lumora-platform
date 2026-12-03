import { CREW_ROLES, formatPence, nextCrewStatus, OCCASIONS, STATUS_LABELS } from '@lumora/shared';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { CrewMap } from '@/components/CrewMap';
import { EventChecklist } from '@/components/EventServices';
import { useLoad, useRuntime, webLink } from '@/lib/runtime';
import { Button, Card, Field, row, T, Timeline, useTheme } from '@/lib/ui';

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { api } = useRuntime();
  const detail = useLoad((a) => a.getBooking(id), [id], 5000);
  const me = useLoad((a) => a.me(), []);
  const messages = useLoad((a) => a.listMessages(id), [id], 4000);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const booking = detail.data?.booking;
  if (!booking || !me.data) {
    return <View style={{ flex: 1, backgroundColor: t.bg, padding: 16 }}>{(detail.error || me.error) && <T kind="error">{detail.error ?? me.error}</T>}</View>;
  }
  const isClient = booking.clientId === me.data.user.id;
  const member = booking.crew.find((m) => m.creatorId === me.data!.creator?.id);
  const myId = member?.creatorId ?? me.data.user.id;
  const next = nextCrewStatus(booking.status);
  const live = ['booked', 'en_route', 'shooting'].includes(booking.status);
  const act = (fn: () => Promise<unknown>) => async () => {
    setError(null);
    try {
      await fn();
      detail.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const raterId = isClient ? me.data.user.id : member?.creatorId;
  const targets = isClient
    ? booking.crew.filter((m) => m.response === 'accepted').map((m) => ({ id: m.creatorId, name: m.name }))
    : [{ id: booking.clientId, name: booking.clientName }];

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <T kind="h2">{OCCASIONS[booking.occasion]} · {booking.address}</T>
      <T kind="muted">{booking.date} at {booking.startTime} · {booking.hours}h · {formatPence(booking.totalPence)}</T>
      <T style={{ fontWeight: '700', color: t.goldInk }}>{STATUS_LABELS[booking.status]}</T>
      {!['requested', 'declined', 'cancelled'].includes(booking.status) && <Timeline status={booking.status} />}
      {error && <T kind="error">{error}</T>}

      {live && <CrewMap locations={detail.data!.locations} names={Object.fromEntries(booking.crew.map((m) => [m.creatorId, m.name]))} />}

      <BookingGalleries bookingId={booking.id} isClient={isClient} />
      {isClient && !['declined', 'cancelled'].includes(booking.status) && <EventChecklist booking={booking} />}

      {member && (
        <Card>
          <T kind="h2">Your job</T>
          {booking.status === 'requested' && member.response === 'pending' && (
            <View style={row}>
              <Button title="Accept" onPress={act(() => api.respond(booking.id, 'accepted'))} />
              <Button kind="danger" title="Decline" onPress={act(() => api.respond(booking.id, 'declined'))} />
            </View>
          )}
          {member.response === 'accepted' && next && (
            <Button title={`Mark as ${STATUS_LABELS[next].toLowerCase()}`} onPress={act(() => api.setStatus(booking.id, next))} />
          )}
          {member.response === 'accepted' && live && <LocationSharer bookingId={booking.id} />}
        </Card>
      )}

      <Card>
        <T kind="h2">Crew</T>
        {booking.crew.map((m) => (
          <View key={m.creatorId} style={[row, { justifyContent: 'space-between' }]}>
            <T>{m.name} <T kind="faint">· {CREW_ROLES[m.role]}</T></T>
            <T kind="faint">{m.response}</T>
          </View>
        ))}
        {!!booking.notes && <T kind="muted">{booking.notes}</T>}
        {isClient && ['requested', 'booked'].includes(booking.status) && (
          <Button small kind="danger" title="Cancel booking" onPress={act(() => api.setStatus(booking.id, 'cancelled'))} />
        )}
      </Card>

      <Card>
        <T kind="h2">Chat</T>
        {messages.data?.messages.map((m) => (
          <View key={m.id} style={{ alignSelf: m.senderId === myId ? 'flex-end' : 'flex-start', backgroundColor: m.senderId === myId ? t.solid : t.bg, borderRadius: 14, padding: 10, maxWidth: '85%' }}>
            {m.senderId !== myId && <T kind="faint">{m.senderName}</T>}
            <T style={{ color: m.senderId === myId ? t.onSolid : t.text }}>{m.body}</T>
          </View>
        ))}
        <Field label="Message" value={text} onChangeText={setText} placeholder="Message the crew" />
        <Button small title="Send" disabled={!text.trim()} onPress={async () => { await api.sendMessage(booking.id, text); setText(''); messages.reload(); }} />
      </Card>

      {booking.status === 'delivered' && (
        <Card>
          <T kind="h2">{isClient ? 'Rate your crew' : 'Rate your client'}</T>
          {targets.map((target) => {
            const done = detail.data!.ratings.find((r) => r.raterId === raterId && r.targetId === target.id);
            return (
              <View key={target.id} style={{ gap: 6 }}>
                <T>{target.name}</T>
                <View style={row}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Button key={s} small kind={done && s <= done.score ? 'gold' : 'ghost'} title="★" disabled={!!done} onPress={act(() => api.rate(booking.id, target.id, s))} />
                  ))}
                </View>
              </View>
            );
          })}
        </Card>
      )}
    </ScrollView>
  );
}

/** The gallery the crew delivered: clients open it, creators manage it on the web. */
function BookingGalleries({ bookingId, isClient }: { bookingId: string; isClient: boolean }) {
  const { data } = useLoad((a) => a.bookingGalleries(bookingId), [bookingId]);
  const galleries = data?.galleries ?? [];
  if (!galleries.length) return null;
  return (
    <Card>
      <T kind="h2">{isClient ? 'Your photos are ready' : 'Client gallery'}</T>
      {galleries.map((g) => (
        <View key={g.id} style={{ gap: 8 }}>
          <T>{g.title} <T kind="faint">· {g.itemCount} items{!isClient && !g.published ? ' · draft' : ''}</T></T>
          <Button
            kind="gold"
            title={isClient ? 'Open gallery' : 'Manage gallery'}
            onPress={() =>
              Linking.openURL(
                webLink(isClient ? `/g/${g.token}${g.accessCode ? `#code=${encodeURIComponent(g.accessCode)}` : ''}` : `/galleries/edit/?id=${g.id}`),
              )
            }
          />
        </View>
      ))}
    </Card>
  );
}

function LocationSharer({ bookingId }: { bookingId: string }) {
  const { api } = useRuntime();
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!on) return;
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setMsg('Location permission is needed to share your arrival.');
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10_000, distanceInterval: 20 }, (pos) =>
        api.shareLocation(bookingId, pos.coords.latitude, pos.coords.longitude).then(
          () => setMsg(`Shared at ${new Date().toLocaleTimeString()}`),
          (e: Error) => setMsg(e.message),
        ),
      );
    })();
    return () => sub?.remove();
  }, [on, api, bookingId]);

  return (
    <View style={{ gap: 6 }}>
      <Button small kind={on ? 'gold' : 'ghost'} title={on ? 'Sharing live location' : 'Share live location'} onPress={() => setOn(!on)} />
      {!!msg && <T kind="faint">{msg}</T>}
    </View>
  );
}
