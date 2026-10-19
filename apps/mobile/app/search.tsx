import { CREW_ROLES, creatorRating, formatPence, MAX_CREW, type Creator, type CrewRole } from '@lumora/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { useLoad, useRuntime } from '@/lib/runtime';
import { Avatar, Button, Card, Chip, Field, row, Screen, T, useTheme } from '@/lib/ui';

export default function Search() {
  const t = useTheme();
  const params = useLocalSearchParams<{ city?: string; role?: CrewRole }>();
  const [city, setCity] = useState(params.city ?? 'London');
  const [role, setRole] = useState<CrewRole | ''>(params.role ?? '');
  const { crew, setCrew } = useRuntime();
  const { data, error } = useLoad((api) => api.listCreators({ city, role: role || undefined }), [city, role]);

  const inCrew = (id: string) => crew.some((m) => m.creatorId === id);
  const toggle = (c: Creator) => {
    if (inCrew(c.id)) return setCrew(crew.filter((m) => m.creatorId !== c.id));
    if (crew.length >= MAX_CREW) return;
    setCrew([...crew, { creatorId: c.id, name: c.name, role: role && c.roles.includes(role) ? role : c.roles[0]!, hourlyRatePence: c.hourlyRatePence }]);
  };

  return (
    <Screen style={{ paddingBottom: 0 }}>
      <Field label="City" value={city} onChangeText={setCity} autoCapitalize="words" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
        <Chip label="All" on={role === ''} onPress={() => setRole('')} />
        {(Object.entries(CREW_ROLES) as [CrewRole, string][]).map(([k, v]) => (
          <Chip key={k} label={v} on={role === k} onPress={() => setRole(k)} />
        ))}
      </ScrollView>
      {error && <T kind="error">{error}</T>}
      <FlatList
        data={data?.creators ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ gap: 12, paddingBottom: 100 }}
        ListEmptyComponent={data ? <T kind="muted">No creators match yet.</T> : undefined}
        renderItem={({ item: c }) => (
          <Pressable onPress={() => router.push(`/creator/${c.id}`)}>
            <Card>
              <View style={row}>
                <Avatar name={c.name} accent={c.accent} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }}>{c.name}</T>
                  <T kind="faint">{c.area}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T style={{ fontWeight: '700' }}>{formatPence(c.hourlyRatePence)}/hr</T>
                  <T kind="faint">★ {creatorRating(c) ?? 'New'}</T>
                </View>
              </View>
              <Button small kind={inCrew(c.id) ? 'gold' : 'ghost'} title={inCrew(c.id) ? '✓ In your crew' : 'Add to crew'} onPress={() => toggle(c)} />
            </Card>
          </Pressable>
        )}
      />
      {crew.length > 0 && (
        <View style={[row, { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: t.solid, borderRadius: 18, padding: 12, paddingLeft: 18 }]}>
          <T style={{ color: t.onSolid, flex: 1 }}>{crew.length} of {MAX_CREW} in your crew</T>
          <Button small kind="gold" title="Continue" onPress={() => router.push('/book')} />
        </View>
      )}
    </Screen>
  );
}
