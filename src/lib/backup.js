// Backup and restore: everything Pulse keeps on this phone, as one file you can save to Files or iCloud Drive.
// The intervals.icu API key is never included: you type it again after restoring.
import { Platform } from 'react-native';
import { key } from './dates';

// Kept out of the file: the weather forecast (it's fetched fresh).
const SKIP = ['wx'];

export function makeBackup(data) {
  const out = {};
  for (const [k, v] of Object.entries(data)) if (!SKIP.includes(k)) out[k] = v;
  return JSON.stringify({ pulseBackup: 1, made: Date.now(), data: out });
}

// Returns the saved data, or throws with a plain-English reason.
export function readBackup(text) {
  let o;
  try { const s = String(text || ''); o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch { throw new Error('That isn’t a Pulse backup file. Choose the file named pulse-backup-….json.'); }
  if (!o || o.pulseBackup !== 1 || !o.data || typeof o.data !== 'object') throw new Error('That isn’t a Pulse backup file. Choose the file named pulse-backup-….json.');
  return { made: o.made || null, data: o.data };
}

// How much is in a backup, in words, so you can check it before restoring.
export function backupSummary(d) {
  const n = x => (Array.isArray(x) ? x.length : x && typeof x === 'object' ? Object.keys(x).length : 0);
  const food = Object.values(d.food || {}).reduce((a, x) => a + (x?.length || 0), 0);
  return [`${n(d.workouts)} logged workouts`, `${n(d.activities)} synced activities`, `${food} food entries`, `${n(d.coachReviews)} coach reviews`, `${n(d.checkins)} weekly analyses`, d.coachPlan ? `plan “${d.coachPlan.name}”` : 'no plan'].join(', ');
}

// Days since the last backup (null if never).
export const backupAge = d => (d.lastBackup ? Math.max(0, Math.floor((Date.now() - d.lastBackup) / 86400000)) : null);
// A nudge for Today once there's something worth keeping and no backup for 7 days.
export function backupDue(d) {
  const has = (d.workouts?.length || 0) + Object.keys(d.food || {}).length + Object.keys(d.coachReviews || {}).length + (d.coachPlan ? 1 : 0);
  const age = backupAge(d);
  if (has < 3 || (age != null && age < 7)) return null;
  return age == null ? 'You haven’t backed up Pulse yet. It only lives on this phone: save a copy to Google Drive.' : `Your last backup was ${age} days ago. Back up weekly to Google Drive.`;
}

// Save the file: the share sheet on iPhone (Save to Files, iCloud Drive, AirDrop), or a download elsewhere.
export async function saveBackupFile(text) {
  const name = `pulse-backup-${key(new Date())}.json`;
  if (Platform.OS !== 'web') throw new Error('Saving a file works in the browser version.');
  const file = typeof File !== 'undefined' ? new File([text], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Pulse backup' }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

// Ask for a backup file and return its text (browser only). Resolves null if nothing was chosen.
export function pickBackupFile() {
  return new Promise(resolve => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json,text/plain';
    i.onchange = () => { const f = i.files?.[0]; if (!f) return resolve(null); f.text().then(resolve, () => resolve(null)); };
    i.click();
  });
}
