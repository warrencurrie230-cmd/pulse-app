// What the second-by-second data says: heart-rate drift (aerobic decoupling) on steady sessions.
// Decoupling compares speed (or power) per heartbeat in the first and second half. Under 5% is good aerobic endurance.
export function decoupling(st, sport) {
  if (!st?.hr || !['Run', 'Bike'].includes(sport)) return null;
  const out = sport === 'Bike' && st.w ? st.w : st.v;
  if (!out) return null;
  const pts = st.t.map((t, i) => ({ t, hr: st.hr[i], o: out[i] })).filter(p => p.hr > 60 && p.o > 0);
  if (pts.length < 40 || pts[pts.length - 1].t - pts[0].t < 30) return null; // too short to judge
  // Leave out the first 10% (warm-up) so drift isn't flattered.
  const body = pts.slice(Math.floor(pts.length * 0.1));
  const half = Math.floor(body.length / 2);
  const ef = arr => arr.reduce((a, p) => a + p.o, 0) / arr.reduce((a, p) => a + p.hr, 0);
  const a = ef(body.slice(0, half)), b = ef(body.slice(half));
  const pct = Math.round(((a - b) / a) * 1000) / 10;
  const verdict = pct < 5 ? 'Good aerobic endurance: heart rate stayed in step with your pace or power.' : pct < 8 ? 'Some drift: heart rate crept up for the same output. Normal on hot days or longer sessions; better fitness and fuelling bring it down.' : 'Large drift: you faded aerobically in the second half (heat, fuelling, fatigue or starting too hard).';
  return { pct, verdict, basis: sport === 'Bike' && st.w ? 'power' : 'pace' };
}
