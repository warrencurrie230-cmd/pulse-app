// The root of the app: loads your data, then shows the tabs.
// Check-in, settings and workouts open on top of the tabs as separate screens.
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DataProvider } from '../lib/store';
import { C } from '../components/ui';

export default function RootLayout() {
  return (
    <DataProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: C.ink, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="checkin" options={{ title: 'Morning check-in', presentation: 'modal' }} />
        <Stack.Screen name="log-activity" options={{ title: 'Log an activity', presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="card/[id]" options={{ title: 'Session card' }} />
        <Stack.Screen name="add" options={{ title: 'Add sessions' }} />
        <Stack.Screen name="shopping" options={{ title: '' }} />
        <Stack.Screen name="weather" options={{ title: 'Weather' }} />
        <Stack.Screen name="performance" options={{ title: 'Performance' }} />
        <Stack.Screen name="trends" options={{ title: 'Long-term progress' }} />
        <Stack.Screen name="calendar" options={{ title: 'Calendar' }} />
        <Stack.Screen name="totals" options={{ title: 'Distance and time' }} />
        <Stack.Screen name="steps" options={{ title: 'Steps' }} />
        <Stack.Screen name="bests" options={{ title: 'Personal bests' }} />
        <Stack.Screen name="glucose" options={{ title: 'Blood sugar' }} />
        <Stack.Screen name="gear" options={{ title: 'Shoes and bike' }} />
        <Stack.Screen name="season" options={{ title: 'Your season' }} />
        <Stack.Screen name="transitions" options={{ title: 'Transition practice' }} />
        <Stack.Screen name="review/[id]" options={{ title: 'Session review' }} />
        <Stack.Screen name="workout/[id]" options={{ title: 'Workout', gestureEnabled: false }} />
      </Stack>
    </DataProvider>
  );
}
