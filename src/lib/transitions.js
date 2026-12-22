// Transition practice: T1 (swim to bike) and T2 (bike to run) times.
export const fmtSecs = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export function transitionStats(list, kind) {
  const xs = (list || []).filter(x => x.kind === kind).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  if (!xs.length) return null;
  const last5 = xs.slice(0, 5);
  const best = xs.reduce((a, x) => (x.secs < a.secs ? x : a), xs[0]);
  const first5 = xs.slice(-5);
  const avg = l => l.reduce((a, x) => a + x.secs, 0) / l.length;
  return { n: xs.length, best, avg5: avg(last5), firstAvg: avg(first5), list: xs };
}
export function transitionLines(list) {
  const out = ['T1', 'T2'].map(k => { const s = transitionStats(list, k); return s ? `${k} best ${fmtSecs(s.best.secs)}, average of last 5 ${fmtSecs(s.avg5)} (${s.n} practices)` : null; }).filter(Boolean);
  return out.length ? ['TRANSITION PRACTICE: ' + out.join('; ')] : [];
}
