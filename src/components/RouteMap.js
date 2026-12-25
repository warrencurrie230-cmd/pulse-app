// A map of the session's GPS track (from intervals.icu), drawn with Leaflet on OpenStreetMap.
import { createElement, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { C, Small } from './ui';
import 'leaflet/dist/leaflet.css';

const dot = (color, label) => `<div style="box-sizing:border-box;width:18px;height:18px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);color:#fff;font:700 9px/12px sans-serif;text-align:center">${label}</div>`;

export function RouteMap({ route, height = 280, segs = null, arrows = [], legend = null }) {
  const box = useRef(null);
  const map = useRef(null);
  const [big, setBig] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !box.current || !route?.length) return undefined;
    let dead = false;
    (async () => {
      try {
        const L = (await import('leaflet')).default;
        if (dead || !box.current) return;
        const m = L.map(box.current, { zoomControl: true, attributionControl: true, dragging: true, tap: false, scrollWheelZoom: false });
        map.current = m;
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m);
        L.polyline(route, { color: '#fff', weight: 7, opacity: 0.9 }).addTo(m);
        const line = L.polyline(route, { color: C.coral, weight: 4, opacity: segs ? 0 : 1 }).addTo(m);
        // Colour each stretch (e.g. headwind / tailwind) when given.
        if (segs) for (const sg of segs) L.polyline([sg.a, sg.b], { color: sg.color, weight: 5, lineCap: 'round' }).addTo(m);
        // Arrows for wind and swell, in the top-right corner.
        if (arrows.length) {
          const Ctl = L.Control.extend({ onAdd: () => {
            const d = L.DomUtil.create('div');
            d.style.cssText = 'background:rgba(255,255,255,.92);border-radius:10px;padding:6px 8px;font:600 11px sans-serif;color:#17121a;box-shadow:0 1px 4px rgba(0,0,0,.25)';
            // Arrow points the way it's going (wind and swell directions are where they come FROM).
            d.innerHTML = arrows.map(a => `<div style="display:flex;align-items:center;gap:6px;margin:2px 0"><span style="display:inline-block;transform:rotate(${(a.from + 180) % 360}deg);font-size:16px;color:${a.color}">↑</span>${a.label}</div>`).join('');
            return d;
          } });
          new Ctl({ position: 'topright' }).addTo(m);
        }
        const icon = (c, l) => L.divIcon({ html: dot(c, l), className: '', iconSize: [18, 18], iconAnchor: [9, 9] });
        const a = route[0], b = route[route.length - 1];
        const loop = Math.abs(a[0] - b[0]) < 0.0015 && Math.abs(a[1] - b[1]) < 0.0015;
        if (!loop) L.marker(b, { icon: icon(C.ink, ''), keyboard: false, title: 'Finish' }).addTo(m);
        L.marker(a, { icon: icon(C.go, loop ? '↺' : ''), keyboard: false, title: 'Start' }).addTo(m);
        m.fitBounds(line.getBounds(), { padding: [18, 18] });
      } catch {
        if (!dead) setErr('The map couldn’t load. Check your signal.');
      }
    })();
    return () => { dead = true; if (map.current) { map.current.remove(); map.current = null; } };
  }, [route, segs, arrows]);

  // Resize the map when it grows or shrinks.
  useEffect(() => { const t = setTimeout(() => map.current?.invalidateSize(), 50); return () => clearTimeout(t); }, [big]);

  if (Platform.OS !== 'web' || !route?.length) return null;
  return (
    <View>
      <View style={{ height: big ? 520 : height, borderRadius: 14, overflow: 'hidden', backgroundColor: C.line }}>
        {createElement('div', { ref: box, style: { width: '100%', height: '100%' }, 'aria-label': 'Map of the session route' })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
        <Small style={{ flex: 1 }}>{legend ? legend + ' ' : ''}Green dot: start (↺ when you finished there too) · dark dot: finish. Pinch to zoom, drag to move.</Small>
        <Pressable onPress={() => setBig(b => !b)} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: C.coral, fontWeight: '700' }}>{big ? 'Smaller' : 'Bigger map'}</Text>
        </Pressable>
      </View>
      {err && <Text style={{ color: C.low, marginTop: 4 }}>{err}</Text>}
    </View>
  );
}
