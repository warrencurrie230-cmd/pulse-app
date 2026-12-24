// SESSION CARD: a 1920 × 1080 picture of one session for sharing or a sponsor wall: your sponsors' logos,
// the session's six main numbers, the route on a satellite map, and the countdown to your next race.
// Drawn in the browser on a canvas (web only), then saved or shared as a PNG.
import { sportOf } from './coachplan';
import { brickInfo, isOpenWater } from './bricks';
import { RACES } from './performance';
import { upcoming } from './races';
import { parse } from './dates';

const W = 1920, H = 1080;
const NAVY = '#10243a', INK = '#ffffff', MUTE = '#aebdcc', RED = '#e63946', LINE = 'rgba(255,255,255,0.28)';
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';

const mmss = t => { t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
const r2 = v => Math.round(v * 100) / 100;
const dayText = d => parse(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();

// Which zones most of the session was in, e.g. "Z1–Z2" (zones with at least 10% of the time).
function zoneTag(w) {
  const z = w.hrZ || w.pwrZ || w.paceZ;
  if (!z?.length) return null;
  const tot = z.reduce((a, b) => a + b, 0);
  if (!tot) return null;
  const used = z.map((s, i) => [s / tot, i + 1]).filter(([f]) => f >= 0.1).map(([, i]) => i);
  if (!used.length) return null;
  return used.length === 1 ? `Z${used[0]}` : `Z${used[0]}–Z${used[used.length - 1]}`;
}

// What goes on the card for this session.
export function cardData(w, workouts, metrics, races) {
  const sport = sportOf(w), brick = sport === 'Run' ? brickInfo(w, workouts, metrics) : null, ow = sport === 'Swim' && isOpenWater(w);
  const kind = brick ? 'BRICK' : sport === 'Bike' ? 'RIDE' : sport === 'Swim' ? (ow ? 'OPEN WATER' : 'SWIM') : sport === 'Run' ? 'RUN' : 'SESSION';
  const km = w.km ?? w.kmEst ?? null, secs = (w.min || 0) * 60;
  const S = (icon, label, value, unit) => ({ icon, label, value: value ?? '–', unit: value == null ? '' : unit });
  let stats;
  if (sport === 'Swim') {
    const p = w.km && w.min ? secs / (w.km * 10) : null;
    stats = [S('pin', 'Distance', w.km ? Math.round(w.km * 1000).toLocaleString('en-GB') : null, 'm'), S('clock', 'Time', w.min ? mmss(secs) : null, ''), S('gauge', 'Avg pace', p ? mmss(p) : null, '/100m'),
      S('wave', 'Stroke rate', w.cad ?? null, 'spm'), S('heart', 'Heart rate', w.hr ?? null, 'bpm'), w.kcal ? S('bolt', 'Calories', Math.round(w.kcal), 'kcal') : S('bolt', 'Load', w.load ? Math.round(w.load) : null, '')];
  } else if (sport === 'Bike') {
    stats = [S('pin', 'Distance', km != null ? r2(km).toFixed(1) : null, w.km ? 'km' : 'km est.'), S('clock', 'Time', w.min ? mmss(secs) : null, ''), S('gauge', 'Avg speed', km && w.min ? (km / (w.min / 60)).toFixed(1) : null, 'km/h'),
      S('bolt', 'Avg power', w.watts ? Math.round(w.watts) : null, 'W'), S('heart', 'Heart rate', w.hr ?? null, 'bpm'),
      w.elev ? S('mountain', 'Elevation', Math.round(w.elev), 'm') : w.kcal ? S('flame', 'Calories', Math.round(w.kcal), 'kcal') : S('wave', 'Cadence', w.cad ?? null, 'rpm')];
  } else {
    const p = w.km && w.min ? secs / w.km : null;
    stats = [S('pin', 'Distance', w.km ? r2(w.km).toFixed(2) : null, 'km'), S('clock', 'Time', w.min ? mmss(secs) : null, ''), S('gauge', 'Avg pace', p ? mmss(p) : null, '/km'),
      S('mountain', 'Elevation', w.elev != null ? Math.round(w.elev) : null, 'm'), S('heart', 'Heart rate', w.hr ?? null, 'bpm'), w.kcal ? S('bolt', 'Calories', Math.round(w.kcal), 'kcal') : S('bolt', 'Load', w.load ? Math.round(w.load) : null, '')];
  }
  const title = brick ? 'BRICK RUN' : kind === 'RIDE' ? (/virtual/i.test(w.sport || '') ? 'INDOOR RIDE' : 'RIDE') : kind === 'OPEN WATER' ? 'OPEN WATER SWIM' : kind === 'SWIM' ? 'POOL SWIM' : kind;
  const sub = `${brick ? `OFF THE BIKE${brick.ride.km ? ` · AFTER ${Math.round(brick.ride.km)} KM RIDE` : ''} · ` : ''}${dayText(w.date)}`;
  const r = upcoming(races || [], w.date)[0];
  const race = r ? { days: Math.round((parse(r.date) - parse(w.date)) / 864e5), name: (r.name || RACES[r.kind]?.label || 'Race').toUpperCase(), line: `${RACES[r.kind]?.label || ''} · ${dayText(r.date)} ${r.date.slice(0, 4)}`.replace(/^ · /, '').toUpperCase() } : null;
  const tags = [kind, km != null && sport !== 'Swim' ? `${r2(km).toFixed(sport === 'Bike' ? 1 : 2)} KM` : w.km ? `${Math.round(w.km * 1000)} M` : null, zoneTag(w)].filter(Boolean);
  return { title, sub, stats, tags, race, routeName: (w.name || '').toUpperCase(), pool: sport === 'Swim' && !ow ? (w.pool ? `${w.pool} M POOL` : 'POOL') : null, indoor: sport === 'Bike' && /virtual/i.test(w.sport || '') };
}

// ---- drawing ----
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

function icon(ctx, kind, x, y, s) {
  ctx.save(); ctx.fillStyle = RED; ctx.strokeStyle = RED; ctx.lineWidth = s * 0.14; ctx.lineCap = 'round';
  const cx = x + s / 2, cy = y + s / 2;
  if (kind === 'pin') { ctx.beginPath(); ctx.arc(cx, cy - s * 0.12, s * 0.32, Math.PI, 0); ctx.lineTo(cx, y + s); ctx.closePath(); ctx.fill(); ctx.fillStyle = NAVY; ctx.beginPath(); ctx.arc(cx, cy - s * 0.12, s * 0.12, 0, 7); ctx.fill(); }
  else if (kind === 'clock') { ctx.beginPath(); ctx.arc(cx, cy + s * 0.05, s * 0.38, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.05); ctx.lineTo(cx, cy - s * 0.18); ctx.moveTo(cx - s * 0.12, y + s * 0.04); ctx.lineTo(cx + s * 0.12, y + s * 0.04); ctx.stroke(); }
  else if (kind === 'gauge') { ctx.beginPath(); ctx.arc(cx, cy + s * 0.2, s * 0.42, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.2); ctx.lineTo(cx + s * 0.22, cy - s * 0.08); ctx.stroke(); }
  else if (kind === 'heart') { ctx.beginPath(); ctx.moveTo(cx, y + s * 0.95); ctx.bezierCurveTo(x - s * 0.15, cy, x + s * 0.1, y - s * 0.05, cx, y + s * 0.28); ctx.bezierCurveTo(x + s * 0.9, y - s * 0.05, x + s * 1.15, cy, cx, y + s * 0.95); ctx.fill(); }
  else if (kind === 'bolt') { ctx.beginPath(); ctx.moveTo(cx + s * 0.1, y); ctx.lineTo(cx - s * 0.3, cy + s * 0.08); ctx.lineTo(cx, cy + s * 0.08); ctx.lineTo(cx - s * 0.1, y + s); ctx.lineTo(cx + s * 0.3, cy - s * 0.08); ctx.lineTo(cx, cy - s * 0.08); ctx.closePath(); ctx.fill(); }
  else if (kind === 'flame') { ctx.beginPath(); ctx.moveTo(cx, y); ctx.bezierCurveTo(cx + s * 0.5, cy, cx + s * 0.4, y + s, cx, y + s); ctx.bezierCurveTo(cx - s * 0.4, y + s, cx - s * 0.5, cy, cx, y); ctx.fill(); }
  else if (kind === 'mountain') { ctx.beginPath(); ctx.moveTo(x, y + s); ctx.lineTo(x + s * 0.38, y + s * 0.15); ctx.lineTo(x + s * 0.62, y + s * 0.6); ctx.lineTo(x + s * 0.75, y + s * 0.4); ctx.lineTo(x + s, y + s); ctx.closePath(); ctx.fill(); }
  else if (kind === 'wave') { ctx.beginPath(); for (let i = 0; i <= 20; i++) { const px = x + (s * i) / 20, py = cy + Math.sin((i / 20) * Math.PI * 3) * s * 0.25; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); }
  else if (kind === 'flag') { ctx.fillRect(x + s * 0.1, y, s * 0.08, s); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) ctx.fillRect(x + s * 0.18 + c * s * 0.2, y + r * s * 0.18, s * 0.2, s * 0.18); }
  ctx.restore();
}

function text(ctx, t, x, y, { size = 30, weight = 700, color = INK, italic = false, spacing = 0, align = 'left', font = SANS, max } = {}) {
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`;
  ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = align;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  const wide = () => ctx.measureText(t).width + ('letterSpacing' in ctx ? 0 : spacing * t.length);
  if (max && wide() > max) { const k = max / wide(); ctx.font = `${italic ? 'italic ' : ''}${weight} ${Math.floor(size * k)}px ${font}`; if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing * k}px`; }
  ctx.fillText(t, x, y);
  const wdt = wide();
  ctx.restore();
  return wdt;
}
const rule = (ctx, x1, y, x2) => { ctx.save(); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.restore(); };
const vrule = (ctx, x, y1, y2) => { ctx.save(); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); ctx.restore(); };
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// A logo fitted inside a box, keeping its shape.
function fit(ctx, img, x, y, w, h, align = 'left') {
  const k = Math.min(w / img.width, h / img.height), dw = img.width * k, dh = img.height * k;
  ctx.drawImage(img, align === 'center' ? x + (w - dw) / 2 : x, y + (h - dh) / 2, dw, dh);
}

// Satellite map tiles (Esri World Imagery) behind the route, darkened to match the card.
const lon2x = (lon, z) => ((lon + 180) / 360) * 256 * 2 ** z;
const lat2y = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
async function drawMap(ctx, route, x, y, w, h) {
  ctx.save(); rrect(ctx, x, y, w, h, 14); ctx.clip();
  ctx.fillStyle = '#16324f'; ctx.fillRect(x, y, w, h);
  const lats = route.map(p => p[0]), lons = route.map(p => p[1]);
  const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  let z = 17;
  while (z > 3 && (lon2x(lo1, z) - lon2x(lo0, z) > w * 0.8 || lat2y(la0, z) - lat2y(la1, z) > h * 0.75)) z--;
  const cx = (lon2x(lo0, z) + lon2x(lo1, z)) / 2, cy = (lat2y(la0, z) + lat2y(la1, z)) / 2;
  const ox = cx - w / 2, oy = cy - h / 2; // world pixel at the box's top-left
  const tiles = [];
  for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + w) / 256); tx++)
    for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + h) / 256); ty++)
      tiles.push(loadImg(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`).then(img => img && ctx.drawImage(img, x + tx * 256 - ox, y + ty * 256 - oy, 256, 256)));
  const got = (await Promise.all(tiles)).some(Boolean);
  ctx.fillStyle = got ? 'rgba(12,30,52,0.55)' : 'rgba(0,0,0,0)'; ctx.fillRect(x, y, w, h);
  // the route: a soft glow under a bright red line
  const P = ([la, lo]) => [x + lon2x(lo, z) - ox, y + lat2y(la, z) - oy];
  for (const [col, lw] of [['rgba(230,57,70,0.35)', 12], [RED, 5]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
    route.forEach((p, i) => { const [px, py] = P(p); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.stroke();
  }
  const [sx, sy] = P(route[0]); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(sx, sy, 8, 0, 7); ctx.fill(); ctx.strokeStyle = RED; ctx.lineWidth = 4; ctx.stroke();
  if (got) text(ctx, 'Imagery © Esri, Maxar, Earthstar Geographics', x + w - 10, y + h - 10, { size: 13, weight: 400, color: 'rgba(255,255,255,0.6)', align: 'right' });
  ctx.restore();
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; rrect(ctx, x, y, w, h, 14); ctx.stroke(); ctx.restore();
}

// Draw the card. `opts`: { sponsors: [{ logo (data URL), name, label }], title, sub, routeName, raceName, raceLine }.
export async function drawCard(canvas, d, route, opts = {}) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0d2035'); g.addColorStop(1, '#16304d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const L = 110, LR = 1150, R = 1250, RR = 1810;

  // Sponsors: two logos side by side at the top, then a partner with its label.
  const sp = (opts.sponsors || []).filter(s => s.logo || s.name);
  const logos = await Promise.all(sp.map(s => loadImg(s.logo)));
  let y = 80;
  if (sp.length) {
    const top = sp.slice(0, 2);
    top.forEach((s, i) => {
      const bx = L + i * ((LR - L) / 2 + 30), bw = (LR - L) / 2 - 60;
      if (logos[i]) fit(ctx, logos[i], bx, y, bw, 170, i ? 'center' : 'left'); else text(ctx, s.name.toUpperCase(), bx, y + 110, { size: 56, weight: 800, max: bw });
    });
    if (top.length > 1) vrule(ctx, (L + LR) / 2, y + 10, y + 160);
    y += 200; rule(ctx, L, y, LR);
    if (sp[2]) {
      const s = sp[2];
      let lx = L;
      if (logos[2]) { const k = 70 / logos[2].height; ctx.drawImage(logos[2], L, y + 28, logos[2].width * k, 70); lx = L + logos[2].width * k + 30; } else lx = L + text(ctx, s.name.toUpperCase(), L, y + 80, { size: 44, weight: 800 }) + 30;
      if (s.label) text(ctx, s.label.toUpperCase(), lx, y + 76, { size: 28, weight: 600, color: MUTE, spacing: 4 });
      y += 125; rule(ctx, L, y, LR);
    }
  } else {
    text(ctx, 'PULSE', L, y + 110, { size: 110, weight: 900, italic: true });
    if (opts.who) text(ctx, opts.who.toUpperCase(), L + 6, y + 165, { size: 30, weight: 600, color: MUTE, spacing: 6 });
    y += 200; rule(ctx, L, y, LR);
  }

  // Title and the six numbers.
  y += 85;
  const tw = text(ctx, opts.title || d.title, L, y, { size: 58, weight: 900, italic: true, spacing: 1, max: 620 });
  text(ctx, opts.sub || d.sub, L + Math.min(tw, 620) + 28, y - 4, { size: 28, weight: 500, color: MUTE, spacing: 3, max: LR - L - Math.min(tw, 620) - 28 });
  y += 30;
  const top = y, rowH = (H - 70 - top) / 2, colW = (LR - L) / 3;
  d.stats.forEach((s, i) => {
    const c = i % 3, r = Math.floor(i / 3), x = L + c * colW + (c ? 24 : 0), yy = top + r * rowH;
    icon(ctx, s.icon, x, yy + 38, 32);
    text(ctx, s.label.toUpperCase(), x + 46, yy + 66, { size: 28, weight: 600, spacing: 3 });
    ctx.font = `600 32px ${SANS}`; const uw = s.unit ? ctx.measureText(s.unit).width + 10 : 0, room = colW - 50 - uw;
    const vw = text(ctx, String(s.value), x, yy + 162, { size: 96, weight: 800, max: room });
    if (s.unit) text(ctx, s.unit, x + Math.min(vw, room) + 10, yy + 160, { size: 32, weight: 600 });
  });
  vrule(ctx, L + colW, top + 10, H - 80); vrule(ctx, L + 2 * colW, top + 10, H - 80); rule(ctx, L, top + rowH, LR);

  // Right: route, tags, next race.
  vrule(ctx, (LR + R) / 2, 90, H - 80);
  icon(ctx, 'pin', R, 108, 40);
  text(ctx, d.pool || d.indoor ? 'SESSION' : 'ROUTE', R + 56, 145, { size: 56, weight: 800, spacing: 2 });
  text(ctx, opts.routeName ?? d.routeName, R, 200, { size: 26, weight: 600, color: MUTE, spacing: 3, max: RR - R });
  const mx = R, my = 230, mw = RR - R, mh = 400;
  if (route?.length > 1 && !d.pool && !d.indoor) await drawMap(ctx, route, mx, my, mw, mh);
  else {
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.06)'; rrect(ctx, mx, my, mw, mh, 14); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    text(ctx, d.pool || (d.indoor ? 'INDOOR TRAINER' : 'NO GPS ROUTE'), mx + mw / 2, my + mh / 2 + 22, { size: 60, weight: 900, italic: true, align: 'center', color: 'rgba(255,255,255,0.85)' });
  }
  // tags
  const tagY = my + mh + 30, gap = 18, tw3 = (mw - gap * (d.tags.length - 1)) / Math.max(1, d.tags.length);
  d.tags.forEach((t, i) => {
    const x = mx + i * (tw3 + gap);
    ctx.save(); rrect(ctx, x, tagY, tw3, 70, 8);
    if (i === 0) { ctx.fillStyle = RED; ctx.fill(); } else { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
    text(ctx, t, x + tw3 / 2, tagY + 46, { size: 30, weight: 800, align: 'center', spacing: 1, max: tw3 - 20 });
  });
  rule(ctx, R, tagY + 110, RR);
  // next race
  const race = d.race;
  if (race) {
    const ry = tagY + 150;
    ctx.save(); ctx.fillStyle = RED; rrect(ctx, R, ry, 190, 170, 10); ctx.fill(); ctx.restore();
    text(ctx, String(race.days), R + 95, ry + 108, { size: 96, weight: 900, align: 'center', max: 170 });
    text(ctx, race.days === 1 ? 'DAY TO GO' : 'DAYS TO GO', R + 95, ry + 148, { size: 22, weight: 700, align: 'center', spacing: 2 });
    icon(ctx, 'flag', R + 225, ry + 12, 30);
    text(ctx, 'UPCOMING RACE', R + 268, ry + 38, { size: 26, weight: 600, color: MUTE, spacing: 4 });
    text(ctx, opts.raceName || race.name, R + 225, ry + 105, { size: 54, weight: 900, italic: true, max: RR - R - 225 });
    text(ctx, opts.raceLine || race.line, R + 225, ry + 150, { size: 24, weight: 600, color: MUTE, spacing: 3, max: RR - R - 225 });
  }
  return canvas;
}

// Logos are stored on the phone, shrunk so they don't fill up the app's storage.
export function shrinkLogo(file, max = 700) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const i = new Image(); i.onload = () => {
      const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas');
      c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      res(c.toDataURL('image/png'));
    }; i.onerror = rej; i.src = r.result; };
    r.onerror = rej; r.readAsDataURL(file);
  });
}
