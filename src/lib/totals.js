// Distance and time for each sport: all time and year by year, from your whole intervals.icu history.
import { getPath } from './intervals';

export const DISCIPLINES = ['Swim', 'Bike', 'Run', 'Row', 'Paddle'];
// Short codes used in saved Strava rows.
export const CODE = { Swim: 'S', Bike: 'B', Run: 'R', Row: 'O', Paddle: 'K' };
export const FROM_CODE = { S: 'Swim', B: 'Bike', R: 'Run', O: 'Row', K: 'Paddle' };
export const noSports = () => Object.fromEntries(DISCIPLINES.map(sp => [sp, blank()]));
// intervals.icu activity types for each sport.
export function discipline(type) {
  const t = String(type || '');
  if (/swim/i.test(t)) return 'Swim';
  if (/rowing|^virtualrow$|^row$/i.test(t)) return 'Row';
  if (/kayak|canoe|paddl|surfski/i.test(t)) return 'Paddle';
  if (/ride|cycl|bike|velomobile|handcycle/i.test(t) && !/ebike|e-bike|ebikeride/i.test(t)) return 'Bike';
  if (/run/i.test(t)) return 'Run';
  return null;
}
const indoor = t => /virtual|indoor|trainer/i.test(String(t || ''));

const blank = () => ({ n: 0, km: 0, secs: 0, elev: 0, inN: 0, inKm: 0, inSecs: 0, longest: 0, owN: 0, owKm: 0, owSecs: 0, owLongest: 0 });
// An open-water swim: intervals.icu's OpenWaterSwim type, or a swim named like one.
export const OPEN_WATER = /open\s*water|ocean|sea\b|lake|dam\b|river|bay|beach/i;
export const isOpen = (type, name) => /openwater/i.test(String(type || '').replace(/\s/g, '')) || OPEN_WATER.test(name || '');

// Adds one year of raw intervals.icu activities into { Swim, Bike, Run } totals. hidden: activities
// intervals.icu can't share (e.g. ones it got from Strava), which come without distance or time.
export function sumYear(list) {
  const out = noSports();
  let hidden = 0;
  const seen = []; // "date|Sport|km" for each session counted, so Strava history can skip the same ones
  for (const a of list || []) {
    const sp = discipline(a.type);
    if (!a.type || (a.distance == null && a.moving_time == null && a.elapsed_time == null)) { hidden++; continue; }
    if (!sp) continue;
    const km = (+a.distance || 0) / 1000, secs = +a.moving_time || +a.elapsed_time || 0, o = out[sp];
    seen.push(`${String(a.start_date_local || '').slice(0, 10)}|${sp}|${km.toFixed(2)}`);
    o.n++; o.km += km; o.secs += secs; o.elev += +a.total_elevation_gain || 0; o.longest = Math.max(o.longest, km);
    if (indoor(a.type)) { o.inN++; o.inKm += km; o.inSecs += secs; }
    if (sp === 'Swim' && isOpen(a.type, a.name)) { o.owN++; o.owKm += km; o.owSecs += secs; o.owLongest = Math.max(o.owLongest, km); }
  }
  return { sports: out, hidden, seen };
}

// Steps in a year of intervals.icu wellness rows (from your watch via Garmin).
export function sumSteps(rows) {
  const o = { total: 0, days: 0, best: 0, bestDate: null, over10k: 0 };
  for (const r of rows || []) {
    const v = +r.steps || 0;
    if (!v) continue;
    o.total += v; o.days++; if (v >= 10000) o.over10k++;
    if (v > o.best) { o.best = v; o.bestDate = r.id; }
  }
  return o;
}

// Every year back from this one, until two empty years in a row (or 2000). onYear(year) reports progress.
export async function fetchHistory(creds, { from, onYear } = {}) {
  const now = new Date().getFullYear(), years = {};
  let empty = 0;
  for (let y = now; y >= 2000; y--) {
    if (from && y < from) break;
    onYear?.(y);
    const [list, well] = await Promise.all([getPath(`/activities?oldest=${y}-01-01&newest=${y}-12-31`, creds), getPath(`/wellness?oldest=${y}-01-01&newest=${y}-12-31`, creds).catch(() => [])]);
    const s = { ...sumYear(list), steps: sumSteps(well) };
    const any = (list || []).length > 0 || s.steps.days > 0;
    if (any) { years[y] = s; empty = 0; } else if (!from && ++empty >= 2) break;
  }
  return years;
}

// All years added together.
export function allTime(years) {
  const out = noSports();
  let hidden = 0;
  for (const y of Object.values(years || {})) {
    hidden += y.hidden || 0;
    for (const sp of DISCIPLINES) for (const k of Object.keys(out[sp])) out[sp][k] = /longest/i.test(k) ? Math.max(out[sp][k], y.sports[sp]?.[k] || 0) : out[sp][k] + (y.sports[sp]?.[k] || 0);
  }
  return { sports: out, hidden };
}

// Average pace or speed: "1:58 /100 m", "5:12 /km", "27.2 km/h".
export function avgPace(sp, km, secs) {
  if (!km || !secs) return '–';
  if (sp === 'Bike' || sp === 'Paddle') return `${((km / secs) * 3600).toFixed(1)} km/h`;
  const per = sp === 'Swim' ? secs / (km * 10) : sp === 'Row' ? secs / (km * 2) : secs / km;
  const m = Math.floor(per / 60), x = Math.round(per % 60);
  return `${x === 60 ? m + 1 : m}:${String(x === 60 ? 0 : x).padStart(2, '0')} ${sp === 'Swim' ? '/100 m' : sp === 'Row' ? '/500 m' : '/km'}`;
}
export const hours = secs => { const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60); return h ? `${h.toLocaleString()} h ${m} min` : `${m} min`; };
export const kmText = (sp, km) => (sp === 'Swim' && km < 10 ? `${Math.round(km * 1000).toLocaleString()} m` : `${(Math.round(km * 10) / 10).toLocaleString()} km`);
