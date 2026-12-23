// Timers for strength sessions: timed holds (e.g. a 40 s plank), rest between sets,
// beeps, and keeping the screen awake while you train.

// "40s", "40 sec", "45 seconds", "1 min", "1:30", "30-45s" -> seconds. Null when it's a rep count.
export function holdSecs(reps) {
  const s = String(reps ?? '').trim().toLowerCase();
  let m = s.match(/^(\d+):(\d{2})$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(s|sec|secs|second|seconds|min|mins|minute|minutes)\b/);
  if (!m) return null; // "8", "5/side", "40m" (a carry) are reps or distance
  return Math.round(/^m/.test(m[2]) ? +m[1] * 60 : +m[1]);
}

// Exercises done one side at a time (side plank, split squat, lunge, single-leg holds, "8 each leg"): returns
// what a side is called ('side', 'leg' or 'arm'), or null when both sides work together.
// Exercises that swap sides every rep (alternating curls, dead bugs, bird dogs): both sides happen in one go,
// so they get one tick, with reps counted per side.
export function alternates(name, reps, tip) {
  return /\balternat|\balt\b\.?|dead[- ]?bug|bird[- ]?dog|mountain climber|bicycle crunch|flutter kick|scissor kick|high knees/.test(`${name} ${reps} ${tip || ''}`.toLowerCase());
}

export function perSide(name, reps, tip) {
  const all = `${name} ${reps} ${tip || ''}`.toLowerCase();
  const one = /pallof|wood[- ]?chop|windmill|turkish get[- ]?up|\btgu\b|clam[- ]?shell|fire hydrant|side[- ]lying|hip airplane|offset carry|waiter carry|side[- ]?plank|copenhagen|split[- ]?squat|lunge|step[- ]?up|pistol|skater squat|cossack|\b(1|one|single)[- ]?(arm|hand)(ed)?\b|unilateral|renegade row|landmine press|meadows row|kroc row|single[- ](leg|arm)|one[- ](leg|arm)|suitcase|\b(each|per)\s*(side|leg|arm)\b|\/\s*(side|leg|arm)\b|\b(left|right)\s*(and|\/|&)\s*(left|right)\b/.test(all);
  if (!one) return null;
  return /\b(each|per|single|one)[- ]?leg\b|\/\s*leg\b|split[- ]?squat|lunge|step[- ]?up|pistol|skater squat|cossack/.test(all) ? 'leg' : /\b(each|per|single|one|1)[- ]?(arm|hand)(ed)?\b|\/\s*arm\b|renegade row|landmine press|meadows row|kroc row/.test(all) ? 'arm' : 'side';
}

// Rest from the coach's text ("90s", "2 min", "60-90s", "1-2 min"): the low end.
export function restSecs(rest, timed) {
  const s = String(rest ?? '').trim().toLowerCase();
  const m = s.match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(s|sec|secs|second|seconds|min|mins|minute|minutes|m)?\b/);
  if (m) {
    const v = +m[1], unit = m[2] || (v <= 5 ? 'min' : 's');
    const secs = Math.round(/^m/.test(unit) ? v * 60 : v);
    if (secs >= 5 && secs <= 600) return secs;
  }
  return timed ? 30 : 90;
}

export const clock = secs => { const t = Math.max(0, Math.ceil(secs)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// ---- Sound (Web Audio). iPhone only allows it after a tap, so call unlockSound() from a button.
let ctx = null;
export function unlockSound() {
  try {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no sound available */ }
}
export function beep(kind = 'tick') {
  try {
    if (!ctx) return;
    const tones = kind === 'end' ? [[880, 0, 0.18], [880, 0.25, 0.18], [1175, 0.5, 0.45]] : kind === 'go' ? [[1175, 0, 0.35]] : [[660, 0, 0.12]];
    for (const [f, at, len] of tones) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + at;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + len + 0.05);
    }
    if (kind !== 'tick' && navigator.vibrate) navigator.vibrate(kind === 'end' ? [200, 100, 200] : 150);
  } catch { /* ignore */ }
}

// ---- Keep the screen on during a workout (where the phone allows it).
export async function keepAwake() {
  try {
    if (typeof navigator !== 'undefined' && navigator.wakeLock) return await navigator.wakeLock.request('screen');
  } catch { /* not allowed */ }
  return null;
}

// Current time in ms (a function so screens can call it from button handlers).
export const msNow = () => Date.now();
