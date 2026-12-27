// WEATHER: should you go outside, when, and which way to ride first.
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { sessionFor } from '../lib/coachplan';
import { today } from '../lib/dates';
import { DIRS, bearing, bestStart, compass, findPlace, fmtHour, hourCheck, nowIndex, outdoorSport, sky } from '../lib/weather';
import { Chip, Verdict } from '../components/Weather';
import { ForecastConditions } from '../components/Conditions';
import { Button, C, Card, Field, H2, H3, Row, Small } from '../components/ui';

export default function Weather() {
  const { data, wxState, refreshWeather, setWeather } = useData();
  const set = data.weather || { home: null, routes: [] };
  const hours = data.wx?.hours || [];
  const sess = sessionFor(data, today());
  const planned = outdoorSport(sess.day, sess.t);
  const [sport, setSport] = useState(planned || 'bike');
  const sea = data.wx?.sea || [];
  const min = (planned === sport && sess.t?.min) || (sport === 'bike' ? 90 : sport === 'swim' ? 40 : 45);
  const from = nowIndex(hours);
  const best = hours.length ? bestStart(hours, from, min, sport) : null;
  const [start, setStart] = useState(null);
  const i = start ?? best?.i ?? from;

  const [q, setQ] = useState(''); const [found, setFound] = useState(null); const [msg, setMsg] = useState(null);
  const [addQ, setAddQ] = useState(''); const [addFound, setAddFound] = useState(null);
  const places = set.places?.length ? set.places : set.home ? [set.home] : [];
  const [route, setRoute] = useState({ name: '', q: '', found: null, dir: null });

  useEffect(() => { refreshWeather(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- on open

  const search = async (text, done) => {
    if (!text.trim()) return;
    try { const r = await findPlace(text.trim()); done(r); if (!r.length) setMsg('No places found with that name. Try a nearby town or suburb.'); else setMsg(null); }
    catch (e) { setMsg(e.message); }
  };
  const useHere = () => {
    if (Platform.OS !== 'web' || !globalThis.navigator?.geolocation) return setMsg('Search for your town instead.');
    setMsg('Finding you…');
    navigator.geolocation.getCurrentPosition(
      p => { setWeather({ home: { name: 'My location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) } }); setMsg(null); },
      () => setMsg('Location wasn’t allowed. Search for your town instead.'), { timeout: 15000 });
  };
  const addRoute = (b, place) => {
    const name = route.name.trim() || place?.name.split(',')[0];
    if (!name) return setMsg('Give the route a name first, e.g. Cape Recife.');
    setWeather({ routes: [...set.routes.filter(r => r.name !== name), { name, bearing: b }] });
    setRoute({ name: '', q: '', found: null, dir: null }); setMsg(null);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      {!set.home ? (
        <Card>
          <H3>Where do you train from?</H3>
          <Small style={{ marginTop: 4 }}>Pulse gets the forecast for this place from Open-Meteo, a free weather service. Only the location is sent.</Small>
          <Button title="Use my location" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={useHere} />
          <Field label="Or search for your town" value={q} onChangeText={setQ} placeholder="e.g. Summerstrand" style={{ marginTop: 12, minWidth: 0 }} />
          <Button kind="ghost" title="Search" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => search(q, setFound)} />
          {found?.map(p => <Button key={p.name + p.lat} kind="ghost" title={p.name} style={{ marginTop: 6 }} onPress={() => { setWeather({ home: p }); setFound(null); }} />)}
          {msg && <Text style={{ color: C.low, marginTop: 8 }}>{msg}</Text>}
        </Card>
      ) : (<>
        <Row style={{ justifyContent: 'space-between' }}>
          <Small style={{ flex: 1 }}>Forecast for {set.home.name}{data.wx ? ` · updated ${new Date(data.wx.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}</Small>
          <Button kind="ghost" title={wxState.busy ? 'Updating…' : 'Update'} disabled={wxState.busy} onPress={() => refreshWeather(true)} />
        </Row>
        {wxState.error && <Text style={{ color: C.low, marginTop: 6 }}>{wxState.error}</Text>}
        {places.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 8 }}>
            {places.map(p => <Chip key={p.name} label={p.name.split(',')[0]} on={p.name === set.home.name} onPress={() => { setWeather({ home: p }); setStart(null); }} />)}
          </ScrollView>
        )}

        {hours.length > 0 && (<>
          <H2>Should I go outside?</H2>
          <Row>
            <Chip label="Bike" on={sport === 'bike'} onPress={() => { setSport('bike'); setStart(null); }} />
            <Chip label="Run" on={sport === 'run'} onPress={() => { setSport('run'); setStart(null); }} />
            {sea.length > 0 && <Chip label="Sea swim" on={sport === 'swim'} onPress={() => { setSport('swim'); setStart(null); }} />}
          </Row>
          <Small style={{ marginTop: 10 }}>{planned === sport ? `Today's session: ${sess.t.name}, ${min} min.` : `For a ${min}-minute ${sport === 'bike' ? 'ride' : sport === 'swim' ? 'sea swim' : 'run'}.`} Start time:</Small>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 8 }}>
            {hours.slice(from, from + 16).map((h, n) => {
              const c = hourCheck(h, sport);
              return <Chip key={h.t} on={i === from + n} label={`${n === 0 ? 'Now' : fmtHour(h.t)} ${c.lvl === 'go' ? '●' : c.lvl === 'mid' ? '◐' : '○'}`} onPress={() => setStart(from + n)} />;
            })}
          </ScrollView>
          <Card style={{ marginTop: 12 }}>
            <Verdict hours={hours} i={i} min={min} sport={sport} routes={set.routes} best={best} sea={sea} />
            <ForecastConditions hours={hours} sea={sea} seaKm={data.wx?.seaKm} i={i} min={min} sport={sport} routes={set.routes} />
          </Card>

          <H2>Next 12 hours</H2>
          <Card>
            {hours.slice(from, from + 12).map(h => {
              const c = hourCheck(h, sport);
              return (
                <Row key={h.t} style={{ flexWrap: 'nowrap', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
                  <Text style={{ width: 48, color: C.ink, fontWeight: '600' }}>{fmtHour(h.t)}</Text>
                  <Text style={{ width: 28 }}>{sky(h.code)[0]}</Text>
                  <Text style={{ width: 44, color: C.ink }}>{Math.round(h.temp)}°</Text>
                  <Text style={{ width: 52, color: h.rainP >= 50 ? C.low : C.mute }}>{h.rainP}%</Text>
                  <Text style={{ flex: 1, color: C.mute }}>{compass(h.dir)} {Math.round(h.wind)}–{Math.round(h.gust)}</Text>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C[c.lvl] }} />
                </Row>
              );
            })}
            <Small style={{ marginTop: 6 }}>Temperature, chance of rain, wind direction it comes from and speed–gusts in km/h.</Small>
          </Card>
        </>)}

        <H2>Your bike routes</H2>
        <Card>
          <Small>Add the places you ride towards. Pulse tells you which one to head for first so the wind is behind you on the way home.</Small>
          <Small style={{ marginTop: 6 }}>Best of all: open a past ride or run with a map (Log → the session) and tap “Save as one of my routes”. Pulse then shows the forecast wind along the whole route and which way round to do it.</Small>
          {set.routes.map(r => (
            <Row key={r.name} style={{ flexWrap: 'nowrap', marginTop: 8 }}>
              <Text style={{ flex: 1, color: C.ink }}>{r.name} <Text style={{ color: C.mute }}>· {r.track ? 'full route from a session' : `heads ${compass(r.bearing)}`}</Text></Text>
              <Pressable onPress={() => setWeather({ routes: set.routes.filter(x => x.name !== r.name) })} accessibilityLabel={`Remove ${r.name}`} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 22, color: C.mute }}>×</Text>
              </Pressable>
            </Row>
          ))}
          <View style={{ marginTop: 14, gap: 8 }}>
            <Field label="Route name" value={route.name} onChangeText={v => setRoute(x => ({ ...x, name: v }))} placeholder="e.g. Cape Recife" style={{ minWidth: 0 }} />
            <Small>Which way do you head out? Tap a direction:</Small>
            <Row>{DIRS.map((d, n) => <Chip key={d} label={d} on={route.dir === n * 45} onPress={() => setRoute(x => ({ ...x, dir: n * 45 }))} />)}</Row>
            {route.dir != null && <Button title={`Add ${route.name.trim() || 'route'} (${DIRS[route.dir / 45]})`} style={{ alignSelf: 'flex-start' }} onPress={() => addRoute(route.dir)} />}
            <Small style={{ marginTop: 6 }}>Not sure of the direction? Search for the place and Pulse works it out from your location:</Small>
            <Field label="Place to find" value={route.q} onChangeText={v => setRoute(x => ({ ...x, q: v }))} placeholder="e.g. Cape Recife" style={{ minWidth: 0 }} />
            <Button kind="ghost" title="Find" style={{ alignSelf: 'flex-start' }} onPress={() => search(route.q || route.name, r => setRoute(x => ({ ...x, found: r })))} />
            {route.found?.map(p => (
              <Button key={p.name + p.lat} kind="ghost" title={`${p.name} (${compass(bearing(set.home, p))})`} onPress={() => addRoute(bearing(set.home, p), p)} />
            ))}
          </View>
          {msg && <Text style={{ color: C.low, marginTop: 8 }}>{msg}</Text>}
        </Card>
        <H2>Your places</H2>
        <Card>
          <Small>Tap a place at the top of this page to see its forecast. Add places you train or race at.</Small>
          {places.map(p => (
            <Row key={p.name} style={{ flexWrap: 'nowrap', marginTop: 8 }}>
              <Text style={{ flex: 1, color: C.ink }}>{p.name}{p.name === set.home.name ? <Text style={{ color: C.mute }}> · showing</Text> : null}</Text>
              {p.name !== set.home.name && (
                <Pressable onPress={() => setWeather({ places: places.filter(x => x.name !== p.name) })} accessibilityLabel={`Remove ${p.name}`} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 22, color: C.mute }}>×</Text>
                </Pressable>
              )}
            </Row>
          ))}
          <Field label="Add a place" value={addQ} onChangeText={setAddQ} placeholder="e.g. Kasouga" style={{ marginTop: 12, minWidth: 0 }} />
          <Button kind="ghost" title="Search" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => search(addQ, setAddFound)} />
          {addFound?.map(p => <Button key={p.name + p.lat} kind="ghost" title={p.name} style={{ marginTop: 6 }} onPress={() => { setWeather({ places: [...places.filter(x => x.name !== p.name), p], home: p }); setAddFound(null); setAddQ(''); setStart(null); }} />)}
        </Card>
        <Button kind="ghost" title="Change location" style={{ marginTop: 16, alignSelf: 'flex-start' }} onPress={() => setWeather({ home: null })} />
      </>)}
    </ScrollView>
  );
}
