// ADD SESSIONS FROM A LINK: older sessions (e.g. from Strava screenshots) sent as a link. Shows what's in it,
// and adds nothing until you tap Add. Sessions go into your history (totals and personal bests); races also
// go into Race results, where they feed your race predictions.
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useData } from '../lib/store';
import { fmtDay } from '../lib/dates';
import { fmtTime } from '../lib/performance';
import { distText } from '../lib/distance';
import { Button, C, Card, Field, H2, Small } from '../components/ui';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SPORTS = { R: 'Run', B: 'Ride', S: 'Swim', O: 'Rowing', K: 'Paddle' };
// Read the link's contents and keep only well-formed entries.
function readPayload(d) {
  try {
    const b64 = String(d || '').replace(/-/g, '+').replace(/_/g, '/');
    const j = JSON.parse(decodeURIComponent(escape(atob(b64))));
    const n = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
    const rows = (Array.isArray(j.rows) ? j.rows : []).filter(r => Array.isArray(r) && DATE.test(r[0]) && SPORTS[r[1]] && n(r[2]) && n(r[3]))
      .map(r => [r[0], r[1], n(r[2]), Math.round(n(r[3])), Math.round(n(r[4]) || 0), r[5] ? 1 : 0, String(r[6] || '').slice(0, 60)]);
    const results = (Array.isArray(j.results) ? j.results : []).filter(r => r && DATE.test(r.date) && ['Run', 'Bike', 'Swim'].includes(r.sport) && n(r.km) && n(r.min) && typeof r.name === 'string')
      .map(r => ({ id: String(r.id || r.date + r.name).slice(0, 60), sport: r.sport, name: r.name.slice(0, 80), date: r.date, km: n(r.km), min: n(r.min), elev: n(r.elev), hr: n(r.hr), maxHr: n(r.maxHr), watts: null, np: null, cad: null, place: null, of: null, agPlace: null, effort: null, temp: null, wind: null, course: null, water: null, wetsuit: false, carbs: null, fluid: null, notes: typeof r.notes === 'string' ? r.notes.slice(0, 200) : null }));
    return rows.length || results.length ? { rows, results } : null;
  } catch { return null; }
}

export default function AddSessions() {
  const { d } = useLocalSearchParams();
  const { data, addImported } = useData();
  const [done, setDone] = useState(null);
  const [pasted, setPasted] = useState('');
  const fromPaste = (pasted.match(/[?&]d=([A-Za-z0-9_-]+)/) || [])[1];
  const p = readPayload(d) || readPayload(fromPaste);
  // On iPhone the home-screen app keeps its data apart from Safari, so links are pasted here rather than tapped.
  if (!p) return (
    <ScrollView contentContainerStyle={{ padding: 20 }}>
      <Small>Paste a link with sessions in it (one that starts with …/pulse-app/add?d=). Copy it from the chat, then press and hold in the box below and tap Paste.</Small>
      <Field label="Link" value={pasted} onChangeText={setPasted} placeholder="https://…/pulse-app/add?d=…" autoCapitalize="none" autoCorrect={false} style={{ marginTop: 12 }} />
      {pasted.trim() !== '' && <Text style={{ color: C.low, marginTop: 8 }}>That link doesn’t have any sessions in it (or it got cut short). Copy the whole link and try again.</Text>}
    </ScrollView>
  );
  const have = (data.strava?.rows || []);
  const isNew = r => !have.some(h => h[0] === r[0] && h[1] === r[1] && Math.abs(h[2] - r[2]) < 0.01 && Math.abs((h[3] || 0) - r[3]) <= 60);
  const add = () => setDone(addImported(p));

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Small>Check these, then tap Add. They go into your history: Distance and time, and Personal bests.{p.results.length ? ' Races also go into Race results, which Pulse uses for race predictions.' : ''}</Small>
      <H2>Sessions</H2>
      <Card>
        {p.rows.map((r, i) => (
          <View key={i} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{r[6] || SPORTS[r[1]]}{isNew(r) ? '' : ' (already added)'}</Text>
            <Small>{fmtDay(r[0])} {r[0].slice(0, 4)} · {SPORTS[r[1]]} · {distText(r[2], r[1] === 'S')} · {fmtTime(r[3] / 60)}{r[4] ? ` · +${r[4]} m` : ''}</Small>
          </View>
        ))}
      </Card>
      {p.results.length > 0 && (<>
        <H2>Race results</H2>
        <Card>
          {p.results.map((r, i) => (
            <View key={r.id} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>🏅 {r.name}{(data.results || []).some(x => x.id === r.id) ? ' (already added)' : ''}</Text>
              <Small>{fmtDay(r.date)} {r.date.slice(0, 4)} · {distText(r.km, r.sport === 'Swim')} in {fmtTime(r.min)}{r.hr ? ` · HR ${r.hr}` : ''}{r.elev ? ` · +${r.elev} m` : ''}</Small>
            </View>
          ))}
        </Card>
      </>)}
      {done ? (<>
        <Text style={{ color: C.go, fontWeight: '700', marginTop: 14 }}>Added {done.rows} session{done.rows === 1 ? '' : 's'}{done.results ? ` and ${done.results} race result${done.results === 1 ? '' : 's'}` : ''}.{done.rows + done.results === 0 ? ' (They were already in Pulse.)' : ''}</Text>
        <Button title="See personal bests" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => router.replace('/bests')} />
      </>) : <Button title="Add to Pulse" style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={add} />}
    </ScrollView>
  );
}
