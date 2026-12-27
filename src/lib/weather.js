// Weather for outdoor sessions: the forecast, whether to go out, the best time, and which way to ride first.
// Forecasts come from Open-Meteo (open-meteo.com): free, no account or key needed.

const API = 'https://api.open-meteo.com/v1/forecast';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';

async function getJson(url) {
  let res;
  try { res = await fetch(url); } catch { throw new Error('Couldn’t reach the weather service. Check your internet connection.'); }
  if (!res.ok) throw new Error(`The weather service answered with an error (${res.status}). Try again later.`);
  return res.json();
}

// The next 2 days, hour by hour, in the place's own time.
export async function forecast(lat, lon) {
  const f = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day';
  const j = await getJson(`${API}?latitude=${lat}&longitude=${lon}&hourly=${f}&timezone=auto&forecast_days=2&wind_speed_unit=kmh`);
  const h = j.hourly || {};
  return (h.time || []).map((t, i) => ({
    t, temp: h.temperature_2m[i], feels: h.apparent_temperature[i], rainP: h.precipitation_probability[i] ?? 0, rain: h.precipitation[i] ?? 0,
    code: h.weather_code[i], wind: h.wind_speed_10m[i], gust: h.wind_gusts_10m[i], dir: h.wind_direction_10m[i], day: !!h.is_day[i],
  }));
}

// Small local spots the place search may not know.
const LOCAL = [{ name: 'Kasouga, Eastern Cape, South Africa', lat: -33.648, lon: 26.787 }];

// Look up a town or landmark by name.
export async function findPlace(name) {
  const q = name.trim().toLowerCase();
  const mine = LOCAL.filter(p => p.name.toLowerCase().startsWith(q));
  let found = [];
  try {
    const j = await getJson(`${GEO}?name=${encodeURIComponent(name)}&count=6&format=json`);
    found = (j.results || []).map(r => ({ name: [r.name, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
  } catch (e) { if (!mine.length) throw e; }
  return [...mine, ...found];
}

const rad = d => (d * Math.PI) / 180;
// Compass direction (0 = north, 90 = east) from one place to another.
export function bearing(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}
export const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const DIR_NAMES = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
export const compass = deg => DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export const compassName = deg => DIR_NAMES[compass(deg)];

// What the sky is doing, from the forecast's weather code.
export function sky(code) {
  if (code >= 95) return ['⛈', 'thunderstorms'];
  if (code >= 80) return ['🌦', 'showers'];
  if (code >= 71) return ['🌨', 'snow'];
  if (code >= 51) return ['🌧', 'rain'];
  if (code >= 45) return ['🌫', 'fog'];
  if (code >= 3) return ['☁️', 'cloudy'];
  if (code >= 1) return ['⛅', 'partly cloudy'];
  return ['☀️', 'clear'];
}

// One hour's conditions for riding or running outside: level (go / mid / low) and the reasons.
export function hourCheck(h, sport = 'bike') {
  const bad = [], warn = [];
  const bike = sport !== 'run';
  if (h.code >= 95) bad.push('thunderstorms');
  if (bike ? h.rain >= 0.5 : h.rain >= 4) bad.push(bike ? 'rain: wet, slippery roads' : 'heavy rain');
  else if (h.rainP >= 60) (bike ? bad : warn).push(`${h.rainP}% chance of rain`);
  else if (h.rainP >= 30) warn.push(`${h.rainP}% chance of rain`);
  if (h.gust >= (bike ? 55 : 70)) bad.push(`gusts up to ${Math.round(h.gust)} km/h`);
  else if (bike && (h.wind >= 35 || h.gust >= 45)) warn.push(`strong wind (${Math.round(h.wind)} km/h, gusts ${Math.round(h.gust)})`);
  if (h.feels >= 38) bad.push(`very hot (feels ${Math.round(h.feels)}°)`);
  else if (h.feels >= 32) warn.push(`hot (feels ${Math.round(h.feels)}°): take extra water`);
  if (h.temp <= 2) bad.push('near freezing: ice risk');
  else if (h.temp <= 6) warn.push(`cold (${Math.round(h.temp)}°): layer up`);
  if (!h.day) warn.push(bike ? 'dark: lights front and back' : 'dark: wear something bright');
  if (h.code === 45 || h.code === 48) warn.push('fog: be visible');
  return { lvl: bad.length ? 'low' : warn.length ? 'mid' : 'go', reasons: [...bad, ...warn] };
}

const RANK = { go: 0, mid: 1, low: 2 };
// Conditions across a whole session starting at hour index i.
export function sessionCheck(hours, i, min, sport) {
  const span = hours.slice(i, i + Math.max(1, Math.ceil(min / 60)));
  if (!span.length) return null;
  const checks = span.map(h => hourCheck(h, sport));
  const lvl = checks.reduce((a, c) => (RANK[c.lvl] > RANK[a] ? c.lvl : a), 'go');
  return { lvl, reasons: [...new Set(checks.flatMap(c => c.reasons))], start: span[0], end: span[span.length - 1] };
}

// Index of the hour we're in now (the forecast is in the place's own time, assumed to be the phone's).
export function nowIndex(hours, now = new Date()) {
  const p = n => String(n).padStart(2, '0');
  const k = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}`;
  const i = hours.findIndex(h => h.t.startsWith(k));
  return i < 0 ? 0 : i;
}

// The best time to start in the rest of today, in daylight (or the best of the next 12 hours late in the day).
export function bestStart(hours, from, min, sport) {
  const day = hours[from]?.t.slice(0, 10);
  let cands = hours.map((h, i) => i).filter(i => i >= from && hours[i].t.slice(0, 10) === day && hours[i].day);
  if (!cands.length) cands = hours.map((h, i) => i).filter(i => i >= from && i < from + 12);
  let best = null;
  for (const i of cands) {
    const c = sessionCheck(hours, i, min, sport);
    if (!c) continue;
    const score = RANK[c.lvl] * 10 + c.reasons.length + (i - from) * 0.05; // sooner wins a tie
    if (!best || score < best.score) best = { i, score, ...c };
  }
  return best;
}

// Which way to ride first. Go out into the wind so it's behind you on the way home, when you're tired.
// routes: [{ name, bearing }] (direction you head out). Works with the wind at the start and at the end of the ride.
export function windPlan(hours, i, min, routes = []) {
  const a = hours[i], b = hours[Math.min(hours.length - 1, i + Math.max(0, Math.round(min / 60) - 1))];
  if (!a) return null;
  const into = (heading, h) => Math.cos(rad(heading - h.dir)) * h.wind; // + headwind, − tailwind
  const wind = `Wind from the ${compassName(a.dir)} at ${Math.round(a.wind)} km/h (gusts ${Math.round(a.gust)})`;
  const turned = Math.abs(((b.dir - a.dir + 540) % 360) - 180) >= 60 && b.wind >= 12;
  const later = turned ? ` It swings round to the ${compassName(b.dir)} later, so this already allows for that.` : '';
  if (a.wind < 12 && b.wind < 12) return { wind, text: 'Light wind: either way works.', route: null };
  if (!routes.length) {
    return { wind, route: null, text: `Head ${compassName(a.dir)} first, into the wind, so it pushes you home.${later}` };
  }
  const scored = routes.map(r => ({ r, s: into(r.bearing, a) - into((r.bearing + 180) % 360, b) })).sort((x, y) => y.s - x.s);
  const best = scored[0];
  if (best.s < 4) return { wind, route: null, text: `The wind is across your routes, so it makes little difference which way you go first.${later}` };
  return { wind, route: best.r, text: `Head towards ${best.r.name} first: into the wind on the way out, wind behind you on the way home.${later}` };
}

// Which outdoor sport a session is, or null if weather doesn't matter (gym, pool, rest).
export function outdoorSport(day, t) {
  const type = day?.type || (t?.type === 'cardio' ? (/bike|ride|cycl/i.test(t.name) ? 'bike' : 'run') : t?.type);
  if (type === 'bike') return /indoor|trainer|zwift|turbo/i.test(`${day?.title} ${day?.target}`) ? null : 'bike';
  if (type === 'run') return /treadmill/i.test(`${day?.title} ${day?.target}`) ? null : 'run';
  if (type === 'swim') return /open[- ]?water|sea|ocean|beach|bay|lake/i.test(`${day?.title} ${day?.target} ${day?.intensity}`) ? 'swim' : null;
  return null;
}

export const fmtHour = t => { const h = +t.slice(11, 13); return h === 0 ? '12am' : h < 12 ? `${h}am` : h === 12 ? '12pm' : `${h - 12}pm`; };
