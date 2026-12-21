// LOG AN ACTIVITY: anything not in the plan (bike ride, football…).
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { today } from '../lib/dates';
import { Button, C, Field, Row, s } from '../components/ui';

const TYPES = [['cardio', 'Cardio'], ['strength', 'Strength'], ['mobility', 'Mobility'], ['sport', 'Sport']];
const num = v => { const x = String(v).replace(',', '.').trim(); return x === '' || isNaN(+x) ? null : +x; };

export default function LogActivity() {
  const { saveWorkout } = useData();
  const [f, setF] = useState({ name: '', type: 'cardio', min: '', km: '', hr: '', rpe: '', note: '' });
  const set = k => t => setF(v => ({ ...v, [k]: t }));

  const save = () => {
    const id = Date.now().toString(36);
    saveWorkout({ id, t: Date.now(), date: today(), name: f.name.trim() || 'Activity', type: f.type,
      min: num(f.min), km: num(f.km), hr: num(f.hr), rpe: num(f.rpe), note: f.note.trim() });
    router.replace(`/review/${id}`);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Field label="What did you do?" value={f.name} onChangeText={set('name')} placeholder="Bike ride" />
      <View>
        <Text style={s.label}>Type</Text>
        <Row>{TYPES.map(([k, l]) => (
          <Pressable key={k} onPress={() => set('type')(k)} accessibilityRole="radio" accessibilityState={{ selected: f.type === k }}
            style={{ paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: f.type === k ? C.plum : C.card }}>
            <Text style={{ color: f.type === k ? '#fff' : C.ink }}>{l}</Text>
          </Pressable>))}
        </Row>
      </View>
      <Row style={{ alignItems: 'flex-start' }}>
        <Field label="Minutes" value={f.min} onChangeText={set('min')} keyboardType="number-pad" placeholder="45" />
        <Field label="Distance (km)" value={f.km} onChangeText={set('km')} keyboardType="decimal-pad" placeholder="12" />
      </Row>
      <Row style={{ alignItems: 'flex-start' }}>
        <Field label="Avg heart rate" value={f.hr} onChangeText={set('hr')} keyboardType="number-pad" placeholder="135" />
        <Field label="Effort (1–10)" value={f.rpe} onChangeText={set('rpe')} keyboardType="number-pad" placeholder="6" />
      </Row>
      <Field label="Notes" value={f.note} onChangeText={set('note')} placeholder="Felt strong on the hills" />
      <Row style={{ marginTop: 6 }}><Button title="Save" onPress={save} /><Button kind="ghost" title="Cancel" onPress={() => router.back()} /></Row>
    </ScrollView>
  );
}
