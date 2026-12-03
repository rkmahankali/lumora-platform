import type { LocationPing } from '@lumora/shared';
import { Linking, Pressable, View } from 'react-native';
import { Card, T } from '@/lib/ui';

/** Browser build: native maps aren't available, so list each position with a link to open it in maps. */
export function CrewMap({ locations, names }: { locations: LocationPing[]; names: Record<string, string> }) {
  return (
    <Card>
      <T kind="faint">Live positions</T>
      {locations.length ? (
        locations.map((l) => (
          <Pressable key={l.creatorId} onPress={() => Linking.openURL(`https://www.google.com/maps?q=${l.lat},${l.lng}`)}>
            <View style={{ gap: 2 }}>
              <T style={{ fontWeight: '600' }}>{names[l.creatorId] ?? 'Creator'} · open in maps ↗</T>
              <T kind="faint">Updated {new Date(l.updatedAt).toLocaleTimeString()}</T>
            </View>
          </Pressable>
        ))
      ) : (
        <T kind="muted">No one is sharing their location yet.</T>
      )}
    </Card>
  );
}
