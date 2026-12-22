// SETTINGS: connect intervals.icu. The key stays on the device (secure storage on a phone, browser storage on the web).
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { testConnection } from '../lib/intervals';
import { backupAge, backupSummary, makeBackup, pickBackupFile, readBackup, saveBackupFile } from '../lib/backup';
import { copy, paste } from '../lib/clipboard';
import { Button, C, Card, Field, H2, H3, Row, Small } from '../components/ui';

// How much of the phone's browser storage Pulse uses (Safari allows about 5 MB).
function StorageLine({ s }) {
  if (!s) return null;
  const mb = s.size / 1048576, col = s.error || mb > 4 ? C.low : mb > 3 ? C.mid : C.mute;
  return (
    <Small style={{ marginTop: 10, color: col }}>
      {s.error ? 'Pulse couldn’t save: this phone’s storage for Pulse is full. Back up now, then send me a screenshot.'
        : `Storage: ${mb < 0.1 ? 'under 0.1' : mb.toFixed(1)} MB of about 5 MB used.${s.trimmed ? ' Old session charts were cleared to make room (they reload when you open a session).' : ''}${mb > 3 ? ' Getting full: back up soon.' : ''}`}
    </Small>
  );
}

export default function Settings() {
  const { creds, connect, disconnect, runSync, sync, data, markBackup, restoreBackup, storage } = useData();
  const [bk, setBk] = useState(null); // backup message
  const [pending, setPending] = useState(null); // a backup waiting for you to confirm the restore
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

  const backup = async () => {
    const text = makeBackup(data);
    try {
      const how = await saveBackupFile(text);
      if (how === 'cancelled') return setBk({ text: 'Backup not saved.' });
      markBackup();
      setBk({ ok: true, text: how === 'shared' ? 'Backup ready. Choose Drive (or Save to Files → Google Drive).' : 'Backup saved to your Downloads (on iPhone: the Files app).' });
    } catch {
      try { await copy(text); markBackup(); setBk({ ok: true, text: 'Couldn’t save a file here, so the backup is copied instead. Paste it into a note to keep it.' }); }
      catch { setBk({ bad: true, text: 'Couldn’t save or copy the backup. Try again.' }); }
    }
  };
  const load = text => {
    try { const b = readBackup(text); setPending(b); setBk(null); }
    catch (e) { setBk({ bad: true, text: e.message }); }
  };
  const fromFile = async () => { try { const t = Platform.OS === 'web' ? await pickBackupFile() : null; if (t) load(t); } catch { setBk({ bad: true, text: 'Couldn’t open that file.' }); } };
  const fromPaste = async () => { try { const t = await paste(); if (t) return load(t); } catch { /* fall through */ } setBk({ bad: true, text: 'Couldn’t read the clipboard. Use Restore from file instead.' }); };
  const age = backupAge(data);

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

      <H2>Backup</H2>
      <Card>
        <Small>Pulse keeps your food log, notes, reviews, routes and weekly analyses on this phone only. Back up once a week, so nothing is lost if you change or lose your phone. Your intervals.icu key isn’t included.</Small>
        <Small style={{ marginTop: 6 }}>To save to Google Drive: tap Back up now → in the share sheet tap Drive (or Save to Files → Google Drive) → pick a folder like “Pulse backups”. Needs the Google Drive app on your phone. To restore: Restore from file → Browse → Google Drive → the newest pulse-backup file.</Small>
        <Text style={{ color: age == null || age > 7 ? C.low : C.ink, marginTop: 8, fontWeight: '600' }}>{age == null ? 'No backup yet.' : `Last backup ${age === 0 ? 'today' : age === 1 ? 'yesterday' : `${age} days ago`}.`}</Text>
        <Row style={{ marginTop: 10 }}>
          <Button title="Back up now" onPress={backup} />
          <Button kind="ghost" title="Restore from file" onPress={fromFile} />
          <Button kind="ghost" title="Restore from paste" onPress={fromPaste} />
        </Row>
        <StorageLine s={storage} />
        {pending && (
          <View style={{ marginTop: 12, backgroundColor: C.bg, borderRadius: 12, padding: 12 }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>Restore this backup?</Text>
            <Small style={{ marginTop: 4 }}>{pending.made ? `Made ${new Date(pending.made).toLocaleString()}. ` : ''}It has {backupSummary(pending.data)}.</Small>
            <Small style={{ marginTop: 4, color: C.low }}>This replaces everything Pulse has on this phone now.</Small>
            <Row style={{ marginTop: 8 }}>
              <Button title="Yes, restore" onPress={() => { restoreBackup(pending.data); setPending(null); setBk({ ok: true, text: `Restored. ${creds ? 'Tap Sync now to bring in your latest sessions.' : 'Connect intervals.icu again above to keep syncing.'}` }); }} />
              <Button kind="ghost" title="Cancel" onPress={() => setPending(null)} />
            </Row>
          </View>
        )}
        {bk && <Text style={{ color: bk.bad ? C.low : C.go, marginTop: 10 }} accessibilityLiveRegion="polite">{bk.text}</Text>}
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
