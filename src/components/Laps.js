// Reps and laps: a bar for each lap (width = time, height = speed or power) and the reps listed underneath.
import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { C, Row, Small } from './ui';
import { lapLine, repNotes, workReps } from '../lib/laps';

const REST = '#cfc6bf';

export function LapChart({ list, sport }) {
  const [w, setW] = useState(0);
  const H = 110, gap = 2;
  const val = l => (sport === 'Bike' && l.w ? l.w : l.v || 0);
  const vals = list.map(val), top = Math.max(...vals) || 1, low = Math.min(...vals.filter(v => v > 0), top);
  const all = list.reduce((a, l) => a + l.secs, 0) || 1;
  const usable = Math.max(0, w - gap * (list.length - 1));
  // Where each bar starts, left to right.
  const xs = list.reduce((a, l, i) => [...a, i ? a[i - 1] + Math.max(2, (list[i - 1].secs / all) * usable) + gap : 0], []);
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={`Chart of ${list.length} laps: bar width is time, bar height is ${sport === 'Bike' && list.some(l => l.w) ? 'power' : 'speed'}.`}>
      {w > 0 && (
        <Svg width={w} height={H}>
          {list.map((l, i) => {
            const bw = Math.max(2, (l.secs / all) * usable);
            // Taller = faster. The slowest lap still gets a quarter of the height so it stays visible.
            const h = val(l) ? 0.25 * H + 0.75 * H * ((val(l) - low) / (top - low || 1)) : 6;
            return <Rect key={i} x={xs[i]} y={H - h} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={l.kind === 'rest' ? REST : C.coral} />;
          })}
        </Svg>
      )}
    </View>
  );
}

export function LapsCard({ list, sport }) {
  const reps = workReps(list);
  const notes = repNotes(list, sport);
  const marked = list.some(l => l.kind === 'work');
  return (
    <>
      <LapChart list={list} sport={sport} />
      <Small style={{ marginTop: 6 }}>Bar width is time, height is {sport === 'Bike' && list.some(l => l.w) ? 'power' : 'speed'}.{marked ? ' Grey bars are recoveries.' : ''}</Small>
      {notes.map((t, i) => <Text key={i} style={{ color: C.ink, fontSize: 15, lineHeight: 21, marginTop: 8, fontWeight: '600' }}>{t}</Text>)}
      <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }}>
        <Text style={{ fontWeight: '700', color: C.ink, marginBottom: 4 }}>{marked ? `Work reps (${reps.length})` : `Laps (${reps.length})`}</Text>
        {reps.slice(0, 40).map((l, i) => (
          <Row key={i} style={{ flexWrap: 'nowrap', alignItems: 'flex-start', paddingVertical: 3 }}>
            <Text style={{ width: 28, color: C.mute, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 14, fontVariant: ['tabular-nums'] }}>{l.label ? `${l.label} · ` : ''}{lapLine(l, sport)}</Text>
          </Row>
        ))}
        {reps.length > 40 && <Small>…and {reps.length - 40} more.</Small>}
      </View>
    </>
  );
}
