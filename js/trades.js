// Buy / sell / convert for crypto, stocks and other investments. Recorded as a movement between your cash account and the holding,
// marked as a trade (not ordinary spending), with fees saved as a financial loss and gains or losses worked out by average cost.
import { transferBalances } from './entryview.js';
import { typeNames } from './accpage.js';
import { num } from './basics.js';
import { COIN_COLORS, COIN_FALLBACK } from './palette.js';
import { accLabel, assetName, isEarnAcct, isSpotAcct, get, commit, uid, stamp, nowStamp, rateFor, homeFx, walletOf, fmt, HOME, balances, findOrAddCategory, softDelete, exactAmt, qtyText, money } from './core.js';
import { seg, button, textField, selectField } from './components.js';
import { look } from './appearance.js';
import { ACT, sheet, esc, toast, confirmDialog, ic } from './ui.js';
import { isLiability } from './finance.js';
import { inInvest, pushHistory, exchangeOf, addAsset } from './invest.js';
import { enhanceSelect } from './picker.js';
import { localMs } from './earn.js';
import { priceDay } from './timezone.js';
import { TOP_TOKENS, ensureAsset, ensureUsdt } from './tokens.js';
import { openDatePicker } from './datepicker.js';
import { tradeFacts } from './tradefacts.js';
import { openP2P } from './p2p.js';
import { tradeBook } from './tradecalc.js';
import { pairBase, STABLES, isMoney, quoteInverted, flipPrice } from './tradecalc.js';
import { fillsMarkup, attachFills, fillStats, statusWord, exactQty } from './tradefills.js';
const PEGGED = [...STABLES, 'USD'];   // a stablecoin is not priced by the rate of one trade: that trade's rate stays on that trade

import { bgStyle } from './dyn.js';
const live = (l) => l.filter((x) => !x.deleted && !x.archived);
const r6 = (n) => Math.round(n * 1e6) / 1e6;

// the Theme 1 sliding segmented control (.t1seg), with a data-<name> on each slot so the form can read it
const t1Seg = (name, options, value, aria) => seg({ options: options.map((o) => ({ ...o, attr: { [`data-${name}`]: o.value, ...(o.title ? { title: o.title } : {}) } })), value, aria });
const GLYPH = { BTC: '₿', ETH: 'Ξ', USDT: '₮', USDC: '$', BNB: 'B', SOL: 'S', XRP: 'X', DOGE: 'Ð' };
const coinBadge = (cur) => { const c = COIN_COLORS[cur] || COIN_FALLBACK, g = GLYPH[cur] || String(cur || '?')[0]; return `<span class="tr-coin"${bgStyle(c)} aria-hidden="true">${esc(g)}</span>`; };
const shortQty = (n) => qtyText(n);

const DEF_FEE_PCT = 0.1;   // a typical exchange fee, in % of the trade; every new trade starts with it
export function openTrade(pre = {}) {
  try { ensureUsdt(); } catch { /* keep going */ }
  const db = get(), old = pre.edit ? db.txs.find((q) => q.id === pre.edit && !q.deleted && q.trade) : null;
  if (old && old.trade.p2p) return openP2P({ edit: old.id });
  if (old && old.trade.xfer) return ACT['edit-now']({ dataset: { id: old.id } });   // recorded as a transfer: edited as one
  if (old) {   // editing: start from what was saved
    const x = old.trade, kid = db.txs.find((q) => !q.deleted && q.tradeOf === old.id && !q.addCost), feeAcct = old.fee > 0 ? (old.feeBy === 'from' ? old.acct : old.toAcct) : kid ? kid.acct : '';
    pre = { ...pre, side: x.side, asset: x.asset, asset2: x.asset2, cashAcct: x.side === 'buy' ? old.acct : x.side === 'sell' ? old.toAcct : (feeAcct || ''), edit: old.id };
  }
  const keepIds = [pre.asset, pre.asset2, pre.cashAcct, old && old.acct, old && old.toAcct].filter(Boolean), spotOk = (a) => isSpotAcct(a) || keepIds.includes(a.id);   // Spot only, except what an edited trade already uses
  const hold = live(db.accounts).filter((a) => inInvest(a) && !isLiability(a) && !isEarnAcct(a) && spotOk(a)), cash = live(db.accounts).filter((a) => !isLiability(a) && !isEarnAcct(a) && spotOk(a));
  if (!hold.length) { toast('Add a coin or an investment first (Investments, Add).'); return; }
  const lastCash = cash.find((a) => a.id === db.settings.lastAcct && !inInvest(a)) || cash.find((a) => !inInvest(a)) || cash[0];
  const LEVELS = { Cryptocurrency: ['', 'Platform', 'Trading account'], 'Stocks and funds': ['', 'Platform'], 'Traditional accounts': ['', 'Currency', 'Category'] };
  const SEPR = ' › ', bals = balances(db), isCoin = (a) => a.type === 'crypto';
  // every choice sits in a path: Cryptocurrency > platform > trading account, or Traditional accounts > currency > category. The picker folds each level.
  const pathOf = (a) => (inInvest(a) ? [isCoin(a) ? 'Cryptocurrency' : 'Stocks and funds', exchangeOf(a) || 'No platform', ...(isCoin(a) ? [walletOf(a) || 'Spot'] : [])] : ['Traditional accounts', a.cur, typeNames[a.type] || 'Other']).join(SEPR);
  const WALLETS = ['Spot', 'Margin', 'Futures', 'Options', 'Earn', 'Funding', 'ETF', 'TradFi', 'Other'], rankW = (w) => { const i = WALLETS.indexOf(w); return i < 0 ? 99 : i; };
  const treeOpts = (l, sel, p) => { const sorted = l.slice().sort((x, y) => { const cx = inInvest(x) ? 0 : 1, cy = inInvest(y) ? 0 : 1; if (cx !== cy) return cx - cy;
      if (cx === 0) { const px = (exchangeOf(x) || '') === p ? 0 : 1, py = (exchangeOf(y) || '') === p ? 0 : 1; if (px !== py) return px - py; return (exchangeOf(x) || '').localeCompare(exchangeOf(y) || '') || rankW(walletOf(x) || 'Spot') - rankW(walletOf(y) || 'Spot') || x.cur.localeCompare(y.cur); }
      return (x.cur === HOME ? 0 : 1) - (y.cur === HOME ? 0 : 1) || x.cur.localeCompare(y.cur) || (typeNames[x.type] || '').localeCompare(typeNames[y.type] || '') || (x.name || '').localeCompare(y.name || ''); });
    const by = new Map(); for (const a of sorted) { const k = pathOf(a); if (!by.has(k)) by.set(k, []); by.get(k).push(a); }
    return [...by.entries()].map(([k, items]) => `<optgroup label="${esc(k)}">${items.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''} data-leaf="${esc(inInvest(a) && isCoin(a) ? a.cur : a.name || a.cur)}" data-sub="${esc(`${inInvest(a) && isCoin(a) ? `${assetName(a) !== a.cur ? assetName(a) + ' · ' : ''}` : ''}${fmt(bals.get(a.id) || 0, a.cur)}`)}">${esc(accLabel(a))} · ${esc(a.cur)}</option>`).join('')}</optgroup>`).join(''); };
  const opt = (l, sel) => treeOpts(l, sel, '');
  // platform first: the holding and the money side are listed for that platform, other platforms stay one tap away
  const plats = [...new Set(hold.map((a) => exchangeOf(a)).filter(Boolean))].sort((x, y) => x.localeCompare(y));
  const preA = hold.find((a) => a.id === pre.asset), plat0 = pre.platform != null ? pre.platform : preA ? exchangeOf(preA) : (db.settings.lastPlat && plats.includes(db.settings.lastPlat) ? db.settings.lastPlat : plats[0] || '');
  const platOpt = (sel) => [...plats, ''].map((p) => `<option value="${esc(p)}" ${p === sel ? 'selected' : ''}>${esc(p || 'No platform / other')}</option>`).join('');
  const holdFor = (p) => hold.filter((a) => (exchangeOf(a) || '') === p);
  const grp = (l, p, sel) => treeOpts(l, sel, p);
  const DEF_FEE_MODE = old ? 'none' : 'pct';
  const t1 = look().design !== 'legacy', hide = t1 ? ' tr-hide' : '';
  const sideSeg = `<div class="segm" role="group" aria-label="Kind">${[['buy', 'Buy'], ['sell', 'Sell'], ['convert', 'Convert']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${(pre.side || 'buy') === v ? 'on' : ''}`, attr: { 'data-side': v } })}`).join('')}</div>`;
  const tile = (id, cap) => `<div class="tr-slot" id="tslot-${id}" hidden><span class="tr-cap" id="cap-${id}">${cap}</span>${button({ html: '', kind: 'plain', cls: 'tr-tile', id: `tile-${id}` })}</div>`;
  const feeOpts = t1 ? [{ label: 'No fee', value: 'none' }, { label: '% of trade', value: 'pct' }, { label: 'Fixed', value: 'fixed' }] : [{ label: '0 Fee', value: 'none' }, { label: 'Fixed Amount', value: 'fixed' }, { label: '% of the Trade', value: 'pct' }];
  const feeSeg = t1 ? t1Seg('fm', feeOpts, DEF_FEE_MODE, 'Trading fee') : seg({ options: feeOpts, value: DEF_FEE_MODE, data: 'fm', aria: 'Trading fee' });
  const feeBlock = `<div class="feehead"><span class="feelab">Trading Fee</span>${feeSeg}</div>
    <select name="feeMode" hidden aria-hidden="true"><option value="none">0 Fee</option><option value="fixed">Fixed Amount</option><option value="pct">% of the Trade</option></select>
    <div id="feedet" class="feedet" hidden>${textField({ label: 'Fee Amount', spanId: 'l-fee', name: 'fee', inputmode: 'decimal', placeholder: '0', value: old ? '' : String(DEF_FEE_PCT) })}<small class="hint feecalc" id="feecalc" hidden></small>
      <div class="field"><span>Fee Responsibility</span>${(() => { const ro = [{ label: t1 ? 'Maker' : 'Taken from Maker', value: 'maker', title: 'Fee taken from the maker side' }, { label: t1 ? 'Taker' : 'Taken from Taker', value: 'taker', title: 'Fee taken from the taker side' }, { label: t1 ? 'Other asset' : 'Other Asset', value: 'other', title: 'Pay the fee with another asset you hold, for example BGB on Bitget' }]; return t1 ? t1Seg('resp', ro, null, 'Fee responsibility') : seg({ options: ro, value: null, data: 'resp', aria: 'Fee responsibility' }); })()}</div>
      ${selectField({ label: 'Pay the Fee With', lid: 'f-feeacct', hidden: true, name: 'feeAcct', aria: null, optionsHtml: '', after: '<small class="hint" id="feeacct-hint"></small>' })}</div>
    <select name="feeIn" hidden aria-hidden="true"></select>
    <div id="slot-fee"></div>`;
  const amtRows = `<div class="two">${textField({ label: 'Quantity', spanId: 'l-qty', cls: 'hasall', name: 'qty', inputmode: 'decimal', placeholder: 'e.g. 0.01', after: button({ label: t1 ? 'Max' : 'All', kind: 'plain', cls: 'allbtn', attr: { 'data-all': 'qty', 'hidden': true } }) })}${textField({ label: 'Price', spanId: 'l-price', lid: 'f-price', name: 'price', inputmode: 'decimal' })}</div>
    ${textField({ label: 'Total paid', spanId: 'l-total', lid: 'f-total', cls: 'hasall', name: 'total', inputmode: 'decimal', after: button({ label: t1 ? 'Max' : 'All', kind: 'plain', cls: 'allbtn', attr: { 'data-all': 'total', 'hidden': true } }) })}
    <div id="f-conv2" class="two" hidden>${textField({ label: 'Quantity', spanId: 'l-qty2', name: 'qty2', inputmode: 'decimal' })}${textField({ label: 'Rate', spanId: 'l-rate', name: 'rate', inputmode: 'decimal' })}${textField({ label: `Value in ${HOME} (Optional)`, spanId: 'l-worth', name: 'worth', inputmode: 'decimal' })}</div>`;
  const s = sheet(`<form id="tr" novalidate class="${t1 ? 'trade2' : ''}" data-side="${pre.side || 'buy'}">
    ${sideSeg}
    ${t1 ? button({ html: '', kind: 'plain', cls: 'tr-plat', id: 'tr-platbar' }) : ''}
    ${selectField({ label: 'Platform', cls: hide.trim(), name: 'plat', aria: null, optionsHtml: platOpt(plat0) })}
    <div id="tr-pair" class="tr-pair" hidden><div class="tp-cell" id="tp-from"></div>${button({ html: ic('swap'), kind: 'plain', cls: 'tr-swap', id: 'tr-swap-p', aria: 'Swap the two assets', attr: { type: 'button', title: 'Swap the two assets' } })}<div class="tp-cell" id="tp-to"></div></div>
    ${t1 ? `<div class="tr-card tr-tiles">${tile('a', 'YOU GET')}${button({ html: '<span aria-hidden="true">⇅</span>', kind: 'plain', cls: 'tr-swap', id: 'tr-swap', aria: 'Swap the two sides', attr: { type: 'button', title: 'Swap the two sides' } })}${tile('b', 'CONVERT INTO')}${tile('c', 'YOU PAY WITH')}</div>` : ''}
    ${selectField({ label: 'Holding', spanId: 'l-asset', cls: hide.trim(), name: 'asset', aria: null, optionsHtml: opt(holdFor(plat0), pre.asset) })}
    ${t1 ? '' : `<div class="tr-swaprow">${button({ html: '<span aria-hidden="true">⇅</span> Swap', kind: 'plain', cls: 'tr-swap', id: 'tr-swap-l', aria: 'Swap the two sides', attr: { type: 'button' } })}</div>`}
    <p class="pairline${hide}" id="pair" aria-live="polite"></p>
    <div id="f-conv" hidden>${selectField({ label: 'Convert Into', cls: hide.trim(), name: 'asset2', aria: null, optionsHtml: opt(hold, (hold.find((a) => a.id !== (pre.asset || hold[0].id)) || hold[0]).id) })}</div>
    <div id="slot-a"><div id="f-cash">${selectField({ label: 'Paid From', spanId: 'l-cash', lid: 'lab-cash', cls: hide.trim(), name: 'cash', aria: null, optionsHtml: '' })}</div></div>
    ${t1 ? `<div class="tr-card tr-amt">${amtRows}</div>` : amtRows}
    ${fillsMarkup()}
    ${t1 ? `<div class="tr-card tr-fee"><b class="tr-feetitle">Fee</b>${feeBlock}</div><div class="tr-rows">${button({ html: '<span class="k">When</span><b class="v"></b><em>Edit</em>', kind: 'plain', cls: 'tr-row', id: 'tr-when' })}</div>`
      : `${feeBlock.replace('<div id="slot-fee"></div>', '<div id="slot-b"></div>')}<div class="field"><span>When</span>${button({ label: ``, kind: 'plain', cls: 'whenbtn', id: 'tr-when' })}</div>`}
    <div id="tr-sum" class="hint${t1 ? ' tr-sumline' : ''}" aria-live="polite"></div><div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ html: `${old ? 'Save Changes' : 'Record'}`, kind: 'primary', cls: 'tr-go', submit: true })}</div></form>`, { title: old ? 'Edit Trade' : t1 ? 'Trade' : 'Buy, Sell or Convert', wide: true });
  const f = s.el.querySelector('#tr'); let side = pre.side || 'buy', last = '', feeOther = false, feeAcctPlat = null;
  const acct = (id) => db.accounts.find((a) => a.id === id);
  const fillCash = (keep) => { const p = f.plat.value, pool = [...cash.filter((x) => !inInvest(x)), ...cash.filter((x) => inInvest(x))], q = ((db.settings.tickers || {})[(acct(f.asset.value) || {}).cur] || {}).quote;
    const pref = keep && pool.some((x) => x.id === keep) ? keep : (pool.find((x) => p && exchangeOf(x) === p && x.cur === 'USDT' && walletOf(x) === 'Spot') || pool.find((x) => p && exchangeOf(x) === p && x.cur === 'USDT') || pool.find((x) => p && exchangeOf(x) === p && x.cur === q) || pool.find((x) => p && exchangeOf(x) === p && inInvest(x) && /USD|JPY|PHP|EUR|KRW/.test(x.cur)) || lastCash || pool[0] || {}).id;
    f.cash.innerHTML = grp(pool, p, pref); if (pref) f.cash.value = pref; };
  const fillFeeAcct = () => { const p = f.plat.value, keep = f.feeAcct.value, pool = [...cash.filter((x) => inInvest(x) && exchangeOf(x) === p), ...cash.filter((x) => !(inInvest(x) && exchangeOf(x) === p))]; f.feeAcct.innerHTML = grp(pool, p, keep || (pool[0] || {}).id); if (keep && pool.some((x) => x.id === keep)) f.feeAcct.value = keep; feeAcctPlat = p; };
  const moreCoins = () => { const p = f.plat.value; if (!p) return ''; const have = new Set(holdFor(p).map((x) => x.cur)); return `<optgroup label="Cryptocurrency${SEPR}${esc(p)}${SEPR}More coins (Top 50)">${TOP_TOKENS.filter((t) => !have.has(t.c)).map((t) => `<option value="tok:${t.c}" data-leaf="${t.c}" data-sub="${esc(t.n)}">${t.c} · ${esc(t.n)}</option>`).join('')}</optgroup>`; };
  // the asset list shows every platform as its own group (the one you are on is open, the others fold); picking an asset from another platform switches the platform
  const fillAsset = (sel) => { const cp = f.plat.value;
    f.asset.innerHTML = treeOpts(hold, sel, cp) + moreCoins(); const all = hold.some((x) => x.id === sel); if (sel && all) f.asset.value = sel; else if (holdFor(cp)[0]) f.asset.value = holdFor(cp)[0].id;
    const other = hold.filter((x) => x.id !== f.asset.value); f.asset2.innerHTML = grp(other.length ? other : hold, f.plat.value, other[0] && other[0].id); };
  fillAsset(pre.asset); fillCash(pre.cashAcct || '');
  enhanceSelect(f.plat, { title: 'Platform', onAdd: () => { addAsset({ onDone: (id) => openTrade({ ...pre, asset: id, side: pre.side }) }); s.close(); }, addLabel: 'Add a new platform (adds its first asset)' });
  enhanceSelect(f.asset, { title: 'Asset', tree: true, levels: LEVELS, onAdd: () => { const p = f.plat.value; addAsset({ platform: p, onDone: (id) => openTrade({ ...pre, asset: id, side: pre.side }) }); s.close(); }, addLabel: 'Add New Asset', onAddQuery: (q) => { const p = f.plat.value; addAsset({ platform: p, coin: q.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), name: /[a-z]{3,}/i.test(q) && q.length > 6 ? q : '', onDone: (id) => openTrade({ ...pre, asset: id, side }) }); } });
  enhanceSelect(f.cash, { title: 'Account', tree: true, levels: LEVELS, onAdd: () => { s.close(); import('./accpage.js').then((m) => m.openAccount(null, { exchange: f.plat.value })); }, addLabel: 'Add a new account' });
  enhanceSelect(f.asset2, { title: 'Convert Into', tree: true, levels: LEVELS });
  f.plat.addEventListener('change', () => { fillAsset(); fillCash(); sync(''); });
  f.asset.addEventListener('change', () => {
    if (String(f.asset.value).startsWith('tok:')) { const c = f.asset.value.slice(4), p = f.plat.value; const a = ensureAsset(p, c, 'Spot'); s.close(); openTrade({ ...pre, asset: a && a.id, side }); return; }   // the coin's (empty) balance is made here the first time
    { const a = acct(f.asset.value); if (a && (exchangeOf(a) || '') !== f.plat.value) { f.plat.value = exchangeOf(a) || ''; fillAsset(a.id); fillCash(); sync(''); return; } }
    fillCash(f.cash.value); });
  // the price fills itself from your last price or the live price (until you type your own); it never replaces what you typed
  let priceTouched = false, derived = '', swapBase = '', swapQuote = '', priceInv = false;
  // the price box is in the quoted direction (see tradecalc.js pairBase); everything else works in money per 1 asset
  const inverted = () => { const a0 = acct(f.asset.value), c0 = acct(f.cash.value); return !!a0 && !!c0 && quoteInverted(a0.cur, c0.cur, rateFor(db, a0.cur) || 0, rateFor(db, c0.cur) || 0); };
  const perAsset = () => flipPrice(num(f.price.value), priceInv);
  const typed = [];   // the amount fields you typed in, oldest first
  const sig = (n) => +Number(n).toPrecision(10);
  let fl = null;   // the "filled in parts" editor (js/tradefills.js)
  const autoPrice = () => { if (priceTouched || side === 'convert' || (fl && fl.on)) return; const a0 = acct(f.asset.value), c0 = acct(f.cash.value); if (!a0 || !c0) return; const ra = rateFor(db, a0.cur), rc = rateFor(db, c0.cur);
    if (ra > 0 && rc > 0) { const u = flipPrice(ra / rc, priceInv), v = u >= 0.001 ? r6(u) : +u.toPrecision(6); if (v > 0 && String(v) !== f.price.value) { f.price.value = String(v); f.price.dataset.auto = '1'; } } };
  // ---- Theme 1: platform bar, asset tiles, "I know the…" toggle, one-line Fee / When rows, sticky action footer, platform-first asset picker ----
  let feeOpen = false, respTouched = false; if (!old) f.feeMode.value = 'pct';
  const SIDEWORD = { buy: 'Buy', sell: 'Sell', convert: 'Convert' };
  const tileHtml = (cur, title, sub) => `${coinBadge(cur)}<span class="tr-tt"><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="car" aria-hidden="true">▾</span>`;
  const t1Refresh = (from, { a, c, b2, conv, q, fee, fcur, cc }) => {
    const $ = (id) => s.el.querySelector(id), plat = f.plat.value, wl = a ? (walletOf(a) || 'Spot') : 'Spot';
    f.dataset.side = side;
    const pbH = `<span class="tr-pico" aria-hidden="true">${esc((plat || '?')[0].toUpperCase())}</span><span class="tr-pn"><b>${esc(plat || 'No platform')}</b>${plat ? ` <span>· ${esc(wl)} wallet</span>` : ''}</span><em>Change</em>`; { const pb = $('#tr-platbar'); if (pb._h !== pbH) { pb._h = pbH; pb.innerHTML = pbH; } }   // only repaint when it changed, so a tap that starts while a field blurs is not lost
    const T = (id, on, cap, html) => { $(`#tslot-${id}`).hidden = !on; if (on) { $(`#cap-${id}`).textContent = cap; const tl = $(`#tile-${id}`); if (tl._h !== html) { tl._h = html; tl.innerHTML = html; } } };
    const heldOn = (x) => `You hold ${shortQty(bals.get(x.id) || 0)} on ${exchangeOf(x) || 'this account'}`;
    T('a', !!a, conv ? 'YOU SEND' : side === 'buy' ? 'YOU BUY INTO' : 'YOU SELL', a ? tileHtml(a.cur, a.cur, conv ? `Balance ${shortQty(bals.get(a.id) || 0)}` : heldOn(a)) : '');
    T('b', conv && !!b2, 'YOU RECEIVE', b2 ? tileHtml(b2.cur, b2.cur, heldOn(b2)) : '');
    T('c', !conv && !!c, side === 'buy' ? 'YOU PAY WITH' : 'YOU GET PAID IN', c ? tileHtml(c.cur, `${c.cur} · ${walletOf(c) || typeNames[c.type] || 'Account'}`, `Balance ${shortQty(bals.get(c.id) || 0)}`) : '');
    { const dk = conv ? '' : derived; f.querySelectorAll('.field').forEach((x) => x.classList.toggle('derived', !!dk && x.querySelector(`[name=${dk}]`) !== null)); if (conv) { const r = f.rate.closest('label'); if (r) r.classList.toggle('derived', derived === 'rate'); } }
    $('#l-qty').textContent = conv ? `You give (${a ? a.cur : 'coin'})` : `Quantity (${a ? a.cur : 'coin'})`;
    $('#l-qty2').textContent = `You get (${b2 ? b2.cur : 'coin'})`;
    $('#l-total').textContent = conv ? '' : `${side === 'buy' ? 'Total you pay' : 'Total you get'} (${cc})`;
    const go = $('.tr-go'), qs = q > 0 ? `${shortQty(q)} ` : '', tot = num(f.total.value), q2 = num(f.qty2.value);
    go.textContent = old ? 'Save changes' : conv ? `Convert ${qs}${a ? a.cur : ''}${b2 ? ` to ${b2.cur}` : ''}` : `${SIDEWORD[side]} ${qs}${a ? a.cur : ''}`;
    f.querySelectorAll('.t1seg').forEach((g) => { const vis = [...g.querySelectorAll('.t1s-slot')].filter((x) => !x.hidden), i = vis.findIndex((x) => x.classList.contains('on')); g.dataset.sel = String(i); g.style.setProperty('--n', String(vis.length)); g.style.setProperty('--sel', String(Math.max(0, i))); });
    $('#tr-sum').textContent = conv ? (q > 0 && q2 > 0 ? `1 ${swapBase || b2.cur} = ${shortQty(r6(swapBase === a.cur ? q2 / q : q / q2))} ${swapQuote || a.cur}${fee > 0 ? ` · fee ${shortQty(r6(fee))} ${fcur}` : ''}` : '')
      : tot > 0 && c ? `${num(f.price.value) > 0 && a ? `1 ${priceInv ? c.cur : a.cur} = ${shortQty(r6(num(f.price.value)))} ${priceInv ? a.cur : c.cur} · ` : ''}${cc === HOME ? '' : 'About '}${money(tot * (homeFx(db, cc) || 0) || tot, cc === HOME ? cc : HOME)} · ${side === 'buy' ? 'average cost updates after you record' : 'profit is worked out by average cost'}` : '';
  };
  // one picker for the coin (Get / Sell), the coin you convert into, and the account the money comes from or goes to: the platform you are on is open at the top,
  // the rest sits in folds (any fold that holds the current choice starts open), and a search opens what matches
  const openCoinPicker = (target) => {
    const cp = f.plat.value, isB = target === 'asset2', isC = target === 'cash', here0 = (x) => (exchangeOf(x) || '') === cp, pool = isC ? cash : isB ? hold.filter((x) => x.id !== f.asset.value) : hold, cur = f[target].value;
    const wOrd = (x, y) => rankW(walletOf(x) || 'Spot') - rankW(walletOf(y) || 'Spot') || x.cur.localeCompare(y.cur), byPlat = (x, y) => (exchangeOf(x) || '').localeCompare(exchangeOf(y) || '') || wOrd(x, y);
    const here = pool.filter((x) => inInvest(x) && here0(x)).sort(wOrd), others = pool.filter((x) => inInvest(x) && !here0(x)).sort(byPlat), bank = isC ? pool.filter((x) => !inInvest(x)).sort((x, y) => (x.cur === HOME ? 0 : 1) - (y.cur === HOME ? 0 : 1) || x.cur.localeCompare(y.cur) || (x.name || '').localeCompare(y.name || '')) : [];
    const row = (x, sub) => { const b = bals.get(x.id) || 0, fiat = isC && !inInvest(x), home = money(b * (homeFx(db, x.cur) || 0));
      return button({ html: `${coinBadge(x.cur)}<span class="tr-tt"><b>${esc(fiat ? x.name || x.cur : x.cur)}</b><small>${esc(sub)}</small></span><span class="tr-bal"><b>${fiat ? money(b, x.cur) : shortQty(b)}</b><small>${fiat && x.cur === HOME ? '' : `≈ ${home}`}</small></span>`, kind: 'plain', cls: `tr-prow${x.id === cur ? ' on' : ''}`, attr: { 'data-v': x.id, 'data-q': `${x.cur} ${x.name || ''} ${assetName(x)} ${exchangeOf(x) || ''} ${typeNames[x.type] || ''}`.toLowerCase() } }); };
    const have = new Set(holdFor(cp).map((x) => x.cur)), tops = isB || isC || !cp ? [] : TOP_TOKENS.filter((t) => !have.has(t.c));
    const oPlats = [...new Set(others.map((x) => exchangeOf(x) || 'No platform'))];
    const chev = (open) => (open ? '⌄' : '›');
    const fold = (id, head, body, open) => body ? `${button({ html: `${head}<span aria-hidden="true">${chev(open)}</span>`, kind: 'plain', cls: 'tr-other', attr: { 'aria-expanded': String(open), 'data-fold': id } })}<div class="tr-card tr-raised" id="tr-f-${id}" ${open ? '' : 'hidden'}>${body}</div>` : '';
    const ph = (init, name, note) => `<span class="tr-ph"><span class="tr-pico">${esc(init)}</span><b>${esc(name)}</b><span>· ${esc(note)}</span></span>`;
    const inList = (l) => l.some((x) => x.id === cur);
    const ps = sheet(`<div class="trade2 tr-pick"><label class="tr-search"><span aria-hidden="true">⌕</span><input type="search" placeholder="${isC ? 'Search account or currency' : 'Search coin or ticker'}" autocomplete="off" aria-label="${isC ? 'Search account or currency' : 'Search coin or ticker'}"></label>
      ${fold('here', ph((cp || '?')[0].toUpperCase(), `On ${cp || 'this platform'}`, isC ? 'accounts here' : 'what you hold here'), here.map((x) => row(x, walletOf(x) || 'Spot')).join(''), true)}
      ${tops.length ? `<div class="tr-psec"><p class="tr-pcap">Not held yet on ${esc(cp)} · top coins</p><div class="tr-chips">${tops.map((t, i) => `${button({ label: t.c, kind: 'plain', cls: `tr-chip${i >= 8 ? ' more' : ''}`, attr: { ...(i >= 8 ? { hidden: true } : {}), 'data-v': `tok:${t.c}`, 'data-q': `${t.c} ${t.n}`.toLowerCase() } })}`).join('')}${tops.length > 8 ? button({ label: 'More…', kind: 'plain', cls: 'tr-chip', attr: { 'data-more': true } }) : ''}</div></div>` : ''}
      ${fold('bank', '<span>Bank, cash and wallets</span>', bank.map((x) => row(x, `${x.cur} · ${typeNames[x.type] || 'Account'}`)).join(''), inList(bank) || !here.length)}
      ${fold('others', `<span>Other platforms · ${oPlats.length}</span>`, oPlats.map((pl, i) => { const l = others.filter((x) => (exchangeOf(x) || 'No platform') === pl); return fold(`p${i}`, ph(pl[0].toUpperCase(), pl, `${l.length} ${l.length === 1 ? 'account' : 'accounts'}`), l.map((x) => row(x, walletOf(x) || 'Spot')).join(''), inList(l)); }).join(''), inList(others))}
      ${isC ? button({ label: 'Add a new account', kind: 'link', attr: { 'data-add': true } }) : button({ label: '+ Add New Asset', kind: 'ghost', size: 'sm', cls: 'wide tr-addasset', attr: { 'data-addasset': true } })}
      ${isC ? '' : others.length ? '<p class="tr-note">Picking a coin from another platform switches the whole form to that platform.</p>' : ''}</div>`, { title: isC ? (side === 'convert' ? 'Pay the fee from' : side === 'buy' ? 'You pay with' : 'You get paid in') : isB ? 'Convert into' : side === 'buy' ? 'You buy into' : side === 'sell' ? 'You sell' : 'Convert from' });
    const root = ps.el, showFold = (b, on) => { const box = root.querySelector(`#tr-f-${b.dataset.fold}`); if (box) { box.hidden = !on; b.setAttribute('aria-expanded', String(on)); b.lastElementChild.textContent = chev(on); } };
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-addasset]')) { const q = root.querySelector('input').value.trim(), p = f.plat.value; addAsset({ platform: p, coin: q.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), onDone: (id) => openTrade({ ...pre, asset: id, side }) }); ps.close(); s.close(); return; }   // typed text becomes the ticker; the new asset goes on this platform and is picked for this trade
      const v = e.target.closest('[data-v]'), more = e.target.closest('[data-more]'), fb = e.target.closest('[data-fold]'), ad = e.target.closest('[data-add]');
      if (v) { ps.close(); f[target].value = v.dataset.v; f[target].dispatchEvent(new Event('change', { bubbles: true })); }
      else if (more) { root.querySelectorAll('.tr-chip.more').forEach((x) => { x.hidden = false; }); more.remove(); }
      else if (fb) showFold(fb, fb.getAttribute('aria-expanded') !== 'true');
      else if (ad) { ps.close(); s.close(); import('./accpage.js').then((m) => m.openAccount(null, { exchange: f.plat.value })); }
    });
    const open0 = new Map([...root.querySelectorAll('[data-fold]')].map((b) => [b, b.getAttribute('aria-expanded') === 'true']));
    root.querySelector('input').addEventListener('input', (e) => { const qy = e.target.value.trim().toLowerCase();
      root.querySelectorAll('[data-q]').forEach((x) => { const hit = !qy || x.dataset.q.includes(qy); x.hidden = !hit || (!qy && x.classList.contains('more')); if (qy && hit && x.classList.contains('more')) x.hidden = false; });
      const mb = root.querySelector('[data-more]'); if (mb) mb.hidden = !!qy;
      { const ab = root.querySelector('[data-addasset]'); if (ab) { const exact = [...root.querySelectorAll('[data-q]')].some((x) => x.dataset.q.split(' ')[0] === qy); ab.textContent = qy && !exact ? `+ Add New Asset “${qy.toUpperCase().slice(0, 12)}”` : '+ Add New Asset'; } }
      for (const [b, was] of open0) { showFold(b, qy ? true : was); const none = !!qy && !root.querySelector(`#tr-f-${b.dataset.fold} [data-q]:not([hidden])`); b.hidden = none; if (none) root.querySelector(`#tr-f-${b.dataset.fold}`).hidden = true; } });
  };
  // Swap layout (16.50/16.51): when converting, the two assets sit side by side in one row, each with its own amount, and the swap button sits between them.
  // The existing fields are moved, not copied, so every calculation keeps working; leaving Convert puts each one back where it was.
  const homes = new Map(), fld = (el) => el && el.closest('.field, label');
  const part = () => ({ a: t1 ? s.el.querySelector('#tslot-a') : fld(f.asset), b: t1 ? s.el.querySelector('#tslot-b') : fld(f.asset2), c: t1 ? s.el.querySelector('#tslot-c') : fld(f.cash), qa: fld(f.qty), qb: fld(f.qty2) });
  const placePair = () => {
    const P = part(), L = s.el.querySelector('#tp-from'), R = s.el.querySelector('#tp-to'), conv = side === 'convert';
    // Buy and Sell share one layout in two rows: the account on top, the coin under it (only the captions change). Convert: send / receive, each with its amount.
    const want = new Map(conv ? [[P.a, L], [P.qa, L], [P.b, R], [P.qb, R]] : [[P.c, L], [P.a, R]]);
    for (const el of Object.values(P)) { if (!el) continue; const cell = want.get(el);
      if (cell) { if (!homes.has(el)) { const ph = document.createComment('home'); el.before(ph); homes.set(el, ph); } if (el.parentNode !== cell) cell.appendChild(el); }
      else if (homes.has(el) && (el.parentNode === L || el.parentNode === R)) homes.get(el).after(el); }
    // keep the order inside each cell: the asset or account first, its amount under it
    for (const cell of [L, R]) { const q = [P.qa, P.qb].find((x) => x && x.parentNode === cell); if (q) cell.appendChild(q); }
    s.el.querySelector('#tr-pair').hidden = false; s.el.querySelector('#tr-swap-p').hidden = !conv;   // swapping only means something when converting
    f.querySelectorAll('.tr-tiles, .tr-swaprow').forEach((x) => { x.hidden = true; });
  };
  const sync = (from) => {
    placePair();
    // Quantity, price and total are three views of one trade: type any two and the third follows (the two typed last win; the live price stands in for a price you have not typed)
    if (['qty', 'price', 'total', 'qty2', 'rate'].includes(from)) { const i = typed.indexOf(from); if (i >= 0) typed.splice(i, 1); if (num(f[from].value) > 0) typed.push(from); }
    { const cv = side === 'convert', ga0 = acct(f.asset.value), gb0 = acct(f.asset2.value), bg = cv && ga0 && gb0 ? pairBase(ga0.cur, gb0.cur, rateFor(db, ga0.cur) || 0, rateFor(db, gb0.cur) || 0) === 'give' : false, trio = cv ? ['qty', 'qty2', 'rate'] : ['qty', 'price', 'total'], pick = typed.filter((k) => trio.includes(k)).slice(-2);
      priceTouched = typed.includes('price');
      // paying with something else can turn the quote around: a price you typed is turned with it
      if (!cv && inverted() !== priceInv) { priceInv = !priceInv; if (priceTouched && num(f.price.value) > 0) f.price.value = String(sig(1 / num(f.price.value))); else if (f.price.dataset.auto) f.price.value = ''; }
      if (!cv && !priceTouched && !(typed.includes('qty') && typed.includes('total'))) autoPrice();
      if (!cv && pick.length < 2 && !pick.includes('price') && num(f.price.value) > 0) pick.push('price');
      derived = pick.length === 2 ? trio.find((k) => !pick.includes(k)) : '';
      const v = (k) => num(f[k].value), put = (k, x) => { if (k !== from && x > 0 && isFinite(x)) { f[k].value = String(k === 'total' ? r6(x) : sig(x)); if (k === 'price' || k === 'rate') f[k].dataset.auto = '1'; } };
      const unit = () => flipPrice(v('price'), priceInv);
      if (derived === 'total') put('total', v('qty') * unit()); else if (derived === 'price' && v('qty') > 0) put('price', flipPrice(v('total') / v('qty'), priceInv)); else if (derived === 'qty' && v('price') > 0) put('qty', v('total') / unit());
      else if (derived === 'rate' && v('qty') > 0 && v('qty2') > 0) put('rate', bg ? v('qty2') / v('qty') : v('qty') / v('qty2')); else if (derived === 'qty2' && v('rate') > 0) put('qty2', bg ? v('qty') * v('rate') : v('qty') / v('rate')); else if (derived === 'qty' && cv && v('rate') > 0) put('qty', bg ? v('qty2') / v('rate') : v('qty2') * v('rate'));
      swapBase = cv && ga0 && gb0 ? (bg ? ga0.cur : gb0.cur) : ''; swapQuote = cv && ga0 && gb0 ? (bg ? gb0.cur : ga0.cur) : '';
    }
    const q = num(f.qty.value), a = acct(f.asset.value), c = acct(f.cash.value), conv = side === 'convert';
    s.el.querySelector('#f-conv').hidden = !conv; s.el.querySelector('#f-cash').hidden = false; s.el.querySelector('#f-price').hidden = conv; s.el.querySelector('#f-total').hidden = conv;
    s.el.querySelector('#l-asset').textContent = conv ? 'Convert from' : side === 'buy' ? 'Buying' : 'Selling';
    const b2 = acct(f.asset2.value), $s = (id) => s.el.querySelector(id), cc = (c && c.cur) || 'currency';
    $s('#l-cash').textContent = conv ? 'Pay the Fee From' : side === 'buy' ? 'Paid From' : 'Money Goes To';
    $s('#l-total').textContent = `${side === 'buy' ? 'Total Paid' : 'Total Received'} (${cc})`;
    $s('#l-qty').textContent = `Quantity (${a ? a.cur : 'coin'})`;
    $s('#l-price').textContent = priceInv && a ? `Price (${a.cur} per ${cc})` : `Price (${cc})`;
    $s('#l-qty2').textContent = `Quantity (${b2 ? b2.cur : 'coin'})`; $s('#l-rate').textContent = swapBase ? `Price (${swapQuote} per ${swapBase})` : 'Price';
    $s('#f-conv2').hidden = !conv;
    $s('#pair').textContent = a ? (conv ? (b2 ? `${a.cur}/${b2.cur}  ·  you give ${a.cur} and receive ${b2.cur}` : '') : `${priceInv ? `${cc}/${a.cur}` : `${a.cur}/${cc}`}  ·  ${side === 'buy' ? 'buying' : 'selling'} ${a.cur} ${side === 'buy' ? 'with' : 'for'} ${cc}`) : '';
    { const slot = $s(conv ? (t1 ? '#slot-fee' : '#slot-b') : '#slot-a'), box = $s('#f-cash'); if (box.parentNode !== slot) slot.appendChild(box); }   // when converting, "Pay the fee from" comes last, under the fee
    f.querySelector('[data-all=qty]').hidden = side === 'buy'; f.querySelector('[data-all=total]').hidden = side !== 'buy';   // All: the whole holding when selling or converting, the whole cash balance when buying
    const fi = f.feeIn, want = [c && c.cur, a && a.cur].filter((x, i, arr) => x && arr.indexOf(x) === i), have = [...fi.options].map((o) => o.value);
    if (want.join() !== have.join()) { const keep = fi.value; fi.innerHTML = want.map((x, i) => `<option value="${x}">${x}${i === 0 ? ' (the money used)' : ' (the asset itself)'}</option>`).join(''); if (want.includes(keep)) fi.value = keep; }
    if (feeOther && feeAcctPlat !== f.plat.value) fillFeeAcct();
    const fa = feeOther ? acct(f.feeAcct.value) : null; $s('#f-feeacct').hidden = !feeOther; if (fa) $s('#feeacct-hint').textContent = `Balance ${money(balances(db).get(fa.id) || 0, fa.cur)}. The fee is taken from this account and saved as its own entry.`;
    if (feeOther && f.feeMode.value === 'pct') f.feeMode.value = 'fixed';   // a % needs a price for that asset, which is never exact: only a fixed amount is offered
    { const pb = f.querySelector('[data-fm=pct]'); if (pb) pb.hidden = feeOther; }
    { const mode = f.feeMode.value; s.el.querySelector('#l-fee').textContent = mode === 'pct' ? 'Fee % of the Trade (e.g. 0.05)' : `Fee Amount (${(fa && fa.cur) || fi.value || 'currency'})`;
      s.el.querySelector('#feedet').hidden = mode === 'none';
      f.querySelectorAll('[data-fm]').forEach((bt) => { const on = bt.dataset.fm === mode; bt.classList.toggle('on', on); bt.setAttribute('aria-pressed', String(on)); });
      const payer = side === 'buy' ? (c && c.cur) : (a && a.cur), other = want.find((x) => x !== payer) || payer, mk = f.querySelector('[data-resp=maker]'), tk = f.querySelector('[data-resp=taker]');
      if (!respTouched && !old && !feeOther && side !== 'convert') { const wc = side === 'buy' ? other : payer; if (wc && [...fi.options].some((o) => o.value === wc)) fi.value = wc; }   // the usual exchange default: Taker when buying, Maker when selling
      mk.dataset.cur = payer || ''; tk.dataset.cur = other || ''; const isMaker = fi.value === payer || payer === other; const ot = f.querySelector('[data-resp=other]'), mOn = !feeOther && isMaker, tOn = !feeOther && !isMaker; mk.classList.toggle('on', mOn); tk.classList.toggle('on', tOn); ot.classList.toggle('on', feeOther); mk.setAttribute('aria-pressed', String(mOn)); tk.setAttribute('aria-pressed', String(tOn)); ot.setAttribute('aria-pressed', String(feeOther)); }
    f.querySelectorAll('[data-side]').forEach((b) => b.classList.toggle('on', b.dataset.side === side));
    const fcur = (fa && fa.cur) || f.feeIn.value || (c && c.cur), fee = f.feeMode.value === 'none' ? 0 : f.feeMode.value === 'pct' ? ((fcur === (a && a.cur) ? q : (num(f.total.value) || 0)) * num(f.fee.value)) / 100 : num(f.fee.value); s.el.querySelector('#tr-sum').textContent = conv ? `${q || 0} ${a ? a.cur : ''} becomes ${num(f.qty2.value) || 0} ${acct(f.asset2.value) ? acct(f.asset2.value).cur : ''}.${num(f.rate.value) > 0 && swapBase ? ` 1 ${swapBase} = ${sig(num(f.rate.value)).toLocaleString('en-US')} ${swapQuote}.` : ''}${fee ? ` Fee ${money(fee, fcur)} is saved as a financial loss.` : ''}` : (q && num(f.total.value) ? `${side === 'buy' ? 'Buy' : 'Sell'} ${q} ${a ? a.cur : ''} for ${money(num(f.total.value), c ? c.cur : HOME)}.${num(f.price.value) > 0 && a && c ? ` 1 ${priceInv ? c.cur : a.cur} = ${sig(num(f.price.value)).toLocaleString('en-US')} ${priceInv ? a.cur : c.cur}.` : ''}${fee ? ` The fee of ${money(fee, fcur)} is saved separately as a financial loss.` : ''} This is not counted as spending.` : '');
    { const fc = s.el.querySelector('#feecalc'), pctOn = f.feeMode.value === 'pct' && fee > 0, base = fcur === (a && a.cur) ? q : (num(f.total.value) || 0);   // shows what the percentage comes to, in the fee coin
      fc.hidden = !pctOn; fc.textContent = pctOn ? `${num(f.fee.value)}% of ${exactAmt(base)} ${fcur || ''} = ${exactAmt(fee)} ${fcur || ''}` : ''; }
    if (t1) t1Refresh(from, { a, c, b2, conv, q, fee, fcur, cc });
    if (fl) { fl.visible = !conv; fl.refresh(); const on = fl.on && !conv; { const tw = f.qty.closest('.two'); if (tw) tw.hidden = on; } $s('#f-total').hidden = conv || on; }
  };
  f.addEventListener('input', (e) => sync(e.target.name === 'fee' ? '' : e.target.name)); f.addEventListener('change', () => sync(''));
  f.addEventListener('click', (e) => { const m = e.target.closest('[data-fm]'), r = e.target.closest('[data-resp]'); if (m) { f.feeMode.value = m.dataset.fm; if (m.dataset.fm === 'none') f.fee.value = ''; sync(''); if (m.dataset.fm !== 'none') f.fee.focus(); } else if (r && r.dataset.resp === 'other') { respTouched = true; feeOther = true; fillFeeAcct(); sync(''); } else if (r && r.dataset.cur && [...f.feeIn.options].some((o) => o.value === r.dataset.cur)) { respTouched = true; feeOther = false; f.feeIn.value = r.dataset.cur; sync(''); } });
  f.querySelectorAll('[data-all]').forEach((b) => { b.onclick = () => {
    const src = b.dataset.all === 'qty' ? acct(f.asset.value) : acct(f.cash.value), v = src ? balances(db).get(src.id) || 0 : 0;
    if (!(v > 0)) { toast(`There is nothing in ${src ? src.name : 'that account'} to use.`); return; }
    const inp = f[b.dataset.all]; inp.value = exactAmt(v); inp.dispatchEvent(new Event('input', { bubbles: true }));
  }; });
  // Swap (16.50): Convert flips From and Into (and their quantities); Buy and Sell flip into each other, so the same asset and account swap roles
  const doSwap = () => {
    if (side === 'convert') {
      const a1 = f.asset.value, a2 = f.asset2.value, q1 = f.qty.value, q2 = f.qty2.value; if (!a2) return;
      f.asset.value = a2; if (f.asset.value !== a2) return;
      f.asset.dispatchEvent(new Event('change', { bubbles: true }));   // may switch the platform when the other coin lives elsewhere
      f.asset2.innerHTML = grp(hold.filter((x) => x.id !== f.asset.value), f.plat.value, a1); f.asset2.value = a1;
      if (f.asset2.value !== a1) f.asset2.value = (hold.find((x) => x.id !== f.asset.value) || {}).id || '';
      f.qty.value = q2; f.qty2.value = q1; f.asset2.dispatchEvent(new Event('change', { bubbles: true }));
    }
    sync('');
  };
  f.querySelectorAll('.tr-swap').forEach((b) => { b.onclick = doSwap; });
  f.querySelectorAll('[data-side]').forEach((b) => { b.onclick = () => { side = b.dataset.side; if (t1 && side === 'convert') feeOpen = true; sync(''); }; });
  if (t1) {
    const $ = (id) => s.el.querySelector(id);
    $('#tr-platbar').onclick = () => f.plat._pk && f.plat._pk.open();
    $('#tile-a').onclick = () => openCoinPicker('asset'); $('#tile-b').onclick = () => openCoinPicker('asset2'); $('#tile-c').onclick = () => openCoinPicker('cash');
  }
  let when = old ? old.date : nowStamp(); const whenBtn = s.el.querySelector('#tr-when'), showWhen = () => { const v = whenBtn.querySelector('.v'); (v || whenBtn).textContent = String(when).slice(0, 16); };
  whenBtn.onclick = () => openDatePicker(when, (v) => { when = v; showWhen(); }, { title: 'When Was It?' }); showWhen();
  { const x = s.el.querySelector('[data-x]'); if (x) x.onclick = () => s.close(); }
  // a limit order filled in parts: the fills decide the quantity, the total, the average price and the fee
  const applyFills = (st) => { if (!st) { sync(''); return; } if (st.count) { f.qty.value = String(st.qty); f.total.value = String(st.total); f.price.value = String(+flipPrice(st.avg, priceInv).toPrecision(10)); } else { f.qty.value = ''; f.total.value = ''; f.price.value = ''; } sync(''); };
  fl = attachFills({ root: s.el.querySelector('#tr'), initial: old && old.trade.fills ? { fills: old.trade.fills, order: old.trade.order, addBlank: !!pre.addFill } : null, onChange: applyFills,
    ctx: () => { const a0 = acct(f.asset.value), c0 = acct(f.cash.value); return { a: a0 && a0.cur, c: c0 && c0.cur, feeCur: (feeOther && acct(f.feeAcct.value) ? acct(f.feeAcct.value).cur : f.feeIn.value) || (c0 && c0.cur), feeMode: f.feeMode.value, feePct: f.fee.value, inv: priceInv }; } });
  sync('');
  if (old) {   // fill the form from the saved trade
    const x = old.trade; if (t1 && (x.feeAmt > 0 || x.feeOther)) feeOpen = true; f.plat.value = exchangeOf(acct(x.asset)) || ''; fillAsset(x.asset); if (x.asset2) f.asset2.value = x.asset2; if (pre.cashAcct) { fillCash(pre.cashAcct); f.cash.value = pre.cashAcct; }
    f.qty.value = String(x.qty); side = x.side; sync('');
    typed.push('qty', x.side === 'convert' ? 'qty2' : 'total');
    if (x.side === 'convert') { f.qty2.value = String(x.qty2); f.worth.value = String(r6(x.valueHome)); } else { f.total.value = String(r6(x.paidAmt)); const pm = String(old.notes || '').match(/Price ([\d.]+)/); priceInv = inverted(); const quoted = pm && (!priceInv || / per /.test(old.notes)); f.price.value = quoted ? pm[1] : String(sig(flipPrice(x.paidAmt / x.qty, priceInv))); priceTouched = true; }
    if (x.feeOther && acct(x.feeOther)) { feeOther = true; fillFeeAcct(); f.feeAcct.value = x.feeOther; }
    sync(''); if (fl && fl.on) applyFills(fl.stats()); if (x.feeAmt > 0) { f.feeMode.value = 'fixed'; f.fee.value = String(x.feeAmt); if ([...f.feeIn.options].some((o) => o.value === x.feeCur)) f.feeIn.value = x.feeCur; } sync('');
  }
  f.onsubmit = async (e) => {
    e.preventDefault(); const parts = fl && fl.on && side !== 'convert' ? fl.stats() : null; if (parts) { if (!parts.count) { toast('Add at least one fill (quantity and price).'); return; } f.qty.value = String(parts.qty); f.total.value = String(parts.total); f.price.value = String(+flipPrice(parts.avg, priceInv).toPrecision(10)); }
    const q = num(f.qty.value), a = acct(f.asset.value), c = acct(f.cash.value); if (!(q > 0) || !a || !c) { toast('Enter the quantity.'); return; }
    const oa = feeOther ? acct(f.feeAcct.value) : null, feeCur = oa ? oa.cur : (f.feeIn.value || c.cur), feeAcct = oa || (feeCur === c.cur ? c : (feeCur === a.cur ? a : c)), tot0 = num(f.total.value) || perAsset() * q;
    let fee = f.feeMode.value === 'none' ? 0 : Math.max(0, num(f.fee.value));
    if (f.feeMode.value === 'pct') fee = side === 'convert' ? q * fee / 100 : (feeCur === a.cur ? q : tot0) * fee / 100;
    if (parts) fee = parts.fee;   // every fill keeps its own fee; the trade carries their sum
    let t = num(f.total.value); const tid = old ? old.id : uid();
    let rec, trade, name, asTransfer = false, fxOverride = 0;
    if (side === 'convert') {
      const b = acct(f.asset2.value), q2 = num(f.qty2.value); if (!b || b.id === a.id || !(q2 > 0)) { toast('Choose the other coin and the amount you receive.'); return; }
      const worth = num(f.worth.value) || q2 * (homeFx(db, b.cur) || 0); if (!(worth > 0)) { toast(`No price for ${b.cur} yet. Type what it is worth in ${HOME}.`); return; }
      name = `Convert ${q} ${a.cur} to ${q2} ${b.cur}`; trade = { side, asset: a.id, qty: q, asset2: b.id, qty2: q2, valueHome: worth, paidCur: a.cur, paidAmt: q, feeHome: fee * (homeFx(db, feeAcct.cur) || 0), feeCur: feeAcct.cur, feeAmt: fee, ...(oa ? { feeOther: oa.id } : {}) };
      rec = { amount: q, cur: a.cur, fx: rateFor(db, a.cur) || 1, acct: a.id, toAcct: b.id, toAmount: q2 };
    } else {
      if (!(t > 0)) t = perAsset() * q; if (!(t > 0)) { toast('Enter the price or the total.'); return; }
      let hv = t * (homeFx(db, c.cur) || 0); const buy = side === 'buy';
      // v16.24: no rate between the money used and your home currency means the value of this trade is unknown. Warn first; offer a rate worked out from the coin's price;
      // otherwise it is recorded as a plain move of the asset (no profit or loss is claimed), not as a trade.
      if (!(hv > 0)) {
        const ra = rateFor(db, a.cur), sug = ra > 0 && t > 0 ? (q * ra) / t : 0;
        if (sug > 0 && await confirmDialog(`Sukli has no exchange rate for ${c.cur} (to ${HOME}) yet, so it cannot tell what this trade is worth.\n\nFrom today's price of ${a.cur} it looks like 1 ${c.cur} ≈ ${r6(sug)} ${HOME}. Use that rate for this entry?`, `Use ≈ ${r6(sug)}`, false, 'Not this one')) { hv = t * sug; fxOverride = sug; }
        else if (!(await confirmDialog(`Without a ${c.cur} rate this cannot be a trade, because the cost is unknown and any profit or loss would be wrong.\n\nRecord it as ${buy ? 'adding' : 'taking out'} ${q} ${a.cur} instead (a move of the asset, no profit or loss)? You can add a ${c.cur} rate later in Settings.`, 'Record as asset', false, 'Cancel'))) return;
        else asTransfer = true;
      }
      name = asTransfer ? `${buy ? 'Add' : 'Remove'} ${q} ${a.cur}` : `${buy ? 'Buy' : 'Sell'} ${q} ${a.cur}${parts && parts.count > 1 ? ` (${parts.count} fills)` : ''}`; trade = asTransfer ? undefined : { side, asset: a.id, qty: q, valueHome: hv, paidCur: c.cur, paidAmt: t, feeHome: fee * (homeFx(db, feeAcct.cur) || 0), feeCur: feeAcct.cur, feeAmt: fee, ...(oa ? { feeOther: oa.id } : {}), ...(parts ? { fills: fl.fills(), order: fl.order() } : {}) };
      rec = buy ? { amount: t, cur: c.cur, fx: fxOverride || rateFor(db, c.cur) || (asTransfer ? 0 : 1), acct: c.id, toAcct: a.id, toAmount: q } : { amount: q, cur: a.cur, fx: rateFor(db, a.cur) || 1, acct: a.id, toAcct: c.id, toAmount: t };
      if (asTransfer && !buy) rec.fx = rateFor(db, a.cur) || 1;
    }
    const bal = balances(db), src = acct(rec.acct); let have = bal.get(src.id) || 0; if (old && old.acct === src.id) have += old.amount + (old.fee > 0 && old.feeBy === 'from' ? old.fee : 0);   // what this same trade already took out does not count twice
    if (have < rec.amount - 1e-9 && !(await confirmDialog(`${src.name} only has ${money(have, src.cur)}. Record it anyway?`, 'Record anyway'))) return;
    if (oa && fee > 0) { const hv = balances(db).get(oa.id) || 0; if (hv < fee - 1e-9 && !(await confirmDialog(`${oa.name} only has ${money(hv, oa.cur)} to pay the ${money(fee, oa.cur)} fee. Record it anyway?`, 'Record anyway'))) return; }
    commit((d) => {
      if (exchangeOf(a)) d.settings.lastPlat = exchangeOf(a);
      const tk = !old && !asTransfer && d.settings.tickers && side !== 'convert' && !PEGGED.includes(a.cur) && d.settings.tickers[a.cur]; if (tk && q > 0 && t > 0) { // paid with another coin: the price is still kept in USDT, so one coin is not quoted in another
        const turn = !STABLES.includes(c.cur) && !isMoney(c.cur) && rateFor(d, c.cur) > 0 && rateFor(d, 'USDT') > 0 ? rateFor(d, c.cur) / rateFor(d, 'USDT') : 0;
        tk.price = +(turn ? (t / q) * turn : t / q).toPrecision(8); tk.quote = turn ? 'USDT' : c.cur; const ms = localMs(when) || Date.now(); tk.priceDate = priceDay(d, tk, a, ms); pushHistory(tk, tk.price, tk.quote, 'trade', a, ms); }   // a ticker you added is priced by its last trade
      // the fee stays on the trade itself (like a transfer fee), so one row shows what happened and balances include it; only a fee paid from a third account is its own entry
      const onTrade = fee > 0 && (feeAcct.id === rec.acct || feeAcct.id === rec.toAcct), fcat = fee > 0 ? findOrAddCategory(d, 'Fees', 'Trading fee', 'expense') : null;
      const full = { ...(asTransfer ? { keepPlain: true } : {}), kind: 'transfer', date: when, name, cat: '', notes: num(f.price.value) > 0 ? `Price ${sig(num(f.price.value))} ${priceInv ? `${a.cur} per ${c.cur}` : c.cur}` : '', ...(trade ? { trade } : {}), ...rec,
        ...(onTrade ? { fee, feeCat: fcat.id, feeBy: feeAcct.id === rec.acct ? 'from' : 'to', feeCur: feeAcct.cur, feeFx: rateFor(d, feeAcct.cur) || 1 } : { fee: 0, feeCat: '', feeBy: '', feeCur: '', feeFx: 0 }) };
      if (old) { const t0 = d.txs.find((q) => q.id === old.id); t0.rev = [{ at: Date.now(), date: t0.date, name: t0.name, amount: t0.amount, acct: t0.acct, toAcct: t0.toAcct, toAmount: t0.toAmount }, ...(t0.rev || [])].slice(0, 5); delete t0.trade; Object.assign(t0, full); stamp(t0);
        for (const q of d.txs) if (q.tradeOf === old.id && !q.deleted && !q.addCost) softDelete(q); }   // the old separate fee entry is replaced below when one is still needed
      else d.txs.push(stamp({ id: tid, ...full }));
      if (fee > 0 && !onTrade) d.txs.push(stamp({ id: uid(), kind: 'expense', date: when, name: `Trading fee: ${name}`, cat: fcat.id, acct: feeAcct.id, cur: feeAcct.cur, fx: rateFor(d, feeAcct.cur) || 1, amount: fee, tradeOf: tid }));
    });
    s.close(); toast(old ? `${name} saved.` : `${name} recorded.`);
  };
}
ACT['trade-new'] = (el) => openTrade({ asset: el && el.dataset ? el.dataset.id : undefined });

// the fills of a limit order that was filled in parts: each one with its own price and fee, the average, and what is still unfilled
function fillsDetail(t, f) {
  const x = t.trade, fills = x.fills || []; if (!fills.length) return '';
  const st = fillStats(fills, x.order || {}), a = get().accounts.find((q) => q.id === x.asset), cur = x.paidCur || '', coin = a ? a.cur : '';
  const inv = quoteInverted(coin, cur, rateFor(get(), coin) || 0, rateFor(get(), cur) || 0), shown = (p) => qtyText(+flipPrice(p, inv).toPrecision(8)), unitCur = inv ? `${coin} per ${cur}` : cur;
  const rows = fills.map((r, i) => `<li><span>Fill ${i + 1}</span><b class="kv">${esc(exactQty(r.q))} ${esc(coin)} @ ${esc(shown(r.p))}<small>${r.fee > 0 ? `Fee ${esc(qtyText(r.fee))} ${esc(x.feeCur || cur)}` : 'No fee'}</small></b></li>`).join('');
  const lim = x.order && x.order.limit > 0 ? `<li><span>Limit price</span><b class="kv">${esc(shown(x.order.limit))} ${esc(unitCur)}</b></li>` : '';
  const left = st.size > 0 ? `<li><span>Order</span><b class="kv">${esc(st.unit === 'cash' ? qtyText(st.size) : exactQty(st.size))} ${esc(st.unit === 'cash' ? cur : coin)}<small>${statusWord(st)}${st.status === 'open' ? ` · ${esc(st.unit === 'cash' ? qtyText(st.remaining) : exactQty(st.remaining))} ${esc(st.unit === 'cash' ? cur : coin)} still unfilled (${(100 - st.pct).toFixed(0)}%)` : st.status === 'cancelled' ? ` · ${esc(st.unit === 'cash' ? qtyText(st.remaining) : exactQty(st.remaining))} ${esc(st.unit === 'cash' ? cur : coin)} was not filled` : ''}</small></b></li>` : '';
  return `<p class="tdname"><b>${fills.length} ${fills.length === 1 ? 'fill' : 'fills'} · average ${esc(shown(st.avg))} ${esc(unitCur)}</b></p><ul class="calfacts tradefacts">${lim}${rows}${left}</ul>${st.status === 'open' ? `<div class="btnrow">${button({ label: 'Add a fill', kind: 'ghost', attr: { 'data-addfill': true } })}${button({ label: 'Cancel the rest', kind: 'ghost', attr: { 'data-cancelrest': true } })}</div>` : ''}`;
}

// a fee or tax paid for a trade on its own (transfer tax, registration, a later network fee): an expense tied to the
// trade, so it counts in the cost (buy) or comes out of the gain (sale)
const TRADE_FEES = ['Tax', 'Transfer fee', 'Trading fee', 'Network fee', 'Registration fee'];
function addTradeFee(t) {
  const db = get(), A = new Map(db.accounts.map((a) => [a.id, a])), hold = t.trade.asset;
  const from = db.accounts.filter((a) => !a.deleted && !a.archived && a.id !== hold && a.type !== 'owed' && a.type !== 'asset'), own = t.trade.side === 'buy' ? t.acct : t.toAcct;
  const s = sheet(`<form id="tfee">${selectField({ label: 'Kind', name: 'kind', aria: null, optionsHtml: TRADE_FEES.map((n) => `<option>${n}</option>`).join('') })}
    ${textField({ label: 'Amount', name: 'amt', inputmode: 'decimal', placeholder: '0' })}
    ${selectField({ label: 'Paid From', name: 'acct', aria: null, optionsHtml: from.map((a) => `<option value="${a.id}" ${a.id === own ? 'selected' : ''}>${esc(a.name)} (${a.cur})</option>`).join('') })}
    <div class="btnrow">${button({ label: 'Save', kind: 'primary', attr: { 'data-savefee': true } })}</div></form>`, { title: 'Add a Fee or Tax' });
  const f = s.el.querySelector('#tfee');
  f.onsubmit = (e) => e.preventDefault();
  s.el.querySelector('[data-savefee]').onclick = () => {
    const amt = num(f.amt.value), a = A.get(f.acct.value), rate = a ? homeFx(db, a.cur) : 0;
    if (!(amt > 0) || !a) { toast('Enter the amount.'); return; }
    if (!(rate > 0)) { toast(`Add an exchange rate for ${a.cur} in Settings first.`); return; }
    commit((d) => { const cat = findOrAddCategory(d, 'Fees', f.kind.value, 'expense'); d.txs.push(stamp({ id: uid(), kind: 'expense', date: t.date, name: `${f.kind.value}: ${t.name}`, cat: cat.id, acct: a.id, cur: a.cur, fx: rateFor(d, a.cur) || 1, amount: amt, tradeOf: t.id, addCost: rate })); });
    s.close(); toast(`${f.kind.value} added.`);
  };
}

// tapping a trade shows what it was and lets you delete it together with its fee
function tradeDetail(t) {
  const db = get(), f = tradeFacts(db, t), fee = db.txs.find((q) => !q.deleted && q.tradeOf === t.id && !q.addCost), added = db.txs.filter((q) => !q.deleted && q.tradeOf === t.id && q.addCost > 0);
  const extra = added.reduce((n, q) => n + q.amount * q.addCost, 0), done = tradeBook(db.txs, db.accounts).realized.find((r) => r.id === t.id), all = (+t.trade.valueHome || 0) + (t.trade.feeHome || 0) + extra;
  const li = (k, v, sub = '') => `<li><span>${esc(k)}</span><b class="kv">${esc(v)}${sub ? `<small>${esc(sub)}</small>` : ''}</b></li>`;
  const feeVal = f.fee > 0 ? f.feeText : fee ? `${qtyText(fee.amount)} ${fee.cur}` : f.feeText;
  const s = sheet(`<p class="tdname"><b>${esc(t.name)}</b></p><ul class="calfacts tradefacts">
    ${f.prop ? '' : li('Filled Price', f.priceText) + li('Quantity', f.qtyText)}
    ${li(f.prop ? (t.trade.side === 'buy' ? 'Price Paid' : 'Price Received') : 'Transaction Value', f.valueText, [f.homeText, f.rateText].filter(Boolean).join(' · '))}
    ${li('Trading Fees', feeVal, f.feePct != null ? `${f.feePct.toFixed(f.feePct < 1 ? 3 : 2)}% of the transaction value` : '')}
    ${added.length ? li('Other Fees and Taxes', fmt(extra, HOME), added.map((q) => `${(db.categories.find((c) => c.id === q.cat) || {}).name || 'Fee'} ${fmt(q.amount, q.cur)}`).join(' · ')) : ''}
    ${t.trade.side === 'buy' && all > t.trade.valueHome ? li('Total Cost', fmt(all, HOME), 'Price plus fees and taxes') : ''}
    ${t.trade.side === 'sell' && done && done.cost > 0 ? li(done.gain >= 0 ? 'Gain' : 'Loss', fmt(Math.abs(done.gain), HOME), `After fees · ${(done.gain / done.cost * 100).toFixed(2)}% on a cost of ${fmt(done.cost, HOME)}`) : ''}
    ${li('Date and Time', f.date)}</ul>
    <div class="btnrow tight">${button({ label: 'Add a Fee or Tax', kind: 'link', attr: { 'data-addfee': true } })}</div>${fillsDetail(t, f)}${transferBalances(db, t)}
    <div class="btnrow">${button({ label: 'Delete', kind: 'danger-ghost', attr: { 'data-del': true } })}${button({ label: 'Edit', kind: 'ghost', attr: { 'data-edit': true } })}${button({ label: 'Close', kind: 'primary', attr: { 'data-x': true } })}</div>`, { title: t.trade.p2p ? `P2P ${f.side.toLowerCase()}` : f.prop ? f.side : 'Trade' });
  s.el.querySelector('[data-addfee]').onclick = () => { s.close(); addTradeFee(t); };
  s.el.querySelector('[data-edit]').onclick = () => { s.close(); openTrade({ edit: t.id }); };
  { const af = s.el.querySelector('[data-addfill]'), cr = s.el.querySelector('[data-cancelrest]');
    if (af) af.onclick = () => { s.close(); openTrade({ edit: t.id, addFill: true }); };
    if (cr) cr.onclick = () => { commit((d) => { const t0 = d.txs.find((q) => q.id === t.id); if (t0 && t0.trade && t0.trade.order) { t0.trade.order = { ...t0.trade.order, status: 'cancelled' }; stamp(t0); } }); s.close(); toast('The rest of the order is cancelled.'); }; }
  s.el.querySelector('[data-x]').onclick = () => s.close();
  s.el.querySelector('[data-del]').onclick = () => { commit((d) => { for (const q of d.txs) if (q.id === t.id || q.tradeOf === t.id) softDelete(q); }); s.close(); toast('Trade moved to the recycle bin.'); };
}
const prevEdit = ACT.edit;
ACT.edit = (el) => { const t = get().txs.find((q) => q.id === el.dataset.id); if (t && t.trade) return tradeDetail(t); return prevEdit(el); };
