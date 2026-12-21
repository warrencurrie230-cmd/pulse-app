// Aches and niggles: log a 0–10 soreness score per body part, see the last three weeks, and warnings.
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { PARTS, SIDES, painColor, painWord, partName } from '../lib/niggles';
import { C, Row, Small, s as ui } from './ui';

function Pill({ label, on, onPress, small }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: small ? 10 : 12, minHeight: 34, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: on ? C.plum : C.line, backgroundColor: on ? C.plum : C.bg }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function PainScale({ value, onChange, label }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3, marginTop: 6 }} accessibilityLabel={`${label} pain`}>
      {Array.from({ length: 11 }, (_, p) => {
        const on = value === p;
        return (
          <Pressable key={p} onPress={() => onChange(p)} accessibilityRole="button" accessibilityLabel={`${label} ${p} out of 10`} accessibilityState={{ selected: on }}
            style={{ flex: 1, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? painColor(p, C) === C.line ? C.plum : painColor(p, C) : C.bg, borderWidth: 1, borderColor: on ? 'transparent' : C.line }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: on ? '#fff' : C.ink }}>{p}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// value: { 'Left calf': { pain, note } }
export function NiggleEditor({ value, onChange, carried }) {
  const [adding, setAdding] = useState(false);
  const [part, setPart] = useState(null);
  const set = (name, patch) => onChange({ ...value, [name]: { pain: 0, note: '', ...value[name], ...patch } });
  const add = side => { const n = partName(part, side); set(n, { pain: value[n]?.pain || 3 }); setAdding(false); setPart(null); };
  const names = Object.keys(value);
  return (
    <View>
      {carried && names.length > 0 && <Small style={{ marginBottom: 6 }}>Yesterday’s scores are filled in. Change any that feel different today, and set 0 when it’s gone.</Small>}
      {names.length === 0 && !adding && <Small>Nothing sore? Leave this empty.</Small>}
      {names.map(n => (
        <View key={n} style={{ marginBottom: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{n}</Text>
            <Row style={{ gap: 12 }}>
              <Small style={{ color: painColor(value[n].pain, C) === C.line ? C.mute : painColor(value[n].pain, C) }}>{value[n].pain}/10 · {painWord(value[n].pain)}</Small>
              <Pressable onPress={() => { const v = { ...value }; delete v[n]; onChange(v); }} accessibilityLabel={`Remove ${n}`} hitSlop={8}><Text style={{ color: C.mute, fontSize: 16 }}>✕</Text></Pressable>
            </Row>
          </Row>
          <PainScale value={value[n].pain} label={n} onChange={p => set(n, { pain: p })} />
          <TextInput value={value[n].note} onChangeText={t => set(n, { note: t })} placeholder="What does it feel like? When does it hurt? (optional)" placeholderTextColor="#a59ca8" style={[ui.input, { marginTop: 6 }]} accessibilityLabel={`${n} note`} />
        </View>
      ))}
      {!adding ? (
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: C.coral, fontWeight: '700' }}>+ Add a sore spot</Text>
        </Pressable>
      ) : (
        <View style={{ marginTop: 4 }}>
          <Small>{part ? `Which side is your ${part.toLowerCase()}?` : 'Where is it sore?'}</Small>
          <Row style={{ marginTop: 6, gap: 6 }}>
            {!part && PARTS.map(p => <Pill key={p} small label={p} onPress={() => setPart(p)} />)}
            {part && [...SIDES, 'No side'].map(sd => <Pill key={sd} label={sd} onPress={() => add(sd === 'No side' ? null : sd)} />)}
            <Pill small label="Cancel" onPress={() => { setAdding(false); setPart(null); }} />
          </Row>
        </View>
      )}
    </View>
  );
}

export function NiggleAlertCard({ alert, onPress }) {
  if (!alert) return null;
  const col = alert.level === 'low' ? C.low : C.mid;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ borderRadius: 16, padding: 14, marginTop: 12, borderWidth: 1.5, borderColor: col, backgroundColor: C.bg }}>
      <Text style={{ color: col, fontWeight: '800' }}>{alert.level === 'low' ? 'Look after that injury' : 'Keep an eye on this niggle'}</Text>
      <Text style={{ color: C.ink, marginTop: 4 }}>{alert.text}</Text>
      <Small style={{ marginTop: 6 }}>Tap to update today’s score. Pain that is sharp, swollen or stops you walking normally: see a doctor or physio.</Small>
    </Pressable>
  );
}

// Three weeks of scores as small squares, one row per body part.
export function NiggleHistory({ hist }) {
  if (!hist.parts.length) return <Small>No aches logged in the last three weeks. Add one in your morning check-in when something is sore.</Small>;
  return (
    <View>
      {hist.parts.map(p => (
        <View key={p.part} style={{ marginBottom: 12 }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>{p.part}</Text>
          <View style={{ flexDirection: 'row', gap: 2, marginTop: 4 }} accessibilityLabel={`${p.part}: ${p.scores.map((x, i) => (x == null ? null : `${hist.dates[i].slice(5)} ${x}`)).filter(Boolean).join(', ')}`}>
            {p.scores.map((x, i) => (
              <View key={i} style={{ flex: 1, height: 18, borderRadius: 3, backgroundColor: x == null ? C.bg : x === 0 ? C.line : painColor(x, C), opacity: x == null ? 1 : 0.35 + Math.min(x, 10) * 0.065, alignItems: 'center', justifyContent: 'center' }}>
                {x != null && x > 0 && <Text style={{ fontSize: 9, color: '#fff', fontWeight: '700' }}>{x}</Text>}
              </View>
            ))}
          </View>
          {p.notes.length > 0 && <Small style={{ marginTop: 4 }}>{p.notes.slice(-3).join(' · ')}</Small>}
        </View>
      ))}
      <Row style={{ justifyContent: 'space-between' }}><Small>3 weeks ago</Small><Small>Today</Small></Row>
    </View>
  );
}
