// TODAY: readiness, today's numbers, today's session and daily habits.
import { Pressable, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { useData } from '../../lib/store';
import { readiness, baseline } from '../../lib/coach';
import { PLANS } from '../../lib/library';
import { today, dow } from '../../lib/dates';
import { Bar, Button, C, Card, H2, Row, Screen, Small } from '../../components/ui';
import { Icon, Ring } from '../../components/graphics';
import { WorkoutCard } from '../../components/WorkoutCard';

function Tile({ label, v, unit, base, higherGood, dec = 0 }) {
  let delta = <Text style={{ color: C.mute }}>—</Text>;
  if (v != null && base) {
    const diff = v - base, good = higherGood ? diff >= 0 : diff <= 0;
    delta = Math.abs(diff) < (dec ? 0.1 : 1)
      ? <Text style={{ color: C.mute }}>at your average</Text>
      : <Text style={{ color: good ? C.go : C.low }}>{diff > 0 ? '▲' : '▼'} {Math.abs(diff).toFixed(dec)} vs 14-day avg</Text>;
  }
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: C.card, borderRadius: 18, padding: 14 }}>
      <Text style={{ color: C.mute, fontSize: 13 }}>{label}</Text>
      <Text style={{ fontSize: 26, fontWeight: '800', color: C.ink }}>{v ?? '–'}<Text style={{ fontSize: 14, color: C.mute }}>{v != null ? ' ' + unit : ''}</Text></Text>
      <Text style={{ fontSize: 13, fontWeight: '600' }}>{delta}</Text>
    </View>
  );
}

export default function Today() {
  const { metrics, workouts, data, creds, sync, addWater } = useData();
  const k = today(), r = readiness(metrics, k), m = metrics[k] || {};
  const plan = PLANS[data.settings.plan] || PLANS.hybrid;
  const habits = [['Water', m.water || 0, 8, 'glasses'], ['Steps', m.steps || 0, 10000, ''], ['Calories', m.kcal || 0, 2400, 'kcal']];

  return (
    <Screen title="Today" right={
      <Link href="/settings" asChild><Pressable accessibilityLabel="Settings" hitSlop={10}><Icon name="gear" color={C.ink} size={26} /></Pressable></Link>}>
      {!creds && (
        <Pressable onPress={() => router.push('/settings')} style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 4 }}>
          <Small>Connect intervals.icu in Settings to fill this in automatically from your watch.</Small>
        </Pressable>
      )}
      {sync.error && <Small style={{ color: C.low, marginTop: 6 }}>{sync.error}</Small>}

      <View style={{ backgroundColor: C.plum, borderRadius: 26, padding: 20, flexDirection: 'row', gap: 16, alignItems: 'center', marginTop: 12 }}>
        <Ring r={r} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>{r ? r.label : 'No readiness yet'}</Text>
          <Text style={{ color: '#fff', opacity: 0.85, fontSize: 15, marginTop: 6 }}>{r ? r.advice : 'Sync from intervals.icu or add this morning’s numbers.'}</Text>
          <Button title={metrics[k] ? 'Edit check-in' : 'Check in'} style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => router.push('/checkin')} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
        <Tile label="HRV" v={m.hrv} unit="ms" base={r?.bh} higherGood />
        <Tile label="Resting HR" v={m.rhr} unit="bpm" base={r?.br} />
        <Tile label="Sleep" v={m.sleep} unit="h" base={baseline(metrics, 'sleep', k)} higherGood dec={1} />
        <Tile label={m.bbEst ? 'Energy (estimate)' : m.bb != null ? 'Body battery' : 'Energy'} v={m.bb} unit="/100" base={baseline(metrics, 'bb', k)} higherGood />
      </View>

      <H2>Today’s session</H2>
      <WorkoutCard id={plan.week[dow(new Date())]} r={r} k={k} workouts={workouts} />

      <H2>Daily habits</H2>
      <Card>
        {habits.map(([n, v, g, u]) => (
          <View key={n} style={{ marginBottom: 14 }}>
            <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '600', color: C.ink }}>{n}</Text><Small>{v.toLocaleString()} / {g.toLocaleString()} {u}</Small></Row>
            <Bar value={v} goal={g} />
          </View>
        ))}
        <Row><Button kind="dark" title="+1 glass of water" onPress={() => addWater(k)} /><Button kind="ghost" title="Update" onPress={() => router.push('/checkin')} /></Row>
      </Card>
    </Screen>
  );
}
