// MORNING CHECK-IN: type in numbers. Synced values show as grey hints.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { addDays, key, parse, today } from '../lib/dates';
import { currentNiggles } from '../lib/niggles';
import { NiggleEditor } from '../components/Niggles';
import { Button, C, Field, H2, Row, Small } from '../components/ui';
import { waterMl } from '../lib/nutrition';

const FIELDS = [['hrv', 'HRV (ms)'], ['rhr', 'Resting HR (bpm)'], ['sleep', 'Sleep (hours)'], ['bb', 'Body battery from Garmin (optional)'], ['steps', 'Steps'], ['waterMl', 'Water (ml)'], ['kcal', 'Calories eaten'], ['weight', 'Body weight (kg)']];

export default function Checkin() {
  const { data, metrics, manualFor, saveCheckin, saveNiggles } = useData();
  const k = today(), mine = manualFor(k), synced = metrics[k] || {};
  const todays = data.niggles?.[k];
  const [sore, setSore] = useState(() => todays ? { ...todays } : Object.fromEntries(currentNiggles(data.niggles, key(addDays(parse(k), -1))).map(n => [n.part, { pain: n.pain, note: '' }])));
  const [vals, setVals] = useState(Object.fromEntries(FIELDS.map(([f]) => [f, f === 'waterMl' ? (waterMl(mine) ? String(waterMl(mine)) : '') : mine[f] != null ? String(mine[f]) : ''])));

  const save = () => {
    const m = { date: k };
    for (const [f] of FIELDS) { const v = vals[f].replace(',', '.').trim(); if (v !== '' && !isNaN(+v)) m[f] = +v; }
    saveCheckin(m);
    saveNiggles(k, sore);
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Small>Leave anything blank to use the synced value (shown in grey) or skip it. Without a body battery, the app estimates your energy for you.</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 16 }}>
        {FIELDS.map(([f, label]) => (
          <Field key={f} label={label} value={vals[f]} keyboardType="decimal-pad" placeholder={f === 'waterMl' ? (waterMl(synced) ? String(waterMl(synced)) : '') : synced[f] != null ? String(synced[f]) : ''}
            onChangeText={t => setVals(v => ({ ...v, [f]: t }))} style={{ flexBasis: '45%' }} />
        ))}
      </View>
      <H2 style={{ marginTop: 0 }}>Aches and niggles</H2>
      <Small style={{ marginBottom: 10 }}>Score anything sore from 0 (gone) to 10 (worst). Your coach sees these and plans around them.</Small>
      <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginBottom: 16 }}>
        <NiggleEditor value={sore} onChange={setSore} carried={!todays} />
      </View>
      <Row><Button title="Save check-in" onPress={save} /><Button kind="ghost" title="Cancel" onPress={() => router.back()} /></Row>
    </ScrollView>
  );
}
