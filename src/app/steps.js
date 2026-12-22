// STEPS: today against your goal, the last 30 days, streaks, weekly averages and year by year.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useData } from '../lib/store';
import { addDays, fmtDay, key, today } from '../lib/dates';
import { Button, C, Card, Field, H2, Row, Small } from '../components/ui';

const fmt = n => Math.round(n).toLocaleString();

function Bars({ days, goal, w }) {
  const H = 120, max = Math.max(goal * 1.2, ...days.map(d => d.v || 0)), bw = w / days.length;
  const Y = v => H - (v / max) * H;
  return (
    <Svg width={w} height={H + 14} accessibilityLabel="Steps each day for the last 30 days">
      {days.map((d, i) => d.v ? <Rect key={d.k} x={i * bw + 1} y={Y(d.v)} width={Math.max(2, bw - 2)} height={H - Y(d.v)} rx={2} fill={d.v >= goal ? C.go : C.coral} opacity={d.k === today() ? 1 : 0.85} /> : null)}
      <Line x1={0} x2={w} y1={Y(goal)} y2={Y(goal)} stroke={C.ink} strokeWidth={1} strokeDasharray="4,4" />
      <SvgText x={w - 2} y={Y(goal) - 3} fontSize={10} fill={C.ink} textAnchor="end">goal {fmt(goal)}</SvgText>
      <SvgText x={0} y={H + 12} fontSize={9} fill={C.mute}>{fmtDay(days[0].k)}</SvgText>
      <SvgText x={w} y={H + 12} fontSize={9} fill={C.mute} textAnchor="end">today</SvgText>
    </Svg>
  );
}

export default function Steps() {
  const { data, metrics, creds, setStepGoal, loadTotals } = useData();
  const [cw, setCw] = useState(0);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (creds) loadTotals(false, () => setBusy(true)).then(() => setBusy(false)); }, [creds]); // eslint-disable-line react-hooks/exhaustive-deps -- on open, once logged in
  const goal = data.settings?.stepGoal || 10000;
  const t = today();
  const day = k => metrics[k]?.steps || 0;
  const last = n => Array.from({ length: n }, (_, i) => key(addDays(new Date(), i - n + 1))).map(k => ({ k, v: day(k) }));
  const d30 = last(30), d7 = last(7);
  const avg = l => { const xs = l.filter(d => d.v); return xs.length ? xs.reduce((a, d) => a + d.v, 0) / xs.length : 0; };
  let streak = 0;
  for (let i = day(t) >= goal ? 0 : 1; i < 400; i++) { if (day(key(addDays(new Date(), -i))) >= goal) streak++; else break; }
  const known = Object.keys(metrics).filter(k => metrics[k].steps);
  const best = known.reduce((a, k) => (metrics[k].steps > (a ? metrics[a].steps : 0) ? k : a), null);
  const weeks = Array.from({ length: 8 }, (_, i) => { const end = addDays(new Date(), -7 * i); const l = Array.from({ length: 7 }, (_, j) => key(addDays(end, -j))).map(k => ({ k, v: day(k) })); return { from: key(addDays(end, -6)), avg: avg(l), hit: l.filter(d => d.v >= goal).length }; });
  const years = Object.entries(data.totals?.years || {}).filter(([, y]) => y.steps?.days).sort((a, b) => b[0] - a[0]);
  const pct = Math.min(100, Math.round((day(t) / goal) * 100));

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Card>
        <Small>Today</Small>
        <Text style={{ fontSize: 40, fontWeight: '800', color: C.ink }}>{fmt(day(t))}</Text>
        <View style={{ height: 10, backgroundColor: C.line, borderRadius: 5, marginTop: 6 }}><View style={{ height: 10, width: `${pct}%`, backgroundColor: pct >= 100 ? C.go : C.coral, borderRadius: 5 }} /></View>
        <Small style={{ marginTop: 4 }}>{day(t) >= goal ? 'Goal done ✓' : `${fmt(goal - day(t))} to your ${fmt(goal)} goal`}. Steps arrive when your watch syncs to Garmin and intervals.icu, so today’s number can lag.</Small>
      </Card>

      <Row style={{ flexWrap: 'nowrap', marginTop: 12 }}>
        {[['7-day average', fmt(avg(d7))], ['30-day average', fmt(avg(d30))], ['Streak', `${streak} day${streak === 1 ? '' : 's'}`]].map(([l, v]) => (
          <Card key={l} style={{ flex: 1, marginHorizontal: 3, padding: 12 }}><Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{v}</Text><Small style={{ fontSize: 12 }}>{l}</Small></Card>
        ))}
      </Row>

      <H2>Last 30 days</H2>
      <Card>
        <View onLayout={e => setCw(e.nativeEvent.layout.width)}>{cw > 0 && <Bars days={d30} goal={goal} w={cw} />}</View>
        <Small style={{ marginTop: 6 }}>Goal reached on {d30.filter(d => d.v >= goal).length} of the last 30 days. Green bars hit the goal.{best ? ` Best day: ${fmt(metrics[best].steps)} on ${fmtDay(best)}.` : ''}</Small>
      </Card>

      <H2>Week by week</H2>
      <Card>
        {weeks.map(w => (
          <Row key={w.from} style={{ flexWrap: 'nowrap', paddingVertical: 5, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={{ flex: 1, color: C.ink }}>From {fmtDay(w.from)}</Text>
            <Text style={{ width: 90, color: C.ink, fontWeight: '700', textAlign: 'right' }}>{w.avg ? fmt(w.avg) : '–'}</Text>
            <Text style={{ width: 70, color: C.mute, textAlign: 'right' }}>{w.hit}/7 ✓</Text>
          </Row>
        ))}
        <Small style={{ marginTop: 4 }}>Average steps a day, and days the goal was reached.</Small>
      </Card>

      <H2>Year by year</H2>
      <Card>
        {busy && !years.length && <Small>Getting your history from intervals.icu…</Small>}
        {!busy && !years.length && <Small>{creds ? 'No step history in intervals.icu yet.' : 'Connect intervals.icu in Settings to see your step history.'}</Small>}
        {years.length > 0 && (
          <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
            {['Year', 'Total', 'A day', '10k+ days'].map((h, i) => <Text key={h} style={{ flex: i === 0 ? 0.7 : 1, color: C.mute, fontSize: 12, fontWeight: '600' }}>{h}</Text>)}
          </Row>
        )}
        {years.map(([y, v]) => (
          <Row key={y} style={{ flexWrap: 'nowrap', paddingVertical: 5, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={{ flex: 0.7, color: C.ink, fontWeight: '700' }}>{y}</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{(v.steps.total / 1e6).toFixed(2)}m</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{fmt(v.steps.total / v.steps.days)}</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{v.steps.over10k} of {v.steps.days}</Text>
          </Row>
        ))}
        {years.length > 0 && <Small style={{ marginTop: 4 }}>Average over days your watch recorded steps. Best ever: {fmt(Math.max(...years.map(([, v]) => v.steps.best)))}.</Small>}
      </Card>

      <H2>Your goal</H2>
      <Row>{[6000, 8000, 10000, 12000, 15000].map(n => (
        <Pressable key={n} onPress={() => setStepGoal(n)} accessibilityRole="button" accessibilityState={{ selected: goal === n }}
          style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: goal === n ? C.plum : C.bg, borderWidth: 1.5, borderColor: goal === n ? C.plum : C.line }}>
          <Text style={{ color: goal === n ? '#fff' : C.ink, fontWeight: '600' }}>{fmt(n)}</Text>
        </Pressable>
      ))}</Row>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end', marginTop: 8 }}>
        <Field label="Or your own" value={custom} onChangeText={setCustom} keyboardType="number-pad" placeholder="e.g. 9000" style={{ minWidth: 0 }} />
        <Button kind="ghost" title="Set" onPress={() => { const n = +custom; if (n >= 1000 && n <= 50000) { setStepGoal(Math.round(n)); setCustom(''); } }} />
      </Row>
      <Small style={{ marginTop: 6 }}>On training days your sessions count too, so don’t chase steps on a rest day if your legs need the rest.</Small>
    </ScrollView>
  );
}
