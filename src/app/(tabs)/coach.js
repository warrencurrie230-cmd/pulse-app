// COACH tab: open your AI coach, bring in the plan from Pulse Coach, and copy your data back to it for reviews.
import { useState } from 'react';
import { router } from 'expo-router';
import { Linking, Text, TextInput, View } from 'react-native';
import { copy, paste } from '../../lib/clipboard';
import { useData } from '../../lib/store';
import { COACH_URL, coachExport, quickUpdate } from '../../lib/coachplan';
import { readCoachReview } from '../../lib/review';
import { addDays, fmtDay, key } from '../../lib/dates';
import { Button, C, Card, H2, H3, Row, Screen, Small, s } from '../../components/ui';


function Note({ msg, at }) {
  if (!msg || msg.at !== at) return null;
  return <Text style={{ color: msg.ok ? C.go : C.low, marginTop: 10, fontSize: 15 }} accessibilityLiveRegion="polite">{msg.text}</Text>;
}

export default function Coach() {
  const { data, metrics, workouts, importPlan, removePlan, creds, sync, runSync, sendToGarmin, saveCoachReview } = useData();
  const [garmin, setGarmin] = useState(null); // { busy } or { ok, text }
  const doGarmin = async plan => {
    setGarmin({ busy: true });
    const r = await sendToGarmin(plan);
    if (!r.ok) return setGarmin({ ok: false, text: r.error });
    if (!r.sent) return setGarmin({ ok: true, text: 'No sessions in the next 7 days, so nothing to send.' });
    const missing = r.auto;
    setGarmin({ ok: true, text: `Sent ${r.sent} session${r.sent > 1 ? 's' : ''} to your intervals.icu calendar.${r.removed?.length ? ` Removed ${r.removed.length} other planned workout${r.removed.length > 1 ? 's' : ''} on those days (${r.removed.map(x => `${x.name}, ${fmtDay(x.date)}`).join('; ')}).` : ''} They reach Garmin Connect in a few minutes; then sync your watch.`
      + (missing > 0 ? ` Pulse made simple guided steps for ${missing} run/bike/swim session${missing > 1 ? 's' : ''} the coach hadn’t written steps for. For the coach’s exact intervals, do a check-in in Pulse Coach, import the update and send again.` : '') });
  };
  // What Pulse has to send: recovery days and sessions in the last 8 weeks.
  const from = key(addDays(new Date(), -55));
  const days = Object.keys(metrics).filter(d => d >= from && (metrics[d].hrv != null || metrics[d].sleep != null || metrics[d].rhr != null)).length;
  const sessions = workouts.filter(w => w.date >= from).length;
  const empty = !days && !sessions;
  const [syncMsg, setSyncMsg] = useState(null);
  const doSync = async () => {
    const r = await runSync();
    setSyncMsg(r.ok ? { ok: true, text: `Synced ${r.days} days and ${r.activities} activities from intervals.icu.` } : { ok: false, text: r.error });
  };
  const plan = data.coachPlan;
  const [text, setText] = useState('');
  const [msg, setMsg] = useState(null); // { ok, text, at: which card it belongs to }
  const [shown, setShown] = useState(null); // the data text, shown when copying isn't allowed
  const [confirmRemove, setConfirmRemove] = useState(false);

  const doImport = t => {
    // A session review pasted here instead of on the session: file it with that session.
    const rvw = readCoachReview(t);
    if (rvw) {
      const w = workouts.find(x => x.id === rvw.id) || workouts.find(x => x.date === rvw.date && x.name === rvw.title);
      if (!w) return setMsg({ at: 'import', ok: false, text: `That’s a session review (${rvw.title}, ${rvw.date}), but the session isn’t in your log. Sync in Log, then paste it on the session.` });
      saveCoachReview(w.id, rvw); setText('');
      return setMsg({ at: 'import', ok: true, text: `Coach’s review saved with ${w.name} (${fmtDay(w.date)}). Open it from Log.` });
    }
    try {
      const p = importPlan(t);
      setText('');
      setMsg({ at: 'import', ok: true, text: p.version > 1
        ? `Updated plan imported (version ${p.version}). Today and Train now show the changes${p.checkins?.length ? ', and your coach’s weekly analysis is in Progress → Weekly report' : ''}. ${creds ? ' Sending the next 7 days to intervals.icu and Garmin, and removing the old sessions…' : ' Connect intervals.icu to send it to your watch.'}`
        : `Imported “${p.name}”: ${new Set(p.days.map(d => d.date)).size} days and ${p.days.filter(d => d.type !== 'rest').length} sessions from ${fmtDay(p.start)}. It now drives Today and Train.${creds ? ' Sending the next 7 days to intervals.icu and Garmin…' : ''}` });
      // An imported plan replaces what's on intervals.icu and Garmin straight away.
      if (creds) doGarmin(p);
    } catch (e) { setMsg({ at: 'import', ok: false, text: e.message }); }
  };
  const pasteAndImport = async () => {
    try { const t = await paste(); if (t) return doImport(t); } catch { /* fall through */ }
    setMsg({ at: 'import', ok: false, text: 'Couldn’t read the clipboard. Long-press the box below, tap Paste, then tap Import.' });
  };
  const copyData = async () => {
    const t = coachExport(metrics, workouts, plan, 56, data.food, data.feel, data.race, { reviews: data.coachReviews, laps: data.laps, niggles: data.niggles, moves: data.moves, glucose: data.glucose, bests: data.bests, totals: data.totals, strava: data.strava, paceFrom: data.paceFrom });
    try { await copy(t); setShown(null); setMsg({ at: 'copy', ok: true, text: `Copied${data.paceFrom ? ` your training since ${data.paceFrom} (the last 8 weeks in full detail)` : ' your last 8 weeks'}. Open Pulse Coach and tap Paste in the “Your training data” box: on the Coach tab before building a plan, or on Check-in to update one.` }); }
    catch { setShown(t); setMsg({ at: 'copy', ok: false, text: 'Copying isn’t allowed here. Select the text below and copy it yourself.' }); }
  };

  const copyUpdate = async () => {
    const t = quickUpdate(metrics, workouts, { niggles: data.niggles, moves: data.moves, feel: data.feel });
    try { await copy(t); setShown(null); setMsg({ at: 'copy', ok: true, text: 'Copied today’s health update (fitness, form, last 7 days of recovery and sessions). Open Pulse Coach and tap Paste in “Your training data”. It adds to your full data, so do a full copy every week or two.' }); }
    catch { setShown(t); setMsg({ at: 'copy', ok: false, text: 'Copying isn’t allowed here. Select the text below and copy it yourself.' }); }
  };

  return (
    <Screen title="Coach">
      <Card style={{ backgroundColor: C.plum, marginTop: 8 }}>
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>Pulse Coach</Text>
        <Text style={{ color: '#fff', opacity: 0.85, marginTop: 6, fontSize: 15, lineHeight: 21 }}>
          Your coach lives in Claude. Copy your training data below, open Pulse Coach and paste it, fill in your profile and instructions, chat, and build a plan. Then copy the plan and import it here.
        </Text>
        <Button title="Open Pulse Coach" style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => Linking.openURL(COACH_URL)} />
      </Card>

      <H2>1. Send your training to the coach</H2>
      <Card>
        <Small>Do this before building a plan, and again at each check-in. Copies your training since your current-fitness date (set on Distance and time): every session and week, with the last 8 weeks in full detail, plus your history since 2016. That includes a summary (fitness, weekly hours per sport, paces, best lifts), daily readiness, HRV, resting HR, sleep, energy, weight and steps, food logged, and every session with sets and load.</Small>
        <View style={{ backgroundColor: C.bg, borderRadius: 14, padding: 12, marginTop: 12 }}>
          <Text style={{ fontWeight: '700', color: empty ? C.low : C.go }}>
            {empty ? 'No training data in Pulse yet' : `In Pulse now: ${days} days of recovery data, ${sessions} sessions (last 8 weeks)`}
          </Text>
          <Small style={{ marginTop: 4 }}>
            {!creds ? 'intervals.icu isn’t connected in this app. If you connected it in Safari before adding Pulse to your home screen, connect it again here: the home-screen app keeps its own storage.'
              : data.lastSync ? `intervals.icu connected · last sync ${new Date(data.lastSync).toLocaleString()}` : 'intervals.icu connected, but it hasn’t synced yet.'}
          </Small>
          {sync.error && <Text style={{ color: C.low, marginTop: 6, fontSize: 14 }}>Last sync failed: {sync.error}</Text>}
          <Row style={{ marginTop: 10 }}>
            {creds
              ? <Button kind="dark" title={sync.busy ? 'Syncing…' : 'Sync now'} disabled={sync.busy} onPress={doSync} />
              : <Button kind="dark" title="Connect intervals.icu" onPress={() => router.push('/settings')} />}
          </Row>
          {syncMsg && <Text style={{ color: syncMsg.ok ? C.go : C.low, marginTop: 8, fontSize: 14 }}>{syncMsg.text}</Text>}
        </View>
        <Button title="Copy my data for the coach" style={{ marginTop: 12 }} onPress={copyData} />
        <Button kind="ghost" title="Copy today’s health update" style={{ marginTop: 8 }} onPress={copyUpdate} />
        <Small style={{ marginTop: 4 }}>Quick and short: fitness, form, recovery and sessions from the last 7 days. Sync first, then copy this before you ask about your plan or run a check-in.</Small>
        <Note msg={msg} at="copy" />
        {shown && <TextInput value={shown} multiline editable={false} selectTextOnFocus style={[s.input, { minHeight: 160, marginTop: 12, fontSize: 12 }]} accessibilityLabel="Your data" />}
      </Card>

      <H2>2. Import the plan</H2>
      <Card>
        <Small>In Pulse Coach, open Plan and tap “Copy plan for Pulse”. Then come back here.</Small>
        <Button title="Paste and import" style={{ marginTop: 12 }} onPress={pasteAndImport} />
        <Note msg={msg} at="import" />
        <Text style={[s.label, { marginTop: 14 }]}>Or paste it here yourself</Text>
        <TextInput value={text} onChangeText={setText} multiline placeholder="Paste the plan" placeholderTextColor="#a59ca8"
          style={[s.input, { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }]} accessibilityLabel="Plan text" />
        <Button kind="dark" title="Import" style={{ marginTop: 10 }} disabled={!text.trim()} onPress={() => doImport(text)} />
      </Card>

      {plan && (
        <>
          <H2>Current plan</H2>
          <Card>
            <H3>{plan.name}</H3>
            <Small style={{ marginTop: 4 }}>{fmtDay(plan.start)} to {fmtDay(plan.end)}{plan.version > 1 ? ` · version ${plan.version}` : ''}</Small>
            {plan.summary ? <Text style={{ color: C.ink, marginTop: 8, fontSize: 15, lineHeight: 21 }}>{plan.summary}</Text> : null}
            {plan.rules.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ fontWeight: '700', color: C.ink }}>Adjusting day to day</Text>
                {plan.rules.map((r, i) => <Small key={i} style={{ marginTop: 4 }}>• {r}</Small>)}
              </View>
            )}
            {plan.review ? <Small style={{ marginTop: 10 }}>Check-ins: {plan.review}</Small> : null}
            <View style={{ marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>Send to your Garmin</Text>
              <Small style={{ marginTop: 4 }}>Puts the next 7 days of sessions on your intervals.icu calendar, which passes them to Garmin Connect and your watch. Each send (and each plan you import, automatically) replaces what Pulse sent before and removes any other planned workouts on those 7 days, so your watch only has your current plan. Races and notes on your calendar stay.</Small>
              <Button title={garmin?.busy ? 'Sending…' : 'Send next 7 days to Garmin'} disabled={!!garmin?.busy} style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => doGarmin()} />
              {garmin?.text ? <Text style={{ color: garmin.ok ? C.go : C.low, marginTop: 8, fontSize: 15 }} accessibilityLiveRegion="polite">{garmin.text}</Text> : null}
              {data.garminSent ? <Small style={{ marginTop: 6 }}>Last sent {new Date(data.garminSent).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Small> : null}
            </View>
            <Row style={{ marginTop: 14 }}>
              <Button kind="ghost" title={confirmRemove ? 'Tap again to remove' : 'Remove plan'}
                onPress={() => { if (confirmRemove) { removePlan(); setConfirmRemove(false); setMsg({ at: 'import', ok: true, text: 'Plan removed. Train is back to the built-in plans.' }); } else setConfirmRemove(true); }} />
            </Row>
          </Card>
        </>
      )}

      <Small style={{ marginTop: 14 }}>Your plan and data stay on this phone. Data only goes to Claude when you paste it into Pulse Coach.</Small>
    </Screen>
  );
}
