// A WORKOUT IN PROGRESS: log each set (or your run), then save.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '../../lib/store';
import { workoutById } from '../../lib/coachplan';
import { readiness, suggest } from '../../lib/coach';
import { today } from '../../lib/dates';
import { Button, C, Field, H3, Row, Small, s } from '../../components/ui';
import { alternates, beep, clock, holdSecs, keepAwake, msNow, perSide, restSecs, unlockSound } from '../../lib/timer';
import { HoldScreen, RestBar } from '../../components/WorkoutTimer';

// For a range like "6-8", start the box at the low end; you type what you actually did.
const firstRep = reps => (/^\d+\s*[-–]\s*\d+$/.test(String(reps).trim()) ? String(reps).match(/\d+/)[0] : String(reps));
const num = v => { const x = String(v ?? '').replace(',', '.').trim(); return x === '' || isNaN(+x) ? null : +x; };

export default function Workout() {
  const { id } = useLocalSearchParams();
  const { metrics, workouts, saveWorkout, data } = useData();
  const t = workoutById(id, data.coachPlan);
  const [start] = useState(() => Date.now());
  const build = () => {
    if (!t?.items) return null;
    const cut = readiness(metrics, today())?.lvl === 'low' && t.type === 'strength';
    return t.items.map(([n, sets, reps, w0, tip, rest]) => {
      const sg = suggest(workouts, n, sets, reps, w0);
      const hold = holdSecs(reps);
      return {
        n, hold, alt: !hold && alternates(n, reps, tip), side: !hold && alternates(n, reps, tip) ? null : perSide(n, reps, tip), rest: restSecs(rest, !!hold), why: tip ? `${sg.why} · ${tip}` : sg.why,
        sets: Array.from({ length: cut ? Math.max(1, sets - 1) : sets }, () => ({ w: sg.w ? String(sg.w) : '', r: hold ? String(hold) : firstRep(String(reps).replace(/\s*(each|per|\/)\s*(side|leg|arm)?s?\b.*$/i, '').trim() || reps), done: false })),
      };
    });
  };
  const [ex, setEx] = useState(build);
  // Opened straight from a link, the saved data can arrive a moment after the screen.
  if (!ex && t?.items) setEx(build());
  const [cardio, setCardio] = useState({ min: t ? String(t.min) : '', km: '', hr: '', rpe: '' });
  const [err, setErr] = useState(null);
  // timer: { kind: 'ready' | 'hold' | 'switch' | 'rest', end, total, i, j, paused (seconds left while paused),
  //   side (what a side is called, for holds done one side at a time), part (1 = left, 2 = right), held1 }
  const [timer, setTimer] = useState(null);
  const [now, setNow] = useState(msNow);

  // Keep the screen on while the workout is open.
  useEffect(() => {
    let lock = null, live = true;
    const get = async () => { const l = await keepAwake(); if (live) lock = l; else l?.release?.(); };
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    get();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', vis);
    return () => { live = false; lock?.release?.(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', vis); };
  }, []);

  // The next set not yet done after exercise i, set j.
  const nextAfter = (list, i, j) => {
    for (let a = i; a < list.length; a++) for (let b = a === i ? j + 1 : 0; b < list[a].sets.length; b++) if (!list[a].sets[b].done) return [a, b];
    for (let a = 0; a < list.length; a++) for (let b = 0; b < list[a].sets.length; b++) if (!list[a].sets[b].done && !(a === i && b === j)) return [a, b];
    return null;
  };
  const startRest = (list, i, j) => {
    const nx = nextAfter(list, i, j);
    if (!nx) { setTimer(null); return; }
    const secs = list[i].rest;
    setTimer({ kind: 'rest', end: msNow() + secs * 1000, total: secs, i: nx[0], j: nx[1] });
  };
  // One side done: 5 seconds to switch, then the other side. Both done: the set is saved with the shorter hold.
  const SWITCH = 5;
  const endHold = (tm, held) => {
    if (tm.side && tm.part !== 2) { setTimer({ ...tm, kind: 'switch', part: 2, held1: held, end: msNow() + SWITCH * 1000, total: SWITCH, paused: null }); return; }
    finishHold(tm, tm.side ? Math.min(tm.held1 ?? held, held) : held);
  };
  const finishHold = (tm, held) => {
    const secs = Math.max(1, Math.round(held));
    const list = ex.map((e, a) => a !== tm.i ? e : { ...e, sets: e.sets.map((x, b) => b !== tm.j ? x : { ...x, r: String(secs), done: true }) });
    setEx(list);
    startRest(list, tm.i, tm.j);
  };

  // One clock for every countdown: beeps, and what happens when it reaches zero.
  useEffect(() => {
    let lastBeep = null;
    const id = setInterval(() => {
      const n = msNow();
      setNow(n);
      if (!timer || timer.paused != null) return;
      const left = (timer.end - n) / 1000, sec = Math.ceil(left);
      if (left > 0 && sec <= 3 && sec !== lastBeep) { lastBeep = sec; beep('tick'); }
      if (left > 0) return;
      if (timer.kind === 'ready' || timer.kind === 'switch') { beep('go'); setTimer({ ...timer, kind: 'hold', end: n + timer.hold * 1000, total: timer.hold }); }
      else if (timer.kind === 'hold') { beep('end'); endHold(timer, timer.total); }
      else { beep('go'); setTimer(null); }
    }, 200);
    return () => clearInterval(id);
  });

  if (!t) return <View style={{ padding: 20 }}><Text>Workout not found.</Text></View>;

  const setSet = (i, j, patch) => setEx(list => list.map((e, a) => a !== i ? e : { ...e, sets: e.sets.map((x, b) => b !== j ? x : { ...x, ...patch }) }));

  const finish = () => {
    const w = { id: Date.now().toString(36), t: Date.now(), date: today(), name: t.name, type: t.type, min: Math.max(1, Math.round((Date.now() - start) / 60000)) };
    if (ex) {
      w.sets = ex.flatMap(e => e.sets.filter(x => x.done).map(x => ({ ex: e.n, w: num(x.w) ?? 0, r: num(x.r) ?? x.r })));
      if (!w.sets.length) return setErr('Tick at least one set first.');
    } else Object.assign(w, { min: num(cardio.min) ?? t.min, km: num(cardio.km), hr: num(cardio.hr), rpe: num(cardio.rpe) });
    saveWorkout(w);
    router.replace(`/review/${w.id}`);
  };

  // One leg (or side) of a set: a short switch countdown, then the other; the set is done when both are.
  const SIDE_SWITCH = 10;
  const tickSide = (i, j, x, part) => {
    unlockSound();
    const now2 = { ...x, [part]: !x[part] }, done = !!(now2.L && now2.R);
    const list = ex.map((e, a) => a !== i ? e : { ...e, sets: e.sets.map((y, b) => b !== j ? y : { ...now2, done }) });
    setEx(list);
    if (done) startRest(list, i, j);
    else if (now2[part]) setTimer({ kind: 'rest', switch: part === 'L' ? 'right' : 'left', end: msNow() + SIDE_SWITCH * 1000, total: SIDE_SWITCH, i, j });
    else if (timer?.kind === 'rest') setTimer(null);
  };
  const tick = (i, j, x) => {
    unlockSound();
    const list = ex.map((e, a) => a !== i ? e : { ...e, sets: e.sets.map((y, b) => b !== j ? y : { ...y, done: !x.done }) });
    setEx(list);
    if (!x.done) startRest(list, i, j); else if (timer?.kind === 'rest') setTimer(null);
  };
  const startHold = (i, j, x) => {
    unlockSound();
    const secs = parseInt(x.r, 10) || ex[i].hold;
    setTimer({ kind: 'ready', end: msNow() + 3000, total: 3, hold: secs, i, j, side: ex[i].side, part: 1 });
  };
  const left = timer ? (timer.paused != null ? timer.paused : Math.max(0, (timer.end - now) / 1000)) : 0;
  const nx = timer?.kind === 'rest' && ex ? ex[timer.i] : null;
  const nextLabel = timer?.switch && nx ? `${nx.n}, set ${timer.j + 1} · ${timer.switch} ${nx.side}` : nx ? `${nx.n}, set ${timer.j + 1} of ${nx.sets.length}${nx.hold ? ` · ${nx.sets[timer.j].r} s hold${nx.side ? ` each ${nx.side}` : ''}` : ` · ${nx.sets[timer.j].w ? `${nx.sets[timer.j].w} kg × ` : ''}${nx.sets[timer.j].r}`}` : null;
  const allDone = ex && ex.every(e => e.sets.every(x => x.done));

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: timer?.kind === 'rest' ? 170 : 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t.name }} />
      {ex && <Small style={{ marginBottom: 14 }}>Workout time {clock((now - start) / 1000)} · tick ✓ after each set to start your rest timer.</Small>}
      {ex ? ex.map((e, i) => (
        <View key={e.n + i} style={{ marginBottom: 22 }}>
          <H3>{e.n}</H3>
          <Small>{e.why}</Small>
          <Small>Rest {clock(e.rest)} between sets</Small>
          <Row style={{ marginTop: 8, flexWrap: 'nowrap' }}>
            <Text style={[s.small, { width: 48 }]} /><Text style={[s.small, { flex: 1 }]}>kg</Text><Text style={[s.small, { flex: 1 }]}>{e.hold ? (e.side ? `secs each ${e.side}` : 'seconds') : e.side ? `reps each ${e.side}` : e.alt ? 'reps each side, alternating' : 'reps'}</Text>{e.hold && <View style={{ width: 58 }} />}<View style={{ width: !e.hold && e.side ? 90 : 46 }} />
          </Row>
          {e.sets.map((x, j) => (
            <Row key={j} style={{ marginTop: 8, flexWrap: 'nowrap' }}>
              <Text style={[s.small, { width: 48 }]}>Set {j + 1}</Text>
              <TextInput style={[s.input, { flex: 1, flexBasis: 0, minWidth: 0 }]} value={x.w} onChangeText={v => setSet(i, j, { w: v })} keyboardType="decimal-pad" accessibilityLabel={`${e.n} set ${j + 1} weight`} />
              <TextInput style={[s.input, { flex: 1, flexBasis: 0, minWidth: 0 }]} value={x.r} onChangeText={v => setSet(i, j, { r: v })} keyboardType="number-pad" accessibilityLabel={`${e.n} set ${j + 1} ${e.hold ? 'seconds' : 'reps'}`} />
              {e.hold && (
                <Pressable onPress={() => startHold(i, j, x)} accessibilityRole="button" accessibilityLabel={`Start ${e.n} set ${j + 1} timer`}
                  style={{ width: 58, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.coral }}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>▶ {clock(parseInt(x.r, 10) || e.hold)}</Text>
                </Pressable>
              )}
              {!e.hold && e.side ? ['L', 'R'].map(part => (
                <Pressable key={part} onPress={() => tickSide(i, j, x, part)} accessibilityRole="checkbox" accessibilityState={{ checked: !!x[part] }} accessibilityLabel={`${e.n} set ${j + 1} ${part === 'L' ? 'left' : 'right'} ${e.side} done`}
                  style={{ width: 42, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: x[part] ? C.go : C.line, backgroundColor: x[part] ? C.go : C.card }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: x[part] ? '#fff' : C.mute }}>{part}</Text>
                </Pressable>
              )) : <Pressable onPress={() => tick(i, j, x)} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} accessibilityLabel="Set done"
                style={{ width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: x.done ? C.go : C.line, backgroundColor: x.done ? C.go : C.card }}>
                <Text style={{ fontSize: 20, color: x.done ? '#fff' : C.mute }}>✓</Text>
              </Pressable>}
            </Row>
          ))}
        </View>
      )) : (
        <View style={{ gap: 12 }}>
          <Text style={{ fontSize: 16, color: C.ink }}>{t.target}</Text>
          <Row style={{ alignItems: 'flex-start' }}>
            <Field label="Minutes" value={cardio.min} onChangeText={v => setCardio(c => ({ ...c, min: v }))} keyboardType="number-pad" />
            <Field label="Distance (km)" value={cardio.km} onChangeText={v => setCardio(c => ({ ...c, km: v }))} keyboardType="decimal-pad" />
          </Row>
          <Row style={{ alignItems: 'flex-start' }}>
            <Field label="Avg heart rate" value={cardio.hr} onChangeText={v => setCardio(c => ({ ...c, hr: v }))} keyboardType="number-pad" />
            <Field label="Effort (1–10)" value={cardio.rpe} onChangeText={v => setCardio(c => ({ ...c, rpe: v }))} keyboardType="number-pad" />
          </Row>
          <Small>Recorded it on your watch? It will also arrive from intervals.icu, so you can skip saving here.</Small>
        </View>
      )}
      {allDone && <Text style={{ color: C.go, fontWeight: '700', marginTop: 4 }}>All sets done. Nice work. Tap Finish and save.</Text>}
      {err && <Text style={{ color: C.low, marginTop: 12 }}>{err}</Text>}
      <Button title="Finish and save" style={{ marginTop: 20 }} onPress={finish} />
      <Button kind="ghost" title="Cancel" style={{ marginTop: 10 }} onPress={() => router.back()} />
    </ScrollView>
    {timer?.kind === 'rest' && (
      <RestBar left={left} total={timer.total} next={nextLabel} title={timer.switch ? `Switch to your ${timer.switch} ${ex[timer.i].side}` : 'Rest'}
        onAdd={d => setTimer(tm => ({ ...tm, end: Math.max(msNow() + 1000, tm.end + d * 1000), total: Math.max(5, tm.total + d) }))}
        onSkip={() => setTimer(null)} />
    )}
    {timer && timer.kind !== 'rest' && (
      <HoldScreen timer={timer} left={left} name={ex[timer.i].n} setNo={timer.j + 1} sets={ex[timer.i].sets.length}
        onPause={() => setTimer(tm => (tm.paused != null ? { ...tm, end: msNow() + tm.paused * 1000, paused: null } : { ...tm, paused: Math.max(0, (tm.end - msNow()) / 1000) }))}
        onDone={() => { const l = timer.paused != null ? timer.paused : Math.max(0, (timer.end - msNow()) / 1000); endHold(timer, timer.total - l); }}
        onStop={() => setTimer(null)} />
    )}
    </View>
  );
}
