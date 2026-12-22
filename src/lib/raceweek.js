// Race week: a countdown checklist for the last 7 days before a race, and a race-morning timeline.
import { RACES } from './performance';

// What kind of race it is, for picking the right checks.
const kindOf = R => ({ tri: Object.keys(R.legs).length > 1, bike: !!R.legs.bike, swim: !!R.legs.swim, run: !!R.legs.run });

// Checklist items for `days` days before the race (0 = race day). Each: { id, text }.
export function raceWeekItems(race, days, { weight, longMin } = {}) {
  const R = RACES[race.kind];
  if (!R) return [];
  const k = kindOf(R), long = (longMin ?? 0) >= 90, L = [];
  const add = (id, text, when = true) => { if (when) L.push({ id, text }); };
  if (days >= 5) {
    add('taper', 'Taper: follow your plan’s shorter sessions, with a few short race-pace efforts to stay sharp.');
    add('guide', 'Read the athlete guide: start times, course maps, cut-offs and rules (drafting, helmets, wetsuit temperature).');
    add('nothingnew', 'Nothing new on race day: train once in every piece of race kit and with the race-day food.');
    add('bikecheck', 'Bike check: tyres (no cuts, right pressure), brakes, gears, a clean and lubed chain. Book a service now if it needs one.', k.bike);
  } else if (days >= 3) {
    add('sleep', 'Sleep 8+ hours: the night two days before matters most, as nerves often spoil the last one.');
    add('travel', 'Plan travel and parking, and where registration and transition are.');
    add('t-practice', 'Practise both transitions at home: lay your kit out and run through T1 (swim to bike) and T2 (bike to run).', k.tri);
    add('food', 'Buy your race-day breakfast and the gels or drinks you used in training.');
    add('swimcheck', 'Check the sea or dam temperature and conditions on the Weather screen (Sea swim).', k.swim);
  } else if (days === 2) {
    add('carbs', long && weight ? `Carb load: about ${Math.round(weight * 8)}–${Math.round(weight * 10)} g of carbs today (8–10 g per kg), from familiar foods like rice, pasta, bread and potatoes. Less fibre and fat than usual.` : 'Normal meals with a bit more carbs (rice, pasta, bread, potatoes). No need to carb load for a race this short.');
    add('pack', 'Pack your bag from the kit list (Progress → Race-day plan → Fuelling, race week and kit).');
    add('charge', 'Charge your watch, bike computer and lights. Load the race onto your watch.');
  } else if (days === 1) {
    add('register', k.tri ? 'Registration and race pack; rack your bike in transition if the race asks for it the day before.' : 'Registration and race pack collection.');
    add('shakeout', 'Easy 20–30 minutes with 3–4 short efforts at race pace to wake your legs up.');
    add('number', k.bike ? 'Pin your race number, stick on bike and helmet numbers, tape gels to the bike.' : 'Pin your race number and lay your kit out.');
    add('dinner', 'A simple, familiar dinner early in the evening, and plenty to drink. Early night.');
    add('alarms', 'Set two alarms.');
  } else if (days === 0) {
    add('plan', 'Start steady: follow your pacing in Progress → Race-day plan. The first 10 minutes should feel too easy.');
    add('fuel', long ? 'Fuel early and often: start eating and drinking in the first 20–30 minutes, not when you feel hungry.' : 'Drink to thirst; a gel 15 minutes before the start is plenty for a race this short.');
    add('enjoy', 'Enjoy it. You’ve done the training.');
  }
  return L;
}

// The race-morning timeline. start: "06:30" or null. Each: { at ("4:00" or "3 h before"), text }.
export function raceMorning(race, start) {
  const R = RACES[race.kind];
  if (!R) return [];
  const k = kindOf(R);
  const steps = [
    [180, 'Breakfast: carb-rich and familiar (e.g. oats, toast, banana, honey), plus 500 ml to drink.'],
    [120, k.tri ? 'Arrive. Set up transition: bike in gear for the start, shoes, helmet, gels, number belt.' : 'Arrive, toilet, collect anything you still need.'],
    [60, 'Sip 300–500 ml of drink with electrolytes. Last toilet stop before the queues grow.'],
    [40, k.swim ? 'Wetsuit on (if allowed). Warm up: 10 minutes easy swimming or arm swings, with a few hard strokes.' : 'Warm up: 10–15 minutes easy with 3–4 short efforts at race pace.'],
    [15, 'A gel with a few sips of water. Get to the start and settle your breathing.'],
  ];
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(start || '').trim());
  const fmt = mins => { const t = ((mins % 1440) + 1440) % 1440; return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  return steps.map(([before, text]) => ({ at: m ? fmt(+m[1] * 60 + +m[2] - before) : before >= 60 ? `${before / 60} h before` : `${before} min before`, text }))
    .concat([{ at: m ? fmt(+m[1] * 60 + +m[2]) : 'Start', text: 'Race! Start steady.' }]);
}
