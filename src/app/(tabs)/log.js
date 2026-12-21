// LOG: everything you've done, from the app and from intervals.icu.
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../../lib/store';
import { summary } from '../../lib/coach';
import { fmtDay } from '../../lib/dates';
import { Button, C, H3, Row, Screen, Small } from '../../components/ui';

export default function Log() {
  const { workouts, deleteWorkout, creds, sync, runSync, data } = useData();
  const fromIcu = workouts.filter(w => w.source === 'intervals').length;

  const remove = w => {
    if (Platform.OS === 'web') return deleteWorkout(w.id);
    Alert.alert('Delete workout?', `${w.name} on ${fmtDay(w.date)}`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteWorkout(w.id) }]);
  };

  return (
    <Screen title="Log">
      {/* Where your watch data comes from, and whether it's arriving. */}
      <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, marginTop: 6 }}>
        <Text style={{ fontWeight: '700', color: creds && !sync.error ? C.go : C.low }}>
          {!creds ? 'intervals.icu not connected' : sync.error ? 'intervals.icu sync failed' : 'intervals.icu connected'}
        </Text>
        <Small style={{ marginTop: 4 }}>
          {!creds ? 'Connect it to bring in your watch activities and recovery. The home-screen app keeps its own storage, so connect it here even if you did in Safari.'
            : sync.error ? sync.error
            : `${fromIcu} activities from intervals.icu${data.lastSync ? ` · last sync ${new Date(data.lastSync).toLocaleString()}` : ''}`}
        </Small>
        <Row style={{ marginTop: 10 }}>
          {creds
            ? <Button kind="dark" title={sync.busy ? 'Syncing…' : 'Sync now'} disabled={sync.busy} onPress={() => runSync()} />
            : <Button kind="dark" title="Connect intervals.icu" onPress={() => router.push('/settings')} />}
        </Row>
      </View>
      <Row style={{ marginTop: 12, marginBottom: 12 }}>
        <Small style={{ flex: 1 }}>{workouts.length} activities</Small>
        <Button title="+ Log activity" onPress={() => router.push('/log-activity')} />
      </Row>
      {workouts.length === 0 && <Small>Nothing logged yet. Start a workout from Today or Train, or connect intervals.icu in Settings.</Small>}
      {workouts.slice(0, 200).map(w => (
        <View key={w.id} style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <Pressable style={{ flex: 1 }} onPress={() => router.push(`/review/${w.id}`)} accessibilityRole="button" accessibilityLabel={`${w.name}, open review`}>
            <H3>{w.name}</H3>
            <Small>{fmtDay(w.date)} · {summary(w)}</Small>
            {w.note ? <Text style={{ fontSize: 14, color: C.ink }}>{w.note}</Text> : null}
            <Small style={{ fontSize: 12, color: data.feel?.[w.id] ? C.mute : C.coral }}>{w.source === 'intervals' ? 'from intervals.icu · ' : ''}{data.coachReviews?.[w.id] ? `coach ${'★'.repeat(data.coachReviews[w.id].rating)} · see review ›` : data.feel?.[w.id]?.rpe ? `felt ${data.feel[w.id].rpe}/10 · see review ›` : 'Review this session ›'}</Small>
          </Pressable>
          {w.source !== 'intervals' && (
            <Pressable onPress={() => remove(w)} accessibilityLabel={`Delete ${w.name}`} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 22, color: C.mute }}>×</Text>
            </Pressable>
          )}
        </View>
      ))}
    </Screen>
  );
}
