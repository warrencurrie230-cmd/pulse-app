// SESSION CARD screen: preview a session's card, change the wording, add sponsor logos, then save or share it.
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useData } from '../../lib/store';
import { cardCaption, cardData, drawCard, shrinkLogo } from '../../lib/sessioncard';
import { copy } from '../../lib/clipboard';
import { Button, C, Card, Field, H2, Row, Small } from '../../components/ui';

const pickFile = () => new Promise(res => {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*';
  input.onchange = () => res(input.files?.[0] || null);
  input.click();
});

const STYLES = [['auto', 'Auto'], ['original', 'Own colours'], ['white', 'All white'], ['badge', 'White badge']];

const NO_KIT = { sponsors: [{}, {}, {}], who: '' }, NO_WORDS = {};

export default function SessionCardScreen() {
  const { id } = useLocalSearchParams();
  const { workouts, metrics, data, loadStreams, saveCardKit, saveCardText } = useData();
  const w = workouts.find(x => x.id === id);
  const kit = data.cardKit || NO_KIT;
  const words = data.cardText?.[id] || NO_WORDS;
  const route = data.streams?.[id]?.st?.route || null;
  const [img, setImg] = useState(null);
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(false);
  const web = Platform.OS === 'web';

  useEffect(() => { if (w?.source === 'intervals') loadStreams(id); }, [id, w?.source, loadStreams]);
  useEffect(() => {
    if (!w || !web) return undefined;
    let live = true;
    const c = document.createElement('canvas');
    drawCard(c, cardData(w, workouts, metrics, data.races), route, { ...words, sponsors: kit.sponsors, who: kit.who })
      .then(() => { if (live) setImg(c.toDataURL('image/png')); }).catch(() => { if (live) setMsg('Couldn’t draw the card.'); });
    return () => { live = false; };
  }, [w, workouts, metrics, data.races, route, words, kit, web]);

  if (!w) return <View style={{ padding: 20 }}><Small>That session isn’t in your log any more.</Small></View>;
  if (!web) return <View style={{ padding: 20 }}><Small>Session cards are made in the web version of Pulse.</Small></View>;

  const name = `Pulse ${w.date} ${w.name}`.replace(/[^\w\d -]+/g, '').trim() + '.png';
  const save = () => { const a = document.createElement('a'); a.href = img; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  const share = async () => {
    try { await copy(caption); setMsg('Caption copied: paste it into your post.'); } catch { /* sharing still works */ }
    try {
      const blob = await (await fetch(img)).blob(), file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    save(); setMsg('Saved to your downloads.');
  };
  const setSponsor = (i, patch) => { const sp = [0, 1, 2].map(k => ({ ...(kit.sponsors?.[k] || {}) })); sp[i] = { ...sp[i], ...patch }; saveCardKit({ ...kit, sponsors: sp }); };
  const upload = async i => { const f = await pickFile(); if (!f) return; try { setSponsor(i, { logo: await shrinkLogo(f) }); } catch { setMsg('Couldn’t read that picture.'); } };
  const d = cardData(w, workouts, metrics, data.races);
  const setWords = patch => saveCardText(id, { ...words, ...patch });
  const caption = words.caption ?? cardCaption(d, w, words, kit);
  const copyCaption = async () => { try { await copy(caption); setMsg('Caption copied: paste it into your post.'); } catch { setMsg('Couldn’t copy. Press and hold the caption below, then Select All and Copy.'); } };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: 'Session card' }} />
      {img ? <Image source={{ uri: img }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 8 }} accessibilityLabel="Session card preview" />
        : <View style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 8, backgroundColor: '#10243a', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff' }}>Drawing…</Text></View>}
      <Row style={{ marginTop: 12 }}>
        <Button title="Share" onPress={share} disabled={!img} />
        <Button kind="ghost" title="Save image" onPress={save} disabled={!img} />
      </Row>
      <Small style={{ marginTop: 6 }}>Share → Save Image puts it in your Photos. It’s 1920 × 1080 (full HD), ready to drop into your wall video.</Small>
      {msg && <Text style={{ color: C.ink, marginTop: 6 }}>{msg}</Text>}
      {!route && w.source === 'intervals' && <Small style={{ marginTop: 6 }}>No GPS route for this session{d.pool ? ' (pool swims have none)' : d.indoor ? ' (indoor rides have none)' : ''}.</Small>}

      <H2>Caption for your post</H2>
      <Card>
        <Small>Written from this session, ready for Instagram, Facebook or Strava. Share copies it for you; paste it into your post. Change anything you like.</Small>
        <TextInput multiline value={caption} onChangeText={v => setWords({ caption: v })} accessibilityLabel="Caption"
          style={{ marginTop: 10, minHeight: 170, backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 15, color: C.ink, textAlignVertical: 'top' }} />
        <Row style={{ marginTop: 10 }}>
          <Button title="Copy caption" onPress={copyCaption} />
          {words.caption != null && <Button kind="ghost" title="Back to Pulse’s caption" onPress={() => { const { caption: _c, ...rest } = words; saveCardText(id, rest); }} />}
        </Row>
      </Card>

      <H2>Wording</H2>
      {!edit ? <Button kind="ghost" title="Change the wording" style={{ alignSelf: 'flex-start' }} onPress={() => setEdit(true)} /> : (
        <Card style={{ gap: 10 }}>
          <Field label="Title" value={words.title ?? d.title} onChangeText={v => setWords({ title: v })} />
          <Field label="Next to the title" value={words.sub ?? d.sub} onChangeText={v => setWords({ sub: v })} />
          <Field label="Route (e.g. WALMER · CHURCH RD OUT & BACK)" value={words.routeName ?? d.routeName} onChangeText={v => setWords({ routeName: v })} />
          {d.race && <Field label="Race name" value={words.raceName ?? d.race.name} onChangeText={v => setWords({ raceName: v })} />}
          {d.race && <Field label="Under the race name (e.g. NELSON MANDELA BAY · SAT 30 JAN 2027)" value={words.raceLine ?? d.race.line} onChangeText={v => setWords({ raceLine: v })} />}
          <Button kind="ghost" title="Back to Pulse’s wording" style={{ alignSelf: 'flex-start' }} onPress={() => saveCardText(id, {})} />
        </Card>
      )}

      <H2>Sponsors</H2>
      <Card>
        <Small>Add your sponsors’ logos once and they go on every card. Pulse removes a plain background (like a white box), trims the edges and turns dark logos white so they show on the navy card. If one still looks wrong, try Own colours, All white or White badge under it. The first two sit side by side at the top; the third goes underneath with its label, e.g. BIKE FIT PARTNER. With none, the card shows PULSE and your name.</Small>
        {[0, 1, 2].map(i => {
          const s = kit.sponsors?.[i] || {};
          return (
            <View key={i} style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }}>
              <Row style={{ alignItems: 'center' }}>
                <Text style={{ fontWeight: '700', color: C.ink, flex: 1 }}>{i < 2 ? `Top logo ${i + 1}` : 'Partner'}</Text>
                {s.logo ? <Image source={{ uri: s.logo }} style={{ width: 90, height: 40, resizeMode: 'contain', backgroundColor: '#10243a', borderRadius: 4 }} /> : null}
              </Row>
              <Row style={{ marginTop: 6 }}>
                <Button kind="ghost" title={s.logo ? 'Change logo' : 'Add logo'} onPress={() => upload(i)} />
                {s.logo ? <Button kind="ghost" title="Remove" onPress={() => setSponsor(i, { logo: null })} /> : null}
              </Row>
              {s.logo ? (
                <Row style={{ marginTop: 6, flexWrap: 'wrap', gap: 6 }}>
                  {STYLES.map(([k, label]) => {
                    const on = (s.style || 'auto') === k;
                    return (
                      <Pressable key={k} onPress={() => setSponsor(i, { style: k })} accessibilityRole="button" accessibilityState={{ selected: on }}
                        style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, minHeight: 36, justifyContent: 'center', backgroundColor: on ? C.ink : 'transparent', borderWidth: 1, borderColor: on ? C.ink : C.line }}>
                        <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600' }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </Row>
              ) : null}
              <Field label="Name (shown if there’s no logo)" value={s.name || ''} onChangeText={v => setSponsor(i, { name: v })} />
              <Field label="Instagram handle (for the caption)" value={s.ig || ''} onChangeText={v => setSponsor(i, { ig: v.replace(/\s+/g, '') })} placeholder="@theirhandle" autoCapitalize="none" autoCorrect={false} />
              {i === 2 && <Field label="Label" value={s.label || ''} onChangeText={v => setSponsor(i, { label: v })} placeholder="e.g. BIKE FIT PARTNER" />}
            </View>
          );
        })}
        <Field label="Your name (shown when there are no sponsors)" value={kit.who || ''} onChangeText={v => saveCardKit({ ...kit, who: v })} style={{ marginTop: 12 }} />
      </Card>
    </ScrollView>
  );
}
