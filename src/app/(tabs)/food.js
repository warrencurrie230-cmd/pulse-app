// FOOD: log what you eat, see it against your targets, and tick off your coach's planned meals.
import { useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../../lib/store';
import { SLOTS, plannedMeals, readFood, targets, totals } from '../../lib/nutrition';
import { COACH_URL } from '../../lib/coachplan';
import { paste } from '../../lib/clipboard';
import { addDays, fmtDay, key, parse, today } from '../../lib/dates';
import FoodFinder from '../../components/FoodFinder';
import { Bar, Button, C, Card, Field, H2, H3, Row, Screen, Small, s as ui } from '../../components/ui';

const num = v => { const x = String(v ?? '').replace(',', '.').trim(); return x === '' || isNaN(+x) ? null : +x; };
const slotNow = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17 ? 'Snack' : h < 21 ? 'Dinner' : 'Snack'; };
const macroLine = f => `${f.kcal ?? '?'} kcal · P ${f.protein ?? '?'} · C ${f.carbs ?? '?'} · F ${f.fat ?? '?'}`;

function Chip({ on, label, onPress, onLongPress }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? C.plum : C.bg, borderWidth: 1.5, borderColor: on ? C.plum : C.line }}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

function Meter({ label, v, goal, unit }) {
  const over = v > goal * 1.05;
  return (
    <View style={{ marginTop: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '600', color: C.ink }}>{label}</Text>
        <Small style={over ? { color: C.mid } : null}>{v} / {goal} {unit}</Small>
      </Row>
      <Bar value={v} goal={goal} />
    </View>
  );
}

export default function Food() {
  const { data, metrics, addFood, deleteFood, saveMyFood, deleteMyFood, addWater } = useData();
  const [day, setDay] = useState(today());
  const [slot, setSlot] = useState(slotNow);
  const [form, setForm] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '', note: '' });
  const [pasted, setPasted] = useState(null); // photo meal message
  const [box, setBox] = useState(null); // text box when paste isn't allowed
  const [keep, setKeep] = useState(true);
  const [open, setOpen] = useState(null); // which planned meal shows its recipe
  const [err, setErr] = useState(null);

  const plan = data.coachPlan;
  const entries = data.food[day] || [];
  const tot = totals(entries), tg = targets(plan, day), planned = plannedMeals(plan, day);
  const water = metrics[day]?.water || 0, waterGoal = Math.round(tg.water * 4);
  const ate = name => entries.some(e => e.name === name);

  const add = () => {
    const name = form.name.trim();
    if (!name) return setErr('Give it a name first.');
    const f = { name, kcal: num(form.kcal), protein: num(form.protein), carbs: num(form.carbs), fat: num(form.fat) };
    if (f.kcal == null) return setErr('Add the calories (an estimate is fine).');
    const note = form.note.trim();
    addFood(day, { ...f, slot, ...(note ? { note } : {}) });
    if (keep) saveMyFood(note ? { ...f, note } : f);
    setForm({ name: '', kcal: '', protein: '', carbs: '', fat: '', note: '' }); setErr(null);
  };

  // A meal Pulse Coach worked out from a photo.
  const addPhotoMeal = text => {
    const m = readFood(text);
    if (!m) return setPasted({ bad: true, text: 'That isn’t a meal from Pulse Coach. In Pulse Coach → Food photo, tap Copy for Pulse, then try again.' });
    const sl = m.slot || slot;
    addFood(day, { name: m.name, slot: sl, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, note: m.note, fromPhoto: true });
    setBox(null);
    setPasted({ text: `Added ${m.name} (${m.kcal ?? '?'} kcal) to ${sl}.`, warn: m.allergyWarning });
  };
  const pasteMeal = async () => {
    try { const t = await paste(); if (t) return addPhotoMeal(t); } catch { /* fall through */ }
    setBox('');
  };

  return (
    <Screen title="Food">
      <Row style={{ justifyContent: 'space-between', marginTop: 4, flexWrap: 'nowrap' }}>
        <Button kind="ghost" title="‹" onPress={() => setDay(key(addDays(parse(day), -1)))} />
        <Text style={{ fontWeight: '700', fontSize: 17, color: C.ink }}>{day === today() ? 'Today' : fmtDay(day)}</Text>
        <Button kind="ghost" title="›" disabled={day >= today()} onPress={() => setDay(key(addDays(parse(day), 1)))} />
      </Row>

      <Card style={{ marginTop: 12 }}>
        <Text style={{ fontSize: 30, fontWeight: '800', color: C.ink }}>{tot.kcal.toLocaleString()}<Text style={{ fontSize: 15, color: C.mute }}> / {tg.kcal.toLocaleString()} kcal</Text></Text>
        <Bar value={tot.kcal} goal={tg.kcal} />
        <Small style={{ marginTop: 4 }}>{tot.kcal <= tg.kcal ? `${(tg.kcal - tot.kcal).toLocaleString()} kcal left` : `${(tot.kcal - tg.kcal).toLocaleString()} kcal over`} · {tg.fromCoach ? `${tg.training ? 'training' : 'rest'} day targets from your coach` : 'default targets: get yours from the Coach'}</Small>
        <Meter label="Protein" v={tot.protein} goal={tg.protein} unit="g" />
        <Meter label="Carbs" v={tot.carbs} goal={tg.carbs} unit="g" />
        <Meter label="Fat" v={tot.fat} goal={tg.fat} unit="g" />
        <Row style={{ marginTop: 14, justifyContent: 'space-between' }}>
          <Small>Water {water} / {waterGoal} glasses</Small>
          <Button kind="dark" title="+1 glass" onPress={() => addWater(day)} />
        </Row>
      </Card>

      {planned.length > 0 && (<>
        <H2>Your coach’s meals</H2>
        <Card>
          {planned.map((m, i) => (
            <View key={i} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <Row style={{ flexWrap: 'nowrap' }}>
                <Pressable style={{ flex: 1 }} onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button" accessibilityLabel={`${m.name}, show recipe`}>
                  <Small style={{ fontSize: 12 }}>{m.slot}</Small>
                  <Text style={{ fontWeight: '700', color: C.ink }}>{m.name}</Text>
                  <Small>{macroLine(m)} · {open === i ? 'hide recipe' : 'recipe'}</Small>
                </Pressable>
                {ate(m.name)
                  ? <Text style={{ color: C.go, fontWeight: '700' }}>✓ Eaten</Text>
                  : <Button kind="ghost" title="Ate this" onPress={() => addFood(day, { name: m.name, slot: m.slot, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, planned: true })} />}
              </Row>
              {open === i && (
                <View style={{ marginTop: 6 }}>
                  {m.ingredients.map((x, n) => <Small key={n}>• {x}</Small>)}
                  {m.method ? <Text style={{ color: C.ink, marginTop: 6, fontSize: 14 }}>{m.method}</Text> : null}
                </View>
              )}
            </View>
          ))}
        </Card>
        {plan.mealPlan.shopping.length > 0 && <Button kind="ghost" title="Shopping list" style={{ marginTop: 10 }} onPress={() => router.push('/shopping')} />}
      </>)}
      {!planned.length && (
        <Pressable onPress={() => router.push('/coach')} style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 12 }}>
          <Small>{plan?.mealPlan ? 'No planned meals for this day.' : 'Want meals planned for you?'} Open Pulse Coach → Meals, then copy your plan back into the Coach tab.</Small>
        </Pressable>
      )}

      <H2>Eaten</H2>
      <Card>
        {entries.length === 0 && <Small>Nothing logged yet.</Small>}
        {SLOTS.map(sl => {
          const list = entries.filter(e => e.slot === sl);
          if (!list.length) return null;
          const t = totals(list);
          return (
            <View key={sl} style={{ marginBottom: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}><H3>{sl}</H3><Small>{t.kcal} kcal · {t.protein} g protein</Small></Row>
              {list.map(e => (
                <Row key={e.id} style={{ flexWrap: 'nowrap', paddingVertical: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.ink }}>{e.fromPhoto ? '📷 ' : ''}{e.name}</Text>
                    <Small style={{ fontSize: 12 }}>{macroLine(e)}</Small>
                    {e.note ? <Small style={{ fontSize: 12 }} numberOfLines={3}>{e.note}</Small> : null}
                  </View>
                  <Pressable onPress={() => deleteFood(day, e.id)} accessibilityLabel={`Remove ${e.name}`} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 22, color: C.mute }}>×</Text>
                  </Pressable>
                </Row>
              ))}
            </View>
          );
        })}
      </Card>

      <H2>Snap a meal</H2>
      <Card>
        <Small>Take a photo and describe what’s in it. Claude works out the calories and macros, and checks for your allergens.</Small>
        <Small style={{ marginTop: 6 }}>1. Open Pulse Coach → Food photo. 2. Take the photo, describe it, tap Work out calories. 3. Tap Copy for Pulse, come back here and tap Paste meal.</Small>
        <Row style={{ marginTop: 12 }}>
          <Button kind="ghost" title="Open Pulse Coach" onPress={() => Linking.openURL(COACH_URL)} />
          <Button title="Paste meal from coach" onPress={pasteMeal} />
        </Row>
        {box != null && (<>
          <Small style={{ marginTop: 10 }}>Your phone didn’t let Pulse read the clipboard. Press and hold in the box, tap Paste, then Add.</Small>
          <TextInput value={box} onChangeText={setBox} multiline placeholder="Paste here" placeholderTextColor="#a59ca8" accessibilityLabel="Paste meal here" style={[ui.input, { minHeight: 70, marginTop: 6 }]} />
          <Button title="Add" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => addPhotoMeal(box)} />
        </>)}
        {pasted && <Text style={{ color: pasted.bad ? C.low : C.go, marginTop: 10, fontWeight: '600' }}>{pasted.text}</Text>}
        {pasted?.warn && <Text style={{ color: C.low, marginTop: 4 }}>⚠ {pasted.warn}</Text>}
      </Card>

      <H2>Add food</H2>
      <Card>
        <Row>{SLOTS.map(sl => <Chip key={sl} label={sl} on={slot === sl} onPress={() => setSlot(sl)} />)}</Row>
        {data.myFoods.length > 0 && (<>
          <Small style={{ marginTop: 14 }}>My foods: tap to add to {slot}. Press and hold to remove from the list.</Small>
          <Row style={{ marginTop: 8 }}>
            {data.myFoods.slice(0, 24).map(f => (
              <Chip key={f.name} label={`${f.name} · ${f.kcal ?? '?'}`} onPress={() => addFood(day, { ...f, slot })} onLongPress={() => deleteMyFood(f.name)} />
            ))}
          </Row>
        </>)}
        <FoodFinder slot={slot} onAdd={e => { addFood(day, { ...e, slot }); if (keep) saveMyFood(e); }} />
        <H3 style={{ marginTop: 18 }}>Or type it in yourself</H3>
        <View style={{ marginTop: 8, gap: 10 }}>
          <Field label="Food" value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} placeholder="e.g. Greek yoghurt and berries" style={{ minWidth: 0 }} />
          <Row style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
            <Field label="kcal" value={form.kcal} onChangeText={v => setForm(f => ({ ...f, kcal: v }))} keyboardType="number-pad" style={{ minWidth: 0 }} />
            <Field label="Protein g" value={form.protein} onChangeText={v => setForm(f => ({ ...f, protein: v }))} keyboardType="decimal-pad" style={{ minWidth: 0 }} />
          </Row>
          <Row style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
            <Field label="Carbs g" value={form.carbs} onChangeText={v => setForm(f => ({ ...f, carbs: v }))} keyboardType="decimal-pad" style={{ minWidth: 0 }} />
            <Field label="Fat g" value={form.fat} onChangeText={v => setForm(f => ({ ...f, fat: v }))} keyboardType="decimal-pad" style={{ minWidth: 0 }} />
          </Row>
          <Field label="Description / ingredients (optional)" value={form.note} onChangeText={v => setForm(f => ({ ...f, note: v }))} placeholder="e.g. 2 eggs, 1 slice wholemeal toast, butter" multiline style={{ minWidth: 0 }} />
        </View>
        <Pressable onPress={() => setKeep(k => !k)} accessibilityRole="checkbox" accessibilityState={{ checked: keep }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, minHeight: 44 }}>
          <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: keep ? C.go : C.line, backgroundColor: keep ? C.go : C.bg, alignItems: 'center', justifyContent: 'center' }}>
            {keep && <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text>}
          </View>
          <Text style={{ color: C.ink }}>Save to My foods for next time</Text>
        </Pressable>
        {err && <Text style={{ color: C.low, marginTop: 6 }}>{err}</Text>}
        <Button title={`Add to ${slot}`} style={{ marginTop: 10 }} onPress={add} />
        <Small style={{ marginTop: 10 }}>Tip: food labels give values per 100 g. For 150 g, multiply them by 1.5.</Small>
      </Card>
    </Screen>
  );
}
