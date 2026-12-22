// TRAIN: pick a plan (your coach's or a built-in one), see the week, start any workout.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../../lib/store';
import { readiness } from '../../lib/coach';
import { sessionFor } from '../../lib/coachplan';
import { DAYS, LIB, PLANS } from '../../lib/library';
import { addDays, dow, fmtDay, key, today } from '../../lib/dates';
import { Button, C, H2, H3, Row, Screen, Small } from '../../components/ui';
import { WorkoutCard, coachNote } from '../../components/WorkoutCard';
import { PlanVsActual } from '../../components/PlanVsActual';
import { DayLink } from '../../components/PlanLink';
import { weekStatus } from '../../lib/compliance';

const DOT = { strength: C.coral, cardio: C.go, mobility: C.mid };

function Option({ on, title, desc, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }}
      style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: on ? C.coral : 'transparent' }}>
      <H3>{title}</H3><Small style={{ marginTop: 4 }}>{desc}</Small>
    </Pressable>
  );
}

export default function Train() {
  const { data, metrics, workouts, setPlan, linkSession } = useData();
  const td = dow(new Date());
  const [sel, setSel] = useState(td);
  const cp = data.coachPlan;
  // This week's dates, Monday first, and what's planned on each.
  const week = DAYS.map((_, i) => { const k = key(addDays(new Date(), i - td)); return { k, ...sessionFor(data, k) }; });
  const day = week[sel];
  // Plan vs actual for the week (coach plan only).
  const ws = cp && data.settings.plan === 'coach' ? weekStatus(cp, workouts, week[0].k) : null;
  const st = ws?.days[sel];
  const MARK = { go: ['✓', C.go], mid: ['~', C.mid], low: ['✗', C.low], missed: ['✗', C.low] };

  return (
    <Screen title="Train">
      <Pressable onPress={() => router.push('/coach')} style={{ backgroundColor: C.plum, borderRadius: 18, padding: 16, marginTop: 8 }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>Coach</Text>
        <Text style={{ color: '#fff', opacity: 0.85, marginTop: 4, fontSize: 14 }}>
          {cp ? 'Import a new plan, or copy your data for a weekly review.' : 'Get a training and nutrition plan built around you.'}
        </Text>
      </Pressable>

      <H2>This week</H2>
      {ws && ws.due > 0 && (
        <Small style={{ marginBottom: 8 }}>
          {ws.done} of {ws.due} planned session{ws.due > 1 ? 's' : ''} done so far{ws.avg != null ? ` · ${ws.avg}% to plan on average` : ''}{ws.extras.length ? ` · ${ws.extras.length} extra` : ''}. ✓ on plan · ~ partly · ✗ missed or off plan.
        </Small>
      )}
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {week.map((w, i) => {
          const on = i === sel;
          return (
            <Pressable key={i} onPress={() => setSel(i)} accessibilityLabel={`${DAYS[i]}: ${w.t ? w.t.name : 'Rest'}`}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: on ? C.plum : C.card, borderWidth: 2, borderColor: i === td ? C.ink : 'transparent' }}>
              <Text style={{ fontWeight: '800', color: on ? '#fff' : C.ink }}>{DAYS[i]}</Text>
              <Text numberOfLines={1} style={{ fontSize: 11, color: on ? '#fff' : C.mute }}>{w.t ? w.t.name.replace('Full body', 'FB').replace(' run', '') : 'Rest'}</Text>
              {w.list.length > 1 && <Text style={{ fontSize: 10, fontWeight: '800', color: on ? '#fff' : C.coral }}>×{w.list.length}</Text>}
              {ws && MARK[ws.days[i].status]
                ? <Text style={{ marginTop: 1, fontWeight: '800', fontSize: 13, color: on ? '#fff' : MARK[ws.days[i].status][1] }}>{MARK[ws.days[i].status][0]}</Text>
                : <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: w.t ? DOT[w.t.type] : C.line }} />}
            </Pressable>
          );
        })}
      </View>

      <Row style={{ marginTop: 10 }}>
        <Button kind="ghost" title="Month view" onPress={() => router.push('/calendar')} />
      </Row>

      <H2>{DAYS[sel]}{sel === td ? ' · today' : ''}{day.list.length > 1 ? ` · ${day.list.length} sessions` : ''}</H2>
      {!day.list.length && <WorkoutCard id={null} t={null} k={day.k} workouts={workouts} note={coachNote(day)} />}
      {day.list.map((s, i) => {
        const it = st?.items?.find(x => x.pd.id === s.day?.id);
        return (
          <View key={s.id} style={{ marginTop: i ? 16 : 0 }}>
            {day.list.length > 1 && <Text style={{ fontWeight: '800', color: C.mute, marginBottom: 6 }}>{s.day?.when || `Session ${i + 1}`}</Text>}
            {it?.w ? (<>
              <PlanVsActual cmp={it.cmp} />
              <Button kind="ghost" title={`Open review: ${it.w.name}`} style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => router.push(`/review/${it.w.id}`)} />
            </>) : (<>
              {it?.status === 'missed' && <Text style={{ color: C.low, fontWeight: '700', marginBottom: 8 }}>✗ No {it.pd.type === 'sport' ? '' : it.pd.type + ' '}session found for this. If you did it, sync in Log; it may be a different sport or date in intervals.icu.</Text>}
              <WorkoutCard id={s.id} t={s.t} r={sel === td && i === 0 ? readiness(metrics, today()) : null} k={day.k} workouts={workouts} note={coachNote(s)} />
            </>)}
            {it && day.k <= today() && <DayLink pd={it.pd} match={it.w} workouts={workouts} onLink={linkSession} />}
            {it && !it.w && day.k >= today() && <Button kind="ghost" title="Move this session" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => router.push(`/calendar?move=${encodeURIComponent(it.pd.id)}`)} />}
          </View>
        );
      })}
      {ws && ws.extras.filter(x => x.date === day.k).map(x => (
        <Button key={x.id} kind="ghost" title={`Extra: ${x.name} · review`} style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => router.push(`/review/${x.id}`)} />
      ))}

      <H2>Your plan</H2>
      {cp && <Option on={data.settings.plan === 'coach'} title={`Coach: ${cp.name}`} desc={`${fmtDay(cp.start)} to ${fmtDay(cp.end)}. Built-in plan fills any days outside these dates.`} onPress={() => setPlan('coach')} />}
      {Object.entries(PLANS).map(([k, p]) => <Option key={k} on={k === data.settings.plan} title={p.name} desc={p.desc} onPress={() => setPlan(k)} />)}


      <H2>Any workout</H2>
      {Object.entries(LIB).map(([k, t]) => (
        <View key={k} style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><H3>{t.name}</H3><Small>{t.type} · {t.min} min</Small></View>
          <Button kind="ghost" title="Start" onPress={() => router.push('/workout/' + k)} />
        </View>
      ))}
    </Screen>
  );
}
