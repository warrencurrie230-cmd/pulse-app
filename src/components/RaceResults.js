// Your own race results: real times on real courses, which Pulse uses for its race-time predictions.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { fmtDay } from '../lib/dates';
import { CAD, cadText, fmtTime } from '../lib/performance';
import { Button, C, Field, Row, Small } from './ui';

const SPORTS = [['Bike', 'Ride'], ['Run', 'Run'], ['Swim', 'Swim']];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// "3:54:14", "54:10", "3h54" -> minutes.
export function readTime(t) {
  const s = String(t || '').trim().toLowerCase();
  let m = s.match(/^(\d+):(\d{1,2}):(\d{1,2})$/);
  if (m) return +m[1] * 60 + +m[2] + +m[3] / 60;
  m = s.match(/^(\d+):(\d{1,2})$/);
  if (m) return +m[1] + +m[2] / 60;
  m = s.match(/^(\d+)\s*h\s*(\d+)?/);
  if (m) return +m[1] * 60 + (+m[2] || 0);
  return null;
}
const num = v => { const x = String(v ?? '').replace(',', '.').trim(); return x === '' || isNaN(+x) ? null : +x; };
const blank = { sport: 'Bike', name: '', date: '', km: '', time: '', elev: '', watts: '', hr: '', maxHr: '', cad: '' };

function Pill({ label, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function RaceResults({ results, onSave, onDelete }) {
  const [f, setF] = useState(null);
  const [err, setErr] = useState(null);
  const set = patch => setF(x => ({ ...x, ...patch }));

  const save = () => {
    const km = num(f.km), min = readTime(f.time);
    if (!f.name.trim()) return setErr('Give it a name, e.g. Herald Cycle Tour 2025.');
    if (!DATE.test(f.date.trim())) return setErr('Date as year-month-day, e.g. 2025-02-16.');
    if (!km || km <= 0) return setErr('Add the distance in km.');
    if (!min) return setErr('Time as h:mm:ss, e.g. 3:54:14.');
    const hr = num(f.hr), maxHr = num(f.maxHr);
    if ((hr != null && (hr < 60 || hr > 230)) || (maxHr != null && (maxHr < 60 || maxHr > 240))) return setErr('Heart rate should be in beats per minute, e.g. 152.');
    if (hr != null && maxHr != null && maxHr < hr) return setErr('Max heart rate should be higher than the average.');
    const cad = num(f.cad), [cn, cu, clo, chi] = CAD[f.sport];
    if (cad != null && (cad < clo || cad > chi)) return setErr(`${cn} should be in ${cu}, between ${clo} and ${chi}.`);
    onSave({ id: f.id || Date.now().toString(36), sport: f.sport, name: f.name.trim(), date: f.date.trim(), km, min, elev: num(f.elev), watts: f.sport === 'Bike' ? num(f.watts) : null, hr, maxHr, cad });
    setF(null); setErr(null);
  };

  return (
    <View>
      {!results.length && !f && <Small>Add races you’ve done. Pulse then predicts that distance from your real result on a real course, instead of only scaling up your training.</Small>}
      {results.map(r => (
        <View key={r.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
          <Row style={{ flexWrap: 'nowrap', justifyContent: 'space-between' }}>
            <Text style={{ flex: 1, color: C.ink, fontWeight: '700' }}>{r.name}</Text>
            <Text style={{ color: C.ink, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmtTime(r.min)}</Text>
          </Row>
          <Small>{fmtDay(r.date)} {r.date.slice(0, 4)} · {SPORTS.find(x => x[0] === r.sport)?.[1]} {r.km} km{r.elev ? ` · ${r.elev.toLocaleString()} m climbing` : ''}{r.watts ? ` · ${r.watts} W average` : ''}{r.hr ? ` · HR ${r.hr} avg${r.maxHr ? `, ${r.maxHr} max` : ''}` : ''}{r.cad ? ` · ${cadText(r)}` : ''}</Small>
          <Row style={{ gap: 16, marginTop: 2 }}>
            <Pressable onPress={() => { setErr(null); setF({ ...r, km: String(r.km), time: fmtTime(r.min), elev: r.elev ? String(r.elev) : '', watts: r.watts ? String(r.watts) : '', hr: r.hr ? String(r.hr) : '', maxHr: r.maxHr ? String(r.maxHr) : '', cad: r.cad ? String(r.cad) : '' }); }} hitSlop={8}><Text style={{ color: C.coral, fontWeight: '600' }}>Edit</Text></Pressable>
            <Pressable onPress={() => onDelete(r.id)} hitSlop={8}><Text style={{ color: C.mute }}>Remove</Text></Pressable>
          </Row>
        </View>
      ))}
      {f ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Row>{SPORTS.map(([k, l]) => <Pill key={k} label={l} on={f.sport === k} onPress={() => set({ sport: k })} />)}</Row>
          <Field label="Race name" value={f.name} onChangeText={v => set({ name: v })} placeholder="e.g. Herald Cycle Tour 2025" style={{ minWidth: 0 }} />
          <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <Field label="Date (YYYY-MM-DD)" value={f.date} onChangeText={v => set({ date: v })} placeholder="2025-02-16" style={{ minWidth: 0 }} />
            <Field label="Distance (km)" value={f.km} onChangeText={v => set({ km: v })} keyboardType="decimal-pad" placeholder="106.05" style={{ minWidth: 0 }} />
          </Row>
          <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <Field label="Time (h:mm:ss)" value={f.time} onChangeText={v => set({ time: v })} placeholder="3:54:14" style={{ minWidth: 0 }} />
            <Field label="Climbing (m)" value={f.elev} onChangeText={v => set({ elev: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
          </Row>
          <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <Field label="Average HR (bpm)" value={f.hr} onChangeText={v => set({ hr: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
            <Field label="Max HR (bpm)" value={f.maxHr} onChangeText={v => set({ maxHr: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
          </Row>
          <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <Field label={`${CAD[f.sport][0]} (${CAD[f.sport][1]})`} value={f.cad} onChangeText={v => set({ cad: v })} keyboardType="decimal-pad" placeholder={`optional, e.g. ${CAD[f.sport][4]}`} style={{ minWidth: 0 }} />
            {f.sport === 'Bike' && <Field label="Average power (W)" value={f.watts} onChangeText={v => set({ watts: v })} keyboardType="number-pad" placeholder="optional, e.g. 186" style={{ minWidth: 0 }} />}
          </Row>
          <Small>Use the elapsed time (start to finish, stops included): that’s your race time.</Small>
          {err && <Text style={{ color: C.low }}>{err}</Text>}
          <Row><Button title="Save result" onPress={save} /><Button kind="ghost" title="Cancel" onPress={() => { setF(null); setErr(null); }} /></Row>
        </View>
      ) : (
        <Button kind="ghost" title="+ Add a race result" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => { setErr(null); setF({ ...blank }); }} />
      )}
    </View>
  );
}
