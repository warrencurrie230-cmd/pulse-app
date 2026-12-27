// Find a food in the Open Food Facts database: search by name or scan the barcode,
// choose how much you had, and add it.
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { cleanBarcode, foodLabel, forGrams, lookupBarcode, searchFoods } from '../lib/foodsearch';
import { Button, C, Field, Row, Small } from './ui';

const macroLine = f => `${f.kcal} kcal · P ${f.protein ?? '?'} · C ${f.carbs ?? '?'} · F ${f.fat ?? '?'}`;
const camHelp = 'Pulse couldn’t open the camera. Allow camera access for this site in iPhone Settings → Safari → Camera, or use “Photo of the barcode” or type the numbers.';

async function reader() {
  const { BrowserMultiFormatReader } = await import('@zxing/browser');
  return new BrowserMultiFormatReader();
}

// Live camera view that reads the first barcode it sees.
function LiveScanner({ onCode, onClose }) {
  const vid = useRef(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let ctl = null, done = false;
    (async () => {
      try {
        const r = await reader();
        ctl = await r.decodeFromConstraints({ audio: false, video: { facingMode: 'environment' } }, vid.current, (res, _e, c) => {
          if (res && !done) { done = true; c.stop(); onCode(res.getText()); }
        });
        if (done) ctl.stop();
      } catch {
        setErr(camHelp);
      }
    })();
    return () => { done = true; if (ctl) ctl.stop(); };
  }, [onCode]);
  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ borderRadius: 14, overflow: 'hidden', backgroundColor: '#000', height: 240, alignItems: 'center', justifyContent: 'center' }}>
        {createElement('video', { ref: vid, playsInline: true, muted: true, autoPlay: true, style: { width: '100%', height: '100%', objectFit: 'cover' } })}
        <View pointerEvents="none" style={{ position: 'absolute', left: '12%', right: '12%', top: '38%', bottom: '38%', borderWidth: 2, borderColor: C.coral, borderRadius: 8 }} />
      </View>
      <Small style={{ marginTop: 6 }}>Hold the barcode inside the box. It reads by itself.</Small>
      {err && <Text style={{ color: C.low, marginTop: 6 }}>{err}</Text>}
      <Button title="Stop scanning" kind="ghost" style={{ marginTop: 8 }} onPress={onClose} />
    </View>
  );
}

// Read a barcode from a photo (works even where live camera is blocked).
function photoBarcode() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.setAttribute('capture', 'environment');
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return resolve(null);
      const url = URL.createObjectURL(f);
      try {
        const r = await reader();
        const res = await r.decodeFromImageUrl(url);
        resolve(res.getText());
      } catch {
        reject(new Error('No barcode found in that photo. Get closer, keep it flat and in focus, or type the numbers.'));
      } finally { URL.revokeObjectURL(url); }
    };
    input.click();
  });
}

function Result({ item, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line, minHeight: 44 }}>
      <Text style={{ color: C.ink, fontWeight: '600' }}>{item.name}{item.brand ? <Text style={{ color: C.mute, fontWeight: '400' }}> · {item.brand}</Text> : null}</Text>
      <Small>Per 100 g: {macroLine(item.per100)}{item.serving ? ` · serving ${item.serving.label}` : ''}</Small>
    </Pressable>
  );
}

function Amount({ item, slot, onAdd, onBack }) {
  const opts = [...(item.serving ? [{ k: 'serving', label: `1 serving (${item.serving.label})`, g: item.serving.g }] : []), { k: '100', label: '100 g', g: 100 }];
  const [pick, setPick] = useState(opts[0].k);
  const [grams, setGrams] = useState('');
  const custom = parseFloat(String(grams).replace(',', '.'));
  const g = pick === 'custom' ? (custom > 0 ? custom : 0) : opts.find(o => o.k === pick).g;
  const vals = forGrams(item, g);
  return (
    <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: C.go, backgroundColor: C.bg }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>{item.name}{item.brand ? ` · ${item.brand}` : ''}</Text>
      <Small style={{ marginTop: 2 }}>How much did you have?</Small>
      <Row style={{ marginTop: 8 }}>
        {[...opts, { k: 'custom', label: 'Grams…' }].map(o => (
          <Pressable key={o.k} onPress={() => setPick(o.k)} accessibilityRole="button" accessibilityState={{ selected: pick === o.k }}
            style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: pick === o.k ? C.plum : C.line, backgroundColor: pick === o.k ? C.plum : C.bg }}>
            <Text style={{ color: pick === o.k ? '#fff' : C.ink, fontWeight: '600', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        ))}
      </Row>
      {pick === 'custom' && <Field label="Grams (or ml)" value={grams} onChangeText={setGrams} keyboardType="decimal-pad" placeholder="e.g. 150" style={{ marginTop: 8, minWidth: 0 }} />}
      <Text style={{ color: C.ink, marginTop: 10, fontWeight: '600' }}>{g > 0 ? macroLine(vals) : 'Enter the grams'}</Text>
      <Row style={{ marginTop: 10 }}>
        <Button title={`Add to ${slot}`} disabled={!(g > 0)} onPress={() => onAdd({ name: foodLabel(item, g), ...vals, src: 'off', ...(item.code ? { code: item.code } : {}) })} />
        <Button title="Back" kind="ghost" onPress={onBack} />
      </Row>
      <Small style={{ marginTop: 8 }}>From Open Food Facts, a free database filled in by volunteers. Check against the label if a number looks odd.</Small>
    </View>
  );
}

export default function FoodFinder({ slot, onAdd }) {
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(null);
  const [item, setItem] = useState(null);
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState(null);
  const web = Platform.OS === 'web';

  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg(e.message || 'The food database couldn’t be reached. Check your signal and try again.'); }
    setBusy(false);
  };
  const search = () => run(async () => {
    const r = await searchFoods(q); setItem(null); setList(r);
    if (!r.length) setMsg('Nothing found. Try fewer words, or a brand name.');
  });
  const byCode = useCallback(c => {
    setScan(false); setCode(cleanBarcode(c));
    run(async () => {
      const r = await lookupBarcode(c); setList(null);
      if (r) setItem(r);
      else setMsg(`Barcode ${cleanBarcode(c)} isn’t in the food database yet. Search by name, or type the values from the label below (per serving, or per 100 g with the grams you ate).`);
    });
  }, []);
  const photo = () => run(async () => { const c = await photoBarcode(); if (c) byCode(c); });

  return (
    <View style={{ marginTop: 14 }}>
      <Row style={{ alignItems: 'flex-end', flexWrap: 'nowrap' }}>
        <Field label="Search foods" value={q} onChangeText={setQ} placeholder="e.g. oats, Woolworths yoghurt" onSubmitEditing={search} returnKeyType="search" style={{ minWidth: 0, flex: 1 }} />
        <Button title="Search" onPress={search} disabled={q.trim().length < 2 || busy} />
      </Row>
      {web && (
        <Row style={{ marginTop: 10 }}>
          <Button title={scan ? 'Scanning…' : 'Scan barcode'} kind="ghost" onPress={() => { setMsg(null); setList(null); setItem(null); setScan(true); }} />
          <Button title="Photo of the barcode" kind="ghost" onPress={photo} />
        </Row>
      )}
      {scan && <LiveScanner onCode={byCode} onClose={() => setScan(false)} />}
      <Row style={{ alignItems: 'flex-end', flexWrap: 'nowrap', marginTop: 10 }}>
        <Field label="Or type the barcode numbers" value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="e.g. 6001087340014" style={{ minWidth: 0, flex: 1 }} />
        <Button title="Look up" kind="ghost" onPress={() => byCode(code)} disabled={cleanBarcode(code).length < 6 || busy} />
      </Row>
      {busy && <ActivityIndicator style={{ marginTop: 10 }} color={C.coral} />}
      {msg && <Text style={{ color: C.mid, marginTop: 8 }}>{msg}</Text>}
      {item && <Amount key={item.code || item.name} item={item} slot={slot} onBack={() => setItem(null)} onAdd={e => { onAdd(e); setItem(null); setList(null); setQ(''); setCode(''); }} />}
      {!item && list && list.length > 0 && (
        <View style={{ marginTop: 8 }}>
          <Small>Tap a food to choose how much.</Small>
          {list.map((x, i) => <Result key={`${x.code}-${i}`} item={x} onPress={() => setItem(x)} />)}
        </View>
      )}
    </View>
  );
}
