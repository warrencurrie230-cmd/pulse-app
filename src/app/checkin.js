// MORNING CHECK-IN: type in numbers. Synced values show as grey hints.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { today } from '../lib/dates';
import { Button, Field, Row, Small } from '../components/ui';

const FIELDS = [['hrv', 'HRV (ms)'], ['rhr', 'Resting HR (bpm)'], ['sleep', 'Sleep (hours)'], ['bb', 'Body battery from Garmin (optional)'], ['steps', 'Steps'], ['water', 'Water (glasses)'], ['kcal', 'Calories eaten'], ['weight', 'Body weight (kg)']];

export default function Checkin() {
  const { metrics, manualFor, saveCheckin } = useData();
  const k = today(), mine = manualFor(k), synced = metrics[k] || {};
  const [vals, setVals] = useState(Object.fromEntries(FIELDS.map(([f]) => [f, mine[f] != null ? String(mine[f]) : ''])));

  const save = () => {
    const m = { date: k };
    for (const [f] of FIELDS) { const v = vals[f].replace(',', '.').trim(); if (v !== '' && !isNaN(+v)) m[f] = +v; }
    saveCheckin(m);
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Small>Leave anything blank to use the synced value (shown in grey) or skip it. Without a body battery, the app estimates your energy for you.</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 16 }}>
        {FIELDS.map(([f, label]) => (
          <Field key={f} label={label} value={vals[f]} keyboardType="decimal-pad" placeholder={synced[f] != null ? String(synced[f]) : ''}
            onChangeText={t => setVals(v => ({ ...v, [f]: t }))} style={{ flexBasis: '45%' }} />
        ))}
      </View>
      <Row><Button title="Save check-in" onPress={save} /><Button kind="ghost" title="Cancel" onPress={() => router.back()} /></Row>
    </ScrollView>
  );
}
