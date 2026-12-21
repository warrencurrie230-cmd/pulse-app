// ACHES AND NIGGLES: a daily 0–10 soreness score per body part.
// Stored as data.niggles = { 'YYYY-MM-DD': { 'Left calf': { pain: 3, note: '' } } }.
// A 0 means "gone" and closes it off.
import { addDays, key, parse } from './dates';

export const PARTS = ['Neck', 'Shoulder', 'Upper back', 'Lower back', 'Elbow', 'Wrist', 'Hip', 'Glute', 'Groin', 'Hamstring', 'Quad', 'Knee', 'IT band', 'Shin', 'Calf', 'Achilles', 'Ankle', 'Foot', 'Other'];
export const SIDES = ['Left', 'Right', 'Both'];
export const partName = (part, side) => (side && side !== 'Both' ? `${side} ${part.toLowerCase()}` : side === 'Both' ? `${part} (both)` : part);

export const painWord = p => (p >= 7 ? 'bad' : p >= 5 ? 'sore' : p >= 3 ? 'niggly' : p > 0 ? 'mild' : 'gone');
export const painColor = (p, C) => (p >= 5 ? C.low : p >= 3 ? C.mid : p > 0 ? C.go : C.line);

// Every part ever logged, with its entries in date order.
function byPart(niggles = {}) {
  const out = {};
  for (const d of Object.keys(niggles).sort()) for (const [part, v] of Object.entries(niggles[d] || {})) {
    if (v && v.pain != null) (out[part] = out[part] || []).push({ date: d, pain: +v.pain, note: v.note || '' });
  }
  return out;
}

// Niggles still open on `day`: the latest score in the last `lookback` days is above 0.
export function currentNiggles(niggles, day, lookback = 14) {
  const from = key(addDays(parse(day), -lookback));
  const out = [];
  for (const [part, list] of Object.entries(byPart(niggles))) {
    const upto = list.filter(x => x.date <= day && x.date >= from);
    if (!upto.length) continue;
    const last = upto[upto.length - 1];
    if (last.pain <= 0) continue;
    const prev = upto.length > 1 ? upto[upto.length - 2] : null;
    // When it started: walk back while scores stay above 0.
    let start = last.date;
    for (let i = upto.length - 1; i >= 0 && upto[i].pain > 0; i--) start = upto[i].date;
    const days = Math.round((parse(day) - parse(start)) / 864e5) + 1;
    out.push({ part, pain: last.pain, date: last.date, note: last.note, since: start, days, trend: !prev || prev.pain <= 0 ? 'new' : last.pain > prev.pain ? 'up' : last.pain < prev.pain ? 'down' : 'same', peak: Math.max(...upto.filter(x => x.date >= start).map(x => x.pain)) });
  }
  return out.sort((a, b) => b.pain - a.pain);
}

// A warning for Today when something needs care.
export function niggleAlert(niggles, day) {
  const cur = currentNiggles(niggles, day, 3);
  const bad = cur.find(n => n.pain >= 5);
  if (bad) return { level: 'low', part: bad.part, pain: bad.pain, text: `${bad.part} ${bad.pain}/10. Don’t train through pain at 5 or more: swap anything that loads it for rest or easy cross-training, and see a physio if it isn’t settling in a few days or you can’t move normally.` };
  const rising = cur.find(n => n.trend === 'up' && n.pain >= 3);
  if (rising) return { level: 'mid', part: rising.part, pain: rising.pain, text: `${rising.part} is getting worse (${rising.pain}/10). Ease off today: shorter, easier, or a different sport that doesn’t hurt it.` };
  const lingering = cur.find(n => n.pain >= 3 && n.days >= 7);
  if (lingering) return { level: 'mid', part: lingering.part, pain: lingering.pain, text: `${lingering.part} has been sore for ${lingering.days} days. Worth getting a physio to look at it.` };
  return null;
}

// Daily scores for the last `days` days, per part that had any score in that window.
export function niggleHistory(niggles, day, days = 21) {
  const dates = Array.from({ length: days }, (_, i) => key(addDays(parse(day), i - days + 1)));
  const out = [];
  for (const [part, list] of Object.entries(byPart(niggles))) {
    const m = Object.fromEntries(list.map(x => [x.date, x.pain]));
    if (!dates.some(d => m[d] > 0)) continue;
    out.push({ part, scores: dates.map(d => (m[d] == null ? null : m[d])), notes: list.filter(x => x.note && dates.includes(x.date)).map(x => `${x.date.slice(5)}: ${x.note}`) });
  }
  return { dates, parts: out };
}

// Lines for the coach export.
export function niggleLines(niggles, from, to) {
  const parts = Object.entries(byPart(niggles)).map(([part, list]) => [part, list.filter(x => x.date >= from && x.date <= to)]).filter(([, l]) => l.some(x => x.pain > 0));
  if (!parts.length) return [];
  const cur = Object.fromEntries(currentNiggles(niggles, to).map(n => [n.part, n]));
  const L = ['', 'ACHES AND NIGGLES (athlete’s own 0–10 pain score; 0 = gone)'];
  for (const [part, list] of parts) {
    const c = cur[part];
    const now = c ? `now ${c.pain}/10 (${c.trend === 'up' ? 'getting worse' : c.trend === 'down' ? 'easing' : c.trend === 'new' ? 'new' : 'steady'}, ${c.days} day${c.days > 1 ? 's' : ''})` : 'now gone';
    const notes = list.filter(x => x.note).map(x => `${x.date.slice(5)} "${x.note}"`);
    L.push(`${part}: ${now}. Scores: ${list.map(x => `${x.date.slice(5)} ${x.pain}`).join(', ')}${notes.length ? `. Notes: ${notes.join('; ')}` : ''}`);
  }
  return L;
}

// Short summary for the weekly report.
export function niggleWeek(niggles, from, to) {
  const out = [];
  for (const [part, list] of Object.entries(byPart(niggles))) {
    const w = list.filter(x => x.date >= from && x.date <= to);
    if (!w.some(x => x.pain > 0)) continue;
    const last = w[w.length - 1];
    out.push({ part, peak: Math.max(...w.map(x => x.pain)), last: last.pain, days: w.filter(x => x.pain > 0).length });
  }
  return out.sort((a, b) => b.peak - a.peak);
}
