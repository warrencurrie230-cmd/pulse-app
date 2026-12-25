// Your own race results: real times on real courses, which Pulse uses for its race-time predictions.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { fmtDay } from '../lib/dates';
import { CAD, TRI, TRI_LEGS, cadText, fmtTime, resultPace } from '../lib/performance';
import { sportOf } from '../lib/coachplan';
import { Button, C, Field, Row, Small } from './ui';
import { wDist } from '../lib/distance';

const SPORTS = [['Bike', 'Ride'], ['Run', 'Run'], ['Swim', 'Swim'], ['Tri', 'Triathlon']];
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
const blank = { sport: 'Bike', name: '', date: '', km: '', time: '', elev: '', watts: '', np: '', hr: '', maxHr: '', cad: '', place: '', of: '', agPlace: '', effort: null, temp: '', wind: null, course: null, water: null, wetsuit: false, carbs: '', fluid: '', notes: '', triType: '5150', splits: {}, pace: true };
const str = v => (v == null ? '' : String(v));
const SPORT_OF = { Bike: 'Bike', Run: 'Run', Swim: 'Swim' };

function Pill({ label, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}
// A row of pills where tapping the chosen one again clears it.
function Choice({ label, options, value, onChange }) {
  return (
    <View>
      <Text style={{ color: C.mute, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>{label}</Text>
      <Row>{options.map(o => <Pill key={o} label={String(o)} on={value === o} onPress={() => onChange(value === o ? null : o)} />)}</Row>
    </View>
  );
}
const Two = ({ children }) => <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>{children}</Row>;

// Turn a saved result back into form text.
function toForm(r) {
  const f = { ...blank };
  for (const k of Object.keys(blank)) if (r[k] != null) f[k] = typeof blank[k] === 'string' ? str(r[k]) : r[k];
  f.time = fmtTime(r.min); f.km = str(r.km); f.id = r.id;
  f.splits = Object.fromEntries(Object.entries(r.splits || {}).map(([k, v]) => [k, fmtTime(v)]));
  return f;
}

export function RaceResults({ results, onSave, onDelete, workouts = [] }) {
  const [f, setF] = useState(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState(null);
  const set = patch => setF(x => ({ ...x, ...patch }));
  const tri = f?.sport === 'Tri';
  const cad = f && CAD[f.sport];

  // Sessions synced from intervals.icu on the race date, to fill the form from.
  const sameDay = f && DATE.test(f.date.trim()) ? workouts.filter(w => w.date === f.date.trim() && w.km && w.min && (tri || sportOf(w) === SPORT_OF[f.sport])) : [];
  const fill = w => {
    if (tri) { // each sport's session goes into its split; bike power from the bike leg
      const sp = {}; let bike = null;
      for (const x of sameDay) { const k = { Swim: 'swim', Bike: 'bike', Run: 'run' }[sportOf(x)]; if (k && !sp[k]) sp[k] = fmtTime(x.elapsedMin || x.min); if (k === 'bike' && !bike) bike = x; }
      return set({ name: f.name, splits: { ...f.splits, ...sp }, watts: bike?.watts ? str(Math.round(bike.watts)) : f.watts, np: bike?.np ? str(Math.round(bike.np)) : f.np });
    }
    set({
      name: f.name || w.name, km: str(w.km), time: fmtTime(w.elapsedMin || w.min),
      elev: str(w.elev ?? ''), watts: str(w.watts ? Math.round(w.watts) : ''), np: str(w.np ? Math.round(w.np) : ''),
      hr: str(w.hr ?? ''), maxHr: str(w.maxHr ?? ''), cad: str(w.cad ?? ''),
    });
  };

  const save = () => {
    const splits = tri ? Object.fromEntries(TRI_LEGS.map(([k]) => [k, readTime(f.splits[k])]).filter(([, v]) => v)) : null;
    const km = tri && TRI[f.triType] ? Math.round(TRI[f.triType].reduce((a, b) => a + b, 0) * 10) / 10 : num(f.km);
    const min = readTime(f.time) ?? (tri && Object.keys(splits).length ? Object.values(splits).reduce((a, b) => a + b, 0) : null);
    if (!f.name.trim()) return setErr('Give it a name, e.g. Herald Cycle Tour 2025.');
    if (!DATE.test(f.date.trim())) return setErr('Date as year-month-day, e.g. 2025-02-16.');
    if (!km || km <= 0) return setErr('Add the distance in km.');
    if (!min) return setErr(tri ? 'Add your total time (h:mm:ss) or your splits.' : 'Time as h:mm:ss, e.g. 3:54:14.');
    const hr = num(f.hr), maxHr = num(f.maxHr);
    if ((hr != null && (hr < 60 || hr > 230)) || (maxHr != null && (maxHr < 60 || maxHr > 240))) return setErr('Heart rate should be in beats per minute, e.g. 152.');
    if (hr != null && maxHr != null && maxHr < hr) return setErr('Max heart rate should be higher than the average.');
    const c = num(f.cad);
    if (cad && c != null && (c < cad[2] || c > cad[3])) return setErr(`${cad[0]} should be in ${cad[1]}, between ${cad[2]} and ${cad[3]}.`);
    const place = num(f.place), of = num(f.of);
    if (place != null && of != null && place > of) return setErr('Your place can’t be higher than the number of finishers.');
    const bike = f.sport === 'Bike' || tri;
    onSave({
      id: f.id || Date.now().toString(36), sport: f.sport, name: f.name.trim(), date: f.date.trim(), km, min,
      elev: num(f.elev), watts: bike ? num(f.watts) : null, np: bike ? num(f.np) : null, hr, maxHr, cad: cad ? c : null,
      place, of, agPlace: num(f.agPlace), effort: f.effort, temp: num(f.temp), wind: f.wind, course: f.sport === 'Swim' ? null : f.course,
      water: f.sport === 'Swim' || tri ? f.water : null, wetsuit: (f.sport === 'Swim' || tri) && f.water !== 'Pool' ? !!f.wetsuit : false,
      carbs: num(f.carbs), fluid: num(f.fluid), notes: f.notes.trim() || null, pace: f.pace !== false,
      ...(tri ? { triType: f.triType, splits } : {}),
    });
    setF(null); setErr(null); setMore(false);
  };

  const extras = r => [
    r.place && `${r.place}${r.of ? ` of ${r.of}` : ''}${r.agPlace ? ` (${r.agPlace} in age group)` : ''}`,
    r.effort && `effort ${r.effort}/10`,
    r.temp != null && `${r.temp}°C`, r.wind, r.course, r.water && `${r.water}${r.wetsuit ? ', wetsuit' : ''}`,
    (r.carbs || r.fluid) && [r.carbs && `${r.carbs} g carbs/h`, r.fluid && `${r.fluid} ml/h`].filter(Boolean).join(', '),
  ].filter(Boolean).join(' · ');

  return (
    <View>
      {!results.length && !f && <Small>Add races you’ve done. Pulse then predicts that distance from your real result on a real course, instead of only scaling up your training.</Small>}
      {results.map(r => (
        <View key={r.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
          <Row style={{ flexWrap: 'nowrap', justifyContent: 'space-between' }}>
            <Text style={{ flex: 1, color: C.ink, fontWeight: '700' }}>{r.name}</Text>
            <Text style={{ color: C.ink, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmtTime(r.min)}</Text>
          </Row>
          <Small>{fmtDay(r.date)} {r.date.slice(0, 4)} · {r.sport === 'Tri' ? `${r.triType} triathlon` : SPORTS.find(x => x[0] === r.sport)?.[1]} {r.km} km{resultPace(r.sport, r.km, r.min) ? ` · ${resultPace(r.sport, r.km, r.min)}` : ''}{r.elev ? ` · ${r.elev.toLocaleString()} m climbing` : ''}{r.watts ? ` · ${r.watts} W average` : ''}{r.np ? ` (${r.np} NP)` : ''}{r.hr ? ` · HR ${r.hr} avg${r.maxHr ? `, ${r.maxHr} max` : ''}` : ''}{r.cad ? ` · ${cadText(r)}` : ''}</Small>
          {r.splits && Object.keys(r.splits).length > 0 && <Small>{TRI_LEGS.filter(([k]) => r.splits[k]).map(([k, l]) => `${l} ${fmtTime(r.splits[k])}`).join(' · ')}</Small>}
          {extras(r) ? <Small>{extras(r)}</Small> : null}
          {r.notes && <Small style={{ fontStyle: 'italic' }}>“{r.notes}”</Small>}
          <Row style={{ gap: 16, marginTop: 2 }}>
            <Pressable onPress={() => { setErr(null); setF(toForm(r)); setMore(true); }} hitSlop={8}><Text style={{ color: C.coral, fontWeight: '600' }}>Edit</Text></Pressable>
            <Pressable onPress={() => onDelete(r.id)} hitSlop={8}><Text style={{ color: C.mute }}>Remove</Text></Pressable>
          </Row>
        </View>
      ))}
      {f ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Row>{SPORTS.map(([k, l]) => <Pill key={k} label={l} on={f.sport === k} onPress={() => set({ sport: k })} />)}</Row>
          <Field label="Race name" value={f.name} onChangeText={v => set({ name: v })} placeholder="e.g. Herald Cycle Tour 2025" style={{ minWidth: 0 }} />
          <Two>
            <Field label="Date (YYYY-MM-DD)" value={f.date} onChangeText={v => set({ date: v })} placeholder="2025-02-16" style={{ minWidth: 0 }} />
            {tri
              ? <View style={{ flex: 1 }} />
              : <Field label="Distance (km)" value={f.km} onChangeText={v => set({ km: v })} keyboardType="decimal-pad" placeholder="106.05" style={{ minWidth: 0 }} />}
          </Two>
          {sameDay.length > 0 && (
            <View style={{ backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 6 }}>
              <Small>{tri ? 'Fill the splits and numbers from your sessions that day:' : 'Fill from your session that day:'}</Small>
              {sameDay.slice(0, 4).map(w => <Pressable key={w.id} onPress={() => fill(w)} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center' }}><Text style={{ color: C.coral, fontWeight: '700' }}>↓ {w.name} · {wDist(w)} · {fmtTime(w.elapsedMin || w.min)}</Text></Pressable>)}
              <Small>Check the time: your watch may have been paused or stopped late.</Small>
            </View>
          )}
          {tri && (<>
            <Choice label="Distance" options={['Sprint', '5150', '70.3', '140.6']} value={f.triType} onChange={v => set({ triType: v || '5150' })} />
            <Text style={{ color: C.mute, fontSize: 13, fontWeight: '600' }}>Splits (m:ss or h:mm:ss)</Text>
            <Two>{TRI_LEGS.slice(0, 3).map(([k, l]) => <Field key={k} label={l} value={f.splits[k] || ''} onChangeText={v => set({ splits: { ...f.splits, [k]: v } })} placeholder={{ swim: '28:30', t1: '2:10', bike: '1:12:40' }[k]} style={{ minWidth: 0 }} />)}</Two>
            <Two>{TRI_LEGS.slice(3).map(([k, l]) => <Field key={k} label={l} value={f.splits[k] || ''} onChangeText={v => set({ splits: { ...f.splits, [k]: v } })} placeholder={{ t2: '1:30', run: '48:20' }[k]} style={{ minWidth: 0 }} />)}<View style={{ flex: 1 }} /></Two>
          </>)}
          <Two>
            <Field label={tri ? 'Total time (blank = add splits)' : 'Time (h:mm:ss)'} value={f.time} onChangeText={v => set({ time: v })} placeholder="3:54:14" style={{ minWidth: 0 }} />
            {f.sport !== 'Swim'
              ? <Field label="Climbing (m)" value={f.elev} onChangeText={v => set({ elev: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
              : <View style={{ flex: 1 }} />}
          </Two>
          <Two>
            <Field label="Average HR (bpm)" value={f.hr} onChangeText={v => set({ hr: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
            <Field label="Max HR (bpm)" value={f.maxHr} onChangeText={v => set({ maxHr: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
          </Two>
          {(cad || f.sport === 'Bike' || tri) && (
            <Two>
              {cad ? <Field label={`${cad[0]} (${cad[1]})`} value={f.cad} onChangeText={v => set({ cad: v })} keyboardType="decimal-pad" placeholder={`optional, e.g. ${cad[4]}`} style={{ minWidth: 0 }} /> : null}
              {(f.sport === 'Bike' || tri) && <Field label={tri ? 'Bike power (W avg)' : 'Average power (W)'} value={f.watts} onChangeText={v => set({ watts: v })} keyboardType="number-pad" placeholder="optional, e.g. 186" style={{ minWidth: 0 }} />}
            </Two>
          )}

          <Pressable onPress={() => setMore(m => !m)} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ color: C.coral, fontWeight: '700' }}>{more ? '− Fewer details' : '+ More details: placing, effort, conditions, fuelling, notes'}</Text>
          </Pressable>
          {more && (<>
            {(f.sport === 'Bike' || tri) && <Field label="Normalised power (W)" value={f.np} onChangeText={v => set({ np: v })} keyboardType="number-pad" placeholder="optional: NP from Garmin or Strava" style={{ minWidth: 0 }} />}
            <Two>
              <Field label="Your place" value={f.place} onChangeText={v => set({ place: v })} keyboardType="number-pad" placeholder="e.g. 412" style={{ minWidth: 0 }} />
              <Field label="Out of" value={f.of} onChangeText={v => set({ of: v })} keyboardType="number-pad" placeholder="finishers" style={{ minWidth: 0 }} />
              <Field label="Age group" value={f.agPlace} onChangeText={v => set({ agPlace: v })} keyboardType="number-pad" placeholder="optional" style={{ minWidth: 0 }} />
            </Two>
            <Choice label="How hard did you race? (5 steady – 10 all-out)" options={[5, 6, 7, 8, 9, 10]} value={f.effort} onChange={v => set({ effort: v })} />
            <Field label="Temperature (°C)" value={f.temp} onChangeText={v => set({ temp: v })} keyboardType="decimal-pad" placeholder="optional" style={{ minWidth: 0 }} />
            <Choice label="Wind" options={['Calm', 'Breezy', 'Windy']} value={f.wind} onChange={v => set({ wind: v })} />
            <Choice label="Use for predictions and paces" options={['Yes, current fitness', 'No, history only']} value={f.pace === false ? 'No, history only' : 'Yes, current fitness'} onChange={v => set({ pace: v.startsWith('Yes') })} />
            {f.sport !== 'Swim' && <Choice label="Course" options={['Flat', 'Rolling', 'Hilly']} value={f.course} onChange={v => set({ course: v })} />}
            {(f.sport === 'Swim' || tri) && <Choice label="Swim in" options={['Pool', 'Sea', 'Lake or dam']} value={f.water} onChange={v => set({ water: v })} />}
            {(f.sport === 'Swim' || tri) && f.water && f.water !== 'Pool' && <Choice label="Wetsuit" options={['Yes', 'No']} value={f.wetsuit ? 'Yes' : 'No'} onChange={v => set({ wetsuit: v === 'Yes' })} />}
            {f.sport !== 'Swim' && (
              <Two>
                <Field label="Carbs (g per hour)" value={f.carbs} onChangeText={v => set({ carbs: v })} keyboardType="number-pad" placeholder="e.g. 60" style={{ minWidth: 0 }} />
                <Field label="Fluid (ml per hour)" value={f.fluid} onChangeText={v => set({ fluid: v })} keyboardType="number-pad" placeholder="e.g. 600" style={{ minWidth: 0 }} />
              </Two>
            )}
            <Field label="Notes: what went well, what didn’t" value={f.notes} onChangeText={v => set({ notes: v })} placeholder="e.g. cramped at 80 km, went out too hard" multiline style={{ minWidth: 0 }} />
          </>)}
          <Small>Use the elapsed time (start to finish, stops included): that’s your race time.</Small>
          {err && <Text style={{ color: C.low }}>{err}</Text>}
          <Row><Button title="Save result" onPress={save} /><Button kind="ghost" title="Cancel" onPress={() => { setF(null); setErr(null); setMore(false); }} /></Row>
        </View>
      ) : (
        <Button kind="ghost" title="+ Add a race result" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => { setErr(null); setF({ ...blank }); }} />
      )}
    </View>
  );
}
