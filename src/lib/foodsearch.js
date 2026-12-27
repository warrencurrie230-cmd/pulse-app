// Food lookup from Open Food Facts (free, open database of packaged foods).
// Search by name, or look up a barcode. Values come per 100 g and, when the
// label gives one, per serving.

const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity,quantity';

const n = v => (v == null || v === '' || isNaN(+v) ? null : +v);
const r1 = v => (v == null ? null : Math.round(v * 10) / 10);

// Turn one Open Food Facts product into Pulse's shape.
export function mapProduct(p) {
  if (!p) return null;
  const nu = p.nutriments || {};
  const kcal100 = n(nu['energy-kcal_100g']) ?? (n(nu.energy_100g) != null ? n(nu.energy_100g) / 4.184 : null);
  const name = (p.product_name || '').trim();
  if (!name || kcal100 == null) return null;
  const per100 = { kcal: Math.round(kcal100), protein: r1(n(nu.proteins_100g)), carbs: r1(n(nu.carbohydrates_100g)), fat: r1(n(nu.fat_100g)) };
  const servingG = n(p.serving_quantity);
  return {
    code: p.code || null,
    name,
    brand: (p.brands || '').split(',')[0].trim() || null,
    per100,
    serving: servingG ? { g: servingG, label: p.serving_size || `${servingG} g` } : null,
  };
}

// Values for a chosen amount in grams.
export function forGrams(item, g) {
  const f = (g || 0) / 100, p = item.per100;
  const sc = v => (v == null ? null : Math.round(v * f * 10) / 10);
  return { kcal: Math.round(p.kcal * f), protein: sc(p.protein), carbs: sc(p.carbs), fat: sc(p.fat) };
}

export const foodLabel = (item, g) => `${item.name}${item.brand ? ` (${item.brand})` : ''} · ${Math.round(g)} g`;

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`The food database answered ${res.status}. Try again in a minute.`);
  return res.json();
}

export async function searchFoods(text) {
  const q = text.trim();
  if (q.length < 2) return [];
  const url = `${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=24&fields=${FIELDS}`;
  const j = await getJson(url);
  const seen = new Set();
  return (j.products || []).map(mapProduct).filter(x => {
    if (!x) return false;
    const k = `${x.name}|${x.brand}`.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k); return true;
  }).slice(0, 15);
}

export const cleanBarcode = s => (s || '').replace(/\D/g, '');

export async function lookupBarcode(code) {
  const c = cleanBarcode(code);
  if (c.length < 6) throw new Error('That barcode looks too short. Check the numbers under the bars.');
  // The database answers 404 for a product it doesn't have: that's "not found", not an error. Also try the same code
  // with or without a leading zero (12-digit UPC vs 13-digit EAN).
  const tries = [...new Set([c, c.length === 12 ? '0' + c : null, c.length === 13 && c[0] === '0' ? c.slice(1) : null].filter(Boolean))];
  for (const t of tries) {
    const res = await fetch(`${OFF}/api/v2/product/${t}.json?fields=${FIELDS}`, { headers: { Accept: 'application/json' } });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`The food database answered ${res.status}. Try again in a minute.`);
    const j = await res.json();
    if (j.status !== 0 && j.product) return mapProduct({ ...j.product, code: t });
  }
  return null;
}
