import Ionicons from '@expo/vector-icons/Ionicons';
import {
  cheapestRate,
  computeQuote,
  creatorRating,
  describeOffers,
  formatPence,
  gallery,
  isFinal,
  OCCASIONS,
  STATUS_LABELS,
  CREW_ROLES,
  type CrewRole,
} from '@lumora/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { FlatList, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { DroneMonitor } from '@/components/DroneMonitor';
import { Coverflow, CrossfadeImage } from '@/components/Gallery3D';
import { resolveImage, useLoad, useRuntime } from '@/lib/runtime';
import { Avatar, Headline, SERIF, T, useTheme } from '@/lib/ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

const MODES: { label: string; role?: CrewRole; icon: IconName }[] = [
  { label: 'Photo', role: 'photographer', icon: 'camera-outline' },
  { label: 'Video', role: 'videographer', icon: 'videocam-outline' },
  { label: 'Drone', role: 'drone', icon: 'airplane-outline' },
  { label: 'Crew', icon: 'people-outline' },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function SectionTitle({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 16, marginTop: 28, marginBottom: 12 }}>
      <Headline text={title} size={30} />
      {action && <Pressable onPress={onPress}><Text style={{ color: t.muted, fontWeight: '600' }}>{action}</Text></Pressable>}
    </View>
  );
}

/** Customer home: one search pill, a viewfinder hero, then categories, prices and creators. */
export default function Home() {
  const t = useTheme();
  const { session, content } = useRuntime();
  const offers = describeOffers(content.offers);
  const creators = useLoad((api) => api.listCreators({}), []);
  const upcoming = useLoad(
    async (api) => (session ? (await api.listBookings()).bookings.find((b) => !isFinal(b.status) && b.clientId === session.userId) ?? null : null),
    [session?.userId],
    15_000,
  );
  const all = creators.data?.creators ?? [];
  const fromRate = (role: CrewRole) => cheapestRate(all, role);
  const firstName = session?.name.split(' ')[0];
  const next = upcoming.data;
  const openHero = () => (next ? router.push(`/booking/${next.id}`) : router.push('/search'));
  const a = content.announcement;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      {a.enabled && !!a.text && (
        <Pressable onPress={() => a.href.startsWith('http') ? Linking.openURL(a.href) : router.push('/search')} style={{ backgroundColor: t.gold, paddingVertical: 9, paddingHorizontal: 16 }}>
          <Text style={{ color: '#15110D', fontWeight: '600', textAlign: 'center' }}>{a.text}</Text>
        </Pressable>
      )}

      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 14 }}>
        <Text style={{ fontFamily: 'monospace', fontSize: 12, letterSpacing: 1.5, color: t.muted }}>
          {(firstName ? `${greeting()}, ${firstName}` : greeting()).toUpperCase()}
        </Text>
        <Headline text={content.hero.headline} size={44} />

        <Pressable
          accessibilityRole="search"
          onPress={() => router.push('/search')}
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: 999, height: 58, paddingLeft: 16, paddingRight: 6, gap: 10, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 }}
        >
          <Ionicons name="search" size={22} color={t.text} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: '600', color: t.text }}>What are you capturing?</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.surface, borderRadius: 999, paddingHorizontal: 12, height: 44 }}>
            <Ionicons name="time-outline" size={16} color={t.text} />
            <Text style={{ color: t.text, fontWeight: '600' }}>Any day</Text>
          </View>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {MODES.map((m) => (
            <Pressable
              key={m.label}
              accessibilityRole="button"
              onPress={() => router.push(m.role ? `/search?role=${m.role}` : '/search')}
              style={({ pressed }) => ({ flex: 1, aspectRatio: 1, backgroundColor: pressed ? t.line : t.surface, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 6 })}
            >
              <Ionicons name={m.icon} size={26} color={t.text} />
              <Text style={{ color: t.text, fontWeight: '600', fontSize: 13 }}>{m.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Viewfinder: hero photos curved round in 3D, the front one framed like a camera, with your next booking below. */}
        <View>
          <Coverflow images={gallery(content.hero).map(resolveImage)} height={320} onPressFront={openHero}>
            {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
              <View
                key={c}
                style={{
                  position: 'absolute', width: 26, height: 26, borderColor: 'rgba(255,255,255,0.9)',
                  top: c[0] === 't' ? 16 : undefined, bottom: c[0] === 'b' ? 16 : undefined, left: c[1] === 'l' ? 16 : undefined, right: c[1] === 'r' ? 16 : undefined,
                  borderTopWidth: c[0] === 't' ? 2 : 0, borderBottomWidth: c[0] === 'b' ? 2 : 0, borderLeftWidth: c[1] === 'l' ? 2 : 0, borderRightWidth: c[1] === 'r' ? 2 : 0,
                }}
              />
            ))}
            <View style={{ position: 'absolute', top: 20, left: 50, right: 50, flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#fff', fontFamily: 'monospace', fontSize: 11 }}><Text style={{ color: t.safelight }}>●</Text> REC</Text>
              <Text style={{ color: '#fff', fontFamily: 'monospace', fontSize: 11 }}>f/1.8 · 1/250</Text>
            </View>
          </Coverflow>
          <Pressable onPress={openHero} style={{ marginTop: -34, marginHorizontal: 14, zIndex: 20, backgroundColor: 'rgba(251,248,243,0.97)', borderRadius: 14, padding: 12, gap: 2, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
            {next ? (
              <>
                <Text style={{ color: t.safelight, fontWeight: '800', fontSize: 11, letterSpacing: 1 }}>{STATUS_LABELS[next.status].toUpperCase()}</Text>
                <Text style={{ color: '#15110D', fontWeight: '700', fontSize: 16 }}>{OCCASIONS[next.occasion]} · {next.date} at {next.startTime}</Text>
                <Text style={{ color: '#6B625A' }} numberOfLines={1}>{next.crew.map((m) => m.name).join(', ')}</Text>
              </>
            ) : (
              <>
                <Text style={{ color: '#15110D', fontWeight: '700', fontSize: 15 }}>{content.hero.ctaLabel} →</Text>
                <Text style={{ color: '#6B625A' }} numberOfLines={2}>{content.hero.subhead}</Text>
              </>
            )}
          </Pressable>
        </View>

        {(offers.firstBooking.enabled || offers.crew.enabled) && (
          <Pressable onPress={() => router.push('/search')} style={{ backgroundColor: '#15110D', borderRadius: 20, padding: 18, gap: 6 }}>
            <Text style={{ color: t.gold, fontFamily: 'monospace', fontSize: 12, letterSpacing: 1 }}>
              {[offers.firstBooking.enabled && offers.firstBooking.code, offers.crew.enabled && offers.crew.code].filter(Boolean).join(' · ')}
            </Text>
            <Text style={{ color: '#FBF8F3', fontFamily: SERIF, fontSize: 30, lineHeight: 32 }}>
              {offers.firstBooking.enabled ? offers.firstBooking.label : offers.crew.label}
            </Text>
            <Text style={{ color: '#B9ADA0' }}>
              Applied automatically.{offers.firstBooking.enabled && offers.crew.enabled ? ` Plus ${offers.crew.label.toLowerCase()}.` : ''}
            </Text>
          </Pressable>
        )}
      </View>

      <SectionTitle title="What are you capturing?" action="See all" onPress={() => router.push('/search')} />
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={content.explore.filter((e) => e.enabled)}
        keyExtractor={(e, i) => `${e.occasion}-${i}`}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        renderItem={({ item: e, index }) => (
          <Pressable onPress={() => router.push(`/search?role=${e.role}`)} style={{ width: 180, gap: 6 }}>
            <View style={{ borderRadius: 6, overflow: 'hidden', backgroundColor: '#15110D', borderWidth: 6, borderColor: '#15110D' }}>
              <CrossfadeImage images={gallery(e).map(resolveImage)} style={{ width: '100%', aspectRatio: 4 / 3 }} />
              <Text style={{ position: 'absolute', left: 6, bottom: 4, color: t.gold, fontFamily: 'monospace', fontSize: 10 }}>{String(index + 1).padStart(2, '0')}A</Text>
            </View>
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{e.title}</Text>
            <Text style={{ color: t.goldInk, fontWeight: '600', fontSize: 13 }}>{fromRate(e.role) ? `From ${formatPence(fromRate(e.role)!)}/hr` : 'See creators'}</Text>
          </Pressable>
        )}
      />

      {content.drone?.enabled && (
        <View style={{ marginHorizontal: 16, marginTop: 28, backgroundColor: '#15110D', borderRadius: 24, padding: 16, gap: 12 }}>
          <Text style={{ color: t.gold, fontFamily: 'monospace', fontSize: 12, letterSpacing: 1.5 }}>{content.drone.eyebrow.toUpperCase()}</Text>
          <Headline text={content.drone.headline} size={32} color="#FBF8F3" />
          <Text style={{ color: '#B9ADA0' }}>{content.drone.subhead}</Text>
          <DroneMonitor images={gallery(content.drone).map(resolveImage)} gold={t.gold} safelight={t.safelight} />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/search?role=drone')}
            style={{ backgroundColor: t.gold, borderRadius: 999, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: '#15110D', fontWeight: '700', fontSize: 16 }}>
              {content.drone.ctaLabel}{fromRate('drone') ? ` · from ${formatPence(fromRate('drone')!)}/hr` : ''}
            </Text>
          </Pressable>
        </View>
      )}

      <SectionTitle title="Prices, upfront." />
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={content.rateCards.filter((c) => c.enabled)}
        keyExtractor={(c, i) => `${c.occasion}-${i}`}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        renderItem={({ item: card }) => {
          const rate = fromRate(card.role);
          const plain = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: false, offers: content.offers }).totalPence : null;
          const offer = rate ? computeQuote({ hourlyRatesPence: [rate], hours: card.hours, isFirstBooking: true, offers: content.offers }).totalPence : null;
          return (
            <Pressable onPress={() => router.push(`/search?role=${card.role}`)} style={{ width: 220, backgroundColor: t.card, borderRadius: 18, overflow: 'hidden' }}>
              <Image source={{ uri: resolveImage(card.image) }} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit="cover" />
              <View style={{ padding: 14, gap: 4 }}>
                <Text numberOfLines={1} style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{card.name}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{card.hours}h · {CREW_ROLES[card.role]}</Text>
              </View>
              <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: t.line, padding: 14, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={{ color: t.muted, fontSize: 12 }}>from</Text>
                <Text style={{ color: t.text, fontFamily: SERIF, fontSize: 30 }}>{offer ? formatPence(offer) : '—'}</Text>
                {plain && offer && offer < plain ? <Text style={{ color: t.faint, textDecorationLine: 'line-through' }}>{formatPence(plain)}</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />

      <SectionTitle title="Top rated near you" action="All creators" onPress={() => router.push('/search')} />
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={[...all].sort((x, y) => (creatorRating(y) ?? 0) - (creatorRating(x) ?? 0)).slice(0, 10)}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        ListEmptyComponent={<T kind="faint">{creators.error ?? 'Loading creators…'}</T>}
        renderItem={({ item: c }) => (
          <Pressable onPress={() => router.push(`/creator/${c.id}`)} style={{ width: 164, backgroundColor: t.card, borderRadius: 18, padding: 14, gap: 10 }}>
            <Avatar name={c.name} accent={c.accent} size={52} />
            <View style={{ gap: 2 }}>
              <Text numberOfLines={1} style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{c.name}</Text>
              <Text numberOfLines={1} style={{ color: t.muted, fontSize: 13 }}>{c.city} · {c.specialties.slice(0, 1).join('')}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: t.text, fontSize: 13 }}>★ {creatorRating(c) ?? 'New'}</Text>
              <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>{formatPence(c.hourlyRatePence)}/hr</Text>
            </View>
          </Pressable>
        )}
      />

      {!!content.app.promoTitle && (
        <Pressable onPress={() => router.push('/search')} style={{ marginHorizontal: 16, marginTop: 28, backgroundColor: t.surface, borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Headline text={content.app.promoTitle} size={26} />
            <T kind="muted">{content.app.promoBody}</T>
          </View>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="people" size={26} color="#15110D" />
          </View>
        </Pressable>
      )}
    </ScrollView>
  );
}
