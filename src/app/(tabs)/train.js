// TRAIN: pick a plan, see the week, start any workout.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../../lib/store';
import { readiness } from '../../lib/coach';
import { DAYS, LIB, PLANS } from '../../lib/library';
import { addDays, dow, key, today } from '../../lib/dates';
import { Button, C, H2, H3, Screen, Small } from '../../components/ui';
import { WorkoutCard } from '../../components/WorkoutCard';

const DOT = { strength: C.coral, cardio: C.go, mobility: C.mid };

export default function Train() {
  const { data, metrics, workouts, setPlan } = useData();
  const td = dow(new Date());
  const [sel, setSel] = useState(td);
  const plan = PLANS[data.settings.plan] || PLANS.hybrid;

  return (
    <Screen title="Train">
      <H2 style={{ marginTop: 8 }}>Your plan</H2>
      {Object.entries(PLANS).map(([k, p]) => (
        <Pressable key={k} onPress={() => setPlan(k)} accessibilityRole="radio" accessibilityState={{ selected: k === data.settings.plan }}
          style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: k === data.settings.plan ? C.coral : 'transparent' }}>
          <H3>{p.name}</H3><Small style={{ marginTop: 4 }}>{p.desc}</Small>
        </Pressable>
      ))}

      <H2>This week</H2>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {plan.week.map((w, i) => {
          const on = i === sel;
          return (
            <Pressable key={i} onPress={() => setSel(i)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: on ? C.plum : C.card, borderWidth: 2, borderColor: i === td ? C.ink : 'transparent' }}>
              <Text style={{ fontWeight: '800', color: on ? '#fff' : C.ink }}>{DAYS[i]}</Text>
              <Text numberOfLines={1} style={{ fontSize: 11, color: on ? '#fff' : C.mute }}>{w ? LIB[w].name.replace('Full body', 'FB').replace(' run', '') : 'Rest'}</Text>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: w ? DOT[LIB[w].type] : C.line }} />
            </Pressable>
          );
        })}
      </View>

      <H2>{DAYS[sel]}{sel === td ? ' · today' : ''}</H2>
      <WorkoutCard id={plan.week[sel]} r={sel === td ? readiness(metrics, today()) : null} k={key(addDays(new Date(), sel - td))} workouts={workouts} />

      <H2>Any workout</H2>
      {Object.entries(LIB).map(([k, t]) => (
        <View key={k} style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><H3>{t.name}</H3><Small>{t.type} · {t.min} min</Small></View>
          <Button kind="ghost" title="Start" onPress={() => router.push('/workout/' + k)} />
        </View>
      ))}
    </Screen>
  );
}
