// Brick sessions (a run straight off the bike) and open-water swims.
import { addDays, key, parse } from './dates';
import { sportOf } from './coachplan';
import { predictAt } from './performance';

// The ride a run came straight off: same day, starting within 45 minutes of the ride ending.
export function brickRide(run, workouts) {
  if (sportOf(run) !== 'Run' || !run.t) return null;
  return workouts.find(w => w.date === run.date && sportOf(w) === 'Bike' && w.t && w.min && run.t - (w.t + w.min * 60000) >= -5 * 60000 && run.t - (w.t + w.min * 60000) <= 45 * 60000) || null;
}

// How much slower the brick run was than your fresh-legs pace for that distance.
export function brickInfo(run, workouts, metrics) {
  const ride = brickRide(run, workouts);
  if (!ride) return null;
  const out = { ride, slower: null };
  if (run.km && run.min) {
    const before = key(addDays(parse(run.date), -1));
    const fresh = predictAt(metrics, workouts.filter(w => w.id !== run.id), 'Run', run.km, before, { strava: false }).recent;
    if (fresh) out.slower = Math.round(((run.min - fresh) / fresh) * 1000) / 10;
    out.freshPace = fresh ? fresh / run.km : null;
    out.pace = run.min / run.km;
  }
  return out;
}

export const isOpenWater = w => sportOf(w) === 'Swim' && (/open\s*water/i.test(w.sport || '') || /open water|ocean|sea\b|lake|dam\b|river|bay/i.test(w.name || ''));
