// Long-term progress, week by week: fitness, VO2 max, FTP, threshold pace, predicted times, weight and hours.
import { addDays, dow, key } from './dates';
import { sportOf } from './coachplan';
import { bestOf, predictAt } from './performance';

const last = (obj, end, f) => { let v = null; for (const k of Object.keys(obj).sort()) { if (k > end) break; if (obj[k]?.[f] != null) v = obj[k][f]; } return v; };

export function weeklyTrends(metrics, workouts, athlete, weeks = 26) {
  const now = new Date(), mon = addDays(now, -dow(now));
  const out = [];
  const byDate = [...workouts].sort((a, b) => a.date.localeCompare(b.date));
  for (let i = weeks - 1; i >= 0; i--) {
    const from = key(addDays(mon, -7 * i)), end = key(addDays(mon, -7 * i + 6));
    const upTo = end > key(now) ? key(now) : end;
    const inWeek = byDate.filter(w => w.date >= from && w.date <= end);
    const latest = (sport, f) => { let v = null; for (const w of byDate) { if (w.date > upTo) break; if (sportOf(w) === sport && w[f]) v = w[f]; } return v; };
    const wts = Object.keys(metrics).filter(k => k >= from && k <= end && metrics[k].weight != null).map(k => metrics[k].weight);
    const hours = {}; for (const w of inWeek) { const s = sportOf(w); const g = ['Swim', 'Bike', 'Run', 'Strength'].includes(s) ? s : 'Other'; hours[g] = (hours[g] || 0) + (w.min || 0) / 60; }
    out.push({
      from, end: upTo,
      ctl: last(metrics, upTo, 'ctl'), vo2: last(metrics, upTo, 'vo2max'),
      weight: wts.length ? wts.reduce((a, b) => a + b, 0) / wts.length : null,
      ftp: latest('Bike', 'eftp') || latest('Bike', 'ftp') || (i === 0 ? athlete?.bike?.ftp : null) || null,
      thr: latest('Run', 'thrPace'), // m/s
      run5: bestOf(predictAt(metrics, workouts, 'Run', 5, upTo)),
      bike40: bestOf(predictAt(metrics, workouts, 'Bike', 40, upTo)),
      swim15: bestOf(predictAt(metrics, workouts, 'Swim', 1.5, upTo)),
      hours, total: Object.values(hours).reduce((a, b) => a + b, 0),
    });
  }
  // Longest sessions in the period.
  const since = out[0].from;
  const longest = sp => workouts.filter(w => w.date >= since && sportOf(w) === sp && w.km).sort((a, b) => b.km - a.km)[0] || null;
  const bests = { Run: longest('Run'), Bike: longest('Bike'), Swim: longest('Swim'), week: [...out].sort((a, b) => b.total - a.total)[0] };
  return { weeks: out, bests };
}
