// RECOVERY TIME: about how many hours until you're recovered from recent training, like a watch's
// recovery advisor. Garmin doesn't share its own number for your watch, so Pulse estimates it:
// each session needs time in proportion to its load (6 h minimum, 72 h at most), counted from when it ended,
// then this morning's HRV, sleep and form make it a bit longer or shorter.
import { readiness } from './coach';
import { key } from './dates';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const hoursFor = load => clamp(6 + load * 0.4, 6, 72); // load 50 ≈ 26 h, 100 ≈ 46 h

export function recoveryTime(metrics, workouts, now = Date.now()) {
  const left = [];
  for (const w of workouts) {
    if (!w.t || !w.load || w.load < 10) continue;
    const end = w.t + (w.min || 0) * 60000, need = hoursFor(w.load), gone = (now - end) / 3600e3;
    if (gone < 0 || gone > 96) continue;
    if (need - gone > 0) left.push({ w, h: need - gone, need });
  }
  if (!left.length) return { hours: 0, why: [], from: null };
  left.sort((a, b) => b.h - a.h);
  // The longest one counts in full; other sessions still recovering add a quarter of theirs.
  let h = left[0].h + left.slice(1).reduce((a, x) => a + x.h * 0.25, 0);
  const why = [];
  const k = key(new Date(now)), m = metrics[k] || {}, r = readiness(metrics, k);
  if (r?.bh && m.hrv != null && m.hrv < r.bh * 0.9) { h *= 1.2; why.push('HRV below your normal'); }
  if (m.sleep != null && m.sleep < 6) { h *= 1.15; why.push('short sleep'); }
  const lastCtl = Object.keys(metrics).filter(d => d <= k && metrics[d].ctl != null).sort().pop();
  if (lastCtl && metrics[lastCtl].ctl - metrics[lastCtl].atl < -20) { h *= 1.15; why.push('high fatigue (form below −20)'); }
  if (r && r.score >= 80 && !why.length) { h *= 0.85; why.push('good recovery numbers this morning'); }
  return { hours: Math.round(Math.min(h, 96)), why, from: left[0].w, until: now + h * 3600e3 };
}

export function recoveryText(rt) {
  if (!rt || !rt.hours) return 'Recovered: ready for any session.';
  const when = new Date(rt.until).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return `About ${rt.hours} h to go (around ${when})`;
}
