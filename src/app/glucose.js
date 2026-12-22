// BLOOD SUGAR: log readings (from a finger-prick meter or a sensor app), see them against the usual
// ranges, and spot patterns around meals and exercise. General information, not medical advice.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useData } from '../lib/store';
import { CONTEXTS, RANGE_TEXT, allReadings, classify, ctxName, fmtG, fromUnit, glucoseStats, toUnit } from '../lib/glucose';
import { addDays, fmtDay, key, today } from '../lib/dates';
import { Button, C, Card, Field, H2, Row, Small } from '../components/ui';

const COL = { low: C.low, ok: C.go, raised: C.mid, high: C.low };
const pad2 = n => String(n).padStart(2, '0');

function Chip({ on, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

// The last 14 days: one dot per reading, with the usual range shaded.
function Chart({ list, unit, w }) {
  const H = 140, days = 14, start = Date.parse(key(addDays(new Date(), -days + 1)) + 'T00:00:00');
  const xs = list.filter(r => r.t >= start);
  const hi = Math.max(10, ...xs.map(r => r.mmol)) + 0.5, lo = Math.min(3, ...xs.map(r => r.mmol)) - 0.3;
  const X = t => 24 + ((t - start) / (days * 86400000)) * (w - 30), Y = v => 8 + (1 - (v - lo) / (hi - lo)) * (H - 16);
  return (
    <Svg width={w} height={H + 14} accessibilityLabel="Blood sugar readings over the last 14 days">
      <Rect x={24} y={Y(7.8)} width={w - 30} height={Y(3.9) - Y(7.8)} fill={C.go} opacity={0.1} />
      {[3.9, 7.8].map(v => <Line key={v} x1={24} x2={w - 6} y1={Y(v)} y2={Y(v)} stroke={C.go} strokeDasharray="3,3" strokeWidth={1} />)}
      {[3.9, 7.8].map(v => <SvgText key={'t' + v} x={0} y={Y(v) + 3} fontSize={9} fill={C.mute}>{toUnit(v, unit)}</SvgText>)}
      {xs.map(r => <Circle key={r.id} cx={X(r.t)} cy={Y(r.mmol)} r={4} fill={COL[classify(r.mmol, r.ctx).lvl]} />)}
      <SvgText x={24} y={H + 12} fontSize={9} fill={C.mute}>{fmtDay(key(new Date(start)))}</SvgText>
      <SvgText x={w - 6} y={H + 12} fontSize={9} fill={C.mute} textAnchor="end">today</SvgText>
    </Svg>
  );
}

export default function Glucose() {
  const { data, metrics, saveGlucose, deleteGlucose, setGlucoseUnit } = useData();
  const unit = data.settings?.glucoseUnit || 'mmol/L';
  const [f, setF] = useState(() => { const d = new Date(); return { v: '', ctx: d.getHours() < 9 ? 'fasting' : 'other', date: today(), time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, note: '' }; });
  const [err, setErr] = useState(null);
  const [cw, setCw] = useState(0);
  const set = p => setF(x => ({ ...x, ...p }));
  const list = allReadings(data.glucose, metrics);
  const s7 = glucoseStats(list, key(addDays(new Date(), -6))), s30 = glucoseStats(list, key(addDays(new Date(), -29)));
  const latest = list[0], lc = latest ? classify(latest.mmol, latest.ctx) : null;

  const save = () => {
    const v = +String(f.v).replace(',', '.');
    const mmol = fromUnit(v, unit);
    if (!v || mmol < 1 || mmol > 35) return setErr(`Type the reading in ${unit}, e.g. ${unit === 'mg/dL' ? '95' : '5.2'}.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || !/^\d{1,2}:\d{2}$/.test(f.time)) return setErr('Date as YYYY-MM-DD and time as 07:30.');
    const t = Date.parse(`${f.date}T${f.time.padStart(5, '0')}:00`);
    saveGlucose({ id: t.toString(36) + Math.round(mmol * 10), date: f.date, t, mmol: Math.round(mmol * 100) / 100, ctx: f.ctx, note: f.note.trim() || null });
    setErr(null); set({ v: '', note: '' });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      {latest && (
        <Card style={{ borderLeftWidth: 6, borderLeftColor: COL[lc.lvl] }}>
          <Small>Latest · {fmtDay(latest.date)} {new Date(latest.t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {ctxName(latest.ctx).toLowerCase()}</Small>
          <Text style={{ fontSize: 36, fontWeight: '800', color: C.ink }}>{fmtG(latest.mmol, unit)}</Text>
          <Text style={{ color: COL[lc.lvl], fontWeight: '700' }}>{lc.text}</Text>
          {lc.lvl === 'low' && <Small style={{ marginTop: 6, color: C.ink }}>If you feel shaky, sweaty, dizzy or confused: have about 15 g of fast sugar (e.g. 150 ml of fruit juice or a sports gel), recheck in 15 minutes, and don’t exercise until it’s back up. If it stays low or you feel very unwell, get medical help.</Small>}
          {lc.lvl === 'high' && <Small style={{ marginTop: 6, color: C.ink }}>A one-off high reading can happen (e.g. after a big meal or hard effort). If you get high readings often, or feel very thirsty, tired or unwell, see your GP. If you have diabetes, follow your care team’s plan.</Small>}
        </Card>
      )}

      <H2>Log a reading</H2>
      <Card style={{ gap: 10 }}>
        <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
          <Field label={`Reading (${unit})`} value={f.v} onChangeText={v => set({ v })} keyboardType="decimal-pad" placeholder={unit === 'mg/dL' ? '95' : '5.2'} style={{ minWidth: 0 }} />
          <Row style={{ flexWrap: 'nowrap' }}>{['mmol/L', 'mg/dL'].map(u => <Chip key={u} label={u} on={unit === u} onPress={() => setGlucoseUnit(u)} />)}</Row>
        </Row>
        <Row>{CONTEXTS.map(([k, l]) => <Chip key={k} label={l} on={f.ctx === k} onPress={() => set({ ctx: k })} />)}</Row>
        <Row style={{ flexWrap: 'nowrap' }}>
          <Field label="Date" value={f.date} onChangeText={v => set({ date: v })} style={{ minWidth: 0 }} />
          <Field label="Time" value={f.time} onChangeText={v => set({ time: v })} style={{ minWidth: 0 }} />
        </Row>
        <Field label="Note (optional)" value={f.note} onChangeText={v => set({ note: v })} placeholder="e.g. after oats and banana, before a 90 min ride" style={{ minWidth: 0 }} />
        {err && <Text style={{ color: C.low }}>{err}</Text>}
        <Button title="Save reading" onPress={save} style={{ alignSelf: 'flex-start' }} />
      </Card>

      {list.length > 0 && (<>
        <H2>Last 14 days</H2>
        <Card>
          <View onLayout={e => setCw(e.nativeEvent.layout.width)}>{cw > 0 && <Chart list={list} unit={unit} w={cw} />}</View>
          <Small style={{ marginTop: 4 }}>Shaded band: 3.9–7.8 mmol/L. Green dots are in the usual range for when they were taken, amber above it, red low or high.</Small>
        </Card>

        <H2>Averages</H2>
        <Card>
          {[['7 days', s7], ['30 days', s30]].filter(([, x]) => x).map(([l, x]) => (
            <View key={l} style={{ marginBottom: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '700', color: C.ink }}>Last {l}</Text><Text style={{ color: C.ink, fontWeight: '800' }}>{fmtG(x.avg, unit)} avg</Text></Row>
              <Small>{x.n} readings · {x.ok}% in the usual range{x.raised ? ` · ${x.raised}% above` : ''}{x.low ? ` · ${x.low}% low` : ''}</Small>
              {Object.entries(x.by).map(([k, v]) => <Small key={k} style={{ fontSize: 13 }}>{ctxName(k)}: {fmtG(v.avg, unit)} ({v.n})</Small>)}
            </View>
          ))}
        </Card>

        <H2>Readings</H2>
        <Card>
          {list.slice(0, 30).map(r => { const c = classify(r.mmol, r.ctx); return (
            <Row key={r.id} style={{ flexWrap: 'nowrap', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, alignItems: 'flex-start' }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COL[c.lvl], marginTop: 5, marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontWeight: '700' }}>{fmtG(r.mmol, unit)} <Text style={{ color: C.mute, fontWeight: '400' }}>· {ctxName(r.ctx).toLowerCase()}</Text></Text>
                <Small style={{ fontSize: 12 }}>{fmtDay(r.date)} {r.from ? `· from ${r.from}` : new Date(r.t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}{r.note ? ` · ${r.note}` : ''}</Small>
              </View>
              {!r.from && <Pressable onPress={() => deleteGlucose(r.id)} hitSlop={8} accessibilityLabel="Remove reading"><Text style={{ color: C.mute, fontSize: 18 }}>×</Text></Pressable>}
            </Row>
          ); })}
        </Card>
      </>)}

      <Small style={{ marginTop: 14 }}>{RANGE_TEXT} These are general guides, not a diagnosis. If you have diabetes, follow the targets your doctor or diabetes team gave you. Readings stay on your phone; a short summary (averages, not each reading) goes to your coach only when you copy your data for it.</Small>
      <Small style={{ marginTop: 6 }}>Using a sensor (e.g. FreeStyle Libre)? Pulse can’t read it directly, so log key readings here: on waking, before and after long sessions, and after meals you’re unsure about.</Small>
    </ScrollView>
  );
}
