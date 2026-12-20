// Food tracking: adding up what you ate and comparing it with your targets.
import { planDay, todaysNutrition } from './coachplan';

export const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
// Used when there's no coach plan yet. Change these to suit you.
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
