// The session map with conditions: the route coloured by wind, wind and swell arrows,
// then the weather, sea and tide during the session.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { bestDirection, clockOf, conditionsSummary, forecastCond } from '../lib/conditions';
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
export function TideChart({ tide, t0, t1, w = 300 }) {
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

export function SessionMap({ route, cond, busy, onRefresh, onSaveRoute, saved }) {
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
      {onSaveRoute && (saved
        ? <Small style={{ marginTop: 4, color: C.go }}>✓ Saved to your routes: the Weather screen shows the forecast wind along it.</Small>
        : <Pressable onPress={onSaveRoute} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: C.coral, fontWeight: '700' }}>+ Save as one of my routes (for weather advice)</Text></Pressable>)}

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

// Weather screen: the sea and tide for a planned start time, and forecast wind along your saved routes.
export function ForecastConditions({ hours, sea, seaKm, i, min, sport, routes }) {
  const tracks = (routes || []).filter(r => r.track?.length > 2);
  const [pick, setPick] = useState(null);
  const [cw, setCw] = useState(0);
  const cond = useMemo(() => forecastCond(hours, sea, i, min), [hours, sea, i, min]);
  const sum = useMemo(() => (cond ? conditionsSummary(cond, null) : null), [cond]);
  const rt = useMemo(() => {
    const list = (routes || []).filter(x => x.track?.length > 2);
    const r = list.find(x => x.name === pick) || list[0];
    if (!r) return {};
    const dir = cond && sport !== 'swim' ? bestDirection(r.track, cond) : null;
    const track = dir?.pick === 'reverse' ? [...r.track].reverse() : r.track;
    const wr = dir ? (dir.pick === 'reverse' ? dir.reverse : dir.forward) : null;
    return { r, dir, track, wr, segs: wr ? wr.segs.map(x => ({ a: x.a, b: x.b, color: WIND_COL[x.kind] })) : null };
  }, [routes, pick, cond, sport]);
  const { r, dir, track, wr, segs } = rt;
  const arrows = useMemo(() => (sum?.weather ? [{ from: sum.weather.dir, color: '#2370cd', label: `Wind ${sum.weather.wind} km/h` }, ...(sum.sea?.swellDir != null ? [{ from: sum.sea.swellDir, color: '#0e3d7e', label: `Swell ${sum.sea.swell} m` }] : [])] : []), [sum]);
  const s = sum?.sea, tide = sum?.tide;
  const lowTide = tide?.day?.find(t => t.kind === 'Low' && Math.abs(t.ms - cond.t0) < 2.5 * 3600e3);

  return (
    <View onLayout={e => setCw(e.nativeEvent.layout.width)}>
      {(s || tide) && (
        <View style={{ marginTop: 12 }}>
          <Text style={{ fontWeight: '700', color: C.ink, marginBottom: 2 }}>Sea and tide at {clockOf(cond.t0)}</Text>
          {s && (
            <Line2 label="Sea">
              <Row style={{ flexWrap: 'nowrap', gap: 6 }}>
                {s.swellDir != null && <Arrow from={s.swellDir} color="#0e3d7e" />}
                <Text style={{ color: C.ink, fontWeight: '600', flex: 1 }}>Swell {s.swell ?? '?'} m from the {s.swellFrom ?? '?'}, every {s.swellPer ?? '?'} s</Text>
              </Row>
              <Small>Waves {s.wave ?? '?'} m · sea {s.temp ?? '?'}°C{seaKm != null ? ` · ${seaKm} km offshore` : ''}</Small>
            </Line2>
          )}
          {tide && (
            <Line2 label="Tide">
              <Text style={{ color: C.ink, fontWeight: '600' }}>{tide.rising ? 'Rising ↗' : 'Falling ↘'} ({tide.nowText}){tide.next ? ` · ${tide.next.kind.toLowerCase()} at ${clockOf(tide.next.ms)}` : ''}</Text>
              {sport === 'run' && lowTide && <Small style={{ color: C.go }}>Low tide at {clockOf(lowTide.ms)}: firm, wide sand for a beach run.</Small>}
              {sport === 'swim' && <Small>{tide.rising ? 'Incoming tide: currents usually push towards the shore.' : 'Outgoing tide: watch for currents pulling out, especially near river mouths and rips.'}</Small>}
              {cw > 90 && <View style={{ marginTop: 6 }}><TideChart tide={tide} t0={cond.t0} t1={cond.t1} w={cw - 74} /></View>}
            </Line2>
          )}
        </View>
      )}
      {tracks.length > 0 && sport !== 'swim' && r && (
        <View style={{ marginTop: 14 }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>Wind along your route</Text>
          {tracks.length > 1 && <Row style={{ marginVertical: 8 }}>{tracks.map(x => <Tab key={x.name} label={x.name} on={x.name === r.name} onPress={() => setPick(x.name)} />)}</Row>}
          {dir && <Text style={{ color: C.ink, marginVertical: 6 }}>{dir.close ? `${r.name}: the wind makes little difference which way round.` : dir.pick === 'reverse' ? `${r.name}: do it the opposite way to last time, so the wind is behind you in the second half.` : `${r.name}: go the same way as last time, so the wind is behind you in the second half.`}</Text>}
          {track && <RouteMap route={track} segs={segs} arrows={arrows} height={240} legend="Forecast wind for your start time. Red: headwind · green: tailwind · amber: crosswind." />}
          {wr && <Small style={{ marginTop: 4 }}>Headwind {wr.share.head}% of the way · tailwind {wr.share.tail}% · crosswind {wr.share.cross}%</Small>}
          {wr?.halves && <Small style={{ color: C.ink }}>{wr.halves}</Small>}
        </View>
      )}
    </View>
  );
}
