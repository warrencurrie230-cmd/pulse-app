// Reusable building blocks so every screen looks the same.
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const C = {
  bg: '#ffffff', card: '#f5f2ef', line: '#e6e0db', ink: '#17121a', mute: '#6c6370',
  coral: '#ff5a3c', plum: '#2b2135', go: '#0a8f8f', mid: '#c98500', low: '#d93a1d',
};

export function Screen({ title, right, children }) {
  const inset = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: inset.top + 14, paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={s.date}>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
      <View style={s.titleRow}><Text style={s.h1}>{title}</Text>{right}</View>
      {children}
    </ScrollView>
  );
}

export const H2 = ({ children, style }) => <Text style={[s.h2, style]}>{children}</Text>;
export const H3 = ({ children, style }) => <Text style={[s.h3, style]}>{children}</Text>;
export const Small = ({ children, style }) => <Text style={[s.small, style]}>{children}</Text>;
export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;
export const Row = ({ children, style }) => <View style={[s.row, style]}>{children}</View>;

export function Button({ title, onPress, kind = 'primary', style, disabled }) {
  const k = { primary: [s.btn, s.btnText], dark: [[s.btn, { backgroundColor: C.plum }], s.btnText], ghost: [[s.btn, s.ghost], [s.btnText, { color: C.ink }]] }[kind];
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ pressed }) => [k[0], style, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={k[1]}>{title}</Text>
    </Pressable>
  );
}

export function Bar({ value, goal }) {
  return <View style={s.bar}><View style={[s.barFill, { width: `${Math.max(0, Math.min(100, (value / goal) * 100))}%` }]} /></View>;
}

export function Field({ label, style, ...props }) {
  return (
    <View style={[{ flex: 1, minWidth: 140 }, style]}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#a59ca8" style={s.input} accessibilityLabel={label} {...props} />
    </View>
  );
}

export const s = StyleSheet.create({
  date: { color: C.mute, fontSize: 14, fontWeight: '500' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  h1: { fontSize: 34, fontWeight: '800', color: C.ink },
  h2: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 26, marginBottom: 10 },
  h3: { fontSize: 17, fontWeight: '700', color: C.ink },
  small: { fontSize: 14, color: C.mute, lineHeight: 20 },
  card: { backgroundColor: C.card, borderRadius: 22, padding: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  btn: { minHeight: 46, paddingHorizontal: 20, borderRadius: 999, backgroundColor: C.coral, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  ghost: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.line },
  bar: { height: 10, borderRadius: 9, backgroundColor: C.line, overflow: 'hidden', marginTop: 6 },
  barFill: { height: '100%', backgroundColor: C.coral, borderRadius: 9 },
  label: { fontSize: 14, fontWeight: '500', color: C.mute, marginBottom: 4 },
  input: { minHeight: 46, fontSize: 16, borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, backgroundColor: C.card, color: C.ink },
});
