// SESSION REPORT: one page per session, in the style of a coach's written report.
// Header, four headline numbers, splits with a note on each lap, what the session says about you
// (compared with your recent sessions), the next race, a month tracker and race predictions.
// Run, ride, swim, gym and brick (bike then run) each get their own version.
import { addDays, key, parse } from './dates';
import { sportOf } from './coachplan';
import { brickInfo, isOpenWater } from './bricks';
import { RACES, fmtTime } from './performance';
import { upcoming } from './races';
import { predictedFinish } from './raceplan';
import { ftpHistory } from './bests';
import { distText } from './distance';

const mmss = t => { if (t == null || !isFinite(t)) return '–'; t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
const r1 = v => Math.round(v * 10) / 10;
const kmTxt = km => distText(km, false) || '–';
const mTxt = m => (m == null ? '–' : m >= 1000 ? `${r1(m / 1000)} km` : `${Math.round(m)} m`);
const day = d => parse(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
const longDay = d => parse(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const monthName = d => parse(d).toLocaleDateString(undefined, { month: 'long' }).toUpperCase();
const clock = t => (t ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null);
// Seconds per km (runs) or per 100 m (swims) from a whole session.
const secPer = (w, per) => (w.km && w.min ? (w.min * 60) / (w.km * 1000 / per) : null);
const paceOf = (w, sport) => (sport === 'Swim' ? secPer(w, 100) : secPer(w, 1000));
const paceTxt = (s, sport) => (s ? `${mmss(s)} ${sport === 'Swim' ? '/100' : '/km'}` : '–');
const median = a => { const b = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
const kind = w => (sportOf(w) === 'Run' ? 'run' : sportOf(w) === 'Bike' ? 'bike' : sportOf(w) === 'Swim' ? 'swim' : w.type === 'strength' || w.sets?.length ? 'gym' : 'other');
const sameKind = (a, b) => kind(a) === kind(b);

// A short note on each lap: warm-up, steady, climb, faded, fast finish.
export function lapNotes(list, sport) {
  const bike = sport === 'Bike' && list.some(l => l.w); // rides without a power meter are judged on speed
  const val = l => (bike ? (l.w || null) : l.v ? 1 / l.v : null); // watts (higher = harder) or seconds per metre (lower = faster)
  const work = list.filter(l => l.kind !== 'rest');
  const mid = median(work.map(val)), hrMid = median(work.map(l => l.hr));
  const faster = (l, by) => mid && val(l) != null && (bike ? val(l) > mid * (1 + by) : val(l) < mid * (1 - by));
  const slower = (l, by) => mid && val(l) != null && (bike ? val(l) < mid * (1 - by) : val(l) > mid * (1 + by));
  const best = work.reduce((b, l) => (val(l) == null ? b : !b || (bike ? val(l) > val(b) : val(l) < val(b)) ? l : b), null);
  return list.map((l, i) => {
    if (l.kind === 'rest') return 'Recovery';
    const notes = [];
    const first = i === 0, last = i === list.length - 1;
    if (first && slower(l, 0.04)) notes.push('Warm-up');
    else if (last && faster(l, 0.04)) notes.push('Strong finish');
    else if (l === best && faster(l, 0.04)) notes.push(bike ? 'Hardest block' : 'Fastest');
    else if (!first && slower(l, 0.06)) notes.push(last ? 'Eased off at the end' : 'Faded');
    if (l.elev >= 15) notes.push(`+${Math.round(l.elev)} m climb${!slower(l, 0.04) ? ', held pace' : ''}`);
    if (!notes.length && l.hr && hrMid && l.hr > hrMid + 6 && !faster(l, 0.03)) notes.push('Heart rate climbing');
    if (!notes.length && mid && val(l) != null) notes.push('Steady');
    return notes.join(', ');
  });
}

// Other sessions of the same kind before this one, newest first.
const history = (w, workouts, days) => {
  const from = key(addDays(parse(w.date), -days));
  return workouts.filter(x => x.id !== w.id && !x.partOf && sameKind(x, w) && x.date >= from && (x.date < w.date || (x.date === w.date && (x.t || 0) < (w.t || 0))))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.t || 0) - (a.t || 0));
};
const monthOf = (w, workouts) => workouts.filter(x => !x.partOf && sameKind(x, w) && x.date.slice(0, 7) === w.date.slice(0, 7) && x.date <= w.date).sort((a, b) => a.date.localeCompare(b.date) || (a.t || 0) - (b.t || 0));

// Three things the session says about you, from your own recent sessions.
function insights(w, workouts, sport, brick) {
  const out = [], prev = history(w, workouts, 35);
  if (brick) {
    if (brick.slower != null) out.push({ head: brick.slower <= 5 ? 'Good legs off the bike.' : 'The bike is costing you on the run.', text: `You ran ${brick.slower > 0 ? `${brick.slower}% slower than` : 'as fast as'} your fresh-legs pace for this distance (${paceTxt(brick.pace * 60, 'Run')} against ${paceTxt(brick.freshPace * 60, 'Run')}). Under 5% is very good; most triathletes lose 5–10%.` });
    if (brick.gap != null) out.push({ head: `Transition: ${brick.gap < 1 ? 'under a minute' : `${Math.round(brick.gap)} min`}.`, text: brick.gap <= 3 ? 'That’s a real brick: your legs had no time to recover, which is what race day feels like.' : 'Over 3 minutes between the ride and the run lets your legs recover. Aim for under 3 to make the brick count.' });
  }
  if (sport === 'Run' || sport === 'Bike') {
    // Efficiency: speed (or watts) for each heartbeat, against your recent sessions.
    const eff = x => (!x.hr ? null : sport === 'Bike' ? (x.watts ? x.watts / x.hr : null) : x.km && x.min ? (x.km / x.min) / x.hr : null);
    const now = eff(w), before = prev.slice(0, 5).map(eff).filter(Boolean);
    if (now && before.length >= 2) {
      const avg = before.reduce((a, b) => a + b, 0) / before.length, ch = Math.round(((now - avg) / avg) * 100);
      const examples = prev.slice(0, 3).reverse().filter(x => x.hr).map(x => `${day(x.date)}: ${sport === 'Bike' ? `${Math.round(x.watts)} W` : paceTxt(paceOf(x, sport), sport)} at HR ${x.hr}`);
      out.push(ch >= 3 ? { head: sport === 'Bike' ? 'More power for the same heart rate.' : 'Your pace is coming down for the same effort.', text: `${examples.join('. ')}. Today ${sport === 'Bike' ? `${Math.round(w.watts)} W` : paceTxt(paceOf(w, sport), sport)} at HR ${w.hr}: about ${ch}% more ${sport === 'Bike' ? 'watts' : 'speed'} per heartbeat than your recent average.` }
        : ch <= -5 ? { head: 'Harder work than usual today.', text: `About ${-ch}% less ${sport === 'Bike' ? 'power' : 'speed'} per heartbeat than your recent sessions (${examples.join('; ')}). Heat, wind, hills, tiredness or poor sleep all do this; one session isn’t a trend.` }
          : { head: 'Fitness steady.', text: `Your ${sport === 'Bike' ? 'power' : 'pace'} for the heart rate is in line with your recent sessions (${examples.join('; ')}).` });
    }
    // Cadence habit.
    const cads = [w, ...prev.slice(0, 6)].map(x => x.cad).filter(Boolean);
    if (w.cad && cads.length >= 3) {
      const lo = Math.min(...cads), hi = Math.max(...cads);
      if (sport === 'Run' && w.cad < 160) out.push({ head: 'Cadence hasn’t moved.', text: `Your recent runs sit at ${lo}–${hi} steps/min. Shorter, quicker steps on easy runs (aim 165+) are the cheapest speed you can find, and they protect the knees as the distance builds.` });
      else if (sport === 'Bike' && w.cad < 80) out.push({ head: 'Cadence is the habit to fix on the bike.', text: `${lo}–${hi} rpm across your recent rides. Pick a lighter gear and spin 85–95: it saves your legs for the run.` });
      else out.push({ head: 'Cadence is in a good place.', text: `${w.cad} ${sport === 'Run' ? 'steps/min' : 'rpm'} today (recent range ${lo}–${hi}).` });
    }
    // Intensity on the bike.
    if (sport === 'Bike' && w.watts && w.ftp && out.length < 3) {
      const f = w.watts / w.ftp;
      out.push({ head: f < 0.65 ? 'A genuinely easy aerobic ride.' : f < 0.8 ? 'A solid endurance ride.' : f < 0.95 ? 'Real tempo or sweet-spot work.' : 'A hard ride.', text: `${Math.round(w.watts)} W average is ${Math.round(f * 100)}% of your ${w.ftp} W FTP${w.load ? `, training load ${Math.round(w.load)}` : ''}.` });
    }
  }
  if (sport === 'Swim') {
    const pool = prev.filter(x => !isOpenWater(x) && paceOf(x, 'Swim'));
    const poolPace = median(pool.slice(0, 4).map(x => paceOf(x, 'Swim')));
    if (isOpenWater(w) && poolPace && paceOf(w, 'Swim')) {
      const gap = paceOf(w, 'Swim') - poolPace;
      out.push({ head: gap > 10 ? `The sea is costing you about ${Math.round(gap)} s per 100 m.` : 'You swim nearly as fast in the sea as in the pool.', text: `${paceTxt(paceOf(w, 'Swim'), 'Swim')} today against ${paceTxt(poolPace, 'Swim')} in your recent pool swims. Some of that is GPS: watches add distance when you zig-zag.` });
      const poolCad = median(pool.slice(0, 4).map(x => x.cad));
      if (w.cad && poolCad) out.push({ head: `Stroke rate ${w.cad > poolCad + 2 ? 'jumps' : 'stays close'}: ${Math.round(poolCad)} in the pool, ${w.cad} in the sea.`, text: w.cad > poolCad + 2 ? 'Shorter, choppier strokes are normal in waves, but they also point to sighting and body position.' : 'You’re keeping your pool stroke in open water. Good.' });
    } else if (paceOf(w, 'Swim') && pool.length) {
      const ch = paceOf(w, 'Swim') - (poolPace || 0);
      out.push({ head: Math.abs(ch) <= 3 ? 'Your pool pace is holding.' : ch < 0 ? 'Quicker than your recent swims.' : 'Slower than your recent swims.', text: `${paceTxt(paceOf(w, 'Swim'), 'Swim')} today against ${paceTxt(poolPace, 'Swim')} recently.` });
    }
  }
  if (kind(w) === 'gym') {
    const month = monthOf(w, workouts);
    out.push({ head: month.length >= 4 ? 'Consistent strength work.' : month.length >= 2 ? 'Strength work is back.' : 'First gym session this month.', text: `${month.length} gym session${month.length > 1 ? 's' : ''} this month${month.length > 1 ? ` (${month.map(x => day(x.date)).join(', ')})` : ''}.` });
    if (w.rpe) out.push({ head: w.rpe <= 4 ? 'Easy effort.' : w.rpe <= 7 ? 'Moderate effort, which is right.' : 'A hard session.', text: w.rpe <= 7 ? 'Hard enough to build strength, easy enough not to blunt your running and riding.' : 'Hard gym work close to key runs or rides can leave your legs flat. Keep it away from your long and fast sessions.' });
    const last = prev.find(x => x.sets?.length);
    if (w.sets?.length) {
      const top = {}; for (const s of w.sets) if (+s.w) top[s.ex] = Math.max(top[s.ex] || 0, +s.w);
      const ups = Object.entries(top).map(([ex, kg]) => { const was = Math.max(0, ...(last?.sets || []).filter(s => s.ex === ex).map(s => +s.w || 0)); return { ex, kg, was }; });
      const up = ups.filter(u => u.was && u.kg > u.was);
      const best = ups.sort((a, b) => b.kg - a.kg)[0];
      if (up.length) out.push({ head: 'Heavier than last time.', text: up.map(u => `${u.ex} ${u.was} → ${u.kg} kg`).join(', ') + '.' });
      else if (best) out.push({ head: `${best.ex} at ${best.kg} kg is the heaviest lift today.`, text: last ? 'Same weights as last time: once all the sets feel solid, add 2.5 kg.' : 'Log your sets each session and Pulse will show when to go heavier.' });
    }
  }
  return out;
}

// The next race and what this session means for it.
function nextRace(w, races, workouts, sport) {
  const r = upcoming(races || [], w.date)[0];
  if (!r) return null;
  const R = RACES[r.kind], days = Math.round((parse(r.date) - parse(w.date)) / 864e5);
  const name = r.name || R.label;
  let text = null;
  const recent = workouts.filter(x => x.date <= w.date && x.date >= key(addDays(parse(w.date), -28)) && !x.partOf);
  if (sport === 'Run' && R.legs?.run) {
    const longest = Math.max(0, ...recent.filter(x => sportOf(x) === 'Run').map(x => x.km || 0));
    const need = R.legs.run;
    text = longest >= need * 0.8 ? `Your longest run in the last 4 weeks is ${r1(longest)} km against ${r1(need)} km on race day: the distance is there.`
      : `Your longest run in the last 4 weeks is ${r1(longest)} km against ${r1(need)} km on race day. Build the long run by about 10% a week, keep it easy, and walk the climbs if you need to.`;
  } else if (sport === 'Swim' && R.legs?.swim && paceOf(w, 'Swim')) {
    text = `At today’s ${paceTxt(paceOf(w, 'Swim'), 'Swim')}, the ${R.legs.swim * 1000} m swim would take about ${mmss(paceOf(w, 'Swim') * R.legs.swim * 10)}.`;
  } else if (sport === 'Bike' && R.legs?.bike && w.ftp) {
    const f = R.legs.bike <= 45 ? [0.8, 0.85] : R.legs.bike <= 95 ? [0.7, 0.78] : [0.62, 0.7];
    text = `Race power for the ${R.legs.bike} km ride: about ${Math.round(w.ftp * f[0])}–${Math.round(w.ftp * f[1])} W (${Math.round(f[0] * 100)}–${Math.round(f[1] * 100)}% of your ${w.ftp} W FTP).`;
  } else if (kind(w) === 'gym') {
    text = days <= 10 ? 'Race week is close: keep gym work light, nothing new, and no heavy legs in the last 5 days.' : 'Strength work now pays off late in the race, when tired legs and core hold your form.';
  }
  return { title: `${name} · ${longDay(r.date)} · ${days} days`, text, strap: `ROAD TO ${(r.name || R.label).toUpperCase()} · ${days} DAYS OUT` };
}

// Another activity that looks like the same session recorded twice (e.g. Zwift or MyWhoosh and a bike computer).
export function duplicateOf(w, workouts) {
  if (!w.t || !w.min) return null;
  return workouts.find(x => x.id !== w.id && x.date === w.date && !x.partOf && x.t && x.min && sameKind(x, w)
    && Math.min(w.t + w.min * 60000, x.t + x.min * 60000) - Math.max(w.t, x.t) > Math.min(w.min, x.min) * 60000 * 0.5) || null;
}

const GARMIN_NAMES = c => (c === 'UNKNOWN' ? 'Unlabelled' : c.toLowerCase().replace(/_/g, ' ').replace(/^./, x => x.toUpperCase()));
// The watch's own summary of a gym session: one row per exercise type.
export function watchSets(g) {
  return (g?.sets || []).map(s => ({ name: GARMIN_NAMES(s.subCategory || s.category), cat: s.category, sets: s.sets, reps: s.reps, kg: s.maxWeight ? r1(s.maxWeight / 1000) : null, secs: s.duration ? Math.round(s.duration / 1000) : null }));
}

// Everything on the report, as plain data (shown in the app, and turned into a file to share).
export function buildReport(w, ctx) {
  const { workouts, races, laps, cond, pd, cmp, feel, metrics, athlete, plan, garmin } = ctx;
  const sport = sportOf(w), k = kind(w);
  const brick = sport === 'Run' ? brickInfo(w, workouts, metrics) : null;
  if (brick) brick.gap = brick.ride.t && w.t ? Math.max(0, (w.t - (brick.ride.t + brick.ride.min * 60000)) / 60000) : null;
  const race = nextRace(w, races, workouts, sport);
  // A ride with a run straight after it is the first half of a brick.
  const runAfter = sport === 'Bike' && w.t && w.min ? workouts.find(x => sportOf(x) === 'Run' && x.t && x.t - (w.t + w.min * 60000) > -5 * 60000 && x.t - (w.t + w.min * 60000) < 45 * 60000) : null;
  const label = brick ? 'BRICK REPORT' : { run: 'RUN REPORT', bike: 'RIDE REPORT', swim: 'SWIM REPORT', gym: 'GYM REPORT' }[k] || 'SESSION REPORT';
  const wind = cond?.weather ? `${cond.weather.temp != null ? `${Math.round(cond.weather.temp)}°C` : ''}${cond.weather.wind ? `, ${cond.weather.wind} km/h ${cond.weather.from || ''} wind` : ''}`.replace(/^, /, '') : null;
  const sub = [clock(w.t), wind, runAfter ? `brick: ${runAfter.name.toLowerCase()} straight after (open the run for the brick report)` : isOpenWater(w) ? 'open water' : /virtual/i.test(w.sport || '') ? 'indoor' : null, w.parts?.length ? `with ${w.parts.map(p => `${p.name.toLowerCase()} ${p.min} min`).join(', ')}` : null, pd ? `planned: ${pd.title}${pd.min ? ` ${pd.min} min` : ''}` : null].filter(Boolean).join(' · ');
  const rep = { label, title: `${brick ? `${brick.ride.name} + ${w.name}` : w.name} · ${longDay(w.date)}`, sub, strap: race?.strap || null, tiles: [], splits: null, says: [], callout: null, sections: [], tracker: null, preds: [], dup: null, k, brick: !!brick };

  // Four headline numbers.
  const T = (l, v, s) => ({ label: l, value: v, sub: s || '' });
  const fastKm = laps?.filter(l => l.m >= 900 && l.m <= 1100 && l.v).sort((a, b) => b.v - a.v)[0];
  if (brick) {
    const b = brick.ride;
    rep.tiles = [T('Bike', mmss(b.min * 60), [b.km && kmTxt(b.km), b.watts && `${Math.round(b.watts)} W`].filter(Boolean).join(' · ')),
      T('Transition', brick.gap != null ? `${Math.round(brick.gap)} min` : '–', 'bike to run'),
      T('Run', kmTxt(w.km), `${paceTxt(paceOf(w, 'Run'), 'Run')}${w.hr ? ` · HR ${w.hr}` : ''}`),
      T('Off the bike', brick.slower != null ? `${brick.slower > 0 ? '+' : ''}${brick.slower}%` : '–', brick.freshPace ? `fresh pace ${paceTxt(brick.freshPace * 60, 'Run')}` : 'vs fresh legs')];
  } else if (k === 'run') {
    rep.tiles = [T('Distance · time', kmTxt(w.km), `${mmss((w.min || 0) * 60)} moving${w.elev ? ` · +${Math.round(w.elev)} m` : ''}`), T('Avg pace', paceTxt(paceOf(w, 'Run'), 'Run'), fastKm ? `fastest km ${mmss(1000 / fastKm.v)}` : ''), T('Heart rate', w.hr ? `${w.hr} bpm` : '–', w.maxHr ? `max ${w.maxHr}` : ''), T('Cadence', w.cad ? `${w.cad} spm` : '–', 'aim 165+')];
  } else if (k === 'bike') {
    rep.tiles = [T('Time', mmss((w.min || 0) * 60), w.km ? `${kmTxt(w.km)}${/virtual/i.test(w.sport || '') ? ' (trainer)' : ''}` : w.kmEst ? `≈ ${w.kmEst} km (estimated from power)` : ''), T('Avg power', w.watts ? `${Math.round(w.watts)} W` : '–', w.watts && w.ftp ? `${(w.watts / w.ftp).toFixed(2)} of FTP ${w.ftp} W` : w.np ? `NP ${Math.round(w.np)} W` : ''), T('Heart rate', w.hr ? `${w.hr} bpm` : '–', w.maxHr ? `max ${w.maxHr}` : ''), T('Cadence', w.cad ? `${w.cad} rpm` : '–', 'aim 85–95')];
  } else if (k === 'swim') {
    const pool = history(w, workouts, 60).filter(x => !isOpenWater(x) && x.cad);
    rep.tiles = [T('Distance · time', w.km ? `${Math.round(w.km * 1000).toLocaleString()} m` : '–', `${mmss((w.min || 0) * 60)} moving`), T('Avg pace', paceTxt(paceOf(w, 'Swim'), 'Swim'), w.pool ? `${w.pool} m pool` : isOpenWater(w) ? 'open water' : ''), T('Heart rate', w.hr ? `${w.hr} bpm` : '–', w.maxHr ? `max ${w.maxHr}` : ''), T('Stroke rate', w.cad ? `${w.cad} /min` : '–', isOpenWater(w) && pool.length ? `pool: ${Math.round(median(pool.map(x => x.cad)))}` : w.swolf ? `SWOLF ${w.swolf}` : '')];
  } else if (k === 'gym') {
    const part = w.parts?.[0];
    const planned = pd?.items?.length || 0, done = cmp?.lifts ? cmp.lifts.filter(l => !l.extra && l.status !== 'low').length : 0;
    rep.tiles = [part ? T('Warm-up', `${part.min} min`, `${part.name}${part.km ? ` · ${kmTxt(part.km)}` : ''}`) : T('Time', `${w.min || '–'} min`, ''),
      T('Strength time', `${(w.min || 0) - (part ? w.parts.reduce((a, p) => a + (p.min || 0), 0) : 0)} min`, garmin?.totalSets ? `${garmin.totalSets} sets on the watch` : w.sets?.length ? `${w.sets.length} sets logged` : ''),
      T('Effort', w.rpe ? `${w.rpe}/10` : feel?.rpe ? `${feel.rpe}/10` : '–', w.load ? `load ${Math.round(w.load)}` : ''),
      T('Exercises', planned ? `${done} of ${planned}` : w.sets?.length ? `${new Set(w.sets.map(s => s.ex)).size}` : '–', planned ? 'planned, with sets logged' : 'logged')];
  } else {
    rep.tiles = [T('Time', `${w.min || '–'} min`, w.km ? kmTxt(w.km) : ''), T('Heart rate', w.hr ? `${w.hr} bpm` : '–', w.maxHr ? `max ${w.maxHr}` : ''), T('Load', w.load ? `${Math.round(w.load)}` : '–', ''), T('Effort', w.rpe ? `${w.rpe}/10` : '–', '')];
  }

  // Splits, with a note on each lap.
  if (laps?.length > 1 && ['run', 'bike', 'swim'].includes(k)) {
    const notes = lapNotes(laps, sport);
    const cadName = sport === 'Swim' ? 'Strokes' : 'Cadence';
    rep.splits = {
      title: laps[0]?.split ? (k === 'bike' ? 'Splits (every 5 km)' : 'Splits (every km)') : k === 'bike' ? 'Blocks' : 'Splits',
      cols: [laps[0]?.split ? 'Km' : 'Lap', 'Dist', 'Time', k === 'bike' ? 'Power' : sport === 'Swim' ? 'Pace /100' : 'Pace /km', 'HR avg / max', cadName, 'Read'],
      rows: laps.map((l, i) => [l.label || String(i + 1), mTxt(l.m), mmss(l.secs), k === 'bike' ? (l.w ? `${l.w} W` : l.v ? `${r1(l.v * 3.6)} km/h` : '–') : l.v ? mmss(sport === 'Swim' ? 100 / l.v : 1000 / l.v) : '–', l.hr ? `${l.hr}${l.maxHr ? ` / ${Math.round(l.maxHr)}` : ''}` : '–', l.cad ? String(l.cad) : '–', notes[i]]),
    };
    const hrZ1 = w.hrZones?.[0];
    if (hrZ1 && sport === 'Run') { const over = laps.filter(l => l.hr > hrZ1).length; rep.splits.foot = over ? `Heart rate went above Z1 (${hrZ1}) in ${over} of ${laps.length} laps.` : `Heart rate stayed in Z1 (under ${hrZ1}) the whole way.`; }
  }

  // What it says about you: Pulse's comparison with your recent sessions, then the review's own points.
  rep.says = insights(w, workouts, brick ? 'Brick' : sport, brick).slice(0, 3);
  if (rep.says.length < 3 && ctx.reviewPoints) for (const p of ctx.reviewPoints) if (rep.says.length < 3) rep.says.push({ head: '', text: p });
  if (ctx.next) rep.next = ctx.next;

  if (race) rep.callout = { title: race.title, text: race.text };

  // Sport extras.
  // Pool vs open water: this month and the last 8 weeks, side by side.
  if (k === 'swim') {
    const upTo = x => x.date < w.date || (x.date === w.date && (x.t || 0) <= (w.t || 0)) || x.id === w.id;
    const swims = workouts.filter(x => !x.partOf && sameKind(x, w) && upTo(x));
    const from8 = key(addDays(parse(w.date), -56)), mon = w.date.slice(0, 7);
    const sum = xs => { const km = xs.reduce((a, x) => a + (x.km || 0), 0), secs = xs.filter(x => x.km).reduce((a, x) => a + (x.min || 0) * 60, 0); return { n: xs.length, km, pace: km ? secs / (km * 10) : null }; };
    const cell = o => (o.n ? `${distText(o.km, true) || '–'} · ${o.n} swim${o.n === 1 ? '' : 's'}${o.pace ? ` · ${mmss(o.pace)}/100` : ''}` : '–');
    const pick = (xs, ow) => xs.filter(x => isOpenWater(x) === ow);
    const m = swims.filter(x => x.date.slice(0, 7) === mon), e = swims.filter(x => x.date >= from8);
    const last = ow => pick(swims, ow).sort((a, b) => b.date.localeCompare(a.date))[0];
    const lp = last(false), lo = last(true);
    const o8 = sum(pick(e, true)), p8 = sum(pick(e, false));
    rep.sections.push({ title: 'Pool vs open water', cols: ['', 'Pool', 'Open water'], widths: [1.1, 2, 2], table: [
      ['This month', cell(sum(pick(m, false))), cell(sum(pick(m, true)))],
      ['Last 8 weeks', cell(p8), cell(o8)],
      ['Last swim', lp ? longDay(lp.date) : '–', lo ? longDay(lo.date) : '–'],
    ], foot: o8.pace && p8.pace ? `Open water is ${Math.abs(Math.round(o8.pace - p8.pace))} s per 100 m ${o8.pace >= p8.pace ? 'slower' : 'faster'} than the pool over the last 8 weeks${o8.km + p8.km ? `, and ${Math.round((o8.km / (o8.km + p8.km)) * 100)}% of your swimming was in open water` : ''}.` : !o8.n ? 'No open-water swims in the last 8 weeks. Before a race, aim for at least one a week.' : null });
  }
  if (k === 'swim' && isOpenWater(w)) {
    rep.sections.push({ title: 'Open-water focus', rows: [['Sighting', 'Lift the eyes, not the head, every 6–8 strokes, then breathe to the side. Pick a fixed landmark on shore.'], ['Straight lines', 'Swim 4 × 100 m between two fixed points and check the GPS track afterwards. A straighter line is free time.'], ['Starts and exits', 'Practise beach runs in, dolphin dives and the run out to T1.'], ['Wetsuit', 'If your race is wetsuit-legal, swim in it at least 3 times before race day. It is often worth 5–10 s per 100 m.']] });
  }
  if (k === 'bike') {
    const f = ftpHistory(workouts).slice(-2);
    if (f.length) rep.sections.push({ title: 'FTP', rows: [['Now', `${f[f.length - 1].ftp} W since ${longDay(f[f.length - 1].date)}${f.length > 1 ? ` (was ${f[0].ftp} W)` : ''}`], ['Zones', zonesText(f[f.length - 1].ftp)]] });
  }
  if (brick) {
    const b = brick.ride;
    rep.sections.push({ title: 'The two parts', cols: ['Part', 'Time', 'Distance', 'Effort', 'HR'], table: [
      ['Bike', mmss(b.min * 60), kmTxt(b.km), b.watts ? `${Math.round(b.watts)} W${b.ftp ? ` (${Math.round((b.watts / b.ftp) * 100)}% FTP)` : ''}` : '–', b.hr ? `${b.hr}` : '–'],
      ['Transition', brick.gap != null ? `${Math.round(brick.gap)} min` : '–', '', '', ''],
      ['Run', mmss((w.min || 0) * 60), kmTxt(w.km), paceTxt(paceOf(w, 'Run'), 'Run'), w.hr ? `${w.hr}` : '–']] });
  }
  if (k === 'gym' && garmin?.sets?.length) {
    const ws = watchSets(garmin), unl = ws.filter(x => x.cat === 'UNKNOWN').reduce((a, x) => a + x.sets, 0), all = ws.reduce((a, x) => a + x.sets, 0);
    rep.sections.push({ title: 'What the watch recorded', cols: ['Exercise (as Garmin named it)', 'Sets', 'Reps', 'Heaviest'], table: ws.map(x => [x.name, String(x.sets), x.reps ? String(x.reps) : 'timed', x.kg ? `${x.kg} kg` : '–']),
      foot: `Garmin guesses exercises from wrist movement, so names and rep counts are often wrong${unl ? `, and ${unl} of ${all} sets had no name` : ''}. Tap Edit on each exercise above to log what you really did; Pulse fills in the watch’s numbers where it can.` });
  }

  // Month tracker for this sport.
  const month = monthOf(w, workouts);
  if (month.length && k !== 'other') {
    const isSwim = k === 'swim';
    rep.tracker = {
      title: `${{ run: 'RUN', bike: 'BIKE', swim: 'SWIM', gym: 'GYM' }[k]} TRACKER · ${monthName(w.date)}`,
      cols: k === 'gym' ? ['Date', 'Session', 'Time', 'Sets'] : ['Date', 'Session', k === 'bike' ? 'Time' : 'Dist', k === 'bike' ? 'Power' : isSwim ? 'Pace /100' : 'Pace'],
      rows: month.map(x => ({ me: x.id === w.id, cells: k === 'gym' ? [day(x.date), x.name, `${x.min || '–'} min`, x.sets?.length ? String(x.sets.length) : '–']
        : [day(x.date), isSwim ? `${x.name}${isOpenWater(x) ? ' (open water)' : ' (pool)'}` : x.name, k === 'bike' ? mmss((x.min || 0) * 60) : isSwim ? `${Math.round((x.km || 0) * 1000).toLocaleString()} m` : kmTxt(x.km), k === 'bike' ? (x.watts ? `${Math.round(x.watts)} W` : '–') : paceTxt(paceOf(x, sport), sport).replace(/ \/(km|100)$/, '')] })),
    };
    const km = month.reduce((a, x) => a + (x.km || 0), 0), mins = month.reduce((a, x) => a + (x.min || 0), 0);
    const planned = (plan?.days || []).filter(d => d.date.slice(0, 7) === w.date.slice(0, 7) && d.type === (k === 'gym' ? 'strength' : k)).reduce((a, d) => a + (d.min || 0), 0);
    rep.tracker.foot = `${monthName(w.date).charAt(0) + monthName(w.date).slice(1).toLowerCase()} so far: ${k === 'gym' ? `${month.length} session${month.length > 1 ? 's' : ''}, ${mins} min` : `${distText(km, isSwim) || kmTxt(km)}${isSwim && month.some(isOpenWater) && month.some(x => !isOpenWater(x)) ? ` (pool ${distText(month.filter(x => !isOpenWater(x)).reduce((t, x) => t + (x.km || 0), 0), true) || '0 m'} · open water ${distText(month.filter(isOpenWater).reduce((t, x) => t + (x.km || 0), 0), true) || '0 m'})` : ''} in ${month.length} ${k === 'bike' ? 'ride' : k === 'swim' ? 'swim' : 'run'}${month.length > 1 ? 's' : ''}, ${Math.round(mins / 6) / 10} h`}${planned ? `. Planned for the month: ${Math.round(planned / 6) / 10} h` : ''}.`;
  }

  // Race predictions.
  for (const r of upcoming(races || [], w.date).slice(0, 5)) {
    let p = null; try { p = predictedFinish(r, metrics, workouts, athlete); } catch { p = null; }
    rep.preds.push([`${r.name || RACES[r.kind].label} · ${longDay(r.date)}`, p ? `~${fmtTime(p)}` : 'not enough data', r.goal?.time ? fmtTime(r.goal.time) : '–', r.priority ? `${r.priority} race` : '']);
  }

  const dup = duplicateOf(w, workouts);
  if (dup) rep.dup = `This looks like the same session as “${dup.name}” (${clock(dup.t)}, ${dup.min} min), recorded twice, e.g. by an app and your bike computer. If it is, tap “Merge with another session” below so it only counts once.`;
  return rep;
}

const zonesText = ftp => [[0.56, 0.75], [0.76, 0.9], [0.91, 1.05], [1.06, 1.2]].map(([a, b], i) => `Z${i + 2} ${Math.round(ftp * a)}–${Math.round(ftp * b)} W`).join(' · ');

// The report as a stand-alone web page (to share, or print and save as PDF).
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function reportParts(r, who = 'Pulse') {
  const table = (cols, rows, bold) => `<table><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((row, i) => `<tr${bold?.[i] ? ' class="me"' : ''}>${row.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const css = `.pr *{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}
.pr{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#17121a;margin:0;padding:18px;max-width:820px}
.pr .hd{background:#12304a;color:#fff;border-radius:8px;padding:16px 18px}
.pr .hd small{letter-spacing:2px;font-size:11px;opacity:.85;font-family:Georgia,serif}
.pr .hd h1{margin:4px 0;font-size:22px}
.pr .hd p{margin:0;font-size:13px;opacity:.85}
.pr .strap{margin-top:8px!important;letter-spacing:3px;font-size:10px!important}
.pr .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}
.pr .tile{border:1px solid #e6e0db;border-radius:8px;padding:8px}
.pr .tile small{font-size:10px;letter-spacing:1px;color:#6c6370;text-transform:uppercase}
.pr .tile b{display:block;font-size:18px;font-family:Georgia,serif;margin:2px 0}
.pr .tile span{font-size:12px;color:#6c6370}
.pr h2{color:#12304a;font-size:14px;letter-spacing:1px;text-transform:uppercase;margin:18px 0 6px}
.pr table{width:100%;border-collapse:collapse;font-size:12px}
.pr th{background:#eef2f5;text-align:left;padding:5px;font-size:10px;letter-spacing:1px;color:#445;text-transform:uppercase}
.pr td{padding:5px;border-bottom:1px solid #e6e0db}
.pr tr.me td{font-weight:700}
.pr .foot{font-size:11px;color:#6c6370;margin-top:4px}
.pr ol{padding-left:18px;font-size:13px}
.pr li{margin-bottom:6px}
.pr .call{background:#fdf0e8;border-left:4px solid #c0392b;padding:10px 12px;font-size:13px;margin-top:12px}
.pr .dup{background:#fff4d6;padding:8px 12px;font-size:12px;border-radius:6px;margin-top:10px}
.pr .kv td:first-child{width:28%;color:#12304a;font-weight:600}
.pr footer{font-size:10px;color:#6c6370;margin-top:20px;border-top:1px solid #e6e0db;padding-top:6px}
@media print{.pr{padding:0}}`;
  const body = `<div class="pr"><div class="hd"><small>${esc(who.toUpperCase())} · ${esc(r.label)}</small><h1>${esc(r.title)}</h1><p>${esc(r.sub)}</p>${r.strap ? `<p class="strap">${esc(r.strap)}</p>` : ''}</div>
<div class="tiles">${r.tiles.map(t => `<div class="tile"><small>${esc(t.label)}</small><b>${esc(t.value)}</b><span>${esc(t.sub)}</span></div>`).join('')}</div>
${r.dup ? `<div class="dup">${esc(r.dup)}</div>` : ''}
${r.splits ? `<h2>${esc(r.splits.title)}</h2>${table(r.splits.cols, r.splits.rows)}${r.splits.foot ? `<div class="foot">${esc(r.splits.foot)}</div>` : ''}` : ''}
${(r.lifts || []).length ? `<h2>Exercises</h2>${table(['Exercise', 'Planned', 'Done', ''], r.lifts.map(l => [l.name + (l.note ? ` — “${l.note}”` : ''), l.plan, l.actual, { go: '✓', mid: '~', low: '✗' }[l.status] || '']))}` : ''}
${r.says.length ? `<h2>What it says about you</h2><ol>${r.says.map(s => `<li>${s.head ? `<b>${esc(s.head)}</b> ` : ''}${esc(s.text)}</li>`).join('')}</ol>` : ''}
${r.next ? `<p style="font-size:13px"><b>Next:</b> ${esc(r.next)}</p>` : ''}
${r.callout ? `<div class="call"><b>${esc(r.callout.title)}${r.callout.text ? ':' : ''}</b> ${esc(r.callout.text || '')}</div>` : ''}
${r.sections.map(s => `<h2>${esc(s.title)}</h2>${s.table ? table(s.cols, s.table) : `<table class="kv"><tbody>${s.rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>`}${s.foot ? `<div class="foot">${esc(s.foot)}</div>` : ''}`).join('')}
${r.tracker ? `<h2>${esc(r.tracker.title)}</h2>${table(r.tracker.cols, r.tracker.rows.map(x => x.cells), r.tracker.rows.map(x => x.me))}<div class="foot">${esc(r.tracker.foot)}</div>` : ''}
${r.preds.length ? `<h2>Race predictions</h2>${table(['Race', 'If raced today', 'Your goal', ''], r.preds)}` : ''}
<footer>${esc(who)} · made with Pulse · ${esc(new Date().toLocaleDateString())}</footer></div>`;
  return { css, body };
}
export function reportHtml(r, who = 'Pulse') {
  const { css, body } = reportParts(r, who);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.title)}</title><style>body{margin:0}${css}</style></head><body>${body}</body></html>`;
}

// The watch's row for one of your exercises, if Garmin's name for it fits (e.g. "Romanian deadlift" ↔ DEADLIFT).
export function watchMatch(name, ws) {
  const n = String(name).toLowerCase().replace(/flyes?/g, 'fly');
  return (ws || []).find(x => x.cat && x.cat !== 'UNKNOWN' && x.cat.toLowerCase().replace(/flye/g, 'fly').split('_').every(word => n.includes(word))) || null;
}
