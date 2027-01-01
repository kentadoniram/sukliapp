// Currency conversions over the years: what you paid on average for each currency and coin, and what converting gained or lost.
// Kept free of the page so it can be tested. Averages are weighted by amount. Home values use the home side of a conversion
// when there is one, else the average cost of what was given, else the rate saved with the entry; money with no rate on record
// is left out of the cost and counted, never guessed.
import { pairBase } from './tradecalc.js';

export function fxBook(db, home, rateOf = () => 0) {
  const A = new Map(db.accounts.filter((a) => !a.deleted).map((a) => [a.id, a]));
  const pool = new Map(), pairs = new Map();
  const P = (cur) => { if (!pool.has(cur)) pool.set(cur, { qty: 0, cost: 0, realized: 0, years: new Map(), unpriced: 0 }); return pool.get(cur); };
  const add = (cur, qty, cost) => { if (cur !== home && qty > 0 && cost > 0) { const p = P(cur); p.qty += qty; p.cost += cost; } };
  // takes units out at their average cost; with proceeds, the difference is a realized gain or loss
  const take = (cur, qty, proceeds, year) => {
    const p = pool.get(cur); if (!p || !(p.qty > 0) || !(qty > 0)) return;
    const known = Math.min(qty, p.qty), cost = p.cost * known / p.qty;
    p.qty -= known; p.cost -= cost; if (p.qty < 1e-9) { p.qty = 0; p.cost = 0; }
    if (proceeds > 0) { const g = proceeds * known / qty - cost; p.realized += g; p.years.set(year, (p.years.get(year) || 0) + g); }
  };
  const saved = (t) => (t.fx > 0 && t.fx !== 1 ? t.fx : 0);
  for (const a of db.accounts) if (!a.deleted && a.costHome > 0 && a.open > 0) add(a.cur, a.open, a.costHome);
  for (const t of db.txs.filter((x) => !x.deleted && !x.cryptoLoan).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))) {
    const a = A.get(t.acct), year = String(t.date).slice(0, 4); if (!a || !(t.amount > 0)) continue;
    if (t.kind === 'income' && a.cur !== home) { if (saved(t)) add(a.cur, t.amount, t.amount * saved(t)); else P(a.cur).unpriced += 1; continue; }
    if (t.kind === 'expense') { take(a.cur, t.amount, 0, year); continue; }
    const b = A.get(t.toAcct), got = t.toAmount > 0 ? t.toAmount : t.amount;
    if (t.kind !== 'transfer' || !b || a.cur === b.cur) continue;
    if (Math.abs(got - t.amount) < 1e-9) continue;   // the same number on both sides of two currencies is not a rate
    const inv = pairBase(a.cur, b.cur, rateOf(a.cur), rateOf(b.cur)) === 'get';   // which side is "1 unit of"
    const base = inv ? b.cur : a.cur, quote = inv ? a.cur : b.cur, key = `${base}/${quote}`;
    if (!pairs.has(key)) pairs.set(key, { base, quote, n: 0, years: new Map() });
    const pr = pairs.get(key); pr.n += 1;
    for (const y of ['all', year]) {
      if (!pr.years.has(y)) pr.years.set(y, { bought: [0, 0], sold: [0, 0] });
      const side = pr.years.get(y)[inv ? 'bought' : 'sold']; side[0] += inv ? got : t.amount; side[1] += inv ? t.amount : got;
    }
    const p = pool.get(a.cur);
    const value = a.cur === home ? t.amount : b.cur === home ? got : p && p.qty > 0 ? p.cost / p.qty * t.amount : saved(t) * t.amount;
    if (a.cur !== home) take(a.cur, t.amount, value, year);
    if (value > 0) add(b.cur, got, value); else if (b.cur !== home) P(b.cur).unpriced += 1;
  }
  return { pairs: [...pairs.values()].sort((x, y) => y.n - x.n), pool };
}
