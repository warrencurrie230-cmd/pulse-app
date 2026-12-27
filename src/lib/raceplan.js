// Race-day plan: pacing for each leg, fuelling, race week and kit, from your predictions, FTP and weight.
// Rules of thumb used by coaches; your Pulse Coach can tailor them (Ask your coach for a full race plan).
import { RACES, basisOf, bestOf, fmtTime, predictAt } from './performance';
import { sportOf } from './coachplan';

const mmss = t => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// How hard to ride, as a share of FTP, by ride length and whether you run afterwards.
function bikeIF(km, tri) {
  if (tri) return km >= 150 ? [0.65, 0.72] : km >= 80 ? [0.72, 0.78] : km >= 35 ? [0.8, 0.85] : [0.85, 0.9];
  return km >= 100 ? [0.75, 0.8] : km >= 50 ? [0.85, 0.9] : km >= 35 ? [0.88, 0.95] : [0.95, 1.0];
}
// Pace targets for one leg: [{ seg, pace, at }] where at is the time into the leg (minutes) at the end of the segment.
const dist = km => (km < 1 ? `${Math.round(km * 1000)} m` : `${Math.round(km * 10) / 10} km`);
function swimTargets(km, time) {
  const per100 = (time * 60) / (km * 10), cut = [1, 2, 3].map(i => km * i / 3);
  return cut.map((c, i) => ({ seg: `${dist(i ? cut[i - 1] : 0).replace(/^0 m$/, 'Start')} – ${dist(c)}`, pace: `${mmss(per100)} /100 m`, at: time * c / km }));
}
function bikeTargets(km, time, watts) {
  const n = 4, sp = km / (time / 60);
  return Array.from({ length: n }, (_, i) => ({ seg: `${dist(km * i / n).replace(/^0 m$/, 'Start')} – ${dist(km * (i + 1) / n)}`, pace: `${sp.toFixed(1)} km/h${watts ? ` · ${watts}` : ''}`, at: time * (i + 1) / n }));
}
// Run: start at the easy end, settle into the middle, finish at the faster end; the three add up to the predicted time.
function runTargets(km, time, slow, fast) {
  const first = Math.min(2, Math.round(km * 0.2 * 10) / 10), last = first, mid = km - first - last;
  const midPace = (time - first * slow - last * fast) / mid;
  const p = m => `${mmss(m * 60)} /km`;
  return [
    { seg: `Start – ${dist(first)}`, pace: p(slow), at: first * slow },
    { seg: `${dist(first)} – ${dist(first + mid)}`, pace: p(midPace), at: first * slow + mid * midPace },
    { seg: `${dist(first + mid)} – ${dist(km)}`, pace: p(fast), at: time },
  ];
}

// How much slower the run is off the bike than fresh, by race.
const offBike = km => (km >= 40 ? [0.1, 0.15] : km >= 20 ? [0.05, 0.08] : [0.03, 0.05]);

export function racePlan(race, metrics, workouts, athlete, asOf) {
  const R = RACES[race?.kind];
  if (!R) return null;
  const tri = Object.keys(R.legs).length > 1;
  const ftp = athlete?.bike?.ftp || workouts.find(w => sportOf(w) === 'Bike' && (w.eftp || w.ftp))?.eftp || workouts.find(w => w.ftp)?.ftp || null;
  const weight = (() => { const k = Object.keys(metrics).filter(d => metrics[d].weight != null).sort().pop(); return k ? metrics[k].weight : null; })();
  const legs = [];
  let total = 0;
  if (R.legs.swim) {
    const km = R.legs.swim, pr = predictAt(metrics, workouts, 'Swim', km, asOf ?? undefined), t = bestOf(pr);
    const time = t ? t * (tri ? 1.03 : 1) : null; if (time) total += time;
    legs.push({ sport: 'Swim', km, time, basis: basisOf(pr), targets: time ? swimTargets(km, time) : null, lines: [
      time ? `Aim for about ${mmss((time * 60) / (km * 10))} /100 m${tri ? ' (a touch easier than flat out, to save your legs and arms for the bike)' : ''}.` : 'Swim at a pace you could hold for the whole distance; ease into it for the first 200 m.',
      'Start wide or at the back if crowds bother you, and sight every 6–8 strokes in open water.',
      tri ? 'Kick a little harder for the last 100 m to wake your legs up for the bike.' : 'Build the pace in the second half if you feel good.',
    ] });
  }
  if (R.legs.bike) {
    const km = R.legs.bike, [a, b] = bikeIF(km, tri), pr = predictAt(metrics, workouts, 'Bike', km, asOf ?? undefined), t = bestOf(pr);
    const time = t ? t * (tri ? 1.04 : 1) : null; if (time) total += time;
    legs.push({ sport: 'Bike', km, time, basis: basisOf(pr), targets: time ? bikeTargets(km, time, ftp ? `${Math.round(ftp * a)}–${Math.round(ftp * b)} W` : null) : null, lines: [
      ftp ? `Hold ${Math.round(ftp * a)}–${Math.round(ftp * b)} W on average (${Math.round(a * 100)}–${Math.round(b * 100)}% of your ${ftp} W FTP).` : `Ride at ${a >= 0.85 ? 'zone 3–4' : 'zone 2–3'} heart rate. Pulse can give watts once intervals.icu has your FTP.`,
      'Keep surges on hills under about 110% of that target; spin a lighter gear rather than grinding.',
      tri ? 'Ease off slightly in the last 5 km and spin a higher cadence to get ready to run.' : 'Save something for the last quarter, then empty the tank.',
    ] });
  }
  if (R.legs.run) {
    const km = R.legs.run, pr = predictAt(metrics, workouts, 'Run', km, asOf ?? undefined), fresh = bestOf(pr);
    const [s1, s2] = tri ? offBike(km) : [0, 0];
    const time = fresh ? fresh * (1 + (s1 + s2) / 2) : null; if (time) total += time;
    const pace = m => mmss((m * 60) / km);
    // per-km minutes: easy start (slow end of the off-the-bike range, or 5 s slower than target), faster finish
    const tgt = time ? time / km : null, slow = tgt && (tri ? (fresh * (1 + s2)) / km : tgt + 5 / 60), fast = tgt && (tri ? (fresh * (1 + s1)) / km : Math.max(tgt - 5 / 60, tgt * 0.98));
    legs.push({ sport: 'Run', km, time, basis: basisOf(pr), targets: time && km >= 3 ? runTargets(km, time, Math.max(slow, tgt), Math.min(fast, tgt)) : null, lines: [
      fresh ? (tri ? `Your fresh-legs pace is about ${pace(fresh)} /km. Off the bike, aim for ${pace(fresh * (1 + s1))}–${pace(fresh * (1 + s2))} /km.` : `Aim for about ${pace(fresh)} /km.`) : 'Run at a pace that feels controlled for the first half.',
      tri ? 'Your legs will feel heavy for the first 1–2 km: shorten your stride and keep your cadence up rather than chasing pace.' : 'Start the first kilometre 5–10 seconds slower than target, then settle in.',
      km >= 20 ? 'Walk the aid stations if it helps you drink and take a gel properly.' : 'Push the last quarter if you feel good.',
    ] });
  }
  if (tri) total += km2transition(R.legs.bike);

  // Fuelling, by expected time.
  const hrs = total / 60;
  const carbs = hrs < 1.25 ? [0, 30] : hrs < 2.5 ? [30, 60] : [60, 90];
  const fuel = [
    `Breakfast 2–3 hours before: ${weight ? `about ${Math.round(weight * 1)}–${Math.round(weight * 2)} g of carbs` : '1–2 g of carbs per kg of body weight'}, low in fibre and fat, something you’ve eaten before hard training.`,
    hrs < 1.25 ? 'During: water is enough for most people; a gel or sports drink is optional.' : `During: ${carbs[0]}–${carbs[1]} g of carbs an hour${tri ? ', taken mostly on the bike' : ''} (a gel is about 25 g, a 500 ml sports drink about 30 g). Start within the first 20–30 minutes and keep it steady.`,
    `Fluid: about 400–800 ml an hour, more in heat; ${hrs >= 2 ? 'add electrolytes (about 300–600 mg sodium an hour) on hot days or if you sweat salty.' : 'electrolytes help on hot days.'}`,
    'Practise exactly this fuelling in your long training sessions: never try anything new on race day.',
    'Check every gel, bar and drink against your allergies and intolerances.',
  ];
  if (hrs >= 2.5) fuel.unshift(`Carb loading: for the 1–2 days before, eat about ${weight ? `${Math.round(weight * 8)}–${Math.round(weight * 10)} g` : '8–10 g per kg'} of carbs a day and cut back on fibre.`);

  const week = [
    '7 days out: cut training volume by 40–60%, but keep a few short, sharp efforts at race pace.',
    '3–4 days out: one short session with race-pace efforts; everything else easy.',
    '2 days out: rest or a very easy 20–30 minutes.',
    '1 day out: a short "opener" (15–20 min easy with 3–4 × 30 s at race pace). Lay out your kit, check your bike, sleep early.',
    'Race morning: wake 3 hours before the start, eat breakfast, arrive in time to set up and warm up for 10–15 minutes.',
  ];
  const kit = tri
    ? ['Wetsuit (check if wetsuits are allowed), goggles ×2, swim cap', 'Bike checked: tyres, brakes, gears, bottles, spare tube and tools', 'Helmet, cycling shoes, sunglasses', 'Race belt with number, running shoes with elastic laces, cap', 'Gels, bars, drinks for the whole race (plus spares)', 'Towel for transition, sun cream, anti-chafe']
    : R.legs.run ? ['Race shoes you’ve run in, race number and pins or belt', 'Watch charged with the race pace set', 'Gels and drinks you’ve tested', 'Anti-chafe, cap or sunglasses, warm layer for the start']
    : R.legs.bike ? ['Bike checked: tyres, brakes, gears', 'Bottles, spare tube, pump or CO2, tools', 'Helmet, shoes, sunglasses, layers for the weather', 'Gels, bars and drinks for the ride']
    : ['Wetsuit if allowed and the water is cool, goggles ×2 (clear and tinted)', 'Swim cap (often given), anti-chafe for the neck', 'Warm clothes for after, something to drink'];
  return { R, tri, ftp, legs, total: total || null, complete: legs.every(l => l.time), fuel, week, kit };
}

const km2transition = bikeKm => (bikeKm >= 150 ? 15 : bikeKm >= 80 ? 8 : 5); // minutes for both transitions

// Fuelling for a training session, from its planned length and type. Null for short or non-endurance sessions.
export function sessionFuel(d) {
  if (!d || !['run', 'bike', 'swim'].includes(d.type) || !(d.min >= 75)) return null;
  const hrs = d.min / 60, carbs = hrs < 2.5 ? '30–60' : '60–90';
  return `Fuel: ${carbs} g carbs an hour from the first 30 minutes, and about 500–750 ml of fluid an hour${hrs >= 2 ? ' with electrolytes' : ''}. Good practice for race day.`;
}

// Text for asking the coach to write a full race plan.
export function racePlanRequest(race, plan) {
  if (!plan) return '';
  const L = [`RACE PLAN REQUEST: ${race.name ? race.name + ', ' : ''}${plan.R.label} on ${race.date}.`];
  for (const l of plan.legs) L.push(`${l.sport} ${l.km} km: predicted ${l.time ? fmtTime(l.time) : 'unknown'}. Pulse suggests: ${l.lines[0]}`);
  if (plan.ftp) L.push(`FTP ${plan.ftp} W.`);
  L.push('Please write my full race plan: pacing for each leg (and transitions), a fuelling plan by the hour with products that fit my allergies and diet, race week training and food, and anything I should practise in training before then.');
  return L.join('\n');
}

// Predicted finish (all legs, transitions included) as it stood on a date. Null if a leg has no prediction.
export function predictedFinish(race, metrics, workouts, athlete, asOf) {
  const p = racePlan(race, metrics, workouts, athlete, asOf);
  return p?.complete && p.total ? p.total : null;
}
// Week by week for the last `weeks` weeks: [{ k (date), t (minutes) }], oldest first.
export function goalHistory(race, metrics, workouts, athlete, weeks = 12) {
  const out = [], now = new Date();
  for (let i = weeks; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i * 7);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = predictedFinish(race, metrics, workouts, athlete, k);
    if (t) out.push({ k, t });
  }
  return out;
}
