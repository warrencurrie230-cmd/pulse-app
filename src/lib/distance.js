// Distances shown the way your watch shows them: swims in metres (1,178 m), everything else to
// two decimals (4.89 km). Pulse keeps the exact distance and only rounds when showing it.
export const isSwim = w => /swim/i.test(`${w?.type || ''} ${w?.sport || ''}`);
export function distText(km, swim) {
  if (km == null || !(km > 0)) return null;
  return swim ? `${Math.round(km * 1000).toLocaleString('en-GB')} m` : `${km.toFixed(2)} km`;
}
export const wDist = w => distText(w?.km, isSwim(w));
