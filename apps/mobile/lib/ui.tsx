import { STATUS_LABELS, STATUS_TIMELINE, type BookingStatus } from '@lumora/shared';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useColorScheme, type TextInputProps, type ViewStyle } from 'react-native';

const light = { bg: '#FBF8F3', surface: '#F2EDE4', card: '#FFFFFF', text: '#15110D', muted: '#6B625A', faint: '#978D83', line: 'rgba(21,17,13,0.12)', solid: '#15110D', onSolid: '#FBF8F3', gold: '#F0A530', goldInk: '#8F5300', safelight: '#D2452F', danger: '#B42318', ok: '#1A7F37' };
const dark = { bg: '#100D0B', surface: '#211C18', card: '#1A1613', text: '#F3ECE2', muted: '#B3A89C', faint: '#7D746B', line: 'rgba(243,236,226,0.10)', solid: '#F3ECE2', onSolid: '#15110D', gold: '#F0A530', goldInk: '#F0A530', safelight: '#D2452F', danger: '#F97066', ok: '#4ADE80' };
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Font family names registered in app/_layout.tsx. */
export const SERIF = 'InstrumentSerif_400Regular';
export const SERIF_ITALIC = 'InstrumentSerif_400Regular_Italic';

/** Brand headline: editorial serif with the last word in italic amber, matching the website. */
export function Headline({ text, size = 40, color, accent }: { text: string; size?: number; color?: string; accent?: string }) {
  const t = useTheme();
  const i = text.trimEnd().lastIndexOf(' ');
  const base = { fontFamily: SERIF, fontSize: size, lineHeight: size * 1.02, color: color ?? t.text, letterSpacing: -0.3 };
  if (i < 0) return <Text style={base}>{text}</Text>;
  return (
    <Text style={base}>
      {text.slice(0, i)} <Text style={{ fontFamily: SERIF_ITALIC, color: accent ?? t.goldInk }}>{text.slice(i + 1)}</Text>
    </Text>
  );
}

export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[{ flex: 1, backgroundColor: t.bg, padding: 16, gap: 14 }, style]}>{children}</View>;
}

export function T({ children, kind = 'body', style }: { children: ReactNode; kind?: 'h1' | 'h2' | 'body' | 'muted' | 'faint' | 'error'; style?: object }) {
  const t = useTheme();
  const s = {
    h1: { fontSize: 30, fontWeight: '700' as const, color: t.text, letterSpacing: -0.6 },
    h2: { fontSize: 20, fontWeight: '700' as const, color: t.text },
    body: { fontSize: 15, color: t.text },
    muted: { fontSize: 15, color: t.muted },
    faint: { fontSize: 13, color: t.faint },
    error: { fontSize: 14, color: t.danger },
  }[kind];
  return <Text style={[s, style]}>{children}</Text>;
}

export function Button({ title, onPress, kind = 'solid', disabled, small }: { title: string; onPress: () => void; kind?: 'solid' | 'ghost' | 'gold' | 'danger'; disabled?: boolean; small?: boolean }) {
  const t = useTheme();
  const bg = { solid: t.solid, ghost: 'transparent', gold: t.gold, danger: 'transparent' }[kind];
  const fg = { solid: t.onSolid, ghost: t.text, gold: '#0B0B0C', danger: t.danger }[kind];
  const border = { solid: t.solid, ghost: t.line, gold: t.gold, danger: t.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({ height: small ? 36 : 48, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: 1, borderColor: border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 })}
    >
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? t.solid : t.line, backgroundColor: on ? t.solid : 'transparent' }}>
      <Text style={{ color: on ? t.onSolid : t.text, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: t.muted, fontSize: 13 }}>{props.label}</Text>
      <TextInput
        placeholderTextColor={t.faint}
        {...props}
        style={[{ borderWidth: 1, borderColor: t.line, borderRadius: 10, padding: 12, fontSize: 15, color: t.text, backgroundColor: t.bg }, props.style]}
      />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderRadius: 14, padding: 16, gap: 10 }, style]}>{children}</View>;
}

export function Avatar({ name, accent, size = 44 }: { name: string; accent?: [string, string]; size?: number }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: accent?.[0] ?? '#0B0B0C', borderWidth: 2, borderColor: accent?.[1] ?? '#E9B84A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700' }}>{initials}</Text>
    </View>
  );
}

export function Timeline({ status }: { status: BookingStatus }) {
  const t = useTheme();
  const idx = STATUS_TIMELINE.indexOf(status);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {STATUS_TIMELINE.map((s, i) => (
        <View key={s} style={{ flex: 1, borderTopWidth: 3, borderTopColor: i <= idx ? t.gold : t.line, paddingTop: 6 }}>
          <Text style={{ fontSize: 11, color: i <= idx ? t.text : t.faint }}>{STATUS_LABELS[s]}</Text>
        </View>
      ))}
    </View>
  );
}

export const row = StyleSheet.create({ r: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' } }).r;
