// Performance pieces: zone bars, the fitness forecast chart and the race card.
import { goalText } from '../lib/races';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Line, Path, Text as RawSvgText } from 'react-native-svg';
import { C, Row, Small } from './ui';
import { fmtDay } from '../lib/dates';
import { ZONE_NAMES, hm, zoneColor, zoneRange } from '../lib/performance';

const FONT = Platform.OS === 'web' ? 'system-ui, sans-serif' : undefined;
const SvgText = props => <RawSvgText fontFamily={FONT} {...props} />;

// A stacked bar of time in zones (2px gaps between zones), with a row per zone underneath.
export function ZoneBar({ z, field, ftp, pace, compact }) {
  if (!z?.all) return <Small>No {{ hrZ: 'heart-rate', pwrZ: 'power', paceZ: 'pace' }[field]} zone data for this period.</Small>;
  // Zones above 5 share the darkest colour in the bar; each still gets its own row.
  const shown = z.secs.map((s, i) => ({ s, i })).filter(x => x.s > 0);
  return (
    <View>
      <View style={{ flexDirection: 'row', height: 18, gap: 2, borderRadius: 4, overflow: 'hidden' }} accessibilityLabel={`Time in zones: ${shown.map(x => `zone ${x.i + 1} ${Math.round((x.s / z.all) * 100)} percent`).join(', ')}`}>
        {shown.map(x => <View key={x.i} style={{ flex: x.s, backgroundColor: zoneColor(x.i) }} />)}
      </View>
      {!compact && <Small style={{ fontSize: 12, marginTop: 4 }}>{hm(z.all)} over {z.n} session{z.n === 1 ? '' : 's'}</Small>}
      <View style={{ marginTop: 6 }}>
        {z.secs.map((s, i) => (
          <Row key={i} style={{ flexWrap: 'nowrap', paddingVertical: 3 }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: zoneColor(i), marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontSize: 14 }}><Text style={{ fontWeight: '700' }}>Z{i + 1}</Text> {ZONE_NAMES[i] || ''}</Text>
              {zoneRange(z, i, field, ftp, pace) ? <Text style={{ color: C.mute, fontSize: 12 }}>{zoneRange(z, i, field, ftp, pace)}</Text> : null}
            </View>
            <Text style={{ color: C.ink, fontSize: 14, fontVariant: ['tabular-nums'] }}>{hm(s)}</Text>
            <Text style={{ width: 44, textAlign: 'right', color: C.mute, fontSize: 13, fontVariant: ['tabular-nums'] }}>{Math.round((s / z.all) * 100)}%</Text>
          </Row>
        ))}
      </View>
    </View>
  );
}

// Fitness (CTL): solid for what's happened, dashed for the forecast, and a dashed marker on race day.
export function FitnessChart({ fc, race }) {
  const [W, setW] = useState(0);
  const H = 180, T = 18, B = 22, Lp = 30, Rp = 10;
  const pts = [...fc.actual.map(p => ({ ...p, f: false })), ...fc.proj.map(p => ({ ...p, f: true }))];
  let body = null;
  if (W && pts.length >= 2) {
    const vs = pts.map(p => p.ctl);
    let lo = Math.min(...vs), hi = Math.max(...vs, race?.ctl || 0);
    const sp = hi - lo || 1; lo = Math.max(0, lo - sp * 0.2); hi += sp * 0.15;
    const x = i => Lp + ((W - Lp - Rp) * i) / (pts.length - 1);
    const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const path = list => list.map((p, j) => `${j ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.ctl).toFixed(1)}`).join('');
    const idx = pts.map((p, i) => ({ ...p, i }));
    const past = idx.filter(p => !p.f), fut = idx.filter(p => p.f);
    const joint = past.length ? [past[past.length - 1], ...fut] : fut;
    const ri = race ? idx.findIndex(p => p.k === race.date) : -1;
    const nowP = past[past.length - 1];
    body = (
      <>
        {[0.25, 0.75].map(f => { const g = lo + (hi - lo) * f; return [
          <Line key={'g' + f} x1={Lp} x2={W - Rp} y1={y(g)} y2={y(g)} stroke={C.line} strokeWidth={1} />,
          <SvgText key={'t' + f} x={0} y={y(g) + 4} fontSize={11} fill={C.mute}>{String(Math.round(g))}</SvgText>]; })}
        {race?.ctl && <Line x1={Lp} x2={W - Rp} y1={y(race.ctl)} y2={y(race.ctl)} stroke={C.mute} strokeWidth={1.5} strokeDasharray="6 4" />}
        {race?.ctl && <SvgText x={Lp + 2} y={y(race.ctl) - 5} fontSize={11} fill={C.mute}>{`race target ${race.ctl}`}</SvgText>}
        {ri >= 0 && <Line x1={x(ri)} x2={x(ri)} y1={T} y2={H - B} stroke={C.mute} strokeWidth={1.5} strokeDasharray="6 4" />}
        {ri >= 0 && <SvgText x={x(ri) - 4} y={T - 4} fontSize={11} fill={C.ink} textAnchor="end">{`Race ${Math.round(idx[ri].ctl)}`}</SvgText>}
        {past.length > 1 && <Path d={path(past)} fill="none" stroke={C.plum} strokeWidth={2} strokeLinejoin="round" />}
        {joint.length > 1 && <Path d={path(joint)} fill="none" stroke={C.plum} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" opacity={0.75} />}
        {nowP && <SvgText x={x(nowP.i)} y={y(nowP.ctl) - 8} fontSize={12} fontWeight="600" fill={C.ink} textAnchor="middle">{`${Math.round(nowP.ctl)} now`}</SvgText>}
        <SvgText x={Lp} y={H - 4} fontSize={11} fill={C.mute}>{fmtDay(pts[0].k)}</SvgText>
        <SvgText x={W - Rp} y={H - 4} fontSize={11} fill={C.mute} textAnchor="end">{fmtDay(pts[pts.length - 1].k)}</SvgText>
      </>
    );
  }
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: H, marginTop: 10 }}
      accessibilityLabel={`Fitness ${Math.round(fc.now.ctl)} now${fc.proj.length ? `, forecast ${Math.round(fc.proj[fc.proj.length - 1].ctl)} by ${fmtDay(fc.proj[fc.proj.length - 1].k)}` : ''}`}>
      {W > 0 && <Svg width={W} height={H}>{body}</Svg>}
    </View>
  );
}

// Race countdown and readiness, for Today and Progress.
export function RaceCard({ rr, race, onPress = () => router.push('/performance') }) {
  if (!race) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 10 }}>
        <Small>🏁 Add your next race to see race readiness, predicted times and your fitness on race day ›</Small>
      </Pressable>
    );
  }
  if (!rr) return null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, marginTop: 12, borderLeftWidth: 5, borderLeftColor: C[rr.lvl] }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>{race.name || rr.R.label}</Text>
          <Small>{rr.daysTo > 0 ? `${rr.daysTo} days to go` : rr.daysTo === 0 ? 'Race day!' : 'Race done'} · {fmtDay(race.date)}{goalText(race.goal) ? ` · Goal: ${goalText(race.goal)}` : ''}</Small>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: C.ink }}>{rr.score}</Text>
          <Small style={{ fontSize: 12 }}>race readiness</Small>
        </View>
      </Row>
      <Small style={{ marginTop: 6 }}>{rr.tip} ›</Small>
    </Pressable>
  );
}
