// Plan vs actual: which finished session belongs to which planned one, and how closely it matched.
//
// How Pulse links them: your watch → Garmin Connect → intervals.icu → Pulse (on sync).
// A finished session is matched to the plan by DATE and SPORT: a ride on a planned bike day, and so on.
// If you did two sessions of that sport that day, the one closest to the planned length is used.
// You can also link a session to a planned one by hand (or mark it extra); that always wins.
import { addDays, key, parse, today } from './dates';
import { autoSteps, planDay, sportOf } from './coachplan';
import { plannedLoad } from './performance';

const PLAN_SPORT = { run: 'Run', bike: 'Bike', swim: 'Swim', strength: 'Strength', mobility: 'Mobility' };
const sameSport = (pd, w) => pd.type === 'sport' || PLAN_SPORT[pd.type] === sportOf(w);

// The planned session's steps ("- 4m Z4 HR", repeats like "Main set 5x") as minutes in each zone.
// Returns { field: hrZ | paceZ | pwrZ, mins: [Z1, Z2, ...], total } or null.
export function plannedZones(pd) {
  if (!pd || !['run', 'bike', 'swim'].includes(pd.type)) return null;
  const text = (pd.steps || '').trim() || autoSteps(pd);
  const mins = [0, 0, 0, 0, 0, 0, 0];
  let reps = 1, field = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { reps = 1; continue; }
    if (!line.startsWith('-')) { const m = line.match(/(\d+)\s*x\s*$/i); reps = m ? +m[1] : 1; continue; }
    const d = line.match(/(\d+(?:\.\d+)?)\s*(h|m|s)(?![a-z])/i);
    if (!d) continue; // distance steps: skipped
    const len = +d[1] * ({ h: 60, m: 1, s: 1 / 60 }[d[2].toLowerCase()]) * reps;
    let lo, hi;
    const z = line.match(/Z(\d)(?:\s*-\s*Z?(\d))?/i);
    const pc = line.match(/(\d+)(?:\s*-\s*(\d+))?\s*%/);
    if (z) { lo = +z[1]; hi = +(z[2] || z[1]); field = field || (/pace/i.test(line) ? 'paceZ' : 'hrZ'); }
    else if (pc) {
      const toZ = p => (p < 55 ? 1 : p < 76 ? 2 : p < 91 ? 3 : p < 106 ? 4 : p < 121 ? 5 : p < 151 ? 6 : 7);
      lo = toZ(+pc[1]); hi = toZ(+(pc[2] || pc[1])); field = field || 'pwrZ';
    } else continue;
    for (let i = lo; i <= hi; i++) mins[Math.min(6, i - 1)] += len / (hi - lo + 1);
  }
  const total = mins.reduce((a, b) => a + b, 0);
  return total ? { field: field || 'hrZ', mins, total } : null;
}

// Easy (Z1–2), moderate (Z3) and hard (Z4+) minutes from a list of minutes per zone.
const groups = m => [m.slice(0, 2), m.slice(2, 3), m.slice(3)].map(g => Math.round(g.reduce((a, b) => a + (b || 0), 0)));

const ratioStatus = r => (r == null ? null : r >= 0.8 && r <= 1.2 ? 'go' : r >= 0.5 && r <= 1.5 ? 'mid' : 'low');

// How a finished session compares with its planned one.
export function compareSession(pd, w) {
  if (!pd || pd.type === 'rest' || !w) return null;
  const rows = [], add = (label, plan, actual, status) => rows.push({ label, plan, actual, status });
  const scores = [];
  if (!sameSport(pd, w)) add('Session', pd.title, `${w.name} (${sportOf(w).toLowerCase()})`, 'low');
  // Duration.
  if (pd.min && w.min) {
    const r = w.min / pd.min;
    add('Duration', `${pd.min} min`, `${w.min} min`, ratioStatus(r));
    scores.push(Math.max(0, 100 - Math.max(0, Math.abs(r - 1) - 0.1) * 150));
  }
  // Distance, when the plan names one (e.g. "10 km").
  const km = (`${pd.target} ${pd.title}`.match(/(\d+(?:[.,]\d+)?)\s*km\b/i) || [])[1];
  if (km && w.km) add('Distance', `${km.replace(',', '.')} km`, `${w.km} km`, ratioStatus(w.km / +km.replace(',', '.')));
  // Or in metres, as swims usually are (e.g. "1750m push-pull"). Only 100 m or more, so "10m" (minutes) isn't misread.
  const m = !km && (`${pd.target} ${pd.title}`.match(/\b(\d{3,5})\s*m\b/i) || [])[1];
  if (m && w.km) add('Distance', `${m} m`, `${Math.round(w.km * 1000)} m`, ratioStatus((w.km * 1000) / +m));
  // Training load.
  const pl = plannedLoad(pd);
  if (pl && w.load) add('Training load', `~${pl}`, `${Math.round(w.load)}`, ratioStatus(w.load / pl));
  // Intensity: planned minutes in each zone vs actual.
  let zones = null;
  const pz = plannedZones(pd);
  if (pz) {
    const field = w[pz.field] ? pz.field : w.hrZ ? 'hrZ' : w.paceZ ? 'paceZ' : w.pwrZ ? 'pwrZ' : null;
    if (field) {
      const actual = w[field].map(s => s / 60);
      const pg = groups(pz.mins), ag = groups(actual);
      ['Easy (Z1–2)', 'Moderate (Z3)', 'Hard (Z4+)'].forEach((l, i) => {
        const st = pg[i] < 3 ? (ag[i] > 8 ? 'mid' : 'go') : ratioStatus(ag[i] / pg[i]);
        add(l, `${pg[i]} min`, `${ag[i]} min`, st);
      });
      // Similarity of the two zone mixes, 0–100.
      const pt = pg.reduce((a, b) => a + b, 0) || 1, at = ag.reduce((a, b) => a + b, 0) || 1;
      scores.push(Math.round((1 - pg.reduce((s, v, i) => s + Math.abs(v / pt - ag[i] / at), 0) / 2) * 100));
      zones = { field, plan: pz.mins, actual, unit: { hrZ: 'heart rate', paceZ: 'pace', pwrZ: 'power' }[field], planField: pz.field };
    }
  }
  // Strength: exercise by exercise.
  let lifts = null;
  if (pd.items?.length && w.sets?.length) {
    const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
    lifts = pd.items.map(it => {
      const done = w.sets.filter(s => norm(s.ex) === norm(it.name));
      const low = +(String(it.reps).match(/\d+/) || [0])[0];
      const hit = done.filter(s => !low || +s.r >= low).length;
      const top = Math.max(0, ...done.map(s => +s.w || 0));
      const status = !done.length ? 'low' : done.length >= it.sets && hit >= it.sets ? 'go' : 'mid';
      return { name: it.name, plan: `${it.sets} × ${it.reps}${it.weight ? ` @ ${it.weight} kg` : ''}`, actual: done.length ? `${done.length} × ${done.map(s => s.r).join(', ')}${top ? ` @ ${top} kg` : ''}` : 'not done', status, frac: Math.min(1, hit / it.sets) };
    });
    const extra = [...new Set(w.sets.map(s => s.ex))].filter(ex => !pd.items.some(it => norm(it.name) === norm(ex)));
    lifts.push(...extra.map(ex => ({ name: ex, plan: 'not planned', actual: `${w.sets.filter(s => s.ex === ex).length} set${w.sets.filter(s => s.ex === ex).length > 1 ? 's' : ''}`, status: 'mid', extra: true })));
    scores.push(Math.round((lifts.filter(l => !l.extra).reduce((a, l) => a + l.frac, 0) / pd.items.length) * 100));
  }
  if (!sameSport(pd, w)) scores.push(20);
  const score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  let lvl = score == null ? null : score >= 80 ? 'go' : score >= 50 ? 'mid' : 'low';
  // A planned exercise not finished, or anything far off, means "partly" at best.
  if (lvl === 'go' && (rows.some(r => r.status === 'low') || lifts?.some(l => !l.extra && l.status !== 'go'))) lvl = 'mid';
  // One line on what stood out.
  const off = [...rows.filter(r => r.status === 'low' || r.status === 'mid').map(r => r.label.toLowerCase()), ...(lifts || []).filter(l => !l.extra && l.status !== 'go').map(l => l.name.toLowerCase())];
  const summary = score == null ? 'Not enough data to compare.'
    : lvl === 'go' ? 'Done to plan.' : off.length ? `Short of or off the plan in: ${off.join(', ')}.` : 'Close to the plan, with small differences.';
  return { score, lvl, rows, zones, lifts, summary, planned: pd };
}

// Links you set by hand: { workoutId: 'YYYY-MM-DD' (the planned day it belongs to) | 'none' (extra) }.
// Set by the store, so every plan-vs-actual check follows them.
let LINKS = {};
export function setLinks(l) { LINKS = l || {}; }
export const linkOf = id => LINKS[id];

// The finished session that belongs to a planned day (or null).
// A session you linked to this day wins. Otherwise Pulse picks by date and sport, skipping
// sessions you linked elsewhere or marked as extra.
export function matchFor(pd, workouts) {
  if (!pd || pd.type === 'rest') return null;
  const linked = workouts.find(w => LINKS[w.id] === pd.date);
  if (linked) return linked;
  const same = workouts.filter(w => w.date === pd.date && !LINKS[w.id]);
  const pool = same.filter(w => sameSport(pd, w));
  if (!pool.length) return null;
  return pool.slice().sort((a, b) => Math.abs((a.min || 0) - pd.min) - Math.abs((b.min || 0) - pd.min))[0];
}

// The planned day a finished session belongs to (or null if it was extra).
export function plannedFor(plan, w, workouts) {
  const l = LINKS[w.id];
  if (l === 'none') return null;
  if (l) { const d = plan ? planDay(plan, l) : null; return d && d.type !== 'rest' ? d : null; }
  const pd = plan ? planDay(plan, w.date) : null;
  if (!pd || pd.type === 'rest') return null;
  const m = matchFor(pd, workouts);
  // Matched: this is the planned session. Another session matched (or was linked here): this one was extra.
  // Nothing of that sport that day: compare anyway, so a swap (e.g. a run instead of a ride) shows up.
  return m ? (m.id === w.id ? pd : null) : pd;
}

// Planned sessions near a finished one, for linking by hand: up to `days` either side, not rest days.
export function linkChoices(plan, w, days = 7) {
  if (!plan) return [];
  const lo = key(addDays(parse(w.date), -days)), hi = key(addDays(parse(w.date), days));
  return plan.days.filter(d => d.type !== 'rest' && d.date >= lo && d.date <= hi)
    .sort((a, b) => Math.abs(parse(a.date) - parse(w.date)) - Math.abs(parse(b.date) - parse(w.date)));
}

// Finished sessions near a planned day that could be linked to it.
export function sessionChoices(pd, workouts, days = 3) {
  const lo = key(addDays(parse(pd.date), -days)), hi = key(addDays(parse(pd.date), days));
  return workouts.filter(w => w.date >= lo && w.date <= hi)
    .sort((a, b) => Math.abs(parse(a.date) - parse(pd.date)) - Math.abs(parse(b.date) - parse(pd.date)));
}

// Monday–Sunday: what was planned, what was done, and how well it matched.
export function weekStatus(plan, workouts, monday) {
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => {
    const k = key(addDays(parse(monday), i));
    const pd = plan && k >= plan.start && k <= plan.end ? planDay(plan, k) : null;
    const w = matchFor(pd, workouts);
    const cmp = w ? compareSession(pd, w) : null;
    const status = !pd || pd.type === 'rest' ? 'rest' : w ? (cmp?.lvl || 'go') : k < t ? 'missed' : k === t ? 'today' : 'upcoming';
    return { k, pd, w, cmp, status };
  });
  const matched = new Set(days.map(d => d.w?.id).filter(Boolean));
  const extras = workouts.filter(w => w.date >= monday && w.date <= key(addDays(parse(monday), 6)) && !matched.has(w.id));
  const due = days.filter(d => d.pd && d.pd.type !== 'rest' && d.k <= t);
  const done = due.filter(d => d.w);
  const scores = done.map(d => d.cmp?.score).filter(s => s != null);
  return { days, extras, due: due.length, done: done.length, avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
}
