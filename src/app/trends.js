// LONG-TERM PROGRESS: how your fitness, thresholds, predicted times, weight and training hours have moved.
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Stack } from 'expo-router';
import { useData } from '../lib/store';
import { weeklyTrends } from '../lib/trends';
import { fmtTime } from '../lib/performance';
import { fmtDay } from '../lib/dates';
import { HoursChart, Trend } from '../components/Trend';
import { Button, C, Card, H2, Row, Small } from '../components/ui';
import { Chip } from '../components/Weather';

const mmss = t => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

export default function Trends() {
  const { metrics, workouts, data, creds, loadHistory } = useData();
  const [weeks, setWeeks] = useState(26);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const t = weeklyTrends(metrics, workouts, data.athlete, weeks);
  const W = t.weeks;
  const more = async () => { setBusy(true); const r = await loadHistory(); setBusy(false); setMsg(r.ok ? { text: `Loaded a year of history (${r.activities} activities).` } : { bad: true, text: r.error }); };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: 'Long-term progress' }} />
      <Row>{[[13, '3 months'], [26, '6 months'], [52, '12 months']].map(([n, l]) => <Chip key={n} label={l} on={weeks === n} onPress={() => setWeeks(n)} />)}</Row>
      {!data.historyFrom && (
        <Card style={{ marginTop: 12 }}>
          <Small>Pulse normally keeps 8 weeks of sessions. Load a full year from intervals.icu to see your long-term trends.</Small>
          <Button title={busy ? 'Loading…' : 'Load a year of history'} disabled={busy || !creds} style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={more} />
          {!creds && <Small style={{ marginTop: 6 }}>Connect intervals.icu in Settings first.</Small>}
        </Card>
      )}
      {msg && <Text style={{ color: msg.bad ? C.low : C.go, marginTop: 8 }}>{msg.text}</Text>}

      <H2>Fitness and thresholds</H2>
      <Card>
        <Trend title="Fitness (CTL)" weeks={W} f="ctl" fmt={v => Math.round(v)} />
        <Trend title="VO2 max (watch)" weeks={W} f="vo2" fmt={v => Math.round(v)} />
        <Trend title="Bike FTP" weeks={W} f="ftp" fmt={v => Math.round(v)} unit=" W" />
        <Trend title="Run threshold pace" weeks={W} f="thr" fmt={v => mmss(1000 / v)} unit=" /km" />
        <Trend title="Weight" weeks={W} f="weight" fmt={v => (Math.round(v * 10) / 10).toString()} unit=" kg" lowerIsBetter />
        <Small style={{ marginTop: 6 }}>Up is better on every chart. Weight is drawn with lighter at the top, as losing weight is one of your goals.</Small>
      </Card>

      <H2>Predicted times</H2>
      <Card>
        <Trend title="5 km run" weeks={W} f="run5" fmt={fmtTime} lowerIsBetter />
        <Trend title="40 km ride" weeks={W} f="bike40" fmt={fmtTime} lowerIsBetter />
        <Trend title="1.5 km swim" weeks={W} f="swim15" fmt={fmtTime} lowerIsBetter />
        <Small style={{ marginTop: 6 }}>Faster times are drawn higher. Each week uses your training from the 12 weeks before it.</Small>
      </Card>

      <H2>Training hours per week</H2>
      <Card>
        <HoursChart weeks={W} />
        <Small style={{ marginTop: 8 }}>Average {(W.reduce((a, x) => a + x.total, 0) / W.length).toFixed(1)} h a week. Biggest week: {t.bests.week.total.toFixed(1)} h (week of {fmtDay(t.bests.week.from)}).</Small>
      </Card>

      <H2>Longest sessions</H2>
      <Card>
        {['Swim', 'Bike', 'Run'].map(sp => t.bests[sp] && (
          <Row key={sp} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: sp === 'Swim' ? 0 : 1, borderTopColor: C.line }}>
            <Text style={{ color: C.ink }}>{sp}</Text>
            <Text style={{ color: C.ink, fontWeight: '700' }}>{sp === 'Swim' ? `${Math.round(t.bests[sp].km * 1000)} m` : `${t.bests[sp].km} km`} · {fmtDay(t.bests[sp].date)}</Text>
          </Row>
        ))}
        {!t.bests.Swim && !t.bests.Bike && !t.bests.Run && <Small>No swims, rides or runs with distance in this period.</Small>}
      </Card>
    </ScrollView>
  );
}
