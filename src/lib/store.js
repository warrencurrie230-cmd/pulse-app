// All of the app's data lives here, shared by every screen through React "context".
//
// - manual:     check-ins you type in, by date
// - synced:     wellness rows from intervals.icu, by date
// - workouts:   workouts you log in the app
// - activities: activities from intervals.icu
// What you type in always wins over a synced value for the same day.
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { clearOtherWorkouts, getLaps, getStreams, pull, sendWorkouts } from './intervals';
import { forecast } from './weather';
import { key, addDays } from './dates';
import { energy, loadByDay } from './coach';
import { garminEvents, planWithIds, readPlan, setRaceContext, sportOf } from './coachplan';
import { predictedFinish } from './raceplan';
import { moveSession } from './calendar';
import { setPerfContext } from './performance';
import { waterMl } from './nutrition';
import { setLinks } from './compliance';
import { fetchBests } from './bests';
import { kmFromPower } from './estimate';
import { pullGarmin, garminStatus, readConnection, garminActivityFor } from './garmin';
import { fetchConditions, fetchSeaForecast } from './conditions';
import { allRaces, mainRace } from './races';
import { fetchHistory } from './totals';

const DATA_KEY = 'pulse:data:v1';
const CREDS_KEY = 'pulse.intervals'; // secure storage key: letters, numbers, . - _ only
const SYNC_DAYS = 56;
const GARMIN_KEY = 'pulse.garmin'; // the Garmin go-between's address and access code
const GARMIN_DAYS = 27;

// The API key goes in the phone's secure storage (Keychain / Keystore).
// The web version is only for testing; it has no secure storage.
const secure = Platform.OS === 'web'
  ? { get: k => AsyncStorage.getItem(k), set: (k, v) => AsyncStorage.setItem(k, v), del: k => AsyncStorage.removeItem(k) }
  : { get: k => SecureStore.getItemAsync(k), set: (k, v) => SecureStore.setItemAsync(k, v), del: k => SecureStore.deleteItemAsync(k) };

const lapsBusy = new Set(); // sessions whose laps are being fetched
const EMPTY = { manual: {}, synced: {}, workouts: [], activities: [], settings: { plan: 'hybrid' }, coachPlan: null, food: {}, myFoods: [], shop: {}, lastSync: null, garmin: {}, feel: {}, weather: { home: null, routes: [] }, wx: null, athlete: {}, race: null, races: null, coachReviews: {}, laps: {}, checkins: [], lastBackup: null, streams: {}, niggles: {}, moves: [], results: [], links: {}, conditions: {}, totals: null, raceWeek: {}, gear: [], transitions: [], glucose: [], bests: null, gsynced: {}, lastGarmin: null, liftLog: {}, gact: {}, supps: [], cardKit: null, cardText: {}, strava: null, paceFrom: null };
const Ctx = createContext(null);
let wxBusy = false; // a forecast request is on its way

export function DataProvider({ children }) {
  const [data, setData] = useState(EMPTY);
  const [creds, setCreds] = useState(null); // { athleteId, apiKey }
  const [gconn, setGconn] = useState(null); // { url, code } for the Garmin go-between
  const [gsync, setGsync] = useState({ busy: false, error: null });
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState({ busy: false, error: null });
  const [wxState, setWx] = useState({ busy: false, error: null });
  const loaded = useRef(false);

  // Save whenever the data changes (after the first load).
  // If the phone's storage is full, old session charts and conditions are cleared (they can be fetched again)
  // and the save is tried once more. The size is shown in Settings.
  const [storage, setStorage] = useState({ size: 0, error: false, trimmed: false });
  useEffect(() => {
    if (!loaded.current) return;
    const text = JSON.stringify(data), size = Math.round(text.length / 10240) * 10240;
    AsyncStorage.setItem(DATA_KEY, text).then(() => setStorage(o => (o.size === size && !o.error ? o : { ...o, size, error: false })), () => {
      const slim = { ...data, streams: Object.fromEntries(Object.entries(data.streams || {}).sort((a, b) => b[1].t - a[1].t).slice(0, 5)), conditions: {}, wx: null };
      const t2 = JSON.stringify(slim);
      AsyncStorage.setItem(DATA_KEY, t2).then(() => { setStorage({ size: t2.length, error: false, trimmed: true }); setData(slim); }, () => setStorage({ size, error: true, trimmed: false }));
    });
  }, [data]);

  const update = useCallback(fn => setData(d => ({ ...d, ...fn(d) })), []);

  // Garmin Connect: the last 4 weeks of Body Battery, stress, sleep stages and HRV status.
  const runGarmin = useCallback(async g => {
    if (!g) return { ok: false };
    setGsync({ busy: true, error: null });
    try {
      const now = new Date(), res = await pullGarmin(g, key(addDays(now, -GARMIN_DAYS)), key(now));
      update(d => ({ gsynced: { ...d.gsynced, ...res }, lastGarmin: Date.now() }));
      setGsync({ busy: false, error: null });
      return { ok: true, days: Object.keys(res).length };
    } catch (e) { const error = e?.message || 'Garmin sync failed.'; setGsync({ busy: false, error }); return { ok: false, error }; }
  }, [update]);

  // The first sync (or the first after this update) pulls a full year; after that, 8 weeks at a time.
  const histFrom = useRef(null);
  useEffect(() => { histFrom.current = data.historyFrom || null; }, [data.historyFrom]);
  const runSync = useCallback(async (c = creds) => {
    if (gconn) runGarmin(gconn);
    if (!c) return { ok: false, error: 'Connect intervals.icu in Settings first.' };
    setSync({ busy: true, error: null });
    try {
      const now = new Date();
      const full = !histFrom.current, from = key(addDays(now, full ? -365 : -SYNC_DAYS));
      const res = await pull(c, from, key(now));
      if (full) histFrom.current = from;
      update(d => ({ synced: { ...d.synced, ...res.metrics }, activities: mergeActivities(d.activities, res.activities), lastSync: Date.now(), ...(res.athlete ? { athlete: res.athlete } : {}), ...(full ? { historyFrom: from } : {}) }));
      setSync({ busy: false, error: null });
      return { ok: true, days: Object.keys(res.metrics).length, activities: res.activities.length };
    } catch (e) {
      const error = e?.message || 'Sync failed.';
      setSync({ busy: false, error });
      return { ok: false, error };
    }
  }, [creds, update, gconn, runGarmin]);

  // Weather forecast for your home location, kept for an hour.
  const refreshWeather = useCallback(async (home, force, wx) => {
    if (!home || wxBusy) return;
    if (!force && wx && wx.lat === home.lat && wx.lon === home.lon && Date.now() - wx.at < 60 * 60 * 1000) return;
    wxBusy = true; setWx({ busy: true, error: null });
    try {
      const [hours, sea] = await Promise.all([forecast(home.lat, home.lon), fetchSeaForecast(home.lat, home.lon).catch(() => null)]);
      update(() => ({ wx: { at: Date.now(), lat: home.lat, lon: home.lon, hours, sea: sea?.sea || [], seaKm: sea?.seaKm ?? null } }));
      setWx({ busy: false, error: null });
    } catch (e) { setWx({ busy: false, error: e.message }); }
    wxBusy = false;
  }, [update]);

  // When the app opens: load saved data, then sync if the last sync was over 30 minutes ago.
  useEffect(() => {
    (async () => {
      let saved = null, c = null;
      try {
        const raw = await AsyncStorage.getItem(DATA_KEY);
        if (raw) { saved = { ...EMPTY, ...JSON.parse(raw) }; saved.coachPlan = planWithIds(saved.coachPlan); setData(saved); }
        const rawCreds = await secure.get(CREDS_KEY);
        if (rawCreds) { c = JSON.parse(rawCreds); setCreds(c); }
        const rawG = await secure.get(GARMIN_KEY);
        if (rawG) { const g = JSON.parse(rawG); setGconn(g); if (!saved?.lastGarmin || Date.now() - saved.lastGarmin > 30 * 60 * 1000) runGarmin(g); }
      } catch { /* start empty */ }
      loaded.current = true;
      setReady(true);
      if (c && (!saved?.lastSync || Date.now() - saved.lastSync > 30 * 60 * 1000)) runSync(c);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- run once on open

  const value = useMemo(() => {
    // Race results and today's FTP feed every race-time prediction.
    const ftpNow = data.athlete?.bike?.ftp || [...data.activities].sort((a, b) => b.date.localeCompare(a.date)).find(a => a.ftp)?.ftp || null;
    setPerfContext({ results: data.results || [], ftp: ftpNow, paceFrom: data.paceFrom || null, strava: data.strava?.rows || [] });
    setLinks(data.links, data.coachPlan);
    // Every screen sees all your races, and race = the main one (next A race, else the next race).
    const races = allRaces(data), view = { ...data, races, race: mainRace(races, key(new Date())) };

    // Garmin first, then intervals.icu on top where both have a value, then your own entries.
    const metrics = {};
    for (const [d, m] of Object.entries(data.gsynced || {})) metrics[d] = { ...m };
    for (const [d, m] of Object.entries(data.synced)) {
      metrics[d] = { ...(metrics[d] || { date: d }) };
      for (const [f, v] of Object.entries(m)) if (v != null) metrics[d][f] = v;
    }
    for (const [d, m] of Object.entries(data.manual)) {
      metrics[d] = { ...(metrics[d] || { date: d }) };
      for (const [f, v] of Object.entries(m)) if (v != null) metrics[d][f] = v;
    }
    // Sets and comments added in a session review replace what that session had for those exercises.
    const lifted = w => { const l = data.liftLog?.[w.id] ?? (w.merged || []).map(m => data.liftLog?.[m.id]).find(Boolean); return l ? { ...w, sets: l.sets ?? w.sets, exNotes: l.notes || {} } : w; };
    // A session you linked as part of another (e.g. a rower warm-up done as its own watch activity) adds its
    // time and load to that one, and isn't matched to the plan by itself.
    const partsOf = {};
    for (const [pid, to] of Object.entries(data.links || {})) if (String(to).startsWith('with:')) (partsOf[to.slice(5)] ||= []).push(pid);
    const raw = [...data.workouts, ...data.activities], byId = Object.fromEntries(raw.map(w => [w.id, w]));
    // Merged: the same session recorded twice (e.g. the Pulse workout timer and your watch). The copy you merged
    // disappears; the one kept takes its sets, effort and notes, and keeps the watch's time and heart rate.
    const mergedFrom = {};
    for (const [pid, to] of Object.entries(data.links || {})) if (String(to).startsWith('merge:') && byId[to.slice(6)]) (mergedFrom[to.slice(6)] ||= []).push(pid);
    const absorb = w => {
      const ms = (mergedFrom[w.id] || []).map(id => byId[id]).filter(Boolean);
      if (!ms.length) return w;
      const pick = f => w[f] ?? ms.find(m => m[f] != null)?.[f];
      const named = w.source === 'intervals' ? ms.find(m => m.source !== 'intervals') : null; // your own name beats the watch's "Strength"
      // Anything the kept copy is missing (heart rate, power, cadence, zones…) is filled in from the other copy.
      const fill = {};
      for (const m of ms) for (const [f, v] of Object.entries(m)) if (v != null && w[f] == null && fill[f] == null && !['id', 'name', 'source', 'date', 't', 'kmEst'].includes(f)) fill[f] = v;
      return { ...w, ...fill, name: named?.name || w.name, km: pick('km'), hr: pick('hr'), rpe: pick('rpe'),
        sets: w.sets?.length ? w.sets : ms.find(m => m.sets?.length)?.sets, note: [w.note, ...ms.map(m => m.note)].filter(Boolean).join(' · ') || undefined,
        merged: ms.map(m => ({ id: m.id, name: m.name, sets: m.sets?.length || 0, min: m.min, source: m.source })) };
    };
    const joined = w => {
      if (String(data.links?.[w.id] || '').startsWith('with:') && byId[data.links[w.id].slice(5)]) return { ...w, partOf: data.links[w.id].slice(5) };
      const ps = (partsOf[w.id] || []).map(id => byId[id]).filter(Boolean);
      if (!ps.length) return w;
      const add = f => (w[f] != null || ps.some(p => p[f] != null) ? Math.round((w[f] || 0) + ps.reduce((a, p) => a + (p[f] || 0), 0)) : w[f]);
      return { ...w, min: add('min'), load: add('load'), parts: ps.map(p => ({ id: p.id, name: p.name, sport: p.sport, min: p.min, km: p.km })) };
    };
    // Rides with power but no distance (indoor trainer) get an estimated distance, shown as an estimate.
    const kg = Object.keys(data.manual || {}).sort().map(k => data.manual[k].weight).filter(Boolean).pop() || data.athlete?.weight || 80;
    const estimated = w => (w.km || !w.watts || !w.min || sportOf(w) !== 'Bike' ? w : { ...w, kmEst: kmFromPower(w.watts, w.min, kg) });
    const all = raw.map(estimated).filter(w => !(String(data.links?.[w.id] || '').startsWith('merge:') && byId[data.links[w.id].slice(6)])).map(absorb).map(joined).map(lifted).sort((a, b) => b.date.localeCompare(a.date) || (b.t || 0) - (a.t || 0));
    // Energy estimate for each day, unless you typed in a body battery from your Garmin app.
    const loads = loadByDay(all);
    for (const d of Object.keys(metrics)) {
      if (metrics[d].bb != null) continue;
      const e = energy(metrics, loads, d);
      if (e) { metrics[d].bb = e.score; metrics[d].bbEst = e.parts; }
    }
    setRaceContext(races, r => predictedFinish(r, metrics, all, data.athlete), data.transitions || []);
    return {
      ready, metrics, workouts: all, data: view, creds, sync, wxState, gconn, gsync,
      syncGarmin: () => runGarmin(gconn),
      // Check the line with the go-between before saving it.
      connectGarmin: async text => {
        const g = readConnection(text);
        await garminStatus(g);
        await secure.set(GARMIN_KEY, JSON.stringify(g)); setGconn(g);
        return runGarmin(g);
      },
      disconnectGarmin: async () => { await secure.del(GARMIN_KEY); setGconn(null); update(() => ({ gsynced: {}, lastGarmin: null })); },
      refreshWeather: force => refreshWeather(data.weather?.home, force, data.wx),
      setWeather: patch => { update(d => { const w = { ...(d.weather || EMPTY.weather), ...patch }; if (patch.home && !(w.places || []).some(p => p.name === patch.home.name)) w.places = [...(w.places || []), patch.home]; return { weather: w }; }); if (patch.home) refreshWeather(patch.home, true, null); },
      setRace: race => update(() => ({ race })),
      // Your races (more than one). race stays as the main one for older code.
      saveRace: r => update(d => ({ races: [...allRaces(d).filter(x => x.id !== r.id), r].sort((a, b) => a.date.localeCompare(b.date)) })),
      // Distance and time totals from your whole history: everything the first time, then just this year and last.
      loadTotals: async (force, onYear) => {
        if (!creds) return { ok: false, error: 'Connect intervals.icu in Settings first.' };
        const t = data.totals, fresh = t && Date.now() - t.at < 6 * 3600e3;
        if (fresh && !force) return { ok: true };
        try {
          const full = !t || force === 'all';
          const years = await fetchHistory(creds, { from: full ? null : new Date().getFullYear() - 1, onYear });
          update(d => ({ totals: { years: full ? years : { ...(d.totals?.years || {}), ...years }, at: Date.now() } }));
          return { ok: true };
        } catch (e) { return { ok: false, error: e?.message || 'Couldn’t get your history.' }; }
      },
      // Strava history (from Strava's archive): kept as short rows, added into the totals.
      // Sessions from a link (see app/add.js): into the Strava history rows and race results, skipping ones already there.
      addImported: p => {
        const out = { rows: 0, results: 0 };
        update(d => {
          const had = d.strava?.rows || [], rows = [...had], results = [...(d.results || [])];
          // skip only sessions Pulse already had (two in one link can be separate efforts, like heats)
          for (const r of p.rows) if (!had.some(h => sameRow(h, r))) { rows.push(r); out.rows++; }
          for (const r of p.results) {
            const i = results.findIndex(x => x.id === r.id);
            if (i < 0) { results.push(r); out.results++; } else if (r.pace === false) results[i] = { ...results[i], pace: false };
          }
          rows.sort((a, b) => a[0].localeCompare(b[0])); results.sort((a, b) => b.date.localeCompare(a.date));
          return { strava: { rows, at: d.strava?.at || Date.now() }, results };
        });
        return out;
      },
      saveStrava: rows => update(() => ({ strava: rows ? { rows, at: Date.now() } : null })),
      // Training from this date on is the athlete's current fitness; older data is history (distance done) only.
      setPaceFrom: v => update(() => ({ paceFrom: v || null })),
      // Personal bests from intervals.icu's power and pace curves. Fetched again after 6 hours.
      loadBests: async force => {
        if (!creds) return { ok: false, error: 'Connect intervals.icu in Settings first.' };
        if (!force && data.bests && Date.now() - data.bests.at < 6 * 3600e3) return { ok: true };
        try { const b = await fetchBests(creds); update(() => ({ bests: b })); return { ok: true }; }
        catch (e) { return { ok: false, error: e?.message || 'Couldn’t get your best efforts.' }; }
      },
      // Log or change one exercise's sets, and its comment, after the session.
      saveLift: (id, name, sets, note) => update(d => {
        const norm = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
        const w = all.find(x => x.id === id), cur = d.liftLog?.[id] || {};
        const others = (cur.sets ?? w?.sets ?? []).filter(s => norm(s.ex) !== norm(name));
        const notes = { ...(cur.notes || {}) };
        if (note && note.trim()) notes[name] = note.trim(); else delete notes[name];
        return { liftLog: { ...(d.liftLog || {}), [id]: { sets: [...others, ...sets.map(s => ({ ...s, ex: name }))], notes } } };
      }),
      // Garmin's summary of a gym session's sets (kept, so it's only asked for once).
      loadGarminActivity: async w => {
        if (!gconn || !w || data.gact?.[w.id]) return;
        try { const g = await garminActivityFor(gconn, w); update(d => ({ gact: { ...(d.gact || {}), [w.id]: g || { none: true, at: Date.now() } } })); } catch { /* try again next time */ }
      },
      setStepGoal: n => update(d => ({ settings: { ...d.settings, stepGoal: n } })),
      // Gear: add or edit, put one in use (the other of that kind stops counting), replace, remove.
      saveGear: g => update(d => {
        const list = (d.gear || []).filter(x => x.id !== g.id);
        const isNew = !(d.gear || []).some(x => x.id === g.id), t = key(new Date());
        const close = x => (x.kind === g.kind && x.sport === g.sport && isNew ? { ...x, periods: (x.periods || []).map(p => (p.to ? p : { ...p, to: t })) } : x);
        return { gear: [...list.map(close), isNew ? { ...g, periods: [{ from: g.from || t }] } : g] };
      }),
      wearGear: id => update(d => {
        const g = (d.gear || []).find(x => x.id === id), t = key(new Date());
        if (!g) return {};
        return { gear: d.gear.map(x => (x.id === id ? { ...x, retired: false, periods: [...(x.periods || []).filter(p => p.to), { from: t }] }
          : x.kind === g.kind && x.sport === g.sport ? { ...x, periods: (x.periods || []).map(p => (p.to ? p : { ...p, to: t })) } : x)) };
      }),
      retireGear: id => update(d => { const t = key(new Date()); return { gear: (d.gear || []).map(x => (x.id === id ? { ...x, retired: true, periods: (x.periods || []).map(p => (p.to ? p : { ...p, to: t })) } : x)) }; }),
      deleteGear: id => update(d => ({ gear: (d.gear || []).filter(x => x.id !== id) })),
      saveGlucose: r => update(d => ({ glucose: [...(d.glucose || []).filter(x => x.id !== r.id), r].sort((a, b) => b.t - a.t) })),
      deleteGlucose: id => update(d => ({ glucose: (d.glucose || []).filter(x => x.id !== id) })),
      setGlucoseUnit: u => update(d => ({ settings: { ...d.settings, glucoseUnit: u } })),
      saveTransition: x => update(d => ({ transitions: [...(d.transitions || []).filter(y => y.id !== x.id), x] })),
      deleteTransition: id => update(d => ({ transitions: (d.transitions || []).filter(y => y.id !== id) })),
      toggleRaceItem: (raceId, item) => update(d => { const w = { ...(d.raceWeek || {}) }; w[raceId] = { ...(w[raceId] || {}), [item]: !w[raceId]?.[item] }; return { raceWeek: w }; }),
      deleteRace: id => update(d => ({ races: allRaces(d).filter(x => x.id !== id) })),
      // Reps and laps of one intervals.icu session, fetched once and kept.
      loadLaps: async (id, force, sport) => {
        if (!creds || !String(id).startsWith('icu-') || lapsBusy.has(id) || (!force && data.laps?.[id]?.v === 2)) return; // v2: even splits for steady sessions
        lapsBusy.add(id);
        try { const list = await getLaps(creds, id, sport); update(d => ({ laps: { ...(d.laps || {}), [id]: { list, t: Date.now(), v: 2 } } })); }
        catch (e) { update(d => ({ laps: { ...(d.laps || {}), [id]: { list: [], t: Date.now(), err: e.message } } })); }
        finally { lapsBusy.delete(id); }
      },
      // A full year of history for long-term trends (normal syncs only fetch 8 weeks).
      loadHistory: async () => {
        if (!creds) return { ok: false, error: 'Connect intervals.icu in Settings first.' };
        try {
          const now = new Date();
          const res = await pull(creds, key(addDays(now, -365)), key(now));
          update(d => ({ synced: { ...res.metrics, ...d.synced }, activities: mergeActivities(d.activities, res.activities), historyFrom: key(addDays(now, -365)) }));
          return { ok: true, activities: res.activities.length };
        } catch (e) { return { ok: false, error: e?.message || 'Couldn’t load the history.' }; }
      },
      // Backups: note when one was made, and put a backup's data back (the API key is not in it).
      storage,
      markBackup: () => update(() => ({ lastBackup: Date.now() })),
      restoreBackup: saved => setData({ ...EMPTY, ...saved, coachPlan: planWithIds(saved.coachPlan || null), lastBackup: Date.now() }),
      // Heart rate, pace and power through one session, fetched once. Only the 40 most recent sessions are kept.
      loadStreams: async (id, force) => {
        const have = data.streams?.[id];
        if (!creds || !String(id).startsWith('icu-') || lapsBusy.has('s' + id) || (!force && have && (!have.st || have.st.route !== undefined || have.err))) return;
        lapsBusy.add('s' + id);
        try {
          const st = await getStreams(creds, id);
          update(d => { const all = { ...(d.streams || {}), [id]: { st, t: Date.now() } }; const keep = Object.entries(all).sort((a, b) => b[1].t - a[1].t).slice(0, 30); return { streams: Object.fromEntries(keep) }; });
        } catch (e) { update(d => ({ streams: { ...(d.streams || {}), [id]: { st: null, t: Date.now(), err: e.message } } })); }
        finally { lapsBusy.delete('s' + id); }
      },
      // Weather, wind, swell and tide during a session (needs its GPS route).
      loadConditions: async (w, route, force) => {
        const id = w.id;
        if (!route?.length || lapsBusy.has('c' + id) || (!force && data.conditions?.[id])) return;
        lapsBusy.add('c' + id);
        try {
          const cond = await fetchConditions(route, w);
          update(d => { const all = { ...(d.conditions || {}), [id]: cond || { err: 'none', at: Date.now() } }; return { conditions: Object.fromEntries(Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 30)) }; });
        } catch (e) { update(d => ({ conditions: { ...(d.conditions || {}), [id]: { err: e.message, at: Date.now() } } })); }
        finally { lapsBusy.delete('c' + id); }
      },
      // A session review written by Pulse Coach, kept with the session it's about.
      saveCoachReview: (id, r) => update(d => ({ coachReviews: { ...(d.coachReviews || {}), [id]: r } })),
      saveFeel: (id, f) => update(d => ({ feel: { ...(d.feel || {}), [id]: { ...f, t: Date.now() } } })),
      manualFor: d => data.manual[d] || {},
      saveCheckin: m => update(d => ({ manual: { ...d.manual, [m.date]: m } })),
      addWater: (dt, ml = 250) => update(d => {
        const { water, ...cur } = d.manual[dt] || { date: dt };
        const base = waterMl(d.manual[dt]) || waterMl(metrics[dt]);
        return { manual: { ...d.manual, [dt]: { ...cur, date: dt, waterMl: Math.max(0, Math.round(base + ml)) } } };
      }),
      saveWorkout: w => update(d => ({ workouts: [...d.workouts.filter(x => x.id !== w.id), w] })),
      deleteWorkout: id => update(d => ({ workouts: d.workouts.filter(x => x.id !== id) })),
      setPlan: plan => update(d => ({ settings: { ...d.settings, plan } })),
      // Link a finished session to a planned session by hand: its id, 'none' (extra), or null (let Pulse decide).
      linkSession: (id, to) => update(d => {
        const l = { ...(d.links || {}) };
        if (to && to !== 'none' && !/^(with|merge):/.test(String(to))) for (const k of Object.keys(l)) if (l[k] === to) delete l[k]; // one activity per planned session
        if (to) l[id] = to; else delete l[id];
        return { links: l };
      }),
      // Merge two copies of one session. The watch's copy is kept (it has the time and heart rate);
      // the other one's sets, plan link, how-it-felt and coach review move across if the kept one has none.
      mergeSessions: (aId, bId) => {
        const a = byId[aId], b = byId[bId];
        if (!a || !b) return null;
        const watch = x => x.source === 'intervals';
        const keep = watch(a) && !watch(b) ? a : watch(b) && !watch(a) ? b : !!a.km !== !!b.km ? (a.km ? a : b) : (a.min || 0) >= (b.min || 0) ? a : b, gone = keep === a ? b : a;
        update(d => {
          const l = { ...(d.links || {}) }, old = l[gone.id];
          if (old && !/^(with|merge):/.test(old) && old !== 'none' && !l[keep.id]) l[keep.id] = old;
          l[gone.id] = 'merge:' + keep.id;
          for (const k of Object.keys(l)) if (l[k] === 'with:' + gone.id) l[k] = 'with:' + keep.id;
          const move = f => (d[f]?.[gone.id] && !d[f]?.[keep.id] ? { [f]: { ...d[f], [keep.id]: d[f][gone.id] } } : {});
          return { links: l, ...move('feel'), ...move('coachReviews'), ...move('liftLog') };
        });
        return keep.id;
      },
      unmerge: id => update(d => { const l = { ...(d.links || {}) }; if (String(l[id] || '').startsWith('merge:')) delete l[id]; return { links: l }; }),
      // Your own race results, used for race-time predictions.
      saveResult: r => update(d => ({ results: [...(d.results || []).filter(x => x.id !== r.id), r].sort((a, b) => b.date.localeCompare(a.date)) })),
      deleteResult: id => update(d => ({ results: (d.results || []).filter(x => x.id !== id) })),
      // Aches and niggles for one day: { part: { pain, note } }. An empty object clears the day.
      saveNiggles: (dt, day) => update(d => { const n = { ...(d.niggles || {}) }; if (Object.keys(day).length) n[dt] = day; else delete n[dt]; return { niggles: n }; }),
      // Move one planned session (by id) to another day: alongside what's there, or swapped with it.
      // Remembered so the coach is told. Links follow the session, because they use its id.
      moveSession: (id, to, swap) => {
        const r = moveSession(data.coachPlan, id, to, swap);
        update(d => ({ coachPlan: r.plan, moves: [...(d.moves || []), r.move].slice(-40) }));
        return r.move;
      },
      // Reads the pasted plan; throws an Error with a readable message if it isn't one.
      importPlan: text => {
        const { checkins, ...p } = readPlan(text);
        // Weekly analyses are kept even when the plan is later replaced or removed.
        update(d => ({ coachPlan: p, moves: [], settings: { ...d.settings, plan: 'coach' }, checkins: [...checkins, ...(d.checkins || []).filter(c => !checkins.some(x => x.id === c.id))].sort((a, b) => b.t - a.t).slice(0, 60) }));
        return { ...p, checkins };
      },
      // Food log: entries by date, plus foods you've saved for quick adding.
      addFood: (dt, e) => update(d => ({ food: { ...d.food, [dt]: [...(d.food[dt] || []), { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now(), ...e }] } })),
      // Your supplements (name, dose, and calories if it has any, e.g. a protein shake), for one-tap logging.
      // Session cards: sponsor logos (kept for every card) and your own wording for one card.
      saveCardKit: kit => update(() => ({ cardKit: kit })),
      saveCardText: (id, t) => update(d => { const c = { ...(d.cardText || {}) }; if (Object.keys(t).length) c[id] = t; else delete c[id]; return { cardText: c }; }),
      saveSupp: x => update(d => ({ supps: [...(d.supps || []).filter(y => y.name.toLowerCase() !== x.name.toLowerCase()), x] })),
      deleteSupp: name => update(d => ({ supps: (d.supps || []).filter(y => y.name !== name) })),
      deleteFood: (dt, id) => update(d => ({ food: { ...d.food, [dt]: (d.food[dt] || []).filter(e => e.id !== id) } })),
      saveMyFood: f => update(d => ({ myFoods: [f, ...d.myFoods.filter(x => x.name.toLowerCase() !== f.name.toLowerCase())].slice(0, 60) })),
      deleteMyFood: name => update(d => ({ myFoods: d.myFoods.filter(x => x.name !== name) })),
      toggleShop: item => update(d => ({ shop: { ...d.shop, [item]: !d.shop[item] } })),
      clearShop: () => update(() => ({ shop: {} })),
      removePlan: () => update(d => ({ coachPlan: null, moves: [], settings: { ...d.settings, plan: d.settings.plan === 'coach' ? 'hybrid' : d.settings.plan } })),
      connect: async c => { await secure.set(CREDS_KEY, JSON.stringify(c)); setCreds(c); return runSync(c); },
      disconnect: async () => { await secure.del(CREDS_KEY); setCreds(null); update(() => ({ synced: {}, activities: [], lastSync: null })); },
      runSync: () => runSync(),
      // Send the coach's next 7 days to intervals.icu (which passes them on to Garmin).
      // garmin: { date: intervals.icu event id } so a resend replaces them instead of doubling up.
      // plan: pass a just-imported plan (the saved one isn't updated yet). Every run also removes planned workouts on those
      // 7 days that Pulse didn't send, so intervals.icu and Garmin only hold the current plan.
      sendToGarmin: async (plan = data.coachPlan) => {
        if (!creds) return { ok: false, error: 'Connect intervals.icu first (Log tab → Connect).' };
        if (!plan) return { ok: false, error: 'Import a plan from Pulse Coach first.' };
        const from = key(new Date()), dates = Array.from({ length: 7 }, (_, i) => key(addDays(new Date(), i)));
        const items = garminEvents(plan, from, 7);
        // Workouts Pulse sent before from today on (saved as { ev, date } per session, or just an id per date before double days).
        const sentFor = ([k, v]) => (v?.date || k.slice(0, 10)) >= from;
        const old = Object.entries(data.garmin || {}).filter(sentFor).map(([, v]) => v?.ev ?? v).filter(Boolean);
        try {
          const ids = await sendWorkouts(creds, items, old);
          const mine = Object.values(ids).map(v => v?.ev).filter(v => v != null);
          let removed = [];
          try { removed = await clearOtherWorkouts(creds, from, dates[6], mine); } catch { /* the new plan is sent; leave the rest */ }
          update(d => {
            const g = { ...(d.garmin || {}) };
            for (const e of Object.entries(g)) if (sentFor(e)) delete g[e[0]];
            for (const [k, v] of Object.entries(ids)) if (v != null) g[k] = v;
            for (const [k, v] of Object.entries(g)) if ((v?.date || k.slice(0, 10)) < key(addDays(new Date(), -30))) delete g[k]; // forget old ones
            return { garmin: g, garminSent: Date.now() };
          });
          return { ok: true, removed, sent: items.length, structured: items.filter(x => x.structured).length, auto: items.filter(x => x.auto).length, cardio: items.filter(x => ['Run', 'Ride', 'Swim'].includes(x.event.type)).length };
        } catch (e) { return { ok: false, error: e?.message || 'Sending failed.' }; }
      },
    };
  }, [data, creds, ready, sync, update, runSync, wxState, refreshWeather, storage, gconn, gsync, runGarmin]);

  return createElement(Ctx.Provider, { value }, children);
}

// The same saved session: same day and sport, distance within 10 m, and (where both have it) time within a minute.
const sameRow = (h, r) => h[0] === r[0] && h[1] === r[1] && Math.abs(h[2] - r[2]) < 0.01 && (!h[3] || !r[3] || Math.abs(h[3] - r[3]) <= 60);
function mergeActivities(old, fresh) {
  const ids = new Set(fresh.map(a => a.id));
  return [...old.filter(a => !ids.has(a.id)), ...fresh];
}

export const useData = () => useContext(Ctx);
