// On-screen timers for a strength session: the countdown for a timed hold (plank etc.)
// and the rest bar between sets.
import { Pressable, Text, View } from 'react-native';
import { clock } from '../lib/timer';
import { C } from './ui';

function Btn({ title, onPress, light, wide }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: wide ? 22 : 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? '#fff' : 'rgba(255,255,255,0.16)', opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: light ? C.plum : '#fff', fontWeight: '800', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

// Full-screen countdown for a timed set.
export function HoldScreen({ timer, left, name, setNo, sets, onDone, onStop, onPause }) {
  // A switch between sides counts down like "get ready".
  const ready = timer.kind === 'ready' || timer.kind === 'switch';
  const paused = timer.paused != null;
  const sideName = timer.side ? `${timer.part === 2 ? 'Right' : 'Left'} ${timer.side}` : null;
  const title = timer.kind === 'switch' ? `Switch to your right ${timer.side}` : ready ? `Get ready${sideName ? ` · ${sideName}` : ''}` : paused ? 'Paused' : `Hold${sideName ? ` · ${sideName}` : ''}`;
  const pct = ready ? 0 : Math.min(1, Math.max(0, 1 - left / timer.total));
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: ready ? C.ink : C.plum, padding: 24, justifyContent: 'center', alignItems: 'center' }} accessibilityViewIsModal>
      <Text style={{ color: '#fff', opacity: 0.8, fontSize: 16, fontWeight: '600' }}>{name} · set {setNo} of {sets}</Text>
      <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 8, textAlign: 'center' }}>{title}</Text>
      {timer.side && <Text style={{ color: '#fff', opacity: 0.8, marginTop: 4 }}>{timer.part === 2 ? `2 of 2 · then rest` : `1 of 2 · then the right ${timer.side}`}</Text>}
      <Text accessibilityLiveRegion="polite" style={{ color: '#fff', fontSize: ready ? 120 : 96, fontWeight: '800', fontVariant: ['tabular-nums'], marginVertical: 10 }}>
        {ready ? Math.max(1, Math.ceil(left)) : clock(left)}
      </Text>
      {!ready && (
        <View style={{ height: 10, alignSelf: 'stretch', borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
          <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: C.coral }} />
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 28, flexWrap: 'wrap', justifyContent: 'center' }}>
        {!ready && <Btn title={paused ? 'Resume' : 'Pause'} onPress={onPause} />}
        {!ready && <Btn title="Done" light wide onPress={onDone} />}
        <Btn title="Stop" onPress={onStop} />
      </View>
      <Text style={{ color: '#fff', opacity: 0.7, marginTop: 18, textAlign: 'center', fontSize: 13 }}>Beeps for the last 3 seconds. Turn your ringer on to hear them.</Text>
    </View>
  );
}

// Rest countdown pinned to the bottom of the screen.
export function RestBar({ left, total, next, onAdd, onSkip, title = 'Rest' }) {
  const pct = Math.min(1, Math.max(0, 1 - left / total));
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: C.plum, borderRadius: 20, padding: 14, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, elevation: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', opacity: 0.8, fontSize: 13, fontWeight: '600' }}>{title}</Text>
          <Text accessibilityLiveRegion="polite" style={{ color: '#fff', fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{clock(left)}</Text>
        </View>
        <Btn title="−15" onPress={() => onAdd(-15)} />
        <Btn title="+15" onPress={() => onAdd(15)} />
        <Btn title="Skip" light onPress={onSkip} />
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden', marginTop: 10 }}>
        <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: C.coral }} />
      </View>
      {next && <Text numberOfLines={1} style={{ color: '#fff', opacity: 0.85, marginTop: 8, fontSize: 14 }}>Next: {next}</Text>}
    </View>
  );
}
