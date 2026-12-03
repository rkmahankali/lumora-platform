import { DRONE_SHOTS } from '@lumora/shared';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useReducedMotion } from './Gallery3D';

const native = Platform.OS !== 'web';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * A drone's camera feed in the app: an aerial photo moved in 3D to show what each shot
 * looks like, under the pilot's HUD. Plays a random shot every few seconds until one is picked.
 */
export function DroneMonitor({ images, gold, safelight }: { images: string[]; gold: string; safelight: string }) {
  const reduced = useReducedMotion();
  const [shot, setShot] = useState(0);
  const [photo, setPhoto] = useState(0);
  const [held, setHeld] = useState(false);
  const [secs, setSecs] = useState(0);
  const [size, setSize] = useState({ w: 340, h: 212 });
  const p = useRef(new Animated.Value(0)).current;
  const resume = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => () => clearTimeout(resume.current), []);

  // Each shot plays its camera move once from the start.
  useEffect(() => {
    p.setValue(0);
    if (reduced) return;
    const anim = Animated.timing(p, { toValue: 1, duration: 7000, easing: Easing.inOut(Easing.quad), useNativeDriver: native });
    anim.start();
    return () => anim.stop();
  }, [shot, photo, reduced, p]);

  useEffect(() => {
    if (held || reduced) return;
    const id = setInterval(() => {
      setShot((s) => (s + 1 + Math.floor(Math.random() * (DRONE_SHOTS.length - 1))) % DRONE_SHOTS.length);
      setPhoto((i) => (images.length > 1 ? (i + 1 + Math.floor(Math.random() * (images.length - 1))) % images.length : 0));
      setSecs(0);
    }, 7000);
    return () => clearInterval(id);
  }, [held, reduced, images.length]);

  const pick = (i: number) => {
    setShot(i);
    setPhoto((x) => (images.length > 1 ? (x + 1) % images.length : 0));
    setSecs(0);
    setHeld(true);
    clearTimeout(resume.current);
    resume.current = setTimeout(() => setHeld(false), 20000);
  };

  const s = DRONE_SHOTS[shot]!;
  const r = (a: number, b: number) => p.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const deg = (a: number, b: number) => p.interpolate({ inputRange: [0, 1], outputRange: [`${a}deg`, `${b}deg`] });
  const moves = {
    orbit: [{ rotateX: '34deg' }, { rotateZ: deg(0, -55) }, { scale: 0.95 }],
    dronie: [{ rotateX: deg(0, 30) }, { scale: r(1.9, 0.85) }],
    topdown: [{ rotateZ: deg(0, 28) }, { scale: r(0.8, 1.25) }],
    reveal: [{ rotateX: deg(52, 16) }, { translateY: r(size.h * 0.08, 0) }, { scale: r(1, 0.85) }],
    flyover: [{ rotateX: '56deg' }, { translateY: r(-size.h * 0.14, size.h * 0.14) }, { scale: 1.05 }],
  } as const;
  const wallY = p.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, size.h * 0.8, size.h * 0.8] });
  const clock = `00:${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const hud = { color: '#fff', fontFamily: MONO, fontSize: 10, letterSpacing: 0.8 } as const;

  return (
    <View style={{ gap: 12 }}>
      <View
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        accessibilityLabel={`Drone camera preview: ${s.name}. ${s.blurb}`}
        style={{ aspectRatio: 16 / 10, borderRadius: 20, overflow: 'hidden', backgroundColor: '#0B0907' }}
      >
        <Animated.View style={{ position: 'absolute', top: '-40%', left: '-40%', width: '180%', height: '180%', transform: [{ perspective: 900 }, ...moves[s.id]] as never }}>
          <Image source={{ uri: images[photo % Math.max(images.length, 1)] }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={500} />
        </Animated.View>
        {s.id === 'reveal' && !reduced && (
          <Animated.View style={{ position: 'absolute', left: -20, right: -20, bottom: 0, height: '75%', transform: [{ translateY: wallY }] }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: -18 }}>
              {Array.from({ length: 9 }, (_, i) => (
                <View key={i} style={{ width: 52, height: 40 + ((i * 17) % 26), borderRadius: 26, backgroundColor: '#0B0907', alignSelf: 'flex-end' }} />
              ))}
            </View>
            <View style={{ flex: 1, backgroundColor: '#0B0907' }} />
          </Animated.View>
        )}
        {/* Pilot's HUD */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <View style={{ position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={hud}><Text style={{ color: safelight }}>●</Text> REC {clock}</Text>
            <Text style={hud}>4K · {88 - (secs % 40)}%</Text>
          </View>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: '33.3%', right: '33.3%', borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.22)' }} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: '33.3%', bottom: '33.3%', borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.22)' }} />
          <View style={{ position: 'absolute', left: '50%', top: '50%', width: 24, height: 2, marginLeft: -12, marginTop: -1, backgroundColor: gold }} />
          <View style={{ position: 'absolute', left: '50%', top: '50%', width: 2, height: 24, marginLeft: -1, marginTop: -12, backgroundColor: gold }} />
          <View style={{ position: 'absolute', left: 12, bottom: 10, gap: 1 }}>
            <Text style={hud}>ALT {s.altitude}</Text>
            <Text style={hud}>GIMBAL {s.gimbal}</Text>
          </View>
          <View style={{ position: 'absolute', right: 12, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[hud, { backgroundColor: safelight, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' }]}>LIVE</Text>
            <Text style={[hud, { fontSize: 12, fontWeight: '700' }]}>{s.name.toUpperCase()}</Text>
          </View>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {DRONE_SHOTS.map((x, i) => (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            accessibilityState={{ selected: i === shot }}
            onPress={() => pick(i)}
            style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: i === shot ? gold : 'rgba(251,248,243,0.28)', backgroundColor: i === shot ? gold : 'transparent' }}
          >
            <Text style={{ color: i === shot ? '#15110D' : '#FBF8F3', fontWeight: '700' }}>{x.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={{ color: '#B9ADA0' }}>{s.blurb}</Text>
    </View>
  );
}
