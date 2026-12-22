// The weekly report card at the top of Progress, with arrows to go back through earlier weeks.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { weekReport } from '../lib/report';
import { RACES, fmtTime } from '../lib/performance';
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

// The coach's written analysis from the Sunday check-in for this week.
function CoachAnalysis({ c, current }) {
  if (!c) return current ? <Small style={{ marginTop: 12 }}>Your coach’s analysis of the week appears here after your Sunday check-in.</Small> : null;
  return (
    <View style={{ marginTop: 12, borderLeftWidth: 4, borderLeftColor: C.coral, paddingLeft: 12 }}>
      <Text style={{ fontWeight: '800', color: C.ink }}>Coach’s analysis</Text>
      <Small style={{ fontSize: 12 }}>{new Date(c.t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}{c.version ? ` · plan version ${c.version}` : ''}</Small>
      <Text style={{ color: C.ink, fontSize: 15, lineHeight: 21, marginTop: 6 }}>{c.text}</Text>
      {c.changes.length > 0 && (<>
        <Text style={{ fontWeight: '700', color: C.ink, marginTop: 8 }}>What changed for next week</Text>
        {c.changes.map((x, i) => <Text key={i} style={{ color: C.ink, fontSize: 14, lineHeight: 20, marginTop: 2 }}>• {x}</Text>)}
      </>)}
    </View>
  );
}

export function WeeklyReport() {
  const { metrics, workouts, data } = useData();
  const [off, setOff] = useState(0);
  const r = weekReport({ metrics, workouts, plan: data.coachPlan, food: data.food, reviews: data.coachReviews || {}, checkins: data.checkins || [], race: data.race, niggles: data.niggles, athlete: data.athlete }, off);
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

      <CoachAnalysis c={r.coach} current={off === 0} />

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
      {r.match != null && <Row style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, marginTop: 8 }}>
        <Text style={{ color: C.ink }}>Average plan match</Text>
        <Text style={{ color: r.match >= 90 ? C.go : r.match >= 75 ? C.mid : C.low, fontWeight: '800' }}>{r.match}%</Text>
      </Row>}

      {Object.keys(r.bySport).length > 0 && (<>
        <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>By sport</Text>
        {['Swim', 'Bike', 'Run'].filter(sp => r.bySport[sp]).map(sp => { const b = r.bySport[sp]; return (
          <Row key={sp} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={{ color: C.ink }}>{sp} <Text style={{ color: C.mute }}>× {b.n}{sp === 'Swim' && r.openWater ? ` (${r.openWater} open water)` : ''}{sp === 'Run' && r.bricks ? ` (${r.bricks} brick${r.bricks > 1 ? 's' : ''})` : ''}</Text></Text>
            <Text style={{ color: C.ink, fontWeight: '700' }}>{b.km ? (sp === 'Swim' ? `${Math.round(b.km * 1000).toLocaleString()} m` : `${r1(b.km)} km`) + ' · ' : ''}{Math.floor(b.min / 60)}h {Math.round(b.min % 60)}m</Text>
          </Row>); })}
      </>)}

      {r.split && (<>
        <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>Easy vs hard</Text>
        <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', marginTop: 8, gap: 2 }} accessibilityLabel={`Easy ${r.split.easy}%, moderate ${r.split.mid}%, hard ${r.split.hard}%`}>
          {[[r.split.easy, '#84b9f3'], [r.split.mid, '#2370cd'], [r.split.hard, '#0e3d7e']].filter(([v]) => v > 0).map(([v, c], i) => <View key={i} style={{ flex: v, backgroundColor: c }} />)}
        </View>
        <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
          {[['Easy (Z1–2)', r.split.easy, r.split.mins[0], '#84b9f3'], ['Moderate (Z3)', r.split.mid, r.split.mins[1], '#2370cd'], ['Hard (Z4+)', r.split.hard, r.split.mins[2], '#0e3d7e']].map(([l, v, m, c]) => (
            <View key={l}><Text style={{ color: C.ink, fontSize: 13 }}><Text style={{ color: c }}>■</Text> {l}</Text><Text style={{ color: C.ink, fontWeight: '700' }}>{v}% <Text style={{ fontWeight: '400', color: C.mute, fontSize: 13 }}>{m} min</Text></Text></View>
          ))}
        </Row>
        <Small style={{ marginTop: 6 }}>{r.split.note}</Small>
      </>)}

      {(r.preds.length > 0 || r.rr) && (<>
        <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>Race predictions <Text style={{ fontWeight: '400', color: C.mute, fontSize: 13 }}>(change on the week before)</Text></Text>
        {r.rr && (
          <Pressable onPress={() => router.push('/performance')} accessibilityRole="button" style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, marginTop: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ color: C.ink }}>{r.race.name || RACES[r.race.kind].label} readiness</Text>
              <Text style={{ color: r.rr.score >= 75 ? C.go : r.rr.score >= 50 ? C.mid : C.low, fontWeight: '800' }}>{r.rr.score}/100</Text>
            </Row>
            <Small>{fmtDay(r.race.date)} · {r.rr.daysTo} days to go ›</Small>
          </Pressable>
        )}
        {r.goal?.now && (
          <View style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ color: C.ink }}>Goal: {r.goal.text}</Text>
              <Text style={{ color: r.goal.now <= r.goal.time ? C.go : C.ink, fontWeight: '800' }}>{r.goal.now <= r.goal.time ? 'on course' : `${fmtTime(r.goal.now - r.goal.time)} to find`}</Text>
            </Row>
            {r.goal.before && Math.abs(r.goal.before - r.goal.now) * 60 >= 1 && <Small>{r.goal.before > r.goal.now ? `${fmtTime(r.goal.before - r.goal.now)} closer than last week` : `${fmtTime(r.goal.now - r.goal.before)} further than last week`} (predicted {fmtTime(r.goal.now)})</Small>}
          </View>
        )}
        {r.preds.map(x => {
          const d = x.before ? x.before - x.now : 0; // minutes faster
          const show = Math.abs(d) * 60 >= 1;
          return (
            <Row key={x.sport + x.label} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, marginTop: !r.rr && x === r.preds[0] ? 8 : 0 }}>
              <Text style={{ color: C.ink }}>{x.label} {x.sport.toLowerCase()}</Text>
              <Text style={{ color: C.ink, fontWeight: '700' }}>{fmtTime(x.now)}{show ? <Text style={{ color: d > 0 ? C.go : C.low, fontWeight: '600', fontSize: 13 }}>  {d > 0 ? '▲' : '▼'} {fmtTime(Math.abs(d))}</Text> : x.before ? <Text style={{ color: C.mute, fontWeight: '400', fontSize: 13 }}>  no change</Text> : null}</Text>
            </Row>
          );
        })}
        <Small style={{ marginTop: 4 }}>▲ green = faster than last week. From your training and your watch’s VO2max estimate. Tap Performance on Progress for every distance.</Small>
      </>)}

      {r.rated.length > 0 && (<>
        <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14 }}>Coach’s session reviews</Text>
        {r.rated.map(x => (
          <Pressable key={x.id} onPress={() => router.push(`/review/${x.id}`)} accessibilityRole="button" style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={{ color: C.ink }}><Text style={{ color: C.mid }}>{'★'.repeat(x.rating)}{'☆'.repeat(5 - x.rating)}</Text>  {fmtDay(x.date)} · {x.name}</Text>
            <Small>{x.headline} ›</Small>
          </Pressable>
        ))}
      </>)}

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
