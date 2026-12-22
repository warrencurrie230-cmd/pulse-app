// Today, in the last week before your main race: a countdown with a checklist for each day,
// and on race day the race-morning timeline. The day after: a nudge to add your result.
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { RACES } from '../lib/performance';
import { predictedFinish } from '../lib/raceplan';
import { raceMorning, raceWeekItems } from '../lib/raceweek';
import { goalText } from '../lib/races';
import { C, Row, Small } from './ui';

export function RaceWeek({ race, today }) {
  const { data, metrics, workouts, toggleRaceItem } = useData();
  if (!race || !RACES[race.kind]) return null;
  const days = Math.round((Date.parse(race.date) - Date.parse(today)) / 86400000);
  if (days > 7 || days < 0) return null;
  const wk = Object.keys(metrics).filter(d => metrics[d].weight != null).sort().pop();
  const items = raceWeekItems(race, days, { weight: wk ? metrics[wk].weight : null, longMin: predictedFinish(race, metrics, workouts, data.athlete) });
  const done = data.raceWeek?.[race.id] || {};
  const left = items.filter(i => !done[i.id]).length;
  const name = race.name || RACES[race.kind].label;
  return (
    <View style={{ backgroundColor: C.plum, borderRadius: 18, padding: 16, marginTop: 12 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>{days === 0 ? 'Race day!' : days === 1 ? 'Race tomorrow' : `${days} days to race`}</Text>
          <Text style={{ color: '#fff', opacity: 0.85 }}>{name}{goalText(race.goal) ? ` · Goal: ${goalText(race.goal)}` : ''}</Text>
        </View>
        <Text style={{ color: '#fff', fontSize: 40, fontWeight: '800' }}>{days === 0 ? '🏁' : days}</Text>
      </Row>
      {days === 0 && (
        <View style={{ marginTop: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Race morning{race.start ? ` (start ${race.start})` : ''}</Text>
          {raceMorning(race, race.start).map(s => (
            <Row key={s.at} style={{ flexWrap: 'nowrap', alignItems: 'flex-start', marginTop: 6 }}>
              <Text style={{ color: '#fff', fontWeight: '800', width: 84 }}>{s.at}</Text>
              <Text style={{ color: '#fff', flex: 1 }}>{s.text}</Text>
            </Row>
          ))}
          {!race.start && <Text style={{ color: '#fff', opacity: 0.8, fontSize: 13, marginTop: 6 }}>Add your start time to the race (Progress → Edit) to see clock times.</Text>}
        </View>
      )}
      <View style={{ marginTop: 12 }}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>{days === 0 ? 'Remember' : 'Today’s checklist'}{left ? ` · ${left} to do` : ' · all done ✓'}</Text>
        {items.map(i => (
          <Pressable key={i.id} onPress={() => toggleRaceItem(race.id, i.id)} accessibilityRole="checkbox" accessibilityState={{ checked: !!done[i.id] }}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 7 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#fff', backgroundColor: done[i.id] ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              {done[i.id] && <Text style={{ color: C.plum, fontWeight: '900', fontSize: 14 }}>✓</Text>}
            </View>
            <Text style={{ color: '#fff', flex: 1, opacity: done[i.id] ? 0.6 : 1, textDecorationLine: done[i.id] ? 'line-through' : 'none' }}>{i.text}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => router.push('/performance')} accessibilityRole="button" style={{ marginTop: 6 }}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>Race-day plan: pacing, fuelling and kit ›</Text>
      </Pressable>
    </View>
  );
}

// The day or two after a race: add the result while it's fresh.
export function AfterRace({ races, today }) {
  const r = (races || []).find(x => { const d = Math.round((Date.parse(today) - Date.parse(x.date)) / 86400000); return d >= 1 && d <= 3; });
  const { data } = useData();
  if (!r || (data.results || []).some(x => x.date === r.date)) return null;
  return (
    <Pressable onPress={() => router.push('/performance')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 12, borderLeftWidth: 5, borderLeftColor: C.go }}>
      <Text style={{ color: C.ink, fontWeight: '800' }}>How did {r.name || RACES[r.kind]?.label} go?</Text>
      <Small>Add your result while it’s fresh: Progress → Your race results. Take a few easy days to recover. ›</Small>
    </Pressable>
  );
}
