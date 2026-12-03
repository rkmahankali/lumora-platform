import { OCCASION_SERVICES, QUOTE_CONSENT_TEXT, QUOTE_STATUSES, SERVICE_CATEGORIES, SERVICE_CATEGORY_IDS, type Booking, type Occasion, type ServiceCategory } from '@lumora/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { resolveImage, useLoad, useRuntime, webLink } from '@/lib/runtime';
import { Button, Card, Chip, Field, T, useTheme } from '@/lib/ui';

const serviceImage = (c: ServiceCategory) => resolveImage(`/images/services/${c}.jpg`);

/** Swipeable photo tiles to tick the services a customer wants quotes for. */
export function ServicePicker({ occasion, selected, onChange, exclude = [] }: { occasion: Occasion; selected: ServiceCategory[]; onChange: (s: ServiceCategory[]) => void; exclude?: ServiceCategory[] }) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  const suggested = OCCASION_SERVICES[occasion];
  const pool = (all ? [...suggested, ...SERVICE_CATEGORY_IDS.filter((c) => !suggested.includes(c))] : suggested.slice(0, 4)).filter((c) => !exclude.includes(c));
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {pool.map((c) => {
          const on = selected.includes(c);
          return (
            <Pressable
              key={c}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={SERVICE_CATEGORIES[c].name}
              onPress={() => onChange(on ? selected.filter((x) => x !== c) : [...selected, c])}
              style={{ width: 132, borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: on ? t.gold : 'transparent', backgroundColor: t.surface }}
            >
              <Image source={{ uri: serviceImage(c) }} style={{ width: '100%', height: 88 }} contentFit="cover" />
              <View style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: on ? t.gold : 'rgba(21,17,13,0.6)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: on ? '#15110D' : '#fff', fontWeight: '800' }}>{on ? '✓' : '+'}</Text>
              </View>
              <Text style={{ color: t.text, fontWeight: '600', fontSize: 13, padding: 8 }} numberOfLines={2}>{SERVICE_CATEGORIES[c].name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {!all && <View style={{ alignSelf: 'flex-start' }}><Chip label="More services" onPress={() => setAll(true)} /></View>}
    </View>
  );
}

export function QuoteConsent({ phone, onPhone, consent, onConsent }: { phone: string; onPhone: (v: string) => void; consent: boolean; onConsent: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Field label="Phone for partners (optional)" value={phone} onChangeText={onPhone} keyboardType="phone-pad" placeholder="07700 900123" />
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Switch value={consent} onValueChange={onConsent} trackColor={{ true: t.gold }} accessibilityLabel="Agree to share my details" />
        <Text style={{ color: t.muted, flex: 1, fontSize: 13 }}>{QUOTE_CONSENT_TEXT}</Text>
      </View>
    </View>
  );
}

/** On the client's booking: services they asked partners to quote for, and the ones they still could. */
export function EventChecklist({ booking }: { booking: Booking }) {
  const t = useTheme();
  const { api } = useRuntime();
  const { data, reload } = useLoad((a) => a.bookingQuotes(booking.id), [booking.id]);
  const [picked, setPicked] = useState<ServiceCategory[]>([]);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const requested = data.quotes.flatMap((q) => q.matches.map((m) => ({ ...m, status: q.status })));

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.requestQuotes({ bookingId: booking.id, categories: picked, phone, consent: true });
      setPicked([]);
      setConsent(false);
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <T kind="h2">Plan the rest of your event</T>
      <T kind="faint">Quotes from vetted Lumora Partners. Nothing is booked until you say yes to them.</T>
      {requested.map((r) => (
        <View key={r.category} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Image source={{ uri: serviceImage(r.category) }} style={{ width: 48, height: 48, borderRadius: 10 }} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>{SERVICE_CATEGORIES[r.category].name}</T>
            <T kind="faint">{r.partners.length ? `Requested from ${r.partners.join(', ')}` : 'Requested · finding partners near you'}</T>
          </View>
          <Text style={{ color: t.ok, fontSize: 12, fontWeight: '700' }}>{r.status === 'new' ? 'Requested' : QUOTE_STATUSES[r.status]}</Text>
        </View>
      ))}
      <ServicePicker occasion={booking.occasion} selected={picked} onChange={setPicked} exclude={requested.map((r) => r.category)} />
      {picked.length > 0 && (
        <>
          <QuoteConsent phone={phone} onPhone={setPhone} consent={consent} onConsent={setConsent} />
          {error && <T kind="error">{error}</T>}
          <Button kind="gold" title={busy ? 'Sending…' : `Get quotes for ${picked.length} service${picked.length > 1 ? 's' : ''}`} onPress={send} disabled={busy || !consent} />
        </>
      )}
      <Button kind="ghost" small title="Browse all event services" onPress={() => Linking.openURL(webLink('/services/'))} />
    </Card>
  );
}
