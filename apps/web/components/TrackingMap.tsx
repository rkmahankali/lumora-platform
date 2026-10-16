'use client';

import type { LocationPing } from '@lumora/shared';
import { useEffect, useRef } from 'react';
import { useRuntime } from '@/lib/runtime';
import 'maplibre-gl/dist/maplibre-gl.css';

/** Live crew positions on an Amazon Location Service map (falls back to a list without a maps key). */
export function TrackingMap({ locations, names }: { locations: LocationPing[]; names: Record<string, string> }) {
  const { config } = useRuntime();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<import('maplibre-gl').Map | null>(null);
  const markers = useRef(new Map<string, import('maplibre-gl').Marker>());

  useEffect(() => {
    if (!config.mapsApiKey || !el.current || map.current) return;
    let disposed = false;
    import('maplibre-gl').then(({ Map }) => {
      if (disposed || !el.current) return;
      map.current = new Map({
        container: el.current,
        style: `https://maps.geo.${config.region}.amazonaws.com/v2/styles/Standard/descriptor?key=${config.mapsApiKey}`,
        center: [-0.1276, 51.5072],
        zoom: 11,
      });
    });
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      markers.current.clear();
    };
  }, [config]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    import('maplibre-gl').then(({ Marker, LngLatBounds }) => {
      const bounds = new LngLatBounds();
      for (const loc of locations) {
        const pos: [number, number] = [loc.lng, loc.lat];
        bounds.extend(pos);
        const existing = markers.current.get(loc.creatorId);
        if (existing) existing.setLngLat(pos);
        else markers.current.set(loc.creatorId, new Marker({ color: '#E9B84A' }).setLngLat(pos).addTo(m));
      }
      if (locations.length) m.fitBounds(bounds, { padding: 80, maxZoom: 15, duration: 600 });
    });
  }, [locations]);

  if (!config.mapsApiKey) {
    return (
      <div className="card stack" style={{ gap: 6 }}>
        <span className="faint">Map available once deployed (Amazon Location key). Latest positions:</span>
        {locations.length ? (
          locations.map((l) => (
            <span key={l.creatorId}>
              {names[l.creatorId] ?? l.creatorId}: {l.lat.toFixed(4)}, {l.lng.toFixed(4)}{' '}
              <span className="faint">at {new Date(l.updatedAt).toLocaleTimeString()}</span>
            </span>
          ))
        ) : (
          <span className="muted">No one is sharing their location yet.</span>
        )}
      </div>
    );
  }
  return <div className="map" ref={el} />;
}
