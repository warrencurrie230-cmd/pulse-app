// A WORKOUT IN PROGRESS: log each set (or your run), then save.
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '../../lib/store';
import { workoutById } from '../../lib/coachplan';
import { readiness, suggest } from '../../lib/coach';
import { today } from '../../lib/dates';
import { Button, C, Field, H3, Row, Small, s } from '../../components/ui';

// For a range like "6-8", start the box at the low end; you type what you actually did.
const firstRep = reps => (/^\d+\s*[-–]\s*\d+$/.test(String(reps).trim()) ? String(reps).match(/\d+/)[0] : String(reps));
const num = v => { const x = String(v ?? '').replace(',', '.').trim(); return x === '' || isNaN(+x) ? null : +x; };

export default function Workout() {
  const { id } = useLocalSearchParams();
  const { metrics, workouts, saveWorkout, data } = useData();
  const t = workoutById(id, data.coachPlan);
  const [start] = useState(() => Date.now());
  const [ex, setEx] = useState(() => {
    if (!t?.items) return null;
    const cut = readiness(metrics, today())?.lvl === 'low' && t.type === 'strength';
    return t.items.map(([n, sets, reps, w0, tip]) => {
      const sg = suggest(workouts, n, sets, reps, w0);
      return { n, why: tip ? `${sg.why} · ${tip}` : sg.why, sets: Array.from({ length: cut ? Math.max(1, sets - 1) : sets }, () => ({ w: sg.w ? String(sg.w) : '', r: firstRep(reps), done: false })) };
    });
  });
  const [cardio, setCardio] = useState({ min: t ? String(t.min) : '', km: '', hr: '', rpe: '' });
  const [err, setErr] = useState(null);

  if (!t) return <View style={{ padding: 20 }}><Text>Workout not found.</Text></View>;

  const setSet = (i, j, patch) => setEx(list => list.map((e, a) => a !== i ? e : { ...e, sets: e.sets.map((x, b) => b !== j ? x : { ...x, ...patch }) }));

  const finish = () => {
    const w = { id: Date.now().toString(36), t: Date.now(), date: today(), name: t.name, type: t.type, min: Math.max(1, Math.round((Date.now() - start) / 60000)) };
    if (ex) {
      w.sets = ex.flatMap(e => e.sets.filter(x => x.done).map(x => ({ ex: e.n, w: num(x.w) ?? 0, r: num(x.r) ?? x.r })));
      if (!w.sets.length) return setErr('Tick at least one set first.');
    } else Object.assign(w, { min: num(cardio.min) ?? t.min, km: num(cardio.km), hr: num(cardio.hr), rpe: num(cardio.rpe) });
    saveWorkout(w);
    router.replace(`/review/${w.id}`);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t.name }} />
      {ex ? ex.map((e, i) => (
        <View key={e.n + i} style={{ marginBottom: 22 }}>
          <H3>{e.n}</H3>
          <Small>{e.why}</Small>
          <Row style={{ marginTop: 8, flexWrap: 'nowrap' }}>
            <Text style={[s.small, { width: 48 }]} /><Text style={[s.small, { flex: 1 }]}>kg</Text><Text style={[s.small, { flex: 1 }]}>reps</Text><View style={{ width: 46 }} />
          </Row>
          {e.sets.map((x, j) => (
            <Row key={j} style={{ marginTop: 8, flexWrap: 'nowrap' }}>
              <Text style={[s.small, { width: 48 }]}>Set {j + 1}</Text>
              <TextInput style={[s.input, { flex: 1, flexBasis: 0, minWidth: 0 }]} value={x.w} onChangeText={v => setSet(i, j, { w: v })} keyboardType="decimal-pad" accessibilityLabel={`${e.n} set ${j + 1} weight`} />
              <TextInput style={[s.input, { flex: 1, flexBasis: 0, minWidth: 0 }]} value={x.r} onChangeText={v => setSet(i, j, { r: v })} keyboardType="number-pad" accessibilityLabel={`${e.n} set ${j + 1} reps`} />
              <Pressable onPress={() => setSet(i, j, { done: !x.done })} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} accessibilityLabel="Set done"
                style={{ width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: x.done ? C.go : C.line, backgroundColor: x.done ? C.go : C.card }}>
                <Text style={{ fontSize: 20, color: x.done ? '#fff' : C.mute }}>✓</Text>
              </Pressable>
            </Row>
          ))}
        </View>
      )) : (
        <View style={{ gap: 12 }}>
          <Text style={{ fontSize: 16, color: C.ink }}>{t.target}</Text>
          <Row style={{ alignItems: 'flex-start' }}>
            <Field label="Minutes" value={cardio.min} onChangeText={v => setCardio(c => ({ ...c, min: v }))} keyboardType="number-pad" />
            <Field label="Distance (km)" value={cardio.km} onChangeText={v => setCardio(c => ({ ...c, km: v }))} keyboardType="decimal-pad" />
          </Row>
          <Row style={{ alignItems: 'flex-start' }}>
            <Field label="Avg heart rate" value={cardio.hr} onChangeText={v => setCardio(c => ({ ...c, hr: v }))} keyboardType="number-pad" />
            <Field label="Effort (1–10)" value={cardio.rpe} onChangeText={v => setCardio(c => ({ ...c, rpe: v }))} keyboardType="number-pad" />
          </Row>
          <Small>Recorded it on your watch? It will also arrive from intervals.icu, so you can skip saving here.</Small>
        </View>
      )}
      {err && <Text style={{ color: C.low, marginTop: 12 }}>{err}</Text>}
      <Button title="Finish and save" style={{ marginTop: 20 }} onPress={finish} />
      <Button kind="ghost" title="Cancel" style={{ marginTop: 10 }} onPress={() => router.back()} />
    </ScrollView>
  );
}
