// Futures: open or close a long or short position on a platform's Futures wallet.
// Futures do not hand you the coin, they settle in the margin coin (usually USDT). So nothing is bought or sold here:
//   opening a position only costs its fee; closing it books the profit or loss on the margin account, worked out from the entry price.
import { get, commit, uid, stamp, nowStamp, rateFor, walletOf, HOME, balances, findOrAddCategory, fmt } from './core.js';
import { seg, button, textField, selectField } from './components.js';
import { ACT, sheet, esc, toast } from './ui.js';
import { exchangeOf } from './invest.js';
import { enhanceSelect } from './picker.js';
import { openDatePicker } from './datepicker.js';
import { fillMissing, futBook } from './tradecalc.js';

const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const sig = (n) => +Number(n).toPrecision(10), r6 = (n) => Math.round(n * 1e6) / 1e6;
const live = (l) => l.filter((x) => !x.deleted && !x.archived);

export function openFutures(pre = {}) {
  const db = get(), margins = live(db.accounts).filter((a) => a.exchange && walletOf(a) === 'Futures');
  if (!margins.length) { toast('Add a Futures wallet first (for example USDT on the Futures wallet of your platform).'); return; }
  const plats = [...new Set(margins.map((a) => exchangeOf(a)).filter(Boolean))].sort((x, y) => x.localeCompare(y)), plat0 = pre.platform && plats.includes(pre.platform) ? pre.platform : plats[0] || '';
  let action = 'open', dir = 'long', side = 'loss', when = nowStamp(), pnlTouched = false, derived = ''; const typed = [];
  const book = futBook(db.txs);
  const marginsOf = (p) => margins.filter((a) => (exchangeOf(a) || '') === p).sort((x, y) => (x.cur === 'USDT' ? 0 : 1) - (y.cur === 'USDT' ? 0 : 1));
  const opt = (p) => marginsOf(p).map((a) => `<option value="${a.id}">${esc(a.cur)} · balance ${esc(fmt(balances(db).get(a.id) || 0, a.cur))}</option>`).join('');
  const s = sheet(`<form id="fu" novalidate class="trade2">
    ${selectField({ label: 'Platform', name: 'plat', aria: null, optionsHtml: plats.map((p) => `<option value="${esc(p)}" ${p === plat0 ? 'selected' : ''}>${esc(p)}</option>`).join('') })}
    ${selectField({ label: 'Margin account (Futures wallet)', name: 'acct', aria: null, optionsHtml: opt(plat0) })}
    <div class="segm" role="group" aria-label="Action">${[['open', 'Open'], ['close', 'Close'], ['result', 'Loss / profit']].map(([v, l]) => button({ html: l, kind: 'plain', cls: v === 'open' ? 'on' : '', attr: { 'data-fa': v } })).join('')}</div>
    <div class="segm" role="group" aria-label="Direction">${[['long', 'Long'], ['short', 'Short']].map(([v, l]) => button({ html: l, kind: 'plain', cls: v === 'long' ? 'on' : '', attr: { 'data-fd': v } })).join('')}</div>
    ${textField({ label: 'Contract coin', name: 'sym', placeholder: 'e.g. BTC' })}
    <div class="two">${textField({ label: 'Quantity (coin)', name: 'qty', inputmode: 'decimal' })}${textField({ label: 'Price', spanId: 'fl-price', name: 'price', inputmode: 'decimal' })}</div>
    ${textField({ label: 'Position value', spanId: 'fl-total', name: 'total', inputmode: 'decimal' })}
    <div class="two">${textField({ label: 'Leverage (x, optional)', name: 'lev', inputmode: 'decimal', placeholder: 'e.g. 10' })}${textField({ label: 'Fee', spanId: 'fl-fee', name: 'fee', inputmode: 'decimal', placeholder: '0' })}</div>
    <div id="fu-res" hidden><div class="segm" role="group" aria-label="Result">${[['loss', 'Loss'], ['gain', 'Profit']].map(([v, l]) => button({ html: l, kind: 'plain', cls: v === 'loss' ? 'on' : '', attr: { 'data-fr': v } })).join('')}</div>${textField({ label: 'Amount', spanId: 'fl-res', name: 'res', inputmode: 'decimal', placeholder: 'e.g. 120' })}</div>
    <div id="fu-close" hidden>${textField({ label: 'Entry price', spanId: 'fl-entry', name: 'entry', inputmode: 'decimal' })}${textField({ label: 'Profit or loss (before fee)', spanId: 'fl-pnl', name: 'pnl', inputmode: 'decimal' })}</div>
    ${button({ html: '<span class="k">When</span><b class="v"></b><em>Edit</em>', kind: 'plain', cls: 'tr-row', id: 'fu-when' })}
    <div id="fu-sum" class="hint" aria-live="polite"></div>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ html: 'Record', kind: 'primary', cls: 'fu-go', submit: true })}</div></form>`, { title: 'Futures', wide: true });
  const f = s.el.querySelector('#fu'), $ = (q) => s.el.querySelector(q), acct = () => db.accounts.find((a) => a.id === f.acct.value);
  enhanceSelect(f.plat, { title: 'Platform' }); enhanceSelect(f.acct, { title: 'Margin account' });
  const showWhen = () => { $('#fu-when .v').textContent = String(when).slice(0, 16); }; showWhen();
  $('#fu-when').onclick = () => openDatePicker(when, (v) => { when = v; showWhen(); }, { title: 'When Was It?' });
  { const x = s.el.querySelector('[data-x]'); if (x) x.onclick = () => s.close(); }
  const posNow = () => { const a = acct(), sym = f.sym.value.trim().toUpperCase(); return a ? book.pos.get(`${a.id}|${sym}|${dir}`) : null; };
  const sync = (from) => {
    const a = acct(), cur = a ? a.cur : '';
    if (['qty', 'price', 'total'].includes(from)) { const i = typed.indexOf(from); if (i >= 0) typed.splice(i, 1); if (num(f[from].value) > 0) typed.push(from); }
    const got = fillMissing('trade', { qty: num(f.qty.value), price: num(f.price.value), total: num(f.total.value) }, typed);
    derived = got ? got.key : '';
    if (got && got.key !== from) f[got.key].value = String(got.key === 'total' ? r6(got.value) : sig(got.value));
    const close = action === 'close', res = action === 'result', p = close ? posNow() : null;
    $('#fu-close').hidden = !close; $('#fu-res').hidden = !res;
    ['qty', 'price', 'total', 'lev'].forEach((n) => { f[n].closest('.field').hidden = res; }); f.querySelector('[data-fd]').closest('.segm').hidden = res;
    $('#fl-res').textContent = `${side === 'loss' ? 'Loss' : 'Profit'} (${cur || 'margin coin'}, before fee)`; f.querySelectorAll('[data-fr]').forEach((b) => b.classList.toggle('on', b.dataset.fr === side));
    if (close && !num(f.entry.value) && p && p.entry > 0) f.entry.value = String(sig(p.entry));
    const q = num(f.qty.value), px = num(f.price.value), en = num(f.entry.value), sign = dir === 'long' ? 1 : -1;
    if (close && !pnlTouched && q > 0 && px > 0 && en > 0 && from !== 'pnl') f.pnl.value = String(r6((px - en) * q * sign));
    $('#fl-price').textContent = `${close ? 'Exit' : 'Entry'} price (${cur || 'margin coin'})`; $('#fl-total').textContent = `Position value (${cur || 'margin coin'})`;
    $('#fl-fee').textContent = `Fee (${cur || 'margin coin'})`; $('#fl-entry').textContent = `Entry price (${cur || 'margin coin'})`; $('#fl-pnl').textContent = `Profit or loss (${cur || 'margin coin'}, before fee)`;
    f.querySelectorAll('[data-fa]').forEach((b) => b.classList.toggle('on', b.dataset.fa === action)); f.querySelectorAll('[data-fd]').forEach((b) => b.classList.toggle('on', b.dataset.fd === dir));
    f.querySelectorAll('.field').forEach((x) => x.classList.toggle('derived', !!derived && x.querySelector(`[name=${derived}]`) !== null));
    const lev = num(f.lev.value), pos = close && p && p.qty > 0 ? `Open ${dir}: ${sig(p.qty)} ${p.sym} at ${sig(p.entry)}. ` : close ? 'No open position found here: type its entry price. ' : '';
    if (res) { const v = Math.max(0, num(f.res.value)) * (side === 'loss' ? -1 : 1); $('#fu-sum').textContent = `For a loss you cannot work out from prices (funding, liquidation, a closed-out position). Booked on ${cur}: ${fmt(v - Math.max(0, num(f.fee.value)), cur)} after the fee.`; $('.fu-go').textContent = side === 'loss' ? 'Record loss' : 'Record profit'; return; }
    $('#fu-sum').textContent = `${pos}${!close && lev > 0 && num(f.total.value) > 0 ? `Margin used about ${fmt(num(f.total.value) / lev, cur)}. ` : ''}${close && f.pnl.value !== '' ? `Booked on ${cur}: ${fmt(num(f.pnl.value) - Math.max(0, num(f.fee.value)), cur)} after the fee.` : !close ? 'Opening only books the fee; the profit or loss arrives when you close.' : ''}`;
    $('.fu-go').textContent = `${close ? 'Close' : 'Open'} ${dir === 'long' ? 'long' : 'short'}${q > 0 ? ` ${sig(q)} ${f.sym.value.trim().toUpperCase()}` : ''}`;
  };
  f.querySelectorAll('[data-fa]').forEach((b) => { b.onclick = () => { action = b.dataset.fa; pnlTouched = false; sync(''); }; });
  f.querySelectorAll('[data-fr]').forEach((b) => { b.onclick = () => { side = b.dataset.fr; sync(''); }; });
  f.querySelectorAll('[data-fd]').forEach((b) => { b.onclick = () => { dir = b.dataset.fd; f.entry.value = ''; pnlTouched = false; sync(''); }; });
  f.plat.addEventListener('change', () => { f.acct.innerHTML = opt(f.plat.value); if (f.acct._pk && f.acct._pk.refresh) f.acct._pk.refresh(); sync(''); });
  f.acct.addEventListener('change', () => { f.entry.value = ''; sync(''); });
  f.addEventListener('input', (e) => { const n = e.target.name; if (n === 'pnl') pnlTouched = f.pnl.value !== ''; if (n === 'entry') pnlTouched = false; if (n === 'sym') f.entry.value = ''; sync(n); });
  sync('');
  f.onsubmit = (e) => {
    e.preventDefault();
    if (action === 'result') {
      const a = acct(), amt = num(f.res.value), fee = Math.max(0, num(f.fee.value)), pnl = (side === 'loss' ? -1 : 1) * amt, net = pnl - fee, sym = f.sym.value.trim().toUpperCase(), nm = `${side === 'loss' ? 'Trading loss' : 'Trading profit'}${sym ? ' ' + sym : ''}`;
      if (!a || !(amt > 0)) { toast('Enter the amount.'); return; }
      commit((d) => {
        const cat = findOrAddCategory(d, 'Futures', net > 0 ? 'Futures profit and loss' : 'Futures loss', net > 0 ? 'income' : 'expense');
        d.txs.push(stamp({ id: uid(), kind: net > 0 ? 'income' : 'expense', date: when, name: nm, cat: cat.id, acct: a.id, cur: a.cur, fx: rateFor(d, a.cur) || 1, amount: Math.abs(net), notes: `Entered by hand: ${side === 'loss' ? 'loss' : 'profit'} ${r6(amt)}${fee > 0 ? `, fee ${r6(fee)}` : ''}`, fut: { action: 'result', dir: '', sym, qty: 0, price: 0, pnl: r6(pnl), fee, lev: 0 } }));
      });
      s.close(); toast(`${nm} recorded.`); return;
    }
    const a = acct(), sym = f.sym.value.trim().toUpperCase(), q = num(f.qty.value), px = num(f.price.value), close = action === 'close';
    if (!a || !sym || !(q > 0) || !(px > 0)) { toast('Enter the coin, the quantity and the price.'); return; }
    const fee = Math.max(0, num(f.fee.value)), en = num(f.entry.value); if (close && !(en > 0)) { toast('Enter the entry price.'); return; }
    const pnl = close ? (f.pnl.value !== '' ? num(f.pnl.value) : (px - en) * q * (dir === 'long' ? 1 : -1)) : 0, net = pnl - fee, nm = `${close ? 'Close' : 'Open'} ${dir} ${sig(q)} ${sym} @ ${sig(px)}`;
    commit((d) => {
      const cat = findOrAddCategory(d, 'Futures', close ? 'Futures profit and loss' : 'Futures fee', net > 0 ? 'income' : 'expense');
      d.txs.push(stamp({ id: uid(), kind: net > 0 ? 'income' : 'expense', date: when, name: nm, cat: cat.id, acct: a.id, cur: a.cur, fx: rateFor(d, a.cur) || 1, amount: Math.abs(net), notes: `${close ? `Entry ${sig(en)}, exit ${sig(px)}, profit or loss ${r6(pnl)}` : `Opened at ${sig(px)}`}${fee > 0 ? `, fee ${r6(fee)}` : ''}${num(f.lev.value) > 0 ? `, ${num(f.lev.value)}x` : ''}`,
        fut: { action, dir, sym, qty: q, price: px, ...(close ? { entry: en, pnl: r6(pnl) } : {}), fee, lev: num(f.lev.value) || 0 } }));
    });
    s.close(); toast(`${nm} recorded.`);
  };
}
ACT['futures-new'] = (el) => openFutures({ platform: el && el.dataset ? el.dataset.platform : undefined });
