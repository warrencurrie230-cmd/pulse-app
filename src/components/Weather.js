// Weather advice pieces shared by the Weather screen and Today.
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { bestStart, fmtHour, nowIndex, outdoorSport, sessionCheck, sky, windPlan } from '../lib/weather';
import { C, Card, H2, Small } from './ui';
import { conditionsSummary, forecastCond, swimCheck } from '../lib/conditions';

const LVL = { go: ['Good to go outside', C.go], mid: ['OK outside, with care', C.mid], low: ['Stay in', C.low] };

export function Chip({ on, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 38, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

// The verdict for a ride or run starting at hour i, and which way to go.
export function Verdict({ hours, i, min, sport, routes, best, sea }) {
  const land = sessionCheck(hours, i, min, sport === 'swim' ? 'run' : sport);
  if (!land) return null;
  // Sea swims: the sea's state counts too.
  const sw = sport === 'swim' ? swimCheck(conditionsSummary(forecastCond(hours, sea, i, min), null)) : null;
  const c = sw ? { ...land, lvl: RANK[sw.lvl] > RANK[land.lvl] ? sw.lvl : land.lvl, reasons: [...sw.reasons, ...land.reasons.filter(r => !/dark|lights/.test(r))] } : land;
  const [label, color] = sport === 'swim' ? { go: ['Good for a sea swim', C.go], mid: ['OK for a sea swim, with care', C.mid], low: ['Not a day for the sea', C.low] }[c.lvl] : LVL[c.lvl];
  const wp = sport === 'bike' ? windPlan(hours, i, min, routes) : null;
  const indoor = sport === 'bike' ? 'Ride the indoor trainer instead.' : sport === 'swim' ? 'Swim in the pool instead.' : 'Use the treadmill or swap with an indoor session.';
  return (
    <View>
      <Text style={{ fontSize: 20, fontWeight: '800', color }}>{c.lvl === 'low' ? `${label}. ${indoor}` : label}</Text>
      <Small style={{ marginTop: 2 }}>{fmtHour(c.start.t)} to {fmtHour(hours[Math.min(hours.length - 1, i + Math.ceil(min / 60))]?.t || c.end.t)} · {sky(c.start.code)[1]}, {Math.round(c.start.temp)}° (feels {Math.round(c.start.feels)}°)</Small>
      {c.reasons.map(x => <Small key={x} style={{ marginTop: 2 }}>• {x}</Small>)}
      {best && best.i !== i && RANK[best.lvl] < RANK[c.lvl] && (
        <Text style={{ color: C.go, marginTop: 6, fontWeight: '600' }}>Better at {fmtHour(best.start.t)}: {LVL[best.lvl][0].toLowerCase()}.</Text>
      )}
      {wp && c.lvl !== 'low' && (
        <View style={{ marginTop: 10, backgroundColor: C.bg, borderRadius: 12, padding: 10 }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>{wp.text}</Text>
          <Small style={{ marginTop: 2 }}>{wp.wind}.</Small>
        </View>
      )}
    </View>
  );
}
const RANK = { go: 0, mid: 1, low: 2 };


// Today: the call for today's outdoor session, or just the weather now.
export function TodayWeather({ sess }) {
  const { data, refreshWeather } = useData();
  const set = data.weather || { home: null, routes: [] };
  useEffect(() => { refreshWeather(); }, [set.home]); // eslint-disable-line react-hooks/exhaustive-deps -- when the place changes
  const hours = data.wx?.hours || [];
  const sport = outdoorSport(sess.day, sess.t);
  const open = () => router.push('/weather');
  if (!set.home) {
    return (
      <Pressable onPress={open} style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 10 }}>
        <Small>☀️ Add your location to get weather advice: ride outside or on the trainer, the best time, and which way to head first.</Small>
      </Pressable>
    );
  }
  if (!hours.length) return null;
  const from = nowIndex(hours), h = hours[from];
  if (!sport) {
    return (
      <Pressable onPress={open} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 10 }}>
        <Small>{sky(h.code)[0]} {Math.round(h.temp)}° now, {h.rainP}% rain, wind {Math.round(h.wind)} km/h · tap for the forecast</Small>
      </Pressable>
    );
  }
  const min = sess.t?.min || (sport === 'bike' ? 90 : 45);
  const best = bestStart(hours, from, min, sport === 'swim' ? 'run' : sport);
  return (
    <>
      <H2>Weather for your {sport === 'bike' ? 'ride' : sport === 'swim' ? 'sea swim' : 'run'}</H2>
      <Pressable onPress={open} accessibilityRole="button">
        <Card>
          <Verdict hours={hours} i={best?.i ?? from} min={min} sport={sport} routes={set.routes} sea={data.wx?.sea} />
          {best && best.i !== from && <Small style={{ marginTop: 8 }}>That’s for the best start time today, {fmtHour(best.start.t)}. Tap to check another time.</Small>}
          {sport === 'bike' && !set.routes.length && <Small style={{ marginTop: 8 }}>Tap to add your usual routes and Pulse will name which one to head for first.</Small>}
        </Card>
      </Pressable>
    </>
  );
}
