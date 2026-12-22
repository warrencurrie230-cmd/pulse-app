// Gear: running shoes and bike parts, with the kilometres on them and when they're due for replacing.
// Each item has periods it was "in use"; sessions of its sport in those periods count towards it.
import { sportOf } from './coachplan';

export const GEAR_KINDS = {
  shoes: { label: 'Running shoes', sport: 'Run', limit: 700, why: 'Running shoes lose cushioning at about 600–800 km.' },
  tyres: { label: 'Bike tyres', sport: 'Bike', limit: 4000, why: 'Check for cuts and a flat or squared-off tread; road tyres last about 3,000–5,000 km.' },
  chain: { label: 'Bike chain', sport: 'Bike', limit: 3000, why: 'A worn chain wears out your cassette and chainrings too; check it with a chain checker about every 3,000 km.' },
  service: { label: 'Bike service', sport: 'Bike', limit: 3000, why: 'A service (gears, brakes, bearings, cables) about every 3,000 km, or before a big race.' },
  other: { label: 'Other', sport: 'Run', limit: 1000, why: '' },
};
export const indoorType = w => /virtual|indoor|trainer|treadmill|zwift/i.test(`${w.sport} ${w.name}`);

// Kilometres on an item: what was on it when added, plus every session in its in-use periods.
export function gearKm(item, workouts) {
  const counts = w => sportOf(w) === item.sport && w.km && (item.indoor || item.sport === 'Run' || !indoorType(w))
    && (item.periods || []).some(p => w.date >= p.from && (!p.to || w.date < p.to));
  const list = workouts.filter(counts);
  return { km: (item.startKm || 0) + list.reduce((a, w) => a + w.km, 0), n: list.length, last: list[0]?.date || null };
}
export const inUse = item => !item.retired && (item.periods || []).some(p => !p.to);

// Items close to (90%) or past their limit, in use now.
export function gearAlerts(gear, workouts) {
  return (gear || []).filter(inUse).map(g => ({ g, ...gearKm(g, workouts) })).filter(x => x.g.limit && x.km >= x.g.limit * 0.9);
}
