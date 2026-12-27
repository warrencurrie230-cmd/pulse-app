// Your planned sessions as a calendar file (.ics) for the iPhone (or any) calendar: one all-day event per session.
// Each session keeps the same id, so adding the file again updates sessions instead of doubling them (in most calendar apps).
import { addDays, key, parse } from './dates';
import { planDays } from './coachplan';

const ICON = { run: '🏃', bike: '🚴', swim: '🏊', strength: '🏋️', mobility: '🧘', sport: '🏅' };
// iCalendar text: escape \ ; , and new lines, and fold long lines at 74 characters.
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// (by whole characters, 60 at a time, so an emoji is never cut in half)
const fold = line => { const ch = Array.from(line), out = []; for (let i = 0; i < ch.length; i += 60) out.push((i ? ' ' : '') + ch.slice(i, i + 60).join('')); return out.join('\r\n'); };
const ymd = k => k.replace(/-/g, '');

export function planIcs(plan, from, days = 42) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pulse//Training plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Pulse training'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  let n = 0;
  for (let i = 0; i < days; i++) {
    const k = key(addDays(parse(from), i));
    if (plan.end && k > plan.end) break;
    for (const d of planDays(plan, k)) {
      n++;
      const desc = [d.intensity, d.target, d.steps ? `Steps:\n${d.steps}` : ''].filter(Boolean).join('\n\n') || 'From your Pulse plan.';
      lines.push('BEGIN:VEVENT', `UID:pulse-${d.id || k + '-' + n}@pulse-app`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(k)}`, `DTEND;VALUE=DATE:${ymd(key(addDays(parse(k), 1)))}`,
        `SUMMARY:${esc(`${ICON[d.type] || '💪'} ${d.title}${d.min ? ` · ${d.min} min` : ''}`)}`, `DESCRIPTION:${esc(desc)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return { text: lines.map(fold).join('\r\n') + '\r\n', count: n };
}
