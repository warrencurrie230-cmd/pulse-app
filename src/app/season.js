// SEASON: your races and the training phases between them, worked back from each A race.
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { RACES } from '../lib/performance';
import { PHASES, phaseOn, seasonOutline, weeksOf } from '../lib/season';
import { goalText } from '../lib/races';
import { fmtDay, today } from '../lib/dates';
import { Button, C, Card, Row, Small } from '../components/ui';

const PRI = { A: C.coral, B: C.plum, C: '#a59ca8' };

export default function Season() {
  const { data } = useData();
  const t = today();
  const o = seasonOutline(data.races || [], t);
  const now = phaseOn(o, t);
  const plan = data.coachPlan;
  if (!o.length) return (
    <ScrollView contentContainerStyle={{ padding: 20 }}>
      <Small>Add your races in Progress → Race readiness (+ Add another race). Your season is worked out from your A races.</Small>
      <Button title="Add a race" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => router.push('/performance')} />
    </ScrollView>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      {now && (
        <Card style={{ borderLeftWidth: 6, borderLeftColor: PHASES[now.phase][1] }}>
          <Small>You’re in</Small>
          <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink }}>{PHASES[now.phase][0]}</Text>
          <Small style={{ color: C.ink }}>{PHASES[now.phase][2]}</Small>
          <Small style={{ marginTop: 4 }}>Until {fmtDay(now.to)}.</Small>
        </Card>
      )}
      <View style={{ marginTop: 14 }}>
        {o.map((x, i) => x.type === 'race' ? (
          <Row key={'r' + x.race.id} style={{ flexWrap: 'nowrap', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: PRI[x.race.priority || 'A'], alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{x.race.priority || 'A'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800' }}>🏁 {x.race.name || RACES[x.race.kind].label}</Text>
              <Small style={{ fontSize: 13 }}>{fmtDay(x.race.date)} {x.race.date.slice(0, 4)} · {RACES[x.race.kind].label}{goalText(x.race.goal) ? ` · ${goalText(x.race.goal)}` : ''}{(x.race.priority || 'A') === 'B' ? ' · a few easier days before' : (x.race.priority || 'A') === 'C' ? ' · train through it' : ''}</Small>
            </View>
          </Row>
        ) : (
          <View key={'p' + i} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 30, alignItems: 'center' }}><View style={{ width: 8, flex: 1, borderRadius: 4, backgroundColor: PHASES[x.phase][1], opacity: x === now ? 1 : 0.7 }} /></View>
            <View style={{ flex: 1, paddingVertical: 8 }}>
              <Text style={{ color: C.ink, fontWeight: '700' }}>{PHASES[x.phase][0]} · {weeksOf(x)} week{weeksOf(x) === 1 ? '' : 's'}{x === now ? ' (now)' : ''}</Text>
              <Small style={{ fontSize: 13 }}>{fmtDay(x.from)} to {fmtDay(x.to)}</Small>
              <Small style={{ fontSize: 13 }}>{PHASES[x.phase][2]}</Small>
            </View>
          </View>
        ))}
      </View>
      {plan && <Small style={{ marginTop: 12 }}>Your coach’s plan “{plan.name}” runs {fmtDay(plan.start)} to {fmtDay(plan.end)}.</Small>}
      <Small style={{ marginTop: 8 }}>A guide worked back from your A races: taper 1 week for a 5150 or shorter (2 for a 70.3 or marathon, 3 for a 140.6), 2 peak weeks before that, 6 build weeks before those, and base training otherwise. Your coach gets this outline and can adjust it.</Small>
    </ScrollView>
  );
}
