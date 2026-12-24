// Plan vs actual: which finished session belongs to which planned one, and how closely it matched.
//
// How Pulse links them: your watch → Garmin Connect → intervals.icu → Pulse (on sync).
// A finished session is matched to the plan by DATE and SPORT: a ride on a planned bike day, and so on.
// If you did two sessions of that sport that day, the one closest to the planned length is used.
// You can also link a session to a planned one by hand (or mark it extra); that always wins.
import { addDays, key, parse, today } from './dates';
import { autoSteps, planDay, planDays, planSession, sportOf } from './coachplan';
import { plannedLoad } from './performance';
import { wDist } from './distance';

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
  if (km && w.km) add('Distance', `${km.replace(',', '.')} km`, wDist(w), ratioStatus(w.km / +km.replace(',', '.')));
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
  if (pd.items?.length && (w.sets?.length || w.type === 'strength' || pd.type === 'strength')) {
    const sets = w.sets || [];
    const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
    lifts = pd.items.map(it => {
      // A warm-up done as its own watch activity, linked to this session, counts as done.
      if (/warm[- ]?up/i.test(it.name) && w.parts?.length) return { name: it.name, plan: `${it.sets} × ${it.reps}`, actual: w.parts.map(p => `${p.name} ${p.min ?? '?'} min`).join(', '), status: 'go', frac: 1 };
      const done = sets.filter(s => norm(s.ex) === norm(it.name));
      const low = +(String(it.reps).match(/\d+/) || [0])[0];
      const hit = done.filter(s => !low || +(String(s.r).match(/\d+(?:\.\d+)?/) || [0])[0] >= low).length;
      const top = Math.max(0, ...done.map(s => +s.w || 0));
      const status = !done.length ? 'low' : done.length >= it.sets && hit >= it.sets ? 'go' : 'mid';
      return { name: it.name, plan: `${it.sets} × ${it.reps}${it.weight ? ` @ ${it.weight} kg` : ''}`, actual: done.length ? `${done.length} × ${done.map(s => s.r).join(', ')}${top ? ` @ ${top} kg` : ''}` : 'not logged', status, frac: Math.min(1, hit / it.sets) };
    });
    const extra = [...new Set(sets.map(s => s.ex))].filter(ex => !pd.items.some(it => norm(it.name) === norm(ex)));
    lifts.push(...extra.map(ex => ({ name: ex, plan: 'not planned', actual: `${sets.filter(s => s.ex === ex).length} set${sets.filter(s => s.ex === ex).length > 1 ? 's' : ''}`, status: 'mid', extra: true })));
    // Only scored once some sets are logged: with none, Pulse can't tell what you did.
    if (sets.length) scores.push(Math.round((lifts.filter(l => !l.extra).reduce((a, l) => a + l.frac, 0) / pd.items.length) * 100));
  }
  if (!sameSport(pd, w)) scores.push(20);
  const score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  let lvl = score == null ? null : score >= 80 ? 'go' : score >= 50 ? 'mid' : 'low';
  // A planned exercise not finished, or anything far off, means "partly" at best.
  const counted = w.sets?.length ? lifts || [] : []; // exercises only count once some sets are logged
  if (lvl === 'go' && (rows.some(r => r.status === 'low') || counted.some(l => !l.extra && l.status !== 'go'))) lvl = 'mid';
  // One line on what stood out.
  const off = [...rows.filter(r => r.status === 'low' || r.status === 'mid').map(r => r.label.toLowerCase()), ...counted.filter(l => !l.extra && l.status !== 'go').map(l => l.name.toLowerCase())];
  const summary = score == null ? 'Not enough data to compare.'
    : lvl === 'go' ? 'Done to plan.' : off.length ? `Short of or off the plan in: ${off.join(', ')}.` : 'Close to the plan, with small differences.';
  return { score, lvl, rows, zones, lifts, summary, planned: pd };
}

// Links you set by hand: { workoutId: planned session id ("2026-12-21" or "2026-12-21_2") | 'none' (extra) }.
// Links made before double days hold just a date, which is the id of that day's first session.
// Set by the store with the plan, so every plan-vs-actual check follows them.
let LINKS = {}, PLAN = null;
export function setLinks(l, plan) { LINKS = l || {}; PLAN = plan || null; }
export const linkOf = id => LINKS[id];
const linkedTo = (w, pd) => LINKS[w.id] === pd.id || (LINKS[w.id] === pd.date && pd.id === pd.date);

// Which finished session belongs to each planned session on one day: { sessionId: workout }.
// Sessions you linked by hand come first; then Pulse matches by sport, each session to the
// unlinked activity that day closest to its planned length, never one activity twice.
function assign(sessions, workouts) {
  const out = {}, used = new Set();
  for (const s of sessions) { const l = workouts.find(w => linkedTo(w, s)); if (l) { out[s.id] = l; used.add(l.id); } }
  const date = sessions[0]?.date;
  for (const s of sessions) {
    if (out[s.id]) continue;
    const pool = workouts.filter(w => w.date === date && !LINKS[w.id] && !w.partOf && !used.has(w.id) && sameSport(s, w))
      .sort((a, b) => Math.abs((a.min || 0) - s.min) - Math.abs((b.min || 0) - s.min));
    if (pool[0]) { out[s.id] = pool[0]; used.add(pool[0].id); }
  }
  return out;
}
const dayOf = pd => { const l = PLAN ? planDays(PLAN, pd.date) : []; return l.some(x => x.id === pd.id) ? l : [pd]; };

// The finished session that belongs to a planned session (or null).
export function matchFor(pd, workouts) {
  if (!pd || pd.type === 'rest') return null;
  return assign(dayOf(pd), workouts)[pd.id] || null;
}

// The planned session a finished one belongs to (or null if it was extra).
export function plannedFor(plan, w, workouts) {
  const l = LINKS[w.id];
  if (l === 'none' || w.partOf) return null; // extra, or part of another session
  if (l) { const d = plan ? planSession(plan, l) : null; return d && d.type !== 'rest' ? d : null; }
  const day = plan ? planDays(plan, w.date) : [];
  if (!day.length) return null;
  const a = assign(day, workouts);
  const mine = day.find(s => a[s.id]?.id === w.id);
  if (mine) return mine;
  // Not matched: if a planned session that day has nothing yet, compare with it anyway, so a swap
  // (e.g. a run instead of a ride) shows up. Otherwise it was an extra session.
  return day.find(s => !a[s.id]) || null;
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

// A day's overall mark from its sessions' marks: ✓ only when every session was done to plan.
function dayMark(list) {
  if (!list.length) return 'rest';
  const s = list.map(x => x.status), done = s.filter(x => ['go', 'mid', 'low'].includes(x));
  if (s.every(x => x === s[0])) return s[0];
  if (!done.length) return s.includes('missed') ? 'missed' : s.includes('today') ? 'today' : 'upcoming';
  return s.includes('missed') || done.some(x => x !== 'go') ? 'mid' : done.length === s.length ? 'go' : 'mid';
}

// Monday–Sunday: what was planned, what was done, and how well it matched.
// Each day has `items` (one per planned session) and, for days with one session, pd / w / cmp as before.
export function weekStatus(plan, workouts, monday) {
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => {
    const k = key(addDays(parse(monday), i));
    const inPlan = plan && k >= plan.start && k <= plan.end;
    const sessions = inPlan ? planDays(plan, k) : [];
    const a = assign(sessions, workouts);
    const items = sessions.map(pd => {
      const w = a[pd.id] || null, cmp = w ? compareSession(pd, w) : null;
      return { pd, w, cmp, status: w ? (cmp?.lvl || 'go') : k < t ? 'missed' : k === t ? 'today' : 'upcoming' };
    });
    const first = items[0];
    return { k, pd: first?.pd || (inPlan ? planDay(plan, k) : null), w: first?.w || null, cmp: first?.cmp || null, status: dayMark(items), items };
  });
  const all = days.flatMap(d => d.items.map(x => ({ ...x, k: d.k })));
  const matched = new Set(all.map(x => x.w?.id).filter(Boolean));
  const extras = workouts.filter(w => w.date >= monday && w.date <= key(addDays(parse(monday), 6)) && !matched.has(w.id) && !w.partOf);
  const due = all.filter(x => x.k <= t);
  const done = due.filter(x => x.w);
  const scores = done.map(x => x.cmp?.score).filter(s => s != null);
  return { days, extras, due: due.length, done: done.length, avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
}
