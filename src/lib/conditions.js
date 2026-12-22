// CONDITIONS DURING A SESSION: weather, wind along your route, swell, sea temperature and tide.
// All from Open-Meteo (free, no key): weather from its forecast/history models, sea from its marine model.
// Sea level (tide) is modelled, so it's a guide, not a tide table for navigation.
import { addDays, key, parse } from './dates';
import { bearing, compass, sky } from './weather';

const WX = 'https://api.open-meteo.com/v1/forecast';
const WX_OLD = 'https://historical-forecast-api.open-meteo.com/v1/forecast';
const SEA = 'https://marine-api.open-meteo.com/v1/marine';

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The weather service answered ${res.status}.`);
  return res.json();
}

const rad = d => (d * Math.PI) / 180;
// Distance in km between two [lat, lng] points.
export function km(a, b) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Local "YYYY-MM-DDTHH:00" for a timestamp, matching Open-Meteo's hourly times (timezone=auto).
const hourKey = ms => { const d = new Date(ms); return `${key(d)}T${String(d.getHours()).padStart(2, '0')}:00`; };

// Fetch everything for one session. route: [[lat, lng], …]; w: the session (date, t start ms, min).
export async function fetchConditions(route, w) {
  if (!route?.length) return null;
  const start = route[0];
  const t0 = w.t || parse(w.date).getTime() + 8 * 3600e3;
  const t1 = t0 + (w.elapsedMin || w.min || 60) * 60e3;
  const from = key(new Date(t0)), to = key(new Date(t1));
  const ll = `latitude=${start[0]}&longitude=${start[1]}`;
  const recent = parse(from) >= addDays(new Date(), -85);
  const wf = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
  const sf = 'wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature,sea_level_height_msl';
  // A day either side for the sea, so high and low tides near the session can be found.
  const sFrom = key(addDays(parse(from), -1)), sTo = key(addDays(parse(to), 1));
  const [wx, sea] = await Promise.all([
    getJson(`${recent ? WX : WX_OLD}?${ll}&hourly=${wf}&start_date=${from}&end_date=${to}&timezone=auto&wind_speed_unit=kmh`).catch(() => null),
    getJson(`${SEA}?${ll}&hourly=${sf}&start_date=${sFrom}&end_date=${sTo}&timezone=auto&cell_selection=sea`).catch(() => null),
  ]);
  const hours = (j, fields) => (j?.hourly?.time || []).map((t, i) => Object.fromEntries([['t', t], ...fields.map(f => [f, j.hourly[f]?.[i] ?? null])]));
  const W = hours(wx, wf.split(','));
  let S = hours(sea, sf.split(','));
  // The marine model picks the nearest sea cell; only use it if that's close to where you were.
  const seaAt = sea?.latitude != null ? [sea.latitude, sea.longitude] : null;
  const seaKm = seaAt ? Math.min(...route.filter((_, i) => i % 10 === 0).map(p => km(p, seaAt))) : null;
  if (!seaAt || seaKm > 12 || !S.some(h => h.wave_height != null || h.sea_level_height_msl != null)) S = [];
  return { t0, t1, from: hourKey(t0), to: hourKey(t1), weather: W, sea: S, seaKm: seaKm != null ? Math.round(seaKm * 10) / 10 : null, at: Date.now() };
}

// The hour nearest a time, from a list of hourly rows.
function at(list, ms) {
  if (!list?.length) return null;
  const k = hourKey(ms + 30 * 60e3); // round to nearest hour
  return list.find(h => h.t === k) || list.find(h => h.t === hourKey(ms)) || null;
}

// Highs and lows in the sea-level series (local turning points), with times refined between hours.
export function tideTurns(sea) {
  const v = sea.map(h => h.sea_level_height_msl);
  const out = [];
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i - 1], b = v[i], c = v[i + 1];
    if (a == null || b == null || c == null) continue;
    const high = b >= a && b > c, low = b <= a && b < c;
    if (!high && !low) continue;
    const den = a - 2 * b + c, off = den ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * den))) : 0; // parabola peak
    const ms = Date.parse(sea[i].t) + off * 3600e3;
    out.push({ kind: high ? 'High' : 'Low', ms, h: Math.round((b + ((c - a) / 2) * off + (den / 2) * off * off) * 100) / 100 });
  }
  return out;
}

// Wind along the route: each stretch as headwind, tailwind or crosswind, using the wind at the time you rode it.
// Returns { segs: [{ a, b, kind, comp }], share: { head, tail, cross }, outBack } or null.
export function windOnRoute(route, cond) {
  if (!route?.length || route.length < 3 || !cond?.weather?.length) return null;
  const n = route.length, segs = [], tot = { head: 0, tail: 0, cross: 0 };
  let dist = 0;
  for (let i = 1; i < n; i++) {
    const a = route[i - 1], b = route[i], d = km(a, b);
    if (d < 0.002) continue;
    const ms = cond.t0 + ((i / (n - 1)) * (cond.t1 - cond.t0));
    const h = at(cond.weather, ms);
    if (!h || h.wind_speed_10m == null) continue;
    const brg = bearing({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] });
    // Wind direction is where it comes FROM: heading straight into it is a headwind.
    const comp = Math.cos(rad(brg - h.wind_direction_10m)) * h.wind_speed_10m; // + head, − tail
    const kind = h.wind_speed_10m < 6 ? 'calm' : comp > h.wind_speed_10m * 0.4 ? 'head' : comp < -h.wind_speed_10m * 0.4 ? 'tail' : 'cross';
    segs.push({ a, b, kind, comp: Math.round(comp) });
    if (tot[kind] != null) tot[kind] += d;
    dist += d;
  }
  if (!dist) return null;
  const pct = x => Math.round((x / dist) * 100);
  const half = Math.floor(segs.length / 2);
  const avg = list => list.reduce((s, x) => s + x.comp, 0) / (list.length || 1);
  const first = avg(segs.slice(0, half)), second = avg(segs.slice(half));
  return {
    segs, share: { head: pct(tot.head), tail: pct(tot.tail), cross: pct(tot.cross) },
    halves: Math.abs(first - second) > 5 ? (first > second ? 'Into the wind first, wind behind you coming back. Good choice.' : 'Wind behind you first, then into it coming back: the harder way round.') : null,
  };
}

const r1 = v => (v == null ? null : Math.round(v * 10) / 10);
const m1 = v => (v == null ? null : `${v > 0 ? '+' : ''}${(Math.round(v * 100) / 100).toFixed(2)} m`);
export const clockOf = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// Everything a person (or the coach) reads, worked out from the raw hours.
export function conditionsSummary(cond, route) {
  if (!cond) return null;
  const s = at(cond.weather, cond.t0), e = at(cond.weather, cond.t1);
  const out = { weather: null, end: null, sea: null, tide: null, wind: windOnRoute(route, cond) };
  if (s) {
    const [icon, words] = sky(s.weather_code ?? 0);
    const rain = cond.weather.filter(h => h.t >= cond.from && h.t <= cond.to).reduce((a, h) => a + (h.precipitation || 0), 0);
    out.weather = { icon, words, temp: r1(s.temperature_2m), feels: r1(s.apparent_temperature), hum: s.relative_humidity_2m, cloud: s.cloud_cover, wind: Math.round(s.wind_speed_10m), gust: Math.round(s.wind_gusts_10m), dir: s.wind_direction_10m, from: compass(s.wind_direction_10m), rain: r1(rain) };
    if (e && e.t !== s.t && (Math.abs(e.temperature_2m - s.temperature_2m) >= 2 || Math.abs(e.wind_speed_10m - s.wind_speed_10m) >= 8 || compass(e.wind_direction_10m) !== compass(s.wind_direction_10m))) out.end = { temp: r1(e.temperature_2m), wind: Math.round(e.wind_speed_10m), from: compass(e.wind_direction_10m), dir: e.wind_direction_10m };
  }
  if (cond.sea?.length) {
    const h = at(cond.sea, cond.t0);
    if (h && (h.wave_height != null || h.swell_wave_height != null)) {
      out.sea = { wave: r1(h.wave_height), waveDir: h.wave_direction, wavePer: r1(h.wave_period), swell: r1(h.swell_wave_height), swellDir: h.swell_wave_direction, swellFrom: h.swell_wave_direction != null ? compass(h.swell_wave_direction) : null, swellPer: r1(h.swell_wave_period), temp: r1(h.sea_surface_temperature) };
    }
    const turns = tideTurns(cond.sea);
    if (h && h.sea_level_height_msl != null && turns.length) {
      const next = turns.find(x => x.ms > cond.t0), prev = [...turns].reverse().find(x => x.ms <= cond.t0);
      const rising = next ? next.kind === 'High' : prev?.kind === 'Low';
      const dayStart = parse(key(new Date(cond.t0))).getTime(), dayEnd = dayStart + 864e5;
      out.tide = {
        now: h.sea_level_height_msl, nowText: m1(h.sea_level_height_msl), rising, prev, next,
        day: turns.filter(x => x.ms >= dayStart - 3 * 3600e3 && x.ms <= dayEnd + 3 * 3600e3),
        curve: cond.sea.filter(x => { const ms = Date.parse(x.t); return ms >= dayStart && ms <= dayEnd && x.sea_level_height_msl != null; }).map(x => ({ ms: Date.parse(x.t), h: x.sea_level_height_msl })),
      };
    }
  }
  return out;
}

// One block of text for the coach.
export function conditionsText(sum) {
  if (!sum) return null;
  const L = [];
  const w = sum.weather;
  if (w) L.push(`Weather at the start: ${w.temp}°C (feels ${w.feels}°C), ${w.words}, humidity ${w.hum}%, wind from the ${w.from} ${w.wind} km/h gusting ${w.gust}, ${w.rain ? `${w.rain} mm rain during the session` : 'no rain'}${sum.end ? `; at the end ${sum.end.temp}°C, wind ${sum.end.from} ${sum.end.wind} km/h` : ''}.`);
  if (sum.wind) L.push(`Wind along the route: headwind ${sum.wind.share.head}% of the distance, tailwind ${sum.wind.share.tail}%, crosswind ${sum.wind.share.cross}%.${sum.wind.halves ? ' ' + sum.wind.halves : ''}`);
  if (sum.sea) L.push(`Sea: swell ${sum.sea.swell ?? '?'} m from the ${sum.sea.swellFrom ?? '?'} every ${sum.sea.swellPer ?? '?'} s, waves ${sum.sea.wave ?? '?'} m, sea temperature ${sum.sea.temp ?? '?'}°C.`);
  if (sum.tide) L.push(`Tide (modelled): ${sum.tide.rising ? 'rising' : 'falling'}, ${sum.tide.nowText} at the start${sum.tide.next ? `; ${sum.tide.next.kind.toLowerCase()} tide at ${clockOf(sum.tide.next.ms)}` : ''}.`);
  return L.length ? 'CONDITIONS (Open-Meteo): ' + L.join(' ') : null;
}
