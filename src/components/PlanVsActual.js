// Plan vs actual: the comparison card in a session review, and the week's done/missed strip.
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button, C, Card, Row, Small } from './ui';
import { zoneColor } from '../lib/performance';
import { watchMatch } from '../lib/sessionreport';

const MARK = { go: ['✓', C.go], mid: ['~', C.mid], low: ['✗', C.low] };
const LABEL = { go: 'On plan', mid: 'Partly to plan', low: 'Off plan' };

const norm = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
const num = v => { const x = String(v ?? '').replace(',', '.').trim(); return x === '' || isNaN(+x) ? null : +x; };
const box = { borderWidth: 1.5, borderColor: C.line, borderRadius: 10, backgroundColor: '#fff', paddingHorizontal: 10, minHeight: 40, color: C.ink, fontSize: 15 };

// One exercise in the review: what was planned, what was logged, your comment, and an editor for both.
function ExerciseRow({ l, item, sets, note, onSave, watch }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [text, setText] = useState('');
  const start = () => {
    const plan = String(item?.reps ?? '').trim(), first = /^\d+\s*[-–]\s*\d+$/.test(plan) ? plan.match(/\d+/)[0] : plan; // "6-8" starts at 6; "30 m" stays
    // Nothing logged yet: start from what the watch recorded for this exercise, else from the plan.
    const fromWatch = !sets.length && watch?.sets ? Array.from({ length: watch.sets }, () => ({ r: watch.reps ? String(Math.round(watch.reps / watch.sets)) : first, w: watch.kg ? String(watch.kg) : '' })) : null;
    setRows(sets.length ? sets.map(s => ({ r: String(s.r ?? ''), w: s.w ? String(s.w) : '' })) : fromWatch ||
      Array.from({ length: Math.max(1, +item?.sets || 1) }, () => ({ r: first, w: item?.weight ? String(item.weight) : '' })));
    setText(note || ''); setOpen(true);
  };
  const set = (i, patch) => setRows(rs => rs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = () => { onSave(rows.filter(x => String(x.r).trim()).map(x => ({ r: num(x.r) ?? x.r.trim(), w: num(x.w) ?? 0 })), text); setOpen(false); };
  return (
    <View style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 14, fontWeight: '600' }}>{l.name}</Text>
          <Small style={{ fontSize: 12 }}>{l.extra ? `Extra, not in the plan · ${l.actual}` : `Planned ${l.plan} · ${l.actual === 'not logged' ? 'no sets logged' : `you did ${l.actual}`}`}</Small>
        </View>
        {onSave && !open && <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={`Edit sets and comment for ${l.name}`} style={{ paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: C.coral, fontWeight: '700' }}>Edit</Text></Pressable>}
        <Text style={{ width: 22, textAlign: 'right', color: MARK[l.status][1], fontWeight: '800' }}>{MARK[l.status][0]}</Text>
      </Row>
      {watch && !sets.length && !open ? <Small style={{ fontSize: 12 }}>⌚ Watch recorded {watch.sets} set{watch.sets > 1 ? 's' : ''}{watch.reps ? `, ${watch.reps} reps` : ''}{watch.kg ? `, up to ${watch.kg} kg` : ''}: tap Edit to use it.</Small> : null}
      {note && !open ? <Small style={{ marginTop: 4, color: C.ink, fontStyle: 'italic' }}>💬 {note}</Small> : null}
      {open && (
        <View style={{ marginTop: 8, gap: 6 }}>
          {rows.map((x, i) => (
            <Row key={i} style={{ flexWrap: 'nowrap', gap: 8 }}>
              <Small style={{ width: 44 }}>Set {i + 1}</Small>
              <TextInput value={x.r} onChangeText={v => set(i, { r: v })} placeholder="reps" placeholderTextColor="#a59ca8" accessibilityLabel={`${l.name} set ${i + 1} reps`} style={[box, { flex: 1 }]} />
              <TextInput value={x.w} onChangeText={v => set(i, { w: v })} placeholder="kg" keyboardType="decimal-pad" placeholderTextColor="#a59ca8" accessibilityLabel={`${l.name} set ${i + 1} kg`} style={[box, { width: 70 }]} />
              <Pressable onPress={() => setRows(rs => rs.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove set ${i + 1}`} style={{ padding: 6 }}><Text style={{ color: C.low, fontWeight: '800' }}>✕</Text></Pressable>
            </Row>
          ))}
          <Pressable onPress={() => setRows(rs => [...rs, rs.length ? { ...rs[rs.length - 1] } : { r: '', w: '' }])} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}><Text style={{ color: C.coral, fontWeight: '700' }}>+ Add set</Text></Pressable>
          <Small>Reps, or a distance or time such as 30 m or 45 s. Leave kg empty for body weight.</Small>
          <TextInput value={text} onChangeText={setText} placeholder="Comment: how it felt, form, pain, what to change…" placeholderTextColor="#a59ca8" multiline accessibilityLabel={`${l.name} comment`} style={[box, { minHeight: 64, paddingTop: 8, textAlignVertical: 'top' }]} />
          <Row>
            <Button title="Save" onPress={save} />
            <Button kind="ghost" title="Cancel" onPress={() => setOpen(false)} />
          </Row>
        </View>
      )}
    </View>
  );
}


// Two stacked bars, planned on top and done below, in the same zone colours.
function ZoneCompare({ z }) {
  const bar = (mins, label) => {
    const all = mins.reduce((a, b) => a + (b || 0), 0);
    return (
      <View style={{ marginTop: 6 }}>
        <Small style={{ fontSize: 12 }}>{label} · {Math.round(all)} min</Small>
        <View style={{ flexDirection: 'row', height: 14, gap: 2, borderRadius: 4, overflow: 'hidden', marginTop: 2, backgroundColor: all ? 'transparent' : C.line }}>
          {mins.map((m, i) => (m > 0 ? <View key={i} style={{ flex: m, backgroundColor: zoneColor(i) }} /> : null))}
        </View>
      </View>
    );
  };
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ fontWeight: '700', color: C.ink }}>Zones ({z.unit})</Text>
      {bar(z.plan, 'Planned')}
      {bar(z.actual, 'Done')}
      <Row style={{ marginTop: 6, gap: 10 }}>
        {[0, 1, 2, 3, 4].map(i => (
          <Row key={i} style={{ gap: 4, flexWrap: 'nowrap' }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: zoneColor(i) }} /><Small style={{ fontSize: 12 }}>Z{i + 1}{i === 4 ? '+' : ''}</Small></Row>
        ))}
      </Row>
    </View>
  );
}

export function PlanVsActual({ cmp, w, onSaveLift, watch }) {
  if (!cmp) return null;
  const pd = cmp.planned;
  return (
    <Card>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Small>Planned</Small>
          <Text style={{ fontWeight: '700', color: C.ink, fontSize: 16 }}>{pd.title}</Text>
          {pd.intensity ? <Small>{pd.intensity}</Small> : null}
        </View>
        {cmp.score != null && (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 30, fontWeight: '800', color: C.ink }}>{cmp.score}%</Text>
            <Text style={{ color: C[cmp.lvl], fontWeight: '700', fontSize: 13 }}>{MARK[cmp.lvl][0]} {LABEL[cmp.lvl]}</Text>
          </View>
        )}
      </Row>
      <Text style={{ color: C.ink, marginTop: 8 }}>{cmp.summary}</Text>

      {cmp.rows.length > 0 && (
        <View style={{ marginTop: 10 }}>
          <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
            <Small style={{ flex: 1.3, fontSize: 12 }} />
            <Small style={{ flex: 1, fontSize: 12, textAlign: 'right' }}>Planned</Small>
            <Small style={{ flex: 1, fontSize: 12, textAlign: 'right' }}>Done</Small>
            <View style={{ width: 22 }} />
          </Row>
          {cmp.rows.map(r => (
            <Row key={r.label} style={{ flexWrap: 'nowrap', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
              <Text style={{ flex: 1.3, color: C.ink, fontSize: 14 }}>{r.label}</Text>
              <Text style={{ flex: 1, textAlign: 'right', color: C.mute, fontSize: 14, fontVariant: ['tabular-nums'] }}>{r.plan}</Text>
              <Text style={{ flex: 1, textAlign: 'right', color: C.ink, fontWeight: '600', fontSize: 14, fontVariant: ['tabular-nums'] }}>{r.actual}</Text>
              <Text style={{ width: 22, textAlign: 'right', color: r.status ? MARK[r.status][1] : C.mute, fontWeight: '800' }}>{r.status ? MARK[r.status][0] : ''}</Text>
            </Row>
          ))}
        </View>
      )}
      {cmp.zones && <ZoneCompare z={cmp.zones} />}
      {cmp.lifts && (
        <View style={{ marginTop: 12 }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>Exercises</Text>
          {cmp.lifts.map(l => (
            <ExerciseRow key={l.name} l={l} item={pd.items?.find(it => norm(it.name) === norm(l.name))}
              sets={(w?.sets || []).filter(x => norm(x.ex) === norm(l.name))} note={w?.exNotes?.[l.name]} watch={watchMatch(l.name, watch)}
              onSave={w && onSaveLift ? (sets, note) => onSaveLift(w.id, l.name, sets, note) : null} />
          ))}
          <Small style={{ marginTop: 6 }}>{watch?.length ? 'Garmin guesses your exercises from wrist movement, so check what it recorded (⌚).' : 'Your watch records the time, not the exercises.'} Tap Edit to log the sets you did and add a comment; ✗ means none are logged yet. The exercises count towards the score once you’ve logged some sets.</Small>
        </View>
      )}
      {!cmp.zones && ['run', 'bike', 'swim'].includes(pd.type) && <Small style={{ marginTop: 10 }}>No zone data for this session yet, so intensity can’t be compared. It comes with heart rate, pace or power from your watch.</Small>}
    </Card>
  );
}
