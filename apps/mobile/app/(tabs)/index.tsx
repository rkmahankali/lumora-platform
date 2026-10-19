import Ionicons from '@expo/vector-icons/Ionicons';
import { cheapestRate, computeQuote, creatorRating, formatPence, isFinal, OCCASIONS, OFFERS, RATE_CARDS, STATUS_LABELS, type CrewRole, type Occasion } from '@lumora/shared';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useLoad, useRuntime } from '@/lib/runtime';
import { Avatar, T, useTheme } from '@/lib/ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

const SUGGESTIONS: { label: string; role?: CrewRole; icon: IconName }[] = [
  { label: 'Photo', role: 'photographer', icon: 'camera-outline' },
  { label: 'Video', role: 'videographer', icon: 'videocam-outline' },
  { label: 'Drone', role: 'drone', icon: 'airplane-outline' },
  { label: 'Crew', icon: 'people-outline' },
];

const RATE_ICONS: Record<string, IconName> = {
  birthday: 'gift-outline',
  portraits: 'person-outline',
  wedding: 'heart-outline',
  corporate: 'briefcase-outline',
  'real-estate': 'home-outline',
  food: 'restaurant-outline',
};

const OCCASION_ROWS: { occasion: Occasion; icon: IconName; hint: string }[] = [
  { occasion: 'wedding', icon: 'heart-outline', hint: 'Ceremony to first dance' },
  { occasion: 'birthday', icon: 'gift-outline', hint: 'Parties and milestones' },
  { occasion: 'portraits', icon: 'person-outline', hint: 'Headshots and families' },
  { occasion: 'corporate', icon: 'briefcase-outline', hint: 'Conferences and launches' },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** Home, modelled on a ride-hailing app: one big search pill, suggestion tiles, then what's nearby. */
export default function Home() {
  const t = useTheme();
  const { session } = useRuntime();
  const popular = useLoad((api) => api.listCreators({ city: 'London' }), []);
  const upcoming = useLoad(
    async (api) => (session ? (await api.listBookings()).bookings.find((b) => !isFinal(b.status)) ?? null : null),
    [session?.userId],
    15_000,
  );
  const firstName = session?.name.split(' ')[0];
  const next = upcoming.data;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 16 }}>
        <T kind="faint">{firstName ? `${greeting()}, ${firstName}` : greeting()}</T>

        <Pressable
          accessibilityRole="search"
          onPress={() => router.push('/search')}
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.surface, borderRadius: 999, height: 56, paddingLeft: 18, paddingRight: 6, gap: 12 }}
        >
          <Ionicons name="search" size={22} color={t.text} />
          <Text style={{ flex: 1, fontSize: 18, fontWeight: '600', color: t.text }}>What are you capturing?</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 12, height: 44 }}>
            <Ionicons name="time-outline" size={16} color={t.text} />
            <Text style={{ color: t.text, fontWeight: '600' }}>Any day</Text>
          </View>
        </Pressable>

        {next && (
          <Pressable onPress={() => router.push(`/booking/${next.id}`)} style={{ backgroundColor: t.solid, borderRadius: 16, padding: 16, gap: 6 }}>
            <Text style={{ color: t.gold, fontWeight: '700', fontSize: 13 }}>{STATUS_LABELS[next.status].toUpperCase()}</Text>
            <Text style={{ color: t.onSolid, fontSize: 18, fontWeight: '700' }}>{OCCASIONS[next.occasion]} · {next.date}</Text>
            <Text style={{ color: t.onSolid, opacity: 0.7 }}>{next.crew.map((m) => m.name).join(', ')} · {next.startTime}</Text>
          </Pressable>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T kind="h2">Suggestions</T>
          <Pressable onPress={() => router.push('/search')}><T kind="muted">See all</T></Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {SUGGESTIONS.map((s) => (
            <Pressable
              key={s.label}
              accessibilityRole="button"
              onPress={() => router.push(s.role ? `/search?role=${s.role}` : '/search')}
              style={({ pressed }) => ({ flex: 1, aspectRatio: 1, backgroundColor: pressed ? t.line : t.surface, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8 })}
            >
              <Ionicons name={s.icon} size={28} color={t.text} />
              <Text style={{ color: t.text, fontWeight: '600', fontSize: 13 }}>{s.label}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={() => router.push('/search')} style={{ backgroundColor: t.solid, borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: t.gold, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>{OFFERS.firstBooking.code}</Text>
            <Text style={{ color: t.onSolid, fontSize: 20, fontWeight: '800' }}>15% off your first booking</Text>
            <Text style={{ color: t.onSolid, opacity: 0.7 }}>Applied automatically. Plus {OFFERS.crew.label.toLowerCase()}.</Text>
          </View>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="pricetag" size={26} color="#0B0B0C" />
          </View>
        </Pressable>

        <T kind="h2">Rate cards</T>
      </View>

      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={RATE_CARDS}
        keyExtractor={(c) => c.occasion}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingTop: 12 }}
        renderItem={({ item: card }) => {
          const rate = cheapestRate(popular.data?.creators ?? [], card.role);
          const plain = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: false }).totalPence : null;
          const offer = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: true }).totalPence : null;
          return (
            <Pressable onPress={() => router.push(`/search?role=${card.role}`)} style={{ width: 200, backgroundColor: t.surface, borderRadius: 16, overflow: 'hidden' }}>
              <View style={{ height: 84, backgroundColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={RATE_ICONS[card.occasion] ?? 'camera-outline'} size={36} color={t.text} />
              </View>
              <View style={{ padding: 14, gap: 4 }}>
                <Text numberOfLines={1} style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{card.name}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{card.hours}h · {card.role}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                  <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>{offer ? formatPence(offer) : '—'}</Text>
                  {plain ? <Text style={{ color: t.faint, textDecorationLine: 'line-through' }}>{formatPence(plain)}</Text> : null}
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
        <T kind="h2">Top rated in London</T>
      </View>

      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={(popular.data?.creators ?? []).slice(0, 10)}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingTop: 12 }}
        ListEmptyComponent={<T kind="faint">{popular.error ?? 'Loading creators…'}</T>}
        renderItem={({ item: c }) => (
          <Pressable onPress={() => router.push(`/creator/${c.id}`)} style={{ width: 168, backgroundColor: t.surface, borderRadius: 16, padding: 14, gap: 10 }}>
            <Avatar name={c.name} accent={c.accent} size={52} />
            <View style={{ gap: 2 }}>
              <Text numberOfLines={1} style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{c.name}</Text>
              <Text numberOfLines={1} style={{ color: t.muted, fontSize: 13 }}>{c.specialties.slice(0, 2).join(' · ')}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: t.text, fontSize: 13 }}>★ {creatorRating(c) ?? 'New'}</Text>
              <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>{formatPence(c.hourlyRatePence)}/hr</Text>
            </View>
          </Pressable>
        )}
      />

      <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
        <T kind="h2">Popular occasions</T>
        {OCCASION_ROWS.map((o) => (
          <Pressable
            key={o.occasion}
            onPress={() => router.push('/search')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: t.line }}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={o.icon} size={20} color={t.text} />
            </View>
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600' }}>{OCCASIONS[o.occasion]}</T>
              <T kind="faint">{o.hint}</T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.faint} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
