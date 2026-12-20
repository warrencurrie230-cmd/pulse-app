// The weekly report card at the top of Progress, with arrows to go back through earlier weeks.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useData } from '../lib/store';
import { weekReport } from '../lib/report';
import { fmtDay } from '../lib/dates';
import { Button, C, Card, Row, Small } from './ui';

const r1 = x => (x == null ? '–' : Math.round(x * 10) / 10);

function Num({ v, label }) {
  return (
    <View style={{ flexBasis: '30%', flexGrow: 1, backgroundColor: C.bg, borderRadius: 14, padding: 10 }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{v}</Text>
      <Small style={{ fontSize: 12 }}>{label}</Small>
    </View>
  );
}

function Change({ now, before, unit, higherGood, dec = 0 }) {
  if (now == null) return <Text style={{ color: C.mute }}>–</Text>;
  const d = before == null ? null : now - before;
  const good = d == null ? null : higherGood ? d >= 0 : d <= 0;
  return (
    <Text style={{ color: C.ink, fontWeight: '700' }}>
      {dec ? r1(now) : Math.round(now)}{unit}
      {d != null && Math.abs(d) >= (dec ? 0.1 : 1) ? <Text style={{ color: good ? C.go : C.low, fontWeight: '600', fontSize: 13 }}>  {d > 0 ? '▲' : '▼'} {dec ? r1(Math.abs(d)) : Math.round(Math.abs(d))}</Text> : null}
    </Text>
  );
}

export function WeeklyReport() {
  const { metrics, workouts, data } = useData();
  const [off, setOff] = useState(0);
  const r = weekReport({ metrics, workouts, plan: data.coachPlan, food: data.food }, off);
  const types = Object.entries(r.byType).map(([t, n]) => `${n} ${t}`).join(' · ');

  return (
    <Card style={{ marginTop: 8 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <Button kind="ghost" title="‹" onPress={() => setOff(o => o - 1)} />
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>{off === 0 ? 'This week' : off === -1 ? 'Last week' : 'Weekly report'}</Text>
          <Small style={{ fontSize: 13 }}>{fmtDay(r.from)} – {fmtDay(r.to)}</Small>
        </View>
        <Button kind="ghost" title="›" disabled={off >= 0} onPress={() => setOff(o => Math.min(0, o + 1))} />
      </Row>

      {r.notes.length > 0 && (
        <View style={{ backgroundColor: C.plum, borderRadius: 14, padding: 12, marginTop: 12 }}>
          {r.notes.map((n, i) => <Text key={i} style={{ color: '#fff', fontSize: 14, lineHeight: 20, marginTop: i ? 4 : 0 }}>• {n}</Text>)}
        </View>
      )}

      <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>Training</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        <Num v={r.planned ? `${r.hit}/${r.planned}` : r.sessions} label={r.planned ? 'planned sessions done' : 'sessions'} />
        <Num v={r.minutes ? `${Math.floor(r.minutes / 60)}h ${r.minutes % 60}m` : '0'} label="training time" />
        <Num v={r.load || '–'} label="training load" />
        <Num v={r.volume ? `${(r.volume / 1000).toFixed(1)}t` : '–'} label="lifted (kg × reps)" />
        <Num v={r.prs.length} label="new bests" />
        {r.planned ? <Num v={r.sessions} label="sessions in all" /> : <Num v={r.daysTrained} label="days trained" />}
      </View>
      {types ? <Small style={{ marginTop: 6 }}>{types}</Small> : null}

      <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>Recovery <Text style={{ fontWeight: '400', color: C.mute, fontSize: 13 }}>(weekly average, change on the week before)</Text></Text>
      {[['Readiness', r.rec.ready, r.before.ready, '', true], ['HRV', r.rec.hrv, r.before.hrv, ' ms', true], ['Resting HR', r.rec.rhr, r.before.rhr, ' bpm', false], ['Sleep', r.rec.sleep, r.before.sleep, ' h', true, 1], ['Energy', r.rec.energy, r.before.energy, '', true]].map(([l, a, b, u, hg, dec]) => (
        <Row key={l} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, marginTop: l === 'Readiness' ? 8 : 0 }}>
          <Text style={{ color: C.ink }}>{l}</Text>
          <Change now={a} before={b} unit={u} higherGood={hg} dec={dec} />
        </Row>
      ))}

      <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>Nutrition</Text>
      {r.food.days
        ? <Small style={{ marginTop: 4 }}>{r.food.days} day{r.food.days > 1 ? 's' : ''} logged · average {r.food.kcal} kcal (target {r.food.kcalTarget}) · {r.food.protein} g protein (target {r.food.proteinTarget})</Small>
        : <Small style={{ marginTop: 4 }}>No full days of food logged yet this week (today counts once it’s over). Use the Food tab to track it.</Small>}
      {r.weight != null && <Small style={{ marginTop: 4 }}>Weight: {r1(r.weight)} kg</Small>}
    </Card>
  );
}
