import { CREW_ROLES, creatorRating, formatPence, MAX_CREW } from '@lumora/shared';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useLoad, useRuntime } from '@/lib/runtime';
import { Avatar, Button, Card, row, T, useTheme } from '@/lib/ui';

export default function CreatorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { crew, setCrew } = useRuntime();
  const { data, error } = useLoad((api) => api.getCreator(id), [id]);
  const c = data?.creator;
  if (!c) return <View style={{ flex: 1, backgroundColor: t.bg, padding: 16 }}>{error && <T kind="error">{error}</T>}</View>;
  const added = crew.some((m) => m.creatorId === c.id);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={row}>
        <Avatar name={c.name} accent={c.accent} size={64} />
        <View style={{ flex: 1 }}>
          <T kind="h2">{c.name}</T>
          <T kind="muted">{c.roles.map((r) => CREW_ROLES[r]).join(' · ')}</T>
          <T kind="faint">{c.area}</T>
        </View>
      </View>
      <Card>
        <View style={[row, { justifyContent: 'space-between' }]}>
          <T kind="h2">{formatPence(c.hourlyRatePence)}/hr</T>
          <T>★ {creatorRating(c) ?? 'New'} ({c.ratingCount})</T>
        </View>
        <T kind="faint">
          {[c.verified && 'Verified', c.insured && 'Insured', c.instantConfirm && 'Instant confirm'].filter(Boolean).join(' · ')}
        </T>
        <Button
          kind={added ? 'gold' : 'solid'}
          title={added ? '✓ In your crew' : 'Add to crew'}
          disabled={!added && crew.length >= MAX_CREW}
          onPress={() =>
            setCrew(added ? crew.filter((m) => m.creatorId !== c.id) : [...crew, { creatorId: c.id, name: c.name, role: c.roles[0]!, hourlyRatePence: c.hourlyRatePence }])
          }
        />
      </Card>
      <T kind="muted">{c.bio}</T>
      {c.specialties.length > 0 && <T kind="faint">{c.specialties.join(' · ')}</T>}
      {c.equipment.length > 0 && (
        <>
          <T kind="h2">Kit</T>
          <T kind="muted">{c.equipment.join(' · ')}</T>
        </>
      )}
    </ScrollView>
  );
}
