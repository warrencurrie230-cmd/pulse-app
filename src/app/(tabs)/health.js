// HEALTH: trends for HRV, body battery, sleep and resting heart rate.
import { useData } from '../../lib/store';
import { addDays, key, today } from '../../lib/dates';
import { Pressable, Text, View } from 'react-native';
import { Button, C, Card, H2, Row, Screen, Small } from '../../components/ui';
import { Chart } from '../../components/graphics';
import { router } from 'expo-router';
import { niggleHistory } from '../../lib/niggles';
import { NiggleHistory } from '../../components/Niggles';
import { allReadings, classify, fmtG } from '../../lib/glucose';
import { GarminToday } from '../../components/GarminToday';

const series = (metrics, field, days) => Array.from({ length: days }, (_, i) => { const k = key(addDays(new Date(), i - days + 1)); return { k, v: metrics[k]?.[field] ?? null }; });

// Naps from Garmin in the last 14 days (not in the bars above, which are night sleep).
function napsText(metrics) {
  const days = Object.keys(metrics).sort().slice(-14).filter(d => metrics[d]?.napMin);
  if (!days.length) return null;
  const mins = days.reduce((a, d) => a + metrics[d].napMin, 0);
  return `${days.length} nap${days.length > 1 ? 's' : ''} in the last 2 weeks, ${Math.round(mins)} min in all (not in the bars, which are night sleep). A nap adds a little to the next day’s readiness.`;
}

export default function Health() {
  const { metrics, creds, sync, runSync, data, gconn } = useData();
  const hrv = series(metrics, 'hrv', 28), vals = hrv.map(d => d.v).filter(v => v != null);
  const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  const sd = mean == null ? 0 : Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / vals.length);
  const hasBB = series(metrics, 'bb', 28).some(d => d.v != null);
  const m = metrics[today()] || {}, est = m.bbEst;
  const latestG = allReadings(data.glucose, metrics)[0];

  return (
    <Screen title="Health">
      <Row style={{ marginTop: 6 }}>
        <Small style={{ flex: 1 }}>
          {creds ? (data.lastSync ? `Synced from intervals.icu ${new Date(data.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not synced yet') : 'Connect intervals.icu in Settings to sync.'}
        </Small>
        {creds ? <Button title={sync.busy ? 'Syncing…' : 'Sync now'} disabled={sync.busy} onPress={runSync} /> : <Button title="Check in" onPress={() => router.push('/checkin')} />}
      </Row>
      {sync.error && <Small style={{ color: C.low, marginTop: 6 }}>{sync.error}</Small>}
      {gconn && data.lastGarmin && <Small style={{ marginTop: 2 }}>Garmin {new Date(data.lastGarmin).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Small>}
      <GarminToday m={metrics[today()]} y={metrics[key(addDays(new Date(), -1))]} />

      <Pressable onPress={() => router.push('/glucose')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 16 }}>
        <Text style={{ color: C.ink, fontWeight: '700' }}>🩸 Blood sugar ›</Text>
        <Small>{latestG ? `Latest ${fmtG(latestG.mmol, data.settings?.glucoseUnit || 'mmol/L')}, ${classify(latestG.mmol, latestG.ctx).text.toLowerCase()}. ` : ''}Log readings and see them around meals and exercise.</Small>
      </Pressable>

      <Pressable onPress={() => router.push('/steps')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 10 }}>
        <Text style={{ color: C.ink, fontWeight: '700' }}>🚶 Steps ›</Text>
        <Small>Today, the last 30 days, streaks and year by year.</Small>
      </Pressable>

      <H2>Aches and niggles</H2>
      <Card>
        <NiggleHistory hist={niggleHistory(data.niggles, today())} />
        <Button kind="ghost" title="Log today’s aches" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => router.push('/checkin')} />
      </Card>

      <H2>Heart rate variability</H2>
      <Card>
        <Chart data={hrv} color={C.plum} unit=" ms" band={mean ? [mean - sd, mean + sd] : null} />
        <Small style={{ marginTop: 6 }}>Above your normal range usually means you’re well recovered. A few low days in a row is a sign to back off.</Small>
      </Card>

      <H2>Energy</H2>
      <Card>
        <Chart data={series(metrics, 'bb', 28)} />
        {est ? (
          <View style={{ marginTop: 10 }}>
            <Text style={{ fontWeight: '600', color: C.ink }}>How today’s {m.bb} was worked out</Text>
            {[['Sleep score', est.sleep], ['HRV vs your normal', est.hrv], ['Resting HR vs your normal', est.rhr], ['Yesterday’s training', est.load]].map(([l, v], i) => (
              <Row key={l} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <Small>{l}</Small><Text style={{ fontWeight: '600', color: i === 0 ? C.ink : v > 0 ? C.go : v < 0 ? C.low : C.mute }}>{i === 0 ? v : (v > 0 ? '+' : '') + v}</Text>
              </Row>))}
            <Small style={{ marginTop: 6 }}>An estimate of your energy reserve this morning, calculated by the app. Garmin’s body battery uses its own formula, so the numbers won’t match exactly.</Small>
          </View>
        ) : <Small style={{ marginTop: 6 }}>{hasBB ? 'Your Body Battery out of 100 when you wake up.' : 'Appears once you have sleep data.'}</Small>}
      </Card>

      {series(metrics, 'stress', 28).some(d => d.v != null) && (<>
        <H2>Stress</H2>
        <Card><Chart data={series(metrics, 'stress', 28)} color={C.mid} /><Small style={{ marginTop: 6 }}>Garmin’s average stress for each day (0–100, from your heart rate). Under 25 is resting. Days that stay high, without hard training, slow your recovery.</Small></Card>
      </>)}

      <H2>Sleep</H2>
      <Card><Chart data={series(metrics, 'sleep', 14)} color={C.plum} unit=" h" bars /><Small style={{ marginTop: 6 }}>Aim for 7–9 hours. Sleep has the biggest effect on readiness.</Small>{napsText(metrics) ? <Small style={{ marginTop: 4 }}>😴 {napsText(metrics)}</Small> : null}</Card>

      <H2>Resting heart rate</H2>
      <Card><Chart data={series(metrics, 'rhr', 28)} unit=" bpm" /><Small style={{ marginTop: 6 }}>A resting heart rate that creeps up over several days can mean fatigue or illness.</Small></Card>
    </Screen>
  );
}
