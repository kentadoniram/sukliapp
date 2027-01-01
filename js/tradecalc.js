// Buy / sell / convert bookkeeping (average cost), kept free of the page so it can be tested.
// A trade is a transfer between your cash account and a holding, marked with t.trade = { side, asset, asset2, qty, qty2, valueHome, feeHome }.
//   buy      asset = holding bought, qty = units, valueHome = what it cost (home currency); the fee is added to the cost of the units
//   sell     asset = holding sold,   qty = units, valueHome = proceeds
//   convert  asset = coin given,     qty given;  asset2 = coin received, qty2 received; valueHome = worth of what was received
// Only units bought through trades have a known cost; what you held before Sukli has none, so it never inflates a gain.
// Moving the same coin between your own places (a plain transfer) takes its cost along, so selling it there still shows a gain or loss.
export function tradeBook(txs, accts = []) {
  const pos = new Map(), realized = [];
  const P = (id) => { if (!pos.has(id)) pos.set(id, { qty: 0, cost: 0, paid: {} }); return pos.get(id); };
  const addPaid = (p, cur, amt) => { if (cur && amt > 0) p.paid[cur] = (p.paid[cur] || 0) + amt; };
  // what you told Sukli you paid for the coins an account started with counts as its first purchase, so selling them at a loss (or a gain) is worked out too
  for (const a of accts) if (!a.deleted && a.costHome > 0 && a.open > 0) { const p = P(a.id); p.qty += a.open; p.cost += a.costHome; }
  // fees and taxes added to a trade later are their own expense (tradeOf); addCost = home value of one unit of its currency
  const extra = new Map(); for (const t of txs) if (!t.deleted && t.tradeOf && t.addCost > 0) extra.set(t.tradeOf, (extra.get(t.tradeOf) || 0) + t.amount * t.addCost);
  const holds = new Map(accts.filter((a) => a.type === 'crypto' || a.type === 'invest').map((a) => [a.id, a.cur]));
  const isMove = (t) => t.kind === 'transfer' && !t.trade && holds.has(t.acct) && holds.get(t.acct) === holds.get(t.toAcct);
  const move = (t) => {
    const p = pos.get(t.acct); if (!p || !(p.qty > 0)) return;
    const sent = t.amount + (t.fee > 0 && t.feeBy === 'from' ? t.fee : 0), got = (t.toAmount > 0 ? t.toAmount : t.amount) - (t.fee > 0 && t.feeBy === 'to' ? t.fee : 0);
    if (!(sent > 0)) return;
    const known = Math.min(sent, p.qty), part = known / p.qty, q = P(t.toAcct), cost = p.cost * part;   // a network fee stays in the cost of what arrived
    q.qty += Math.max(0, got) * known / sent; q.cost += cost;
    for (const k of Object.keys(p.paid)) { addPaid(q, k, p.paid[k] * part); p.paid[k] *= 1 - part; }
    p.qty -= known; p.cost -= cost; if (p.qty < 1e-12) { p.qty = 0; p.cost = 0; }
  };
  const list = txs.filter((t) => !t.deleted && (t.trade || isMove(t))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const sellOut = (t, id, qty, proceeds, fee) => {
    const p = P(id), known = Math.min(qty, p.qty), avg = p.qty > 0 ? p.cost / p.qty : 0, share = qty > 0 ? known / qty : 0;
    const cost = avg * known, got = proceeds * share, gain = got - cost - fee * share;
    const keep = p.qty > 0 ? Math.max(0, 1 - known / p.qty) : 0; for (const k of Object.keys(p.paid)) p.paid[k] *= keep;
    p.qty -= known; p.cost -= cost; if (p.qty < 1e-12) { p.qty = 0; p.cost = 0; }
    realized.push({ id: t.id, date: t.date, acct: id, qty, knownQty: known, proceeds: got, cost, fee: fee * share, gain });
  };
  for (const t of list) {
    if (!t.trade) { move(t); continue; }
    const x = t.trade, fee = (x.feeHome || 0) + (extra.get(t.id) || 0);
    if (x.side === 'buy') { const p = P(x.asset); p.qty += x.qty; p.cost += x.valueHome + fee; addPaid(p, x.paidCur, x.paidAmt); }   // the buying fee is part of what the units cost
    else if (x.side === 'sell') sellOut(t, x.asset, x.part != null ? P(x.asset).qty * x.part : x.qty, x.valueHome, fee);   // property: the share of it sold, whatever its value grew to
    else if (x.side === 'convert') { sellOut(t, x.asset, x.qty, x.valueHome, fee); const p = P(x.asset2); p.qty += x.qty2; p.cost += x.valueHome; addPaid(p, x.paidCur, x.paidAmt); }
  }
  const total = realized.reduce((s, r) => s + r.gain, 0);
  return { pos, realized, total };
}

// Quantity, price and total (or, for a swap, give, get and rate) describe one trade: any two give the third.
//   order = the fields the person typed, oldest first; the two typed last are the ones believed, the remaining field is worked out.
export const TRIO = { trade: ['qty', 'price', 'total'], swap: ['qty', 'qty2', 'rate'] };
export function fillMissing(kind, v, order, baseIsGive = false) {
  const trio = TRIO[kind], pick = order.filter((k) => trio.includes(k) && v[k] > 0).slice(-2);
  if (pick.length < 2) return null;
  const want = trio.find((k) => !pick.includes(k)), x = (k) => v[k];
  const val = kind === 'trade'
    ? { total: () => x('qty') * x('price'), price: () => x('total') / x('qty'), qty: () => x('total') / x('price') }[want]()
    : (baseIsGive ? { rate: () => x('qty2') / x('qty'), qty2: () => x('qty') * x('rate'), qty: () => x('qty2') / x('rate') } : { rate: () => x('qty') / x('qty2'), qty2: () => x('qty') / x('rate'), qty: () => x('qty2') * x('rate') })[want]();
  return Number.isFinite(val) && val > 0 ? { key: want, value: val } : null;
}

// Futures positions. A futures entry is booked on the margin account: opening costs only its fee, closing books the realized profit or loss.
//   t.fut = { action: 'open' | 'close', dir: 'long' | 'short', sym, qty, price, entry (close), pnl (close, before the fee), fee, lev }
// A position is one coin, one direction, on one margin account; its entry price is the average of what was opened.
export function futBook(txs) {
  const pos = new Map(), closed = [];
  for (const t of txs.filter((q) => !q.deleted && q.fut).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    const x = t.fut, key = `${t.acct}|${x.sym}|${x.dir}`; if (!pos.has(key)) pos.set(key, { acct: t.acct, sym: x.sym, dir: x.dir, qty: 0, entry: 0 });
    const p = pos.get(key);
    if (x.action === 'result') { closed.push({ id: t.id, date: t.date, acct: t.acct, sym: x.sym, dir: x.dir, qty: 0, pnl: x.pnl, fee: x.fee || 0 }); continue; }   // a profit or loss typed by hand: nothing to open or close
    if (x.action === 'open') { p.entry = (p.entry * p.qty + x.price * x.qty) / (p.qty + x.qty); p.qty += x.qty; }
    else { p.qty = Math.max(0, p.qty - x.qty); if (p.qty < 1e-12) { p.qty = 0; p.entry = 0; } closed.push({ id: t.id, date: t.date, acct: t.acct, sym: x.sym, dir: x.dir, qty: x.qty, pnl: x.pnl, fee: x.fee || 0 }); }
  }
  return { pos, closed, open: [...pos.values()].filter((p) => p.qty > 0), realized: closed.reduce((s, c) => s + c.pnl - c.fee, 0) };
}

// How a pair is quoted everywhere (Buy, Sell and Convert): 1 base = N quote, whichever of the two you pay with.
//   Money that is not a coin (PHP, JPY…) is the quote against any coin. Otherwise a stablecoin is the quote, and between two stablecoins USDT comes first.
//   Between two coins the dearer one is the base (so the price reads 1 BTC = 15 ETH, not 1 ETH = 0.07 BTC).
export const STABLES = ['USDT', 'USDC', 'USDG', 'USD', 'FDUSD', 'DAI', 'TUSD', 'PYUSD', 'RLUSD', 'USDE', 'USDD', 'USD1', 'USDGO', 'U'];   // quote coins, most preferred first
const MONEY = new Set(typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('currency') : ['PHP', 'JPY', 'EUR', 'KRW', 'GBP', 'SGD', 'HKD', 'AUD', 'CAD', 'CNY']);
export const isMoney = (cur) => cur !== 'USD' && MONEY.has(cur);
export function pairBase(giveCur, getCur, giveRate = 0, getRate = 0) {
  if (isMoney(giveCur) !== isMoney(getCur)) return isMoney(getCur) ? 'give' : 'get';
  const gs = STABLES.includes(giveCur), ts = STABLES.includes(getCur);
  if (gs !== ts) return ts ? 'give' : 'get';
  if (gs && ts) return STABLES.indexOf(giveCur) > STABLES.indexOf(getCur) ? 'give' : 'get';
  return getRate > giveRate ? 'get' : 'give';
}
// Buy and Sell: true when the money side is the base, so the price reads "1 money = N asset" (buying USDT with USDG is quoted 1 USDG = N USDT)
export const quoteInverted = (assetCur, payCur, assetRate = 0, payRate = 0) => assetCur !== payCur && pairBase(assetCur, payCur, assetRate, payRate) === 'get';
// the same price, turned between "money per 1 asset" (what is stored and calculated) and the quoted direction
export const flipPrice = (price, inverted) => (inverted && price > 0 ? 1 / price : price);
