import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

const native = Platform.OS !== 'web';

/** True when the device asks for reduced motion; the galleries then hold still. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** Runs `tick` every `ms` while the app is in the foreground and motion is allowed. */
function useTicker(ms: number, tick: () => void, enabled = true) {
  const reduced = useReducedMotion();
  const saved = useRef(tick);
  saved.current = tick;
  useEffect(() => {
    if (!enabled || reduced) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') saved.current();
    }, ms);
    return () => clearInterval(id);
  }, [ms, enabled, reduced]);
}

/** A slow, endless zoom so still photos feel alive. */
function useKenBurns() {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1.02)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.12, duration: 9000, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        Animated.timing(scale, { toValue: 1.02, duration: 9000, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, scale]);
  return scale;
}

/** Offset of card `i` from the front card, wrapped so cards sit evenly either side. */
function offsetOf(i: number, active: number, n: number) {
  let d = (i - active + n) % n;
  if (d > n / 2) d -= n;
  return Math.max(-2, Math.min(2, d));
}

/**
 * Hero photos curved round in 3D. A random photo swings to the front every few seconds;
 * tap a side photo to bring it forward, or the front one to act on it.
 */
export function Coverflow({ images, height = 300, onPressFront, children }: { images: string[]; height?: number; onPressFront?: () => void; children?: React.ReactNode }) {
  const n = images.length;
  const [active, setActive] = useState(0);
  const [width, setWidth] = useState(360);
  const values = useMemo(() => images.map((_, i) => new Animated.Value(offsetOf(i, 0, n))), [n]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = useRef<number[]>([]);
  const kb = useKenBurns();

  useEffect(() => {
    current.current = images.map((_, i) => offsetOf(i, 0, n));
    setActive(0);
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    values.forEach((v, i) => {
      const to = offsetOf(i, active, n);
      const from = current.current[i] ?? to;
      current.current[i] = to;
      // A card wrapping from one far side to the other jumps instead of sweeping through the front.
      if (Math.abs(to - from) > 2) v.setValue(to);
      else Animated.spring(v, { toValue: to, friction: 9, tension: 50, useNativeDriver: native }).start();
    });
  }, [active, n, values]);

  useTicker(3000, () => {
    if (n < 2) return;
    const step = Math.random() < 0.6 ? 1 : 1 + Math.floor(Math.random() * (n - 1));
    setActive((a) => (a + step) % n);
  });

  const cardW = Math.min(width * 0.62, 300);
  return (
    <View style={{ height, alignItems: 'center' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {images.map((src, i) => {
        const d = offsetOf(i, active, n);
        const v = values[i]!;
        return (
          <Animated.View
            key={src + i}
            style={{
              position: 'absolute',
              top: 0,
              width: cardW,
              height,
              zIndex: 10 - Math.abs(d),
              opacity: v.interpolate({ inputRange: [-2, -1, 0, 1, 2], outputRange: [0.55, 0.9, 1, 0.9, 0.55] }),
              transform: [
                { perspective: 900 },
                { translateX: v.interpolate({ inputRange: [-2, -1, 0, 1, 2], outputRange: [-width * 0.42, -width * 0.3, 0, width * 0.3, width * 0.42] }) },
                { rotateY: v.interpolate({ inputRange: [-2, -1, 0, 1, 2], outputRange: ['56deg', '42deg', '0deg', '-42deg', '-56deg'] }) },
                { scale: v.interpolate({ inputRange: [-2, -1, 0, 1, 2], outputRange: [0.72, 0.84, 1, 0.84, 0.72] }) },
              ],
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={d === 0 ? 'Open' : `Show photo ${i + 1}`}
              onPress={() => (d === 0 ? onPressFront?.() : setActive(i))}
              style={{ flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#15110D' }}
            >
              <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale: kb }] }}>
                <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={300} />
              </Animated.View>
              {d === 0 && children}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Photos stacked in one frame that cross-fade to the next at random moments. */
export function CrossfadeImage({ images, style }: { images: string[]; style?: StyleProp<ViewStyle> }) {
  const n = images.length;
  const [shown, setShown] = useState(0);
  const fades = useMemo(() => images.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)), [n]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each frame waits a different time, so a row of them changes out of step.
  const interval = useMemo(() => 2600 + Math.floor(Math.random() * 2600), []);

  useTicker(interval, () => n > 1 && setShown((s) => (s + 1) % n));
  useEffect(() => {
    fades.forEach((f, i) => Animated.timing(f, { toValue: i === shown ? 1 : 0, duration: 800, useNativeDriver: native }).start());
  }, [shown, fades]);

  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#2A231D' }, style]}>
      {images.map((src, i) => (
        <Animated.View key={src + i} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: fades[i] }}>
          <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        </Animated.View>
      ))}
    </View>
  );
}
