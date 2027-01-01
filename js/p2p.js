// P2P: buying or selling a coin with a bank or e-wallet, person to person on an exchange. It moves money like a transfer
// (bank to exchange or back) at the price you agreed, and it is kept as a buy or sell so cost, profit and filters see it.
import { get, commit, uid, stamp, nowStamp, rateFor, homeFx, isSpotAcct, accDot, fmt, HOME, balances, findOrAddCategory, money, balanceAround } from './core.js';
import { isMoney, tradeBook } from './tradecalc.js';
import { tipBtn } from './interest.js';
import { num } from './basics.js';
import { button, textField } from './components.js';
import { sheet, esc, toast, confirmDialog, ic } from './ui.js';
import { isLiability } from './finance.js';
import { inInvest, exchangeOf } from './invest.js';
import { openAccountPicker, balLine } from './acctpicker.js';
import { openDatePicker, prettyDate } from './datepicker.js';
import { ensureUsdt } from './tokens.js';

const r6 = (n) => Math.round(n * 1e6) / 1e6;
const r2 = (n) => Math.round(n * 100) / 100;
const usable = (a) => !a.deleted && !a.archived && !isLiability(a);

// investments that are savings, not something you buy and sell: money you put in and take out
const SAVINGS = /\bmp2\b|pag-?ibig/i;
const isFiat = (cur) => cur === 'USD' || isMoney(cur);
// What an ordinary transfer between your money (bank, e-wallet, cash) and something you own really is: a buy or sell of
// a coin (crypto account of any kind), of an investment with units (shares, funds, bonds) or of property (land, a house).
export function tradeSides(a, b) {
  const money = (x) => !!x && (x.type === 'crypto' ? isMoney(x.cur) : !['owed', 'asset'].includes(x.type) && !inInvest(x) && !isLiability(x));
  const kind = (x, cash) => {
    if (!x) return '';
    if (x.type === 'asset') return 'property';
    if (x.cur === cash.cur || isMoney(x.cur)) return '';
    if (x.type === 'crypto') return 'coin';
    return inInvest(x) && !isFiat(x.cur) && !SAVINGS.test(`${x.name} ${x.cur}`) ? 'asset' : '';
  };
  if ((money(a) || (a && a.type === 'card')) && kind(b, a)) return { side: 'buy', hold: b, bank: a, kind: kind(b, a), p2p: kind(b, a) === 'coin' && !!exchangeOf(b) };
  if (money(b) && kind(a, b)) return { side: 'sell', hold: a, bank: b, kind: kind(a, b), p2p: kind(a, b) === 'coin' && !!exchangeOf(a) };
  // one holding turned into another (USDT to BTC): what was given is disposed of, what arrived starts at that value
  if (a && b && a.cur !== b.cur && ['coin', 'asset'].includes(kind(a, b)) && ['coin', 'asset'].includes(kind(b, a))) return { side: 'convert', hold: a, bank: b, kind: 'swap', p2p: false };
  return null;
}
// the question is only needed when there is more than one answer: P2P or not, and how much of a property was sold
export const needsAsk = (s) => s.p2p || (s.kind === 'property' && s.side === 'sell');
// Past conversions recorded as plain transfers get their buy / sell / convert details, so gain and loss cover them too.
// Only details are added: amounts, accounts and names stay as they are. Returns how many entries can be (or were) updated.
export function pendingConversions(db) {
  const A = new Map(db.accounts.filter((a) => !a.deleted).map((a) => [a.id, a])), out = [];
  for (const t of db.txs) {
    if (t.deleted || t.kind !== 'transfer' || t.trade || t.keepPlain || t.cryptoLoan || t.debt || t.flow) continue;
    const a = A.get(t.acct), b = A.get(t.toAcct), s = a && b && tradeSides(a, b); if (!s) continue;
    const got = t.toAmount > 0 ? t.toAmount : t.amount;
    // different currencies with the same number on both sides was never a real rate
    if (a.cur !== b.cur && Math.abs(got - t.amount) < 1e-9 && (isMoney(a.cur) || isMoney(b.cur))) continue;
    out.push({ t, s, a, b, got });
  }
  return out;
}
export function addConversions(db) {
  let n = 0;
  for (const { t, s, a, b, got } of pendingConversions(db)) {
    // the home value at the time: exact when home money was one side, else the rate saved with the entry, else today's
    const saved = t.fx > 0 && t.fx !== 1 ? t.fx : 0;
    const value = b.cur === HOME ? got : a.cur === HOME ? t.amount : saved ? t.amount * saved : got * homeFx(db, b.cur);
    const paid = s.side === 'buy' ? t.amount : got;
    const rec = { amount: t.amount, toAmount: got, acct: t.acct, toAcct: t.toAcct, fee: t.fee || 0, feeBy: t.feeBy, feeCur: t.feeCur, autoName: false, name: t.name, cat: t.cat };
    const held = s.kind === 'property' && s.side === 'sell' ? balanceAround(db, s.hold.id, t).before : 0;
    const part = held > 0 ? (paid >= held * 0.999 ? 1 : paid / held) : 1;
    if (!(value > 0) || !asTrade(db, rec, s, 'auto', part, value)) continue;
    t.trade = { ...rec.trade, auto: true }; delete t.notP2p; stamp(t); n += 1;
  }
  return n;
}
// what a buy or sell at this price means against what you paid before (average cost, fees included). paid = the money side,
// fee = a fee in that money, skip = the entry being edited. Returns a sentence, or '' while the amounts are not filled in.
export function priceNote(db, { side, hold, bank, kind }, { qty = 0, paid = 0, fee = 0, skip = '' }) {
  const fx = homeFx(db, bank.cur), prop = kind === 'property';
  if (!(paid > 0) || !(fx > 0) || (!prop && !(qty > 0))) return '';
  const book = tradeBook(skip ? db.txs.filter((t) => t.id !== skip) : db.txs, db.accounts);
  let p = book.pos.get(hold.id);
  // nothing bought at this place yet: use what the same coin cost you elsewhere
  if (!prop && !(p && p.qty > 0 && p.cost > 0)) p = db.accounts.filter((a) => !a.deleted && a.cur === hold.cur).map((a) => book.pos.get(a.id)).filter(Boolean).reduce((s, x) => ({ qty: s.qty + x.qty, cost: s.cost + x.cost }), { qty: 0, cost: 0 });
  const what = prop ? hold.name : hold.cur, home = (v) => fmt(v, HOME), price = prop ? paid * fx : paid * fx / qty;
  if (!(p && p.qty > 0 && p.cost > 0)) return side === 'buy' ? `Buying at ${home(price)}${prop ? '' : ` per ${what}`}.` : `No purchase price is recorded for ${what} yet, so gain or loss cannot be worked out.`;
  const avg = prop ? p.cost : p.cost / p.qty, doing = side === 'convert' ? 'converting' : 'selling';
  if (side === 'buy') return prop ? `Adds to a cost of ${home(avg)}.` : `This buy is ${home(price)} per ${what}; your average so far is ${home(avg)}.`;
  const known = prop ? 1 : Math.min(qty, p.qty), cost = avg * known, gain = price * known - cost - fee * fx * (prop ? 1 : known / qty);
  const result = `${gain >= 0 ? 'gain' : 'loss'} ${home(Math.abs(gain))} (${(Math.abs(gain) / cost * 100).toFixed(2)}%)`;
  if (prop) return `Cost with fees ${home(cost)}. If all of it is sold: ${result}.`;
  return `Bought at ${home(avg)} on average, ${doing} at ${home(price)}. Estimated ${result}${known < qty - 1e-9 ? ` on the ${r6(known)} ${what} with a known cost` : ''}.`;
}
// 'yes' (P2P), 'trade' (a buy or sell), 'part' (part of a property was sold), 'no' (keep it a plain transfer),
// or '' when the question is closed and nothing should be saved
export function askTrade({ side, hold, kind, p2p }, note = '') {
  return new Promise((res) => {
    let answer = '';
    const prop = kind === 'property', buy = side === 'buy', what = prop ? hold.name : hold.cur;
    const text = prop ? `How much of ${what} did you sell?` : `How did you ${side} ${what}?`;
    const opts = prop ? [['part', 'Part Sold', 'ghost'], ['trade', 'All Sold', 'primary']] : [['trade', buy ? 'Card / Convert' : 'Convert', 'ghost'], ['yes', `P2P ${buy ? 'Buy' : 'Sell'}`, 'primary']];
    const s = sheet(`<p class="confirm-text">${esc(text)}${p2p ? tipBtn('p2p') : ''}</p>${note ? `<p class="hint">${esc(note)}</p>` : ''}
      <div class="btnrow fit even">${opts.map(([v, label, k]) => button({ label, kind: k, attr: { 'data-ans': v } })).join('')}</div>`, { title: `${buy ? 'Buying' : 'Selling'} ${what}`, onClose: () => res(answer) });
    s.el.querySelectorAll('[data-ans]').forEach((x) => { x.onclick = () => { answer = x.dataset.ans; s.close(); }; });
  });
}
// turns a built transfer record into a buy or sell: the same money movement, plus the trade details the gain figures need.
// held = what the property account is worth just before this entry (used when property is sold)
export function asTrade(db, rec, { side, hold, bank, kind }, ans, held = 0, knownValue = 0) {
  const prop = kind === 'property', buy = side === 'buy', past = ans === 'auto';
  if (kind === 'swap') {   // held = unused; the fee may be paid in either coin
    const fee = rec.fee > 0 ? rec.fee : 0, inGiven = fee > 0 && rec.feeBy !== 'to', qty = rec.amount + (inGiven ? fee : 0), qty2 = rec.toAmount - (fee > 0 && !inGiven ? fee : 0);
    const value = knownValue || qty2 * homeFx(db, bank.cur);
    if (!(qty > 0) || !(qty2 > 0) || !(value > 0)) return false;
    rec.trade = { side, asset: hold.id, qty, asset2: bank.id, qty2, valueHome: value, paidCur: hold.cur, paidAmt: rec.amount, feeHome: 0, feeCur: rec.feeCur || hold.cur, feeAmt: fee, xfer: true };
    if (rec.autoName || !rec.name) rec.name = `Convert ${rec.amount} ${hold.cur} to ${bank.cur}`;
    rec.cat = '';
    return true;
  }
  // shares, funds and property: fees and taxes are paid in money, never in the units
  if (kind !== 'coin' && rec.fee > 0) { rec.feeBy = buy ? 'from' : 'to'; rec.feeCur = bank.cur; rec.feeFx = rateFor(db, bank.cur) || 1; }
  const paid = buy ? rec.amount : rec.toAmount, value = knownValue || paid * homeFx(db, bank.cur), fee = rec.fee > 0 ? rec.fee : 0;
  const inUnits = kind === 'coin' && fee > 0 && (rec.feeBy === 'to' ? rec.toAcct : rec.acct) === hold.id;   // a fee paid in the units themselves
  let qty = buy ? rec.toAmount - (inUnits ? fee : 0) : rec.amount + (inUnits ? fee : 0), part;
  if (prop && !buy && past) { part = held; qty = rec.amount; }
  else if (prop && !buy) {
    if (ans === 'trade' && held > 0) { rec.amount = held; part = 1; }
    else part = held > 0 ? Math.min(1, paid / held) : 1;
    qty = rec.amount;
  }
  if (!(qty > 0) || !(value > 0)) return false;
  rec.trade = { side, asset: hold.id, qty, valueHome: value, paidCur: bank.cur, paidAmt: paid, feeHome: inUnits ? 0 : fee * homeFx(db, rec.feeCur || bank.cur), feeCur: rec.feeCur || bank.cur, feeAmt: fee, xfer: true,
    ...(ans === 'yes' ? { p2p: true } : {}), ...(prop ? { prop: true } : {}), ...(part != null ? { part } : {}) };
  if (rec.autoName || !rec.name) rec.name = `${buy ? 'Buy' : 'Sell'} ${prop ? hold.name : `${qty} ${hold.cur}`}`;
  rec.cat = '';
  return true;
}

export function openP2P({ edit = '', asset = '', platform = '', side = 'buy' } = {}) {
  try { ensureUsdt(); } catch { /* keep going */ }
  const db = get(), old = edit ? db.txs.find((t) => t.id === edit && !t.deleted && t.trade && t.trade.p2p) : null;
  const keep = old ? [old.acct, old.toAcct] : [];
  const coins = db.accounts.filter((a) => usable(a) && inInvest(a) && a.type === 'crypto' && (isSpotAcct(a) || keep.includes(a.id)));
  const banks = db.accounts.filter((a) => usable(a) && !inInvest(a) && a.type !== 'crypto' && a.type !== 'owed');
  if (!coins.length || !banks.length) { toast(coins.length ? 'Add a bank or e-wallet account first.' : 'Add a coin on an exchange first (Investments, Add).'); return; }
  let way = old ? old.trade.side : side, when = old ? old.date : nowStamp();
  const coin0 = old ? old.trade.asset : (coins.find((a) => a.id === asset) || coins.find((a) => exchangeOf(a) === platform && a.cur === 'USDT') || coins.find((a) => a.cur === 'USDT') || coins[0]).id;
  const bank0 = old ? (way === 'buy' ? old.acct : old.toAcct) : (banks.find((a) => a.id === db.settings.lastP2pBank) || banks.find((a) => a.cur === HOME && a.type === 'bank') || banks.find((a) => a.cur === HOME) || banks[0]).id;
  const x = old ? old.trade : null;
  const s = sheet(`<form id="p2pf" class="p2pf">
    <p class="hint">P2P: you trade with another person.${tipBtn('p2p')}</p>
    <div class="segm" role="group" aria-label="Buy or sell">${['buy', 'sell'].map((v) => button({ html: v === 'buy' ? 'Buy' : 'Sell', kind: 'plain', cls: `${way === v ? 'on' : ''}`, attr: { 'data-side': v } })).join('')}</div>
    <input type="hidden" name="coin" value="${esc(coin0)}"><input type="hidden" name="bank" value="${esc(bank0)}"><div id="p2p-accts"></div>
    <div class="two">${textField({ label: 'Quantity', spanId: 'p2p-ql', name: 'qty', inputmode: 'decimal', placeholder: 'e.g. 100', value: x ? String(x.qty) : '' })}${textField({ label: 'Price', spanId: 'p2p-pl', name: 'price', inputmode: 'decimal', placeholder: '0', value: x && x.qty > 0 ? String(r6(x.paidAmt / x.qty)) : '' })}</div>
    <div class="two">${textField({ label: 'Total', spanId: 'p2p-tl', name: 'total', inputmode: 'decimal', placeholder: '0', value: x ? String(r6(x.paidAmt)) : '' })}${textField({ label: 'Bank fee (optional)', name: 'fee', inputmode: 'decimal', placeholder: '0', value: old && old.fee > 0 ? String(old.fee) : '' })}</div>
    <div class="field"><span>When</span>${button({ label: '', kind: 'plain', cls: 'whenbtn', attr: { 'data-when': true } })}</div>
    ${textField({ label: 'Notes (optional)', name: 'notes', value: old ? String(old.notes || '') : '' })}
    <p class="hint" id="p2p-sum"></p>
    <div class="btnrow">${button({ label: old ? 'Save' : 'Record', kind: 'primary', attr: { 'data-save': true } })}</div></form>`, { title: old ? 'Edit P2P' : 'P2P' });
  const root = s.el.querySelector('#p2pf'), f = root.elements, $ = (q) => root.querySelector(q);
  const coinA = () => db.accounts.find((a) => a.id === f.coin.value), bankA = () => db.accounts.find((a) => a.id === f.bank.value);
  // From, swap, To: the same boxes as a transfer. Buying moves money from the bank to the coin; selling is the other way round.
  const box = (label, which, a) => `<div class="field"><span>${label}</span>${button({ html: `${esc(accDot(a))} ▾${balLine(a)}`, kind: 'plain', cls: 'acctbtn', attr: { 'data-pick': which } })}</div>`;
  const accts = () => {
    const buy = way === 'buy', from = box('From', buy ? 'bank' : 'coin', buy ? bankA() : coinA()), to = box('To', buy ? 'coin' : 'bank', buy ? coinA() : bankA());
    $('#p2p-accts').innerHTML = `<div class="two sw">${from}<div class="swapcol field"><span aria-hidden="true">&nbsp;</span>${button({ html: ic('swap'), kind: 'plain', cls: 'swapbtn', attr: { 'data-swap': true }, aria: 'Swap From and To', title: 'Swap From and To' })}</div>${to}</div>`;
  };
  const setWay = (v) => { way = v; root.querySelectorAll('[data-side]').forEach((q) => q.classList.toggle('on', q.dataset.side === v)); paint(); };
  const paint = () => {
    const a = coinA(), c = bankA(), buy = way === 'buy', q = num(f.qty.value), t = num(f.total.value);
    accts();
    $('#p2p-ql').textContent = `Quantity (${a.cur})`; $('#p2p-pl').textContent = `${buy ? 'Buy' : 'Sell'} price (${c.cur})`; $('#p2p-tl').textContent = `Total (${c.cur})`;
    $('[data-when]').textContent = prettyDate(when);
    $('#p2p-sum').textContent = q > 0 && t > 0 ? `${buy ? 'Buy' : 'Sell'} ${q} ${a.cur} for ${money(t, c.cur)}. 1 ${a.cur} = ${r6(t / q)} ${c.cur}. This is not counted as spending. ${priceNote(db, { side: way, hold: a, bank: c, kind: 'coin' }, { qty: q, paid: t, fee: Math.max(0, num(f.fee.value) || 0), skip: old ? old.id : '' })}` : '';
  };
  // any two of quantity, price and total give the third
  const work = (typed) => {
    const q = num(f.qty.value), p = num(f.price.value), t = num(f.total.value);
    if (typed === 'total') { if (p > 0) f.qty.value = t > 0 ? String(r6(t / p)) : ''; else if (q > 0) f.price.value = t > 0 ? String(r6(t / q)) : ''; }
    else if (q > 0 && p > 0) f.total.value = String(r2(q * p));
    paint();
  };
  root.querySelectorAll('[data-side]').forEach((b) => { b.onclick = () => setWay(b.dataset.side); });
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-swap]')) { setWay(way === 'buy' ? 'sell' : 'buy'); return; }
    const p = e.target.closest('[data-pick]'); if (!p) return;
    const which = p.dataset.pick, list = which === 'coin' ? coins : banks, ids = new Set(list.map((a) => a.id));
    openAccountPicker({ title: (way === 'buy') === (which === 'bank') ? 'From account' : 'To account', selected: f[which].value, keep: (a) => ids.has(a.id) }, (id) => { f[which].value = id; paint(); });
  });
  root.addEventListener('input', (e) => { if (['qty', 'price', 'total'].includes(e.target.name)) work(e.target.name); else if (e.target.name === 'fee') paint(); });
  $('[data-when]').onclick = () => openDatePicker(when, (v) => { when = v; paint(); });
  root.onsubmit = (e) => e.preventDefault();
  $('[data-save]').onclick = async () => {
    const a = coinA(), c = bankA(), buy = way === 'buy', q = num(f.qty.value), t = num(f.total.value), fee = Math.max(0, num(f.fee.value) || 0);
    if (!(q > 0)) { toast(`Enter how much ${a.cur} you ${buy ? 'bought' : 'sold'}.`); return; }
    if (!(t > 0)) { toast('Enter the price or the total.'); return; }
    const hv = t * homeFx(db, c.cur);
    if (!(hv > 0)) { toast(`Add an exchange rate for ${c.cur} in Settings first, so the cost can be worked out.`); return; }
    const bal = balances(db), src = buy ? c : a, need = buy ? t + fee : q;
    let have = bal.get(src.id) || 0; if (old && old.acct === src.id) have += old.amount + (old.fee > 0 && old.feeBy === 'from' ? old.fee : 0);
    if (have < need - 1e-9 && !(await confirmDialog(`${src.name} only has ${fmt(have, src.cur)}. Record it anyway?`, 'Record anyway'))) return;
    const rec = buy ? { amount: t, cur: c.cur, fx: rateFor(db, c.cur) || 1, acct: c.id, toAcct: a.id, toAmount: q } : { amount: q, cur: a.cur, fx: rateFor(db, a.cur) || 1, acct: a.id, toAcct: c.id, toAmount: t };
    const name = `${buy ? 'Buy' : 'Sell'} ${q} ${a.cur}`;
    const trade = { side: way, p2p: true, asset: a.id, qty: q, valueHome: hv, paidCur: c.cur, paidAmt: t, feeHome: fee * homeFx(db, c.cur), feeCur: c.cur, feeAmt: fee };
    commit((d) => {
      d.settings.lastP2pBank = c.id; if (exchangeOf(a)) d.settings.lastPlat = exchangeOf(a);
      const fcat = fee > 0 ? findOrAddCategory(d, 'Fees', 'Bank service fee', 'expense') : null;
      const full = { kind: 'transfer', date: when, name, cat: '', notes: f.notes.value.trim(), trade, ...rec,
        ...(fee > 0 ? { fee, feeCat: fcat.id, feeBy: buy ? 'from' : 'to', feeCur: c.cur, feeFx: rateFor(d, c.cur) || 1 } : { fee: 0, feeCat: '', feeBy: '', feeCur: '', feeFx: 0 }) };
      if (old) { const t0 = d.txs.find((y) => y.id === old.id); t0.rev = [{ at: Date.now(), date: t0.date, name: t0.name, amount: t0.amount, acct: t0.acct, toAcct: t0.toAcct, toAmount: t0.toAmount }, ...(t0.rev || [])].slice(0, 5); Object.assign(t0, full); stamp(t0); }
      else d.txs.push(stamp({ id: uid(), ...full }));
    });
    s.close(); toast(old ? `${name} saved.` : `${name} recorded.`);
  };
  paint();
}
