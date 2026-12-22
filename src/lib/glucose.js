// Blood sugar (glucose) readings you log, plus any intervals.icu sends. Stored in mmol/L.
// The ranges are general reference ranges for adults without diabetes, to give context only.
// They are not a diagnosis, and anyone with diabetes should follow their own care team's targets.

export const CONTEXTS = [
  ['fasting', 'Fasting (on waking)'],
  ['before-meal', 'Before a meal'],
  ['after-meal', '1–2 h after a meal'],
  ['before-ex', 'Before exercise'],
  ['during-ex', 'During exercise'],
  ['after-ex', 'After exercise'],
  ['bedtime', 'Bedtime'],
  ['other', 'Other'],
];
export const ctxName = k => (CONTEXTS.find(c => c[0] === k) || [, 'Other'])[1];
export const toUnit = (mmol, unit) => (unit === 'mg/dL' ? Math.round(mmol * 18) : Math.round(mmol * 10) / 10);
export const fromUnit = (v, unit) => (unit === 'mg/dL' ? v / 18 : v);
export const fmtG = (mmol, unit) => `${toUnit(mmol, unit)} ${unit}`;

// Upper end of the usual range for each context (mmol/L).
const TOP = { fasting: 5.5, 'before-meal': 5.5, 'after-meal': 7.8 };
// lvl: 'low' (below 3.9), 'ok', 'raised' (above the usual range), 'high' (11.1 or more).
export function classify(mmol, ctx) {
  if (mmol < 3.9) return { lvl: 'low', text: mmol < 3.0 ? 'Very low' : 'Low' };
  if (mmol >= 11.1) return { lvl: 'high', text: 'High' };
  const top = TOP[ctx] ?? 7.8;
  return mmol > top ? { lvl: 'raised', text: 'Above the usual range' } : { lvl: 'ok', text: 'In the usual range' };
}
export const RANGE_TEXT = 'Usual ranges for adults without diabetes: fasting or before meals 3.9–5.5 mmol/L (70–99 mg/dL); 1–2 hours after eating under 7.8 mmol/L (140 mg/dL).';

// All readings: logged ones plus intervals.icu's daily value (when you have no logged reading that day).
export function allReadings(logged, metrics) {
  const list = [...(logged || [])];
  const days = new Set(list.map(r => r.date));
  for (const [d, m] of Object.entries(metrics || {})) if (m.glucose && !days.has(d)) list.push({ id: 'icu-' + d, date: d, t: Date.parse(d + 'T08:00:00'), mmol: m.glucose, ctx: 'other', from: 'intervals.icu' });
  return list.sort((a, b) => b.t - a.t);
}

// Averages and time in range over readings since `from` (a date).
export function glucoseStats(list, from) {
  const xs = list.filter(r => r.date >= from);
  if (!xs.length) return null;
  const avg = a => (a.length ? a.reduce((s, r) => s + r.mmol, 0) / a.length : null);
  const by = Object.fromEntries(CONTEXTS.map(([k]) => [k, xs.filter(r => r.ctx === k)]).filter(([, a]) => a.length).map(([k, a]) => [k, { n: a.length, avg: avg(a) }]));
  const cls = xs.map(r => classify(r.mmol, r.ctx).lvl);
  const pct = l => Math.round((cls.filter(c => c === l).length / cls.length) * 100);
  return { n: xs.length, avg: avg(xs), by, ok: pct('ok'), low: pct('low'), raised: pct('raised') + pct('high'), lows: cls.filter(c => c === 'low').length };
}

// For the coach: a short summary, never the raw list.
export function glucoseLines(logged, metrics, from) {
  const s = glucoseStats(allReadings(logged, metrics), from);
  if (!s) return [];
  return [`BLOOD SUGAR (logged by the athlete, mmol/L, ${s.n} readings since ${from}): average ${s.avg.toFixed(1)}; ` +
    Object.entries(s.by).map(([k, v]) => `${ctxName(k).toLowerCase()} ${v.avg.toFixed(1)} (${v.n})`).join(', ') +
    `; ${s.ok}% in the usual range, ${s.low}% low (under 3.9), ${s.raised}% above it.`];
}
