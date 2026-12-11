// A short, readable summary of the items on a split entry: "Milk (2), Eggs, Bread (3) +3 more".
// Used as the name when What was it? is left blank, as the hint under that field, and as the line under an entry in the lists.
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// items: [{ n, q }]; rows with no name are not counted as named
export function namedItems(items = []) {
  const seen = new Map();
  for (const it of items || []) {
    if (!it || it.tax || it.wd) continue;
    const n = clean(it.n); if (!n) continue;
    const k = n.toLowerCase(), q = Math.max(1, Number(it.q) || 1), o = seen.get(k);
    if (o) o.q += q; else seen.set(k, { n: cap(n), q });
  }
  return [...seen.values()];
}
export function itemSummary(items = [], { max = 3, limit = 60 } = {}) {
  const l = namedItems(items); if (!l.length) return '';
  const lab = (x) => (x.q > 1 ? `${x.n} (${x.q})` : x.n);
  let shown = l.slice(0, max), s = shown.map(lab).join(', ');
  while (shown.length > 1 && s.length > limit) { shown = shown.slice(0, -1); s = shown.map(lab).join(', '); }
  const more = l.length - shown.length;
  return more > 0 ? `${s} +${more} more` : s;
}
// "5 items" for a row that has no names
export const itemCountText = (items = []) => { const n = (items || []).filter((i) => i && !i.tax && !i.wd).length; return n ? `${n} item${n === 1 ? '' : 's'}` : ''; };
