// Link a finished session to one of your coach's planned sessions by hand, or unlink it.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 12 }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>
        {pd ? `Counts as: ${pd.title}` : 'Not linked to your plan (extra session)'}
      </Text>
      <Small>{pd ? `Planned ${fmtDay(pd.date)} · ${manual ? 'linked by you' : matchFor(pd, workouts)?.id === w.id ? 'matched by Pulse (same day and sport)' : 'same day but a different sport: a swap? Change the link if it belongs to another session'}` : manual === 'none' ? 'You marked it as extra.' : 'Nothing planned of this sport that day.'}</Small>
      {!open ? <Link title={pd ? 'Change link' : 'Link to a planned session'} onPress={() => setOpen(true)} /> : (
        <View style={{ marginTop: 4 }}>
          <Small>Which planned session was this? (a week either side)</Small>
          {choices.map(d => <Choice key={d.date} on={pd?.date === d.date} title={d.title} sub={`${fmtDay(d.date)} · ${d.min} min${d.intensity ? ` · ${d.intensity}` : ''}`} onPress={() => pick(d.date)} />)}
          {!choices.length && <Small style={{ marginTop: 6 }}>No planned sessions within a week of this one.</Small>}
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
