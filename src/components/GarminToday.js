// Garmin's numbers for today and last night: Body Battery, stress, sleep stages, HRV status, breathing.
import { Text, View } from 'react-native';
import { C, Card, Row, Small } from './ui';

const STAGES = [['deep', 'Deep', '#2b2135'], ['rem', 'REM', '#7b5ea7'], ['light', 'Light', '#b9a6d6'], ['awake', 'Awake', '#ff5a3c']];
const hm = h => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const stressWord = s => (s < 26 ? 'resting' : s < 51 ? 'low' : s < 76 ? 'medium' : 'high');
const hrvColour = s => (s === 'Balanced' ? C.go : s === 'Unbalanced' ? C.mid : s ? C.low : C.mute);

function Stat({ label, v, sub, colour }) {
  return (
    <View style={{ flex: 1, minWidth: 90 }}>
      <Small>{label}</Small>
      <Text style={{ color: colour || C.ink, fontSize: /^\d+$/.test(v) ? 20 : 16, fontWeight: '800', marginTop: /^\d+$/.test(v) ? 0 : 3 }} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
      {sub ? <Small style={{ fontSize: 12 }}>{sub}</Small> : null}
    </View>
  );
}

export function GarminToday({ m, y }) {
  // Sleep and HRV belong to the morning you woke up; Body Battery and stress build through the day,
  // so before much of today has passed, yesterday's stress is shown too.
  if (!m || (m.bbLow == null && m.deep == null && m.hrvStatus == null && m.stress == null)) return null;
  const total = STAGES.reduce((a, [k]) => a + (m[k] || 0), 0);
  return (
    <Card style={{ marginTop: 16 }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>⌚ From Garmin</Text>
      <Row style={{ marginTop: 8, gap: 12, flexWrap: 'wrap' }}>
        {m.bb != null && <Stat label="Body Battery" v={`${m.bb}`} sub={m.bbNow != null && m.bbNow !== m.bb ? `woke with ${m.bb}, now ${m.bbNow}` : 'woke with'} colour={m.bb >= 70 ? C.go : m.bb >= 40 ? C.mid : C.low} />}
        {m.hrvStatus && <Stat label="HRV status" v={m.hrvStatus} sub={m.hrv != null ? `${m.hrv} ms${m.hrvLow ? ` (normal ${m.hrvLow}–${m.hrvHigh})` : ''}` : null} colour={hrvColour(m.hrvStatus)} />}
        {m.stress != null ? <Stat label="Stress today" v={`${m.stress}`} sub={stressWord(m.stress)} />
          : y?.stress != null ? <Stat label="Stress yesterday" v={`${y.stress}`} sub={stressWord(y.stress)} /> : null}
      </Row>
      {total > 0 && (
        <View style={{ marginTop: 14 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: C.ink, fontWeight: '600' }}>Sleep {hm(m.sleep ?? total)}</Text>
            {m.sleepScore != null && <Text style={{ color: C.ink, fontWeight: '600' }}>Score {m.sleepScore}{m.sleepQ ? ` · ${m.sleepQ}` : ''}</Text>}
          </Row>
          <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', marginTop: 6 }} accessibilityLabel="Sleep stages">
            {STAGES.map(([k, , col]) => (m[k] ? <View key={k} style={{ flex: m[k], backgroundColor: col }} /> : null))}
          </View>
          <Row style={{ marginTop: 6, gap: 10, flexWrap: 'wrap' }}>
            {STAGES.map(([k, l, col]) => (m[k] != null ? <Small key={k}><Text style={{ color: col }}>●</Text> {l} {hm(m[k])}</Small> : null))}
          </Row>
        </View>
      )}
      {(m.napMin || y?.napMin) ? <Small style={{ marginTop: 8 }}>😴 {m.napMin ? `Nap today ${m.napMin} min${m.naps > 1 ? ` (${m.naps} naps)` : ''}` : ''}{m.napMin && y?.napMin ? ' · ' : ''}{y?.napMin ? `nap yesterday ${y.napMin} min, counted in today’s readiness` : ''}{m.napMin && !y?.napMin ? ': it counts towards tomorrow’s readiness' : ''}.</Small> : null}
      {(m.resp != null || m.sleepHr != null) && <Small style={{ marginTop: 8 }}>{[m.sleepHr != null && `Heart rate asleep ${m.sleepHr}`, (m.sleepResp ?? m.resp) != null && `breathing ${m.sleepResp ?? m.resp} breaths/min`].filter(Boolean).join(' · ')}</Small>}
    </Card>
  );
}
