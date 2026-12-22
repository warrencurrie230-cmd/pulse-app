// DISTANCE AND TIME: swim, bike and run totals with average pace or speed, all time and year by year.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { DISCIPLINES, allTime, avgPace, hours, kmText } from '../lib/totals';
import { Button, C, Card, H2, Row, Small } from '../components/ui';

const COL = { Swim: '#338ced', Bike: C.mid, Run: C.coral };
const NAME = { Swim: 'Swim', Bike: 'Bike', Run: 'Run' };

function Stat({ v, label }) {
  return <View style={{ minWidth: '45%', flex: 1, marginTop: 8 }}><Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{v}</Text><Small style={{ fontSize: 12 }}>{label}</Small></View>;
}

function SportCard({ sp, o, title }) {
  if (!o.n) return null;
  return (
    <Card style={{ borderLeftWidth: 5, borderLeftColor: COL[sp], marginTop: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>{NAME[sp]}</Text><Small>{title}</Small></Row>
      <Row style={{ flexWrap: 'wrap' }}>
        <Stat v={kmText(sp, o.km)} label="distance" />
        <Stat v={hours(o.secs)} label="moving time" />
        <Stat v={avgPace(sp, o.km, o.secs)} label={sp === 'Bike' ? 'average speed' : 'average pace'} />
        <Stat v={o.n.toLocaleString()} label="sessions" />
        {sp !== 'Swim' && o.elev > 0 && <Stat v={`${Math.round(o.elev).toLocaleString()} m`} label="climbing" />}
        <Stat v={kmText(sp, o.longest)} label="longest" />
      </Row>
      {o.inN > 0 && sp !== 'Swim' && (
        <Small style={{ marginTop: 8 }}>
          {sp === 'Bike' ? 'Outdoor only' : 'Outdoor only'}: {kmText(sp, o.km - o.inKm)} · {avgPace(sp, o.km - o.inKm, o.secs - o.inSecs)}. Indoor ({o.inN} {sp === 'Bike' ? 'trainer rides' : 'treadmill runs'}): {kmText(sp, o.inKm)} · {avgPace(sp, o.inKm, o.inSecs)}.
        </Small>
      )}
    </Card>
  );
}

export default function Totals() {
  const { data, creds, loadTotals } = useData();
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [year, setYear] = useState('all');
  const t = data.totals;
  const run = async force => { setErr(null); setBusy('Starting…'); const r = await loadTotals(force, y => setBusy(`Reading ${y}…`)); setBusy(null); if (!r.ok) setErr(r.error); };
  // On open: the first time reads your whole history, later just this year and last.
  useEffect(() => { if (creds) loadTotals(false, y => setBusy(`Reading ${y}…`)).then(r => { setBusy(null); if (!r.ok) setErr(r.error); }); }, [creds]); // eslint-disable-line react-hooks/exhaustive-deps -- on open, once logged in

  const years = Object.keys(t?.years || {}).sort((a, b) => b - a);
  const all = allTime(t?.years);
  const shown = year === 'all' ? all : t.years[year];
  const first = years[years.length - 1];

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      {!creds && <Small>Connect intervals.icu in Settings to see your totals.</Small>}
      {busy && <Small>Getting your history from intervals.icu: {busy}</Small>}
      {err && <Text style={{ color: C.low }}>{err}</Text>}
      {t && years.length > 0 && (<>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {['all', ...years].map(y => (
            <Pressable key={y} onPress={() => setYear(y)} accessibilityRole="button" accessibilityState={{ selected: year === y }}
              style={{ paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 999, backgroundColor: year === y ? C.plum : C.bg, borderWidth: 1.5, borderColor: year === y ? C.plum : C.line }}>
              <Text style={{ color: year === y ? '#fff' : C.ink, fontWeight: '600' }}>{y === 'all' ? 'All time' : y}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {DISCIPLINES.map(sp => <SportCard key={sp} sp={sp} o={shown.sports[sp]} title={year === 'all' ? `since ${first}` : year === String(new Date().getFullYear()) ? `${year} so far` : year} />)}
        {DISCIPLINES.every(sp => !shown.sports[sp].n) && <Small style={{ marginTop: 10 }}>No swims, rides or runs that year.</Small>}

        <H2>Year by year</H2>
        {DISCIPLINES.filter(sp => all.sports[sp].n).map(sp => (
          <Card key={sp} style={{ marginTop: 8 }}>
            <Text style={{ fontWeight: '800', color: COL[sp], marginBottom: 4 }}>{NAME[sp]}</Text>
            <Row style={{ flexWrap: 'nowrap', paddingVertical: 4 }}>
              {['Year', 'Distance', 'Time', sp === 'Bike' ? 'Speed' : 'Pace'].map((h, i) => <Text key={h} style={{ flex: i === 0 ? 0.7 : 1, color: C.mute, fontSize: 12, fontWeight: '600' }}>{h}</Text>)}
            </Row>
            {years.filter(y => t.years[y].sports[sp].n).map(y => { const o = t.years[y].sports[sp]; return (
              <Row key={y} style={{ flexWrap: 'nowrap', paddingVertical: 5, borderTopWidth: 1, borderTopColor: C.line }}>
                <Text style={{ flex: 0.7, color: C.ink, fontWeight: '700' }}>{y}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{kmText(sp, o.km)}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{hours(o.secs)}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{avgPace(sp, o.km, o.secs)}</Text>
              </Row>
            ); })}
          </Card>
        ))}
        <Small style={{ marginTop: 12 }}>Moving time and distance from intervals.icu, back to your first year there. Average pace or speed is total distance ÷ total moving time, so it includes easy sessions.{all.hidden ? ` ${all.hidden.toLocaleString()} activities couldn’t be counted: intervals.icu doesn’t share activities it got from Strava. Upload from Garmin straight to intervals.icu (or import your Garmin history there) to include them.` : ''}</Small>
        <Small style={{ marginTop: 6 }}>Updated {new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.</Small>
        <Button kind="ghost" title="Read my whole history again" style={{ marginTop: 8, alignSelf: 'flex-start' }} disabled={!!busy} onPress={() => run('all')} />
      </>)}
    </ScrollView>
  );
}
