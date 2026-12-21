// Heart rate, pace (or power) and cadence through a session: one small chart each, sharing the time axis.
// Touch a chart to read the values at that moment.
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Svg, { Line, Path, Text as RawSvgText } from 'react-native-svg';
import { C, Row, Small } from './ui';
import { CAD_UNIT } from '../lib/laps';

const FONT = Platform.OS === 'web' ? 'system-ui, sans-serif' : undefined;
const mmss = t => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// How each line reads: pace shows as min/km (or /100 m) but is drawn as speed, so up is faster.
function series(st, sport) {
  const out = [];
  if (st.hr) out.push({ key: 'hr', label: 'Heart rate', vals: st.hr, fmt: v => `${Math.round(v)} bpm`, color: C.coral });
  if (sport === 'Bike' && st.w) out.push({ key: 'w', label: 'Power', vals: st.w, fmt: v => `${Math.round(v)} W`, color: C.plum });
  if (st.v && sport !== 'Bike') out.push({ key: 'v', label: sport === 'Swim' ? 'Pace (up = faster)' : 'Pace (up = faster)', vals: st.v, fmt: v => (v > 0.2 ? (sport === 'Swim' ? `${mmss(100 / v)} /100 m` : `${mmss(1000 / v)} /km`) : 'stopped'), color: C.plum });
  if (st.v && sport === 'Bike') out.push({ key: 'v', label: 'Speed', vals: st.v, fmt: v => `${Math.round(v * 36) / 10} km/h`, color: '#2370cd' });
  if (st.cad) out.push({ key: 'cad', label: sport === 'Swim' ? 'Stroke rate' : 'Cadence', vals: st.cad, fmt: v => `${Math.round(v)} ${CAD_UNIT[sport] || ''}`, color: '#6c6370' });
  return out;
}

function Chart({ s, t, w: full, at, onAt }) {
  const G = 64, w = full - G; // right margin for the axis labels
  const H = 70, pts = s.vals.map((v, i) => ({ x: (t[i] - t[0]) / (t[t.length - 1] - t[0] || 1) * w, v })).filter(p => p.v != null && p.v > 0);
  if (pts.length < 2) return null;
  // Scale to the 2nd–98th percentile so a single spike doesn't flatten the line.
  const sorted = pts.map(p => p.v).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.ceil(sorted.length * 0.98) - 1] || sorted[sorted.length - 1];
  const y = v => H - 4 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo || 1) * (H - 8);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const avg = pts.reduce((a, p) => a + p.v, 0) / pts.length;
  const cur = at != null ? s.vals[at] : null;
  return (
    <View style={{ marginTop: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '700', color: C.ink, fontSize: 14 }}>{s.label}</Text>
        <Text style={{ color: cur != null ? C.ink : C.mute, fontSize: 13, fontVariant: ['tabular-nums'] }}>{cur != null ? `${s.fmt(cur)} at ${mmss(t[at] * 60)}` : `avg ${s.fmt(avg)}`}</Text>
      </Row>
      <Pressable onPressIn={e => onAt(e.nativeEvent.locationX)} onPressOut={() => onAt(null)} accessibilityLabel={`${s.label} chart. Average ${s.fmt(avg)}, range ${s.fmt(lo)} to ${s.fmt(hi)}.`}>
        <Svg width={full} height={H}>
          <Line x1={0} x2={w} y1={y(avg)} y2={y(avg)} stroke={C.line} strokeWidth={1} strokeDasharray="3 3" />
          <Path d={d} stroke={s.color} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
          {at != null && <Line x1={(t[at] - t[0]) / (t[t.length - 1] - t[0] || 1) * w} x2={(t[at] - t[0]) / (t[t.length - 1] - t[0] || 1) * w} y1={0} y2={H} stroke={C.ink} strokeWidth={1} />}
          <RawSvgText x={full} y={10} fontSize={10} fill={C.mute} textAnchor="end" fontFamily={FONT}>{s.fmt(hi)}</RawSvgText>
          <RawSvgText x={full} y={H - 2} fontSize={10} fill={C.mute} textAnchor="end" fontFamily={FONT}>{s.fmt(lo)}</RawSvgText>
        </Svg>
      </Pressable>
    </View>
  );
}

export function SessionCharts({ st, sport }) {
  const [w, setW] = useState(0);
  const [at, setAt] = useState(null);
  const list = series(st, sport);
  const onAt = x => { if (x == null || !w) return setAt(null); const target = st.t[0] + (Math.min(x, w - 64) / (w - 64)) * (st.t[st.t.length - 1] - st.t[0]); let best = 0; st.t.forEach((t, i) => { if (Math.abs(t - target) < Math.abs(st.t[best] - target)) best = i; }); setAt(best); };
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)}>
      {w > 0 && list.map(s => <Chart key={s.key} s={s} t={st.t} w={w} at={at} onAt={onAt} />)}
      <Row style={{ justifyContent: 'space-between', marginTop: 2, marginRight: 64, flexWrap: 'nowrap' }}>
        <Small style={{ fontSize: 12 }}>0:00</Small><Small style={{ fontSize: 12 }}>{mmss(st.t[st.t.length - 1] * 60)}</Small>
      </Row>
      <Small style={{ fontSize: 12, marginTop: 2 }}>Touch a chart to read the values at that moment.</Small>
    </View>
  );
}
