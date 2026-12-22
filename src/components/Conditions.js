// The session map with conditions: the route coloured by wind, wind and swell arrows,
// then the weather, sea and tide during the session.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { clockOf, conditionsSummary } from '../lib/conditions';
import { RouteMap } from './RouteMap';
import { C, Row, Small } from './ui';

const WIND_COL = { head: C.low, tail: C.go, cross: C.mid, calm: '#a59ca8' };

function Tab({ label, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

// An arrow showing which way something is going (dir = where it comes from).
function Arrow({ from, color = C.ink, size = 18 }) {
  return <Text style={{ fontSize: size, color, transform: [{ rotate: `${(from + 180) % 360}deg` }], width: size, textAlign: 'center' }}>↑</Text>;
}

function Line2({ label, children }) {
  return (
    <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
      <Text style={{ width: 70, color: C.mute, fontSize: 13, fontWeight: '600' }}>{label}</Text>
      <View style={{ flex: 1 }}>{children}</View>
    </Row>
  );
}

// The day's tide curve with high/low marks and the session shaded.
function TideChart({ tide, t0, t1, w = 300 }) {
  const pts = tide.curve;
  if (pts.length < 6) return null;
  const H = 90, pad = 14, x0 = pts[0].ms, x1 = pts[pts.length - 1].ms;
  const lo = Math.min(...pts.map(p => p.h)), hi = Math.max(...pts.map(p => p.h)), span = hi - lo || 1;
  const X = ms => ((ms - x0) / (x1 - x0)) * w, Y = h => pad + (1 - (h - lo) / span) * (H - 2 * pad);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.ms).toFixed(1)},${Y(p.h).toFixed(1)}`).join(' ');
  const sx = Math.max(0, X(t0)), ex = Math.min(w, X(t1));
  return (
    <Svg width={w} height={H + 14} accessibilityLabel="Tide through the day">
      {ex > sx && <Rect x={sx} y={0} width={Math.max(2, ex - sx)} height={H} fill={C.coral} opacity={0.15} />}
      <Path d={d} stroke="#338ced" strokeWidth={2.5} fill="none" />
      {tide.day.filter(t => t.ms >= x0 && t.ms <= x1).map(t => (
        <SvgText key={t.ms} x={Math.min(w - 30, Math.max(2, X(t.ms) - 16))} y={t.kind === 'High' ? Y(t.h) - 4 : Y(t.h) + 12} fontSize={10} fill={C.mute}>{clockOf(t.ms)}</SvgText>
      ))}
      {[6, 12, 18].map(hh => { const ms = x0 + hh * 3600e3; return <Line key={hh} x1={X(ms)} x2={X(ms)} y1={H} y2={H + 4} stroke={C.mute} />; })}
      {[0, 6, 12, 18].map(hh => <SvgText key={hh} x={X(x0 + hh * 3600e3) + 2} y={H + 13} fontSize={9} fill={C.mute}>{hh === 0 ? 'midnight' : hh === 12 ? 'noon' : `${hh > 12 ? hh - 12 : hh}${hh < 12 ? 'am' : 'pm'}`}</SvgText>)}
      {pts.length > 0 && <Circle cx={X(Math.min(Math.max(t0, x0), x1))} cy={Y(tide.now)} r={4} fill={C.coral} />}
    </Svg>
  );
}

export function SessionMap({ route, cond, busy, onRefresh }) {
  const [view, setView] = useState('wind');
  const [cw, setCw] = useState(0);
  const sum = useMemo(() => (cond && !cond.err ? conditionsSummary(cond, route) : null), [cond, route]);
  const segs = useMemo(() => (view === 'wind' && sum?.wind ? sum.wind.segs.map(s => ({ a: s.a, b: s.b, color: WIND_COL[s.kind] })) : null), [view, sum]);
  const arrows = useMemo(() => {
    const a = [];
    if (sum?.weather) a.push({ from: sum.weather.dir, color: '#2370cd', label: `Wind ${sum.weather.wind} km/h` });
    if (sum?.sea?.swellDir != null) a.push({ from: sum.sea.swellDir, color: '#0e3d7e', label: `Swell ${sum.sea.swell} m` });
    return a;
  }, [sum]);
  const w = sum?.weather, sea = sum?.sea, tide = sum?.tide, wind = sum?.wind;

  return (
    <View>
      {wind && (
        <Row style={{ marginBottom: 8 }}>
          <Tab label="Wind on route" on={view === 'wind'} onPress={() => setView('wind')} />
          <Tab label="Plain route" on={view === 'plain'} onPress={() => setView('plain')} />
        </Row>
      )}
      <RouteMap route={route} segs={segs} arrows={arrows}
        legend={segs ? 'Red: headwind · green: tailwind · amber: crosswind.' : null} />

      <View style={{ marginTop: 12 }} onLayout={e => setCw(e.nativeEvent.layout.width)}>
        {busy && !sum && <Small>Getting the weather, sea and tide for this session…</Small>}
        {cond?.err && <Small>{cond.err === 'none' ? 'No weather data for this session.' : `Couldn’t get the conditions (${cond.err}).`} <Text style={{ color: C.coral }} onPress={onRefresh}>Try again</Text></Small>}
        {w && (
          <Line2 label="Weather">
            <Text style={{ color: C.ink, fontWeight: '600' }}>{w.icon} {w.temp}°C, {w.words}</Text>
            <Small>Feels {w.feels}°C · humidity {w.hum}% · {w.rain ? `${w.rain} mm rain` : 'dry'}{sum.end ? ` · at the end ${sum.end.temp}°C` : ''}</Small>
          </Line2>
        )}
        {w && (
          <Line2 label="Wind">
            <Row style={{ flexWrap: 'nowrap', gap: 6 }}>
              <Arrow from={w.dir} color="#2370cd" />
              <Text style={{ color: C.ink, fontWeight: '600', flex: 1 }}>From the {w.from}, {w.wind} km/h, gusts {w.gust}</Text>
            </Row>
            {sum.end && sum.end.from !== w.from && <Small>Swung to the {sum.end.from} ({sum.end.wind} km/h) by the end.</Small>}
            {wind && <Small>Headwind {wind.share.head}% of the way · tailwind {wind.share.tail}% · crosswind {wind.share.cross}%</Small>}
            {wind?.halves && <Small style={{ color: C.ink }}>{wind.halves}</Small>}
          </Line2>
        )}
        {sea && (
          <Line2 label="Sea">
            <Row style={{ flexWrap: 'nowrap', gap: 6 }}>
              {sea.swellDir != null && <Arrow from={sea.swellDir} color="#0e3d7e" />}
              <Text style={{ color: C.ink, fontWeight: '600', flex: 1 }}>Swell {sea.swell ?? '?'} m from the {sea.swellFrom ?? '?'}, every {sea.swellPer ?? '?'} s</Text>
            </Row>
            <Small>Waves {sea.wave ?? '?'} m · sea {sea.temp ?? '?'}°C{cond.seaKm != null ? ` · measured ${cond.seaKm} km offshore` : ''}</Small>
          </Line2>
        )}
        {tide && (
          <Line2 label="Tide">
            <Text style={{ color: C.ink, fontWeight: '600' }}>{tide.rising ? 'Rising ↗' : 'Falling ↘'} at the start ({tide.nowText})</Text>
            <Small>{tide.day.filter(t => new Date(t.ms).toDateString() === new Date(cond.t0).toDateString()).map(t => `${t.kind} ${clockOf(t.ms)}`).join(' · ')}</Small>
            {cw > 90 && <View style={{ marginTop: 6 }}><TideChart tide={tide} t0={cond.t0} t1={cond.t1} w={cw - 74} /></View>}
          </Line2>
        )}
        {(w || sea) && <Small style={{ marginTop: 6 }}>From Open-Meteo weather and ocean models for where and when you trained. Tides are modelled: a guide, not a tide table for safety at sea.</Small>}
      </View>
    </View>
  );
}
