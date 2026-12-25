// Item Prices: what one of each item costs, shop by shop, worked out from your own itemised entries (maths in itemsolve.js).
// A line with a price gives it directly. Lines typed without a price are solved from several purchases at the same shop.
import { get, CUR, fmt, live } from './core.js';
import { esc } from './ui.js';
import { solveShop, itemKey } from './itemsolve.js';
import { backHdr } from './screens.js';

// one group per shop and currency: purchases = entries with items. Tax and whole-bill discount lines are taken out of the total.
export function shopPurchases(db) {
  const shops = new Map();
  for (const t of live(db.txs)) {
    if (t.kind !== 'expense' || !(t.items || []).length || !String(t.name || '').trim()) continue;
    const lines = t.items.filter((i) => !i.tax && !i.wd && String(i.n || '').trim());
    if (!lines.length) continue;
    const extra = t.items.filter((i) => i.tax || i.wd).reduce((s, i) => s + (+i.amt || 0), 0), key = `${t.name.trim().toLowerCase()}|${t.cur}`;
    const g = shops.get(key) || { name: t.name.trim(), cur: t.cur, purchases: [] };
    g.purchases.push({ id: t.id, date: t.date, total: t.amount - extra, items: lines.map((i) => ({ name: i.n, qty: i.q > 0 ? i.q : 1, unit: 'pc', tax: 0, ...(i.amt > 0 ? { line: i.amt } : {}) })) });
    shops.set(key, g);
  }
  return [...shops.values()].sort((a, b) => b.purchases.length - a.purchases.length);
}
export function solveShops(db, limit = 30) {
  return shopPurchases(db).slice(0, limit).map((g) => {
    const dec = (CUR[g.cur] || { dec: 2 }).dec, res = solveShop(g.purchases, { step: dec ? 0.01 : 1, whole: false });
    // the newest priced line of an item wins: shops change prices
    const newest = new Map(), known = new Map();
    for (const p of [...g.purchases].sort((a, b) => String(b.date).localeCompare(String(a.date)))) for (const i of p.items) { const k = itemKey(i.name, known); known.set(k, true); if (i.line != null && !newest.has(k)) newest.set(k, { price: i.line / i.qty, date: p.date.slice(0, 10) }); }
    return { ...g, notes: res.notes, items: res.items.map((r) => ({ ...r, seen: newest.get(r.key) || null })) };
  });
}
function line(it, cur) {
  const m = (n) => fmt(n, cur);
  const [value, how] = it.seen ? [m(it.seen.price), `paid ${it.seen.date}`] : it.status === 'solved' ? [m(it.price), 'worked out from your totals']
    : it.status === 'narrowed' ? [`${m(it.low)} to ${m(it.high)}`, 'about: needs more purchases'] : ['Not known yet', 'needs another purchase with different items'];
  return `<li><span>${esc(it.names[0])}<br><small class="muted">${how}</small></span><b>${value}</b></li>`;
}
export function itemprices() {
  const shops = solveShops(get());
  return `${backHdr('Item Prices')}<p class="hint">The price of one of each item, by shop, from the items on your entries. You can leave an item's price empty: with a few purchases from the same shop it is worked out from the totals.</p>
    ${shops.map((s) => `<section class="card"><h3>${esc(s.name)} <small class="muted">${s.purchases.length} ${s.purchases.length === 1 ? 'purchase' : 'purchases'}</small></h3><ul class="calfacts">${s.items.map((i) => line(i, s.cur)).join('')}</ul>${s.notes.map((n) => `<p class="hint">${esc(n)}</p>`).join('')}</section>`).join('') || '<p class="empty">No itemised entries yet. Add items to an entry to see their prices here.</p>'}`;
}
