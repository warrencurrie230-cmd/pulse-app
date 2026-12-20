// Small date helpers. Dates are stored as 'YYYY-MM-DD' strings in your local time.

const pad = n => String(n).padStart(2, '0');
export const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => key(new Date());
export const dow = d => (d.getDay() + 6) % 7; // Monday = 0
export const fmtDay = k => parse(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
