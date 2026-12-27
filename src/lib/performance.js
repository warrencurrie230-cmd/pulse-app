// Performance: time in zones, fitness forecast, race time predictions and race readiness.
// Fitness (CTL), fatigue (ATL) and form (CTL − ATL) come from intervals.icu; the forecast and
// predictions are Pulse's own estimates and are labelled that way on screen.
import { addDays, fmtDay, key, parse } from './dates';
import { planDays, sportOf } from './coachplan';

export const ZONE_NAMES = ['Recovery', 'Endurance', 'Tempo', 'Threshold', 'VO2 max', 'Anaerobic', 'Sprint'];
// One blue, light → dark (validated as an ordinal ramp). Zones above 5 share the darkest.
export const ZONE_COLORS = ['#84b9f3', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
export const zoneColor = i => ZONE_COLORS[Math.min(i, ZONE_COLORS.length - 1)];

const SPORTS = { bike: 'Bike', run: 'Run', swim: 'Swim' };

// Seconds in each zone, added up over sessions between two dates. field: hrZ | pwrZ | paceZ.
export function zoneTotals(workouts, from, to, field, sport) {
  const list = workouts.filter(w => w.date >= from && w.date <= to && w[field] && (!sport || sportOf(w) === SPORTS[sport]));
  const tot = [];
  for (const w of list) w[field].forEach((s, i) => { tot[i] = (tot[i] || 0) + s; });
  const all = tot.reduce((a, b) => a + (b || 0), 0);
  // Zone limits from the newest session that has them.
  const LIM = { hrZ: 'hrZones', pwrZ: 'pwrZones', paceZ: 'paceZones' }[field];
  const lim = list.slice().sort((a, b) => b.date.localeCompare(a.date)).find(w => w[LIM]);
  return { secs: Array.from(tot, v => v || 0), all, n: list.length, limits: lim ? lim[LIM] : null, ftp: lim?.ftp, thrPace: lim?.thrPace, sport };
}

// A speed in metres per second as running pace (per km) or swim pace (per 100 m).
export const paceTxt = (mps, sport) => {
  if (!mps) return '';
  const s = (sport === 'swim' ? 100 : 1000) / mps, m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, '0')}`;
};

// "131–145 bpm", "166–203 W" or "5:40–5:05 /km" for zone i.
export function zoneRange(z, i, field, athleteFtp, athletePace) {
  const L = z.limits;
  if (!L) return '';
  if (field === 'paceZ') {
    const thr = z.thrPace || athletePace, unit = z.sport === 'swim' ? '/100 m' : '/km';
    const lo = i ? L[i - 1] : 0, hi = L[i], last = hi >= 200 || i === L.length - 1;
    if (!thr) return last ? `${lo}%+ of threshold pace` : `${lo}–${hi}% of threshold pace`;
    const p = pc => paceTxt((thr * pc) / 100, z.sport);
    return last ? `faster than ${p(lo)} ${unit}` : !lo ? `slower than ${p(hi)} ${unit}` : `${p(lo)}–${p(hi)} ${unit}`;
  }
  if (field === 'hrZ') {
    const lo = i ? L[i - 1] + 1 : null, hi = L[i];
    return hi >= 250 || i === L.length - 1 ? `${lo}+ bpm` : lo ? `${lo}–${hi} bpm` : `up to ${hi} bpm`;
  }
  const ftp = z.ftp || athleteFtp;
  const pct = i ? L[i - 1] : 0, top = L[i];
  if (!ftp) return top >= 200 || i === L.length - 1 ? `${pct}%+ FTP` : `${pct}–${top}% FTP`;
  const w = p => Math.round((p / 100) * ftp);
  return top >= 200 || i === L.length - 1 ? `${w(pct)}+ W` : `${w(pct)}–${w(top)} W`;
}

export const hm = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };

// Easy / moderate / hard split, and a one-line comment for endurance training.
export function intensitySplit(z) {
  if (!z.all) return null;
  const p = i => z.secs.slice(...i).reduce((a, b) => a + b, 0) / z.all;
  const easy = Math.round(p([0, 2]) * 100), mid = Math.round(p([2, 3]) * 100), hard = 100 - easy - mid;
  const note = easy >= 75 ? 'A good endurance balance: mostly easy, with some hard work.'
    : mid >= 30 ? 'Lots of time in the middle (tempo). Make easy days easier and hard days harder for better gains.'
    : 'Less easy work than most endurance plans (about 80% easy is typical). Slow down on easy days.';
  return { easy, mid, hard, note };
}

// Rough training load (like intervals.icu's) for a planned day, from its length and intensity.
export function plannedLoad(d) {
  if (!d || d.type === 'rest' || !d.min) return 0;
  const t = `${d.intensity} ${d.title} ${d.target}`.toLowerCase();
  let perHour = /recovery|very easy/.test(t) ? 35 : /easy|z(one)?\s*1/.test(t) ? 45 : /tempo|z(one)?\s*3|sweet/.test(t) ? 65
    : /threshold|interval|hard|vo2|z(one)?\s*[45]|race/.test(t) ? 75 : /endurance|steady|z(one)?\s*2|long/.test(t) ? 52 : 55;
  if (d.type === 'strength') perHour = 40;
  if (d.type === 'mobility') perHour = 15;
  return Math.round((d.min / 60) * perHour);
}

// Fitness, fatigue and form: actual for the last `back` days, then forecast to `until`.
// The forecast assumes you do the coach's plan; past the plan it assumes your recent average.
export function fitnessForecast(metrics, workouts, plan, until, back = 42) {
  const today = key(new Date());
  const days = Object.keys(metrics).filter(d => d <= today && metrics[d].ctl != null).sort();
  if (!days.length) return null;
  const last = days[days.length - 1];
  const actual = [];
  for (let d = addDays(parse(today), -back + 1); key(d) <= last; d = addDays(d, 1)) {
    const m = metrics[key(d)];
    if (m?.ctl != null) actual.push({ k: key(d), ctl: m.ctl, atl: m.atl, tsb: Math.round((m.ctl - m.atl) * 10) / 10 });
  }
  const since = key(addDays(parse(today), -28));
  const recent = workouts.filter(w => w.date >= since && w.date < today).reduce((s, w) => s + (w.load ?? (w.min && w.rpe ? (w.min * w.rpe) / 6 : 0)), 0) / 28;
  let ctl = metrics[last].ctl, atl = metrics[last].atl;
  const proj = [];
  const end = until && until > last ? until : key(addDays(parse(last), 28));
  for (let d = addDays(parse(last), 1); key(d) <= end; d = addDays(d, 1)) {
    const k = key(d);
    const inPlan = plan && k >= plan.start && k <= plan.end;
    const load = inPlan ? planDays(plan, k).reduce((s, d) => s + plannedLoad(d), 0) : recent;
    ctl += (load - ctl) / 42; atl += (load - atl) / 7;
    proj.push({ k, ctl: Math.round(ctl * 10) / 10, atl: Math.round(atl * 10) / 10, tsb: Math.round((ctl - atl) * 10) / 10, planned: inPlan });
  }
  const now = metrics[last];
  return { now: { k: last, ctl: now.ctl, atl: now.atl, tsb: Math.round((now.ctl - now.atl) * 10) / 10 }, actual, proj, recent: Math.round(recent) };
}

// ---------- Race time predictions ----------
export const fmtTime = min => { const s = Math.round(min * 60), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };

// Jack Daniels' VDOT formulas: the time a runner with this VO2 max could race `km` in.
export function timeFromVo2(vo2, km) {
  const need = t => { const v = (km * 1000) / t; return (-4.6 + 0.182258 * v + 0.000104 * v * v) / (0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t)); };
  let lo = 5, hi = 600;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (need(mid) > vo2) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
// Riegel's formula: from one effort to another distance.
const riegel = (min, km, toKm, e = 1.06) => min * Math.pow(toKm / km, e);

export const RUN_DISTANCES = [['5 km', 5], ['10 km', 10], ['21.1 km', 21.0975], ['42.2 km', 42.195]];
export const SWIM_DISTANCES = [['400 m', 0.4], ['1 km', 1], ['1.5 km', 1.5], ['2 km', 2], ['2.5 km', 2.5], ['3 km', 3], ['4 km', 4], ['5 km', 5]];
export const BIKE_DISTANCES = [['20 km', 20], ['40 km', 40], ['55 km', 55], ['106 km', 106]];

// Your own race results (entered in Performance) and today's FTP, set by the store so every
// prediction can use them. results: [{ id, sport: 'Bike'|'Run'|'Swim', name, date, km, min, elev, watts }]
let CTX = { results: [], ftp: null, paceFrom: null, strava: [] };
export function setPerfContext(c) { CTX = { ...CTX, ...c }; }

// Average power you can hold for a ride of this many hours, as a share of FTP.
const holdable = h => Math.max(0.6, Math.min(0.95, 0.95 - 0.075 * (h - 1)));

// Your best real result near this distance (within about a quarter either way), scaled to the exact
// distance and, for rides with power, to your FTP now. Null when there isn't one.
export function resultAt(sport, km, asOf = key(new Date())) {
  const near = (CTX.results || []).filter(r => r.pace !== false && (!CTX.paceFrom || r.date >= CTX.paceFrom) && r.sport === sport && r.date <= asOf && r.km && r.min && r.km >= km * 0.75 && r.km <= km * 1.33);
  if (!near.length) return null;
  near.sort((a, b) => Math.abs(Math.log(a.km / km)) - Math.abs(Math.log(b.km / km)) || b.date.localeCompare(a.date));
  const r = near[0], e = FROM[sport][2];
  let min = riegel(r.min, r.km, km, e), adj = 0;
  if (sport === 'Bike' && r.watts && CTX.ftp) {
    const expect = CTX.ftp * holdable(r.min / 60);
    // Time changes with roughly the square root of power on a rolling course.
    const f = Math.max(0.85, Math.min(1.15, Math.pow(r.watts / expect, 0.45)));
    adj = Math.round((1 - f) * 100); min *= f;
  }
  return { min, r, adj, expectW: sport === 'Bike' && CTX.ftp ? Math.round(CTX.ftp * holdable(r.min / 60)) : null };
}

// One sport at one distance, as it stood on asOf: { vo2, recent, result } in minutes (vo2 is for runs only).
const FROM = { Run: [3, 60, 1.06], Swim: [0.4, 10, 1.04], Bike: [15, 300, 1.03] }; // shortest and longest session used, Riegel exponent
export function predictAt(metrics, workouts, sport, km, asOf = key(new Date()), { strava = true } = {}) {
  const since = key(addDays(parse(asOf), -84));
  const vo2Day = Object.keys(metrics).filter(d => d <= asOf && metrics[d].vo2max).sort().pop();
  const vo2 = sport === 'Run' && vo2Day ? metrics[vo2Day].vo2max : null;
  const [minKm, maxKm, e] = FROM[sport];
  const from = since;
  // Sessions from intervals.icu, plus outdoor sessions from the Strava history (intervals.icu can't share ones it got from Strava).
  const ps = workouts.filter(w => w.date >= from && w.date <= asOf && sportOf(w) === sport && w.km >= minKm && w.km <= maxKm && w.min && !/virtual/i.test(w.sport || ''))
    .map(w => ({ t: riegel(w.min, w.km, km, e), name: w.name, date: w.date, km: w.km }));
  const code = { Run: 'R', Bike: 'B', Swim: 'S' }[sport];
  for (const r of strava ? CTX.strava || [] : []) if (r[1] === code && !r[5] && r[0] >= from && r[0] <= asOf && r[2] >= minKm && r[2] <= maxKm && r[3] > 0)
    ps.push({ t: riegel(r[3] / 60, r[2], km, e), name: r[6] || 'Strava session', date: r[0], km: r[2], strava: true });
  const top = ps.length ? ps.reduce((a, b) => (b.t < a.t ? b : a)) : null;
  const res = resultAt(sport, km, asOf);
  return { vo2: vo2 ? timeFromVo2(vo2, km) : null, recent: top ? top.t : null, by: top, result: res ? res.min : null, res };
}
// The single best estimate. A real result at (or near) the distance comes first: it was raced on a real
// course. Otherwise the faster of VO2 max and recent sessions.
// What a prediction comes from, in words: a race result, a session (named, with its date) or the watch's VO2 max.
export function basisOf(p) {
  if (!p) return null;
  if (p.result != null && p.res) return `from your ${p.res.r.name} (${p.res.r.date})`;
  if (p.recent != null && (p.vo2 == null || p.recent <= p.vo2) && p.by) return `from your ${p.by.name}, ${Math.round(p.by.km * 100) / 100} km on ${fmtDay(p.by.date)}${p.by.strava ? ' (Strava)' : ''}`;
  if (p.vo2 != null) return 'from your watch’s VO2 max';
  return null;
}
export const bestOf = p => p.result ?? (p.recent && p.vo2 ? Math.min(p.recent, p.vo2) : p.recent ?? p.vo2 ?? null);

// Predicted times from your watch's VO2 max and from your best recent sessions.
// asOf: work them out as they stood on that date (for week-on-week changes). Defaults to today.
export function predictions(metrics, workouts, asOf = key(new Date())) {
  const vo2Day = Object.keys(metrics).filter(d => d <= asOf && metrics[d].vo2max).sort().pop();
  const at = (sport, list) => list.map(([label, km]) => ({ label, km, ...predictAt(metrics, workouts, sport, km, asOf) }));
  return { vo2: vo2Day ? metrics[vo2Day].vo2max : null, vo2Day, run: at('Run', RUN_DISTANCES), swim: at('Swim', SWIM_DISTANCES), bike: at('Bike', BIKE_DISTANCES) };
}

// Predicted times now and at an earlier date, for the distances that matter: each leg of your race, or 5 km and 10 km runs,
// a 1.5 km swim and a 40 km ride. Each: { sport, label, now, before } in minutes (faster is smaller).
const LEG = { swim: 'Swim', bike: 'Bike', run: 'Run' };
const kmLabel = km => (km < 1 ? `${Math.round(km * 1000)} m` : `${Math.round(km * 10) / 10} km`);
export function predictionChanges(metrics, workouts, now, before, race) {
  const legs = RACES[race?.kind]?.legs || { swim: 1.5, bike: 40, run: [5, 10] };
  const out = [];
  for (const sp of ['swim', 'bike', 'run']) for (const km of [].concat(legs[sp] || [])) {
    const n = bestOf(predictAt(metrics, workouts, LEG[sp], km, now));
    if (n) out.push({ sport: LEG[sp], label: kmLabel(km), now: n, before: bestOf(predictAt(metrics, workouts, LEG[sp], km, before)) });
  }
  return out;
}

// ---------- Race readiness ----------
// need: the longest single session to have done recently, per sport (km). ctl: fitness to aim for on race day.
// legs: the race distances (km). group: how the race picker groups them. hidden: older race types, kept so a saved race still works.
const swimRace = km => ({ label: `${kmLabel(km)} swim`, group: 'Swim', legs: { swim: km }, need: { swim: Math.round(Math.min(km, Math.max(km * 0.85, 0.4)) * 10) / 10 }, ctl: Math.round(20 + km * 5), form: [0, 20] });
const rideRace = (km, need, ctl) => ({ label: `${km} km ride`, group: 'Ride', legs: { bike: km }, need: { bike: need }, ctl, form: km > 50 ? [5, 25] : [0, 20] });
export const RACES = {
  5150: { label: '5150 triathlon', group: 'Triathlon', legs: { swim: 1.5, bike: 40, run: 10 }, need: { swim: 1.5, bike: 40, run: 10 }, ctl: 50, form: [5, 20] },
  '70.3': { label: '70.3 triathlon', group: 'Triathlon', legs: { swim: 1.9, bike: 90, run: 21.0975 }, need: { swim: 1.9, bike: 75, run: 16 }, ctl: 65, form: [5, 25] },
  '140.6': { label: '140.6 triathlon', group: 'Triathlon', legs: { swim: 3.8, bike: 180, run: 42.195 }, need: { swim: 3.2, bike: 150, run: 28 }, ctl: 85, form: [10, 25] },
  '5k': { label: '5 km run', group: 'Run', legs: { run: 5 }, need: { run: 5 }, ctl: 30, form: [0, 20] },
  '10k': { label: '10 km run', group: 'Run', legs: { run: 10 }, need: { run: 10 }, ctl: 35, form: [0, 20] },
  half: { label: '21.1 km run', group: 'Run', legs: { run: 21.0975 }, need: { run: 16 }, ctl: 45, form: [5, 25] },
  marathon: { label: '42.2 km run', group: 'Run', legs: { run: 42.195 }, need: { run: 30 }, ctl: 60, form: [5, 25] },
  ride20: rideRace(20, 20, 30), ride40: rideRace(40, 35, 40), ride55: rideRace(55, 45, 45), ride106: rideRace(106, 80, 55),
  swim04: swimRace(0.4), swim1: swimRace(1), swim15: swimRace(1.5), swim2: swimRace(2), swim25: swimRace(2.5), swim3: swimRace(3), swim4: swimRace(4), swim5: swimRace(5),
};
// Older race types, mapped onto the new ones.
RACES.olympic = { ...RACES[5150], hidden: true };
RACES.half_ironman = { ...RACES['70.3'], hidden: true };
RACES.ironman = { ...RACES['140.6'], hidden: true };
RACES.sprint = { label: 'Sprint triathlon', group: 'Triathlon', legs: { swim: 0.75, bike: 20, run: 5 }, need: { swim: 0.75, bike: 20, run: 5 }, ctl: 35, form: [0, 20], hidden: true };
RACES.ride = { ...RACES.ride106, hidden: true };
RACES.swim = { ...RACES.swim2, hidden: true };
export const RACE_GROUPS = ['Triathlon', 'Run', 'Ride', 'Swim'];

export function raceReadiness(race, metrics, workouts, plan) {
  const R = RACES[race?.kind];
  if (!R || !race.date) return null;
  const today = key(new Date());
  const daysTo = Math.round((parse(race.date) - parse(today)) / 86400000);
  const fc = fitnessForecast(metrics, workouts, plan, race.date);
  const onDay = fc ? (fc.proj.find(p => p.k === race.date) || (race.date <= fc.now.k ? fc.now : fc.proj[fc.proj.length - 1])) : null;
  const parts = [];
  // Fitness on race day.
  if (onDay) parts.push({ key: 'Fitness', w: 0.4, score: Math.min(100, Math.round((onDay.ctl / R.ctl) * 100)),
    text: `Fitness on race day about ${Math.round(onDay.ctl)} (aim for ${R.ctl}+)` });
  // Long sessions in the last 6 weeks.
  const since = key(addDays(parse(today), -42));
  const longs = Object.entries(R.need).map(([sp, km]) => {
    const top = Math.max(0, ...workouts.filter(w => w.date >= since && sportOf(w) === SPORTS[sp] && w.km).map(w => w.km));
    return { sp, km, top, score: Math.min(100, Math.round((top / km) * 100)) };
  });
  parts.push({ key: 'Long sessions', w: 0.25, score: Math.round(longs.reduce((a, l) => a + l.score, 0) / longs.length),
    text: longs.map(l => `${SPORTS[l.sp].toLowerCase()} ${l.top ? Math.round(l.top * 10) / 10 : 0} of ${l.km} km`).join(', ') + ' (longest in 6 weeks vs target)' });
  // Consistency: weeks with 3+ sessions out of the last 6.
  let good = 0;
  for (let i = 0; i < 6; i++) {
    const a = key(addDays(parse(today), -7 * (i + 1))), b = key(addDays(parse(today), -7 * i));
    if (workouts.filter(w => w.date >= a && w.date < b).length >= 3) good++;
  }
  parts.push({ key: 'Consistency', w: 0.2, score: Math.round((good / 6) * 100), text: `${good} of the last 6 weeks had 3+ sessions` });
  // Form on race day.
  if (onDay) {
    const [lo, hi] = R.form, t = onDay.tsb;
    const s = t < lo ? Math.max(0, 100 - (lo - t) * 4) : t > hi ? Math.max(0, 100 - (t - hi) * 3) : 100;
    parts.push({ key: 'Freshness', w: 0.15, score: Math.round(s), text: `Form on race day about ${Math.round(t)} (best between ${lo} and ${hi})` });
  }
  const wsum = parts.reduce((a, p) => a + p.w, 0);
  let score = Math.round(parts.reduce((a, p) => a + p.score * p.w, 0) / wsum);
  // A race leg you've hardly trained for holds the whole score back.
  if (longs.some(l => l.score < 30)) score = Math.min(score, 60);
  const weakest = longs.some(l => l.score < 30) ? parts.find(p => p.key === 'Long sessions') : parts.slice().sort((a, b) => a.score - b.score)[0];
  const tip = {
    Fitness: daysTo > 21 ? 'Build steadily: the plan’s volume is what raises fitness. Don’t skip the long sessions.' : 'Too late to add much fitness now: stay consistent and arrive fresh.',
    'Long sessions': (m => (m.length ? `Build up to a longer ${m.join(' and ')} session${m.length > 1 ? 's' : ''}, closer to race distance, in the next few weeks.` : 'You’re ready for the distance: keep the long sessions going and add some race-pace work.'))(longs.filter(l => l.score < 100).map(l => SPORTS[l.sp].toLowerCase())),
    Consistency: 'Aim for at least 3 sessions every week; regular training beats occasional big weeks.',
    Freshness: onDay && onDay.tsb < R.form[0] ? 'You’d arrive tired. Ask your coach to taper (cut volume) in the last 7–10 days.' : 'You’d arrive very fresh but may lose some fitness: keep a little intensity in race week.',
  }[weakest.key];
  // Predicted time for each leg, from today's fitness.
  const legs = ['swim', 'bike', 'run'].filter(sp => R.legs[sp]).map(sp => ({ sport: LEG[sp], km: R.legs[sp], label: kmLabel(R.legs[sp]), time: bestOf(predictAt(metrics, workouts, LEG[sp], R.legs[sp])) }));
  return { R, daysTo, score, parts, onDay, tip, legs, lvl: score >= 75 ? 'go' : score >= 50 ? 'mid' : 'low' };
}

// Cadence for each sport: what it's called, its unit and believable limits.
export const CAD = { Bike: ['Cadence', 'rpm', 40, 140, '88'], Run: ['Cadence', 'steps/min', 120, 230, '172'], Swim: ['Stroke rate', 'strokes/min', 15, 80, '32'] };
export const cadText = r => (r.cad && CAD[r.sport] ? `${CAD[r.sport][0].toLowerCase()} ${r.cad} ${CAD[r.sport][1]}` : '');

// Triathlon distances for race results (km of each leg).
export const TRI = { Sprint: [0.75, 20, 5], 5150: [1.5, 40, 10], '70.3': [1.9, 90, 21.1], '140.6': [3.8, 180, 42.2] };
export const TRI_LEGS = [['swim', 'Swim'], ['t1', 'T1'], ['bike', 'Bike'], ['t2', 'T2'], ['run', 'Run']];

// Average speed or pace of a result: "27.2 km/h", "5:12 /km", "1:58 /100 m".
export function resultPace(sport, km, min) {
  if (!km || !min) return '';
  if (sport === 'Bike') return `${(km / (min / 60)).toFixed(1)} km/h`;
  if (sport === 'Run') return `${paceTxt((km * 1000) / (min * 60), 'run')} /km`;
  if (sport === 'Swim') return `${paceTxt((km * 1000) / (min * 60), 'swim')} /100 m`;
  return '';
}

// Everything about one race result in a line, for the coach and the weekly report.
export function resultText(r) {
  const p = [`${r.name} (${r.date}): ${r.sport === 'Tri' ? `${r.triType || ''} triathlon` : { Bike: 'ride', Run: 'run', Swim: 'swim' }[r.sport]} ${r.km} km in ${fmtTime(r.min)}`];
  if (r.sport === 'Tri' && r.splits) p.push('splits ' + TRI_LEGS.filter(([k]) => r.splits[k]).map(([k, l]) => `${l.toLowerCase()} ${fmtTime(r.splits[k])}`).join(', '));
  const pace = resultPace(r.sport, r.km, r.min); if (pace) p.push(pace);
  if (r.elev) p.push(`${r.elev} m climbing`);
  if (r.watts) p.push(`${r.watts} W avg${r.np ? `, ${r.np} W normalised` : ''}`);
  if (r.hr) p.push(`HR ${r.hr} avg${r.maxHr ? ` / ${r.maxHr} max` : ''}`);
  if (r.cad) p.push(cadText(r));
  if (r.place) p.push(`placed ${r.place}${r.of ? ` of ${r.of}` : ''}${r.agPlace ? `, ${r.agPlace} in age group` : ''}`);
  if (r.effort) p.push(`effort ${r.effort}/10`);
  const cond = [r.temp != null && `${r.temp}°C`, r.wind && r.wind.toLowerCase(), r.course && `${r.course.toLowerCase()} course`, r.water && `${r.water.toLowerCase()}${r.wetsuit ? ', wetsuit' : ''}`].filter(Boolean);
  if (cond.length) p.push('conditions ' + cond.join(', '));
  if (r.carbs || r.fluid) p.push('fuelling ' + [r.carbs && `${r.carbs} g carbs/h`, r.fluid && `${r.fluid} ml fluid/h`].filter(Boolean).join(', '));
  if (r.notes) p.push(`notes: "${r.notes}"`);
  if (r.pace === false || (CTX.paceFrom && r.date < CTX.paceFrom)) p.push('HISTORY ONLY: shows they can cover this distance; not their current pace, so do not set paces or predictions from it');
  return p.join('; ');
}
export const resultLines = () => ((CTX.results || []).length ? ['RACE RESULTS (entered by the athlete):', ...CTX.results.map(r => '- ' + resultText(r))] : []);
