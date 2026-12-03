import { computeQuote, CREW_ROLES, formatPence, OCCASION_SERVICES, OCCASIONS, type CrewRole, type Occasion, type ServiceCategory } from '@lumora/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { QuoteConsent, ServicePicker } from '@/components/EventServices';
import { useLoad, useRuntime } from '@/lib/runtime';
import { Button, Card, Chip, Field, row, T, useTheme } from '@/lib/ui';

export default function Book() {
  const t = useTheme();
  const { api, crew, setCrew, session } = useRuntime();
  const [occasion, setOccasion] = useState<Occasion>('wedding');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('14:00');
  const [hours, setHours] = useState('3');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [services, setServices] = useState<ServiceCategory[]>([]);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const wantsQuotes = services.length > 0;
  const h = Number(hours) || 0;
  const history = useLoad(async (api) => (session ? (await api.listBookings()).bookings : null), [session?.userId]);
  const isFirstBooking = !!history.data && !history.data.some((b) => !['cancelled', 'declined'].includes(b.status));
  const quote = computeQuote({ hourlyRatesPence: crew.map((m) => m.hourlyRatePence), hours: h, isFirstBooking });

  const submit = async () => {
    if (!session) return router.push('/signin');
    setBusy(true);
    setError(null);
    try {
      const { booking } = await api.createBooking({
        occasion, date, startTime, hours: h, address, notes,
        crew: crew.map(({ creatorId, role }) => ({ creatorId, role })),
      });
      setCrew([]);
      if (wantsQuotes) await api.requestQuotes({ bookingId: booking.id, categories: services, phone, consent: true }).catch(() => undefined);
      router.replace(`/booking/${booking.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <T kind="h2">Occasion</T>
      <View style={row}>
        {(Object.entries(OCCASIONS) as [Occasion, string][]).map(([k, v]) => (
          <Chip key={k} label={v} on={occasion === k} onPress={() => setOccasion(k)} />
        ))}
      </View>
      <View style={row}>
        <View style={{ flex: 2 }}><Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-11-14" /></View>
        <View style={{ flex: 1 }}><Field label="Start" value={startTime} onChangeText={setStartTime} /></View>
        <View style={{ flex: 1 }}><Field label="Hours" value={hours} onChangeText={setHours} keyboardType="number-pad" /></View>
      </View>
      <Field label="Address" value={address} onChangeText={setAddress} placeholder="Venue or street address" />
      <Field label="Shot list & notes" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 80 }} />
      <Card>
        <T kind="h2">Crew ({crew.length})</T>
        {crew.map((m) => (
          <View key={m.creatorId} style={{ gap: 6 }}>
            <View style={[row, { justifyContent: 'space-between' }]}>
              <T>{m.name}</T>
              <Chip label="Remove" onPress={() => setCrew(crew.filter((x) => x.creatorId !== m.creatorId))} />
            </View>
            <View style={row}>
              {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
                <Chip key={k} label={v} on={m.role === k} onPress={() => setCrew(crew.map((x) => (x.creatorId === m.creatorId ? { ...x, role: k } : x)))} />
              ))}
            </View>
          </View>
        ))}
        <T kind="muted">Subtotal: {formatPence(quote.subtotalPence)}</T>
        {quote.discounts.map((d) => (
          <T key={d.code} style={{ color: t.ok }}>{d.label}: −{formatPence(d.amountPence)}</T>
        ))}
        <T style={{ fontWeight: '700' }}>Total: {formatPence(quote.totalPence)}</T>
      </Card>
      {OCCASION_SERVICES[occasion].length > 0 && (
        <Card>
          <T kind="h2">Complete your event</T>
          <T kind="faint">Optional. Tick anything else you need and we’ll ask up to 3 vetted Lumora Partners for quotes. Nothing is booked or charged.</T>
          <ServicePicker occasion={occasion} selected={services} onChange={setServices} />
          {wantsQuotes && <QuoteConsent phone={phone} onPhone={setPhone} consent={consent} onConsent={setConsent} />}
        </Card>
      )}
      {error && <T kind="error">{error}</T>}
      {wantsQuotes && !consent && <T kind="faint">Turn on the switch above to send quote requests, or untick the services.</T>}
      <Button title={busy ? 'Sending request…' : session ? `Request booking${wantsQuotes ? ` + ${services.length} quote${services.length > 1 ? 's' : ''}` : ''}` : 'Sign in to book'} onPress={submit} disabled={busy || !crew.length || (wantsQuotes && !consent)} />
    </ScrollView>
  );
}
