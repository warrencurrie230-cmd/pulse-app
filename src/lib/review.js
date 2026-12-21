// Session reviews: how a session went against the plan, your recent sessions and your recovery,
// and what to do next. Worked out on the phone; "Ask your coach" sends it to Pulse Coach for a fuller review.
import { addDays, key, parse } from './dates';
import { readiness } from './coach';
import { planDay, sportOf } from './coachplan';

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

// Text to paste into Pulse Coach for a full review.
export function reviewText(w, rv, plan, matched, cmp) {
  const pd = matched !== undefined ? matched : plan ? planDay(plan, w.date) : null;
  const sets = w.sets?.length ? '\nSets: ' + Object.entries(w.sets.reduce((a, x) => ((a[x.ex] = a[x.ex] || []).push(`${x.w}×${x.r}`), a), {})).map(([e, v]) => `${e} ${v.join(' ')}`).join('; ') : '';
  return [
    'Please review this session and tell me what to change next time.',
    '',
    `SESSION ${w.date}: ${w.name} (${[w.min && `${w.min} min`, w.km && `${w.km} km`, w.hr && `avg HR ${w.hr}`, rv.rpe && `felt ${rv.rpe}/10`, w.load && `load ${Math.round(w.load)}`].filter(Boolean).join(', ')})${sets}`,
    pd ? `PLANNED: ${pd.title} (${pd.type}, ${pd.min} min${pd.intensity ? `, ${pd.intensity}` : ''})${pd.target ? ` ${pd.target}` : ''}` : 'PLANNED: nothing (extra session)',
    ...(cmp ? [`PLAN VS ACTUAL (${cmp.score ?? '?'}% match): ` + [...cmp.rows.map(r => `${r.label} planned ${r.plan}, done ${r.actual}`), ...(cmp.lifts || []).map(l => `${l.name} planned ${l.plan}, done ${l.actual}`)].join('; ')] : []),
    'PULSE NOTES: ' + rv.points.map(p => p.text).join(' '),
  ].join('\n');
}
