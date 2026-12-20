// Drawings: the readiness ring, line/bar charts and tab icons.
import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as RawSvgText } from 'react-native-svg';
import { C } from './ui';
import { fmtDay } from '../lib/dates';

// Use the normal app font for chart labels (web would otherwise pick a serif font).
const FONT = Platform.OS === 'web' ? 'system-ui, sans-serif' : undefined;
const SvgText = props => <RawSvgText fontFamily={FONT} {...props} />;

export function Ring({ r }) {
  const R = 52, L = 2 * Math.PI * R, sc = r ? r.score : 0;
  return (
    <Svg width={132} height={132} viewBox="0 0 132 132">
      <Circle cx={66} cy={66} r={R} fill="none" stroke="#ffffff" strokeOpacity={0.15} strokeWidth={13} />
      <Circle cx={66} cy={66} r={R} fill="none" stroke={r ? C[r.lvl] : 'transparent'} strokeWidth={13} strokeLinecap="round"
        strokeDasharray={`${(L * sc) / 100} ${L}`} transform="rotate(-90 66 66)" />
      <SvgText x={66} y={74} textAnchor="middle" fontSize={38} fontWeight="800" fill="#fff">{r ? String(sc) : '–'}</SvgText>
      <SvgText x={66} y={96} textAnchor="middle" fontSize={12} fill="#fff" opacity={0.7}>readiness</SvgText>
    </Svg>
  );
}

// data: [{k: 'YYYY-MM-DD', v: number|null}], drawn to fit the width it's given.
export function Chart({ data, color = C.coral, unit = '', bars = false, band = null, height = 160 }) {
  const [W, setW] = useState(0);
  const pts = data.map((d, i) => ({ ...d, i })).filter(d => d.v != null);
  const T = 16, B = 22, Lp = 36, Rp = 12, H = height;
  let body = null;
  if (W && pts.length >= 2) {
    const vs = pts.map(p => p.v);
    let lo = Math.min(...vs, ...(band || [])), hi = Math.max(...vs, ...(band || []));
    const sp = hi - lo || 1; lo -= sp * 0.15; hi += sp * 0.15; if (bars) lo = 0;
    const x = i => Lp + ((W - Lp - Rp) * i) / Math.max(1, data.length - 1);
    const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const last = pts[pts.length - 1], bw = Math.max(3, ((W - Lp - Rp) / data.length) * 0.62);
    body = (
      <>
        {[0.2, 0.5, 0.8].map(f => { const g = lo + (hi - lo) * f; return [
          <Line key={'l' + f} x1={Lp} x2={W - Rp} y1={y(g)} y2={y(g)} stroke={C.line} />,
          <SvgText key={'t' + f} x={0} y={y(g) + 4} fontSize={11} fill={C.mute}>{String(Math.round(g * 10) / 10)}</SvgText>]; })}
        {band && <Rect x={Lp} width={W - Lp - Rp} y={y(band[1])} height={Math.max(1, y(band[0]) - y(band[1]))} fill={C.go} opacity={0.14} />}
        {band && <SvgText x={Lp + 4} y={y(band[0]) + 14} fontSize={11} fill={C.mute}>your normal range</SvgText>}
        {bars
          ? pts.map(p => <Rect key={p.k} x={x(p.i) - bw / 2} y={y(p.v)} width={bw} height={H - B - y(p.v)} rx={3} fill={color} />)
          : <Path d={pts.map((p, j) => `${j ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />}
        {!bars && <Circle cx={x(last.i)} cy={y(last.v)} r={5} fill={color} />}
        <SvgText x={x(last.i) + (bars ? 4 : -8)} y={y(last.v) - 9} textAnchor="end" fontSize={13} fontWeight="600" fill={C.ink}>{`${last.v}${unit}`}</SvgText>
        <SvgText x={Lp} y={H - 4} fontSize={11} fill={C.mute}>{fmtDay(data[0].k)}</SvgText>
        <SvgText x={W - Rp} y={H - 4} fontSize={11} fill={C.mute} textAnchor="end">{fmtDay(data[data.length - 1].k)}</SvgText>
      </>
    );
  } else if (W) {
    body = <SvgText x={0} y={H / 2} fontSize={13} fill={C.mute}>Not enough data yet.</SvgText>;
  }
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: H }}>
      {W > 0 && <Svg width={W} height={H}>{body}</Svg>}
    </View>
  );
}

const ICONS = {
  today: ['M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16', 'M12 8v4l3 2'],
  coach: ['M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z', 'M7 11h2l1.5-2.5 2 5 1.5-2.5h3'],
  train: ['M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12'],
  food: ['M7 3v8a2 2 0 0 0 2 2v8M5 3v5a2 2 0 0 0 4 0V3', 'M17 21V3c-2 0-4 2.5-4 7h4'],
  log: ['M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
  progress: ['M4 19V5M4 19h16M8 15l4-4 3 3 5-6'],
  health: ['M20 8.5c0 5-8 10.5-8 10.5S4 13.5 4 8.5A4 4 0 0 1 12 6a4 4 0 0 1 8 2.5Z', 'M7 12h3l1.5-2 2 4 1.5-2H17'],
  gear: ['M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z'],
};
export function Icon({ name, color, size = 24 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name].map(d => <Path key={d} d={d} />)}
    </Svg>
  );
}
