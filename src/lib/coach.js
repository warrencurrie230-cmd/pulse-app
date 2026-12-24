// The "coach" logic: readiness score and weight suggestions.
import { key, parse, addDays } from './dates';
import { wDist } from './distance';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

// Your average for one measurement over the days before `k` (not counting that day).
export function baseline(metrics, field, k, days = 14) {
  const d = parse(k), vals = [];
  for (let i = 1; i <= days; i++) {
    const v = metrics[key(addDays(d, -i))]?.[field];
    if (v != null) vals.push(v);
  }
  return avg(vals);
}

// Last night's sleep as points out of 100 (Garmin's sleep score, or 8 hours = full marks), plus a nap
// yesterday: each 30 minutes adds 5 points, up to 10 (a nap helps, but doesn't fully replace night sleep).
export const napCredit = (metrics, k) => { const n = metrics[key(addDays(parse(k), -1))]?.napMin; return n ? Math.min(10, Math.round(n / 6)) : 0; };
export function sleepPoints(metrics, k) {
  const m = metrics[k] || {};
  const night = m.sleepScore ?? (m.sleep != null ? clamp((m.sleep / 8) * 100, 0, 100) : null);
  return night == null ? null : clamp(night + napCredit(metrics, k), 0, 100);
}

// ENERGY ESTIMATE 0–100: our own stand-in for Garmin's body battery, which intervals.icu doesn't send.
// Start from how well you slept, nudge it by HRV and resting heart rate, and take off for yesterday's training.
export function energy(metrics, loadByDay, k) {
  const m = metrics[k];
  if (!m) return null;
  const sleep = sleepPoints(metrics, k);
  if (sleep == null) return null;
  const bh = baseline(metrics, 'hrv', k), br = baseline(metrics, 'rhr', k);
  const hrv = m.hrv != null && bh ? clamp((m.hrv / bh - 1) * 100, -15, 15) : 0;  // 10% above normal → +10
  const rhr = m.rhr != null && br ? clamp(-(m.rhr - br) * 3, -10, 10) : 0;       // each bpm above normal → −3
  const load = -(loadByDay[key(addDays(parse(k), -1))] || 0) * 0.25;            // load 60 yesterday → −15
  const score = Math.round(clamp(sleep + hrv + rhr + load, 5, 100));
  return { score, parts: { sleep: Math.round(sleep), hrv: Math.round(hrv), rhr: Math.round(rhr), load: Math.round(load) } };
}

// Training load per day. Uses intervals.icu's load, or minutes × effort for workouts logged in the app.
export function loadByDay(workouts) {
  const out = {};
  for (const w of workouts) {
    const l = w.load ?? (w.min && w.rpe ? (w.min * w.rpe) / 6 : 0);
    if (l) out[w.date] = (out[w.date] || 0) + l;
  }
  return out;
}

// Readiness 0–100: today's numbers compared with your own recent normal.
export function readiness(metrics, k) {
  const m = metrics[k];
  if (!m) return null;
  const parts = [];
  const bh = baseline(metrics, 'hrv', k), br = baseline(metrics, 'rhr', k);
  if (m.hrv != null && bh) parts.push([clamp(50 + (m.hrv / bh - 1) * 250, 0, 100), 0.35]); // HRV 10% above normal → 75
  if (m.rhr != null && br) parts.push([clamp(50 - (m.rhr - br) * 8, 0, 100), 0.2]);       // each bpm above normal costs 8
  const sleep = sleepPoints(metrics, k); // sleep score, or 8 hours = full marks
  if (sleep != null) parts.push([sleep, 0.25]);
  if (m.bb != null && !m.bbEst) parts.push([m.bb, 0.2]); // a real body battery you typed in (the estimate is already made of the parts above)
  if (!parts.length) return null;
  const score = Math.round(parts.reduce((s, [v, w]) => s + v * w, 0) / parts.reduce((s, [, w]) => s + w, 0));
  const lvl = score >= 75 ? 'go' : score >= 50 ? 'mid' : 'low';
  return {
    score, lvl, bh, br,
    label: { go: 'Ready to push', mid: 'Train steady', low: 'Take it easy' }[lvl],
    advice: {
      go: 'Your body has recovered well. A good day to add weight or run a little faster.',
      mid: 'Recovery is normal. Do the planned session as written, no extra.',
      low: 'Recovery is low. Drop one set per exercise or swap for an easy walk or mobility.',
    }[lvl],
  };
}

// Progressive overload: hit every rep last time → add 2.5 kg.
export function suggest(workouts, ex, sets, reps, w0) {
  const last = workouts.find(w => w.sets?.some(s => s.ex === ex)); // workouts are newest first
  if (!last) return { w: w0, why: 'Starting weight' };
  const done = last.sets.filter(s => s.ex === ex);
  const lw = Math.max(...done.map(s => +s.w || 0));
  if (!lw) return { w: 0, why: 'Bodyweight' };
  // A rep range such as "6-8" counts as hit when you reach the top of it.
  const goal = typeof reps === 'number' ? reps : /^\d+(\s*[-–]\s*\d+)?$/.test(String(reps).trim()) ? +String(reps).match(/\d+/g).pop() : null;
  const hit = goal != null && done.length >= sets && done.every(s => +s.r >= goal);
  return hit ? { w: lw + 2.5, why: `+2.5 kg: you hit every rep last time (${lw} kg)` } : { w: lw, why: `Same as last time (${lw} kg)` };
}

export function summary(w) {
  if (w.sets?.length) {
    const vol = w.sets.reduce((s, x) => s + (+x.w || 0) * (+x.r || 0), 0);
    return [w.merged?.length && w.min && `${w.min} min`, w.merged?.length && w.hr && `${w.hr} bpm avg`, `${w.sets.length} sets`, vol && `${Math.round(vol).toLocaleString()} kg lifted`].filter(Boolean).join(' · ');
  }
  return [w.km ? wDist(w) : w.kmEst && `≈ ${w.kmEst} km (est.)`, w.min && w.min + ' min', w.hr && w.hr + ' bpm avg', w.rpe && 'effort ' + w.rpe + '/10', w.load && 'load ' + w.load]
    .filter(Boolean).join(' · ');
}
