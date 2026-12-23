// SESSION REVIEW: how it went, how it felt, and what next. Opens after you finish a session.
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '../../lib/store';
import { readCoachReview, reviewSession, sessionText } from '../../lib/review';
import { COACH_URL, sportOf } from '../../lib/coachplan';
import { summary } from '../../lib/coach';
import { copy, paste } from '../../lib/clipboard';
import { fmtDay } from '../../lib/dates';
import { Button, C, Card, Field, H2, H3, Row, Small, s } from '../../components/ui';
import { ZoneBar } from '../../components/Performance';
import { PlanVsActual } from '../../components/PlanVsActual';
import { bestsIn } from '../../lib/bests';
import { SessionLink } from '../../components/PlanLink';
import { SessionMap } from '../../components/Conditions';
import { conditionsSummary, conditionsText, routeFromTrack } from '../../lib/conditions';
import { LapsCard } from '../../components/Laps';
import { techParts } from '../../lib/laps';
import { SessionCharts } from '../../components/SessionCharts';
import { decoupling } from '../../lib/streams';
import { repTargets } from '../../lib/targets';
import { brickInfo, isOpenWater } from '../../lib/bricks';
import { compareSession, plannedFor } from '../../lib/compliance';

function Sec({ t, children }) {
  return (children && (!Array.isArray(children) || children.length) ? (
    <View style={{ marginTop: 12 }}>
      <Text style={{ fontWeight: '700', color: C.ink }}>{t}</Text>
      {Array.isArray(children) ? children.map((x, i) => <Text key={i} style={{ color: C.ink, fontSize: 15, lineHeight: 21, marginTop: 2 }}>• {x}</Text>) : <Text style={{ color: C.ink, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{children}</Text>}
    </View>
  ) : null);
}

// The coach's analysis, pasted back from Pulse Coach.
function CoachReview({ r }) {
  return (
    <>
      <H2>Coach’s review</H2>
      <Card style={{ borderLeftWidth: 5, borderLeftColor: C.plum }}>
        <Text style={{ fontWeight: '800', fontSize: 18, color: C.ink }}>{r.headline}</Text>
        <Text style={{ color: C.mute, marginTop: 4 }} accessibilityLabel={`Execution ${r.rating} out of 5`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} execution</Text>
        {r.summary ? <Text style={{ color: C.ink, fontSize: 15, lineHeight: 21, marginTop: 8 }}>{r.summary}</Text> : null}
        <Sec t="Breakdown">{r.breakdown}</Sec>
        <Sec t="Against the plan">{r.execution}</Sec>
        <Sec t="Intensity">{r.intensity}</Sec>
        <Sec t="Recovery">{r.recovery}</Sec>
        <Sec t="What went well">{r.wentWell}</Sec>
        <Sec t="Next time">{r.toImprove}</Sec>
        <Sec t="Refuel">{r.fuelling}</Sec>
        <Sec t="Coming up">{r.next}</Sec>
        {r.planChange ? <Text style={{ color: C.ink, fontWeight: '600', marginTop: 12 }}>Suggested plan change: {r.planChange} Your coach uses this at your next check-in.</Text> : null}
      </Card>
    </>
  );
}

const paceMin = m => { const t = Math.round(m * 60); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const MARK = { good: ['✓', C.go], warn: ['!', C.mid], info: ['•', C.mute] };
const FEEL = ['', 'Very easy', 'Easy', 'Easy', 'Steady', 'Steady', 'Moderately hard', 'Hard', 'Very hard', 'Very hard', 'All out'];

export default function Review() {
  const { id } = useLocalSearchParams();
  const { workouts, metrics, data, creds, saveFeel, saveCoachReview, loadLaps, loadStreams, linkSession, loadConditions, setWeather, saveLift } = useData();
  const [box, setBox] = useState(null); // text box when paste isn't allowed
  const w = workouts.find(x => x.id === id);
  const saved = data.feel?.[id] || {};
  const [rpe, setRpe] = useState(saved.rpe ?? w?.rpe ?? null);
  const [note, setNote] = useState(saved.note || '');
  const [msg, setMsg] = useState(null);
  const [shown, setShown] = useState(null);
  const laps = data.laps?.[id];
  useEffect(() => { if (w?.source === 'intervals' && w.type !== 'strength') loadLaps(id, false, w.sport); }, [id, w?.source, w?.type, w?.sport, loadLaps]);
  const streams = data.streams?.[id];
  useEffect(() => { if (w?.source === 'intervals' && w.type !== 'strength') loadStreams(id); }, [id, w?.source, w?.type, loadStreams]);
  const route = streams?.st?.route;
  useEffect(() => { if (w && route?.length) loadConditions(w, route); }, [w, route, loadConditions]);
  if (!w) return <View style={{ padding: 20 }}><Small>That session isn’t in your log any more.</Small></View>;

  const feel = { ...(data.feel || {}), [id]: { rpe, note: note.trim() } };
  const pd = plannedFor(data.coachPlan, w, workouts);
  const cmp = compareSession(pd, w);
  const rv = reviewSession(w, { plan: data.coachPlan, metrics, workouts, feel, pd });
  const reps = repTargets(pd, laps?.list, w, sportOf(w), data.athlete);
  const drift = decoupling(streams?.st, sportOf(w));
  const brick = brickInfo(w, workouts, metrics);
  const save = () => { saveFeel(id, { rpe, note: note.trim() }); setMsg({ ok: true, text: 'Saved. Your coach sees this when you next copy your data.' }); };
  const ask = async () => {
    saveFeel(id, { rpe, note: note.trim() });
    const t = sessionText(w, { plan: data.coachPlan, metrics, workouts, feel, pd, cmp, laps: laps?.list, reps, drift, brick, openWater: isOpenWater(w), niggles: data.niggles, conditions: data.conditions?.[id] && !data.conditions[id].err ? conditionsText(conditionsSummary(data.conditions[id], route)) : null });
    try { await copy(t); setShown(null); setMsg({ ok: true, text: 'Copied. Opening Pulse Coach: go to Session review, tap Paste session, then Review this session.' }); setTimeout(() => Linking.openURL(COACH_URL), 900); }
    catch { setShown(t); setMsg({ ok: false, text: 'Copying isn’t allowed here. Select the text below, copy it, and paste it into Pulse Coach.' }); }
  };

  const cr = data.coachReviews?.[id];
  const addReview = text => {
    const r = readCoachReview(text);
    if (!r) return setMsg({ ok: false, text: 'That isn’t a review from Pulse Coach. In Pulse Coach → Session review, tap Copy review for Pulse, then try again.' });
    if (r.id && r.id !== id && r.date && r.date !== w.date) return setMsg({ ok: false, text: `That review is for a different session (${r.title}, ${fmtDay(r.date)}). Open that session and paste it there.` });
    saveCoachReview(id, r); setBox(null); setMsg({ ok: true, text: 'Coach’s review saved with this session.' });
  };
  const pasteReview = async () => {
    try { const t = await paste(); if (t) return addReview(t); } catch { /* fall through */ }
    setBox('');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Session review' }} />
      <Small>{fmtDay(w.date)}</Small>
      <H3 style={{ fontSize: 22 }}>{w.name}</H3>
      <Small>{summary(w)}</Small>

      {(brick || isOpenWater(w)) && <Text style={{ color: C.plum, fontWeight: '700', marginTop: 6 }}>{brick ? `Brick run: straight off your ${brick.ride.name} (${brick.ride.min} min)` : 'Open-water swim'}</Text>}
      {brick?.slower != null && <Small>{brick.slower > 0 ? `${brick.slower}% slower than your fresh-legs pace for this distance` : `As fast as your fresh-legs pace: excellent`} ({paceMin(brick.pace)} vs {paceMin(brick.freshPace)} /km). Under 5% off the bike is very good; most triathletes lose 5–10%.</Small>}

      {cr && <CoachReview r={cr} />}

      {bestsIn(data.bests, w.id).length > 0 && (
        <Pressable onPress={() => router.push('/bests')} accessibilityRole="button" style={{ backgroundColor: '#fff4d6', borderRadius: 16, padding: 12, marginTop: 12 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>🏆 Personal best{bestsIn(data.bests, w.id).length > 1 ? 's' : ''} in this session</Text>
          {bestsIn(data.bests, w.id).slice(0, 6).map(x => <Small key={x.sp + x.label}>{x.label}: {x.text} ({x.per} best)</Small>)}
        </Pressable>
      )}
      {w.parts?.length > 0 && (
        <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 12 }}>
          <Text style={{ color: C.ink, fontWeight: '700' }}>Includes</Text>
          {w.parts.map(x => (
            <Pressable key={x.id} onPress={() => router.push(`/review/${x.id}`)} accessibilityRole="button" style={{ paddingVertical: 4 }}>
              <Small>{x.name} · {x.min ?? '?'} min{x.km ? ` · ${Math.round(x.km * 10) / 10} km` : ''} ›</Small>
            </Pressable>
          ))}
          <Small>Recorded separately on your watch and linked to this session; its time is included above.</Small>
        </View>
      )}
      <SessionLink w={w} plan={data.coachPlan} pd={pd} workouts={workouts} onLink={linkSession} />
      {cmp && (<><H2>Plan vs actual</H2><PlanVsActual cmp={cmp} w={w} onSaveLift={saveLift} /></>)}


      {streams?.st?.route?.length > 1 && (<>
        <H2>Route and conditions</H2>
        <Card><SessionMap route={streams.st.route} cond={data.conditions?.[id]} busy={!data.conditions?.[id]} onRefresh={() => loadConditions(w, streams.st.route, true)} saved={(data.weather?.routes || []).some(r => r.from === id)} onSaveRoute={() => setWeather({ routes: [...(data.weather?.routes || []).filter(r => r.name !== w.name), routeFromTrack(w, streams.st.route)] })} /></Card>
      </>)}

      {w.source === 'intervals' && w.type !== 'strength' && (streams?.st || !streams) && (<>
        <H2>Through the session</H2>
        <Card>
          {streams?.st?.t ? <SessionCharts st={streams.st} sport={sportOf(w)} /> : streams?.st ? <Small>No heart rate, pace or power through this session.</Small> : <Small>{creds ? 'Getting the session data from intervals.icu…' : 'Connect intervals.icu to see heart rate, pace and power through the session.'}</Small>}
          {drift && (
            <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ fontWeight: '700', color: C.ink }}>Heart-rate drift</Text>
                <Text style={{ fontWeight: '800', color: drift.pct < 5 ? C.go : drift.pct < 8 ? C.mid : C.low }}>{drift.pct}%</Text>
              </Row>
              <Small style={{ marginTop: 2 }}>{drift.verdict} (Heart rate against {drift.basis}, first half vs second half. Most useful on steady sessions.)</Small>
            </View>
          )}
        </Card>
      </>)}

      {techParts(w, sportOf(w)).length > 0 && (<>
        <H2>{sportOf(w) === 'Swim' ? 'Stroke' : 'Cadence'}</H2>
        <Card><Text style={{ color: C.ink, fontSize: 16, fontWeight: '600' }}>{techParts(w, sportOf(w)).join(' · ')}</Text></Card>
      </>)}

      {(w.hrZ || w.pwrZ || w.paceZ || w.np) && (<>
        <H2>Zones</H2>
        <Card>
          {(w.np || w.watts) && <Small style={{ marginBottom: 8 }}>{[w.watts && `avg ${Math.round(w.watts)} W`, w.np && `normalised ${Math.round(w.np)} W`, w.ifac && `intensity ${(w.ifac > 3 ? w.ifac / 100 : w.ifac).toFixed(2)}`, w.ftp && `FTP ${w.ftp} W`, w.maxHr && `max HR ${w.maxHr}`].filter(Boolean).join(' · ')}</Small>}
          {w.hrZ && (<><Text style={{ fontWeight: '700', color: C.ink, marginBottom: 6 }}>Heart rate</Text>
            <ZoneBar compact field="hrZ" z={{ secs: w.hrZ, all: w.hrZ.reduce((a, b) => a + b, 0), n: 1, limits: w.hrZones }} /></>)}
          {w.pwrZ && (<><Text style={{ fontWeight: '700', color: C.ink, marginTop: 12, marginBottom: 6 }}>Power</Text>
            <ZoneBar compact field="pwrZ" z={{ secs: w.pwrZ, all: w.pwrZ.reduce((a, b) => a + b, 0), n: 1, limits: w.pwrZones, ftp: w.ftp }} /></>)}
          {w.paceZ && (<><Text style={{ fontWeight: '700', color: C.ink, marginTop: 12, marginBottom: 6 }}>Pace</Text>
            <ZoneBar compact field="paceZ" z={{ secs: w.paceZ, all: w.paceZ.reduce((a, b) => a + b, 0), n: 1, limits: w.paceZones, thrPace: w.thrPace, sport: sportOf(w) === 'Swim' ? 'swim' : 'run' }} /></>)}
        </Card>
      </>)}

      {w.source === 'intervals' && w.type !== 'strength' && (<>
        <H2>Reps and laps</H2>
        <Card>
          {reps && (
            <View style={{ marginBottom: 14 }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>Reps against their targets</Text>
              <Text style={{ color: reps.total && reps.hit === reps.total && !reps.missing ? C.go : C.ink, marginTop: 2, fontSize: 15 }}>{reps.summary}</Text>
              {reps.rows.map(r => (
                <Row key={r.n} style={{ flexWrap: 'nowrap', paddingVertical: 4, borderTopWidth: 1, borderTopColor: C.line, marginTop: r.n === 1 ? 6 : 0 }}>
                  <Text style={{ width: 22, color: C.mute }}>{r.n}</Text>
                  <Text style={{ flex: 1, color: C.mute, fontSize: 13 }}>{r.target}</Text>
                  <Text style={{ width: 118, textAlign: 'right', color: C.ink, fontWeight: '600', fontSize: 13, fontVariant: ['tabular-nums'] }}>{r.actual}</Text>
                  <Text style={{ width: 24, textAlign: 'right', fontWeight: '800', color: r.status === 'go' ? C.go : r.status === 'missing' ? C.low : r.status ? C.mid : C.mute }} accessibilityLabel={{ go: 'on target', under: 'easier than planned', over: 'harder than planned', missing: 'not done' }[r.status] || 'not compared'}>{{ go: '✓', under: '↓', over: '↑', missing: '✗' }[r.status] || '–'}</Text>
                </Row>
              ))}
              <Small style={{ marginTop: 4, fontSize: 12 }}>✓ on target · ↓ easier than planned · ↑ harder than planned · ✗ not done</Small>
            </View>
          )}
          {laps?.list?.length ? <LapsCard list={laps.list} sport={sportOf(w)} />
            : <Small>{!creds ? 'Connect intervals.icu (Log tab) to see each rep and lap.' : !laps ? 'Getting your laps from intervals.icu…' : laps.err ? `Couldn’t get the laps: ${laps.err}` : 'intervals.icu has no laps or reps for this session. Lap your watch during intervals (or use a structured workout) and they’ll show here.'}</Small>}
          {laps && creds && <Button kind="ghost" title="Refresh laps" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => loadLaps(id, true, w.sport)} />}
        </Card>
      </>)}

      <H2>How did it feel?</H2>
      <Card>
        <Row style={{ gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
            <Pressable key={n} onPress={() => setRpe(n)} accessibilityRole="button" accessibilityLabel={`Effort ${n} of 10, ${FEEL[n]}`} accessibilityState={{ selected: rpe === n }}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: rpe === n ? C.plum : C.bg, borderWidth: 1.5, borderColor: rpe === n ? C.plum : C.line }}>
              <Text style={{ color: rpe === n ? '#fff' : C.ink, fontWeight: '700' }}>{n}</Text>
            </Pressable>
          ))}
        </Row>
        <Small style={{ marginTop: 6 }}>{rpe ? `${rpe}/10: ${FEEL[rpe]}` : '1 = very easy, 10 = all out'}</Small>
        <Field label="Notes (legs, niggles, weather, anything)" value={note} onChangeText={setNote} multiline placeholder="e.g. Strong wind on the way back, left knee a bit sore" style={{ marginTop: 12, minWidth: 0 }} />
        <Button title="Save" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={save} />
      </Card>

      <H2>{rv.title}</H2>
      <Card>
        {rv.points.length === 0 && <Small>Not much to compare yet. Reviews get better as you log more sessions.</Small>}
        {rv.points.map((p, i) => (
          <Row key={i} style={{ flexWrap: 'nowrap', alignItems: 'flex-start', marginBottom: 8 }}>
            <Text style={{ width: 20, color: MARK[p.kind][1], fontWeight: '800' }}>{MARK[p.kind][0]}</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 15, lineHeight: 21 }}>{p.text}</Text>
          </Row>
        ))}
        <View style={{ marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>Next</Text>
          <Text style={{ color: C.ink, marginTop: 4, fontSize: 15, lineHeight: 21 }}>{rv.next}</Text>
        </View>
      </Card>

      <H2>{cr ? 'Coach’s review' : 'Get your coach’s review'}</H2>
      <Card>
        <Small>1. Tap Copy for coach. Pulse copies everything about this session (plan, zones, recovery, how it felt) and opens Pulse Coach.</Small>
        <Small style={{ marginTop: 4 }}>2. In Pulse Coach, open Session review, tap Paste session, then Review this session.</Small>
        <Small style={{ marginTop: 4 }}>3. Tap Copy review for Pulse, come back here and tap Paste coach’s review.</Small>
        <Row style={{ marginTop: 10 }}>
          <Button title={cr ? 'Copy for coach again' : 'Copy for coach'} onPress={ask} />
          <Button kind="ghost" title="Paste coach’s review" onPress={pasteReview} />
        </Row>
        {box != null && (<>
          <Small style={{ marginTop: 10 }}>Your phone didn’t let Pulse read the clipboard. Press and hold in the box, tap Paste, then Save review.</Small>
          <TextInput value={box} onChangeText={setBox} multiline placeholder="Paste here" placeholderTextColor="#a59ca8" accessibilityLabel="Paste coach’s review here" style={[s.input, { minHeight: 70, marginTop: 6 }]} />
          <Button title="Save review" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => addReview(box)} />
        </>)}
        {shown && <Text selectable style={[s.input, { marginTop: 10, paddingVertical: 10, fontSize: 13 }]}>{shown}</Text>}
      </Card>
      {msg && <Text style={{ color: msg.ok ? C.go : C.low, marginTop: 10, fontSize: 15 }} accessibilityLiveRegion="polite">{msg.text}</Text>}
      <Button kind="ghost" title="Done" style={{ marginTop: 16, alignSelf: 'flex-start' }} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </ScrollView>
  );
}
