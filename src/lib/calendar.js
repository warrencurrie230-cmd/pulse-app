// CALENDAR: a month of the coach's plan against what was done, and moving a session to another day.
import { addDays, key, parse } from './dates';
import { planDays, planSession, sessionLabel, sortSessions } from './coachplan';

const REST = { type: 'rest', title: 'Rest', min: 0, intensity: '', target: '', steps: '', items: [], when: '' };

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

// Move one session (by id) to another day. If that day already has sessions, it's added alongside them
// (a double day), or with swap: true they come back to the old day in its place. A day left with no
// sessions becomes a rest day. Meals stay on their own days. Returns { plan, move } or throws.
export function moveSession(plan, id, to, swap = false) {
  if (!plan) throw new Error('No coach plan to change.');
  const s = planSession(plan, id);
  if (!s || s.type === 'rest') throw new Error('There’s no session there to move.');
  const from = s.date;
  if (from === to) throw new Error('Pick a different day.');
  if (to < plan.start || to > plan.end) throw new Error('That day is outside your plan.');
  const there = planDays(plan, to);
  if (!swap && there.length >= 3) throw new Error('That day already has three sessions. Swap instead, or pick another day.');
  const back = swap ? new Set(there.map(d => d.id)) : new Set();
  let days = plan.days.filter(d => d.id !== s.id && !(d.date === to && d.type === 'rest'))
    .map(d => (back.has(d.id) ? { ...d, date: from } : d));
  days.push({ ...s, date: to });
  if (back.size) days = days.filter(d => !(d.date === from && d.type === 'rest'));
  if (!days.some(d => d.date === from)) days.push({ ...REST, id: `${from}_rest`, date: from });
  // AM/PM only matters on days with more than one session.
  const count = {};
  for (const d of days) if (d.type !== 'rest') count[d.date] = (count[d.date] || 0) + 1;
  days = days.map(d => (d.type !== 'rest' && count[d.date] < 2 && d.when ? { ...d, when: '' } : d));
  const names = l => l.map(sessionLabel).join(' + ');
  return {
    plan: { ...plan, days: sortSessions(days) },
    move: { id: s.id, from, to, title: s.title, swapped: swap && there.length ? names(there) : null, alongside: !swap && there.length ? names(there) : null, t: Date.now() },
  };
}

const short = k => parse(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const extra = m => (m.swapped ? ` (swapped with ${m.swapped})` : m.alongside ? ` (same day as ${m.alongside})` : '');
export const moveText = m => `${m.title}: ${short(m.from)} → ${short(m.to)}${extra(m)}`;

// Lines for the coach export: sessions the athlete moved since the plan came in.
export function moveLines(moves = []) {
  if (!moves.length) return [];
  return ['', 'SESSIONS THE ATHLETE MOVED IN PULSE (your copy of the plan still shows the old days: move them in the plan too, unless there’s a good reason not to, and say so)', ...moves.map(m => `- ${m.title}: ${m.from} → ${m.to}${m.swapped ? ` (swapped with ${m.swapped})` : m.alongside ? ` (added to that day alongside ${m.alongside}: a double day)` : ''}`)];
}
