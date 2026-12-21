// Reps against their targets: reads the planned steps ("Main set 5x", "- 4m Z4 HR", "- 200m 2:11/100m Pace",
// "- 5m 240-260w", "- 4m 90-95%") and checks each work rep your watch recorded against its target.
import { autoSteps } from './coachplan';
import { workReps } from './laps';

const mmss = t => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const secsOf = s => { const [m, x] = s.split(':'); return +m * 60 + +x; };

// One step's target. Returns null when the step has none Pulse can check (e.g. RPE).
function readTarget(line) {
  const pace = line.match(/(\d+:\d{2})(?:\s*-\s*(\d+:\d{2}))?\s*\/\s*(100\s*m|km|500\s*m)/i);
  if (pace) { const per = /100/.test(pace[3]) ? 100 : /500/.test(pace[3]) ? 500 : 1000; const a = secsOf(pace[1]), b = pace[2] ? secsOf(pace[2]) : a; return { kind: 'pace', per, lo: Math.min(a, b), hi: Math.max(a, b) }; }
  const watts = line.match(/(\d{2,4})(?:\s*-\s*(\d{2,4}))?\s*w\b/i);
  if (watts) return { kind: 'watts', lo: +watts[1], hi: +(watts[2] || watts[1]) };
  const z = line.match(/\bZ(\d)(?:\s*-\s*Z?(\d))?\s*(HR|Pace|Power)?/i);
  if (z) return { kind: /pace/i.test(z[3] || '') ? 'paceZone' : /power/i.test(z[3] || '') ? 'pwrZone' : 'hrZone', lo: +z[1], hi: +(z[2] || z[1]) };
  const pc = line.match(/(\d{2,3})(?:\s*-\s*(\d{2,3}))?\s*%\s*(pace|lthr|hr)?/i);
  if (pc) return { kind: /pace/i.test(pc[3] || '') ? 'pctPace' : /hr/i.test(pc[3] || '') ? 'pctLthr' : 'pctFtp', lo: +pc[1], hi: +(pc[2] || pc[1]) };
  return null;
}
const effortRank = t => (!t ? 0 : t.kind.endsWith('Zone') ? t.hi : t.kind === 'pace' ? 10 - t.lo / 100 : t.kind === 'watts' ? t.hi / 50 : t.hi / 20);

// The planned work reps, in order: steps in a repeated set that are harder than the set's other steps,
// plus single steps at zone 3 or above (or with a pace or power target). Warm-up and cool-down are left out.
export function plannedWork(pd) {
  if (!pd || !['run', 'bike', 'swim'].includes(pd.type)) return [];
  const text = (pd.steps || '').trim() || autoSteps(pd);
  const blocks = []; let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { cur = null; continue; }
    if (!line.startsWith('-')) { const m = line.match(/(\d+)\s*x\s*$/i); cur = { name: line, reps: m ? +m[1] : 1, steps: [] }; blocks.push(cur); continue; }
    if (!cur) { cur = { name: '', reps: 1, steps: [] }; blocks.push(cur); }
    const d = line.match(/(\d+(?:\.\d+)?)\s*(km|m|h|s)(?![a-z])/i);
    const unit = d?.[2].toLowerCase();
    // "m" after a number is minutes in intervals.icu's language unless it's clearly a distance (100 m or more, or a pace step).
    const isDist = d && (unit === 'km' || (unit === 'm' && (+d[1] >= 100 || /\/100|pace/i.test(line) && +d[1] >= 25)));
    cur.steps.push({ text: line.slice(1).trim(), secs: d && !isDist ? +d[1] * ({ h: 3600, m: 60, s: 1 }[unit]) : null, m: isDist ? +d[1] * (unit === 'km' ? 1000 : 1) : null, target: readTarget(line) });
  }
  const out = [];
  for (const b of blocks) {
    if (/warm|cool/i.test(b.name)) continue;
    const top = Math.max(...b.steps.map(s => effortRank(s.target)));
    for (let r = 0; r < b.reps; r++) for (const s of b.steps) {
      if (!s.target) continue;
      const work = b.steps.length > 1 ? effortRank(s.target) === top && effortRank(s.target) > 0 : (s.target.kind.endsWith('Zone') ? s.target.lo >= 3 : true);
      if (work) out.push(s);
    }
  }
  return out;
}

// Speed (m/s) to pace in seconds per unit, and back.
const paceOf = (v, per) => per / v;

// Where a value sits against its target band: 'go' on target, 'under' easier than planned, 'over' harder.
// For power and heart rate, higher is harder; for pace (seconds per 100 m or km), lower is harder.
function band(val, lo, hi, higherIsHarder, tol = 0.025) {
  if (val >= lo * (1 - tol) && val <= hi * (1 + tol)) return 'go';
  return (val > hi) === higherIsHarder ? 'over' : 'under';
}

function check(step, lap, w, sport, ath) {
  const t = step.target;
  const range = (a, b, f) => (a === b ? f(a) : `${f(a)}–${f(b)}`);
  if (t.kind === 'pace' && lap.v) {
    const p = paceOf(lap.v, t.per), unit = t.per === 100 ? '/100 m' : t.per === 500 ? '/500 m' : '/km';
    return { target: range(t.lo, t.hi, mmss) + unit, actual: mmss(p) + unit, status: band(p, t.lo, t.hi, false) };
  }
  if (t.kind === 'watts' && lap.w) return { target: `${range(t.lo, t.hi, String)} W`, actual: `${lap.w} W`, status: band(lap.w, t.lo, t.hi, true) };
  const ftp = w.ftp || ath?.bike?.ftp;
  if (t.kind === 'pctFtp' && lap.w && ftp) {
    const lo = (t.lo * ftp) / 100, hi = (t.hi * ftp) / 100;
    return { target: `${range(Math.round(lo), Math.round(hi), String)} W (${range(t.lo, t.hi, String)}% FTP)`, actual: `${lap.w} W (${Math.round((lap.w / ftp) * 100)}%)`, status: band(lap.w, lo, hi, true) };
  }
  if (t.kind === 'hrZone' && lap.hr && w.hrZones?.length) {
    const lo = t.lo > 1 ? w.hrZones[t.lo - 2] + 1 : 40, hi = w.hrZones[t.hi - 1] || 220;
    return { target: `Z${range(t.lo, t.hi, String)} (${lo}–${hi} bpm)`, actual: `HR ${lap.hr}`, status: band(lap.hr, lo, hi, true, 0.01) };
  }
  const thr = w.thrPace; // threshold pace as a speed (m/s)
  const per = sport === 'Swim' ? 100 : 1000, unit = sport === 'Swim' ? '/100 m' : '/km';
  if (t.kind === 'pctPace' && lap.v && thr) {
    const fast = paceOf((thr * t.hi) / 100, per), slow = paceOf((thr * t.lo) / 100, per), p = paceOf(lap.v, per);
    return { target: range(fast, slow, mmss) + unit, actual: mmss(p) + unit, status: band(p, fast, slow, false) };
  }
  if (t.kind === 'paceZone' && lap.v && thr && w.paceZones?.length) {
    const slowPct = t.lo > 1 ? w.paceZones[t.lo - 2] : 50, fastPct = w.paceZones[t.hi - 1] || 200;
    const fast = paceOf((thr * fastPct) / 100, per), slow = paceOf((thr * slowPct) / 100, per), p = paceOf(lap.v, per);
    return { target: `Z${range(t.lo, t.hi, String)} (${mmss(fast)}–${mmss(slow)}${unit})`, actual: mmss(p) + unit, status: band(p, fast, slow, false) };
  }
  return null;
}

// Each planned work rep paired with the rep your watch recorded, in order.
// Returns { rows: [{ n, plan, target, actual, status: go | under | over | missing }], hit, total, summary } or null.
export function repTargets(pd, laps, w, sport, ath) {
  const plan = plannedWork(pd);
  if (!plan.length || !laps?.length) return null;
  // Pair each planned rep with the next recorded lap of about the same distance or length, in order.
  // Laps that don't look like the planned rep (warm-up, drills, recoveries) are skipped.
  const done = workReps(laps), used = [];
  const like = (l, s) => (s.m ? l.m && Math.abs(l.m - s.m) <= Math.max(20, s.m * 0.15) : s.secs ? Math.abs(l.secs - s.secs) <= Math.max(15, s.secs * 0.2) : false);
  let at = 0;
  for (const s of plan) {
    let j = at;
    while (j < done.length && !like(done[j], s)) j++;
    if (j < done.length) { used.push(done[j]); at = j + 1; } else used.push(null);
  }
  const rows = plan.map((s, i) => {
    const lap = used[i];
    if (!lap) return { n: i + 1, plan: s.text, target: s.text, actual: 'not done', status: 'missing' };
    const c = check(s, lap, w, sport, ath);
    return { n: i + 1, plan: s.text, target: c?.target || s.text, actual: c?.actual || 'no data to compare', status: c?.status || null };
  });
  const checked = rows.filter(r => r.status && r.status !== 'missing');
  const hit = checked.filter(r => r.status === 'go').length;
  const missing = rows.filter(r => r.status === 'missing').length;
  const under = checked.filter(r => r.status === 'under').length, over = checked.filter(r => r.status === 'over').length;
  const summary = checked.length
    ? `${hit} of ${checked.length} reps on target${under ? `, ${under} easier than planned` : ''}${over ? `, ${over} harder than planned` : ''}${missing ? `; ${missing} planned rep${missing > 1 ? 's' : ''} not done` : ''}.`
    : missing === rows.length ? 'None of the planned reps were found in your laps.' : 'Pulse couldn’t compare the reps with their targets (no heart-rate zones, pace or power for them).';
  return { rows, hit, total: checked.length, missing, summary };
}
