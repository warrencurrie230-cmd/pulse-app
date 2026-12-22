// PROGRESS: weekly report, consistency, body weight, lifting volume, records, fitness and fatigue.
import { Pressable, Text, View } from 'react-native';
import { useData } from '../../lib/store';
import { addDays, dow, fmtDay, key } from '../../lib/dates';
import { router } from 'expo-router';
import { Button, C, Card, H2, Row, Screen, Small } from '../../components/ui';
import { WeeklyReport } from '../../components/WeeklyReport';
import { Chart } from '../../components/graphics';
import { RaceCard } from '../../components/Performance';
import { fitnessForecast, raceReadiness } from '../../lib/performance';

const series = (metrics, field, days) => Array.from({ length: days }, (_, i) => { const k = key(addDays(new Date(), i - days + 1)); return { k, v: metrics[k]?.[field] ?? null }; });

function Stat({ v, label }) {
  return <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 18, padding: 12 }}><Text style={{ fontSize: 28, fontWeight: '800', color: C.ink }}>{v}</Text><Small style={{ fontSize: 13 }}>{label}</Small></View>;
}

export default function Progress() {
  const { workouts, metrics, data } = useData();
  const race = data.race && data.race.date >= key(new Date()) ? data.race : null;
  const rr = race ? raceReadiness(race, metrics, workouts, data.coachPlan) : null;
  const fc = fitnessForecast(metrics, workouts, data.coachPlan, race?.date);
  const now = new Date(), wk0 = addDays(now, -dow(now));
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const a = addDays(wk0, -7 * (5 - i)), ka = key(a), kb = key(addDays(a, 7));
    const list = workouts.filter(w => w.date >= ka && w.date < kb);
    return { lbl: i === 5 ? 'This wk' : `${a.getDate()}/${a.getMonth() + 1}`, n: list.length, vol: list.reduce((s, w) => s + (w.sets || []).reduce((t, x) => t + (+x.w || 0) * (+x.r || 0), 0), 0) };
  });
  let streak = 0;
  for (let i = 5; i >= 0; i--) { if (weeks[i].n >= 3) streak++; else if (i < 5) break; }
  const maxV = Math.max(1, ...weeks.map(w => w.vol));
  const pr = {};
  workouts.forEach(w => (w.sets || []).forEach(s => { if (!+s.w) return; const p = pr[s.ex]; if (!p || +s.w > p.w || (+s.w === p.w && +s.r > p.r)) pr[s.ex] = { w: +s.w, r: s.r, d: w.date }; }));
  const k30 = key(addDays(now, -30));
  const latest = Object.keys(metrics).sort().reverse().find(d => metrics[d].ctl != null);
  const lm = latest && metrics[latest];

  return (
    <Screen title="Progress">
      <H2 style={{ marginTop: 8 }}>Performance</H2>
      <RaceCard rr={rr} race={race} />
      <Pressable onPress={() => router.push('/performance')} accessibilityRole="button" style={{ backgroundColor: C.plum, borderRadius: 18, padding: 16, marginTop: 10 }}>
        <Row style={{ flexWrap: 'nowrap' }}>
          {[['Fitness', fc?.now.ctl], ['Fatigue', fc?.now.atl], ['Form', fc?.now.tsb]].map(([l, v]) => (
            <View key={l} style={{ flex: 1 }}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{v != null ? Math.round(v) : '–'}</Text><Text style={{ color: '#fff', opacity: 0.8, fontSize: 13 }}>{l}</Text></View>
          ))}
        </Row>
        <Text style={{ color: '#fff', marginTop: 10, fontWeight: '600' }}>Zones, predicted race times and fitness forecast ›</Text>
      </Pressable>

      <Row style={{ marginTop: 10, gap: 8 }}>
        {[['/bests', '🏆 Personal bests', 'Watts, run and swim times'], ['/season', '📅 Season', 'Races and training phases'], ['/transitions', '⏱ Transitions', 'Practise T1 and T2'], ['/gear', '👟 Shoes and bike', 'Km and replacing'], ['/steps', '🚶 Steps', 'Daily, weekly, yearly']].map(([to, t, sub]) => (
          <Pressable key={to} onPress={() => router.push(to)} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, flexBasis: '48%', flexGrow: 1 }}>
            <Text style={{ color: C.ink, fontWeight: '700' }}>{t} ›</Text>
            <Small style={{ fontSize: 12 }}>{sub}</Small>
          </Pressable>
        ))}
      </Row>

      <Pressable onPress={() => router.push('/totals')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, marginTop: 10 }}>
        <Text style={{ color: C.ink, fontWeight: '700' }}>Distance and time ›</Text>
        <Small>Swim, bike and run totals with average pace and speed: all time and year by year.</Small>
      </Pressable>

      <Pressable onPress={() => router.push('/trends')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, marginTop: 10 }}>
        <Text style={{ color: C.ink, fontWeight: '700' }}>Long-term progress ›</Text>
        <Small>Fitness, VO2 max, FTP, threshold pace, predicted times, weight and hours over 3–12 months.</Small>
      </Pressable>

      <H2>Weekly report</H2>
      <WeeklyReport />
      <Button kind="ghost" title="See every activity in Log" style={{ marginTop: 10 }} onPress={() => router.push('/log')} />

      <H2>Consistency</H2>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'stretch' }}>
        <Stat v={streak} label="weeks in a row with 3+ sessions" />
        <Stat v={workouts.filter(w => w.date >= k30).length} label="sessions in 30 days" />
        <Stat v={weeks[5].n} label="sessions this week" />
      </Row>

      {lm && (<>
        <H2>Fitness and fatigue</H2>
        <Card>
          <Row style={{ flexWrap: 'nowrap' }}>
            {[['Fitness', lm.ctl], ['Fatigue', lm.atl], ['Form', Math.round((lm.ctl - lm.atl) * 10) / 10]].map(([l, v]) => (
              <View key={l} style={{ flex: 1 }}><Small>{l}</Small><Text style={{ fontSize: 24, fontWeight: '800', color: l === 'Form' ? (v < -20 ? C.low : C.go) : C.ink }}>{v}</Text></View>))}
          </Row>
          <Small style={{ marginTop: 8 }}>From intervals.icu. Form below −20 means you’re carrying a lot of fatigue.</Small>
          <Chart data={series(metrics, 'ctl', 56)} color={C.plum} />
        </Card>
      </>)}

      <H2>Body weight</H2>
      <Card><Chart data={series(metrics, 'weight', 28)} unit=" kg" /></Card>

      <H2>Weekly strength volume</H2>
      <Card>
        <View style={{ flexDirection: 'row', gap: 8, height: 150, alignItems: 'flex-end' }}>
          {weeks.map((w, i) => (
            <View key={i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
              <Small style={{ fontSize: 12 }}>{w.vol ? (w.vol / 1000).toFixed(1) + 't' : ''}</Small>
              <View style={{ width: '100%', height: `${(w.vol / maxV) * 80}%`, minHeight: 3, backgroundColor: i === 5 ? C.plum : C.coral, borderRadius: 6 }} />
              <Small style={{ fontSize: 12 }}>{w.lbl}</Small>
            </View>
          ))}
        </View>
        <Small style={{ marginTop: 8 }}>Weight × reps added up across all lifts. Steady growth is progressive overload.</Small>
      </Card>

      <H2>Personal records</H2>
      <Card>
        {Object.keys(pr).length === 0 && <Small>Lift something to set your first record.</Small>}
        {Object.entries(pr).sort().map(([n, p], i) => (
          <Row key={n} style={{ justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <View><Text style={{ color: C.ink, fontWeight: '600' }}>{n}</Text><Small style={{ fontSize: 13 }}>{fmtDay(p.d)}</Small></View>
            <Text style={{ color: C.ink }}><Text style={{ fontWeight: '800' }}>{p.w} kg</Text> × {p.r}</Text>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
