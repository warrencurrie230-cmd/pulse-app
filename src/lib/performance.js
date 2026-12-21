// Performance: time in zones, fitness forecast, race time predictions and race readiness.
// Fitness (CTL), fatigue (ATL) and form (CTL − ATL) come from intervals.icu; the forecast and
// predictions are Pulse's own estimates and are labelled that way on screen.
import { addDays, key, parse } from './dates';
import { planDay, sportOf } from './coachplan';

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
    const load = inPlan ? plannedLoad(planDay(plan, k)) : recent;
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

export const RUN_DISTANCES = [['5 km', 5], ['10 km', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]];
export const SWIM_DISTANCES = [['750 m', 0.75], ['1500 m', 1.5], ['1.9 km', 1.9], ['3.8 km', 3.8]];
export const BIKE_DISTANCES = [['20 km', 20], ['40 km', 40], ['90 km', 90], ['180 km', 180]];

// Predicted times from your watch's VO2 max and from your best recent sessions.
// asOf: work them out as they stood on that date (for week-on-week changes). Defaults to today.
export function predictions(metrics, workouts, asOf = key(new Date())) {
  const since = key(addDays(parse(asOf), -84));
  workouts = workouts.filter(w => w.date <= asOf);
  const vo2Day = Object.keys(metrics).filter(d => d <= asOf && metrics[d].vo2max).sort().pop();
  const vo2 = vo2Day ? metrics[vo2Day].vo2max : null;
  const best = (sport, minKm, maxKm, toKm, e) => {
    const list = workouts.filter(w => w.date >= since && sportOf(w) === sport && w.km >= minKm && w.min && !/virtual/i.test(w.sport || ''));
    const ps = list.filter(w => w.km <= maxKm).map(w => riegel(w.min, w.km, toKm, e));
    return ps.length ? Math.min(...ps) : null;
  };
  const run = RUN_DISTANCES.map(([label, km]) => ({ label, vo2: vo2 ? timeFromVo2(vo2, km) : null, recent: best('Run', 3, 60, km) }));
  const swim = SWIM_DISTANCES.map(([label, km]) => ({ label, recent: best('Swim', 0.4, 10, km, 1.04) }));
  const bike = BIKE_DISTANCES.map(([label, km]) => ({ label, recent: best('Bike', 15, 300, km, 1.03) }));
  return { vo2, vo2Day, run, swim, bike };
}

// Predicted times now and at an earlier date, for the distances that matter: your race's legs, or 5 km, 10 km,
// 1500 m swim and 40 km ride. Each: { sport, label, now, before } in minutes (faster is smaller).
export function predictionChanges(metrics, workouts, now, before, race) {
  const a = predictions(metrics, workouts, now), b = predictions(metrics, workouts, before);
  const val = (p, sp, i) => { const r = p[sp][i]; return sp === 'run' ? (r.recent && r.vo2 ? Math.min(r.recent, r.vo2) : r.recent ?? r.vo2) : r.recent; };
  const need = RACES[race?.kind]?.need;
  const pickRun = need?.run ? (need.run >= 30 ? [3] : need.run >= 15 ? [2] : need.run >= 8 ? [1] : [0]) : [0, 1];
  const pickSwim = need?.swim ? [need.swim >= 3 ? 3 : need.swim >= 1.7 ? 2 : need.swim >= 1.2 ? 1 : 0] : need ? [] : [1];
  const pickBike = need?.bike ? [need.bike >= 150 ? 3 : need.bike >= 70 ? 2 : need.bike >= 30 ? 1 : 0] : need ? [] : [1];
  const out = [];
  for (const [sp, idx, name] of [['swim', pickSwim, 'Swim'], ['bike', pickBike, 'Bike'], ['run', need && !need.run ? [] : pickRun, 'Run']])
    for (const i of idx) { const n = val(a, sp, i); if (n) out.push({ sport: name, label: a[sp][i].label, now: n, before: val(b, sp, i) }); }
  return out;
}

// ---------- Race readiness ----------
// need: the longest single session to have done recently, per sport (km). ctl: fitness to aim for on race day.
export const RACES = {
  '5k': { label: '5 km run', need: { run: 5 }, ctl: 30, form: [0, 20] },
  '10k': { label: '10 km run', need: { run: 10 }, ctl: 35, form: [0, 20] },
  half: { label: 'Half marathon', need: { run: 16 }, ctl: 45, form: [5, 25] },
  marathon: { label: 'Marathon', need: { run: 30 }, ctl: 60, form: [5, 25] },
  sprint: { label: 'Sprint triathlon', need: { swim: 0.75, bike: 20, run: 5 }, ctl: 35, form: [0, 20] },
  olympic: { label: 'Olympic triathlon', need: { swim: 1.5, bike: 40, run: 10 }, ctl: 50, form: [5, 20] },
  half_ironman: { label: '70.3 / half Ironman', need: { swim: 1.9, bike: 75, run: 16 }, ctl: 65, form: [5, 25] },
  ironman: { label: 'Ironman', need: { swim: 3.2, bike: 150, run: 28 }, ctl: 85, form: [10, 25] },
  ride: { label: 'Cycling event (~100 km)', need: { bike: 80 }, ctl: 50, form: [5, 25] },
  swim: { label: 'Open-water swim', need: { swim: 2 }, ctl: 30, form: [0, 20] },
};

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
    'Long sessions': (m => `Build up to a longer ${m.join(' and ')} session${m.length > 1 ? 's' : ''}, closer to race distance, in the next few weeks.`)(longs.filter(l => l.score < 100).map(l => SPORTS[l.sp].toLowerCase())),
    Consistency: 'Aim for at least 3 sessions every week; regular training beats occasional big weeks.',
    Freshness: onDay && onDay.tsb < R.form[0] ? 'You’d arrive tired. Ask your coach to taper (cut volume) in the last 7–10 days.' : 'You’d arrive very fresh but may lose some fitness: keep a little intensity in race week.',
  }[weakest.key];
  return { R, daysTo, score, parts, onDay, tip, lvl: score >= 75 ? 'go' : score >= 50 ? 'mid' : 'low' };
}
