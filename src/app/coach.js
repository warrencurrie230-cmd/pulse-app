// COACH: bring in the plan from Pulse Coach, and copy your data back to it for reviews.
import { useState } from 'react';
import { Linking, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useData } from '../lib/store';
import { coachExport } from '../lib/coachplan';
import { fmtDay } from '../lib/dates';
import { Button, C, Card, H2, H3, Row, Small, s } from '../components/ui';

export const COACH_URL = 'https://claude.ai/artifact/CB1mW6smyYmtHLN7gG3iUt';

async function copy(text) {
  // On the web, the browser's own clipboard is the most reliable.
  if (Platform.OS === 'web' && globalThis.navigator?.clipboard) { await navigator.clipboard.writeText(text); return; }
  await Clipboard.setStringAsync(text);
}
async function paste() {
  if (Platform.OS === 'web' && globalThis.navigator?.clipboard?.readText) return navigator.clipboard.readText();
  return Clipboard.getStringAsync();
}

function Note({ msg, at }) {
  if (!msg || msg.at !== at) return null;
  return <Text style={{ color: msg.ok ? C.go : C.low, marginTop: 10, fontSize: 15 }} accessibilityLiveRegion="polite">{msg.text}</Text>;
}

export default function Coach() {
  const { data, metrics, workouts, importPlan, removePlan } = useData();
  const plan = data.coachPlan;
  const [text, setText] = useState('');
  const [msg, setMsg] = useState(null); // { ok, text, at: which card it belongs to }
  const [shown, setShown] = useState(null); // the data text, shown when copying isn't allowed
  const [confirmRemove, setConfirmRemove] = useState(false);

  const doImport = t => {
    try {
      const p = importPlan(t);
      setText('');
      setMsg({ at: 'import', ok: true, text: `Imported “${p.name}”: ${p.days.length} days from ${fmtDay(p.start)}. It now drives Today and Train.` });
    } catch (e) { setMsg({ at: 'import', ok: false, text: e.message }); }
  };
  const pasteAndImport = async () => {
    try { const t = await paste(); if (t) return doImport(t); } catch { /* fall through */ }
    setMsg({ at: 'import', ok: false, text: 'Couldn’t read the clipboard. Long-press the box below, tap Paste, then tap Import.' });
  };
  const copyData = async () => {
    const t = coachExport(metrics, workouts, plan);
    try { await copy(t); setShown(null); setMsg({ at: 'copy', ok: true, text: 'Copied your last 4 weeks. In Pulse Coach, open Instructions and paste it under “Data from Pulse”, then ask the coach for a review.' }); }
    catch { setShown(t); setMsg({ at: 'copy', ok: false, text: 'Copying isn’t allowed here. Select the text below and copy it yourself.' }); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Card style={{ backgroundColor: C.plum }}>
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>Pulse Coach</Text>
        <Text style={{ color: '#fff', opacity: 0.85, marginTop: 6, fontSize: 15, lineHeight: 21 }}>
          Your coach lives in Claude. Fill in your profile and instructions there, chat, and build a plan. Then copy it and import it here.
        </Text>
        <Button title="Open Pulse Coach" style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => Linking.openURL(COACH_URL)} />
      </Card>

      <H2>Import plan</H2>
      <Card>
        <Small>In Pulse Coach, open Plan and tap “Copy plan for Pulse”. Then come back here.</Small>
        <Button title="Paste and import" style={{ marginTop: 12 }} onPress={pasteAndImport} />
        <Note msg={msg} at="import" />
        <Text style={[s.label, { marginTop: 14 }]}>Or paste it here yourself</Text>
        <TextInput value={text} onChangeText={setText} multiline placeholder="Paste the plan" placeholderTextColor="#a59ca8"
          style={[s.input, { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }]} accessibilityLabel="Plan text" />
        <Button kind="dark" title="Import" style={{ marginTop: 10 }} disabled={!text.trim()} onPress={() => doImport(text)} />
      </Card>

      {plan && (
        <>
          <H2>Current plan</H2>
          <Card>
            <H3>{plan.name}</H3>
            <Small style={{ marginTop: 4 }}>{fmtDay(plan.start)} to {fmtDay(plan.end)}</Small>
            {plan.summary ? <Text style={{ color: C.ink, marginTop: 8, fontSize: 15, lineHeight: 21 }}>{plan.summary}</Text> : null}
            {plan.rules.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ fontWeight: '700', color: C.ink }}>Adjusting day to day</Text>
                {plan.rules.map((r, i) => <Small key={i} style={{ marginTop: 4 }}>• {r}</Small>)}
              </View>
            )}
            {plan.review ? <Small style={{ marginTop: 10 }}>Check-ins: {plan.review}</Small> : null}
            <Row style={{ marginTop: 14 }}>
              <Button kind="ghost" title={confirmRemove ? 'Tap again to remove' : 'Remove plan'}
                onPress={() => { if (confirmRemove) { removePlan(); setConfirmRemove(false); setMsg({ at: 'import', ok: true, text: 'Plan removed. Train is back to the built-in plans.' }); } else setConfirmRemove(true); }} />
            </Row>
          </Card>
        </>
      )}

      <H2>Weekly review</H2>
      <Card>
        <Small>Copies your last 4 weeks (readiness, HRV, resting HR, sleep, energy, weight, steps, and every session with sets and load) so the coach can review how it’s going.</Small>
        <Button title="Copy my data for the coach" style={{ marginTop: 12 }} onPress={copyData} />
        <Note msg={msg} at="copy" />
        {shown && <TextInput value={shown} multiline editable={false} selectTextOnFocus style={[s.input, { minHeight: 160, marginTop: 12, fontSize: 12 }]} accessibilityLabel="Your data" />}
      </Card>
      <Small style={{ marginTop: 14 }}>Your plan and data stay on this phone. Data only goes to Claude when you paste it into Pulse Coach.</Small>
    </ScrollView>
  );
}
