// Estimated distances: for planned sessions (from your own recent pace or speed in that sport) and for
// finished rides that have power but no distance (indoor trainer rides), from the power.
import { sportOf } from './coachplan';

const SPORT = { run: 'Run', bike: 'Bike', swim: 'Swim', Run: 'Run', Bike: 'Bike', Swim: 'Swim', Ride: 'Bike' };
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };

// Typical speed (km per minute) in your last 60 days of that sport, from sessions with a real distance.
// Indoor rides are left out (a trainer's "distance" is a guess of its own).
export function usualSpeed(workouts, sport, asOf) {
  const from = new Date(new Date(asOf || Date.now()).getTime() - 60 * 864e5).toISOString().slice(0, 10);
  const xs = workouts.filter(w => sportOf(w) === sport && w.km > 0 && w.min > 0 && w.date >= from && !w.kmEst && !/virtual/i.test(w.sport || '')).map(w => w.km / w.min);
  return xs.length >= 2 ? { v: median(xs), n: xs.length } : null;
}

// Easy sessions go a little slower than your usual pace, tempo and race-pace a little faster.
// Intervals are left at your usual speed: the fast reps and the recoveries roughly cancel out.
function effortFactor(text) {
  const t = String(text || '').toLowerCase();
  if (/recovery|very easy|shake ?out|z(one)?\s*1\b/.test(t)) return 0.9;
  if (/tempo|threshold|race pace|sweet ?spot|z(one)?\s*[34]\b/.test(t)) return 1.07;
  if (/easy|aerobic|endurance|long|z(one)?\s*2\b|base/.test(t)) return 0.96;
  return 1;
}

// "≈ 7 km" for a planned session, or null when there's nothing to go on.
export function plannedKm(d, workouts, asOf) {
  const sport = SPORT[d?.type] || SPORT[d?.sport];
  if (!sport || !d.min) return null;
  const u = usualSpeed(workouts, sport, asOf);
  if (!u) return null;
  return d.min * u.v * effortFactor(`${d.title || d.name || ''} ${d.intensity || ''} ${d.target || ''}`);
}
export function kmLabel(km, sport) {
  if (km == null) return null;
  if (SPORT[sport] === 'Swim') return `≈ ${(Math.round(km * 20) * 50).toLocaleString()} m`; // nearest 50 m
  return `≈ ${km < 10 ? Math.round(km * 2) / 2 : Math.round(km)} km`;
}

// Speed on a flat road from average power: power = air drag + rolling resistance.
// Uses a road bike on the hoods, your weight plus 9 kg of bike. An estimate, not a measurement.
export function kmFromPower(watts, min, weightKg = 80) {
  if (!watts || !min) return null;
  const m = weightKg + 9, cda = 0.32, rho = 1.2, crr = 0.005, g = 9.81;
  const power = v => 0.5 * rho * cda * v ** 3 + crr * m * g * v;
  let lo = 0, hi = 25;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (power(mid) > watts) hi = mid; else lo = mid; }
  return Math.round(((lo * 3.6 * min) / 60) * 10) / 10;
}
