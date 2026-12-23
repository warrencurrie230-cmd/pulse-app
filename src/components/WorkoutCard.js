import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, C, Card, H3, Row, Small, s } from './ui';
import { LIB } from '../lib/library';
import { suggest } from '../lib/coach';
import { today } from '../lib/dates';
import { kmLabel, plannedKm } from '../lib/estimate';

// Shows one planned workout with the suggested weights and a Start button.
// `t` is the workout itself; built-in ones can be given by `id` alone.
export function WorkoutCard({ id, t = LIB[id], r, k, workouts, note }) {
  if (!id || !t) {
    return (
      <Card>
        <H3>Rest day</H3>
        {note ? <Small style={{ marginTop: 6 }}>{note}</Small> : null}
        <Small style={{ marginTop: 6 }}>Recovery is where you get fitter. A 20-minute walk and some stretching is plenty.</Small>
        <Row style={{ marginTop: 14 }}><Button kind="ghost" title="Do mobility instead" onPress={() => router.push('/workout/mob')} /></Row>
      </Card>
    );
  }
  const done = workouts.some(w => w.date === k && w.name === t.name);
  const cut = r?.lvl === 'low' && t.type === 'strength';
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}><H3>{t.name}</H3><Small>{t.min} min{!t.items && kmLabel(plannedKm({ ...t, type: t.sport, title: t.name }, workouts, k), t.sport) ? ` · ${kmLabel(plannedKm({ ...t, type: t.sport, title: t.name }, workouts, k), t.sport)}` : ''}</Small></Row>
      {note ? <Small style={{ marginTop: 4 }}>{note}</Small> : null}
      {r && k === today() && <Text style={{ color: C[r.lvl], fontSize: 14, marginTop: 4 }}>{r.label}{cut ? ': one set less per exercise today' : ''}</Text>}
      <View style={{ marginTop: 8 }}>
        {!t.items
          ? <Text style={{ fontSize: 15, color: C.ink }}>{t.target}</Text>
          : t.items.map(([n, sets, reps, w0, tip], i) => {
              const sg = suggest(workouts, n, sets, reps, w0);
              return (
                <View key={n + i} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <Text style={{ fontWeight: '600', color: C.ink, flexShrink: 1 }}>{n}</Text>
                    <Text style={s.small}>{cut ? Math.max(1, sets - 1) : sets} × {reps}{sg.w ? ` · ${sg.w} kg` : ''}</Text>
                  </View>
                  {tip ? <Small>{tip}</Small> : null}
                </View>
              );
            })}
      </View>
      <Row style={{ marginTop: 14 }}>
        {done && <Text style={{ color: C.go, fontWeight: '600' }}>✓ Done</Text>}
        <Button title={done ? 'Do again' : 'Start workout'} kind={done ? 'ghost' : 'primary'} style={done ? { marginLeft: 'auto' } : { flex: 1 }} onPress={() => router.push('/workout/' + id)} />
      </Row>
    </Card>
  );
}

// The line under a session that comes from the coach's plan.
export const coachNote = sess => (!sess.coach ? null : sess.day?.type === 'rest' || !sess.t ? 'Rest day in your coach’s plan.' : 'From your coach’s plan' + (sess.day?.intensity && sess.t.items ? ` · ${sess.day.intensity}` : '.'));
