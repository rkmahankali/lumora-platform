import { formatPence, OCCASIONS, STATUS_LABELS } from '@lumora/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useLoad, useRuntime } from '@/lib/runtime';
import { Button, Card, row, Screen, T } from '@/lib/ui';

export default function Bookings() {
  const { session } = useRuntime();
  const { data, error, reload } = useLoad(
    async (api) => (session ? { ...(await api.listBookings()), me: await api.me() } : null),
    [session?.userId],
    15_000,
  );
  useFocusEffect(useCallback(() => reload(), [reload]));

  if (!session) {
    return (
      <Screen>
        <T kind="muted">Sign in to see your bookings.</T>
        <Button title="Sign in" onPress={() => router.push('/signin')} />
      </Screen>
    );
  }
  return (
    <Screen>
      {error && <T kind="error">{error}</T>}
      <FlatList
        data={data?.bookings ?? []}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ gap: 12 }}
        ListEmptyComponent={data ? <T kind="muted">No bookings yet.</T> : undefined}
        renderItem={({ item: b }) => {
          const asCreator = b.clientId !== data?.me.user.id;
          return (
            <Pressable onPress={() => router.push(`/booking/${b.id}`)}>
              <Card>
                <View style={[row, { justifyContent: 'space-between' }]}>
                  <T style={{ fontWeight: '600' }}>{OCCASIONS[b.occasion]}</T>
                  <T kind="faint">{STATUS_LABELS[b.status]}</T>
                </View>
                <T kind="muted">{b.date} · {b.startTime} · {formatPence(b.totalPence)}</T>
                <T kind="faint">{asCreator ? `As creator · client ${b.clientName}` : b.crew.map((m) => m.name).join(', ')}</T>
              </Card>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
