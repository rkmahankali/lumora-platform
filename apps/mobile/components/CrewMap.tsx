import type { LocationPing } from '@lumora/shared';
import { View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

/** Live crew positions on the native map (Apple Maps on iOS, Google Maps on Android). */
export function CrewMap({ locations, names }: { locations: LocationPing[]; names: Record<string, string> }) {
  const first = locations[0];
  return (
    <View style={{ height: 240, borderRadius: 14, overflow: 'hidden' }}>
      <MapView style={{ flex: 1 }} region={{ latitude: first?.lat ?? 51.5072, longitude: first?.lng ?? -0.1276, latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
        {locations.map((l) => (
          <Marker key={l.creatorId} coordinate={{ latitude: l.lat, longitude: l.lng }} title={names[l.creatorId]} pinColor="#F0A530" />
        ))}
      </MapView>
    </View>
  );
}
