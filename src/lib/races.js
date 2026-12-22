// Your races: more than one, each with a priority (A, B or C) and a goal.
// A = the main goal (peak and taper), B = important (short taper), C = a training race (no taper).
import { RACES, fmtTime } from './performance';

export const PRIORITY = {
  A: ['Main goal', 'Peak and taper for it'],
  B: ['Important', 'A short taper of a few days'],
  C: ['Training race', 'Train through it, like a hard session'],
};
export const PLACES = ['Top half', 'Top third', 'Top quarter', 'Top 10 in age group', 'Age group podium'];

// The races list, also from the older single race.
export const allRaces = d => (Array.isArray(d.races) ? d.races : d.race ? [{ id: 'r0', priority: 'A', ...d.race }] : []);
export const upcoming = (list, today) => list.filter(r => r.date >= today && RACES[r.kind]).sort((a, b) => a.date.localeCompare(b.date));
// The race everything else (readiness, race plan, fitness forecast) works towards: the next A race, else the next race.
export const mainRace = (list, today) => { const u = upcoming(list, today); return u.find(r => (r.priority || 'A') === 'A') || u[0] || null; };

// The goal as words, e.g. "Top half (about 2:45:00)" or "Finish in 2:30:00".
export function goalText(g) {
  if (!g || g.type === 'none' || !g.type) return '';
  if (g.type === 'finish') return 'Finish strong';
  if (g.type === 'time') return g.time ? `Finish in ${fmtTime(g.time)}` : '';
  if (g.type === 'place') return `${g.place || 'Placing'}${g.time ? ` (about ${fmtTime(g.time)})` : ''}`;
  return '';
}
// How far the predicted finish is from the goal time, in minutes (+ = slower than the goal).
export const goalGap = (g, predicted) => (g?.time && predicted ? predicted - g.time : null);

// For the coach: every upcoming race with its priority and goal.
export function raceListLines(list, today, predict) {
  const u = upcoming(list, today);
  if (!u.length) return [];
  return ['RACES (A = main goal: build to it, peak and taper; B = important: short taper; C = training race: train through it):',
    ...u.map(r => {
      const p = predict ? predict(r) : null, g = goalText(r.goal), gap = goalGap(r.goal, p);
      return `- ${r.priority || 'A'}: ${r.name ? r.name + ', ' : ''}${RACES[r.kind].label} on ${r.date}${g ? `; goal: ${g}` : ''}${r.goal?.type === 'place' && !r.goal.time ? ' (no time known for that placing)' : ''}${p ? `; Pulse predicts ${fmtTime(p)}${gap != null ? ` (${gap > 0 ? `${fmtTime(gap)} slower than` : `${fmtTime(-gap)} faster than`} the goal)` : ''}` : ''}`;
    })];
}

// More than one A race, and the closest two, in weeks apart.
export function priorityCheck(list, today) {
  const a = upcoming(list, today).filter(r => (r.priority || 'A') === 'A');
  if (a.length < 2) return null;
  let close = null;
  for (let i = 1; i < a.length; i++) {
    const wk = Math.round((Date.parse(a[i].date) - Date.parse(a[i - 1].date)) / (7 * 86400000));
    if (close == null || wk < close.wk) close = { wk, a: a[i - 1], b: a[i] };
  }
  return { count: a.length, close };
}

// A message for the coach chat: help me choose which races matter most.
export function priorityRequest(list, today, predict, extra) {
  const u = upcoming(list, today);
  return [
    'RACE PRIORITIES: please help me decide which of my races should be A, B or C.',
    ...raceListLines(u, today, predict).slice(1),
    extra ? `Race readiness for my main race: ${extra}` : '',
    'Ask me what matters most to me about each race, then suggest a priority for each with a short reason.',
  ].filter(Boolean).join('\n');
}
