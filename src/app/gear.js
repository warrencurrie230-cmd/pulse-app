// GEAR: shoes and bike parts, the kilometres on them, and when to replace them.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { GEAR_KINDS, gearKm, inUse } from '../lib/gear';
import { fmtDay, today } from '../lib/dates';
import { Button, C, Card, Field, H2, Row, Small } from '../components/ui';

function Chip({ on, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

function Editor({ g, onSave, onCancel }) {
  const [f, setF] = useState({ kind: g?.kind || 'shoes', name: g?.name || '', startKm: g ? String(g.startKm || 0) : '', limit: g ? String(g.limit) : String(GEAR_KINDS.shoes.limit), sport: g?.sport || 'Run', indoor: !!g?.indoor, from: g?.periods?.[0]?.from || today() });
  const [err, setErr] = useState(null);
  const set = p => setF(x => ({ ...x, ...p }));
  const kind = k => set({ kind: k, limit: String(GEAR_KINDS[k].limit), sport: k === 'other' ? f.sport : GEAR_KINDS[k].sport });
  const save = () => {
    if (!f.name.trim()) return setErr('Give it a name, e.g. Nike Pegasus 41.');
    const lim = +f.limit, start = +(f.startKm || 0);
    if (!lim || lim < 10) return setErr('Set the distance it should last, in km.');
    if (isNaN(start) || start < 0) return setErr('Kilometres already on it: a number, or 0 for new.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.from)) return setErr('Date as year-month-day.');
    onSave({ ...(g || {}), id: g?.id || Date.now().toString(36), kind: f.kind, name: f.name.trim(), sport: f.sport, limit: lim, startKm: start, indoor: f.sport === 'Bike' && f.indoor, from: f.from,
      ...(g ? { periods: (g.periods || []).map((p, i) => (i === 0 ? { ...p, from: f.from } : p)) } : {}) });
  };
  return (
    <Card style={{ marginTop: 10, gap: 10 }}>
      <Row>{Object.entries(GEAR_KINDS).map(([k, v]) => <Chip key={k} label={v.label} on={f.kind === k} onPress={() => kind(k)} />)}</Row>
      {f.kind === 'other' && <Row>{['Run', 'Bike', 'Swim'].map(s => <Chip key={s} label={`Counts ${s.toLowerCase()}s`} on={f.sport === s} onPress={() => set({ sport: s })} />)}</Row>}
      <Field label="Name" value={f.name} onChangeText={v => set({ name: v })} placeholder={f.kind === 'shoes' ? 'e.g. Nike Pegasus 41' : 'e.g. Road bike tyres'} style={{ minWidth: 0 }} />
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <Field label="Km already on it" value={f.startKm} onChangeText={v => set({ startKm: v })} keyboardType="decimal-pad" placeholder="0 if new" style={{ minWidth: 0 }} />
        <Field label="Replace at (km)" value={f.limit} onChangeText={v => set({ limit: v })} keyboardType="number-pad" style={{ minWidth: 0 }} />
      </Row>
      <Field label="Counting sessions from (YYYY-MM-DD)" value={f.from} onChangeText={v => set({ from: v })} style={{ minWidth: 0 }} />
      {f.sport === 'Bike' && <Chip label={f.indoor ? '✓ Count indoor trainer rides too' : 'Count indoor trainer rides too'} on={f.indoor} onPress={() => set({ indoor: !f.indoor })} />}
      {GEAR_KINDS[f.kind].why ? <Small>{GEAR_KINDS[f.kind].why}</Small> : null}
      {err && <Text style={{ color: C.low }}>{err}</Text>}
      <Row><Button title="Save" onPress={save} /><Button kind="ghost" title="Cancel" onPress={onCancel} /></Row>
    </Card>
  );
}

function GearItem({ r, onUse, onEdit, onRetire, onDelete }) {
  const pct = r.g.limit ? Math.min(100, Math.round((r.km / r.g.limit) * 100)) : 0;
  const col = pct >= 100 ? C.low : pct >= 90 ? C.mid : C.go;
  return (
    <Card style={{ marginTop: 10, opacity: r.g.retired ? 0.65 : 1 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>{r.g.name}</Text>
          <Small style={{ fontSize: 13 }}>{GEAR_KINDS[r.g.kind]?.label}{r.on ? ' · in use' : r.g.retired ? ' · retired' : ' · not in use'}{r.last ? ` · last used ${fmtDay(r.last)}` : ''}</Small>
        </View>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{Math.round(r.km).toLocaleString()} km</Text>
      </Row>
      {!r.g.retired && (<>
        <View style={{ height: 8, backgroundColor: C.line, borderRadius: 4, marginTop: 8 }}><View style={{ height: 8, width: `${pct}%`, backgroundColor: col, borderRadius: 4 }} /></View>
        <Small style={{ marginTop: 4, color: pct >= 90 ? col : C.mute }}>{pct >= 100 ? `Past its ${r.g.limit.toLocaleString()} km: time to replace it.` : pct >= 90 ? `${Math.round(r.g.limit - r.km)} km left: get a replacement ready.` : `${Math.round(r.g.limit - r.km).toLocaleString()} km left of ${r.g.limit.toLocaleString()}.`} {r.n} session{r.n === 1 ? '' : 's'} counted.</Small>
      </>)}
      <Row style={{ gap: 16, marginTop: 6 }}>
        {!r.on && !r.g.retired && <Pressable onPress={() => onUse(r.g.id)} hitSlop={8}><Text style={{ color: C.coral, fontWeight: '700' }}>Use this now</Text></Pressable>}
        {!r.g.retired && <Pressable onPress={() => onEdit(r.g.id)} hitSlop={8}><Text style={{ color: C.coral, fontWeight: '600' }}>Edit</Text></Pressable>}
        {!r.g.retired && <Pressable onPress={() => onRetire(r.g.id)} hitSlop={8}><Text style={{ color: C.mute }}>{r.g.kind === 'service' ? 'Done (serviced)' : 'Retire'}</Text></Pressable>}
        {r.g.retired && <Pressable onPress={() => onDelete(r.g.id)} hitSlop={8}><Text style={{ color: C.mute }}>Remove</Text></Pressable>}
      </Row>
    </Card>
  );
}

export default function Gear() {
  const { data, workouts, saveGear, wearGear, retireGear, deleteGear } = useData();
  const [edit, setEdit] = useState(null);
  const gear = data.gear || [];
  const rows = gear.map(g => ({ g, ...gearKm(g, workouts), on: inUse(g) }));
  const active = rows.filter(r => !r.g.retired), old = rows.filter(r => r.g.retired);
  const editing = edit && edit !== 'new' ? gear.find(g => g.id === edit) : null;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Small>Pulse adds the distance of every run (for shoes) or ride (for bike parts) from your synced sessions while an item is in use. With two pairs of shoes, tap “Use this now” on the pair you’re wearing.</Small>
      {edit ? <Editor key={edit} g={editing} onSave={g => { saveGear(g); setEdit(null); }} onCancel={() => setEdit(null)} />
        : <Button title="+ Add shoes or bike parts" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => setEdit('new')} />}
      {!gear.length && !edit && <Small style={{ marginTop: 10 }}>Nothing yet. Start with your running shoes: add the km already on them (Garmin Connect or Strava may show it), or 0 if they’re new.</Small>}
      {active.map(r => <GearItem key={r.g.id} r={r} onUse={wearGear} onEdit={setEdit} onRetire={retireGear} onDelete={deleteGear} />)}
      {old.length > 0 && (<><H2>Retired</H2>{old.map(r => <GearItem key={r.g.id} r={r} onUse={wearGear} onEdit={setEdit} onRetire={retireGear} onDelete={deleteGear} />)}</>)}
      <Small style={{ marginTop: 12 }}>Sessions only count once they’re synced from intervals.icu, from the date you set. Indoor rides on the trainer don’t count for bike parts unless you turn that on.</Small>
    </ScrollView>
  );
}
