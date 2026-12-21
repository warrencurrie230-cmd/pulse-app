// CALENDAR: a month of the coach's plan against what was done, and moving a session to another day.
import { addDays, key, parse } from './dates';
const planDay = (plan, date) => plan?.days.find(d => d.date === date) || null;

const SESSION = ['type', 'title', 'min', 'intensity', 'target', 'steps', 'items'];
const REST = { type: 'rest', title: 'Rest', min: 0, intensity: '', target: '', steps: '', items: [] };
const pick = d => Object.fromEntries(SESSION.map(f => [f, d[f]]));

// The weeks (Monday first) that cover the month containing `anchor` (a Date).
export function monthGrid(anchor) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const back = (first.getDay() + 6) % 7;
  const start = addDays(first, -back);
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const row = Array.from({ length: 7 }, (_, i) => { const d = addDays(start, w * 7 + i); return { k: key(d), n: d.getDate(), inMonth: d.getMonth() === first.getMonth() }; });
    if (w > 3 && !row.some(x => x.inMonth)) break;
    weeks.push(row);
  }
  return { label: first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), weeks };
}

// Swap the session on `from` with whatever is on `to` (often rest). Meals stay on their own days.
// Returns { plan, move } or throws with a readable message.
export function moveSession(plan, from, to) {
  if (!plan) throw new Error('No coach plan to change.');
  if (from === to) throw new Error('Pick a different day.');
  if (to < plan.start || to > plan.end) throw new Error('That day is outside your plan.');
  const a = planDay(plan, from), b = planDay(plan, to);
  if (!a || a.type === 'rest') throw new Error('There’s no session on that day to move.');
  const days = plan.days.map(d => (d.date === from ? { ...d, ...(b ? pick(b) : REST) } : d.date === to ? { ...d, ...pick(a) } : d));
  if (!b) days.push({ date: to, ...pick(a) });
  days.sort((x, y) => x.date.localeCompare(y.date));
  const swapped = b && b.type !== 'rest' ? b.title : null;
  return { plan: { ...plan, days }, move: { from, to, title: a.title, swapped, t: Date.now() } };
}

const short = k => parse(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
export const moveText = m => `${m.title}: ${short(m.from)} → ${short(m.to)}${m.swapped ? ` (swapped with ${m.swapped})` : ''}`;

// Lines for the coach export: sessions the athlete moved since the plan came in.
export function moveLines(moves = []) {
  if (!moves.length) return [];
  return ['', 'SESSIONS THE ATHLETE MOVED IN PULSE (your copy of the plan still shows the old days: move them in the plan too, unless there’s a good reason not to, and say so)', ...moves.map(m => `- ${m.title}: ${m.from} → ${m.to}${m.swapped ? ` (swapped with ${m.swapped})` : ''}`)];
}
