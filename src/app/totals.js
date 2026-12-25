// DISTANCE AND TIME: swim, bike and run totals with average pace or speed, all time and year by year.
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { DISCIPLINES, allTime, avgPace, hours, kmText } from '../lib/totals';
import { readStravaFile, withStrava } from '../lib/stravaimport';
import { Button, C, Card, Field, H2, Row, Small } from '../components/ui';

const COL = { Swim: '#338ced', Bike: C.mid, Run: C.coral, Row: '#2f9e8f', Paddle: '#d9a13b' };
const NAME = { Swim: 'Swim', Bike: 'Bike', Run: 'Run', Row: 'Rowing', Paddle: 'Kayak and paddling' };
const INDOOR = { Bike: 'trainer rides', Run: 'treadmill runs', Row: 'indoor rows', Paddle: 'indoor sessions' };
const SPEED = sp => sp === 'Bike' || sp === 'Paddle';

function Stat({ v, label }) {
  return <View style={{ minWidth: '45%', flex: 1, marginTop: 8 }}><Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{v}</Text><Small style={{ fontSize: 12 }}>{label}</Small></View>;
}

function SportCard({ sp, o, title }) {
  if (!o?.n) return null;
  return (
    <Card style={{ borderLeftWidth: 5, borderLeftColor: COL[sp], marginTop: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '800', fontSize: 17, color: C.ink }}>{NAME[sp]}</Text><Small>{title}</Small></Row>
      <Row style={{ flexWrap: 'wrap' }}>
        <Stat v={kmText(sp, o.km)} label="distance" />
        <Stat v={hours(o.secs)} label="moving time" />
        <Stat v={avgPace(sp, o.km, o.secs)} label={SPEED(sp) ? 'average speed' : 'average pace'} />
        <Stat v={o.n.toLocaleString()} label="sessions" />
        {(sp === 'Bike' || sp === 'Run') && o.elev > 0 && <Stat v={`${Math.round(o.elev).toLocaleString()} m`} label="climbing" />}
        <Stat v={kmText(sp, o.longest)} label="longest" />
      </Row>
      {sp === 'Swim' && o.owN > 0 && (
        <View style={{ marginTop: 10, gap: 6 }}>
          {[['Pool', o.n - o.owN, o.km - o.owKm, o.secs - o.owSecs, null], ['Open water', o.owN, o.owKm, o.owSecs, o.owLongest]].filter(x => x[1] > 0).map(([label, n, km, secs, longest]) => (
            <View key={label} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>{label}</Text>
              <Small>{kmText(sp, km)} · {hours(secs)} · {avgPace(sp, km, secs)} · {n.toLocaleString()} swim{n === 1 ? '' : 's'}{longest ? ` · longest ${kmText(sp, longest)}` : ''}</Small>
            </View>
          ))}
        </View>
      )}
      {o.inN > 0 && sp !== 'Swim' && (
        <Small style={{ marginTop: 8 }}>
          {sp === 'Row' ? 'On the water' : 'Outdoor only'}: {kmText(sp, o.km - o.inKm)} · {avgPace(sp, o.km - o.inKm, o.secs - o.inSecs)}. Indoor ({o.inN} {INDOOR[sp]}): {kmText(sp, o.inKm)} · {avgPace(sp, o.inKm, o.inSecs)}.
        </Small>
      )}
    </Card>
  );
}

export default function Totals() {
  const { data, creds, loadTotals, saveStrava, addImported, setPaceFrom } = useData();
  const [pf, setPf] = useState(data.paceFrom || '');
  const [smsg, setSmsg] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [year, setYear] = useState('all');
  const t = data.totals;
  const run = async force => { setErr(null); setBusy('Starting…'); const r = await loadTotals(force, y => setBusy(`Reading ${y}…`)); setBusy(null); if (!r.ok) setErr(r.error); };
  // On open: the first time reads your whole history, later just this year and last.
  // totals saved before pool and open water were split are read again once
  useEffect(() => { if (creds) loadTotals(Object.values(data.totals?.years || {}).some(y => (y.sports?.Swim?.n && y.sports.Swim.owN == null) || !y.sports?.Row) ? 'all' : false, y => setBusy(`Reading ${y}…`)).then(r => { setBusy(null); if (!r.ok) setErr(r.error); }); }, [creds]); // eslint-disable-line react-hooks/exhaustive-deps -- on open, once logged in

  const rows = data.strava?.rows;
  const ys = withStrava(t?.years, rows);
  const years = Object.keys(ys).sort((a, b) => b - a);
  const all = allTime(ys);
  const shown = year === 'all' ? all : ys[year];
  const fromStrava = Object.values(ys).reduce((a, y) => a + (y.fromStrava || 0), 0);
  // Strava archive: pick activities.csv or the zip Strava emailed.
  const pick = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.csv,.zip,.json,text/csv,application/zip,application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      setSmsg({ text: 'Reading your Strava history…' });
      try {
        const r = await readStravaFile(f);
        saveStrava(r);
        if (r.paceFrom) { setPaceFrom(r.paceFrom); setPf(r.paceFrom); }
        const races = (r.results || []).filter(x => !(data.results || []).some(y => y.id === x.id)).length;
        if (r.results?.length) addImported({ rows: [], results: r.results });
        // older saved totals don't list which sessions intervals.icu counted: read them again so nothing counts twice
        if (creds && Object.values(t?.years || {}).some(y => !y.seen)) await run('all');
        setSmsg({ text: `Added your Strava history: ${r.length.toLocaleString()} sessions from ${r[0][0].slice(0, 4)} to ${r[r.length - 1][0].slice(0, 4)}. Sessions intervals.icu already had are only counted once.${races ? ` Also added ${races} race result${races === 1 ? '' : 's'} (see Race results).` : ''}` });
      } catch (e) { setSmsg({ bad: true, text: e?.message || 'Couldn’t read that file.' }); }
    };
    input.click();
  };
  const first = years[years.length - 1];

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      {!creds && <Small>Connect intervals.icu in Settings to see your totals.</Small>}
      {busy && <Small>Getting your history from intervals.icu: {busy}</Small>}
      {err && <Text style={{ color: C.low }}>{err}</Text>}
      {years.length > 0 && (<>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {['all', ...years].map(y => (
            <Pressable key={y} onPress={() => setYear(y)} accessibilityRole="button" accessibilityState={{ selected: year === y }}
              style={{ paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 999, backgroundColor: year === y ? C.plum : C.bg, borderWidth: 1.5, borderColor: year === y ? C.plum : C.line }}>
              <Text style={{ color: year === y ? '#fff' : C.ink, fontWeight: '600' }}>{y === 'all' ? 'All time' : y}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {DISCIPLINES.map(sp => <SportCard key={sp} sp={sp} o={shown.sports[sp]} title={year === 'all' ? `since ${first}` : year === String(new Date().getFullYear()) ? `${year} so far` : year} />)}
        {DISCIPLINES.every(sp => !shown.sports[sp]?.n) && <Small style={{ marginTop: 10 }}>No swims, rides, runs or rowing that year.</Small>}

        <H2>Year by year</H2>
        {DISCIPLINES.filter(sp => all.sports[sp]?.n).map(sp => (
          <Card key={sp} style={{ marginTop: 8 }}>
            <Text style={{ fontWeight: '800', color: COL[sp], marginBottom: 4 }}>{NAME[sp]}</Text>
            <Row style={{ flexWrap: 'nowrap', paddingVertical: 4 }}>
              {['Year', 'Distance', 'Time', SPEED(sp) ? 'Speed' : 'Pace'].map((h, i) => <Text key={h} style={{ flex: i === 0 ? 0.7 : 1, color: C.mute, fontSize: 12, fontWeight: '600' }}>{h}</Text>)}
            </Row>
            {years.filter(y => ys[y].sports[sp]?.n).map(y => { const o = ys[y].sports[sp]; return (
              <View key={y} style={{ borderTopWidth: 1, borderTopColor: C.line }}>
              <Row style={{ flexWrap: 'nowrap', paddingVertical: 5 }}>
                <Text style={{ flex: 0.7, color: C.ink, fontWeight: '700' }}>{y}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{kmText(sp, o.km)}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{hours(o.secs)}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 13 }}>{avgPace(sp, o.km, o.secs)}</Text>
              </Row>
              {sp === 'Swim' && o.owN > 0 && <Small style={{ fontSize: 12, marginTop: -3, marginBottom: 3 }}>Pool {kmText(sp, o.km - o.owKm)} · open water {kmText(sp, o.owKm)} ({avgPace(sp, o.owKm, o.owSecs)})</Small>}
              </View>
            ); })}
          </Card>
        ))}
        <Small style={{ marginTop: 12 }}>Moving time and distance from intervals.icu{fromStrava ? `, plus ${fromStrava.toLocaleString()} sessions from your Strava history that intervals.icu doesn’t have` : ''}. Average pace or speed is total distance ÷ total moving time, so it includes easy sessions.{all.hidden && !rows ? ` ${all.hidden.toLocaleString()} activities couldn’t be counted: intervals.icu doesn’t share activities it got from Strava. Add your Strava history below to include them.` : ''}</Small>
        {t && <Small style={{ marginTop: 6 }}>Updated {new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.</Small>}
        {creds && <Button kind="ghost" title="Read my whole history again" style={{ marginTop: 8, alignSelf: 'flex-start' }} disabled={!!busy} onPress={() => run('all')} />}
      </>)}

      {Platform.OS === 'web' && (<>
        <H2>Strava history</H2>
        <Card>
          {rows ? (
            <Small>Added {new Date(data.strava.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}: {rows.length.toLocaleString()} sessions from {rows[0][0].slice(0, 4)} to {rows[rows.length - 1][0].slice(0, 4)}. Pulse keeps only the name, date, sport, distance, time and climbing of each one: they count in these totals and in your personal bests. New sessions keep coming from intervals.icu, so you only need to do this once.</Small>
          ) : (
            <Small>intervals.icu can’t share sessions it got from Strava, so older years can be missing here. To add them, get your archive from Strava (once):{'\n'}1. On strava.com (in a browser, not the app): Settings → My Account → Download or Delete Your Account → Get Started → Request Your Archive.{'\n'}2. Strava emails you a link, usually within a few hours. Download the zip on your phone.{'\n'}3. Tap Add Strava history below and choose the zip (or activities.csv from inside it).</Small>
          )}
          <Row style={{ marginTop: 10 }}>
            <Button title={rows ? 'Add a newer archive' : 'Add Strava history'} onPress={pick} />
            <Button kind="ghost" title="Paste a link" onPress={() => router.push('/add')} />
            {rows && <Button kind="ghost" title="Remove it" onPress={() => { saveStrava(null); setSmsg(null); }} />}
          </Row>
          {smsg && <Text style={{ color: smsg.bad ? C.low : C.go, marginTop: 8, fontWeight: '600' }}>{smsg.text}</Text>}
        </Card>
      </>)}

      <H2>Current fitness</H2>
      <Card>
        <Small>Training from this date on counts as your current fitness: race predictions, paces and the coach use it. Everything older still counts in your totals, and the coach sees it as proof of the distances you can do. Leave it empty to use the last 12 months.</Small>
        <Row style={{ marginTop: 10, alignItems: 'flex-end' }}>
          <Field label="Current fitness from (yyyy-mm-dd)" value={pf} onChangeText={setPf} placeholder="2026-04-01" style={{ minWidth: 0, flex: 1 }} />
          <Button title="Save" disabled={!!pf && !/^\d{4}-\d{2}-\d{2}$/.test(pf)} onPress={() => setPaceFrom(pf.trim())} />
        </Row>
        {data.paceFrom ? <Small style={{ marginTop: 6 }}>Using training from {data.paceFrom}.</Small> : null}
      </Card>
    </ScrollView>
  );
}
