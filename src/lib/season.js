// Season outline: training phases worked out backwards from each A race, plus B and C races.
import { RACES } from './performance';
import { upcoming } from './races';

const DAY = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const at = d => Date.parse(d + 'T00:00:00Z');
// Taper and recovery (weeks) by how long the race is.
function lengths(kind) {
  const R = RACES[kind], km = Object.values(R.legs).reduce((a, b) => a + b, 0), tri = Object.keys(R.legs).length > 1;
  const big = kind === '140.6' ? 3 : kind === '70.3' || kind === 'marathon' || km > 120 ? 2 : 1;
  return { taper: big, recover: big, tri };
}
export const PHASES = {
  base: ['Base', '#7fb3d5', 'Lots of easy aerobic training, technique and strength. Builds the engine.'],
  build: ['Build', '#c98500', 'More race-specific work: intervals, longer sessions, bricks and open-water swims.'],
  peak: ['Peak', '#d93a1d', 'The hardest, most race-like weeks: race-pace sessions and your longest sessions.'],
  taper: ['Taper', '#0a8f8f', 'Less volume, keep some intensity. Arrive fresh.'],
  recover: ['Recover', '#a59ca8', 'Easy, short sessions after the race. Let your body absorb the work.'],
};

// [{ type: 'phase', phase, from, to } | { type: 'race', race }] in date order, from today.
export function seasonOutline(races, today) {
  const list = upcoming(races, today), out = [];
  const As = list.filter(r => (r.priority || 'A') === 'A');
  let cursor = at(today);
  for (const r of As) {
    const { taper, recover } = lengths(r.kind), race = at(r.date);
    const taperFrom = race - taper * 7 * DAY, peakFrom = taperFrom - 14 * DAY, buildFrom = peakFrom - 42 * DAY;
    const seg = (phase, a, b) => { a = Math.max(a, cursor); if (b > a + DAY) out.push({ type: 'phase', phase, from: iso(a), to: iso(b - DAY) }); };
    seg('base', cursor, buildFrom); seg('build', buildFrom, peakFrom); seg('peak', peakFrom, taperFrom); seg('taper', taperFrom, race);
    cursor = Math.max(cursor, race + DAY);
    out.push({ type: 'race', race: r });
    const recEnd = race + DAY + recover * 7 * DAY;
    seg('recover', race + DAY, recEnd);
    cursor = Math.max(cursor, recEnd);
  }
  // B and C races sit inside the phases.
  for (const r of list.filter(x => (x.priority || 'A') !== 'A')) out.push({ type: 'race', race: r });
  return out.sort((a, b) => (a.type === 'race' ? a.race.date : a.from).localeCompare(b.type === 'race' ? b.race.date : b.from) || (a.type === 'race' ? 1 : -1));
}
// What phase today falls in.
export const phaseOn = (outline, day) => outline.find(x => x.type === 'phase' && x.from <= day && x.to >= day) || null;
export const weeksOf = p => Math.max(1, Math.round((at(p.to) - at(p.from) + DAY) / (7 * DAY)));
export function seasonLines(races, today) {
  const o = seasonOutline(races, today);
  if (!o.some(x => x.type === 'race' && (x.race.priority || 'A') === 'A')) return [];
  return ['SEASON OUTLINE (Pulse’s suggestion, worked back from the A races; adjust if you have good reason): ' + o.map(x => (x.type === 'race' ? `${x.race.priority || 'A'} race ${x.race.name || RACES[x.race.kind].label} ${x.race.date}` : `${PHASES[x.phase][0].toLowerCase()} ${x.from} to ${x.to}`)).join('; ')];
}
