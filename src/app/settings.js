// SETTINGS: connect intervals.icu. The key stays on the device (secure storage on a phone, browser storage on the web).
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { testConnection } from '../lib/intervals';
import { Button, C, Card, Field, H2, H3, Row, Small } from '../components/ui';

export default function Settings() {
  const { creds, connect, disconnect, runSync, sync, data } = useData();
  const [athleteId, setAthleteId] = useState(creds?.athleteId || '');
  const [apiKey, setApiKey] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const save = async () => {
    let id = athleteId.trim();
    if (/^\d+$/.test(id)) id = 'i' + id; // intervals.icu athlete IDs start with "i"
    setAthleteId(id);
    const c = { athleteId: id, apiKey: apiKey.replace(/\s+/g, '') || creds?.apiKey || '' };
    if (!c.athleteId || !c.apiKey) return setMsg({ bad: true, text: 'Enter both your athlete ID and API key.' });
    setBusy(true); setMsg({ text: 'Checking with intervals.icu…' });
    try {
      const name = await testConnection(c);
      const res = await connect(c);
      setApiKey('');
      setMsg(res.ok ? { text: `Connected as ${name}. Synced ${res.days} days of wellness and ${res.activities} activities.` } : { bad: true, text: res.error });
    } catch (e) {
      setMsg({ bad: true, text: e.message || 'Could not reach intervals.icu.' });
    }
    setBusy(false);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <H2 style={{ marginTop: 0 }}>intervals.icu</H2>
      <Card>
        <Text style={{ color: C.ink, fontWeight: '600' }}>{creds ? `Connected · athlete ${creds.athleteId}` : 'Not connected'}</Text>
        {creds && data.lastSync && <Small>Last sync {new Date(data.lastSync).toLocaleString()}</Small>}
        <Small style={{ marginTop: 10 }}>
          In intervals.icu open Settings → Developer Settings. Copy your athlete ID (it looks like i123456) and the API key shown there.
          {Platform.OS === 'web' ? ' The key is saved only on this device, in this app’s browser storage.' : ' The key is saved only on this phone, in its secure storage.'}
        </Small>
        <View style={{ gap: 12, marginTop: 14 }}>
          <Field label="Athlete ID" value={athleteId} onChangeText={setAthleteId} placeholder="i123456" autoCapitalize="none" autoCorrect={false} spellCheck={false} />
          <View>
            <Field label={creds ? 'API key (leave blank to keep the saved one)' : 'API key'} value={apiKey} onChangeText={setApiKey} placeholder="Paste your key" secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} spellCheck={false} />
            <Pressable onPress={() => setShow(v => !v)} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 10 }}>
              <Text style={{ color: C.coral, fontWeight: '600' }}>{show ? 'Hide key' : 'Show key'}</Text>
            </Pressable>
          </View>
        </View>
        {msg && <Text style={{ marginTop: 12, color: msg.bad ? C.low : C.go }}>{msg.text}</Text>}
        <Row style={{ marginTop: 14 }}>
          <Button title={busy ? 'Connecting…' : creds ? 'Save and test' : 'Connect'} disabled={busy} onPress={save} />
          {creds && <Button kind="ghost" title={sync.busy ? 'Syncing…' : 'Sync now'} disabled={sync.busy} onPress={async () => { const r = await runSync(); setMsg(r.ok ? { text: `Synced ${r.days} days and ${r.activities} activities.` } : { bad: true, text: r.error }); }} />}
        </Row>
        {creds && <Button kind="ghost" title="Disconnect and remove synced data" style={{ marginTop: 10 }} onPress={() => { disconnect(); setMsg({ text: 'Disconnected. Your own check-ins and workouts are kept.' }); }} />}
      </Card>

      <H2>What syncs</H2>
      <Card>
        <H3>From intervals.icu</H3>
        <Small style={{ marginTop: 4 }}>HRV, resting heart rate, sleep, weight, steps, calories, fitness and fatigue, plus your activities from the last 8 weeks.
          If you link Garmin to intervals.icu, your watch data arrives here through it.</Small>
        <H3 style={{ marginTop: 12 }}>Your own entries win</H3>
        <Small style={{ marginTop: 4 }}>Anything you type in a morning check-in replaces the synced value for that day.</Small>
      </Card>
    </ScrollView>
  );
}
