// SESSION REVIEW: how it went, how it felt, and what next. Opens after you finish a session.
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '../../lib/store';
import { readCoachReview, reviewSession, sessionText } from '../../lib/review';
import { COACH_URL, sportOf } from '../../lib/coachplan';
import { copy, paste } from '../../lib/clipboard';
import { fmtDay } from '../../lib/dates';
import { Button, C, Card, Field, H2, Row, Small, s } from '../../components/ui';
import { ZoneBar } from '../../components/Performance';
import { PlanVsActual } from '../../components/PlanVsActual';
import { bestsIn } from '../../lib/bests';
import { buildReport, watchSets } from '../../lib/sessionreport';
import { printReport, shareReport } from '../../lib/sharereport';
import { SessionReport } from '../../components/SessionReport';
import { MergeLink, SessionLink } from '../../components/PlanLink';
import { SessionMap } from '../../components/Conditions';
import { conditionsSummary, conditionsText, routeFromTrack } from '../../lib/conditions';
import { LapsCard } from '../../components/Laps';
import { techParts } from '../../lib/laps';
import { SessionCharts } from '../../components/SessionCharts';
import { decoupling } from '../../lib/streams';
import { repTargets } from '../../lib/targets';
import { brickInfo, isOpenWater } from '../../lib/bricks';
import { compareSession, plannedFor } from '../../lib/compliance';
import { wDist } from '../../lib/distance';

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

const FEEL = ['', 'Very easy', 'Easy', 'Easy', 'Steady', 'Steady', 'Moderately hard', 'Hard', 'Very hard', 'Very hard', 'All out'];

// Fill the lines (heart rate, speed, power, cadence) one recording lacks from the other, stretched to fit its length.
function combineStreams(mine, theirs) {
  if (!theirs?.st?.t?.length) return mine;
  if (!mine?.st?.t?.length) return theirs;
  const has = (st, k) => Array.isArray(st[k]) && st[k].some(v => v != null);
  const st = { ...mine.st }, n = st.t.length, m = theirs.st.t.length;
  for (const k of ['hr', 'v', 'w', 'cad']) if (!has(st, k) && has(theirs.st, k)) st[k] = st.t.map((_, i) => theirs.st[k][Math.round((i / Math.max(1, n - 1)) * (m - 1))] ?? null);
  return { ...mine, st };
}

export default function Review() {
  const { id, merge } = useLocalSearchParams();
  const { workouts, metrics, data, creds, saveFeel, saveCoachReview, loadLaps, loadStreams, linkSession, loadConditions, setWeather, saveLift, gconn, loadGarminActivity, mergeSessions, unmerge } = useData();
  const [box, setBox] = useState(null); // text box when paste isn't allowed
  const w = workouts.find(x => x.id === id);
  const saved = data.feel?.[id] || {};
  const [rpe, setRpe] = useState(saved.rpe ?? w?.rpe ?? null);
  const [note, setNote] = useState(saved.note || '');
  const [msg, setMsg] = useState(null);
  const [shown, setShown] = useState(null);
  const laps = data.laps?.[id];
  useEffect(() => { if (w?.source === 'intervals' && w.type !== 'strength') loadLaps(id, false, w.sport); }, [id, w?.source, w?.type, w?.sport, loadLaps]);
  // A merged session (e.g. MyWhoosh + your watch): lines one copy is missing, like heart rate, come from the other.
  const otherId = w?.merged?.find(m => m.source === 'intervals')?.id;
  const streams = combineStreams(data.streams?.[id], otherId ? data.streams?.[otherId] : null);
  useEffect(() => { if (w?.source === 'intervals' && w.type !== 'strength') loadStreams(id); }, [id, w?.source, w?.type, loadStreams]);
  useEffect(() => { if (otherId) loadStreams(otherId); }, [otherId, loadStreams]);
  const route = streams?.st?.route;
  useEffect(() => { if (w && route?.length) loadConditions(w, route); }, [w, route, loadConditions]);
  useEffect(() => { if (w && gconn && (w.type === 'strength' || w.sets?.length)) loadGarminActivity(w); }, [w, gconn, loadGarminActivity]);
  const into = String(data.links?.[id] || '').startsWith('merge:') ? data.links[id].slice(6) : null; // merged into another session
  if (!w && into && workouts.some(x => x.id === into)) return <Redirect href={`/review/${into}`} />;
  if (!w) return <View style={{ padding: 20 }}><Small>That session isn’t in your log any more.</Small></View>;

  const feel = { ...(data.feel || {}), [id]: { rpe, note: note.trim() } };
  const pd = plannedFor(data.coachPlan, w, workouts);
  const cmp = compareSession(pd, w);
  const rv = reviewSession(w, { plan: data.coachPlan, metrics, workouts, feel, pd });
  const reps = repTargets(pd, laps?.list, w, sportOf(w), data.athlete);
  const drift = decoupling(streams?.st, sportOf(w));
  const brick = brickInfo(w, workouts, metrics);
  const garmin = data.gact?.[id]?.none ? null : data.gact?.[id];
  const condNow = data.conditions?.[id] && !data.conditions[id].err ? conditionsSummary(data.conditions[id], route) : null;
  const report = buildReport(w, { workouts, races: data.races, laps: laps?.list, cond: condNow, pd, cmp, feel: feel[id], metrics, athlete: data.athlete, plan: data.coachPlan, garmin, reviewPoints: rv.points.map(p => p.text), next: rv.next });
  report.lifts = cmp?.lifts?.map(l => ({ ...l, note: w.exNotes?.[l.name] })) || [];
  const gym = report.k === 'gym';
  const save = () => { saveFeel(id, { rpe, note: note.trim() }); setMsg({ ok: true, text: 'Saved. Your coach sees this when you next copy your data.' }); };
  const ask = async () => {
    saveFeel(id, { rpe, note: note.trim() });
    const t = sessionText(w, { plan: data.coachPlan, metrics, workouts, feel, pd, cmp, laps: laps?.list, reps, drift, brick, openWater: isOpenWater(w), niggles: data.niggles, moves: data.moves || [], conditions: data.conditions?.[id] && !data.conditions[id].err ? conditionsText(conditionsSummary(data.conditions[id], route)) : null });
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
      <SessionReport r={report}>
        {gym && cmp && (<><Text style={{ color: '#12304a', fontWeight: '800', fontSize: 13, letterSpacing: 1, marginTop: 18, marginBottom: 6 }}>EXERCISES</Text><PlanVsActual cmp={cmp} w={w} onSaveLift={saveLift} watch={watchSets(garmin)} /></>)}
      </SessionReport>
      {Platform.OS === 'web' && (
        <Row style={{ marginTop: 12 }}>
          <Button title="Save as PDF" onPress={() => printReport(report)} />
          <Button kind="ghost" title="Share report" onPress={() => shareReport(report)} />
          {['run', 'bike', 'swim'].includes(report.k) && <Button kind="ghost" title="Session card" onPress={() => router.push(`/card/${id}`)} />}
        </Row>
      )}
      {Platform.OS === 'web' && <Small style={{ marginTop: 4, fontSize: 12 }}>Save as PDF opens your phone’s print screen: tap the share button there and choose Save to Files (or send it).</Small>}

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
              <Small>{x.name} · {x.min ?? '?'} min{x.km ? ` · ${wDist(x)}` : ''} ›</Small>
            </Pressable>
          ))}
          <Small>Recorded separately on your watch and linked to this session; its time is included above.</Small>
        </View>
      )}
      <MergeLink key={'m' + id} w={w} workouts={workouts} onMerge={mergeSessions} onUnmerge={unmerge} startOpen={merge === '1'} />
      <SessionLink w={w} plan={data.coachPlan} pd={pd} workouts={workouts} onLink={linkSession} />
      {cmp && !gym && (<><H2>Plan vs actual</H2><PlanVsActual cmp={cmp} w={w} onSaveLift={saveLift} /></>)}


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
