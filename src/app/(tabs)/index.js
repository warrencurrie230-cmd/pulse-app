// TODAY: readiness, today's numbers, today's session and daily habits.
import { AfterRace, RaceWeek } from '../../components/RaceWeek';
import { GearAlert } from '../../components/GearAlert';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { useData } from '../../lib/store';
import { readiness, baseline } from '../../lib/coach';
import { COACH_URL, checkinDue, coachExport, sessionFor, todaysNutrition } from '../../lib/coachplan';
import { copy } from '../../lib/clipboard';
import { addDays, key, today } from '../../lib/dates';
import { Bar, Button, C, Card, H2, Row, Screen, Small } from '../../components/ui';
import { waterMl } from '../../lib/nutrition';
import { Icon, Ring } from '../../components/graphics';
import { WorkoutCard, coachNote } from '../../components/WorkoutCard';
import { TodayWeather } from '../../components/Weather';
import { RaceCard } from '../../components/Performance';
import { raceReadiness } from '../../lib/performance';
import { recoveryText, recoveryTime } from '../../lib/recovery';
import { backupDue } from '../../lib/backup';
import { sessionFuel } from '../../lib/raceplan';
import { currentNiggles, niggleAlert } from '../../lib/niggles';
import { NiggleAlertCard } from '../../components/Niggles';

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

// A reminder to send your training to the coach so it can update the plan.
function CheckinCard({ why }) {
  const { metrics, workouts, data } = useData();
  const [done, setDone] = useState(null);
  const send = async () => {
    try { await copy(coachExport(metrics, workouts, data.coachPlan, 56, data.food, data.feel, data.race, { reviews: data.coachReviews, laps: data.laps, niggles: data.niggles, moves: data.moves, glucose: data.glucose, bests: data.bests, totals: data.totals, strava: data.strava, paceFrom: data.paceFrom })); setDone('Copied. Opening Pulse Coach: go to Check-in and tap Paste.'); setTimeout(() => Linking.openURL(COACH_URL), 900); }
    catch { router.push('/coach'); }
  };
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, marginTop: 12, borderLeftWidth: 5, borderLeftColor: C.coral }}>
      <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>Time to check in with your coach</Text>
      <Small style={{ marginTop: 4 }}>{why}</Small>
      <Row style={{ marginTop: 12 }}>
        <Button title="Copy my data and open coach" onPress={send} />
      </Row>
      {done && <Text style={{ color: C.go, marginTop: 8, fontSize: 14 }}>{done}</Text>}
    </View>
  );
}

// Today's eating targets from the coach's plan.
function Nutrition({ f }) {
  const macros = [['kcal', f.kcal, ''], ['Protein', f.protein, 'g'], ['Carbs', f.carbs, 'g'], ['Fat', f.fat, 'g']];
  return (
    <>
      <H2>Nutrition</H2>
      <Card>
        <Small>{f.training ? 'Training day targets' : 'Rest day targets'}</Small>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {macros.map(([l, v, u]) => (
            <View key={l} style={{ flex: 1, backgroundColor: C.bg, borderRadius: 14, paddingVertical: 8, alignItems: 'center' }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{v ?? '–'}{v != null && u ? <Text style={{ fontSize: 13 }}>{u}</Text> : null}</Text>
              <Text style={{ fontSize: 12, color: C.mute }}>{l}</Text>
            </View>
          ))}
        </View>
        {f.water ? <Small style={{ marginTop: 10 }}>Water: about {f.water} litres</Small> : null}
        {f.meals.map(m => (
          <View key={m.name} style={{ marginTop: 10 }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{m.name}</Text>
            {m.ideas.slice(0, 3).map((i, n) => <Small key={n}>• {i}</Small>)}
          </View>
        ))}
        {f.avoid.length > 0 && <Text style={{ color: C.low, fontSize: 14, marginTop: 10 }}>Avoid: {f.avoid.join(', ')}</Text>}
        {f.notes ? <Small style={{ marginTop: 8 }}>{f.notes}</Small> : null}
        <Button kind="ghost" title="Log food" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => router.push('/food')} />
      </Card>
    </>
  );
}

export default function Today() {
  const { metrics, workouts, data, creds, sync, addWater } = useData();
  const k = today(), r = readiness(metrics, k), m = metrics[k] || {};
  const sess = sessionFor(data, k);
  const [nowT] = useState(() => Date.now());
  const rec = recoveryTime(metrics, workouts, nowT);
  const due = checkinDue(data.coachPlan, k);
  const sore = niggleAlert(data.niggles, k), aches = currentNiggles(data.niggles, k, 3);
  // On a less-than-great day, show the coach's own rules for adjusting.
  const rules = sess.coach && sess.t && r && r.lvl !== 'go' ? data.coachPlan.rules : [];
  const food = sess.coach ? todaysNutrition(data.coachPlan, k) : null;
  // Goals come from your coach's plan when you have one (in litres), otherwise 2 litres.
  const waterGoal = Math.round((food?.water || 2) * 1000);
  // Calories come from the Food tab when you've logged food today.
  const eaten = (data.food[k] || []).reduce((a, e) => a + (+e.kcal || 0), 0);
  const habits = [['Water', waterMl(m), waterGoal, 'ml'], ['Steps', m.steps || 0, data.settings?.stepGoal || 10000, ''], ['Calories', Math.round(eaten || m.kcal || 0), food?.kcal || 2400, 'kcal']];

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
          <Text style={{ color: '#fff', fontSize: 14, marginTop: 8, fontWeight: '700' }}>⏱ Recovery: {recoveryText(rec)}</Text>
          {rec.hours > 0 && <Text style={{ color: '#fff', opacity: 0.8, fontSize: 13, marginTop: 2 }}>Mostly from {rec.from.name}{rec.why.length ? `; adjusted for ${rec.why.join(', ')}` : ''}. Easy sessions are fine while recovering; save hard ones for after.</Text>}
          <Button title={metrics[k] ? 'Edit check-in' : 'Check in'} style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => router.push('/checkin')} />
        </View>
      </View>

      <NiggleAlertCard alert={sore} onPress={() => router.push('/checkin')} />
      {!sore && aches.length > 0 && (
        <Pressable onPress={() => router.push('/checkin')} style={{ marginTop: 10 }}><Small>Niggles: {aches.map(n => `${n.part} ${n.pain}/10`).join(' · ')}. Tap to update.</Small></Pressable>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
        <Tile label="HRV" v={m.hrv} unit="ms" base={r?.bh} higherGood />
        <Tile label="Resting HR" v={m.rhr} unit="bpm" base={r?.br} />
        <Tile label="Sleep" v={m.sleep} unit="h" base={baseline(metrics, 'sleep', k)} higherGood dec={1} />
        <Tile label={m.bbEst ? 'Energy (estimate)' : m.bb != null ? 'Body battery' : 'Energy'} v={m.bb} unit="/100" base={baseline(metrics, 'bb', k)} higherGood />
      </View>

      {due && <CheckinCard why={due} />}
      {backupDue(data) && (
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 12 }}>
          <Text style={{ color: C.ink, fontWeight: '700' }}>Back up your data</Text>
          <Small>{backupDue(data)} Tap Back up now, then choose Google Drive ›</Small>
        </Pressable>
      )}
      <RaceWeek race={data.race} today={k} />
      <GearAlert />
      <AfterRace races={data.races} today={k} />
      {data.race && data.race.date >= k && <RaceCard race={data.race} rr={raceReadiness(data.race, metrics, workouts, data.coachPlan)} />}
      {(() => {
        // Your latest session from today or yesterday that you haven't reviewed yet.
        const last = workouts.find(w => w.date >= key(addDays(new Date(), -1)) && !data.feel?.[w.id]);
        return last ? (
          <Pressable onPress={() => router.push(`/review/${last.id}`)} accessibilityRole="button"
            style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, marginTop: 12, borderLeftWidth: 5, borderLeftColor: C.go }}>
            <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>How did {last.name} go?</Text>
            <Small style={{ marginTop: 4 }}>Rate how it felt and see your review ›</Small>
          </Pressable>
        ) : null;
      })()}

      <H2>{sess.list.length > 1 ? `Today’s sessions (${sess.list.length})` : 'Today’s session'}</H2>
      {!sess.list.length && <WorkoutCard id={null} t={null} r={r} k={k} workouts={workouts} note={coachNote(sess)} />}
      {sess.list.map((s, i) => (
        <View key={s.id} style={{ marginTop: i ? 12 : 0 }}>
          {sess.list.length > 1 && <Text style={{ fontWeight: '800', color: C.mute, marginBottom: 6 }}>{s.day?.when || `Session ${i + 1}`}</Text>}
          <WorkoutCard id={s.id} t={s.t} r={r} k={k} workouts={workouts} note={coachNote(s)} />
          {sessionFuel(s.day) && <Small style={{ marginTop: 8 }}>{sessionFuel(s.day)}</Small>}
        </View>
      ))}
      <TodayWeather sess={sess.list.find(s => ['run', 'bike', 'swim'].includes(s.day?.type)) || sess} />
      {rules.length > 0 && (
        <View style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 10 }}>
          <Text style={{ fontWeight: '700', color: C[r.lvl] }}>Your coach’s rules for a day like today</Text>
          {rules.map((x, i) => <Small key={i} style={{ marginTop: 4 }}>• {x}</Small>)}
        </View>
      )}
      {!data.coachPlan && (
        <Pressable onPress={() => router.push('/coach')} style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 10 }}>
          <Small>Want a plan built around your goals? Open Coach to get one from Pulse Coach.</Small>
        </Pressable>
      )}

      {food && <Nutrition f={food} />}

      <H2>Daily habits</H2>
      <Card>
        {habits.map(([n, v, g, u]) => (
          <Pressable key={n} disabled={n !== 'Steps'} onPress={() => router.push('/steps')} accessibilityRole={n === 'Steps' ? 'button' : undefined} style={{ marginBottom: 14 }}>
            <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '600', color: C.ink }}>{n}{n === 'Steps' ? ' ›' : ''}</Text><Small>{v.toLocaleString()} / {g.toLocaleString()} {u}</Small></Row>
            <Bar value={v} goal={g} />
          </Pressable>
        ))}
        <Row><Button kind="dark" title="+250 ml water" onPress={() => addWater(k, 250)} /><Button kind="dark" title="+500 ml" onPress={() => addWater(k, 500)} /><Button kind="ghost" title="Update" onPress={() => router.push('/checkin')} /></Row>
      </Card>
    </Screen>
  );
}
