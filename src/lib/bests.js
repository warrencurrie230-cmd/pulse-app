// PERSONAL BESTS: best power for each duration (bike), and fastest time for each distance (run, swim),
// from intervals.icu's power and pace curves, which it works out from every activity file it has.
// Periods: all time, the last 12 months and the last 90 days.
import { getPath } from './intervals';

export const PERIODS = [['all', 'All time'], ['1y', 'Last 12 months'], ['90d', 'Last 90 days']];
export const POWER_POINTS = [[5, '5 s'], [15, '15 s'], [30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min'], [600, '10 min'], [1200, '20 min'], [1800, '30 min'], [3600, '1 hour'], [7200, '2 hours']];
export const RUN_POINTS = [[400, '400 m'], [1000, '1 km'], [1609, '1 mile'], [5000, '5 km'], [10000, '10 km'], [21097, 'Half marathon'], [42195, 'Marathon']];
export const SWIM_POINTS = [[100, '100 m'], [200, '200 m'], [400, '400 m'], [750, '750 m'], [1500, '1500 m'], [1900, '1.9 km'], [3800, '3.8 km']];
// Open water: the race distances (sprint 750 m, standard 1.5 km, 70.3 1.9 km, Ironman 3.8 km) and a few between.
export const OW_POINTS = [[100, '100 m'], [400, '400 m'], [750, '750 m'], [1000, '1 km'], [1500, '1500 m'], [1900, '1.9 km'], [2000, '2 km'], [3000, '3 km'], [3800, '3.8 km']];

const num = v => (v == null || isNaN(+v) ? null : +v);
const list = j => (Array.isArray(j?.list) ? j.list : Array.isArray(j) ? j : []);
// Which period a curve is: intervals.icu labels them with the id we asked for (e.g. "1y"), or a label.
const periodOf = (c, i, asked) => (asked.includes(c.id) ? c.id : asked[i] || c.id || String(i));
// The activity that set a point: Pulse keeps intervals.icu activities as "icu-" + their id.
function setBy(j, c, i) {
  const id = c.activity_id?.[i];
  if (!id) return null;
  const a = j?.activities?.[id] || {};
  return { id: 'icu-' + id, name: a.name || null, date: String(a.start_date_local || '').slice(0, 10) || null };
}

// Power curve → { period: { weight, points: [{ secs, label, watts, wkg, by }] } }.
export function readPower(j, asked) {
  const out = {};
  list(j).forEach((c, ci) => {
    const secs = c.secs || [], vals = c.values || c.watts || [], weight = num(c.weight);
    const points = POWER_POINTS.map(([s, label]) => {
      // Best power held for at least s seconds: the first point on the curve at or beyond s.
      const i = secs.findIndex(x => x >= s);
      if (i < 0 || num(vals[i]) == null || secs[i] > s * 1.1) return null;
      const watts = Math.round(vals[i]);
      return { secs: s, label, watts, wkg: weight ? Math.round((watts / weight) * 100) / 100 : null, by: setBy(j, c, i) };
    }).filter(Boolean);
    out[periodOf(c, ci, asked)] = { weight, points, curve: secs.map((s, i) => [s, num(vals[i])]).filter(p => p[1]) };
  });
  return out;
}

// Pace curve → { period: { points: [{ m, label, secs, by }] } }: fastest time for each distance.
export function readPace(j, asked, targets) {
  const out = {};
  list(j).forEach((c, ci) => {
    const dist = c.distance || [], time = c.secs?.length === dist.length ? c.secs : c.values || [];
    const points = targets.map(([m, label]) => {
      const i = dist.findIndex(x => x >= m);
      if (i < 0 || num(time[i]) == null || dist[i] > m * 1.05) return null;
      return { m, label, secs: Math.round((time[i] * m) / dist[i]), by: setBy(j, c, i) };
    }).filter(Boolean);
    out[periodOf(c, ci, asked)] = { points };
  });
  return out;
}

// Fetch all three. Each sport is fetched separately, so one failing doesn't stop the others.
export async function fetchBests(creds) {
  const asked = PERIODS.map(p => p[0]), q = `curves=${asked.join(',')}`;
  const [p, r, s, o] = await Promise.allSettled([
    getPath(`/power-curves.json?type=Ride&${q}`, creds),
    getPath(`/pace-curves.json?type=Run&${q}`, creds),
    getPath(`/pace-curves.json?type=Swim&${q}`, creds),
    getPath(`/pace-curves.json?type=OpenWaterSwim&${q}`, creds),
  ]);
  const ok = x => (x.status === 'fulfilled' ? x.value : null);
  if (!ok(p) && !ok(r) && !ok(s)) throw new Error(p.reason?.message || 'Couldn’t get your best efforts from intervals.icu.');
  return { bike: readPower(ok(p), asked), run: readPace(ok(r), asked, RUN_POINTS), swim: readPace(ok(s), asked, SWIM_POINTS), ow: readPace(ok(o), asked, OW_POINTS), at: Date.now() };
}

export const fmtDur = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
export const paceOf = (secs, m, per) => fmtDur((secs / m) * per);

// Bests set in one activity (all time first, then the last 12 months): for the 🏆 on its review.
export function bestsIn(b, id) {
  if (!b) return [];
  const out = [];
  for (const [per, name] of [['all', 'all-time'], ['1y', '12-month']]) {
    for (const [sp, unit] of [['bike', 'power'], ['run', 'time'], ['swim', 'time'], ['ow', 'time']]) {
      for (const pt of b[sp]?.[per]?.points || []) {
        if (pt.by?.id !== id || out.some(o => o.sp === sp && o.label === pt.label)) continue;
        out.push({ sp, per: name, label: sp === 'ow' ? `Open water ${pt.label}` : pt.label, text: unit === 'power' ? `${pt.watts} W` : fmtDur(pt.secs) });
      }
    }
  }
  return out;
}

// FTP over time, from the FTP intervals.icu had on each ride: one entry each time it changed.
export function ftpHistory(activities) {
  const out = [];
  for (const a of [...(activities || [])].filter(a => a.ftp).sort((x, y) => x.date.localeCompare(y.date))) {
    if (!out.length || out[out.length - 1].ftp !== a.ftp) out.push({ date: a.date, ftp: a.ftp });
  }
  return out;
}

// For the coach: the main bests.
export function bestLines(b) {
  if (!b) return [];
  const pick = (sp, per, labels) => (b[sp]?.[per]?.points || []).filter(p => labels.includes(p.label));
  const parts = [];
  for (const [per, name] of [['all', 'all time'], ['90d', 'last 90 days']]) {
    const bk = pick('bike', per, ['1 min', '5 min', '20 min', '1 hour']).map(p => `${p.label} ${p.watts} W${p.wkg ? ` (${p.wkg} W/kg)` : ''}`);
    const rn = pick('run', per, ['1 km', '5 km', '10 km', 'Half marathon']).map(p => `${p.label} ${fmtDur(p.secs)}`);
    const sw = pick('swim', per, ['100 m', '400 m', '1500 m']).map(p => `${p.label} ${fmtDur(p.secs)}`);
    const ow = pick('ow', per, ['750 m', '1500 m', '1.9 km', '3.8 km']).map(p => `${p.label} ${fmtDur(p.secs)}`);
    const s = [bk.length && `bike ${bk.join(', ')}`, rn.length && `run ${rn.join(', ')}`, sw.length && `swim ${sw.join(', ')}`, ow.length && `open-water swim ${ow.join(', ')}`].filter(Boolean);
    if (s.length) parts.push(`${name}: ${s.join('; ')}`);
  }
  return parts.length ? ['PERSONAL BESTS (from intervals.icu best efforts within sessions): ' + parts.join(' | ')] : [];
}

// Open-water bests from whole swims, for when intervals.icu has no best-effort curve for open water
// (or as a check on it): for each distance, the fastest swim at least that long, at its average pace.
export function owFromSessions(swims, from) {
  const xs = swims.filter(w => w.km > 0 && w.min > 0 && (!from || w.date >= from));
  const points = OW_POINTS.filter(([m]) => m >= 400).map(([m, label]) => {
    const ok = xs.filter(w => w.km * 1000 >= m * 0.97);
    if (!ok.length) return null;
    const best = ok.reduce((a, w) => (w.min / w.km < a.min / a.km ? w : a));
    return { m, label, secs: Math.round((best.min * 60 * m) / (best.km * 1000)), whole: true, by: { id: best.id, name: best.name, date: best.date } };
  }).filter(Boolean);
  const longest = xs.reduce((a, w) => (!a || w.km > a.km ? w : a), null);
  return { points, longest, count: xs.length };
}

// Bests from your Strava history (the archive's activities.csv): whole sessions only, as the archive has
// each session's total distance and time but not the fastest stretch inside it. For each distance: the
// fastest session at least that long, at its average pace. kind: run, swim (pool) or ow (open water).
const OPEN = /open water|ocean|sea\b|lake|dam\b|river|bay|beach/i;
export function stravaBests(rows, kind, from) {
  const want = kind === 'run' ? 'R' : 'S', targets = kind === 'run' ? RUN_POINTS.filter(([m]) => m >= 1000) : (kind === 'ow' ? OW_POINTS : SWIM_POINTS).filter(([m]) => m >= 400);
  const xs = (rows || []).filter(r => r[1] === want && r[2] > 0 && r[3] > 0 && (!from || r[0] >= from) && (want === 'R' || (kind === 'ow') === OPEN.test(r[6] || '')));
  return targets.map(([m, label]) => {
    const ok = xs.filter(r => r[2] * 1000 >= m * 0.98);
    if (!ok.length) return null;
    const best = ok.reduce((a, r) => (r[3] / r[2] < a[3] / a[2] ? r : a));
    return { m, label, secs: Math.round((best[3] * m) / (best[2] * 1000)), whole: true, by: { strava: true, date: best[0], name: best[6] || 'Strava session' } };
  }).filter(Boolean);
}
// Put two lists of bests together: the faster time for each distance.
export function fasterOf(a, b) {
  const by = {};
  for (const p of [...(a || []), ...(b || [])]) if (!by[p.label] || p.secs < by[p.label].secs) by[p.label] = p;
  return Object.values(by).sort((x, y) => x.m - y.m);
}
