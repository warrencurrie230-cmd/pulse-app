// The session report on screen: same content as the file you can share.
import { Platform, Text, View } from 'react-native';
import { C, Row, Small } from './ui';

const NAVY = '#12304a';
const H = ({ children }) => <Text style={{ color: NAVY, fontWeight: '800', fontSize: 13, letterSpacing: 1, marginTop: 18, marginBottom: 6 }}>{String(children).toUpperCase()}</Text>;

function Table({ cols, rows, bold, widths }) {
  return (
    <View>
      <Row style={{ flexWrap: 'nowrap', backgroundColor: '#eef2f5', paddingVertical: 5, paddingHorizontal: 4, gap: 4 }}>
        {cols.map((c, i) => <Text key={i} style={{ flex: widths?.[i] ?? 1, fontSize: 9, fontWeight: '700', color: '#445', letterSpacing: 0.5 }}>{c.toUpperCase()}</Text>)}
      </Row>
      {rows.map((r, j) => (
        <Row key={j} style={{ flexWrap: 'nowrap', paddingVertical: 5, paddingHorizontal: 4, gap: 4, borderBottomWidth: 1, borderBottomColor: C.line, alignItems: 'flex-start' }}>
          {r.map((c, i) => <Text key={i} style={{ flex: widths?.[i] ?? 1, fontSize: 12, color: C.ink, fontWeight: bold?.[j] ? '800' : '400', fontVariant: ['tabular-nums'] }}>{c}</Text>)}
        </Row>
      ))}
    </View>
  );
}

export function SessionReport({ r, children }) {
  return (
    <View>
      <View style={{ backgroundColor: NAVY, borderRadius: 10, padding: 16 }}>
        <Text style={{ color: '#fff', opacity: 0.85, fontSize: 11, letterSpacing: 2, fontFamily: Platform.OS === 'web' ? 'Georgia, serif' : undefined }}>{r.label}</Text>
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 4 }}>{r.title}</Text>
        {r.sub ? <Text style={{ color: '#fff', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{r.sub}</Text> : null}
        {r.strap ? <Text style={{ color: '#fff', opacity: 0.85, fontSize: 10, letterSpacing: 3, marginTop: 8 }}>{r.strap}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {r.tiles.map(t => (
          <View key={t.label} style={{ flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 10 }}>
            <Text style={{ fontSize: 10, letterSpacing: 1, color: C.mute }}>{t.label.toUpperCase()}</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 2 }}>{t.value}</Text>
            {t.sub ? <Small style={{ fontSize: 12 }}>{t.sub}</Small> : null}
          </View>
        ))}
      </View>
      {r.dup && <View style={{ backgroundColor: '#fff4d6', borderRadius: 10, padding: 10, marginTop: 10 }}><Small style={{ color: C.ink }}>⚠️ {r.dup}</Small></View>}

      {r.splits && (<>
        <H>{r.splits.title}</H>
        <Table cols={r.splits.cols} rows={r.splits.rows} widths={[0.6, 0.9, 0.9, 0.9, 1, 0.8, 1.8]} />
        {r.splits.foot && <Small style={{ fontSize: 12, marginTop: 4 }}>{r.splits.foot}</Small>}
      </>)}

      {children}

      {r.says.length > 0 && (<>
        <H>What it says about you</H>
        {r.says.map((s, i) => (
          <Row key={i} style={{ flexWrap: 'nowrap', alignItems: 'flex-start', marginBottom: 8 }}>
            <Text style={{ width: 20, color: C.ink, fontWeight: '700' }}>{i + 1}.</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 14, lineHeight: 20 }}>{s.head ? <Text style={{ fontWeight: '800' }}>{s.head} </Text> : null}{s.text}</Text>
          </Row>
        ))}
      </>)}
      {r.next && <Text style={{ color: C.ink, fontSize: 14, lineHeight: 20, marginTop: 2 }}><Text style={{ fontWeight: '800' }}>Next: </Text>{r.next}</Text>}

      {r.callout && (
        <View style={{ backgroundColor: '#fdf0e8', borderLeftWidth: 4, borderLeftColor: '#c0392b', padding: 12, marginTop: 14, borderRadius: 4 }}>
          <Text style={{ color: C.ink, fontSize: 14, lineHeight: 20 }}><Text style={{ fontWeight: '800' }}>{r.callout.title}{r.callout.text ? ': ' : ''}</Text>{r.callout.text}</Text>
        </View>
      )}

      {r.sections.map(s => (
        <View key={s.title}>
          <H>{s.title}</H>
          {s.table ? <Table cols={s.cols} rows={s.table} widths={s.widths || s.cols.map((_, i) => (i === 0 ? 2 : 1))} /> : s.rows.map(([a, b]) => (
            <Row key={a} style={{ flexWrap: 'nowrap', alignItems: 'flex-start', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <Text style={{ width: 100, color: NAVY, fontWeight: '700', fontSize: 13 }}>{a}</Text>
              <Text style={{ flex: 1, color: C.ink, fontSize: 13, lineHeight: 18 }}>{b}</Text>
            </Row>
          ))}
          {s.foot && <Small style={{ fontSize: 12, marginTop: 4 }}>{s.foot}</Small>}
        </View>
      ))}

      {r.tracker && (<>
        <H>{r.tracker.title}</H>
        <Table cols={r.tracker.cols} rows={r.tracker.rows.map(x => x.cells)} bold={r.tracker.rows.map(x => x.me)} widths={[0.8, 2, 1, 1]} />
        <Small style={{ fontSize: 12, marginTop: 4 }}>{r.tracker.foot}</Small>
      </>)}

      {r.preds.length > 0 && (<>
        <H>Race predictions</H>
        <Table cols={['Race', 'If raced today', 'Your goal', '']} rows={r.preds} widths={[2, 1, 1, 0.7]} />
      </>)}
    </View>
  );
}
