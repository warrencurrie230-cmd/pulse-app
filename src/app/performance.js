// PERFORMANCE: race readiness, fitness forecast, predicted race times, time in zones and your thresholds.
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { addDays, fmtDay, key, parse, today } from '../lib/dates';
import { goalHistory, predictedFinish, racePlan, racePlanRequest } from '../lib/raceplan';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { copy } from '../lib/clipboard';
import { COACH_URL } from '../lib/coachplan';
import { RACES, RACE_GROUPS, bestOf, fitnessForecast, fmtTime, intensitySplit, predictions, raceReadiness, resultPace, zoneTotals } from '../lib/performance';
import { FitnessChart, ZoneBar } from '../components/Performance';
import { Button, C, Card, Field, H2, H3, Row, Small } from '../components/ui';
import { RaceResults, readTime } from '../components/RaceResults';
import { PLACES, PRIORITY, goalGap, goalText, priorityCheck, priorityRequest, upcoming } from '../lib/races';

// Under a predicted time: which of your own results it comes from.
function FromResult({ res, time }) {
  if (!res) return null;
  const r = res.r;
  return (
    <Small style={{ marginTop: 2, marginBottom: 4 }}>
      From your {r.name}: {fmtTime(r.min)} for {r.km} km{r.elev ? `, ${r.elev.toLocaleString()} m climbing` : ''}{res.adj ? `, ${res.adj > 0 ? `${res.adj}% faster` : `${-res.adj}% slower`} for your power now (you averaged ${r.watts} W; about ${res.expectW} W is likely today)` : r.watts && res.expectW ? ' (your power now is about the same)' : ''}. Predicted {fmtTime(time)}.
    </Small>
  );
}

function Chip({ on, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}
const Num = ({ v, label, color = C.ink }) => (
  <View style={{ flex: 1 }}><Text style={{ fontSize: 24, fontWeight: '800', color }}>{v ?? '–'}</Text><Small style={{ fontSize: 12 }}>{label}</Small></View>
);

function RaceEditor({ race, onSave, onCancel, onDelete, first }) {
  const [f, setF] = useState({
    name: race?.name || '', date: race?.date || '', priority: race?.priority || (first ? 'A' : 'B'),
    kind: race?.kind && !RACES[race.kind]?.hidden ? race.kind : race?.kind === 'olympic' ? '5150' : race?.kind === 'half_ironman' ? '70.3' : race?.kind === 'ironman' ? '140.6' : race?.kind || '5150',
    start: race?.start || '', goal: race?.goal?.type || 'none', place: race?.goal?.place || 'Top half', gtime: race?.goal?.time ? fmtTime(race.goal.time) : '',
  });
  const [err, setErr] = useState(null);
  const set = patch => setF(x => ({ ...x, ...patch }));
  const save = () => {
    const d = f.date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(parse(d))) return setErr('Type the date as year-month-day, e.g. 2027-03-14.');
    if (d < today()) return setErr('That date has passed. Pick an upcoming race (add past ones under Your race results).');
    const t = readTime(f.gtime);
    if (f.goal === 'time' && !t) return setErr('Type your goal time as h:mm:ss, e.g. 2:45:00.');
    if (f.gtime.trim() && !t) return setErr('Type the time as h:mm:ss, e.g. 2:45:00.');
    const goal = f.goal === 'none' ? null : { type: f.goal, ...(f.goal === 'place' ? { place: f.place.trim() || 'Top half' } : {}), ...(f.goal !== 'finish' && t ? { time: t } : {}) };
    const st = f.start.trim().replace('.', ':').replace(/^(\d):/, '0$1:');
    if (st && !/^([01]\d|2[0-3]):[0-5]\d$/.test(st)) return setErr('Type the start time like 06:30.');
    onSave({ id: race?.id || Date.now().toString(36), name: f.name.trim(), date: d, kind: f.kind, priority: f.priority, goal, start: st || null });
  };
  return (
    <Card>
      <H3>{race ? 'Edit race' : first ? 'Your next race' : 'Add a race'}</H3>
      <Small style={{ marginTop: 8 }}>Type of race</Small>
      {RACE_GROUPS.map(g => (
        <View key={g} style={{ marginTop: 8 }}>
          <Text style={{ color: C.mute, fontSize: 13, fontWeight: '600' }}>{g}</Text>
          <Row style={{ marginTop: 4 }}>{Object.entries(RACES).filter(([, r]) => r.group === g && !r.hidden).map(([k, r]) => <Chip key={k} label={r.label} on={f.kind === k} onPress={() => set({ kind: k })} />)}</Row>
        </View>
      ))}
      <Field label="Race name (optional)" value={f.name} onChangeText={v => set({ name: v })} placeholder="e.g. ISUZU 5150 Nelson Mandela Bay" style={{ marginTop: 12, minWidth: 0 }} />
      <Field label="Date (year-month-day)" value={f.date} onChangeText={v => set({ date: v })} placeholder={key(addDays(new Date(), 70))} style={{ marginTop: 10, minWidth: 0 }} />
      <Field label="Start time (optional, e.g. 06:30)" value={f.start} onChangeText={v => set({ start: v })} placeholder="06:30" style={{ marginTop: 10, minWidth: 0 }} />
      <Text style={{ color: C.mute, fontSize: 13, fontWeight: '600', marginTop: 12 }}>How important is it?</Text>
      <Row style={{ marginTop: 4 }}>{Object.entries(PRIORITY).map(([k, [l]]) => <Chip key={k} label={`${k}: ${l}`} on={f.priority === k} onPress={() => set({ priority: k })} />)}</Row>
      <Small style={{ marginTop: 4 }}>{PRIORITY[f.priority][1]}.</Small>
      <Text style={{ color: C.mute, fontSize: 13, fontWeight: '600', marginTop: 12 }}>Your goal</Text>
      <Row style={{ marginTop: 4 }}>{[['none', 'No goal yet'], ['finish', 'Finish strong'], ['time', 'A time'], ['place', 'A placing']].map(([k, l]) => <Chip key={k} label={l} on={f.goal === k} onPress={() => set({ goal: k })} />)}</Row>
      {f.goal === 'time' && <Field label="Goal time (h:mm:ss)" value={f.gtime} onChangeText={v => set({ gtime: v })} placeholder="2:45:00" style={{ marginTop: 10, minWidth: 0 }} />}
      {f.goal === 'place' && (<>
        <Row style={{ marginTop: 8 }}>{PLACES.map(p => <Chip key={p} label={p} on={f.place === p} onPress={() => set({ place: p })} />)}</Row>
        <Field label="Or type your own" value={f.place} onChangeText={v => set({ place: v })} placeholder="e.g. Top 100" style={{ marginTop: 10, minWidth: 0 }} />
        <Field label="Time that got that placing last year (h:mm:ss, optional)" value={f.gtime} onChangeText={v => set({ gtime: v })} placeholder="e.g. 2:45:00" style={{ marginTop: 10, minWidth: 0 }} />
        <Small style={{ marginTop: 4 }}>Find it in last year’s results: for the top half, it’s the time of the middle finisher (e.g. number 200 of 400). With it, Pulse compares your predicted time with your goal.</Small>
      </>)}
      {err && <Text style={{ color: C.low, marginTop: 8 }}>{err}</Text>}
      <Row style={{ marginTop: 12 }}>
        <Button title="Save race" onPress={save} />
        {onCancel && <Button kind="ghost" title="Cancel" onPress={onCancel} />}
        {onDelete && <Button kind="ghost" title="Remove race" onPress={onDelete} />}
      </Row>
    </Card>
  );
}

// Your goal against the predicted finish, with the last 12 weeks as a chart.
function GoalChart({ hist, goal, w = 290 }) {
  if (hist.length < 2) return null;
  const H = 110, pad = 16, ts = [...hist.map(h => h.t), goal];
  const lo = Math.min(...ts) * 0.99, hi = Math.max(...ts) * 1.01;
  const X = i => 30 + (i / (hist.length - 1)) * (w - 40), Y = t => pad + ((t - lo) / (hi - lo)) * (H - 2 * pad); // faster (smaller) is lower
  const d = hist.map((h, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(h.t).toFixed(1)}`).join(' ');
  return (
    <Svg width={w} height={H + 14} accessibilityLabel="Predicted finish over the last weeks against your goal">
      <Line x1={30} x2={w - 10} y1={Y(goal)} y2={Y(goal)} stroke={C.go} strokeWidth={2} strokeDasharray="5,4" />
      <SvgText x={w - 10} y={Y(goal) - 4} fontSize={10} fill={C.go} textAnchor="end">goal {fmtTime(goal)}</SvgText>
      <Path d={d} stroke={C.coral} strokeWidth={2.5} fill="none" />
      {hist.map((h, i) => <Circle key={h.k} cx={X(i)} cy={Y(h.t)} r={i === hist.length - 1 ? 4 : 2.5} fill={C.coral} />)}
      <SvgText x={X(hist.length - 1)} y={Math.min(H + 2, Y(hist[hist.length - 1].t) + 16)} fontSize={10} fill={C.ink} textAnchor="end">{fmtTime(hist[hist.length - 1].t)}</SvgText>
      <SvgText x={30} y={H + 12} fontSize={9} fill={C.mute}>{fmtDay(hist[0].k)}</SvgText>
      <SvgText x={w - 10} y={H + 12} fontSize={9} fill={C.mute} textAnchor="end">now</SvgText>
    </Svg>
  );
}

function GoalLine({ race, predicted }) {
  const { metrics, workouts, data } = useData();
  const [cw, setCw] = useState(0);
  const g = goalText(race.goal);
  const hist = useMemo(() => (race.goal?.time ? goalHistory(race, metrics, workouts, data.athlete) : []), [race, metrics, workouts, data.athlete]);
  if (!g) return null;
  const gap = goalGap(race.goal, predicted);
  const first = hist[0], moved = first && predicted ? first.t - predicted : null;
  return (
    <View style={{ marginTop: 10, backgroundColor: C.bg, borderRadius: 12, padding: 10 }} onLayout={e => setCw(e.nativeEvent.layout.width)}>
      <Text style={{ fontWeight: '700', color: C.ink }}>Goal: {g}</Text>
      {gap != null ? (
        <Text style={{ color: gap > 0 ? C.mid : C.go, marginTop: 2, fontWeight: '600' }}>
          {gap > 0 ? `Predicted ${fmtTime(predicted)}: ${fmtTime(gap)} to find (${Math.round((gap / race.goal.time) * 100)}% faster needed).` : `Predicted ${fmtTime(predicted)}: on course, ${fmtTime(-gap)} inside your goal.`}
        </Text>
      ) : race.goal?.type === 'place' && !race.goal.time ? <Small style={{ marginTop: 2 }}>Add the time that got that placing last year (Edit) and Pulse will compare it with your predicted time.</Small>
        : race.goal?.time && !predicted ? <Small style={{ marginTop: 2 }}>Pulse needs recent sessions in each sport of the race to predict your time.</Small> : null}
      {race.goal?.time && hist.length > 1 && cw > 60 && (<>
        <View style={{ marginTop: 8 }}><GoalChart hist={hist} goal={race.goal.time} w={cw - 20} /></View>
        {moved != null && Math.abs(moved) * 60 >= 1 && <Small>{moved > 0 ? `${fmtTime(moved)} faster` : `${fmtTime(-moved)} slower`} than {Math.round((Date.parse(hist[hist.length - 1].k) - Date.parse(first.k)) / (7 * 86400000))} weeks ago. Higher on the chart is faster.</Small>}
      </>)}
    </View>
  );
}

// More than one A race: say what that means and offer to talk it through with the coach.
function PriorityNote({ races }) {
  const { metrics, workouts, data } = useData();
  const [msg, setMsg] = useState(null);
  const t = today(), pc = priorityCheck(races, t);
  if (races.length < 2) return null;
  const ask = async () => {
    const main = data.race, rr = main ? raceReadiness(main, metrics, workouts, data.coachPlan) : null;
    const text = priorityRequest(races, t, r => predictedFinish(r, metrics, workouts, data.athlete), rr ? `${rr.score}/100 (${rr.parts.map(p => `${p.key.toLowerCase()} ${p.score}`).join(', ')})` : '');
    try { await copy(text); setMsg('Copied. Opening Pulse Coach: paste it into the Coach chat.'); setTimeout(() => Linking.openURL(COACH_URL), 900); } catch { setMsg('Couldn’t copy here.'); }
  };
  return (
    <View style={{ marginTop: 10, backgroundColor: pc ? '#fff4ef' : C.bg, borderRadius: 12, padding: 10 }}>
      {pc ? (<>
        <Text style={{ fontWeight: '700', color: C.ink }}>{pc.count} A races</Text>
        <Small style={{ marginTop: 2, color: C.ink }}>You can only properly peak and taper for 2–3 races a year, ideally 8+ weeks apart.{pc.close && pc.close.wk < 8 ? ` ${pc.close.a.name || RACES[pc.close.a.kind].label} and ${pc.close.b.name || RACES[pc.close.b.kind].label} are only ${pc.close.wk} week${pc.close.wk === 1 ? '' : 's'} apart.` : ''} Making some of them B or C means you arrive fresh for the one that matters most, and use the others to practise.</Small>
      </>) : <Small>Not sure which races matter most? Your coach can help you choose.</Small>}
      <Button kind="ghost" title="Talk it through with your coach" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={ask} />
      {msg && <Text style={{ color: C.go, marginTop: 6 }}>{msg}</Text>}
    </View>
  );
}

// Your races, with which one readiness is showing.
function RaceList({ races, shown, onShow, onEdit, onAdd }) {
  const t = today();
  return (
    <View style={{ marginTop: 12 }}>
      {races.map(r => {
        const days = Math.round((parse(r.date) - parse(t)) / 86400000);
        return (
          <Pressable key={r.id} onPress={() => onShow(r.id)} accessibilityRole="button" accessibilityState={{ selected: r.id === shown }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: r.priority === 'A' ? C.coral : r.priority === 'B' ? C.plum : C.line }}>
              <Text style={{ color: r.priority === 'C' ? C.ink : '#fff', fontWeight: '800' }}>{r.priority || 'A'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: r.id === shown ? '800' : '600' }}>{r.name || RACES[r.kind].label}</Text>
              <Small style={{ fontSize: 13 }}>{RACES[r.kind].label} · {fmtDay(r.date)} · {days === 0 ? 'today' : `${days} days`}{goalText(r.goal) ? ` · ${goalText(r.goal)}` : ''}</Small>
            </View>
            <Pressable onPress={() => onEdit(r.id)} hitSlop={8} accessibilityLabel={`Edit ${r.name || RACES[r.kind].label}`}><Text style={{ color: C.coral, fontWeight: '600' }}>Edit</Text></Pressable>
          </Pressable>
        );
      })}
      <Button kind="ghost" title="+ Add another race" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={onAdd} />
      <PriorityNote races={races} />
      {races.length > 1 && <Small style={{ marginTop: 4 }}>Tap a race to see its readiness and plan. Your coach gets all of them.</Small>}
    </View>
  );
}

function RacePlanCard({ race }) {
  const { metrics, workouts, data } = useData();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(null);
  const p = racePlan(race, metrics, workouts, data.athlete);
  if (!p) return null;
  const ask = async () => { try { await copy(racePlanRequest(race, p)); setMsg('Copied. Opening Pulse Coach: paste it into the Coach chat.'); setTimeout(() => Linking.openURL(COACH_URL), 900); } catch { setMsg('Couldn’t copy here.'); } };
  return (
    <>
      <H2>Race-day plan</H2>
      <Card>
        {p.total && <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '700', color: C.ink }}>Expected finish</Text><Text style={{ fontWeight: '800', color: C.ink, fontSize: 18 }}>{fmtTime(p.total)}</Text></Row>}
        <Small style={{ fontSize: 13 }}>Worked out from your sessions up to your last sync{data.lastSync ? ` (${new Date(data.lastSync).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})` : ''}: the best of the last 12 weeks, from intervals.icu and your Strava history.</Small>
        {p.tri && p.total && <Small style={{ fontSize: 13 }}>Includes transitions and a slower run off the bike. Leg clock is the time into that leg when you reach the end of each stretch: set your watch to show the leg (lap) time.</Small>}
        {p.legs.map(l => (
          <View key={l.sport} style={{ marginTop: 12 }}>
            <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '700', color: C.ink }}>{l.sport} {l.km < 1 ? `${Math.round(l.km * 1000)} m` : `${Math.round(l.km * 10) / 10} km`}</Text>{l.time && <Text style={{ color: C.ink, fontWeight: '600' }}>{fmtTime(l.time)}</Text>}</Row>
            {l.basis ? <Small style={{ fontSize: 13 }}>Based on: {l.basis.replace(/^from your /, '')}</Small> : null}
            {l.targets && (
              <View style={{ marginTop: 6, marginBottom: 4, backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={{ flex: 1.3, color: C.mute, fontSize: 12, fontWeight: '600' }}>STRETCH</Text>
                  <Text style={{ flex: 1.4, color: C.mute, fontSize: 12, fontWeight: '600' }}>PACE</Text>
                  <Text style={{ flex: 0.8, color: C.mute, fontSize: 12, fontWeight: '600', textAlign: 'right' }}>LEG CLOCK</Text>
                </Row>
                {l.targets.map(t => (
                  <Row key={t.seg} style={{ justifyContent: 'space-between', paddingVertical: 3, borderTopWidth: 1, borderTopColor: C.line }}>
                    <Text style={{ flex: 1.3, color: C.ink, fontSize: 14 }}>{t.seg}</Text>
                    <Text style={{ flex: 1.4, color: C.ink, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{t.pace}</Text>
                    <Text style={{ flex: 0.8, color: C.ink, fontSize: 14, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{fmtTime(t.at)}</Text>
                  </Row>
                ))}
              </View>
            )}
            {l.lines.map((x, i) => <Text key={i} style={{ color: C.ink, fontSize: 14, lineHeight: 20, marginTop: 2 }}>• {x}</Text>)}
          </View>
        ))}
        {open && (<>
          {[['Fuelling', p.fuel], ['Race week', p.week], ['Kit list', p.kit]].map(([t, list]) => (
            <View key={t} style={{ marginTop: 12 }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>{t}</Text>
              {list.map((x, i) => <Text key={i} style={{ color: C.ink, fontSize: 14, lineHeight: 20, marginTop: 2 }}>• {x}</Text>)}
            </View>
          ))}
        </>)}
        <Row style={{ marginTop: 12 }}>
          <Button kind="ghost" title={open ? 'Hide fuelling, race week and kit' : 'Fuelling, race week and kit'} onPress={() => setOpen(o => !o)} />
          <Button kind="ghost" title="Ask your coach for a full race plan" onPress={ask} />
        </Row>
        {msg && <Text style={{ color: C.go, marginTop: 6 }}>{msg}</Text>}
      </Card>
    </>
  );
}

export default function Performance() {
  const { data, metrics, workouts, saveRace, deleteRace, saveResult, deleteResult } = useData();
  const races = upcoming(data.races || [], today());
  const [shownId, setShownId] = useState(null);
  const race = races.find(r => r.id === shownId) || data.race;
  const [editing, setEditing] = useState(null); // a race id, 'new', or null
  const editRace = editing && editing !== 'new' ? races.find(r => r.id === editing) : null;
  const goalPredicted = race ? predictedFinish(race, metrics, workouts, data.athlete) : null;
  const dayPlan = race ? racePlan(race, metrics, workouts, data.athlete) : null;
  const [span, setSpan] = useState(28);
  const rr = race ? raceReadiness(race, metrics, workouts, data.coachPlan) : null;
  const fc = fitnessForecast(metrics, workouts, data.coachPlan, race?.date);
  const pr = predictions(metrics, workouts);
  const from = key(addDays(new Date(), -span + 1)), to = today();
  // Each sport has its own zones in intervals.icu, so each gets its own section.
  const SECTIONS = [
    ['bike', 'Bike', [['hrZ', 'Heart rate'], ['pwrZ', 'Power']]],
    ['run', 'Run', [['hrZ', 'Heart rate'], ['paceZ', 'Pace']]],
    ['swim', 'Swim', [['paceZ', 'Pace'], ['hrZ', 'Heart rate']]],
  ].map(([sp, label, kinds]) => ({ sp, label, kinds: kinds.map(([f, name]) => ({ f, name, z: zoneTotals(workouts, from, to, f, sp) })) }))
    .map(s => ({ ...s, any: s.kinds.some(k => k.z.all), split: intensitySplit((s.kinds.find(k => k.f === 'hrZ' && k.z.all) || s.kinds.find(k => k.z.all) || {}).z || {}) }));
  const ath = data.athlete || {};
  const latest = workouts.find(w => w.ftp || w.eftp);
  const ftp = ath.bike?.ftp || latest?.ftp;
  const runRows = pr.run.filter(r => r.vo2 || r.recent || r.result), swimRows = pr.swim.filter(r => r.recent || r.result), bikeRows = pr.bike.filter(r => r.recent || r.result);
  const noZones = !workouts.some(w => w.hrZ || w.pwrZ || w.paceZ);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <H2 style={{ marginTop: 0 }}>Race readiness</H2>
      {(!race || editing) ? (
        <RaceEditor key={editing || 'first'} race={editRace} first={!races.length} onSave={r => { saveRace(r); setEditing(null); setShownId(r.id); }} onCancel={race ? () => setEditing(null) : null}
          onDelete={editRace ? () => { deleteRace(editRace.id); setEditing(null); setShownId(null); } : null} />
      ) : rr && (
        <Card>
          <Row style={{ flexWrap: 'nowrap', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <H3>{race.name || rr.R.label}</H3>
              <Small>{race.priority ? `${race.priority} race · ` : ''}{rr.R.label} · {fmtDay(race.date)} · {rr.daysTo === 0 ? 'today!' : `${rr.daysTo} days to go`}</Small>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 40, fontWeight: '800', color: C.ink }}>{rr.score}</Text>
              <Text style={{ color: C[rr.lvl], fontWeight: '700', fontSize: 13 }}>{rr.lvl === 'go' ? 'On track' : rr.lvl === 'mid' ? 'Getting there' : 'Work to do'}</Text>
            </View>
          </Row>
          {rr.parts.map(p => (
            <View key={p.key} style={{ marginTop: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '600', color: C.ink }}>{p.key}</Text><Text style={{ color: C.ink, fontVariant: ['tabular-nums'] }}>{p.score}/100</Text></Row>
              <View style={{ height: 8, backgroundColor: C.line, borderRadius: 4, marginTop: 4 }}><View style={{ height: 8, width: `${p.score}%`, backgroundColor: C.plum, borderRadius: 4 }} /></View>
              <Small style={{ fontSize: 13, marginTop: 2 }}>{p.text}</Small>
            </View>
          ))}
          {rr.legs.some(l => l.time) && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>Predicted race time</Text>
              {rr.legs.map(l => {
                const day = rr.legs.length > 1 ? dayPlan?.legs.find(x => x.sport === l.sport) : null;
                return (
                  <View key={l.sport} style={{ paddingVertical: 4, borderTopWidth: 1, borderTopColor: C.line }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text style={{ color: C.ink }}>{l.sport} {l.label}</Text>
                      <Text style={{ color: C.ink, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{l.time ? `${fmtTime(l.time)}  ·  ${resultPace(l.sport, l.km, l.time)}` : 'not enough data'}</Text>
                    </Row>
                    {day?.time ? <Small style={{ fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] }}>Race day: {fmtTime(day.time)}  ·  {resultPace(l.sport, day.km, day.time)}</Small> : null}
                  </View>
                );
              })}
              {rr.legs.length > 1 && rr.legs.every(l => l.time) && (<>
                <Row style={{ justifyContent: 'space-between', paddingVertical: 4, borderTopWidth: 1, borderTopColor: C.line }}>
                  <Text style={{ color: C.ink, fontWeight: '700' }}>Legs added up</Text>
                  <Text style={{ color: C.ink, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{fmtTime(rr.legs.reduce((a, l) => a + l.time, 0))}</Text>
                </Row>
                {goalPredicted ? (
                  <Row style={{ justifyContent: 'space-between', paddingVertical: 4, borderTopWidth: 1, borderTopColor: C.line }}>
                    <Text style={{ color: C.ink, fontWeight: '700' }}>Race-day estimate</Text>
                    <Text style={{ color: C.go, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{fmtTime(goalPredicted)}</Text>
                  </Row>
                ) : null}
                <Small style={{ fontSize: 13 }}>Times and paces are each leg as if done fresh; the grey line under each is the race-day time and pace to aim for. The race-day estimate adds transitions, a slightly easier swim and bike, and a slower run off the bike: it matches the finish time in the race-day plan.</Small>
              </>)}
              {rr.legs.some(l => !l.time) && <Small style={{ fontSize: 13 }}>A leg needs at least one recent outdoor session of that sport with distance (runs 3 km+, rides 15 km+, swims 400 m+).</Small>}
            </View>
          )}
          <GoalLine race={race} predicted={goalPredicted} />
          <View style={{ marginTop: 12, backgroundColor: C.bg, borderRadius: 12, padding: 10 }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>Biggest gain</Text>
            <Text style={{ color: C.ink, marginTop: 2 }}>{rr.tip}</Text>
          </View>
          <RaceList races={races} shown={race.id} onShow={setShownId} onEdit={setEditing} onAdd={() => setEditing('new')} />
        </Card>
      )}

      {race && rr && !editing && <RacePlanCard race={race} />}

      <H2>Fitness and form</H2>
      <Card>
        {!fc ? <Small>Connect intervals.icu to see your fitness. It comes from your training load.</Small> : (<>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Num v={Math.round(fc.now.ctl)} label="Fitness" />
            <Num v={Math.round(fc.now.atl)} label="Fatigue" />
            <Num v={Math.round(fc.now.tsb)} label="Form" color={fc.now.tsb < -20 ? C.low : fc.now.tsb > 5 ? C.go : C.ink} />
            {rr?.onDay && <Num v={Math.round(rr.onDay.tsb)} label="Form on race day" />}
          </Row>
          <FitnessChart fc={fc} race={race ? { date: race.date, ctl: RACES[race.kind].ctl } : null} />
          <Small style={{ marginTop: 6 }}>Solid line: your fitness from intervals.icu. Dashed: Pulse’s forecast if you follow {data.coachPlan ? 'your coach’s plan' : 'your recent training'}{data.coachPlan ? `, then about ${fc.recent} load a day after it ends` : ''}. Form = fitness − fatigue: around −10 to −30 while building, +5 to +25 to race well.</Small>
        </>)}
      </Card>

      <H2>Predicted race times</H2>
      <Card>
        {!runRows.length && !swimRows.length && !bikeRows.length && <Small>Predictions appear once intervals.icu has some runs, rides or swims with distance, or a VO2 max from your watch.</Small>}
        {runRows.length > 0 && (<>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Text style={{ flex: 1, fontWeight: '700', color: C.ink }}>Run</Text>
            {pr.vo2 && <Text style={{ width: 84, textAlign: 'right', color: C.mute, fontSize: 12 }}>VO2 max {pr.vo2}</Text>}
            <Text style={{ width: 84, textAlign: 'right', color: C.mute, fontSize: 12 }}>Recent runs</Text>
          </Row>
          {runRows.map(r => (
            <Row key={r.label} style={{ flexWrap: 'nowrap', paddingVertical: 5, borderTopWidth: 1, borderTopColor: C.line }}>
              <Text style={{ flex: 1, color: C.ink }}>{r.label}</Text>
              {pr.vo2 && <Text style={{ width: 84, textAlign: 'right', color: C.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{r.vo2 ? fmtTime(r.vo2) : '–'}</Text>}
              <Text style={{ width: 84, textAlign: 'right', color: C.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{r.recent ? fmtTime(r.recent) : '–'}</Text>
            </Row>
          ))}
          {runRows.filter(r => r.res).map(r => <FromResult key={r.label} res={r.res} time={r.result} />)}
        </>)}
        {[['Bike', bikeRows], ['Swim', swimRows]].map(([t, rows]) => rows.length > 0 && (
          <View key={t} style={{ marginTop: 14 }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{t}</Text>
            {rows.map(r => (
              <View key={r.label} style={{ borderTopWidth: 1, borderTopColor: C.line }}>
                <Row style={{ flexWrap: 'nowrap', paddingVertical: 5 }}>
                  <Text style={{ flex: 1, color: C.ink }}>{r.label}{r.res ? <Text style={{ color: C.go, fontWeight: '700' }}>  ★ your result</Text> : ''}</Text>
                  <Text style={{ color: C.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{fmtTime(bestOf(r))}</Text>
                </Row>
                <FromResult res={r.res} time={r.result} />
              </View>
            ))}
          </View>
        ))}
        <Small style={{ marginTop: 10 }}>Estimates for a well-paced race when rested. ★ means it comes from one of your own race results near that distance (most accurate, because it was a real course). Otherwise: “VO2 max” uses your watch’s VO2 max (Daniels’ formula); “recent” scales your best session of the last 12 weeks (Riegel’s formula, flat-ish courses), so it improves as you train and race.</Small>
      </Card>

      <H2>Your race results</H2>
      <Card>
        <RaceResults results={data.results || []} onSave={saveResult} onDelete={deleteResult} workouts={workouts} />
      </Card>

      <H2>Time in zones</H2>
      <Row>
        {[[7, '7 days'], [28, '4 weeks'], [56, '8 weeks']].map(([d, l]) => <Chip key={d} label={l} on={span === d} onPress={() => setSpan(d)} />)}
      </Row>
      {noZones && <Small style={{ marginTop: 10 }}>Zone times arrive with your next intervals.icu sync (Log → Sync now). Sessions need heart rate, power or pace from your watch or bike.</Small>}
      {!noZones && !SECTIONS.some(s => s.any) && <Small style={{ marginTop: 10 }}>No rides, runs or swims with zone data in this period.</Small>}
      {SECTIONS.filter(s => s.any).map(s => (
        <Card key={s.sp} style={{ marginTop: 12 }}>
          <H3>{s.label}</H3>
          {s.kinds.map((k, n) => (
            <View key={k.f} style={{ marginTop: n ? 16 : 8 }}>
              <Text style={{ fontWeight: '700', color: C.ink, marginBottom: 6 }}>{k.name} zones</Text>
              <ZoneBar z={k.z} field={k.f} ftp={ftp} pace={ath[s.sp]?.thresholdPace} />
            </View>
          ))}
          {s.split && <Small style={{ marginTop: 10 }}>{s.split.easy}% easy · {s.split.mid}% moderate · {s.split.hard}% hard. {s.split.note}</Small>}
        </Card>
      ))}

      <H2>Your thresholds</H2>
      <Card>
        <Row style={{ flexWrap: 'nowrap' }}>
          <Num v={ftp} label="FTP (watts)" />
          <Num v={ath.bike?.lthr || ath.run?.lthr} label="Threshold HR" />
          <Num v={ath.run?.maxHr || ath.bike?.maxHr} label="Max HR" />
          <Num v={pr.vo2} label="VO2 max" />
        </Row>
        {latest?.eftp && ftp && Math.abs(latest.eftp - ftp) >= 8 && (
          <Text style={{ color: latest.eftp > ftp ? C.go : C.mid, marginTop: 10 }}>
            intervals.icu estimates your FTP at {Math.round(latest.eftp)} W from recent rides{latest.eftp > ftp ? ': consider updating it, so your zones stay right.' : '.'}
          </Text>
        )}
        <Small style={{ marginTop: 8 }}>Set in intervals.icu → Settings. Your zones are worked out from these, so keep them current (a test every 6–8 weeks).</Small>
      </Card>
    </ScrollView>
  );
}
