import { moveLines } from './calendar';
// Session reviews: how a session went against the plan, your recent sessions and your recovery,
// and what to do next. Worked out on the phone; "Ask your coach" sends it to Pulse Coach for a fuller review.
import { lapsText, techParts } from './laps';
import { addDays, key, parse } from './dates';
import { baseline, readiness } from './coach';
import { planDay, sportOf } from './coachplan';
import { currentNiggles } from './niggles';
import { wDist } from './distance';

const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const pct = (a, b) => Math.round((a / b - 1) * 100);
const pace = (min, km) => { const p = min / km; return `${Math.floor(p)}:${String(Math.round((p % 1) * 60)).padStart(2, '0')} /km`; };
const PLAN_SPORT = { run: 'Run', bike: 'Bike', swim: 'Swim', strength: 'Strength', mobility: 'Mobility' };

// w: the session. Returns { title, points: [{ kind: good|warn|info, text }], next }.
export function reviewSession(w, { plan, metrics, workouts, feel, pd: matched }) {
  const points = [], add = (kind, text) => points.push({ kind, text });
  const sport = sportOf(w);
  const f = feel?.[w.id] || {};
  const rpe = f.rpe ?? w.rpe;

  // 1. Against the plan.
  // The planned session this one was matched to (see compliance.js), or null if it was extra.
  const pd = matched !== undefined ? matched : plan ? planDay(plan, w.date) : null;
  if (pd && pd.type !== 'rest') {
    const same = PLAN_SPORT[pd.type] === sport || pd.type === 'sport';
    if (!same) add('info', `Planned was ${pd.title} (${pd.type}); you did ${sport.toLowerCase()} instead.`);
    else if (pd.min && w.min) {
      const r = w.min / pd.min;
      if (r < 0.75) add('warn', `${w.min} of the planned ${pd.min} min. That's fine now and then; don't try to make it up later.`);
      else if (r > 1.25) add('warn', `${w.min} min against ${pd.min} planned. Extra time adds fatigue, so keep the next easy day easy.`);
      else add('good', `Done as planned: ${w.min} of ${pd.min} min${pd.intensity ? ` (${pd.intensity})` : ''}.`);
    }
    if (rpe && /easy|recovery|zone ?[12]\b|z[12]\b/i.test(pd.intensity) && rpe >= 7) add('warn', `This was meant to be easy but felt ${rpe}/10. Easy days build fitness only if they stay easy: slow down next time.`);
    if (rpe && /hard|threshold|interval|vo2|zone ?[45]|z[45]/i.test(pd.intensity) && rpe <= 4) add('info', `A hard session that felt only ${rpe}/10: you may be ready for a bit more next time.`);
  } else if (plan && planDay(plan, w.date)?.type === 'rest') add('info', 'This was planned as a rest day. One extra session is fine; make sure you still get rest days in.');
  else if (matched === null && plan && planDay(plan, w.date)) add('info', 'An extra session on top of the one planned today.');
  else if (pd?.type === 'rest') add('info', 'This was planned as a rest day. One extra session is fine; make sure you still get rest days in.');
  else if (plan) add('info', 'Not in your plan: counted as extra training.');

  // 2. Against your recent sessions of the same sport (last 8 weeks).
  const from = key(addDays(parse(w.date), -56));
  const prev = workouts.filter(x => x.id !== w.id && x.date >= from && x.date <= w.date && sportOf(x) === sport);
  if (w.sets?.length) {
    const vol = w.sets.reduce((s, x) => s + (+x.w || 0) * (+x.r || 0), 0);
    const last = prev.find(x => x.name === w.name && x.sets?.length);
    if (last) {
      const lv = last.sets.reduce((s, x) => s + (+x.w || 0) * (+x.r || 0), 0);
      if (lv && vol) add(vol >= lv ? 'good' : 'info', `${Math.round(vol).toLocaleString()} kg lifted: ${vol >= lv ? 'up' : 'down'} ${Math.abs(pct(vol, lv))}% on last time.`);
    }
    const bests = [];
    for (const ex of [...new Set(w.sets.map(x => x.ex))]) {
      const top = Math.max(...w.sets.filter(x => x.ex === ex).map(x => +x.w || 0));
      const before = Math.max(0, ...prev.flatMap(x => (x.sets || []).filter(s => s.ex === ex).map(s => +s.w || 0)));
      if (top > 0 && before > 0 && top > before) bests.push(`${ex} ${top} kg`);
    }
    if (bests.length) add('good', `New best${bests.length > 1 ? 's' : ''}: ${bests.join(', ')}.`);
  } else if (prev.length >= 2) {
    const withKm = prev.filter(x => x.km && x.min);
    if (w.km && w.min && withKm.length >= 2 && (sport === 'Run' || sport === 'Bike' || sport === 'Swim')) {
      const sp = w.km / w.min, base = avg(withKm.map(x => x.km / x.min)), d = pct(sp, base);
      const speedTxt = sport === 'Bike' ? `${Math.round(sp * 600) / 10} km/h` : sport === 'Swim' ? pace(w.min, w.km * 10).replace('/km', '/100 m') : pace(w.min, w.km);
      if (Math.abs(d) >= 3) add(d > 0 ? 'good' : 'info', `${speedTxt}: ${Math.abs(d)}% ${d > 0 ? 'faster' : 'slower'} than your average ${sport.toLowerCase()} lately.`);
      else add('info', `${speedTxt}: about your usual.`);
      // Aerobic efficiency: speed for each heartbeat. Rising means fitter.
      const hrs = withKm.filter(x => x.hr);
      if (w.hr && hrs.length >= 2) {
        const e = sp / w.hr, eb = avg(hrs.map(x => x.km / x.min / x.hr)), de = pct(e, eb);
        if (de >= 4) add('good', `Faster for the same heart rate than usual (${de}% better): your aerobic fitness is improving.`);
        else if (de <= -6) add('warn', `Slower for the same heart rate than usual. Heat, wind, hills or tiredness can all do this; watch for it repeating.`);
      }
    }
    const loads = prev.map(x => x.load).filter(Boolean);
    if (w.load && loads.length >= 2) {
      const d = pct(w.load, avg(loads));
      if (d >= 40) add('info', `A big one: load ${Math.round(w.load)}, ${d}% above your usual ${sport.toLowerCase()}.`);
    }
  }

  // 3. Recovery that morning.
  const r = metrics ? readiness(metrics, w.date) : null;
  if (r && r.lvl === 'low' && (rpe >= 7 || (w.load && w.load > 80))) add('warn', `You trained hard on a low-recovery morning (readiness ${r.score}). Back off tomorrow if it's still low.`);
  else if (r && r.lvl === 'go') add('info', `Readiness was ${r.score} that morning: a good day for it.`);

  if (f.note) add('info', `Your note: “${f.note}”`);

  // What next.
  const nextDay = plan ? planDay(plan, key(addDays(parse(w.date), 1))) : null;
  const hard = rpe >= 8 || points.some(p => p.text.startsWith('A big one'));
  let next = hard ? 'Hard session: aim for protein within a couple of hours, plenty of fluid, and a good night’s sleep.' : 'Refuel with a normal meal and some protein.';
  if (nextDay) next += nextDay.type === 'rest' ? ' Tomorrow is a rest day.' : ` Tomorrow: ${nextDay.title}${nextDay.intensity ? ` (${nextDay.intensity})` : ''}. Check your readiness in the morning before you start.`;

  const title = points.some(p => p.kind === 'warn') ? 'Good work, a couple of things to watch' : points.some(p => p.kind === 'good') ? 'Nice session' : 'Session done';
  return { title, points, next, rpe };
}

// Everything Pulse Coach needs to analyse one session, as text to paste into its Session review tab.
// The first line identifies the session so the review can be pasted back onto it.
export function sessionText(w, { plan, metrics, workouts, feel, pd, cmp, laps, reps, drift, brick, openWater, niggles, conditions, moves = [] }) {
  const L = [`PULSE SESSION id=${w.id} date=${w.date}`];
  const sport = sportOf(w), f = feel?.[w.id] || {};
  const mmss = mins => { const t = Math.round(mins * 60); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const pace = w.km && w.min ? (sport === 'Bike' ? `${Math.round((w.km / w.min) * 600) / 10} km/h` : sport === 'Swim' ? `${mmss(w.min / (w.km * 10))} /100 m` : `${mmss(w.min / w.km)} /km`) : null;
  L.push(`Session: ${w.name} (${w.sport && w.sport.toLowerCase() !== String(sport).toLowerCase() ? `${sport}, ${w.sport}` : sport})`);
  L.push('Numbers: ' + [w.min && `${w.min} min`, w.km && wDist(w), pace, w.elev && `${Math.round(w.elev)} m climbing`, w.hr && `avg HR ${w.hr}`, w.maxHr && `max HR ${w.maxHr}`,
    w.watts && `avg ${Math.round(w.watts)} W`, w.np && `normalised ${Math.round(w.np)} W`, w.ifac && `intensity factor ${(w.ifac > 3 ? w.ifac / 100 : w.ifac).toFixed(2)}`, w.ftp && `FTP ${w.ftp} W`, w.load && `training load ${Math.round(w.load)}`, ...techParts(w, sport)].filter(Boolean).join(', '));
  if (brick) L.push(`BRICK RUN: straight off a ${brick.ride.min} min ride${brick.slower != null ? `; ${brick.slower}% slower than fresh-legs pace for this distance` : ''}.`);
  if (openWater) L.push('OPEN-WATER SWIM (not pool).');
  if (conditions) L.push(conditions);
  if (w.parts?.length) L.push('Includes, recorded separately on the watch: ' + w.parts.map(p => `${p.name} ${p.min ?? '?'} min${p.km ? ` ${wDist(p)}` : ''}`).join('; ') + ' (time included above).');
  if (w.exNotes && Object.keys(w.exNotes).length) L.push('Athlete’s comments on exercises: ' + Object.entries(w.exNotes).map(([e, t]) => `${e}: "${t}"`).join('; '));
  if (w.sets?.length) L.push('Sets done: ' + Object.entries(w.sets.reduce((a, x) => ((a[x.ex] = a[x.ex] || []).push(`${x.w} kg × ${x.r}`), a), {})).map(([e, v]) => `${e}: ${v.join(', ')}`).join('; '));
  const rpe = f.rpe ?? w.rpe;
  L.push(`How it felt: ${rpe ? `${rpe}/10` : 'not rated'}${f.note ? `. Athlete's note: "${f.note}"` : ''}${w.note ? `. Log note: "${w.note}"` : ''}`);
  // The plan.
  if (pd) {
    const mv = [...moves].reverse().find(m => m.to === pd.date && m.title === pd.title);
    L.push('', `PLANNED: ${pd.title} (${pd.type}, ${pd.min} min${pd.intensity ? `, ${pd.intensity}` : ''})${pd.target ? `. ${pd.target}` : ''}`);
    L.push(`Planned for ${pd.date}${mv ? `: the athlete MOVED it here from ${mv.from} in Pulse, so this is the right day for it` : ''}.`);
    if (pd.steps) L.push('Planned steps:', pd.steps);
    if (pd.items?.length) L.push('Planned exercises: ' + pd.items.map(i => `${i.name} ${i.sets}×${i.reps}${i.weight ? ` @ ${i.weight} kg` : ''}`).join('; '));
  } else L.push('', plan ? 'PLANNED: nothing matched (an extra session or a swap)' : 'PLANNED: no plan in Pulse');
  if (cmp) {
    L.push(`PLAN VS ACTUAL (Pulse's comparison): ${cmp.score ?? '?'}% match. ` + cmp.rows.map(r => `${r.label}: planned ${r.plan}, done ${r.actual}`).join('; ') + '.');
    if (cmp.lifts) L.push('Exercises: ' + cmp.lifts.map(l => `${l.name}: planned ${l.plan}, done ${l.actual}`).join('; '));
  }
  // Zones.
  const zl = (label, secs, lim, unit) => {
    if (!secs) return;
    const all = secs.reduce((a, b) => a + b, 0) || 1;
    L.push(`Time in ${label} zones: ` + secs.map((s, i) => `Z${i + 1}${lim?.[i] && lim[i] < 900 ? ` (to ${lim[i]}${unit})` : ''} ${Math.round(s / 60)} min (${Math.round((s / all) * 100)}%)`).join(', '));
  };
  L.push('');
  zl('heart-rate', w.hrZ, w.hrZones, ' bpm');
  zl('power', w.pwrZ, w.pwrZones, '% FTP');
  zl('pace', w.paceZ, w.paceZones, '% threshold');
  if (!w.hrZ && !w.pwrZ && !w.paceZ) L.push('No zone data for this session.');
  const lt = lapsText(laps, sport);
  L.push('', lt || 'REPS AND LAPS: none available for this session.');
  if (reps) L.push(`REPS AGAINST THEIR TARGETS (Pulse's check): ${reps.summary}`, ...reps.rows.map(r => `${r.n}. target ${r.target}: ${r.actual}${r.status ? ` (${{ go: 'on target', under: 'easier than planned', over: 'harder than planned', missing: 'not done' }[r.status]})` : ''}`));
  if (drift) L.push(`HEART-RATE DRIFT (aerobic decoupling, HR vs ${drift.basis}, first vs second half after warm-up): ${drift.pct}%`);
  // Recovery that morning.
  const m = metrics?.[w.date] || {}, r = metrics ? readiness(metrics, w.date) : null;
  const base = (k, u) => { const b = baseline(metrics || {}, k, w.date); return m[k] != null ? `${m[k]}${u}${b ? ` (normal ${Math.round(b * 10) / 10})` : ''}` : null; };
  L.push('', 'RECOVERY THAT MORNING: ' + ([r && `readiness ${r.score}/100`, base('hrv', ' ms HRV'), base('rhr', ' bpm resting HR'), base('sleep', ' h sleep'), m.bb != null && `energy ${m.bb}/100`].filter(Boolean).join(', ') || 'no data'));
  const sore = niggles ? currentNiggles(niggles, w.date, 7) : [];
  if (sore.length) L.push('ACHES AND NIGGLES THAT DAY (0-10 pain): ' + sore.map(n => `${n.part} ${n.pain}/10${n.note ? ` ("${n.note}")` : ''}, ${n.days} day${n.days > 1 ? 's' : ''}`).join('; '));
  // Recent load and form.
  const k7 = key(addDays(parse(w.date), -7));
  const week = workouts.filter(x => x.date > k7 && x.date < w.date);
  L.push(`LAST 7 DAYS BEFORE: ${week.length} sessions, ${Math.round(week.reduce((a, x) => a + (x.min || 0), 0) / 6) / 10} h, load ${Math.round(week.reduce((a, x) => a + (x.load || 0), 0))}` +
    (m.ctl != null ? `. Fitness ${Math.round(m.ctl)}, fatigue ${Math.round(m.atl)}, form ${Math.round(m.ctl - m.atl)}` : ''));
  // Same sport recently, for comparison.
  const same = workouts.filter(x => x.id !== w.id && x.date < w.date && x.date >= key(addDays(parse(w.date), -42)) && sportOf(x) === sport).slice(0, 5);
  if (same.length) L.push('Recent ' + sport.toLowerCase() + ' sessions: ' + same.map(x => `${x.date} ${x.name} ${[x.min && x.min + ' min', x.km && x.km + ' km', x.hr && 'HR ' + x.hr, x.np && 'NP ' + Math.round(x.np) + ' W', x.load && 'load ' + Math.round(x.load)].filter(Boolean).join(' ')}`).join('; '));
  // What's next.
  if (plan) {
    const next = plan.days.filter(d => d.date > w.date).slice(0, 3);
    if (next.length) L.push('NEXT PLANNED: ' + next.map(d => `${d.date} ${d.title}${d.type !== 'rest' ? ` (${d.min} min${d.intensity ? ', ' + d.intensity : ''})` : ''}`).join('; '));
  }
  L.push(...moveLines(moves));
  return L.join('\n');
}

// A review copied back from Pulse Coach ("Copy review for Pulse"). Returns null if the text isn't one.
export function readCoachReview(text) {
  let o;
  try { const s = String(text || ''); o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch { return null; }
  if (!o || o.pulseReview !== 1 || !o.headline) return null;
  const str = v => String(v || '').slice(0, 2000), list = v => (Array.isArray(v) ? v.map(String).slice(0, 6) : []);
  return { id: str(o.pulseId || o.id), date: str(o.date), title: str(o.title), headline: str(o.headline), rating: Math.max(1, Math.min(5, Math.round(+o.rating || 3))), summary: str(o.summary),
    breakdown: list(o.breakdown).slice(0, 6), execution: str(o.execution), intensity: str(o.intensity), recovery: str(o.recovery), wentWell: list(o.wentWell), toImprove: list(o.toImprove), fuelling: str(o.fuelling), next: str(o.next), planChange: /^(none|n\/a|no( change)?s?( needed)?\.?)$/i.test(str(o.planChange)) ? '' : str(o.planChange), t: Date.now() };
}
