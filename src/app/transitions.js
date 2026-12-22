// TRANSITIONS: practise T1 (swim to bike) and T2 (bike to run) with a stopwatch, and see them get quicker.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { fmtSecs, transitionStats } from '../lib/transitions';
import { readTime } from '../components/RaceResults';
import { fmtDay, today } from '../lib/dates';
import { msNow } from '../lib/timer';
import { Button, C, Card, Field, H2, Row, Small } from '../components/ui';

const WHAT = {
  T1: ['Swim to bike', 'Wetsuit off (start pulling it down as you run up), helmet on and clipped before you touch the bike, glasses, shoes (or leave them clipped in), grab the bike and run to the mount line.'],
  T2: ['Bike to run', 'Dismount before the line, rack the bike, helmet off after racking, shoes on (elastic laces help), grab number belt, cap and gel, and go. Put the belt on as you run.'],
};

function Pill({ on, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 16, minHeight: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export default function Transitions() {
  const { data, saveTransition, deleteTransition } = useData();
  const [kind, setKind] = useState('T1');
  const [start, setStart] = useState(null);
  const [now, setNow] = useState(0);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (!start) return undefined; const i = setInterval(() => setNow(msNow()), 200); return () => clearInterval(i); }, [start]);
  const list = data.transitions || [];
  const s = transitionStats(list, kind);
  const races = (data.results || []).filter(r => r.splits?.[kind.toLowerCase()]);
  const save = secs => {
    saveTransition({ id: msNow().toString(36), kind, date: today(), secs: Math.round(secs), note: note.trim() || null });
    setMsg(`Saved ${kind}: ${fmtSecs(secs)}${s && secs < s.best.secs ? ' — a new best!' : ''}`); setTyped(''); setNote('');
  };
  const stop = () => { const secs = (msNow() - start) / 1000; setStart(null); if (secs >= 5) save(secs); };
  const elapsed = start ? Math.max(0, (now - start) / 1000) : 0;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Row>{['T1', 'T2'].map(k => <Pill key={k} label={`${k}: ${WHAT[k][0]}`} on={kind === k} onPress={() => { if (!start) setKind(k); }} />)}</Row>
      <Small style={{ marginTop: 8 }}>{WHAT[kind][1]}</Small>

      <Card style={{ marginTop: 12, alignItems: 'center' }}>
        <Text style={{ fontSize: 56, fontWeight: '800', color: C.ink, fontVariant: ['tabular-nums'] }}>{fmtSecs(elapsed)}</Text>
        {start ? <Button title="Stop" onPress={stop} style={{ minWidth: 160 }} /> : <Button title={`Start ${kind}`} onPress={() => { setMsg(null); const t = msNow(); setStart(t); setNow(t); }} style={{ minWidth: 160 }} />}
        {start && <Pressable onPress={() => setStart(null)} hitSlop={8} style={{ marginTop: 8 }}><Text style={{ color: C.mute }}>Cancel</Text></Pressable>}
        <Small style={{ marginTop: 8, textAlign: 'center' }}>Set your kit out like race day. Start when you reach your bike{kind === 'T1' ? ' (or as you leave the water)' : ''}, stop at the {kind === 'T1' ? 'mount line' : 'run exit'}.</Small>
      </Card>
      {msg && <Text style={{ color: C.go, marginTop: 8, fontWeight: '700' }}>{msg}</Text>}
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end', marginTop: 10 }}>
        <Field label="Or type a time (m:ss)" value={typed} onChangeText={setTyped} placeholder="2:15" style={{ minWidth: 0 }} />
        <Button kind="ghost" title="Save" onPress={() => { const m = readTime(typed); if (m) save(m * 60); else setMsg(null); }} />
      </Row>
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. wetsuit stuck on my ankles" style={{ marginTop: 8, minWidth: 0 }} />

      <H2>Your {kind}s</H2>
      {!s ? <Small>No {kind} practices yet.</Small> : (
        <Card>
          <Row style={{ flexWrap: 'nowrap' }}>
            {[['Best', fmtSecs(s.best.secs)], ['Last 5 average', fmtSecs(s.avg5)], ['Practices', String(s.n)]].map(([l, v]) => (
              <View key={l} style={{ flex: 1 }}><Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{v}</Text><Small style={{ fontSize: 12 }}>{l}</Small></View>
            ))}
          </Row>
          {s.n >= 6 && s.firstAvg - s.avg5 >= 1 && <Small style={{ marginTop: 6, color: C.go }}>{fmtSecs(s.firstAvg - s.avg5)} quicker on average than your first practices.</Small>}
          {s.list.slice(0, 12).map(x => (
            <Row key={x.id} style={{ flexWrap: 'nowrap', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, marginTop: 6 }}>
              <Text style={{ width: 90, color: C.mute }}>{fmtDay(x.date)}</Text>
              <Text style={{ flex: 1, color: C.ink, fontWeight: x.id === s.best.id ? '800' : '500' }}>{fmtSecs(x.secs)}{x.id === s.best.id ? ' ★' : ''}{x.note ? <Text style={{ color: C.mute, fontWeight: '400' }}> · {x.note}</Text> : null}</Text>
              <Pressable onPress={() => deleteTransition(x.id)} hitSlop={8} accessibilityLabel="Remove"><Text style={{ color: C.mute, fontSize: 18 }}>×</Text></Pressable>
            </Row>
          ))}
        </Card>
      )}
      {races.length > 0 && <Small style={{ marginTop: 10 }}>In races: {races.map(r => `${r.name} ${fmtSecs(r.splits[kind.toLowerCase()] * 60)}`).join(' · ')}</Small>}
      <Small style={{ marginTop: 10 }}>Your coach sees your best and recent average, and can add transition practice to brick sessions.</Small>
    </ScrollView>
  );
}
