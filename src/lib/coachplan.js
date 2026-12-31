// The coach's plan: reading it in, finding today's session, and sending your data back.
//
// The Pulse Coach page (in Claude) builds a plan and gives you text to copy.
// You paste that text into Pulse, and these functions turn it into workouts the app understands.
import { addDays, key, parse } from './dates';
import { raceListLines } from './races';
import { seasonLines } from './season';
import { transitionLines } from './transitions';
import { glucoseLines } from './glucose';
import { bestLines, fmtDur, stravaBests } from './bests';
import { DISCIPLINES, FROM_CODE, allTime, kmText } from './totals';
import { withStrava } from './stravaimport';
import { garminLines } from './garmin';
import { loadByDay, readiness } from './coach';
import { LIB, PLANS } from './library';
import { RACES, bestOf, fmtTime, predictionChanges, predictions, raceReadiness, zoneTotals, resultLines } from './performance';
import { compareSession, matchFor, plannedFor } from './compliance';
import { repNotes, techParts } from './laps';
import { brickRide, isOpenWater } from './bricks';
import { niggleLines } from './niggles';
import { recoveryTime } from './recovery';
import { moveLines } from './calendar';
import { wDist } from './distance';

// The Pulse Coach page in Claude.
export const COACH_URL = 'https://claude.ai/artifact/CB1mW6smyYmtHLN7gG3iUt';

const TYPES = ['strength', 'run', 'bike', 'swim', 'mobility', 'sport', 'rest'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const num = v => (v == null || v === '' || isNaN(+v) ? null : +v);

// Check pasted text and return a clean plan, or throw an Error with a message a person can act on.
export function readPlan(text) {
  let p;
  const raw = String(text || '').trim();
  // Allow a little extra text around the plan, such as a stray word copied by accident.
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  try { p = JSON.parse(start >= 0 ? raw.slice(start, end + 1) : raw); } catch {
    throw new Error('That doesn’t look like a plan. In Pulse Coach, open Plan, tap “Copy plan for Pulse”, then paste here.');
  }
  if (!p || p.pulsePlan !== 1 || !Array.isArray(p.days) || !p.days.length) throw new Error('That text isn’t a Pulse Coach plan. Copy it again from the Plan tab in Pulse Coach.');
  const days = withIds(p.days.filter(d => d && DATE.test(d.date)).map(d => {
    const type = TYPES.includes(d.type) ? d.type : 'sport';
    return {
      date: d.date, when: ['AM', 'PM'].includes(d.when) ? d.when : '', type, title: String(d.title || (type === 'rest' ? 'Rest' : 'Session')),
      min: num(d.min) ?? 0, intensity: String(d.intensity || ''), target: String(d.target || ''),
      steps: ['run', 'bike', 'swim'].includes(type) ? String(d.steps || '').slice(0, 2000) : '',
      items: type === 'rest' ? [] : (Array.isArray(d.items) ? d.items : []).filter(i => i && i.name).map(i => ({
        name: String(i.name), sets: Math.max(1, Math.round(num(i.sets) ?? 3)), reps: i.reps ?? '', weight: num(i.weight), rest: String(i.rest || ''), notes: String(i.notes || ''),
      })),
    };
  }));
  if (!days.length) throw new Error('The plan has no dated days in it. Build it again in Pulse Coach.');
  const n = p.nutrition && typeof p.nutrition === 'object' ? p.nutrition : {};
  const macro = m => ({ kcal: num(m?.kcal), protein: num(m?.protein), carbs: num(m?.carbs), fat: num(m?.fat) });
  return {
    name: String(p.name || 'Coach plan'), summary: String(p.summary || ''), start: days[0].date, end: days[days.length - 1].date, days,
    nutrition: {
      trainingDay: macro(n.trainingDay), restDay: macro(n.restDay), waterLitres: num(n.waterLitres),
      meals: (Array.isArray(n.meals) ? n.meals : []).filter(m => m && m.name).map(m => ({ name: String(m.name), ideas: (Array.isArray(m.ideas) ? m.ideas : []).map(String) })),
      avoid: (Array.isArray(n.avoid) ? n.avoid : []).map(String), notes: String(n.notes || ''),
    },
    rules: (Array.isArray(p.rules) ? p.rules : []).map(String),
    review: String(p.review || ''),
    mealPlan: readMeals(p.mealPlan),
    // The coach's weekly check-in analyses that came with the plan (kept by Pulse in its own list).
    checkins: (Array.isArray(p.checkins) ? p.checkins : []).filter(c => c && c.text && num(c.t)).map(c => ({
      id: String(c.id || c.t), t: num(c.t), version: num(c.version), text: String(c.text).slice(0, 4000), changes: (Array.isArray(c.changes) ? c.changes : []).map(String).slice(0, 20),
    })),
    version: Math.max(1, Math.round(num(p.version) ?? 1)),
    updated: num(p.updated) ?? num(p.created) ?? Date.now(),
    imported: Date.now(),
  };
}

// The coach's meal plan, if the plan came with one.
const SLOT_NAMES = ['Breakfast', 'Pre-training', 'During training', 'Post-training', 'Lunch', 'Snack', 'Dinner'];
function readMeals(m) {
  if (!m || !Array.isArray(m.days)) return null;
  const days = m.days.filter(d => d && DATE.test(d.date)).map(d => ({
    date: d.date,
    meals: (Array.isArray(d.meals) ? d.meals : []).filter(x => x && x.name).map(x => ({
      slot: SLOT_NAMES.includes(x.slot) ? x.slot : 'Snack', name: String(x.name),
      kcal: num(x.kcal), protein: num(x.protein), carbs: num(x.carbs), fat: num(x.fat),
      ingredients: (Array.isArray(x.ingredients) ? x.ingredients : []).map(String), method: String(x.method || ''),
    })),
  })).sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length) return null;
  return {
    days, tips: String(m.tips || ''),
    shopping: (Array.isArray(m.shopping) ? m.shopping : []).filter(g => g && Array.isArray(g.items)).map(g => ({ group: String(g.group || 'Other'), items: g.items.map(String) })),
  };
}

// A plan holds one entry per SESSION: a day with two sessions (e.g. AM swim, PM run) has two entries
// with the same date, and a rest day has one "rest" entry. Each entry has an id: the date for the
// first session of a day ("2026-12-21"), then "2026-12-21_2" and so on. Ids stay the same when a
// session is moved to another day, so links and Garmin workouts follow it.
const WHEN_RANK = { AM: 0, '': 1, PM: 2 };
export const sortSessions = list => list.slice().sort((a, b) => a.date.localeCompare(b.date) || (WHEN_RANK[a.when || ''] - WHEN_RANK[b.when || '']));
export function withIds(days) {
  if (days.every(d => d.id)) return days;
  const by = {};
  for (const d of days) (by[d.date] = by[d.date] || []).push(d);
  const out = [];
  for (const date of Object.keys(by).sort()) {
    const work = sortSessions(by[date].filter(d => d.type !== 'rest')).slice(0, 3);
    if (!work.length) { out.push({ ...by[date][0], id: by[date][0].id || date }); continue; }
    work.forEach((d, i) => out.push({ ...d, id: d.id || (i ? `${date}_${i + 1}` : date), when: work.length > 1 ? d.when || '' : '' }));
  }
  return out;
}
// The plan with ids on every entry (plans imported before double days had none).
export const planWithIds = plan => (!plan || plan.days.every(d => d.id) ? plan : { ...plan, days: withIds(plan.days) });
// The first entry on a date (a session, or the rest day).
export const planDay = (plan, date) => plan?.days.find(d => d.date === date) || null;
// Every session planned on a date (none on a rest day).
export const planDays = (plan, date) => (plan ? sortSessions(plan.days.filter(d => d.date === date && d.type !== 'rest')) : []);
// One session by its id. An old-style id (just a date) finds the first session that day.
export const planSession = (plan, id) => plan?.days.find(d => d.id === id) || (DATE.test(String(id)) ? planDays(plan, id)[0] || null : null);
// A session's name with AM/PM on double days.
export const sessionLabel = d => (d.when ? `${d.when} · ${d.title}` : d.title);

// A planned session as a workout, in the same shape as the built-in ones in library.js.
// Returns null for rest days and ids not in the plan.
export function planWorkout(plan, id) {
  const d = planSession(plan, id);
  if (!d || d.type === 'rest') return null;
  const lifting = d.items.length > 0;
  return {
    name: d.title,
    type: d.type === 'strength' ? 'strength' : d.type === 'mobility' ? 'mobility' : 'cardio',
    min: d.min || 45,
    items: lifting ? d.items.map(i => [i.name, i.sets, i.reps, i.weight ?? 0, i.notes || '', i.rest || '']) : null,
    target: [d.intensity, d.target].filter(Boolean).join('. ') || 'Follow your coach’s notes.',
    sport: d.type,
  };
}

// The plan's sessions from `from` for `days` days, as intervals.icu calendar workouts.
// intervals.icu then sends them to Garmin Connect, which puts them on the watch.
const ICU_TYPE = { run: 'Run', bike: 'Ride', swim: 'Swim', strength: 'WeightTraining', mobility: 'Yoga', sport: 'Workout' };
// To intervals.icu, a line starting with "-" is a workout step and "5x" is a repeat, so notes avoid both.
const noteLines = t => String(t || '').split('\n').map(l => l.replace(/^\s*[-–•*]+\s*/, '').replace(/(\d)\s*[xX](?=\d|\b)/g, '$1×').trim()).filter(Boolean).join('\n');
// When the coach hasn't written steps, build simple ones from the session's length and intensity
// so the watch still guides it: warm-up, the main part (intervals if the notes say e.g. "5x4 min"), cool-down.
export function autoSteps(d) {
  const t = `${d.intensity} ${d.target} ${d.title}`.toLowerCase(), unit = d.type === 'swim' ? 'Pace' : 'HR';
  const z = /vo2|z(one)?\s*5/.test(t) ? 5 : /threshold|interval|hard|z(one)?\s*4|rpe\s*[89]/.test(t) ? 4 : /tempo|z(one)?\s*3|rpe\s*[67]/.test(t) ? 3
    : /recovery|very easy|z(one)?\s*1\b/.test(t) ? 1 : 2;
  const min = Math.max(10, Math.round(d.min || 45));
  if (min < 25) return `Main set\n- ${min}m Z${z} ${unit}`;
  const wu = min >= 60 ? 15 : 10, cd = 10, main = min - wu - cd;
  const easy = `Z1-Z2 ${unit}`;
  const rep = t.match(/(\d+)\s*[x×]\s*(\d+)\s*(min|m\b|s\b|sec)/);
  let body = `Main set\n- ${main}m Z${z} ${unit}`;
  if (rep || z >= 4) {
    const on = rep ? (/^s/.test(rep[3]) ? +rep[2] / 60 : +rep[2]) : 4;
    const rec = t.match(/(\d+)\s*(min|m\b)\s*(easy|rec|recovery|rest|jog|spin)/);
    const off = rec ? +rec[1] : Math.max(1, Math.round(on * 0.75));
    const n = Math.max(1, Math.min(rep ? +rep[1] : 99, Math.floor(main / (on + off))));
    const dur = v => (v < 1 ? `${Math.round(v * 60)}s` : `${Math.round(v * 10) / 10}m`);
    body = `Main set ${n}x\n- ${dur(on)} Z${Math.max(z, 4)} ${unit}\n- ${dur(off)} Z1 ${unit}`;
  }
  return `Warmup\n- ${wu}m ${easy}\n\n${body}\n\nCooldown\n- ${cd}m Z1 ${unit}`;
}

export function garminEvents(plan, from, days = 7) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = key(addDays(parse(from), i));
    for (const d of planDays(plan, date)) {
    const notes = noteLines([d.intensity, d.target].filter(Boolean).join('\n'));
    const lifts = d.items.map(x => `${x.name}: ${x.sets} × ${x.reps || '?'}${x.weight ? ` @ ${x.weight} kg` : ''}${x.rest ? `, rest ${x.rest}` : ''}${x.notes ? ` (${x.notes})` : ''}`).join('\n');
    const cardio = ['run', 'bike', 'swim'].includes(d.type), auto = cardio && !d.steps.trim();
    const steps = cardio ? (d.steps.trim() || autoSteps(d)) : '';
    const description = [notes, noteLines(lifts), steps].filter(Boolean).join('\n\n');
    out.push({
      date, sid: d.id, structured: cardio, auto,
      event: { category: 'WORKOUT', start_date_local: `${date}T${d.when === 'PM' ? '17:00' : d.when === 'AM' ? '06:00' : '00:00'}:00`, type: ICU_TYPE[d.type] || 'Workout', name: d.title, description, moving_time: (d.min || 0) * 60, external_id: `pulse-${d.id}` },
    });
    }
  }
  return out;
}

// Today's eating targets: training-day numbers when a session is planned, rest-day numbers otherwise.
export function todaysNutrition(plan, date) {
  if (!plan) return null;
  const d = planDay(plan, date), training = !!d && d.type !== 'rest';
  const t = (training ? plan.nutrition.trainingDay : plan.nutrition.restDay);
  const m = t?.kcal ? t : plan.nutrition.trainingDay;
  return { training, ...m, water: plan.nutrition.waterLitres, meals: plan.nutrition.meals, avoid: plan.nutrition.avoid, notes: plan.nutrition.notes };
}

// Group sports into the names a coach thinks in.
export function sportOf(w) {
  const s = String(w.sport || '').toLowerCase(), n = String(w.name || '').toLowerCase();
  if (/swim/.test(s) || /swim|pool/.test(n)) return 'Swim';
  if (/ride|bike|cycl/.test(s) || /ride|bike|cycl|zwift|trainer/.test(n)) return 'Bike';
  if (/run/.test(s) || /\brun|jog/.test(n)) return 'Run';
  if (w.type === 'strength' || /weight/.test(s)) return 'Strength';
  if (w.type === 'mobility') return 'Mobility';
  return w.sport || 'Other';
}
const paceTxt = (min, km, per) => { const p = (min / km) * per; return `${Math.floor(p)}:${String(Math.round((p % 1) * 60)).padStart(2, '0')}`; };

// All your races and a way to predict each finish, set by the store (raceplan.js imports this file).
let RACE_CTX = { races: [], predict: null, transitions: [] };
export function setRaceContext(races, predict, transitions) { RACE_CTX = { races, predict, transitions }; }

// Race, readiness, predictions and time in zones (last 4 weeks).
function performanceLines(metrics, workouts, plan, race, today) {
  const out = [];
  if (race && race.date >= today && RACES[race.kind]) {
    const rr = raceReadiness(race, metrics, workouts, plan);
    out.push(...raceListLines(RACE_CTX.races.length ? RACE_CTX.races : [race], today, RACE_CTX.predict));
    out.push(`Main race (readiness and race plan are for this one): ${race.name ? race.name + ', ' : ''}${RACES[race.kind].label} on ${race.date}${rr ? ` (race readiness ${rr.score}/100: ${rr.parts.map(p => `${p.key.toLowerCase()} ${p.score}`).join(', ')})` : ''}`);
    if (rr?.legs.some(l => l.time)) out.push('Predicted race legs (each as if fresh): ' + rr.legs.map(l => `${l.sport.toLowerCase()} ${l.label} ${l.time ? fmtTime(l.time) : 'not enough data'}`).join('; '));
  }
  const pr = predictions(metrics, workouts);
  const runs = pr.run.filter(r => r.vo2 || r.recent).map(r => `${r.label} ${[r.vo2 && fmtTime(r.vo2) + ' (VO2 max ' + pr.vo2 + ')', r.recent && fmtTime(r.recent) + ' (recent runs)'].filter(Boolean).join(' / ')}`);
  if (runs.length) out.push('Predicted run times: ' + runs.join('; '));
  for (const [sp, name] of [['bike', 'ride'], ['swim', 'swim']]) { const rows = pr[sp].filter(r => r.recent || r.result); if (rows.length) out.push(`Predicted ${name} times: ` + rows.map(r => `${r.label} ${fmtTime(bestOf(r))}${r.res ? ` (from their ${r.res.r.name})` : ''}`).join('; ')); }
  const res = pr.run.filter(r => r.res);
  if (res.length) out.push('Run predictions from their own race results: ' + res.map(r => `${r.label} ${fmtTime(r.result)} (from their ${r.res.r.name})`).join('; '));
  out.push(...resultLines());
  out.push(...seasonLines(RACE_CTX.races, today), ...transitionLines(RACE_CTX.transitions));
  const from = key(addDays(parse(today), -27));
  for (const [sp, f, name] of [['bike', 'hrZ', 'Bike HR'], ['bike', 'pwrZ', 'Bike power'], ['run', 'hrZ', 'Run HR'], ['run', 'paceZ', 'Run pace'], ['swim', 'paceZ', 'Swim pace'], ['swim', 'hrZ', 'Swim HR']]) {
    const z = zoneTotals(workouts, from, today, f, sp);
    if (z.all) out.push(`Time in ${name} zones, last 4 weeks: ` + z.secs.map((s, i) => `Z${i + 1} ${Math.round((s / z.all) * 100)}%`).join(', '));
  }
  return out;
}

// The headline numbers a coach needs before planning: fitness, recovery baselines, what you do and how fast, and your best lifts.
function summaryLines(metrics, list, from, to) {
  const out = ['SUMMARY'];
  const latest = Object.keys(metrics).filter(d => d <= to && metrics[d].ctl != null).sort().pop();
  if (latest) { const m = metrics[latest]; out.push(`Fitness (CTL) ${Math.round(m.ctl)}, fatigue (ATL) ${Math.round(m.atl)}, form ${Math.round(m.ctl - m.atl)} (intervals.icu, ${latest})`); }
  const last14 = Object.keys(metrics).filter(d => d > key(addDays(parse(to), -14)) && d <= to);
  const av = f => { const v = last14.map(d => metrics[d][f]).filter(x => x != null); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null; };
  const base = [['HRV', av('hrv'), 'ms'], ['resting HR', av('rhr'), 'bpm'], ['sleep', av('sleep'), 'h'], ['energy', av('bb'), '/100']].filter(x => x[1] != null);
  if (base.length) out.push('14-day averages: ' + base.map(([l, v, u]) => `${l} ${v} ${u}`).join(', '));
  const w = Object.keys(metrics).filter(d => d <= to && metrics[d].weight != null).sort().pop();
  if (w) out.push(`Latest weight ${metrics[w].weight} kg (${w})`);
  const weeks = Math.max(1, Math.round((parse(to) - parse(from)) / 6048e5));
  const by = {};
  for (const x of list) { const s = sportOf(x); (by[s] = by[s] || []).push(x); }
  for (const [s, xs] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
    const min = xs.reduce((a, x) => a + (+x.min || 0), 0), km = xs.reduce((a, x) => a + (+x.km || 0), 0);
    let line = `${s}: ${xs.length} sessions (${Math.round((xs.length / weeks) * 10) / 10} a week), ${Math.round(min / 60 * 10) / 10} h total`;
    const paced = xs.filter(x => x.km > 0 && x.min > 0), pk = paced.reduce((a, x) => a + x.km, 0), pm = paced.reduce((a, x) => a + x.min, 0);
    if (km) line += `, ${Math.round(km)} km`;
    if (s === 'Run' && pk) line += `, average pace ${paceTxt(pm, pk, 1)} /km, longest ${Math.max(...paced.map(x => x.km))} km`;
    if (s === 'Swim' && pk) line += `, average pace ${paceTxt(pm, pk, 0.1)} /100 m, longest ${Math.round(Math.max(...paced.map(x => x.km)) * 1000)} m`;
    if (s === 'Bike' && pk) line += `, average speed ${Math.round((pk / pm) * 600) / 10} km/h, longest ${Math.round(Math.max(...paced.map(x => x.min)))} min`;
    const hrs = xs.map(x => x.hr).filter(Boolean);
    if (hrs.length) line += `, average HR ${Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)}`;
    out.push(line);
  }
  const best = {};
  for (const x of list) for (const st of x.sets || []) { const kg = +st.w || 0; if (kg && (!best[st.ex] || kg > best[st.ex].w || (kg === best[st.ex].w && +st.r > +best[st.ex].r))) best[st.ex] = { w: kg, r: st.r }; }
  if (Object.keys(best).length) out.push('Best sets logged: ' + Object.entries(best).map(([e, b]) => `${e} ${b.w} kg × ${b.r}`).join('; '));
  const wk = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const a = key(addDays(parse(to), -7 * i - 6)), b = key(addDays(parse(to), -7 * i));
    const xs = list.filter(x => x.date >= a && x.date <= b);
    wk.push(`${a}: ${xs.length} sessions, ${Math.round(xs.reduce((s, x) => s + (+x.min || 0), 0) / 6) / 10} h`);
  }
  out.push('Week by week (7 days starting): ' + wk.join(' | '));
  if (!list.length) out.push('No sessions recorded in this period.');
  return out;
}

// A summary of the last 8 weeks to paste into Pulse Coach, for building a plan and for check-ins.
// This week (the last 7 days) against the 7 days before: the numbers a Sunday check-in turns on.
function weekLines(metrics, workouts, plan, food, now, race) {
  const span = (a, b) => { const ks = []; for (let d = addDays(now, -b); d <= addDays(now, -a); d = addDays(d, 1)) ks.push(key(d)); return ks; };
  const avg = (ks, f) => { const v = ks.map(f).filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const one = v => (v == null ? '–' : Math.round(v * 10) / 10);
  const week = ks => {
    const ws = workouts.filter(w => ks.includes(w.date));
    const planned = plan ? plan.days.filter(d => ks.includes(d.date) && d.type !== 'rest') : [];
    const scores = ws.map(w => { const pd = plan ? plannedFor(plan, w, workouts) : null; return pd ? compareSession(pd, w)?.score : null; }).filter(x => x != null);
    const eaten = ks.filter(k => food[k]?.length).map(k => food[k].reduce((a, e) => ({ kcal: a.kcal + (+e.kcal || 0), protein: a.protein + (+e.protein || 0) }), { kcal: 0, protein: 0 }));
    return {
      done: ws.length, planned: planned.length, hit: planned.filter(d => matchFor(d, ws)).length,
      match: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      hours: ws.reduce((a, w) => a + (w.min || 0), 0) / 60, load: ws.reduce((a, w) => a + (w.load || 0), 0),
      weight: avg(ks, k => metrics[k]?.weight), sleep: avg(ks, k => metrics[k]?.sleep), hrv: avg(ks, k => metrics[k]?.hrv), rhr: avg(ks, k => metrics[k]?.rhr),
      kcal: eaten.length ? eaten.reduce((a, e) => a + e.kcal, 0) / eaten.length : null, protein: eaten.length ? eaten.reduce((a, e) => a + e.protein, 0) / eaten.length : null, fedDays: eaten.length,
    };
  };
  const a = week(span(0, 6)), b = week(span(7, 13));
  const row = (label, f, u = '') => `${label}: ${f(a)}${u} (week before ${f(b)}${u})`;
  const L = ['', 'THIS WEEK (last 7 days) VS THE WEEK BEFORE'];
  L.push(row('Sessions', w => `${w.done}${w.planned ? `, ${w.hit} of ${w.planned} planned days done` : ''}`));
  L.push(row('Average plan match', w => (w.match == null ? '–' : w.match + '%')));
  L.push(row('Training', w => `${one(w.hours)} h, load ${Math.round(w.load)}`));
  L.push(row('Average weight', w => one(w.weight), ' kg') + (a.weight && b.weight ? `, change ${a.weight - b.weight >= 0 ? '+' : ''}${one(a.weight - b.weight)} kg (${one(((a.weight - b.weight) / b.weight) * 100)}%)` : ''));
  L.push(row('Average sleep', w => one(w.sleep), ' h'));
  L.push(row('Average HRV', w => one(w.hrv), ' ms'));
  L.push(row('Average resting HR', w => one(w.rhr), ' bpm'));
  L.push(row('Food logged', w => (w.fedDays ? `${w.fedDays} days, average ${Math.round(w.kcal)} kcal and ${Math.round(w.protein)} g protein` : 'none')));
  const pc = predictionChanges(metrics, workouts, key(now), key(addDays(now, -7)), race);
  if (pc.length) L.push('Predicted times now (a week ago): ' + pc.map(x => `${x.label} ${x.sport.toLowerCase()} ${fmtTime(x.now)} (${x.before ? fmtTime(x.before) : '–'})`).join('; '));
  const t = plan?.nutrition?.trainingDay;
  if (t?.kcal) L.push(`Plan targets on training days: ${t.kcal} kcal, ${t.protein ?? '?'} g protein`);
  return L;
}

// Long-term volume per year (intervals.icu plus Strava history, each session once) and best whole sessions, so the
// coach knows the athlete's background, not only the last 8 weeks.
function historyLines(totals, strava, today, paceFrom) {
  const years = withStrava(totals?.years || {}, strava?.rows || []);
  const ys = Object.keys(years).sort().reverse();
  if (!ys.length) return [];
  const NAMES = { Swim: 'swim', Bike: 'bike', Run: 'run', Row: 'rowing', Paddle: 'kayak/paddle' };
  const line = (label, sp) => `${label}: ` + (DISCIPLINES.filter(k => sp[k]?.n).map(k => `${NAMES[k]} ${sp[k].n}× ${kmText(k, sp[k].km)} ${Math.round(sp[k].secs / 360) / 10} h`).join(', ') || 'none');
  const out = ['TRAINING HISTORY (sessions per year, from intervals.icu and their Strava history):'];
  for (const y of ys.slice(0, 5)) out.push(line(y === today.slice(0, 4) ? `${y} so far` : y, years[y].sports));
  out.push(line(`All time since ${ys[ys.length - 1]}`, allTime(years).sports));
  const rows = strava?.rows || [];
  const LONG = [['S', 'swim'], ['B', 'ride'], ['R', 'run'], ['O', 'row'], ['K', 'paddle']].map(([c, n]) => {
    const xs = rows.filter(r => r[1] === c).sort((a, b) => b[2] - a[2]).slice(0, 3);
    return xs.length ? `${n} ${xs.map(r => `${kmText(FROM_CODE[c], r[2])} (${r[0]})`).join(', ')}` : null;
  }).filter(Boolean);
  if (LONG.length) out.push('Longest sessions in their history (proof of the distances they can cover, not current pace): ' + LONG.join('; '));
  const yearAgo = paceFrom || key(addDays(parse(today), -365)), since = paceFrom ? `since ${paceFrom}` : 'in the last 12 months';
  const sb = [['run', 'run'], ['swim', 'pool swim'], ['ow', 'open-water swim']].map(([k, n]) => {
    const pts = stravaBests(rows, k, yearAgo).filter(p => ['5 km', '10 km', 'Half marathon', '400 m', '750 m', '1500 m', '1.9 km'].includes(p.label));
    return pts.length ? `${n} ${pts.map(p => `${p.label} ${fmtDur(p.secs)} (${p.by.date})`).join(', ')}` : null;
  }).filter(Boolean);
  if (sb.length) out.push(`Best whole sessions ${since} (average pace over a session at least that long): ` + sb.join('; '));
  out.push(paceFrom ? `The athlete says only training from ${paceFrom} on reflects their current fitness: set paces, zones and predictions from that, and treat anything older as history (proof of distance done), not current ability.` : 'For current paces use their recent race results, the last 12 months and recent training, not older bests.');
  return out;
}

// Training between the athlete's current-fitness date and the detailed weeks: one line per week and per session,
// so the coach sees the whole build without every lap and set.
function earlierLines(metrics, workouts, strava, paceFrom, before) {
  if (!paceFrom || paceFrom >= before) return [];
  const ws = workouts.filter(w => w.date >= paceFrom && w.date < before);
  const CODE_SP = { S: 'Swim', B: 'Ride', R: 'Run', O: 'Rowing', K: 'Kayaking' };
  // Strava sessions Pulse has no record of (e.g. ones intervals.icu couldn't share)
  const extra = (strava?.rows || []).filter(r => r[0] >= paceFrom && r[0] < before && !ws.some(w => w.date === r[0] && w.km && Math.abs(w.km - r[2]) < 0.3))
    .map(r => ({ date: r[0], name: r[6] || 'Strava session', sport: CODE_SP[r[1]], min: Math.round(r[3] / 60), km: Math.round(r[2] * 100) / 100, fromStrava: true }));
  const all = [...ws, ...extra].sort((a, b) => a.date.localeCompare(b.date));
  if (!all.length) return [];
  const mon = d => { const x = parse(d); return key(addDays(x, -((x.getDay() + 6) % 7))); };
  const weeks = {};
  for (const w of all) (weeks[mon(w.date)] ||= []).push(w);
  const avg = (ks, f) => { const v = ks.map(k => metrics[k]?.[f]).filter(x => x != null); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null; };
  const out = ['', `EARLIER TRAINING ${paceFrom} to ${key(addDays(parse(before), -1))} (part of their current fitness; summarised, the detailed days follow below)`, 'Weeks: week starting, sessions and hours per sport, longest session, average HRV / resting HR / sleep'];
  for (const wk of Object.keys(weeks).sort()) {
    const by = {};
    for (const w of weeks[wk]) { const sp = sportOf(w); (by[sp] ||= { n: 0, min: 0, km: 0 }); by[sp].n++; by[sp].min += +w.min || 0; by[sp].km += +w.km || 0; }
    const long = weeks[wk].reduce((a, w) => ((+w.min || 0) > (+a.min || 0) ? w : a));
    const days = Array.from({ length: 7 }, (_, i) => key(addDays(parse(wk), i)));
    const rec = [['HRV', avg(days, 'hrv')], ['RHR', avg(days, 'rhr')], ['sleep h', avg(days, 'sleep')]].filter(([, v]) => v != null).map(([l, v]) => `${l} ${v}`).join(', ');
    out.push(`${wk}: ` + Object.entries(by).map(([sp, t]) => `${sp.toLowerCase()} ${t.n}× ${Math.round(t.min / 6) / 10} h${t.km ? ` ${Math.round(t.km * 10) / 10} km` : ''}`).join(', ') + `; longest ${long.name} ${long.min ?? '?'} min` + (rec ? `; ${rec}` : ''));
  }
  out.push('', 'Earlier sessions: date, name (type, min, distance, avg HR, load)');
  for (const w of all) out.push(`${w.date} ${w.name} (${w.sport || w.type || ''}, ${w.min ?? '?'} min${w.km ? `, ${w.fromStrava ? w.km + ' km' : wDist(w)}` : ''}${w.hr ? `, HR ${Math.round(w.hr)}` : ''}${w.load ? `, load ${Math.round(w.load)}` : ''})${w.fromStrava ? ' [from Strava]' : ''}`);
  return out;
}

// Pulse's recovery-time estimate, as one line for the coach.
function recoveryLine(metrics, workouts) {
  const rt = recoveryTime(metrics, workouts);
  return rt.hours ? `Recovery time (Pulse estimate from session loads, HRV, sleep and form): about ${rt.hours} h still to go, mostly from ${rt.from.name} (${rt.from.date})${rt.why.length ? `; adjusted for ${rt.why.join(', ')}` : ''}` : 'Recovery time (Pulse estimate): recovered';
}

export function coachExport(metrics, workouts, plan, days = 56, food = {}, feel = {}, race = null, { reviews = {}, laps = {}, niggles = {}, moves = [], glucose = [], bests = null, totals = null, strava = null, paceFrom = null } = {}) {
  const now = new Date(), from = key(addDays(now, -days + 1)), loads = loadByDay(workouts);
  const r1 = v => (v == null ? '' : Math.round(v * 10) / 10);
  const inRange = workouts.filter(w => w.date >= from && w.date <= key(now));
  const lines = ['PULSE DATA ' + from + ' to ' + key(now), '', ...summaryLines(metrics, inRange, from, key(now)), recoveryLine(metrics, workouts), ...performanceLines(metrics, workouts, plan, race, key(now)), ...weekLines(metrics, workouts, plan, food, now, race), ...niggleLines(niggles, from, key(now)), ...glucoseLines(glucose, metrics, key(addDays(now, -27))), ...bestLines(bests), ...historyLines(totals, strava, key(now), paceFrom), ...earlierLines(metrics, workouts, strava, paceFrom, from), ...garminLines(metrics, Array.from({ length: 7 }, (_, i) => key(addDays(now, i - 6)))), ...moveLines(moves), '', 'Daily: date, readiness, HRV ms, resting HR, sleep h, sleep score, energy, weight kg, steps, training load'];
  for (let d = parse(from); key(d) <= key(now); d = addDays(d, 1)) {
    const k = key(d), m = metrics[k] || {}, r = readiness(metrics, k);
    lines.push([k, r?.score ?? '', m.hrv ?? '', m.rhr ?? '', r1(m.sleep), m.sleepScore ?? '', m.bb ?? '', m.weight ?? '', m.steps ?? '', loads[k] ? Math.round(loads[k]) : ''].join(','));
  }
  const fed = Object.keys(food).filter(d => d >= from && food[d]?.length).sort();
  if (fed.length) {
    lines.push('', 'Food logged: date, kcal, protein g, carbs g, fat g');
    for (const d of fed) {
      const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
      for (const e of food[d]) for (const f of Object.keys(t)) t[f] += +e[f] || 0;
      lines.push([d, ...Object.values(t).map(Math.round)].join(','));
    }
    // Around training, and supplements: the last 14 days.
    const since = key(addDays(now, -13)), item = e => `${e.name}${e.dose ? ` ${e.dose}` : ''}`;
    const around = fed.filter(d => d >= since).map(d => [d, (food[d] || []).filter(e => /training/i.test(e.slot || ''))]).filter(([, l]) => l.length);
    if (around.length) lines.push('', 'Fuel around training (last 14 days):', ...around.map(([d, l]) => `${d}: ${l.map(e => `${e.slot.toLowerCase()} ${item(e)}`).join('; ')}`));
    const sup = fed.filter(d => d >= since).map(d => [d, (food[d] || []).filter(e => e.supp)]).filter(([, l]) => l.length);
    if (sup.length) lines.push('', 'Supplements taken (last 14 days):', ...sup.map(([d, l]) => `${d}: ${l.map(item).join(', ')}`));
  }
  lines.push('', 'Sessions done:');
  const recent = workouts.filter(w => w.date >= from).sort((a, b) => a.date.localeCompare(b.date));
  for (const w of recent) {
    let s = `${w.date} ${w.name} (${w.type}, ${w.min ?? '?'} min`;
    if (w.km) s += `, ${wDist(w)}`;
    if (w.hr) s += `, avg HR ${Math.round(w.hr)}`;
    if (w.rpe) s += `, RPE ${w.rpe}`;
    if (w.load) s += `, load ${Math.round(w.load)}`;
    s += ')';
    const pdw = plan ? plannedFor(plan, w, workouts) : null;
    if (pdw) { const c = compareSession(pdw, w); s += ` [planned: ${pdw.title}, ${pdw.min} min${pdw.intensity ? ', ' + pdw.intensity : ''}; plan match ${c?.score ?? '?'}%${c && c.lvl !== 'go' ? ': ' + c.rows.filter(r => r.status && r.status !== 'go').map(r => `${r.label} ${r.actual} vs ${r.plan}`).join(', ') : ''}]`; }
    else if (plan && w.date >= plan.start && w.date <= plan.end) s += ' [extra, not planned]';
    const fl = feel[w.id];
    if (fl?.rpe && !w.rpe) s += ` felt ${fl.rpe}/10`;
    if (fl?.note) s += ` · athlete's note: "${fl.note}"`;
    if (brickRide(w, workouts)) s += ' [brick run, straight off the bike]';
    if (isOpenWater(w)) s += ' [open water]';
    const tp = techParts(w, sportOf(w));
    if (tp.length) s += ` · ${tp.join(', ')}`;
    const rn = laps[w.id]?.list?.length ? repNotes(laps[w.id].list, sportOf(w)) : [];
    if (rn.length) s += ` · reps: ${rn.join('; ')}`;
    const cr = reviews[w.id];
    if (cr) s += ` · coach's review ${cr.rating}/5: ${cr.headline}${cr.planChange ? ` (suggested change: ${cr.planChange})` : ''}`;
    if (w.sets?.length) {
      const by = {};
      for (const x of w.sets) (by[x.ex] = by[x.ex] || []).push(`${x.w}×${x.r}`);
      s += ': ' + Object.entries(by).map(([e, v]) => `${e} ${v.join(' ')}`).join('; ');
    }
    lines.push(s);
  }
  if (!recent.length) lines.push('(none)');
  if (plan) {
    const past = plan.days.filter(d => d.date >= from && d.date < key(now) && d.type !== 'rest');
    const hit = past.filter(d => matchFor(d, workouts)).length;
    lines.push('', `Plan "${plan.name}" (${plan.start} to ${plan.end}): ` + (past.length ? `${hit} of ${past.length} planned sessions so far had a session logged that day.` : 'no planned sessions have passed yet.'));
    const missed = past.filter(d => !matchFor(d, workouts)).map(d => `${d.date}${d.when ? ' ' + d.when : ''} ${d.title}`);
    if (missed.length) lines.push('Missed: ' + missed.join('; '));
  }
  return lines.join('\n');
}

// What's on a given date: the coach's plan when it's chosen and covers that date, otherwise the
// built-in weekly plan. Returns the first session as { id, t } (both null on a rest day), plus `day`
// for coach plans, and `list`: every session that day (two on a double day).
export function sessionFor(data, date) {
  const plan = data.coachPlan;
  if (data.settings.plan === 'coach' && plan && date >= plan.start && date <= plan.end) {
    const list = planDays(plan, date).map(d => ({ id: 'plan-' + d.id, t: planWorkout(plan, d.id), day: d, coach: true }));
    return { ...(list[0] || { id: null, t: null, day: planDay(plan, date), coach: true }), list };
  }
  const week = (PLANS[data.settings.plan] || PLANS.hybrid).week, id = week[(parse(date).getDay() + 6) % 7];
  const one = { id, t: id ? LIB[id] : null, coach: false };
  return { ...one, list: id ? [one] : [] };
}

// A workout by its id: a built-in one (e.g. "fbA") or a coach plan session ("plan-2026-12-21", "plan-2026-12-21_2").
export const workoutById = (id, plan) => (String(id).startsWith('plan-') ? planWorkout(plan, String(id).slice(5)) : LIB[id] || null);

// Whether it's time to check in with the coach, and why. Null when not due.
export function checkinDue(plan, date) {
  if (!plan) return null;
  const since = Math.floor((Date.now() - (plan.updated || plan.imported)) / 86400000);
  if (date > plan.end) return 'Your coach’s plan has finished. Check in to get the next block.';
  if (key(addDays(parse(date), 3)) >= plan.end) return `Your plan ends ${plan.end === date ? 'today' : 'in a few days'}. Check in so your coach can plan what’s next.`;
  // Sundays (or Monday, if Sunday was missed): plan the coming week.
  const dow = parse(date).getDay(), upd = plan.updated || plan.imported || 0;
  const sunday = key(addDays(parse(date), dow === 1 ? -1 : 0));
  if ((dow === 0 || dow === 1) && upd < parse(sunday).getTime() - 86400000 / 2) return dow === 0
    ? 'It’s Sunday: time to plan next week. Your coach looks at this week’s sessions, its reviews, your reps, weigh-ins, sleep and recovery, then sets up Monday to Sunday.'
    : 'You missed Sunday’s check-in. Do it now so your coach can set up this week from how last week went.';
  if (since >= 7) return `It’s been ${since} days since your plan was updated. Check in so your coach can adjust it to how training is going.`;
  return null;
}

// A short, fresh update for the coach: today's fitness and form, the last 7 days of recovery and sessions,
// niggles and moved sessions. Pasted on top of the full data, so plan changes use today's numbers.
export function quickUpdate(metrics, workouts, { niggles = {}, moves = [], feel = {} } = {}) {
  const now = new Date(), to = key(now), from = key(addDays(now, -6)), loads = loadByDay(workouts);
  const r1 = v => (v == null ? '' : Math.round(v * 10) / 10);
  const out = ['PULSE UPDATE ' + from + ' to ' + to, ''];
  const latest = Object.keys(metrics).filter(d => d <= to && metrics[d].ctl != null).sort().pop();
  if (latest) { const m = metrics[latest]; out.push(`Fitness (CTL) ${Math.round(m.ctl)}, fatigue (ATL) ${Math.round(m.atl)}, form ${Math.round(m.ctl - m.atl)} (intervals.icu, ${latest})`); }
  const r = readiness(metrics, to);
  if (r) out.push(`Readiness today ${r.score}/100 (${r.lvl})`);
  out.push(recoveryLine(metrics, workouts));
  out.push('', 'Daily: date, readiness, HRV ms, resting HR, sleep h, sleep score, energy, weight kg, steps, training load');
  for (let d = parse(from); key(d) <= to; d = addDays(d, 1)) {
    const k = key(d), m = metrics[k] || {}, rd = readiness(metrics, k);
    out.push([k, rd?.score ?? '', m.hrv ?? '', m.rhr ?? '', r1(m.sleep), m.sleepScore ?? '', m.bb ?? '', m.weight ?? '', m.steps ?? '', loads[k] ? Math.round(loads[k]) : ''].join(','));
  }
  const done = workouts.filter(w => w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  out.push('', 'Sessions: date, name (type, min, distance, avg HR, load, how it felt)');
  if (!done.length) out.push('(none)');
  for (const w of done) out.push(`${w.date} ${w.name} (${w.sport || w.type || ''}, ${w.min != null ? Math.round(w.min) : '?'} min${w.km ? `, ${Math.round(w.km * 100) / 100} km` : ''}${w.hr ? `, HR ${Math.round(w.hr)}` : ''}${w.load ? `, load ${Math.round(w.load)}` : ''}${feel[w.id]?.rpe || w.rpe ? `, felt ${feel[w.id]?.rpe || w.rpe}/10` : ''})${feel[w.id]?.note ? ` · athlete's note: "${feel[w.id].note}"` : ''}`);
  out.push(...niggleLines(niggles, key(addDays(now, -13)), to), ...moveLines(moves));
  return out.join('\n');
}
