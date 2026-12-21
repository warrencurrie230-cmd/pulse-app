// The tab bar along the bottom.
import { Tabs } from 'expo-router';
import { Icon } from '../../components/graphics';
import { C } from '../../components/ui';

const TABS = [['index', 'Today', 'today'], ['train', 'Train', 'train'], ['log', 'Log', 'log'], ['food', 'Food', 'food'], ['progress', 'Progress', 'progress'], ['health', 'Health', 'health'], ['coach', 'Coach', 'coach']];

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.coral, tabBarInactiveTintColor: C.mute }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} color={color} /> }} />
      ))}
    </Tabs>
  );
}
