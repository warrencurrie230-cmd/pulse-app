// STRAVA HISTORY: your whole Strava history, from the archive Strava emails you (Settings → My Account →
// Download or Delete Your Account → Request your archive). Pulse reads activities.csv from it (or from the
// zip itself) and keeps one short row per swim, ride and run, to fill your totals back to your first session.
// intervals.icu can't share activities it got from Strava, so without this those years are missing.
import { CODE, FROM_CODE, discipline, isOpen, noSports } from './totals';

// --- CSV (quoted fields can hold commas and line breaks) ---
export function parseCsv(text) {
  const rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.length > 1);
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = n => String(n).padStart(2, '0');
// Strava writes dates like "Jan 5, 2019, 6:12:33 AM" (or "5 Jan 2019, 06:12:33"), in UTC.
export function stravaDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/) || null;
  if (m && MON[m[1].toLowerCase()]) return `${m[3]}-${pad(MON[m[1].toLowerCase()])}-${pad(m[2])}`;
  m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]*\.? (\d{4})/);
  if (m && MON[m[2].toLowerCase()]) return `${m[3]}-${pad(MON[m[2].toLowerCase()])}-${pad(m[1])}`;
  return null;
}
const num = v => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return isNaN(x) ? 0 : x; };

// activities.csv → rows [date, sport (S/B/R), km, seconds, climbing m, indoor 0/1, name].
export function stravaRows(text) {
  const all = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!all.length) throw new Error('That file is empty.');
  const h = all[0].map(x => x.trim().toLowerCase());
  const first = name => h.indexOf(name), last = name => h.lastIndexOf(name);
  const iDate = first('activity date'), iType = first('activity type'), iName = first('activity name');
  if (iDate < 0 || iType < 0) throw new Error('That isn’t Strava’s activities.csv. Choose activities.csv from your Strava archive (or the archive zip itself).');
  // "Distance" comes twice: first in km (or miles, if your Strava is in miles), later in metres.
  const iDistM = first('distance') !== last('distance') ? last('distance') : -1, iDist = first('distance');
  const iMove = first('moving time'), iElapsed = first('elapsed time'), iElev = first('elevation gain');
  const miles = iDistM < 0 && /mi/.test(h[iDist] || '');
  const out = [];
  for (const r of all.slice(1)) {
    const sp = discipline(r[iType]);
    const date = stravaDate(r[iDate]);
    if (!sp || !date) continue;
    let km = iDistM >= 0 && num(r[iDistM]) ? num(r[iDistM]) / 1000 : num(r[iDist]) * (miles ? 1.609344 : 1);
    if (sp === 'Swim' && iDistM < 0 && km > 20) km /= 1000; // a swim distance given in metres
    const secs = Math.round(num(r[iMove]) || num(r[iElapsed]));
    if (!km && !secs) continue;
    out.push([date, CODE[sp], Math.round(km * 1000) / 1000, secs, Math.round(num(r[iElev])), /virtual|indoor/i.test(r[iType]) ? 1 : 0, String(iName >= 0 ? r[iName] : '').slice(0, 60)]);
  }
  if (!out.length) throw new Error('No swims, rides, runs or rowing found in that file.');
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}

// --- the zip Strava emails: read just activities.csv from it, without opening the whole (large) file ---
async function readZipEntry(file, want) {
  const u32 = (d, o) => d.getUint32(o, true), u16 = (d, o) => d.getUint16(o, true);
  const tailLen = Math.min(file.size, 66000), tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let e = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Couldn’t open that zip. Unzip it in the Files app and choose activities.csv instead.');
  const cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
  if (cdOff === 0xffffffff) throw new Error('That archive is too big to open here. Unzip it in the Files app and choose activities.csv instead.');
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  for (let p = 0; p + 46 <= cdSize && u32(cd, p) === 0x02014b50;) {
    const method = u16(cd, p + 10), csize = u32(cd, p + 20), nlen = u16(cd, p + 28), xlen = u16(cd, p + 30), clen = u16(cd, p + 32), loc = u32(cd, p + 42);
    const name = new TextDecoder().decode(new Uint8Array(cd.buffer, p + 46, nlen));
    if (name.split('/').pop() === want) {
      const lh = new DataView(await file.slice(loc, loc + 30).arrayBuffer());
      const start = loc + 30 + u16(lh, 26) + u16(lh, 28), data = file.slice(start, start + csize);
      if (method === 0) return await data.text();
      if (method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('Couldn’t unpack the zip on this phone. Unzip it in the Files app and choose activities.csv instead.');
      return await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error('No activities.csv in that zip. Make sure it’s the archive Strava emailed you.');
}

// A Pulse sessions file ({"rows": [[date, S/B/R/O/K, km, secs, elev, indoor, name], ...]}), e.g. made from Strava in a chat.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function pulseRows(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('Couldn’t read that file.'); }
  const n = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
  const rows = (Array.isArray(j?.rows) ? j.rows : []).filter(r => Array.isArray(r) && DATE_RE.test(r[0]) && FROM_CODE[r[1]] && n(r[2]) && n(r[3]))
    .map(r => [r[0], r[1], n(r[2]), Math.round(n(r[3])), Math.round(n(r[4]) || 0), r[5] ? 1 : 0, String(r[6] || '').slice(0, 60)]);
  if (!rows.length) throw new Error('No sessions found in that file.');
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  // races in the file go into Race results
  if (DATE_RE.test(j.paceFrom || '')) rows.paceFrom = j.paceFrom;
  rows.results = (Array.isArray(j.results) ? j.results : []).filter(r => r && DATE_RE.test(r.date) && ['Run', 'Bike', 'Swim'].includes(r.sport) && n(r.km) && n(r.min) && typeof r.name === 'string')
    .map(r => ({ id: String(r.id || r.date + r.name).slice(0, 60), sport: r.sport, name: r.name.slice(0, 80), date: r.date, km: n(r.km), min: n(r.min), elev: n(r.elev), hr: n(r.hr), maxHr: null, watts: null, np: null, cad: null, place: null, of: null, agPlace: null, effort: null, temp: null, wind: null, course: ['Flat', 'Rolling', 'Hilly'].includes(r.course) ? r.course : null, water: null, wetsuit: false, carbs: null, fluid: null, notes: typeof r.notes === 'string' ? r.notes.slice(0, 200) : null, pace: r.pace !== false }));
  return rows;
}

export async function readStravaFile(file) {
  const zip = /\.zip$/i.test(file.name) || file.type === 'application/zip';
  if (zip) return stravaRows(await readZipEntry(file, 'activities.csv'));
  const text = await file.text();
  return /^\s*\{/.test(text) ? pulseRows(text) : stravaRows(text);
}

// --- add Strava rows into the yearly totals, skipping sessions intervals.icu already counted ---
const noSteps = () => ({ total: 0, days: 0, best: 0, bestDate: null, over10k: 0 });
const dayNo = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;

export function withStrava(years, rows) {
  if (!rows?.length) return years || {};
  const out = {};
  for (const [y, v] of Object.entries(years || {})) out[y] = { ...v, sports: { ...noSports(), ...Object.fromEntries(Object.entries(v.sports).map(([k, o]) => [k, { ...o }])) }, fromStrava: 0, dupes: 0 };
  // sessions intervals.icu has: "date|Sport|km"
  const seen = {};
  for (const v of Object.values(years || {})) for (const s of v.seen || []) {
    const [d, sp, km] = s.split('|');
    (seen[sp] ||= []).push([dayNo(d), +km]);
  }
  for (const [d, s, km, secs, elev, indoor, name] of rows) {
    const sp = FROM_CODE[s], dn = dayNo(d), y = d.slice(0, 4);
    if ((seen[sp] || []).some(([x, k]) => Math.abs(x - dn) <= 1 && Math.abs(k - km) <= Math.max(0.05, km * 0.05))) { if (out[y]) out[y].dupes++; continue; }
    const yr = (out[y] ||= { sports: noSports(), hidden: 0, steps: noSteps(), fromStrava: 0, dupes: 0 });
    const o = yr.sports[sp];
    o.n++; o.km += km; o.secs += secs; o.elev += elev; o.longest = Math.max(o.longest, km);
    if (indoor) { o.inN++; o.inKm += km; o.inSecs += secs; }
    if (sp === 'Swim' && isOpen('', name)) { o.owN = (o.owN || 0) + 1; o.owKm = (o.owKm || 0) + km; o.owSecs = (o.owSecs || 0) + secs; o.owLongest = Math.max(o.owLongest || 0, km); }
    yr.fromStrava++;
  }
  return out;
}
