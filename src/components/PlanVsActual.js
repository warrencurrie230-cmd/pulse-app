// Plan vs actual: the comparison card in a session review, and the week's done/missed strip.
import { Text, View } from 'react-native';
import { C, Card, Row, Small } from './ui';
import { zoneColor } from '../lib/performance';

const MARK = { go: ['✓', C.go], mid: ['~', C.mid], low: ['✗', C.low] };
const LABEL = { go: 'On plan', mid: 'Partly to plan', low: 'Off plan' };

// Two stacked bars, planned on top and done below, in the same zone colours.
function ZoneCompare({ z }) {
  const bar = (mins, label) => {
    const all = mins.reduce((a, b) => a + (b || 0), 0);
    return (
      <View style={{ marginTop: 6 }}>
        <Small style={{ fontSize: 12 }}>{label} · {Math.round(all)} min</Small>
        <View style={{ flexDirection: 'row', height: 14, gap: 2, borderRadius: 4, overflow: 'hidden', marginTop: 2, backgroundColor: all ? 'transparent' : C.line }}>
          {mins.map((m, i) => (m > 0 ? <View key={i} style={{ flex: m, backgroundColor: zoneColor(i) }} /> : null))}
        </View>
      </View>
    );
  };
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ fontWeight: '700', color: C.ink }}>Zones ({z.unit})</Text>
      {bar(z.plan, 'Planned')}
      {bar(z.actual, 'Done')}
      <Row style={{ marginTop: 6, gap: 10 }}>
        {[0, 1, 2, 3, 4].map(i => (
          <Row key={i} style={{ gap: 4, flexWrap: 'nowrap' }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: zoneColor(i) }} /><Small style={{ fontSize: 12 }}>Z{i + 1}{i === 4 ? '+' : ''}</Small></Row>
        ))}
      </Row>
    </View>
  );
}

export function PlanVsActual({ cmp }) {
  if (!cmp) return null;
  const pd = cmp.planned;
  return (
    <Card>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Small>Planned</Small>
          <Text style={{ fontWeight: '700', color: C.ink, fontSize: 16 }}>{pd.title}</Text>
          {pd.intensity ? <Small>{pd.intensity}</Small> : null}
        </View>
        {cmp.score != null && (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 30, fontWeight: '800', color: C.ink }}>{cmp.score}%</Text>
            <Text style={{ color: C[cmp.lvl], fontWeight: '700', fontSize: 13 }}>{MARK[cmp.lvl][0]} {LABEL[cmp.lvl]}</Text>
          </View>
        )}
      </Row>
      <Text style={{ color: C.ink, marginTop: 8 }}>{cmp.summary}</Text>

      {cmp.rows.length > 0 && (
        <View style={{ marginTop: 10 }}>
          <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
            <Small style={{ flex: 1.3, fontSize: 12 }} />
            <Small style={{ flex: 1, fontSize: 12, textAlign: 'right' }}>Planned</Small>
            <Small style={{ flex: 1, fontSize: 12, textAlign: 'right' }}>Done</Small>
            <View style={{ width: 22 }} />
          </Row>
          {cmp.rows.map(r => (
            <Row key={r.label} style={{ flexWrap: 'nowrap', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
              <Text style={{ flex: 1.3, color: C.ink, fontSize: 14 }}>{r.label}</Text>
              <Text style={{ flex: 1, textAlign: 'right', color: C.mute, fontSize: 14, fontVariant: ['tabular-nums'] }}>{r.plan}</Text>
              <Text style={{ flex: 1, textAlign: 'right', color: C.ink, fontWeight: '600', fontSize: 14, fontVariant: ['tabular-nums'] }}>{r.actual}</Text>
              <Text style={{ width: 22, textAlign: 'right', color: r.status ? MARK[r.status][1] : C.mute, fontWeight: '800' }}>{r.status ? MARK[r.status][0] : ''}</Text>
            </Row>
          ))}
        </View>
      )}
      {cmp.zones && <ZoneCompare z={cmp.zones} />}
      {cmp.lifts && (
        <View style={{ marginTop: 12 }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>Exercises</Text>
          {cmp.lifts.map(l => (
            <Row key={l.name} style={{ flexWrap: 'nowrap', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontSize: 14, fontWeight: '600' }}>{l.name}</Text>
                <Small style={{ fontSize: 12 }}>{l.extra ? `Extra, not in the plan · ${l.actual}` : `Planned ${l.plan} · ${l.actual === 'not logged' ? 'no sets logged' : `you did ${l.actual}`}`}</Small>
              </View>
              <Text style={{ width: 22, textAlign: 'right', color: MARK[l.status][1], fontWeight: '800' }}>{MARK[l.status][0]}</Text>
            </Row>
          ))}
          <Small style={{ marginTop: 6 }}>Only sets logged in Pulse’s workout screen (Train → Start) are counted. ✗ means no sets were logged for that exercise, not necessarily that you skipped it. Your watch records the time, not the exercises.</Small>
        </View>
      )}
      {!cmp.zones && ['run', 'bike', 'swim'].includes(pd.type) && <Small style={{ marginTop: 10 }}>No zone data for this session yet, so intensity can’t be compared. It comes with heart rate, pace or power from your watch.</Small>}
    </Card>
  );
}
