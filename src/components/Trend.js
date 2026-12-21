// A small line chart of one number week by week, with where it started, where it is now and the change.
import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, Row, Small } from './ui';

// lowerIsBetter: for times (a faster prediction is drawn higher, so up always means better).
export function Trend({ title, weeks, f, fmt, lowerIsBetter, unit = '' }) {
  const [w, setW] = useState(0);
  const pts = weeks.map((x, i) => ({ i, v: x[f] })).filter(p => p.v != null);
  if (pts.length < 2) return null;
  const vals = pts.map(p => p.v), lo = Math.min(...vals), hi = Math.max(...vals), H = 56;
  const x = i => (i / (weeks.length - 1 || 1)) * (w - 8) + 4;
  const y = v => { const t = (v - lo) / (hi - lo || 1); return 4 + (lowerIsBetter ? t : 1 - t) * (H - 8); };
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const first = pts[0], now = pts[pts.length - 1], diff = now.v - first.v;
  const better = lowerIsBetter ? diff < 0 : diff > 0;
  const same = Math.abs(diff) < Math.abs(first.v) * 0.005;
  return (
    <View style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }} onLayout={e => setW(e.nativeEvent.layout.width)}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <Text style={{ fontWeight: '700', color: C.ink, flex: 1 }}>{title}</Text>
        <Text style={{ color: C.ink, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{fmt(now.v)}{unit}</Text>
      </Row>
      {w > 0 && (
        <Svg width={w} height={H} style={{ marginTop: 4 }} accessibilityLabel={`${title}: from ${fmt(first.v)} to ${fmt(now.v)}`}>
          <Path d={d} stroke={C.plum} strokeWidth={2} fill="none" strokeLinejoin="round" />
          <Circle cx={x(now.i)} cy={y(now.v)} r={3.5} fill={C.plum} />
        </Svg>
      )}
      <Small style={{ fontSize: 13 }}>
        {fmt(first.v)}{unit} {(now.i - first.i) >= 4 ? `${Math.max(1, Math.round((now.i - first.i) / 4.35))} month${Math.round((now.i - first.i) / 4.35) > 1 ? 's' : ''} ago` : 'a few weeks ago'} → {fmt(now.v)}{unit} now
        {same ? '  · no change' : <Text style={{ color: better ? C.go : C.low, fontWeight: '700' }}>  {better ? '▲ better' : '▼ worse'}</Text>}
      </Small>
    </View>
  );
}

const SPORT_COLORS = { Swim: '#338ced', Bike: '#c98500', Run: C.coral, Strength: C.plum, Other: '#a59ca8' };

// Hours each week, stacked by sport.
export function HoursChart({ weeks }) {
  const [w, setW] = useState(0);
  const H = 110, top = Math.max(1, ...weeks.map(x => x.total));
  const bw = w ? (w - (weeks.length - 1) * 2) / weeks.length : 0;
  const used = Object.keys(SPORT_COLORS).filter(s => weeks.some(x => x.hours[s]));
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <Svg width={w} height={H} accessibilityLabel={`Weekly training hours. Most: ${top.toFixed(1)} h.`}>
          {weeks.map((x, i) => {
            let yTop = H;
            return used.map(s => {
              const h = ((x.hours[s] || 0) / top) * (H - 4);
              if (!h) return null;
              yTop -= h;
              return <Path key={i + s} d={`M${i * (bw + 2)},${yTop + h}V${yTop}H${i * (bw + 2) + bw}V${yTop + h}Z`} fill={SPORT_COLORS[s]} />;
            });
          })}
        </Svg>
      )}
      <Row style={{ marginTop: 6, gap: 12 }}>
        {used.map(s => <Text key={s} style={{ fontSize: 13, color: C.ink }}><Text style={{ color: SPORT_COLORS[s] }}>■</Text> {s}</Text>)}
      </Row>
    </View>
  );
}
