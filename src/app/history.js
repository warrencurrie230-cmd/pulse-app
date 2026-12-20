// HISTORY: everything you've done, from the app and from intervals.icu.
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { summary } from '../lib/coach';
import { fmtDay } from '../lib/dates';
import { Button, C, H3, Row, Screen, Small } from '../components/ui';

export default function History() {
  const { workouts, deleteWorkout } = useData();

  const remove = w => {
    if (Platform.OS === 'web') return deleteWorkout(w.id);
    Alert.alert('Delete workout?', `${w.name} on ${fmtDay(w.date)}`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteWorkout(w.id) }]);
  };

  return (
    <Screen title="History">
      <Row style={{ marginTop: 6, marginBottom: 12 }}>
        <Small style={{ flex: 1 }}>{workouts.length} activities</Small>
        <Button title="+ Log activity" onPress={() => router.push('/log-activity')} />
      </Row>
      {workouts.length === 0 && <Small>Nothing logged yet. Start a workout from Today or Train, or connect intervals.icu in Settings.</Small>}
      {workouts.slice(0, 200).map(w => (
        <View key={w.id} style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <H3>{w.name}</H3>
            <Small>{fmtDay(w.date)} · {summary(w)}</Small>
            {w.note ? <Text style={{ fontSize: 14, color: C.ink }}>{w.note}</Text> : null}
            {w.source === 'intervals' && <Small style={{ fontSize: 12 }}>from intervals.icu</Small>}
          </View>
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
