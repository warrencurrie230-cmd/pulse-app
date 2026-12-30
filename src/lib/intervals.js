// Talks to the intervals.icu API.
// intervals.icu uses "Basic" login: the username is the literal text API_KEY and the password is your key.
// Docs: https://intervals.icu/api-docs.html

const BASE = 'https://intervals.icu/api/v1';

// Base64 for the login header (plain ASCII only, which API keys are).
function b64(s) {
  const t = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < s.length; i += 3) {
    const [a, b, c] = [s.charCodeAt(i), s.charCodeAt(i + 1), s.charCodeAt(i + 2)];
    out += t[a >> 2] + t[((a & 3) << 4) | (b >> 4 || 0)]
      + (isNaN(b) ? '=' : t[((b & 15) << 2) | (c >> 6 || 0)])
      + (isNaN(c) ? '=' : t[c & 63]);
  }
  return out;
}

async function call(method, path, { athleteId, apiKey }, body) {
  let res;
  try {
    // Activity paths (laps and intervals) sit outside the athlete's own path.
    res = await fetch(path.startsWith('/activity/') ? BASE + path : `${BASE}/athlete/${encodeURIComponent(athleteId)}${path}`, {
      method,
      headers: { Authorization: 'Basic ' + b64('API_KEY:' + apiKey), Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch { throw new Error('Couldn’t reach intervals.icu. Check your internet connection and try again.'); }
  if ((method === 'DELETE' || path.startsWith('/activity/')) && res.status === 404) return null; // already gone, or no such activity
  if (res.status === 401) throw new Error('intervals.icu did not accept the API key. Copy the key currently shown in intervals.icu → Settings → Developer Settings (regenerating makes a new one and the old one stops working).');
  if (res.status === 403) throw new Error('The key works, but not for this athlete ID. Copy the athlete ID shown next to your key in Developer Settings.');
  if (res.status === 404) throw new Error('Athlete ID not found. It looks like i123456 and is shown under Developer Settings.');
  if (!res.ok) throw new Error(`intervals.icu answered with an error (${res.status}). Try again later.`);
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
const get = (path, creds) => call('GET', path, creds);
export const getPath = get;

// Puts workouts on your intervals.icu calendar, first removing the ones Pulse sent before for the same days
// (oldIds: their intervals.icu ids). Returns { date: new id }.
export async function sendWorkouts(creds, items, oldIds = []) {
  for (const id of oldIds) await call('DELETE', `/events/${encodeURIComponent(id)}`, creds);
  const ids = {};
  for (const { date, sid, event } of items) { const r = await call('POST', '/events', creds, event); ids[sid || date] = r?.id != null ? { ev: r.id, date } : null; }
  return ids;
}

// Planned workouts on the intervals.icu calendar between two dates that Pulse didn't send (e.g. from another app or an
// older plan), removed so only the current plan is left. Races, notes and finished activities are never touched.
export async function clearOtherWorkouts(creds, oldest, newest, keepIds = []) {
  const keep = new Set(keepIds.map(String));
  const evs = (await call('GET', `/events?oldest=${oldest}&newest=${newest}`, creds)) || [];
  const gone = evs.filter(e => e?.category === 'WORKOUT' && !keep.has(String(e.id)));
  for (const e of gone) await call('DELETE', `/events/${encodeURIComponent(e.id)}`, creds);
  return gone.map(e => ({ date: String(e.start_date_local || '').slice(0, 10), name: e.name || 'Workout' }));
}

// The reps and laps of one activity (intervals.icu finds them from your watch's laps and the power, pace or HR).
// id is intervals.icu's activity id (Pulse stores it as 'icu-' + id). Returns [] if there are none.
export async function getLaps(creds, id, sport) {
  const raw = String(id).replace(/^icu-/, '');
  let j = await get(`/activity/${encodeURIComponent(raw)}/intervals`, creds);
  if (!j || !(j.icu_intervals || []).length) { const a = await get(`/activity/${encodeURIComponent(raw)}?intervals=true`, creds); if (a?.icu_intervals?.length) j = a; }
  const laps = mapLaps(j, sport);
  // For a steady run or ride, intervals.icu's "intervals" are efforts it found from changes in power, pace or HR
  // (so odd distances like 171 m). Even splits (each km on a run, each 5 km on a ride) read better there.
  if (/run|walk|hike|ride/i.test(sport || '') && !structured(laps)) {
    try {
      const st = await get(`/activity/${encodeURIComponent(raw)}/streams?types=time,distance,heartrate,cadence,velocity_smooth`, creds);
      const sp = evenSplits(st, sport);
      if (sp.length > 1) return sp;
    } catch { /* keep intervals.icu's */ }
  }
  return laps;
}

// A planned interval session: at least 3 work reps of a similar length (within about 30%).
export function structured(laps) {
  const work = laps.filter(l => l.kind === 'work' && l.secs);
  if (work.length < 3) return false;
  const avg = work.reduce((a, l) => a + l.secs, 0) / work.length;
  return work.every(l => Math.abs(l.secs - avg) / avg <= 0.3);
}

// Even splits from the second-by-second streams: every 1 km (5 km on a ride), plus the last part.
export function evenSplits(j, sport) {
  const list = Array.isArray(j) ? j : j && typeof j === 'object' ? Object.entries(j).map(([type, data]) => ({ type, data })) : [];
  const by = {};
  for (const x of list) if (x && x.type && Array.isArray(x.data)) by[x.type] = x.data;
  const t = by.time, d = by.distance;
  if (!t || !d || t.length < 2) return [];
  const step = /ride/i.test(sport || '') ? 5000 : 1000, run = !/ride/i.test(sport || '');
  const out = [];
  let a = 0;
  const close = b => {
    const secs = (+t[b] || 0) - (+t[a] || 0), m = (+d[b] || 0) - (+d[a] || 0);
    if (secs <= 0 || m < 50) return;
    const seg = k => { const v = (by[k] || []).slice(a + 1, b + 1).map(Number).filter(x => x > 0); return v; };
    const hr = seg('heartrate'), cad = seg('cadence');
    let c = cad.length ? cad.reduce((x, y) => x + y, 0) / cad.length : null;
    if (c != null && run && c < 120) c *= 2;
    out.push({ kind: null, label: null, secs: Math.round(secs), m: Math.round(m), v: m / secs,
      hr: hr.length ? Math.round(hr.reduce((x, y) => x + y, 0) / hr.length) : null, maxHr: hr.length ? Math.round(Math.max(...hr)) : null,
      w: null, elev: null, cad: c != null ? Math.round(c) : null, split: true });
  };
  for (let i = 1; i < d.length; i++) {
    if ((+d[i] || 0) - (+d[a] || 0) >= step) { close(i); a = i; }
  }
  close(d.length - 1);
  return out;
}

// intervals.icu intervals → { kind: 'work' | 'rest', label, secs, m (metres), v (metres per second), hr, maxHr, w (watts), cad, stride, strokes, swolf }.
export function mapLaps(j, sport) {
  const list = Array.isArray(j) ? j : j?.icu_intervals || [];
  return list.map(x => {
    const secs = n(x.moving_time) ?? n(x.elapsed_time) ?? (n(x.end_time) != null && n(x.start_time) != null ? x.end_time - x.start_time : null);
    const m = n(x.distance);
    const t = String(x.type || '').toUpperCase();
    return {
      kind: t === 'RECOVERY' || t === 'REST' ? 'rest' : t === 'WORK' ? 'work' : null,
      label: x.label || null, secs, m: m != null ? Math.round(m) : null,
      v: n(x.average_speed) || (m && secs ? m / secs : null),
      hr: n(x.average_heartrate) && Math.round(x.average_heartrate), maxHr: n(x.max_heartrate),
      w: n(x.average_watts) && Math.round(x.average_watts),
      elev: n(x.total_elevation_gain) ?? n(x.elevation_gain),
      ...technique(x, sport),
    };
  }).filter(x => x.secs > 0);
}

// Second-by-second data of one activity (heart rate, speed, power, cadence), shrunk to about 300 points.
// Returns { t: [minutes], hr, v (m/s), w, cad } with null where the watch recorded nothing.
export async function getStreams(creds, id) {
  const raw = String(id).replace(/^icu-/, '');
  const j = await get(`/activity/${encodeURIComponent(raw)}/streams?types=time,heartrate,velocity_smooth,watts,cadence,distance,latlng`, creds);
  return mapStreams(j);
}
// The GPS track as [[lat, lng], …], at most `max` points. intervals.icu sends latitudes in "data" and
// longitudes in "data2"; some versions send [lat, lng] pairs. Points at 0,0 (no signal) are dropped.
export function mapRoute(list, max = 800) {
  const s = list.find(x => x && x.type === 'latlng');
  if (!s || !Array.isArray(s.data)) return [];
  let pts = Array.isArray(s.data2) ? s.data.map((lat, i) => [lat, s.data2[i]]) : s.data.filter(Array.isArray).map(p => [p[0], p[1]]);
  pts = pts.filter(([a, b]) => a != null && b != null && !isNaN(+a) && !isNaN(+b) && !(+a === 0 && +b === 0) && Math.abs(+a) <= 90 && Math.abs(+b) <= 180)
    .map(([a, b]) => [Math.round(+a * 1e5) / 1e5, Math.round(+b * 1e5) / 1e5]);
  if (pts.length <= max) return pts;
  const step = (pts.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => pts[Math.round(i * step)]);
}
export function mapStreams(j) {
  const list = Array.isArray(j) ? j : j && typeof j === 'object' ? Object.entries(j).map(([type, data]) => ({ type, data })) : [];
  const route = mapRoute(list);
  const by = {};
  for (const s of list) if (s && s.type && Array.isArray(s.data)) by[s.type] = s.data;
  const time = by.time;
  const len = time?.length || by.heartrate?.length || by.velocity_smooth?.length || by.watts?.length || 0;
  if (!len) return route.length ? { route } : null;
  const n = Math.min(300, len), step = len / n, out = { t: [], hr: [], v: [], w: [], cad: [] };
  const mean = (arr, a, b) => { if (!arr) return null; let s2 = 0, c = 0; for (let i = a; i < b; i++) { const x = +arr[i]; if (arr[i] != null && !isNaN(x)) { s2 += x; c++; } } return c ? s2 / c : null; };
  for (let k = 0; k < n; k++) {
    const a = Math.floor(k * step), b = Math.max(a + 1, Math.floor((k + 1) * step));
    out.t.push(Math.round(((time ? +time[a] : a) / 60) * 100) / 100);
    const r = v => (v == null ? null : Math.round(v * 100) / 100);
    out.hr.push(r(mean(by.heartrate, a, b))); out.v.push(r(mean(by.velocity_smooth, a, b))); out.w.push(r(mean(by.watts, a, b))); out.cad.push(r(mean(by.cadence, a, b)));
  }
  for (const k of ['hr', 'v', 'w', 'cad']) if (!out[k].some(x => x)) out[k] = null;
  out.route = route;
  return out;
}

// Checks the login and returns the athlete's name.
export async function testConnection(creds) {
  const a = await get('', creds);
  return a?.name || a?.firstname || 'your account';
}

const n = v => (v == null || v === '' || isNaN(+v) ? null : +v);
const r1 = v => (v == null ? null : Math.round(v * 10) / 10);

// Cadence and stroke data, under whichever names intervals.icu uses for them.
// cad: runs in steps/min, rides in rpm, swims in strokes/min. stride: metres per step or per stroke.
const pick = (o, ...ks) => { for (const k of ks) if (n(o[k]) != null && +o[k] > 0) return +o[k]; return null; };
function technique(o, sport) {
  let cad = pick(o, 'average_cadence', 'icu_average_cadence', 'average_stroke_rate', 'stroke_rate');
  if (cad != null && /run|walk|hike/i.test(sport || '') && cad < 120) cad *= 2; // some watches count one foot only
  const strokes = pick(o, 'total_strokes', 'strokes', 'icu_strokes');
  const m = n(o.distance);
  let stride = pick(o, 'average_stride', 'icu_average_stride', 'distance_per_stroke');
  if (!stride && strokes && m && /swim/i.test(sport || '')) stride = m / strokes;
  return {
    cad: cad != null ? Math.round(cad) : null,
    stride: stride != null ? Math.round(stride * 100) / 100 : null,
    strokes: strokes != null ? Math.round(strokes) : null,
    swolf: pick(o, 'average_swolf', 'swolf', 'icu_swolf') && Math.round(pick(o, 'average_swolf', 'swolf', 'icu_swolf')),
    pool: pick(o, 'pool_length', 'icu_pool_length'),
  };
}

// One intervals.icu wellness row → the fields this app uses.
// Fields intervals.icu doesn't send stay empty.
export function mapWellness(row) {
  return {
    date: row.id,
    hrv: n(row.hrv) ?? n(row.hrvSDNN),
    rhr: n(row.restingHR),
    sleep: row.sleepSecs ? r1(row.sleepSecs / 3600) : null,
    sleepScore: n(row.sleepScore), // 0–100, from your watch
    weight: n(row.weight),
    steps: n(row.steps),
    kcal: n(row.kcalConsumed),
    ctl: r1(n(row.ctl)), // fitness
    atl: r1(n(row.atl)), // fatigue
    vo2max: r1(n(row.vo2max)), // from your watch, when it sends one
    glucose: r1(n(row.bloodGlucose)), // mmol/L, if you log it in intervals.icu (or it syncs from a connected app)
  };
}

const TYPES = { WeightTraining: 'strength', Yoga: 'mobility', Pilates: 'mobility' };

// One intervals.icu activity → a log entry.
export function mapActivity(a) {
  const secs = a.moving_time ?? a.elapsed_time;
  return {
    id: 'icu-' + a.id,
    source: 'intervals',
    date: String(a.start_date_local || '').slice(0, 10),
    t: Date.parse(a.start_date_local) || 0,
    name: a.name || a.type || 'Activity',
    type: TYPES[a.type] || 'cardio',
    sport: a.type || null, // e.g. Run, Ride, VirtualRide, Swim, WeightTraining
    min: secs ? Math.round(secs / 60) : null, elapsedMin: n(a.elapsed_time) ? Math.round(a.elapsed_time / 60) : null,
    km: a.distance ? Math.round(a.distance) / 1000 : null, // exact, in metres
    hr: n(a.average_heartrate) && Math.round(a.average_heartrate),
    rpe: n(a.icu_rpe) ?? n(a.perceived_exertion),
    load: n(a.icu_training_load),
    // Time in each zone (seconds, Z1 first) and the zone limits that applied.
    hrZ: secsList(a.icu_hr_zone_times),
    pwrZ: secsList(a.icu_zone_times),
    paceZ: secsList(a.pace_zone_times),
    hrZones: numList(a.icu_hr_zones), // bpm at the top of each zone
    pwrZones: numList(a.icu_power_zones), // % of FTP at the top of each zone
    paceZones: numList(a.pace_zones), // % of threshold pace (speed) at the top of each zone
    thrPace: n(a.threshold_pace), // threshold pace as a speed, metres per second
    ftp: n(a.icu_ftp), watts: n(a.icu_average_watts) ?? n(a.average_watts), np: n(a.icu_weighted_avg_watts),
    ifac: n(a.icu_intensity), eftp: n(a.icu_eftp) ?? n(a.icu_pm_ftp),
    maxHr: n(a.max_heartrate), elev: n(a.total_elevation_gain), kcal: n(a.calories),
    ...technique(a, a.type),
  };
}
// Zone times come as plain seconds, or as { id: 'Z1', secs } (power, which also has a sweet-spot entry we skip).
function secsList(v) {
  if (!Array.isArray(v) || !v.length) return null;
  const out = v.filter(z => !(z && typeof z === 'object' && /^ss$/i.test(z.id || ''))).map(z => Math.round(+(typeof z === 'object' ? z?.secs : z) || 0));
  return out.some(Boolean) ? out : null;
}
const numList = v => (Array.isArray(v) && v.length && v.every(x => typeof x === 'number') ? v : null);

// Your zones and thresholds per sport, from your intervals.icu settings.
export function mapAthlete(a) {
  const out = {};
  for (const s of Array.isArray(a?.sportSettings) ? a.sportSettings : []) {
    const types = (s.types || []).join(' ');
    const key = /Ride/.test(types) ? 'bike' : /Run/.test(types) ? 'run' : /Swim/.test(types) ? 'swim' : null;
    if (!key || out[key]) continue;
    out[key] = { ftp: n(s.ftp), lthr: n(s.lthr), maxHr: n(s.max_hr), hrZones: numList(s.hr_zones), pwrZones: numList(s.power_zones), thresholdPace: n(s.threshold_pace), paceZones: numList(s.pace_zones) };
  }
  return out;
}

// Pulls the last `days` days of wellness and activities.
export async function pull(creds, oldest, newest) {
  const q = `?oldest=${oldest}&newest=${newest}`;
  const [wellness, activities, athlete] = await Promise.all([get('/wellness' + q, creds), get('/activities' + q, creds), get('', creds).catch(() => null)]);
  const metrics = {};
  for (const row of wellness || []) if (row?.id) metrics[row.id] = mapWellness(row);
  return { metrics, activities: (activities || []).filter(a => a?.id && a.start_date_local).map(mapActivity), athlete: athlete ? mapAthlete(athlete) : null };
}
