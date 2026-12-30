// P2P: buying or selling a coin with a bank or e-wallet, person to person on an exchange. It moves money like a transfer
// (bank to exchange or back) at the price you agreed, and it is kept as a buy or sell so cost, profit and filters see it.
import { get, commit, uid, stamp, nowStamp, rateFor, homeFx, accLabel, isSpotAcct, fmt, HOME, balances, findOrAddCategory, money } from './core.js';
import { num } from './basics.js';
import { button, textField, selectField } from './components.js';
import { sheet, esc, toast, confirmDialog } from './ui.js';
import { isLiability } from './finance.js';
import { inInvest, exchangeOf } from './invest.js';
import { pickAll } from './picker.js';
import { openDatePicker, prettyDate } from './datepicker.js';
import { ensureUsdt } from './tokens.js';

const r6 = (n) => Math.round(n * 1e6) / 1e6;
const r2 = (n) => Math.round(n * 100) / 100;
const usable = (a) => !a.deleted && !a.archived && !isLiability(a);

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
  const opts = (l, sel) => l.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(accLabel(a))} · ${esc(a.cur)}</option>`).join('');
  const x = old ? old.trade : null;
  const s = sheet(`<form id="p2pf" class="p2pf">
    <div class="segm" role="group" aria-label="Buy or sell">${['buy', 'sell'].map((v) => button({ html: v === 'buy' ? 'Buy' : 'Sell', kind: 'plain', cls: `${way === v ? 'on' : ''}`, attr: { 'data-side': v } })).join('')}</div>
    ${selectField({ label: 'Coin', spanId: 'p2p-coinl', name: 'coin', aria: null, optionsHtml: opts(coins, coin0) })}
    ${selectField({ label: 'Bank or e-wallet', spanId: 'p2p-bankl', name: 'bank', aria: null, optionsHtml: opts(banks, bank0) })}
    <div class="two">${textField({ label: 'Quantity', spanId: 'p2p-ql', name: 'qty', inputmode: 'decimal', placeholder: 'e.g. 100', value: x ? String(x.qty) : '' })}${textField({ label: 'Price', spanId: 'p2p-pl', name: 'price', inputmode: 'decimal', placeholder: '0', value: x && x.qty > 0 ? String(r6(x.paidAmt / x.qty)) : '' })}</div>
    <div class="two">${textField({ label: 'Total', spanId: 'p2p-tl', name: 'total', inputmode: 'decimal', placeholder: '0', value: x ? String(r6(x.paidAmt)) : '' })}${textField({ label: 'Bank fee (optional)', name: 'fee', inputmode: 'decimal', placeholder: '0', value: old && old.fee > 0 ? String(old.fee) : '' })}</div>
    <div class="field"><span>When</span>${button({ label: '', kind: 'plain', cls: 'whenbtn', attr: { 'data-when': true } })}</div>
    ${textField({ label: 'Notes (optional)', name: 'notes', value: old ? String(old.notes || '') : '' })}
    <p class="hint" id="p2p-sum"></p>
    <div class="btnrow">${button({ label: old ? 'Save' : 'Record', kind: 'primary', attr: { 'data-save': true } })}</div></form>`, { title: old ? 'Edit P2P' : 'P2P' });
  const root = s.el.querySelector('#p2pf'), f = root.elements, $ = (q) => root.querySelector(q);
  pickAll(root, { coin: { title: 'Coin' }, bank: { title: 'Bank or e-wallet' } });
  const coinA = () => db.accounts.find((a) => a.id === f.coin.value), bankA = () => db.accounts.find((a) => a.id === f.bank.value);
  const paint = () => {
    const a = coinA(), c = bankA(), buy = way === 'buy', q = num(f.qty.value), t = num(f.total.value);
    $('#p2p-coinl').textContent = buy ? 'Coin you receive' : 'Coin you send';
    $('#p2p-bankl').textContent = buy ? 'Paid from' : 'Received into';
    $('#p2p-ql').textContent = `Quantity (${a.cur})`; $('#p2p-pl').textContent = `${buy ? 'Buy' : 'Sell'} price (${c.cur})`; $('#p2p-tl').textContent = `Total (${c.cur})`;
    $('[data-when]').textContent = prettyDate(when);
    $('#p2p-sum').textContent = q > 0 && t > 0 ? `${buy ? 'Buy' : 'Sell'} ${q} ${a.cur} for ${money(t, c.cur)}. 1 ${a.cur} = ${r6(t / q)} ${c.cur}. This is not counted as spending.` : '';
  };
  // any two of quantity, price and total give the third
  const work = (typed) => {
    const q = num(f.qty.value), p = num(f.price.value), t = num(f.total.value);
    if (typed === 'total') { if (p > 0) f.qty.value = t > 0 ? String(r6(t / p)) : ''; else if (q > 0) f.price.value = t > 0 ? String(r6(t / q)) : ''; }
    else if (q > 0 && p > 0) f.total.value = String(r2(q * p));
    paint();
  };
  root.querySelectorAll('[data-side]').forEach((b) => { b.onclick = () => { way = b.dataset.side; root.querySelectorAll('[data-side]').forEach((q) => q.classList.toggle('on', q === b)); paint(); }; });
  root.addEventListener('input', (e) => { if (['qty', 'price', 'total'].includes(e.target.name)) work(e.target.name); });
  root.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') paint(); });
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
