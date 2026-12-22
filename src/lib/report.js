// The weekly training report: what you did, how you recovered, and how you ate, for one week (Mon–Sun).
import { addDays, dow, key } from './dates';
import { loadByDay, readiness } from './coach';
import { targets, totals } from './nutrition';
import { compareSession, matchFor, plannedFor } from './compliance';
import { sportOf } from './coachplan';
import { brickRide, isOpenWater } from './bricks';
import { niggleWeek } from './niggles';
import { predictedFinish } from './raceplan';
import { goalText } from './races';
import { RACES, fmtTime, intensitySplit, predictionChanges, raceReadiness } from './performance';

const avg = xs => { const v = xs.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const r1 = x => (x == null ? null : Math.round(x * 10) / 10);

function weekDays(offset) {
  const now = new Date(), mon = addDays(now, -dow(now) + 7 * offset);
  return Array.from({ length: 7 }, (_, i) => key(addDays(mon, i)));
}

function recovery(metrics, days) {
  const v = f => avg(days.map(d => metrics[d]?.[f]));
  return { hrv: v('hrv'), rhr: v('rhr'), sleep: v('sleep'), energy: v('bb'), ready: avg(days.map(d => readiness(metrics, d)?.score)) };
}

// offset 0 = this week, -1 = last week, and so on.
export function weekReport({ metrics, workouts, plan, food = {}, reviews = {}, checkins = [], race = null, niggles = {}, athlete = null }, offset = 0) {
  const days = weekDays(offset), prev = weekDays(offset - 1), t = key(new Date());
  const from = days[0], to = days[6];
  const list = workouts.filter(w => w.date >= from && w.date <= to);
  const loads = loadByDay(workouts);

  // Training
  const byType = {};
  for (const w of list) byType[w.type] = (byType[w.type] || 0) + 1;
  const volume = list.reduce((s, w) => s + (w.sets || []).reduce((a, x) => a + (+x.w || 0) * (+x.r || 0), 0), 0);
  const pr = {}; // exercise -> heaviest new best this week
  const best = {};
  for (const w of workouts) if (w.date < from) for (const x of w.sets || []) best[x.ex] = Math.max(best[x.ex] || 0, +x.w || 0);
  for (const w of [...list].sort((a, b) => a.date.localeCompare(b.date))) for (const x of w.sets || []) {
    if (+x.w > 0 && best[x.ex] != null && +x.w > best[x.ex]) pr[x.ex] = +x.w;
    if (+x.w > (best[x.ex] || 0)) best[x.ex] = +x.w;
  }
  const prs = Object.entries(pr).map(([e, w]) => `${e} ${w} kg`);
  const planned = plan ? plan.days.filter(d => d.date >= from && d.date <= to && d.date <= t && d.type !== 'rest') : [];
  const hit = planned.filter(d => matchFor(d, workouts)).length;

  // Recovery, compared with the week before
  const rec = recovery(metrics, days), before = recovery(metrics, prev);

  // Body weight: last reading this week vs last reading before it
  const wNow = [...days].reverse().map(d => metrics[d]?.weight).find(x => x != null);
  const wPrev = Object.keys(metrics).filter(d => d < from && metrics[d].weight != null).sort().pop();

  // Food
  // Today isn't counted until it's over, so a half-eaten day doesn't skew the averages.
  const fed = days.filter(d => d < t && food[d]?.length);
  const eat = fed.map(d => ({ ...totals(food[d]), tg: targets(plan, d) }));
  const kcal = avg(eat.map(e => e.kcal)), protein = avg(eat.map(e => e.protein));
  const kcalTarget = avg(eat.map(e => e.tg.kcal)), proteinTarget = avg(eat.map(e => e.tg.protein));
  const lowProtein = eat.filter(e => e.protein < e.tg.protein * 0.9).length;

  // How well sessions matched the plan (Pulse's plan-vs-actual score, averaged).
  const scores = list.map(w => { const pd = plan ? plannedFor(plan, w, workouts) : null; return pd ? compareSession(pd, w)?.score : null; }).filter(x => x != null);
  const match = scores.length ? Math.round(avg(scores)) : null;

  // Swim, bike and run: sessions, distance and time.
  const bySport = {};
  for (const w of list) {
    const sp = sportOf(w);
    if (!['Swim', 'Bike', 'Run'].includes(sp)) continue;
    const b = (bySport[sp] = bySport[sp] || { n: 0, km: 0, min: 0 });
    b.n++; b.km += +w.km || 0; b.min += +w.min || 0;
  }

  const bricks = list.filter(w => brickRide(w, workouts)).length;
  const openWater = list.filter(isOpenWater).length;

  // Easy, moderate and hard time, from heart-rate zones (power or pace when there's no heart rate).
  const zsecs = [0, 0, 0, 0, 0];
  for (const w of list) { const z = w.hrZ || w.pwrZ || w.paceZ; if (z) z.forEach((v, i) => { zsecs[Math.min(i, 4)] += +v || 0; }); }
  const zall = zsecs.reduce((a, b) => a + b, 0);
  const split = zall ? { ...intensitySplit({ secs: zsecs, all: zall }), mins: [zsecs[0] + zsecs[1], zsecs[2], zsecs[3] + zsecs[4]].map(x => Math.round(x / 60)) } : null;

  // The coach's reviews of this week's sessions.
  const rated = list.filter(w => reviews[w.id]).sort((a, b) => a.date.localeCompare(b.date)).map(w => ({ id: w.id, date: w.date, name: w.name, ...reviews[w.id] }));

  // The coach's weekly analysis: the check-in done in this week (a Monday check-in counts for the week before).
  const coach = checkins.filter(c => { const d = new Date(c.t), k = key(addDays(d, dow(d) === 0 ? -1 : 0)); return k >= from && k <= to; }).sort((a, b) => b.t - a.t)[0] || null;

  // Predicted race times at the end of this week (or today) against the end of the week before.
  const end = to < t ? to : t;
  const preds = predictionChanges(metrics, workouts, end, key(addDays(new Date(from + 'T12:00'), -1)), race);
  // Race readiness, for this week only (it's worked out for today).
  const rr = offset === 0 && race && RACES[race.kind] && race.date >= t ? raceReadiness(race, metrics, workouts, plan) : null;
  // Your race goal: predicted finish at the end of this week against the week before.
  const gt = race?.goal?.time && race.date >= t ? race.goal.time : null;
  const goal = gt ? { time: gt, text: goalText(race.goal), now: predictedFinish(race, metrics, workouts, athlete, end), before: predictedFinish(race, metrics, workouts, athlete, key(addDays(new Date(from + 'T12:00'), -1))) } : null;

  // Plain-English highlights
  const notes = [];
  if (planned.length) notes.push(`${hit} of ${planned.length} planned sessions done${hit === planned.length ? '. Spot on.' : '.'}`);
  if (match != null) notes.push(`Sessions matched the plan ${match}% on average${match >= 90 ? ': well executed.' : match >= 75 ? '.' : ': check the sessions marked ~ or ✗ on Train.'}`);
  if (split && split.easy < 70 && list.some(w => ['Swim', 'Bike', 'Run'].includes(sportOf(w)))) notes.push(`Only ${split.easy}% of your cardio time was easy (about 80% is typical). Keep easy days easy.`);
  const faster = preds.filter(x => x.before && x.before - x.now >= x.now * 0.005);
  if (faster.length) notes.push(`Predicted ${faster.map(x => `${x.label} ${x.sport.toLowerCase()}`).join(', ')} ${faster.length > 1 ? 'are' : 'is'} quicker than last week: ${faster.map(x => fmtTime(x.now)).join(', ')}.`);
  if (prs.length) notes.push(`New best${prs.length > 1 ? 's' : ''}: ${prs.slice(0, 4).join(', ')}.`);
  if (rec.hrv != null && before.hrv != null && Math.abs(rec.hrv - before.hrv) >= 3) notes.push(`HRV ${rec.hrv > before.hrv ? 'up' : 'down'} ${Math.round(Math.abs(rec.hrv - before.hrv))} ms on the week before${rec.hrv > before.hrv ? ': recovering well.' : ': watch your sleep and stress.'}`);
  if (rec.sleep != null && rec.sleep < 7) notes.push(`Sleep averaged ${r1(rec.sleep)} h. Aim for 7–9 h to recover and keep hunger in check.`);
  if (fed.length && lowProtein) notes.push(`Protein under target on ${lowProtein} of ${fed.length} logged days.`);
  if (fed.length && kcal != null && kcalTarget && Math.abs(kcal - kcalTarget) > kcalTarget * 0.1) notes.push(`Calories averaged ${Math.round(kcal)}, ${kcal > kcalTarget ? 'above' : 'below'} your ${Math.round(kcalTarget)} target.`);
  if (wNow != null && wPrev) { const dw = r1(wNow - metrics[wPrev].weight); notes.push(`Weight ${r1(wNow)} kg (${dw === 0 ? 'no change' : `${dw > 0 ? '+' : ''}${dw} kg`} on the week before).`); }
  const aches = niggleWeek(niggles, from, to);
  for (const a of aches.slice(0, 3)) notes.push(`${a.part}: sore on ${a.days} day${a.days > 1 ? 's' : ''}, worst ${a.peak}/10, ${a.last === 0 ? 'now gone' : `last ${a.last}/10`}${a.peak >= 5 ? '. Ease off anything that hurts it, and see a physio if it isn’t settling.' : '.'}`);
  if (!list.length && offset <= 0) notes.push(offset === 0 ? 'No sessions yet this week.' : 'No sessions this week.');

  return {
    from, to, sessions: list.length, daysTrained: new Set(list.map(w => w.date)).size, minutes: Math.round(list.reduce((s, w) => s + (+w.min || 0), 0)),
    load: Math.round(days.reduce((s, d) => s + (loads[d] || 0), 0)), volume: Math.round(volume), byType, prs, planned: planned.length, hit,
    rec, before, weight: wNow ?? null,
    food: { days: fed.length, kcal: kcal && Math.round(kcal), protein: protein && Math.round(protein), kcalTarget: kcalTarget && Math.round(kcalTarget), proteinTarget: proteinTarget && Math.round(proteinTarget) },
    notes, match, bySport, split, rated, coach, preds, rr, race, goal, bricks, openWater, aches,
  };
}
