// The coach's plan: reading it in, finding today's session, and sending your data back.
//
// The Pulse Coach page (in Claude) builds a plan and gives you text to copy.
// You paste that text into Pulse, and these functions turn it into workouts the app understands.
import { addDays, key, parse } from './dates';
import { loadByDay, readiness } from './coach';
import { LIB, PLANS } from './library';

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
  const days = p.days.filter(d => d && DATE.test(d.date)).map(d => {
    const type = TYPES.includes(d.type) ? d.type : 'sport';
    return {
      date: d.date, type, title: String(d.title || (type === 'rest' ? 'Rest' : 'Session')),
      min: num(d.min) ?? 0, intensity: String(d.intensity || ''), target: String(d.target || ''),
      items: type === 'rest' ? [] : (Array.isArray(d.items) ? d.items : []).filter(i => i && i.name).map(i => ({
        name: String(i.name), sets: Math.max(1, Math.round(num(i.sets) ?? 3)), reps: i.reps ?? '', weight: num(i.weight), rest: String(i.rest || ''), notes: String(i.notes || ''),
      })),
    };
  }).sort((a, b) => a.date.localeCompare(b.date));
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
    version: Math.max(1, Math.round(num(p.version) ?? 1)),
    updated: num(p.updated) ?? num(p.created) ?? Date.now(),
    imported: Date.now(),
  };
}

// The coach's meal plan, if the plan came with one.
const SLOT_NAMES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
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

export const planDay = (plan, date) => plan?.days.find(d => d.date === date) || null;

// The plan's day as a workout, in the same shape as the built-in ones in library.js.
// Returns null for rest days and dates outside the plan.
export function planWorkout(plan, date) {
  const d = planDay(plan, date);
  if (!d || d.type === 'rest') return null;
  const lifting = d.items.length > 0;
  return {
    name: d.title,
    type: d.type === 'strength' ? 'strength' : d.type === 'mobility' ? 'mobility' : 'cardio',
    min: d.min || 45,
    items: lifting ? d.items.map(i => [i.name, i.sets, i.reps, i.weight ?? 0, [i.rest && `rest ${i.rest}`, i.notes].filter(Boolean).join(' · ')]) : null,
    target: [d.intensity, d.target].filter(Boolean).join('. ') || 'Follow your coach’s notes.',
    sport: d.type,
  };
}

// Today's eating targets: training-day numbers when a session is planned, rest-day numbers otherwise.
export function todaysNutrition(plan, date) {
  if (!plan) return null;
  const d = planDay(plan, date), training = !!d && d.type !== 'rest';
  const t = (training ? plan.nutrition.trainingDay : plan.nutrition.restDay);
  const m = t?.kcal ? t : plan.nutrition.trainingDay;
  return { training, ...m, water: plan.nutrition.waterLitres, meals: plan.nutrition.meals, avoid: plan.nutrition.avoid, notes: plan.nutrition.notes };
}

// A compact summary of the last 4 weeks to paste into Pulse Coach for a review.
export function coachExport(metrics, workouts, plan, days = 28, food = {}) {
  const now = new Date(), from = key(addDays(now, -days + 1)), loads = loadByDay(workouts);
  const r1 = v => (v == null ? '' : Math.round(v * 10) / 10);
  const lines = ['PULSE DATA ' + from + ' to ' + key(now), '', 'Daily: date, readiness, HRV ms, resting HR, sleep h, sleep score, energy, weight kg, steps, training load'];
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
  }
  lines.push('', 'Sessions done:');
  const recent = workouts.filter(w => w.date >= from).sort((a, b) => a.date.localeCompare(b.date));
  for (const w of recent) {
    let s = `${w.date} ${w.name} (${w.type}, ${w.min ?? '?'} min`;
    if (w.km) s += `, ${r1(w.km)} km`;
    if (w.hr) s += `, avg HR ${Math.round(w.hr)}`;
    if (w.rpe) s += `, RPE ${w.rpe}`;
    if (w.load) s += `, load ${Math.round(w.load)}`;
    s += ')';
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
    const hit = past.filter(d => recent.some(w => w.date === d.date)).length;
    lines.push('', `Plan "${plan.name}" (${plan.start} to ${plan.end}): ` + (past.length ? `${hit} of ${past.length} planned sessions so far had a session logged that day.` : 'no planned sessions have passed yet.'));
    const missed = past.filter(d => !recent.some(w => w.date === d.date)).map(d => `${d.date} ${d.title}`);
    if (missed.length) lines.push('Missed: ' + missed.join('; '));
  }
  return lines.join('\n');
}

// Which session is on a given date: the coach's plan when it's chosen and covers that date,
// otherwise the built-in weekly plan. Returns { id, t } (both null on a rest day), plus `day` for coach plans.
export function sessionFor(data, date) {
  const plan = data.coachPlan;
  if (data.settings.plan === 'coach' && plan && date >= plan.start && date <= plan.end) {
    const t = planWorkout(plan, date);
    return { id: t ? 'plan-' + date : null, t, day: planDay(plan, date), coach: true };
  }
  const week = (PLANS[data.settings.plan] || PLANS.hybrid).week, id = week[(parse(date).getDay() + 6) % 7];
  return { id, t: id ? LIB[id] : null, coach: false };
}

// A workout by its id: a built-in one (e.g. "fbA") or a coach plan day ("plan-2026-12-21").
export const workoutById = (id, plan) => (String(id).startsWith('plan-') ? planWorkout(plan, String(id).slice(5)) : LIB[id] || null);

// Whether it's time to check in with the coach, and why. Null when not due.
export function checkinDue(plan, date) {
  if (!plan) return null;
  const since = Math.floor((Date.now() - (plan.updated || plan.imported)) / 86400000);
  if (date > plan.end) return 'Your coach’s plan has finished. Check in to get the next block.';
  if (key(addDays(parse(date), 3)) >= plan.end) return `Your plan ends ${plan.end === date ? 'today' : 'in a few days'}. Check in so your coach can plan what’s next.`;
  if (since >= 7) return `It’s been ${since} days since your plan was updated. Check in so your coach can adjust it to how training is going.`;
  return null;
}
