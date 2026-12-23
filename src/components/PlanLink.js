// Link a finished session to one of your coach's planned sessions by hand, or unlink it.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { fmtDay } from '../lib/dates';
import { linkChoices, linkOf, matchFor, sessionChoices } from '../lib/compliance';
import { C, Small } from './ui';

function Choice({ title, sub, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, marginTop: 6, minHeight: 44, borderWidth: 1.5, borderColor: on ? C.go : C.line, backgroundColor: C.bg }}>
      <Text style={{ color: C.ink, fontWeight: '600' }}>{on ? '✓ ' : ''}{title}</Text>
      {sub ? <Small>{sub}</Small> : null}
    </Pressable>
  );
}

const Link = ({ title, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
    <Text style={{ color: C.coral, fontWeight: '700' }}>{title}</Text>
  </Pressable>
);

// On a session's review: which planned session it counts as, and a way to change that.
export function SessionLink({ w, plan, pd, workouts, onLink }) {
  const [open, setOpen] = useState(false);
  if (!plan) return null;
  const manual = linkOf(w.id);
  const choices = linkChoices(plan, w);
  const pick = to => { onLink(w.id, to); setOpen(false); };
  // Other sessions that day this one could be part of (e.g. a rower warm-up before a gym session).
  const sameDay = workouts.filter(x => x.date === w.date && x.id !== w.id && !x.partOf);
  const main = w.partOf ? workouts.find(x => x.id === w.partOf) : null;
  if (main) return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 12 }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>Part of: {main.name}</Text>
      <Small>Its time counts towards that session (e.g. as its warm-up), so it isn’t compared with the plan on its own.</Small>
      <View style={{ flexDirection: 'row', gap: 18 }}>
        <Link title={`Open ${main.name}`} onPress={() => router.push(`/review/${main.id}`)} />
        <Link title="Unlink" onPress={() => onLink(w.id, null)} />
      </View>
    </View>
  );
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 12 }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>
        {pd ? `Counts as: ${pd.title}` : 'Not linked to your plan (extra session)'}
      </Text>
      <Small>{pd ? `Planned ${fmtDay(pd.date)} · ${manual ? 'linked by you' : matchFor(pd, workouts)?.id === w.id ? 'matched by Pulse (same day and sport)' : 'same day but a different sport: a swap? Change the link if it belongs to another session'}` : manual === 'none' ? 'You marked it as extra.' : 'Nothing planned of this sport that day.'}</Small>
      {!open ? <Link title={pd ? 'Change link' : 'Link to a planned session'} onPress={() => setOpen(true)} /> : (
        <View style={{ marginTop: 4 }}>
          <Small>Which planned session was this? (a week either side)</Small>
          {choices.map(d => <Choice key={d.id} on={pd?.id === d.id} title={d.title} sub={`${fmtDay(d.date)}${d.when ? ` ${d.when}` : ''} · ${d.min} min${d.intensity ? ` · ${d.intensity}` : ''}`} onPress={() => pick(d.id)} />)}
          {!choices.length && <Small style={{ marginTop: 6 }}>No planned sessions within a week of this one.</Small>}
          {sameDay.length > 0 && <Small style={{ marginTop: 10 }}>Or was it part of another session that day, e.g. a warm-up recorded separately on your watch?</Small>}
          {sameDay.map(x => <Choice key={'with' + x.id} title={`Part of ${x.name}`} sub={`${x.min ?? '?'} min${x.km ? ` · ${Math.round(x.km * 10) / 10} km` : ''} · its time is added to that session`} onPress={() => pick('with:' + x.id)} />)}
          <Choice on={manual === 'none'} title="Extra session: not part of the plan" onPress={() => pick('none')} />
          {manual && <Choice title="Let Pulse decide again" sub="Matches by date and sport" onPress={() => pick(null)} />}
          <Link title="Cancel" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
}

// On a planned day: link a finished session to it, or unlink the one that's there.
export function DayLink({ pd, match, workouts, onLink }) {
  const [open, setOpen] = useState(false);
  if (!pd || pd.type === 'rest') return null;
  const choices = sessionChoices(pd, workouts).filter(w => w.id !== match?.id);
  const pick = id => { onLink(id, pd.date); setOpen(false); };
  return (
    <View style={{ marginTop: 8 }}>
      {match ? (
        <Small>Done: {match.name}{match.date !== pd.date ? ` (on ${fmtDay(match.date)})` : ''} · {linkOf(match.id) ? 'linked by you' : 'matched by Pulse'}</Small>
      ) : null}
      {!open ? (
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {(choices.length > 0) && <Link title={match ? 'Link a different session' : 'Link a session to this'} onPress={() => setOpen(true)} />}
          {match && <Link title="Unlink" onPress={() => onLink(match.id, 'none')} />}
        </View>
      ) : (
        <View>
          <Small>Which session was {pd.title}? (3 days either side)</Small>
          {choices.map(w => <Choice key={w.id} title={w.name} sub={`${fmtDay(w.date)} · ${w.min ?? '?'} min${w.km ? ` · ${Math.round(w.km * 10) / 10} km` : ''}`} onPress={() => pick(w.id)} />)}
          <Link title="Cancel" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
}

// Merge: the same session recorded twice (Pulse's workout timer and your watch, or an app and a bike computer).
export function MergeLink({ w, workouts, onMerge, onUnmerge, startOpen }) {
  const [open, setOpen] = useState(!!startOpen);
  const same = workouts.filter(x => x.date === w.date && x.id !== w.id && !x.partOf);
  if (w.merged?.length) return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 12 }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>Merged into one session</Text>
      {w.merged.map(m => (
        <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Small style={{ flex: 1 }}>Includes “{m.name}”{m.sets ? ` (${m.sets} sets logged in Pulse)` : m.min ? ` (${m.min} min)` : ''}{m.source === 'intervals' ? ' from your watch' : ''}.</Small>
          <Link title="Unmerge" onPress={() => onUnmerge(m.id)} />
        </View>
      ))}
    </View>
  );
  if (!same.length) return null;
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 12 }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>Same session recorded twice?</Text>
      <Small>e.g. you logged it with Pulse’s workout timer and your watch recorded it too. Merging makes it one session: your watch’s time and heart rate, plus the sets you logged. Nothing is deleted; you can unmerge it.</Small>
      {!open ? <Link title="Merge with another session" onPress={() => setOpen(true)} /> : (
        <View style={{ marginTop: 4 }}>
          {same.map(x => <Choice key={x.id} title={`Merge with ${x.name}`} sub={`${x.min ?? '?'} min${x.sets?.length ? ` · ${x.sets.length} sets` : ''}${x.hr ? ` · ${x.hr} bpm` : ''}${x.source === 'intervals' ? ' · from your watch' : ' · logged in Pulse'}`} onPress={() => { const keep = onMerge(w.id, x.id); setOpen(false); if (keep && keep !== w.id) router.replace(`/review/${keep}`); }} />)}
          <Link title="Cancel" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
}
