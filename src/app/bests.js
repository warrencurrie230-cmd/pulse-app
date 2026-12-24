// PERSONAL BESTS: bike power for each duration, run and swim times for each distance, and FTP over time.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Line, Polyline, Text as SvgText } from 'react-native-svg';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { PERIODS, fasterOf, fmtDur, ftpHistory, owFromSessions, paceOf, stravaBests } from '../lib/bests';
import { isOpenWater } from '../lib/bricks';
import { distText } from '../lib/distance';
import { addDays, fmtDay, key } from '../lib/dates';
import { Button, C, Card, H2, Row, Small } from '../components/ui';

const SPORTS = [['bike', 'Bike', C.mid], ['run', 'Run', C.coral], ['swim', 'Swim', '#338ced'], ['ow', 'Open water', '#0e3d7e']];

function Chip({ on, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

// Power curve: watts against duration (log scale), all time and the last 90 days.
function PowerCurve({ all, recent, w }) {
  const H = 150, L = 34, lines = [[all, C.ink], [recent, C.mid]].filter(x => x[0]?.length);
  if (!lines.length) return null;
  const pts = lines.flatMap(x => x[0]).filter(p => p[0] >= 5 && p[0] <= 7200);
  const max = Math.max(...pts.map(p => p[1])), lo = Math.log(5), hi = Math.log(7200);
  const X = s => L + ((Math.log(s) - lo) / (hi - lo)) * (w - L - 6), Y = v => 6 + (1 - v / max) * (H - 12);
  const thin = c => c.filter(p => p[0] >= 5 && p[0] <= 7200).filter((p, i, a) => i === 0 || i === a.length - 1 || X(p[0]) - X(a[i - 1][0]) > 1.5);
  return (
    <Svg width={w} height={H + 16} accessibilityLabel="Power curve: best watts for every duration">
      {[0.25, 0.5, 0.75, 1].map(f => <Line key={f} x1={L} x2={w - 6} y1={Y(max * f)} y2={Y(max * f)} stroke={C.line} strokeWidth={1} />)}
      {[0.5, 1].map(f => <SvgText key={'t' + f} x={0} y={Y(max * f) + 3} fontSize={9} fill={C.mute}>{Math.round(max * f)}</SvgText>)}
      {lines.map(([c, col], i) => <Polyline key={i} points={thin(c).map(p => `${X(p[0])},${Y(p[1])}`).join(' ')} fill="none" stroke={col} strokeWidth={2} />)}
      {[[5, '5s'], [60, '1m'], [300, '5m'], [1200, '20m'], [3600, '1h']].map(([s, l]) => <SvgText key={l} x={X(s)} y={H + 13} fontSize={9} fill={C.mute} textAnchor="middle">{l}</SvgText>)}
    </Svg>
  );
}

export default function Bests() {
  const { data, creds, loadBests } = useData();
  const [sport, setSport] = useState('bike');
  const [per, setPer] = useState('all');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [cw, setCw] = useState(0);
  const get = force => { setBusy(true); setErr(null); loadBests(force).then(r => { setBusy(false); if (!r.ok) setErr(r.error); }); };
  useEffect(() => { if (creds) loadBests(false).then(r => { if (!r.ok) setErr(r.error); }); }, [creds]); // eslint-disable-line react-hooks/exhaustive-deps -- on open, once logged in
  const b = data.bests;
  // open water: intervals.icu's best efforts, or (if it has none) worked out from whole swims
  const owSwims = (data.activities || []).filter(isOpenWater);
  const from = per === '1y' ? key(addDays(new Date(), -365)) : per === '90d' ? key(addDays(new Date(), -90)) : null;
  const owWhole = sport === 'ow' ? owFromSessions(owSwims, from) : null;
  const curvePts = b?.[sport]?.[per]?.points || [];
  const sv = data.strava?.rows, fromSv = (f) => (sport === 'bike' ? [] : stravaBests(sv, sport, f));
  const pts = fasterOf(sport === 'ow' && !curvePts.length ? owWhole.points : curvePts, fromSv(from));
  const ftp = ftpHistory(data.activities);
  const all = fasterOf(b?.[sport]?.all?.points?.length ? b[sport].all.points : sport === 'ow' ? owFromSessions(owSwims).points : [], fromSv(null));
  const same = (x, y) => (x?.id ? x.id === y?.id : x?.strava && y?.strava && x.date === y.date && x.name === y.name);
  const isBest = p => per !== 'all' && all.some(a => a.label === p.label && same(a.by, p.by));

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Row>{SPORTS.map(([k, l]) => <Chip key={k} label={l} on={sport === k} onPress={() => setSport(k)} />)}</Row>
      <Row style={{ marginTop: 8 }}>{PERIODS.map(([k, l]) => <Chip key={k} label={l} on={per === k} onPress={() => setPer(k)} />)}</Row>

      {!creds && <Small style={{ marginTop: 14 }}>Connect intervals.icu in Settings to see your best efforts.</Small>}
      {creds && !b && sport !== 'ow' && <Small style={{ marginTop: 14 }}>{err || 'Getting your best efforts from intervals.icu…'}</Small>}

      {(b || (sport === 'ow' && owSwims.length > 0) || (sv && sport !== 'bike')) && (
        <Card style={{ marginTop: 14 }}>
          {!pts.length && <Small>No {sport === 'bike' ? 'power data from rides' : sport === 'run' ? 'runs with distance' : sport === 'ow' ? 'open-water swims with distance' : 'swims with distance'} in this period.</Small>}
          {pts.length > 0 && (
            <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
              <Text style={{ flex: 1, color: C.mute, fontSize: 12, fontWeight: '600' }}>{sport === 'bike' ? 'Duration' : 'Distance'}</Text>
              <Text style={{ width: 90, color: C.mute, fontSize: 12, fontWeight: '600', textAlign: 'right' }}>{sport === 'bike' ? 'Watts' : 'Time'}</Text>
              <Text style={{ width: 80, color: C.mute, fontSize: 12, fontWeight: '600', textAlign: 'right' }}>{sport === 'bike' ? 'W/kg' : sport === 'run' ? 'per km' : 'per 100 m'}</Text>
            </Row>
          )}
          {pts.map(p => (
            <Pressable key={p.label} disabled={!p.by?.id} onPress={() => router.push(`/review/${p.by.id}`)} accessibilityRole={p.by?.id ? 'button' : undefined}
              style={{ paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line }}>
              <Row style={{ flexWrap: 'nowrap' }}>
                <Text style={{ flex: 1, color: C.ink, fontWeight: '700' }}>{p.label}{isBest(p) ? ' 🏆' : ''}</Text>
                <Text style={{ width: 90, color: C.ink, fontWeight: '800', textAlign: 'right', fontVariant: ['tabular-nums'] }}>{sport === 'bike' ? `${p.watts} W` : fmtDur(p.secs)}</Text>
                <Text style={{ width: 80, color: C.mute, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{sport === 'bike' ? (p.wkg ?? '–') : paceOf(p.secs, p.m, sport === 'run' ? 1000 : 100)}</Text>
              </Row>
              {p.by && <Small style={{ fontSize: 12 }}>{p.by.date ? fmtDay(p.by.date) + ' ' + p.by.date.slice(0, 4) : ''}{p.by.name ? ` · ${p.by.name}` : ''}{p.by.strava ? ' · from Strava' : ' ›'}</Small>}
            </Pressable>
          ))}
          {per !== 'all' && pts.some(isBest) && <Small style={{ marginTop: 6 }}>🏆 also your all-time best.</Small>}
          {pts.some(p => p.by?.strava) && <Small style={{ marginTop: 6 }}>“From Strava”: a whole session from your Strava history, at its average pace (the fastest session at least that long). Strava’s archive only has each session’s total, so a fast stretch inside a longer session isn’t counted there; intervals.icu’s best efforts cover that for your recent sessions.</Small>}
          {sport === 'ow' && pts.some(p => p.whole && !p.by?.strava) && <Small style={{ marginTop: 6 }}>Worked out from your whole open-water swims (the fastest swim at least that long, at its average pace), as intervals.icu has no open-water best efforts for this period. Times inside a longer swim aren’t counted, so these are a little slower than true bests.</Small>}
        </Card>
      )}

      {sport === 'ow' && owWhole?.count > 0 && (<>
        <H2>Open-water swims</H2>
        <Card>
          <Row style={{ flexWrap: 'nowrap' }}><Text style={{ flex: 1, color: C.ink }}>Swims in this period</Text><Text style={{ color: C.ink, fontWeight: '800' }}>{owWhole.count}</Text></Row>
          {owWhole.longest && (
            <Pressable onPress={() => router.push(`/review/${owWhole.longest.id}`)} accessibilityRole="button" style={{ paddingTop: 7, marginTop: 7, borderTopWidth: 1, borderTopColor: C.line }}>
              <Row style={{ flexWrap: 'nowrap' }}><Text style={{ flex: 1, color: C.ink }}>Longest swim</Text><Text style={{ color: C.ink, fontWeight: '800' }}>{distText(owWhole.longest.km, true)}</Text></Row>
              <Small style={{ fontSize: 12 }}>{fmtDay(owWhole.longest.date)} {owWhole.longest.date.slice(0, 4)} · {fmtDur(owWhole.longest.min * 60)} · {owWhole.longest.name} ›</Small>
            </Pressable>
          )}
        </Card>
      </>)}

      {b && sport === 'bike' && (b.bike?.all?.curve?.length > 0) && (<>
        <H2>Power curve</H2>
        <Card>
          <View onLayout={e => setCw(e.nativeEvent.layout.width)}>{cw > 0 && <PowerCurve all={b.bike.all?.curve} recent={b.bike['90d']?.curve} w={cw} />}</View>
          <Small style={{ marginTop: 4 }}>Your best watts for every length of effort. Dark: all time. Gold: last 90 days. Where gold is close to dark, you’re near your best form.</Small>
        </Card>
      </>)}

      {sport === 'bike' && ftp.length > 0 && (<>
        <H2>FTP over time</H2>
        <Card>
          {ftp.slice().reverse().slice(0, 12).map((f, i, a) => (
            <Row key={f.date} style={{ flexWrap: 'nowrap', paddingVertical: 5, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <Text style={{ flex: 1, color: C.ink }}>From {fmtDay(f.date)} {f.date.slice(0, 4)}</Text>
              <Text style={{ color: C.ink, fontWeight: '800' }}>{f.ftp} W</Text>
              <Text style={{ width: 60, textAlign: 'right', color: a[i + 1] ? (f.ftp > a[i + 1].ftp ? C.go : C.low) : C.mute }}>{a[i + 1] ? `${f.ftp > a[i + 1].ftp ? '+' : ''}${f.ftp - a[i + 1].ftp}` : ''}</Text>
            </Row>
          ))}
          <Small style={{ marginTop: 4 }}>The FTP set in intervals.icu when each ride was done (from your synced rides).</Small>
        </Card>
      </>)}

      {creds && <Button kind="ghost" title={busy ? 'Getting your bests…' : 'Refresh from intervals.icu'} disabled={busy} style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => get(true)} />}
      {b && err && <Small style={{ color: C.low, marginTop: 6 }}>{err}</Small>}
      {b && <Small style={{ marginTop: 8 }}>Best efforts within any session, worked out by intervals.icu from your watch files (so a fast 5 km inside a 10 km run counts). Updated {new Date(b.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Sessions imported from Strava may be missing.</Small>}
    </ScrollView>
  );
}
