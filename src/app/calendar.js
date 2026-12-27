// CALENDAR: the month at a glance (planned vs done), and moving a session to another day.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useData } from '../lib/store';
import { monthGrid, moveText } from '../lib/calendar';
import { planDays, planSession, sessionLabel, sportOf } from '../lib/coachplan';
import { weekStatus } from '../lib/compliance';
import { DayLink } from '../components/PlanLink';
import { kmLabel, plannedKm } from '../lib/estimate';
import { addDays, fmtDay, key, today } from '../lib/dates';
import { Button, C, Card, H2, Row, Small } from '../components/ui';
import { planIcs } from '../lib/ics';

const TYPE_COL = { swim: '#338ced', bike: '#c98500', run: C.coral, strength: C.plum, mobility: C.go, sport: '#a59ca8' };
const SPORT_COL = { Swim: '#338ced', Bike: '#c98500', Run: C.coral, Strength: C.plum };
const MARK = { go: ['✓', C.go], mid: ['~', C.mid], low: ['✗', C.low], missed: ['✗', C.low] };
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
// Done sessions that weren't in the plan (or on a rest day) show as an outlined bar, e.g. "+ Swim 32".
const doneTitle = w => `+${sportOf(w) === 'Strength' ? 'Gym' : sportOf(w) || w.name.split(' ')[0]}${w.min ? ` ${Math.round(w.min)}` : ''}`;
const extrasOf = (items, done) => done.filter(w => !items.some(x => x.w?.id === w.id));
const shortTitle = pd => `${pd.type === 'sport' ? pd.title.split(' ')[0] : pd.type[0].toUpperCase() + pd.type.slice(1)}${pd.min ? ` ${pd.min}` : ''}`;

function Cell({ c, info, sel, target, onPress, race }) {
  const { items, done, status } = info;
  const t = today();
  const mk = MARK[status];
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${fmtDay(c.k)}: ${race ? `${race.priority || 'A'} race ${race.name || ''}, ` : ''}${items.length ? items.map(x => sessionLabel(x.pd)).join(' and ') : 'rest'}${done.length ? `, done ${done.map(w => w.name).join(', ')}` : ''}`}
      style={{ flex: 1, minHeight: 64, borderRadius: 10, padding: 3, backgroundColor: sel ? C.plum : target ? '#fff4ef' : c.inMonth ? C.card : C.bg, borderWidth: c.k === t ? 2 : target ? 1.5 : 0, borderColor: c.k === t ? C.ink : C.coral, opacity: c.inMonth ? 1 : 0.55 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: sel ? '#fff' : C.ink }}>{c.n}</Text>
        {mk && <Text style={{ fontSize: 12, fontWeight: '800', color: sel ? '#fff' : mk[1] }}>{mk[0]}</Text>}
        {race && <Text style={{ fontSize: 12 }}>🏁</Text>}
      </Row>
      {items.map(({ pd }) => (
        <View key={pd.id} style={{ marginTop: 2, borderRadius: 4, paddingHorizontal: 2, backgroundColor: TYPE_COL[pd.type] || '#a59ca8' }}>
          <Text numberOfLines={1} style={{ fontSize: 9, color: '#fff', fontWeight: '700' }}>{shortTitle(pd)}</Text>
        </View>
      ))}
      {extrasOf(items, done).slice(0, 2).map(w => (
        <View key={'x' + w.id} style={{ marginTop: 2, borderRadius: 4, paddingHorizontal: 2, borderWidth: 1.5, borderColor: SPORT_COL[sportOf(w)] || '#a59ca8', backgroundColor: sel ? '#fff' : 'transparent' }}>
          <Text numberOfLines={1} style={{ fontSize: 9, color: SPORT_COL[sportOf(w)] || C.ink, fontWeight: '800' }}>{doneTitle(w)}</Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 2, marginTop: 3, flexWrap: 'wrap' }}>
        {done.slice(0, 3).map(w => <View key={w.id} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: SPORT_COL[sportOf(w)] || '#a59ca8' }} />)}
      </View>
    </Pressable>
  );
}

export default function Calendar() {
  const { data, workouts, moveSession, sendToGarmin, creds, linkSession } = useData();
  const params = useLocalSearchParams();
  const cp = data.settings.plan === 'coach' ? data.coachPlan : null;
  const [month, setMonth] = useState(0);
  const [sel, setSel] = useState(typeof params.move === 'string' ? params.move : today());
  // The session being moved (its id), and the day you picked for it.
  const [moving, setMoving] = useState(typeof params.move === 'string' && cp && planSession(cp, params.move) ? planSession(cp, params.move).id : null);
  const [ask, setAsk] = useState(null); // target day waiting for confirmation
  const [msg, setMsg] = useState(null);
  const [gm, setGm] = useState(null);
  const [cal, setCal] = useState(null);

  const now = new Date(), anchor = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const grid = monthGrid(anchor);
  const t = today();
  // Status per day, from the plan-vs-actual check one week at a time.
  const info = {};
  for (const row of grid.weeks) {
    const ws = cp ? weekStatus(cp, workouts, row[0].k) : null;
    row.forEach((c, i) => {
      const d = ws?.days[i];
      info[c.k] = { items: d?.items || [], status: d?.status, done: workouts.filter(w => w.date === c.k) };
    });
  }
  const from = moving && cp ? planSession(cp, moving) : null;
  // A session can move if it's today or later and nothing has been done for it yet.
  const canMove = x => cp && x.pd.date >= t && !x.w;
  const canMoveTo = k => cp && from && k >= t && k >= cp.start && k <= cp.end && k !== from.date;

  const tap = k => {
    setMsg(null);
    if (moving) { if (canMoveTo(k)) setAsk(k); else setMsg(k === from?.date ? 'Pick a different day.' : 'Pick a day from today to the end of your plan.'); return; }
    setSel(k);
  };
  const doMove = swap => {
    try {
      const m = moveSession(moving, ask, swap);
      const soon = key(addDays(new Date(), 6));
      setMsg(`Moved. ${moveText(m)}. Your coach’s plan picks this up the next time you paste anything from Pulse into it (a session review or your check-in).`);
      setGm(creds && data.garminSent && (m.from <= soon || m.to <= soon) ? 'ask' : null);
      setSel(ask);
    } catch (e) { setMsg(e.message); }
    setMoving(null); setAsk(null);
  };
  // Planned sessions into the phone's own calendar, as a .ics file (Share → Calendar or Save to Files, then open it).
  const toPhone = async () => {
    const { text, count } = planIcs(cp, t, 42);
    if (!count) return setCal('No planned sessions from today on to add.');
    const file = new File([text], 'pulse-training.ics', { type: 'text/calendar' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); setCal(`Shared ${count} sessions. If Calendar isn’t in the list, tap Save to Files, then open the file in Files and tap Add All.`); return; } }
    catch (e) { if (e?.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = 'pulse-training.ics'; document.body.appendChild(a); a.click(); a.remove();
    setCal(`Downloaded ${count} sessions. Open pulse-training.ics and tap Add All.`);
  };
  const resend = async () => { setGm('busy'); const r = await sendToGarmin(); setGm(r.ok ? 'done' : `error:${r.error}`); };

  const day = info[sel] || { items: [], done: workouts.filter(w => w.date === sel) };
  const there = ask && cp ? planDays(cp, ask) : [];
  const names = l => l.map(x => x.title).join(' and ');

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      {!cp && <Small style={{ marginTop: 4 }}>Import a plan from Pulse Coach (and choose it on Train) to see planned sessions here. Your done sessions show as dots.</Small>}
      <Row style={{ justifyContent: 'space-between', marginTop: 8, flexWrap: 'nowrap' }}>
        <Button kind="ghost" title="‹" onPress={() => setMonth(m => m - 1)} />
        <Text style={{ fontSize: 18, fontWeight: '800', color: C.ink }}>{grid.label}</Text>
        <Button kind="ghost" title="›" onPress={() => setMonth(m => m + 1)} />
      </Row>

      {moving && from && (
        <View style={{ backgroundColor: C.coral, borderRadius: 14, padding: 12, marginTop: 10 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>Moving {from.title}</Text>
          <Text style={{ color: '#fff', marginTop: 2 }}>Tap the day you want it on. If that day has a session, you can do both that day or swap them.</Text>
          <Pressable onPress={() => { setMoving(null); setAsk(null); }} style={{ marginTop: 6 }}><Text style={{ color: '#fff', textDecorationLine: 'underline' }}>Cancel</Text></Pressable>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 3, marginTop: 10 }}>
        {DAYS.map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: C.mute, fontWeight: '700' }}>{d}</Text>)}
      </View>
      {grid.weeks.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 3, marginTop: 3 }}>
          {row.map(c => <Cell key={c.k} c={c} race={(data.races || []).find(r => r.date === c.k)} info={info[c.k]} sel={!moving && c.k === sel} target={canMoveTo(c.k)} onPress={() => tap(c.k)} />)}
        </View>
      ))}
      <Small style={{ marginTop: 8 }}>Solid bar: planned session. Outlined bar (+): an extra session you did that wasn&apos;t planned. Dots: everything you did (blue swim, gold bike, coral run, plum strength). ✓ on plan · ~ partly · ✗ missed.</Small>

      {ask && from && (
        <Card style={{ marginTop: 12, borderWidth: 1.5, borderColor: C.coral }}>
          <Text style={{ color: C.ink, fontWeight: '700' }}>Move {from.title} from {fmtDay(from.date)} to {fmtDay(ask)}?</Text>
          {there.length ? (<>
            <Small style={{ marginTop: 4 }}>{fmtDay(ask)} already has {names(there)}. Do both that day (a double day), or swap so {names(there)} moves to {fmtDay(from.date)}.</Small>
            <Row style={{ marginTop: 10 }}>
              {there.length < 3 && <Button title="Do both that day" onPress={() => doMove(false)} />}
              <Button kind={there.length < 3 ? 'ghost' : undefined} title="Swap days" onPress={() => doMove(true)} />
              <Button kind="ghost" title="Cancel" onPress={() => setAsk(null)} />
            </Row>
          </>) : (<>
            <Small style={{ marginTop: 4 }}>{planDays(cp, from.date).length > 1 ? `Your other session on ${fmtDay(from.date)} stays there.` : `${fmtDay(from.date)} becomes a rest day.`} Meals stay on their own days.</Small>
            <Row style={{ marginTop: 10 }}><Button title="Move it" onPress={() => doMove(false)} /><Button kind="ghost" title="Cancel" onPress={() => setAsk(null)} /></Row>
          </>)}
        </Card>
      )}
      {msg && <Text style={{ color: msg.startsWith('Moved') ? C.go : C.mid, marginTop: 10, fontWeight: '600' }}>{msg}</Text>}
      {gm && (
        <Card style={{ marginTop: 10 }}>
          {gm === 'ask' && (<>
            <Small>Your watch still has the old days. Send the next 7 days again so Garmin matches.</Small>
            <Button title="Send to Garmin again" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={resend} />
          </>)}
          {gm === 'busy' && <Small>Sending…</Small>}
          {gm === 'done' && <Small style={{ color: C.go }}>Sent. Sync your watch in Garmin Connect to pick up the change.</Small>}
          {gm.startsWith('error:') && <Small style={{ color: C.low }}>{gm.slice(6)}</Small>}
        </Card>
      )}

      {!moving && (<>
        <H2>{fmtDay(sel)}{sel === t ? ' · today' : ''}</H2>
        <Card>
          {!day.items.length && <Small>{cp && sel >= cp.start && sel <= cp.end ? (day.done.length ? 'Planned as a rest day, but you trained: shown as an extra session.' : 'Rest day in your plan.') : day.done.length ? 'Nothing was planned: shown as an extra session.' : 'Nothing planned.'}</Small>}
          {day.items.map((x, i) => (
            <View key={x.pd.id} style={{ marginTop: i ? 12 : 0, paddingTop: i ? 12 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>Planned: {sessionLabel(x.pd)}</Text>
              <Small>{[x.pd.min ? `${x.pd.min} min` : '', kmLabel(plannedKm(x.pd, workouts, sel), x.pd.type), x.pd.intensity].filter(Boolean).join(' · ')}</Small>
              {sel <= t && <DayLink pd={x.pd} match={x.w} workouts={workouts} onLink={linkSession} />}
              {canMove(x) && <Button kind="ghost" title="Move to another day" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => { setMsg(null); setGm(null); setMoving(x.pd.id); }} />}
            </View>
          ))}
          {day.done.length > 0 && <Text style={{ fontWeight: '700', color: C.ink, marginTop: day.items.length ? 12 : 8 }}>Done</Text>}
          {day.done.map(w => (
            <Pressable key={w.id} onPress={() => router.push(`/review/${w.id}`)} style={{ marginTop: 4, minHeight: 40, justifyContent: 'center' }}>
              <Text style={{ color: C.ink }}>✓ {w.name} · {w.min != null ? Math.round(w.min) : '?'} min{extrasOf(day.items, [w]).length ? <Text style={{ color: SPORT_COL[sportOf(w)] || C.mute, fontWeight: '700' }}> · extra</Text> : null} <Text style={{ color: C.coral }}>Review ›</Text></Text>
            </Pressable>
          ))}
        </Card>
      </>)}

      {cp && (<>
        <H2>Your phone’s calendar</H2>
        <Card>
          <Small>Adds your planned sessions for the next 6 weeks to your iPhone’s Calendar app, as all-day events with the session details. After a plan update, add them again: sessions with the same name and day are updated rather than doubled in most calendars.</Small>
          <Button title="Add to my phone’s calendar" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={toPhone} />
          {cal && <Text style={{ color: C.ink, marginTop: 8 }}>{cal}</Text>}
        </Card>
      </>)}

      {data.moves?.length > 0 && (<>
        <H2>Moved this plan</H2>
        <Card>
          {data.moves.slice().reverse().map(m => <Small key={m.t} style={{ marginBottom: 4 }}>{moveText(m)}</Small>)}
          <Small style={{ marginTop: 6 }}>Your coach is told about these in your next check-in, and they reset when a new plan comes in.</Small>
        </Card>
      </>)}
    </ScrollView>
  );
}

