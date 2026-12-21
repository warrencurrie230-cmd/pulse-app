// Reps and laps: turns intervals.icu's laps into text you can read, and spots fades and surges.
const mmss = t => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// Pace in the usual unit for the sport: /100 m for swims, /km for runs, km/h for rides.
export function lapPace(l, sport) {
  if (!l.v) return null;
  if (sport === 'Swim') return `${mmss(100 / l.v)} /100 m`;
  if (sport === 'Bike') return `${Math.round(l.v * 36) / 10} km/h`;
  return `${mmss(1000 / l.v)} /km`;
}
// Seconds per unit, for comparing reps (smaller is faster). Rides use watts when there are any.
const effort = (l, sport) => (sport === 'Bike' && l.w ? -l.w : l.v ? 1 / l.v : null);

const dist = m => (m == null ? null : m >= 1000 ? `${Math.round(m / 100) / 10} km` : `${Math.round(m)} m`);
// Cadence in the sport's own terms: steps/min running, rpm riding, strokes/min swimming.
export const CAD_UNIT = { Run: 'spm', Bike: 'rpm', Swim: 'strokes/min' };
export function techParts(x, sport) {
  const out = [];
  if (x.cad) out.push(`${x.cad} ${CAD_UNIT[sport] || 'cadence'}`);
  if (sport === 'Swim') {
    if (x.stride) out.push(`${x.stride.toFixed(2)} m/stroke`);
    const lengths = x.pool && x.m ? Math.round(x.m / x.pool) : null;
    if (x.strokes && lengths) out.push(`${Math.round(x.strokes / lengths)} strokes/length`);
    if (x.swolf) out.push(`SWOLF ${x.swolf}`);
  } else if (sport === 'Run' && x.stride) out.push(`${x.stride.toFixed(2)} m stride`);
  return out;
}
export const lapLine = (l, sport) => [dist(l.m), mmss(l.secs), lapPace(l, sport), l.w && `${l.w} W`, l.hr && `HR ${l.hr}${l.maxHr ? `–${Math.round(l.maxHr)}` : ''}`, ...techParts(l, sport)].filter(Boolean).join(' · ');

// The reps that matter: the ones marked as work, or every lap when nothing is marked.
export const workReps = list => (list.some(l => l.kind === 'work') ? list.filter(l => l.kind === 'work') : list);

// Repeats of the same length or time, e.g. three 200 m reps, as groups of reps in order.
export function repGroups(list) {
  const reps = workReps(list), out = [];
  const same = (a, b) => (a.m && b.m ? Math.abs(a.m - b.m) <= Math.max(15, a.m * 0.08) : Math.abs(a.secs - b.secs) <= Math.max(10, a.secs * 0.08));
  for (const l of reps) { const g = out[out.length - 1]; if (g && same(g[0], l)) g.push(l); else out.push([l]); }
  return out;
}

// Short plain-English notes about the reps: the spread, and whether they faded.
export function repNotes(list, sport) {
  const notes = [];
  for (const g of repGroups(list)) {
    if (g.length < 2) continue;
    const e = g.map(l => effort(l, sport));
    if (e.some(x => x == null)) continue;
    const what = `${g.length} × ${dist(g[0].m) || mmss(g[0].secs)}`;
    const shown = g.map(l => (sport === 'Bike' && l.w ? `${l.w} W` : lapPace(l, sport).replace(/ .*/, ''))).join(', ');
    const unit = sport === 'Bike' && g[0].w ? '' : ` ${lapPace(g[0], sport).replace(/^\S+ /, '')}`;
    const first = e[0], last = e[e.length - 1], worst = Math.max(...e), best = Math.min(...e);
    const spread = (worst - best) / Math.abs(best);
    let verdict = spread < 0.03 ? 'very even' : spread < 0.06 ? 'fairly even' : 'uneven';
    if ((last - first) / Math.abs(first) > 0.04) verdict += ', faded towards the end';
    else if ((first - last) / Math.abs(first) > 0.04) verdict += ', got quicker';
    const hrs = g.map(l => l.hr).filter(Boolean);
    const drift = hrs.length === g.length && hrs[hrs.length - 1] - hrs[0] >= 6 ? `; heart rate rose from ${hrs[0]} to ${hrs[hrs.length - 1]}` : '';
    // Cadence or stroke rate changing across the set (a sign of fatigue or a change of technique).
    const cads = g.map(l => l.cad).filter(Boolean);
    const cu = CAD_UNIT[sport] || 'cadence';
    const cd = cads.length === g.length && Math.abs(cads[cads.length - 1] - cads[0]) >= (sport === 'Swim' ? 3 : 4)
      ? `; ${sport === 'Swim' ? 'stroke rate' : 'cadence'} ${cads[cads.length - 1] < cads[0] ? 'dropped' : 'rose'} from ${cads[0]} to ${cads[cads.length - 1]} ${cu}` : '';
    notes.push(`${what}: ${shown}${unit} (${verdict}${drift}${cd})`);
  }
  return notes;
}

// All laps as text for the coach (capped so a long swim doesn't swamp it).
export function lapsText(list, sport) {
  if (!list?.length) return null;
  const L = [`REPS AND LAPS (from the watch via intervals.icu, ${list.length} in total):`];
  const shown = list.length > 60 ? list.filter(l => l.kind !== 'rest').slice(0, 60) : list;
  shown.forEach((l, i) => L.push(`${i + 1}. ${l.kind === 'work' ? 'WORK' : l.kind === 'rest' ? 'recovery' : 'lap'}${l.label ? ` "${l.label}"` : ''}: ${lapLine(l, sport)}`));
  if (shown.length < list.length) L.push(`(${list.length - shown.length} recovery laps not listed)`);
  const notes = repNotes(list, sport);
  if (notes.length) L.push('Pulse’s rep summary: ' + notes.join('; '));
  return L.join('\n');
}
