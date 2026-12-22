// Today: shoes or bike parts that are nearly worn out.
import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../lib/store';
import { gearAlerts } from '../lib/gear';
import { C, Small } from './ui';

export function GearAlert() {
  const { data, workouts } = useData();
  const due = gearAlerts(data.gear, workouts);
  if (!due.length) return null;
  return (
    <Pressable onPress={() => router.push('/gear')} accessibilityRole="button" style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 12, borderLeftWidth: 5, borderLeftColor: due.some(x => x.km >= x.g.limit) ? C.low : C.mid }}>
      {due.map(x => (
        <Text key={x.g.id} style={{ color: C.ink, fontWeight: '700' }}>{x.g.kind === 'service' ? '🔧' : x.g.kind === 'shoes' ? '👟' : '🚲'} {x.g.name}: {Math.round(x.km).toLocaleString()} of {x.g.limit.toLocaleString()} km</Text>
      ))}
      <Small>{due.some(x => x.km >= x.g.limit) ? 'Time to replace (or service). ›' : 'Nearly due: get a replacement ready. ›'}</Small>
    </Pressable>
  );
}
