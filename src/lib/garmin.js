// GARMIN CONNECT, through your own Cloudflare go-between (Garmin doesn't accept calls from web pages).
// The connection is one line: the go-between's address, then # and the access code. It's saved like the
// intervals.icu key, on this device only. Pulse only reads from Garmin.
const n = v => (v == null || v === '' || isNaN(+v) ? null : +v);
const r1 = v => (v == null ? null : Math.round(v * 10) / 10);
const hrs = s => (n(s) == null ? null : r1(s / 3600));

// "https://pulse-garmin.x.workers.dev#code" → { url, code }
export function readConnection(text) {
  const t = String(text || '').trim();
  const m = t.match(/^(https:\/\/[a-z0-9.-]+\.workers\.dev)\/?#(\S+)$/i);
  if (!m) throw new Error('That doesn’t look right. Paste the whole line: it starts with https:// and has a # before the code.');
  return { url: m[1], code: m[2] };
}

async function call(path, g) {
  let res;
  try { res = await fetch(g.url + path, { headers: { 'X-Pulse-Code': g.code } }); }
  catch { throw new Error('Couldn’t reach your Garmin go-between. Check your internet connection.'); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || `Garmin go-between error ${res.status}`);
  return body;
}

export const garminStatus = g => call('/status', g);

// Garmin's labels → plain words.
const HRV_STATUS = { BALANCED: 'Balanced', UNBALANCED: 'Unbalanced', LOW: 'Low', POOR: 'Poor', NONE: null };
const QUAL = { EXCELLENT: 'Excellent', GOOD: 'Good', FAIR: 'Fair', POOR: 'Poor' };

// One day of Garmin data → the fields Pulse uses (same names as intervals.icu where they overlap).
export function mapGarminDay(day, sleep, hrv) {
  const bb = day?.bodyBattery || {}, st = day?.stress || {}, hr = day?.heartRate || {}, sc = sleep?.sleepScores || {};
  const out = {
    // Body Battery: the highest it reached that day is what you woke up with.
    bb: n(bb.maxValue), bbLow: n(bb.minValue), bbNow: n(bb.latestValue), bbCharged: n(bb.chargedValue), bbDrained: n(bb.drainedValue),
    stress: n(st.avgLevel), stressQ: st.qualifier || null,
    rhr: n(hr.restingValue), resp: n(day?.respiration?.avgValue),
    steps: n(day?.movement?.steps?.value), stepGoal: n(day?.movement?.steps?.goal),
    intensity: day?.intensityMinutes ? (n(day.intensityMinutes.moderate) || 0) + 2 * (n(day.intensityMinutes.vigorous) || 0) : null,
    sleep: hrs(sleep?.sleepTimeSeconds), sleepScore: n(sc.overall?.value), sleepQ: QUAL[sc.overall?.qualifierKey] || null,
    deep: hrs(sleep?.deepSleepSeconds), light: hrs(sleep?.lightSleepSeconds), rem: hrs(sleep?.remSleepSeconds), awake: hrs(sleep?.awakeSleepSeconds),
    napMin: sleep?.napTimeSeconds ? Math.round(sleep.napTimeSeconds / 60) : null, naps: Array.isArray(sleep?.dailyNapDTOS) ? sleep.dailyNapDTOS.length || null : null,
    sleepHr: n(sleep?.avgHeartRate), sleepStress: n(sleep?.avgSleepStress), sleepResp: n(sleep?.averageRespirationValue),
    hrv: n(hrv?.lastNightAvg), hrvWeek: n(hrv?.weeklyAvg), hrvStatus: HRV_STATUS[hrv?.status] ?? null,
    hrvLow: n(hrv?.baseline?.balancedLow), hrvHigh: n(hrv?.baseline?.balancedUpper),
  };
  if (!sleep?.sleepTimeSeconds) for (const k of ['sleep', 'deep', 'light', 'rem', 'awake']) out[k] = null;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null));
}

// The last `days` days (Garmin gives up to about a month at a time). Each part can fail on its own.
export async function pullGarmin(g, from, to) {
  const [d, s, h] = await Promise.allSettled([
    call(`/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, g),
    call(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`, g),
    call(`/hrv-service/hrv/daily/${from}/${to}`, g),
  ]);
  if (d.status === 'rejected' && s.status === 'rejected' && h.status === 'rejected') throw d.reason;
  const ok = x => (x.status === 'fulfilled' ? x.value : null);
  const days = {}, by = (list, f) => { for (const r of list || []) if (r?.calendarDate) (days[r.calendarDate] ||= {})[f] = r; };
  by(ok(d)?.data || (Array.isArray(ok(d)) ? ok(d) : []), 'day');
  by(Array.isArray(ok(s)) ? ok(s) : [], 'sleep');
  by(ok(h)?.hrvSummaries, 'hrv');
  const out = {};
  for (const [date, x] of Object.entries(days)) { const m = mapGarminDay(x.day, x.sleep, x.hrv); if (Object.keys(m).length) out[date] = { date, ...m }; }
  return out;
}

// For the coach: the last 7 days of Garmin-only numbers.
export function garminLines(metrics, dates) {
  const rows = dates.map(d => [d, metrics[d]]).filter(([, m]) => m && (m.napMin || m.bbLow != null || m.stress != null || m.deep != null || m.hrvStatus));
  if (!rows.length) return [];
  return ['GARMIN (last 7 days): ' + rows.map(([d, m]) => [
    d.slice(5),
    m.bb != null && `BB ${m.bb}${m.bbLow != null ? `→${m.bbLow}` : ''}`,
    m.stress != null && `stress ${m.stress}`,
    m.sleep != null && `sleep ${m.sleep}h${m.sleepScore != null ? ` score ${m.sleepScore}` : ''}${m.deep != null ? ` (deep ${m.deep}, REM ${m.rem ?? '?'})` : ''}`,
    m.napMin && `nap ${m.napMin} min`,
    m.hrvStatus && `HRV ${m.hrvStatus.toLowerCase()}`,
    m.resp != null && `resp ${m.resp}`,
  ].filter(Boolean).join(' ')).join(' | ')];
}

// Garmin's own record of one session (found by date and start time): for gym sessions, its summary of
// sets per exercise type. Garmin doesn't share set-by-set detail through this API, only the totals.
export async function garminActivityFor(g, w) {
  const list = await call(`/activitylist-service/activities/search/activities?startDate=${w.date}&endDate=${w.date}&limit=20`, g);
  if (!Array.isArray(list)) return null;
  const start = w.t ? new Date(w.t) : null;
  const ms = a => (a.startTimeGMT ? Date.parse(String(a.startTimeGMT).replace(' ', 'T') + 'Z') : Date.parse(String(a.startTimeLocal || '').replace(' ', 'T')));
  const strength = a => /strength|training/i.test(a.activityType?.typeKey || '');
  const cands = list.filter(a => (w.type === 'strength' ? strength(a) : true));
  const best = cands.sort((a, b) => Math.abs(ms(a) - (start?.getTime() || 0)) - Math.abs(ms(b) - (start?.getTime() || 0)))[0];
  if (!best || (start && Math.abs(ms(best) - start.getTime()) > 20 * 60000)) return null;
  return { id: best.activityId, name: best.activityName, sets: best.summarizedExerciseSets || [], totalSets: best.totalSets ?? null, activeSets: best.activeSets ?? null };
}
