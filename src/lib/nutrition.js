// Food tracking: adding up what you ate and comparing it with your targets.
import { planDay, todaysNutrition } from './coachplan';

// Training slots sit with the meals: what you have just before, during and after a session.
export const SLOTS = ['Breakfast', 'Pre-training', 'During training', 'Post-training', 'Lunch', 'Snack', 'Dinner'];
export const SLOT_TIP = {
  'Pre-training': 'Anything in the 2 hours before a session: a snack, coffee, a gel. A snack counts here if you eat it to fuel the session.',
  'During training': 'Gels, sports drink, bars or anything else you take while training.',
  'Post-training': 'Your recovery snack or shake, within about an hour after.',
};
// Used when there's no coach plan yet. Change these to suit you.
// Water drunk in ml (older days were logged in 250 ml glasses).
export const waterMl = m => (m?.waterMl != null ? m.waterMl : m?.water ? m.water * 250 : 0);

export const DEFAULT_TARGETS = { kcal: 2400, protein: 160, carbs: 250, fat: 75, water: 2 };

export function totals(entries = []) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const e of entries) for (const k of Object.keys(t)) t[k] += +e[k] || 0;
  for (const k of Object.keys(t)) t[k] = Math.round(t[k]);
  return t;
}

// Today's targets: from the coach's plan if it covers the date, otherwise the defaults above.
export function targets(plan, date) {
  const n = plan && date >= plan.start && date <= plan.end ? todaysNutrition(plan, date) : null;
  return {
    kcal: n?.kcal || DEFAULT_TARGETS.kcal, protein: n?.protein || DEFAULT_TARGETS.protein,
    carbs: n?.carbs || DEFAULT_TARGETS.carbs, fat: n?.fat || DEFAULT_TARGETS.fat,
    water: n?.water || DEFAULT_TARGETS.water, training: n ? n.training : !!planDay(plan, date), fromCoach: !!n,
  };
}

// The coach's planned meals for a date (empty if none).
export const plannedMeals = (plan, date) => plan?.mealPlan?.days.find(d => d.date === date)?.meals || [];

// A meal estimated by Pulse Coach from a photo ("Copy for Pulse"). Returns null if the text isn't one.
export function readFood(text) {
  let o;
  try { const s = String(text || ''); o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch { return null; }
  if (!o || o.pulseFood !== 1 || !o.name) return null;
  const n = v => (v == null || v === '' || isNaN(+v) ? null : Math.round(+v));
  const items = Array.isArray(o.items) ? o.items.filter(x => x && x.name).slice(0, 30) : [];
  const note = items.length
    ? items.map(x => `${x.name}${x.amount ? ` (${x.amount})` : ''}`).join(', ')
    : String(o.description || '').slice(0, 300);
  return {
    name: String(o.name).slice(0, 80), slot: SLOTS.includes(o.slot) ? o.slot : null,
    kcal: n(o.kcal), protein: n(o.protein), carbs: n(o.carbs), fat: n(o.fat),
    note, allergyWarning: o.allergyWarning ? String(o.allergyWarning).slice(0, 300) : null, fromPhoto: true,
  };
}
