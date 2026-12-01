// Crypto Loan screens: the section at the top of an exchange's Overview, the "New loan" sheet and the "Repay" sheet. The maths and the entries are in cryptoloan.js.
import { get, HOME, nowStamp, homeFx, exactAmt, qtyR, fmt } from './core.js';
import { ACT, sheet, esc, toast } from './ui.js';
import { button, selectField, textField, segChoice, listRow, statTiles, sectionBlock } from './components.js';
import { localMs } from './earn.js';
import { LIMIT, RECORD_MAX, loansFor, loanCoins, collateralChoices, accrued, check, startLoan, repayPlan, repayLoan, ltvPct, collValue, paysOf, checksOf, errPct, accuracyPct, updateFromExchange } from './cryptoloan.js';

const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const r8 = (n) => Math.round(n * 1e8) / 1e8;
const d4 = (n) => exactAmt(Math.round(n * 1e4) / 1e4);   // short figures for the cards (the Repay and Update windows keep every digit)
const rerender = () => window.dispatchEvent(new Event('sukli-render'));
let MONEY = (v) => fmt(v, HOME);   // the Investments currency formatter, handed over by the Overview
const chip = (pct) => `<span class="ltvchip${pct > LIMIT ? ' bad' : ''}" title="Loan-to-Value: the loan compared with the collateral">LTV ${pct.toFixed(1)}%</span>`;

// how close the app's estimate was each time you typed what the exchange shows
const accLine = (l) => { const c = checksOf(l); if (!c.length) return '<small class="muted">Estimate only. Tap Update to type what the exchange shows.</small>'; const x = c[c.length - 1], av = c.reduce((t, y) => t + accuracyPct(y.est, y.actual), 0) / c.length, e = errPct(x.est, x.actual);
  return `<small class="muted" title="Error % = (exchange - app estimate) / app estimate">Last check: app ${exactAmt(r8(x.est))} vs exchange ${exactAmt(r8(x.actual))} (${e >= 0 ? '+' : ''}${e.toFixed(2)}%) · accuracy ${av.toFixed(2)}% over ${c.length} check${c.length === 1 ? '' : 's'}</small>`; };

// ---- the Loan button in the header of an exchange (next to the currency selector) and the sheet it opens ----
let LS = null;   // the open Loan sheet, so Update / Repay / New loan can replace it
export function loanChip(db, ex) {
  const open = loansFor(db, ex, 'open'), worst = open.reduce((m, l) => Math.max(m, accrued(db, l).ltv), 0), bad = worst > LIMIT;
  return button({ label: open.length ? `Loan ${open.length}` : 'Loan', kind: 'ghost', size: 'sm', cls: `loanchip${bad ? ' bad' : ''}`, act: 'cl-open', v: ex, aria: open.length ? `Crypto Loan: ${open.length} open${bad ? ', LTV above ' + LIMIT + '%' : ''}` : 'Crypto Loan: none open. Tap to borrow.', title: 'Crypto Loan' });
}
function loanBody(db, ex) {
  const open = loansFor(db, ex, 'open'), closed = loansFor(db, ex, 'closed'), rows = open.map((l) => ({ l, a: accrued(db, l) }));
  const card = ({ l, a }) => { const np = paysOf(l).length; return listRow({ attr: { 'data-loan': l.id }, tone: a.ltv > LIMIT ? 'bad' : '',
    title: `${d4(a.owed)} ${esc(l.loanCur)} <small class="muted">owed</small>`, aside: chip(a.ltv),
    lines: [`Borrowed ${d4(l.principal)}${np ? ` · paid ${d4(a.paid)}` : ''} · ${+l.apr}% APR · ${a.t} h charged`, `${l.collateral.map((c) => `${d4(c.qty)} ${esc(c.cur)}`).join(' + ')} collateral`, `Interest so far ${d4(a.interest)} ${esc(l.loanCur)} (estimate)`, accLine(l), a.ltv > LIMIT ? `<span class="clwarn" role="alert">LTV is above ${LIMIT}%. The exchange may ask for more collateral.</span>` : ''],
    actions: `${button({ label: 'Update', kind: 'ghost', size: 'sm', act: 'cl-update', v: l.id })}${button({ label: 'Repay', kind: 'secondary', size: 'sm', act: 'cl-repay', v: l.id })}` }); };
  const done = (l) => listRow({ title: `${d4(l.principal)} ${esc(l.loanCur)}`, aside: '<small class="muted">Closed</small>', lines: [`${esc((l.start || '').slice(0, 10))} to ${esc((l.end || '').slice(0, 10))} · interest ${d4((l.paid && +l.paid.interest) || 0)} ${esc(l.loanCur)}`] });
  const owed = rows.map((r) => `${d4(r.a.owed)} ${esc(r.l.loanCur)}`).join(' + '), worst = rows.reduce((m, r) => Math.max(m, r.a.ltv), 0);
  return `<div class="cloan" data-ex="${esc(ex)}"><div class="btnrow">${button({ label: 'New loan', kind: 'primary', act: 'cl-new', v: ex })}</div>
    ${open.length ? statTiles([{ label: 'Owed now', value: owed }, { label: 'Highest LTV', value: `${worst.toFixed(1)}%`, tone: worst > LIMIT ? 'clwarn' : '' }]) : ''}
    ${sectionBlock({ title: 'Open loans', body: open.length ? rows.map(card).join('') : '<p class="hint">No open loan. Lock coins from your Spot wallet as collateral and borrow another coin.</p>' })}
    ${closed.length ? sectionBlock({ title: `Closed loans (${closed.length})`, body: closed.map(done).join('') }) : ''}</div>`;
}
export function openLoans(ex, money) {
  MONEY = money || MONEY;
  if (LS) { try { LS.close(); } catch (e) { /* already closed */ } LS = null; }
  LS = sheet(loanBody(get(), ex), { title: `Crypto Loan · ${ex}`, onClose: () => { LS = null; } });
}
const closeLoans = () => { if (LS) { try { LS.close(); } catch (e) { /* already closed */ } LS = null; } };

// ---- New loan ----
export function openNewLoan(ex) {
  const db0 = get(), coins = loanCoins(db0, ex), have = collateralChoices(db0, ex);
  if (!have.length) { toast(`${ex} has no coin in Spot to use as collateral. Buy or move some into Spot first.`); return; }
  let rows = [{ cur: have[0].cur, qty: '' }];
  const s = sheet(`<div id="clf" class="clf"><p class="hint">Inside <b>${esc(ex)}</b>. You do not need to own the coin you borrow. Type the amounts your exchange shows; the app's interest is an estimate (every hour, compounding, on the loan amount, in the loan coin).</p>
    ${selectField({ label: 'Loan asset', name: 'lcur', aria: null, optionsHtml: coins.map((c) => `<option value="${esc(c)}"${c === 'USDT' ? ' selected' : ''}>${esc(c)}</option>`).join('') })}
    <div class="iadj">${textField({ label: 'APR (%)', name: 'apr', inputmode: 'decimal', placeholder: '0' })}${textField({ label: 'Loan amount', name: 'amt', inputmode: 'decimal', placeholder: '0' })}</div>
    <div class="field"><span>Collateral (only coins in your ${esc(ex)} Spot)</span><div id="cl-rows"></div>${button({ label: '+ Add collateral', kind: 'ghost', id: 'cl-add' })}</div>
    <div class="clsum"><p id="cl-sum" class="hint"></p><div id="cl-ltv"></div><p id="cl-warn" class="clwarn" role="alert" hidden></p></div>
    ${textField({ label: 'Start (your clock)', name: 'when', value: nowStamp() })}
    <div class="btnrow">${button({ label: 'Take loan', kind: 'primary', id: 'cl-go' })}</div></div>`, { title: 'New Crypto Loan' });
  const q = (n) => s.el.querySelector(`[name=${n}]`), el = (id) => s.el.querySelector('#' + id);
  const draw = () => {
    const used = new Set(rows.map((r) => r.cur));
    el('cl-rows').innerHTML = rows.map((r, i) => `<div class="clcoll" data-i="${i}"><select aria-label="Collateral coin" data-k="cur">${have.filter((h) => h.cur === r.cur || !used.has(h.cur)).map((h) => `<option value="${esc(h.cur)}"${h.cur === r.cur ? ' selected' : ''}>${esc(h.cur)} · ${exactAmt(r8(h.qty))}</option>`).join('')}</select>
      <input data-k="qty" inputmode="decimal" placeholder="0" aria-label="Collateral amount" value="${esc(r.qty)}">${button({ label: 'Max', kind: 'ghost', size: 'sm', attr: { 'data-max': i } })}${rows.length > 1 ? button({ kind: 'icon', icon: 'x', label: 'Remove collateral', attr: { 'data-del': i } }) : ''}</div>`).join('');
    el('cl-add').hidden = rows.length >= have.length; info();
  };
  const info = () => {
    const db = get(), coll = rows.map((r) => ({ cur: r.cur, qty: num(r.qty) })), cv = collValue(db, coll), fxL = homeFx(db, q('lcur').value) || 0, amt = num(q('amt').value), pct = ltvPct(amt * fxL, cv);
    el('cl-sum').innerHTML = `Collateral worth ${MONEY(cv)} · borrow limit (${LIMIT}%) ${fxL > 0 ? `${exactAmt(r8(cv * LIMIT / 100 / fxL))} ${esc(q('lcur').value)}` : 'needs a price'}`;
    el('cl-ltv').innerHTML = cv > 0 && amt > 0 ? chip(pct) : '';
    const w = el('cl-warn'); w.hidden = !(pct > LIMIT); w.textContent = pct > RECORD_MAX ? `LTV ${pct.toFixed(1)}% is above the ${RECORD_MAX}% that can be recorded.` : `LTV is above ${LIMIT}%. The real limit is ${LIMIT}%; you can still record it (up to ${RECORD_MAX}%).`;
  };
  s.el.addEventListener('input', (e) => { const r = e.target.closest('.clcoll'); if (r) rows[+r.dataset.i][e.target.dataset.k] = e.target.value; info(); });
  s.el.addEventListener('change', (e) => { const r = e.target.closest('.clcoll'); if (r && e.target.dataset.k === 'cur') { rows[+r.dataset.i].cur = e.target.value; rows[+r.dataset.i].qty = ''; draw(); } else info(); });
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cl-add') { const left = have.find((h) => !rows.some((r) => r.cur === h.cur)); if (left) { rows.push({ cur: left.cur, qty: '' }); draw(); } }
    else if (b.dataset.del != null) { rows.splice(+b.dataset.del, 1); draw(); }
    else if (b.dataset.max != null) { const r = rows[+b.dataset.max], h = have.find((x) => x.cur === r.cur); r.qty = String(r8(h ? h.qty : 0)); draw(); }
    else if (b.id === 'cl-go') {
      const arg = { platform: ex, loanCur: q('lcur').value, apr: num(q('apr').value), amount: q('amt').value, collateral: rows, when: q('when').value.trim() || nowStamp() };
      const r = startLoan(arg); if (!r.ok) { toast(r.msg); return; }
      s.close(); toast(r.over ? `${r.msg} LTV ${r.ltv.toFixed(1)}% is above ${LIMIT}%.` : r.msg); rerender();
    }
  });
  q('lcur').addEventListener('change', info); draw();
}

// ---- Repay (partial or full) ----
export function openRepay(id) {
  const db = get(), l = (db.settings.cryptoLoans || []).find((x) => x.id === id); if (!l || l.status !== 'open') return;
  const a = accrued(db, l), cols = l.collateral.filter((c) => c.qty > 0);
  const s = sheet(`<div class="clf"><p class="hint">Pay part of the loan or all of it. <b>Nothing is recorded as spending until the loan is fully repaid</b>; then all the interest is saved as one expense.</p>
    ${textField({ label: `Current Loan (${l.loanCur}): the loan plus interest so far`, name: 'cur', inputmode: 'decimal', value: String(r8(a.owed)) })}
    ${textField({ label: `Payment now (${l.loanCur}): all of it closes the loan`, name: 'pay', inputmode: 'decimal', value: String(r8(a.owed)) })}
    <div class="segm" role="group" aria-label="Pay with">${segChoice({ label: 'Collateral', on: true, attr: { 'data-src': 'collateral' } })}${segChoice({ label: `${l.loanCur} in Spot`, on: false, attr: { 'data-src': 'spot' } })}</div>
    <div id="cl-cbox" class="iadj">${selectField({ label: 'Collateral used', name: 'ccur', aria: null, optionsHtml: cols.map((c) => `<option value="${esc(c.cur)}">${esc(c.cur)} · ${exactAmt(r8(c.qty))}</option>`).join('') })}${textField({ label: 'Loaned Asset (Equivalent)', name: 'eq', inputmode: 'decimal' })}</div>
    <p id="cl-rint" class="hint"></p><p id="cl-racc" class="hint"></p>${textField({ label: 'Paid on (your clock)', name: 'when', value: nowStamp() })}
    <div class="btnrow">${button({ label: 'Pay', kind: 'primary', id: 'cl-pay' })}</div></div>`, { title: 'Repay Crypto Loan' });
  const q = (n) => s.el.querySelector(`[name=${n}]`); let src = 'collateral', eqTouched = false;
  const args = () => ({ current: q('cur').value, pay: q('pay').value, collCur: q('ccur').value, collUsed: eqTouched ? q('eq').value : '', src });
  const info = () => {
    const p = repayPlan(get(), l, args(), localMs(q('when').value.trim()) || Date.now()); if (!eqTouched) q('eq').value = String(r8(p.eq));
    s.el.querySelector('#cl-cbox').hidden = src !== 'collateral';
    s.el.querySelector('#cl-rint').textContent = p.full ? `Closes the loan. Interest in total ${exactAmt(r8(Math.max(0, p.paid + p.pay - l.principal)))} ${l.loanCur}; the rest of the collateral returns to Spot.` : `${exactAmt(r8(p.left))} ${l.loanCur} left to pay after this.`;
    s.el.querySelector('#cl-racc').textContent = Math.abs(p.err) > 1e-9 ? `App estimate ${exactAmt(r8(p.est))} ${l.loanCur}; your Current Loan differs by ${p.err >= 0 ? '+' : ''}${p.err.toFixed(2)}% (accuracy ${accuracyPct(p.est, p.current).toFixed(2)}%). Your number is used.` : 'Estimate only: type the balance your exchange shows if it differs.';
    s.el.querySelector('#cl-pay').textContent = p.full ? 'Pay and close the loan' : 'Make partial payment';
  };
  s.el.addEventListener('input', (e) => { if (e.target.name === 'eq') eqTouched = true; if (e.target.name === 'pay' || e.target.name === 'cur') eqTouched = false; info(); });
  s.el.addEventListener('change', (e) => { if (e.target.name === 'ccur') eqTouched = false; info(); });
  s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (!b) return; src = b.dataset.src; s.el.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x === b)); info(); });
  info();
  s.el.querySelector('#cl-pay').addEventListener('click', () => { const r = repayLoan(id, { ...args(), when: q('when').value.trim() || nowStamp() }); if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg); rerender(); });
}

// ---- Update from the exchange: real balance or interest, and the APR if it changed ----
export function openUpdate(id) {
  const db = get(), l = (db.settings.cryptoLoans || []).find((x) => x.id === id); if (!l || l.status !== 'open') return;
  const a = accrued(db, l), P = l.principal;
  const s = sheet(`<div class="clf"><p class="hint">The app's numbers are estimates: the exchange rounds its own way and the APR can change. Type what the exchange shows and the estimate restarts from it. The gap is saved as the error %.</p>
    <p class="hint">App estimate now: <b>${exactAmt(r8(a.owed))} ${esc(l.loanCur)}</b> (interest ${exactAmt(r8(a.interest))}).</p>
    <div class="iadj">${textField({ label: `Loan balance (${l.loanCur})`, name: 'bal', inputmode: 'decimal', placeholder: String(r8(a.owed)) })}${textField({ label: `Interest so far (${l.loanCur})`, name: 'int', inputmode: 'decimal', placeholder: String(r8(a.interest)) })}</div>
    ${textField({ label: 'APR now (%)', name: 'apr', inputmode: 'decimal', value: String(+l.apr) })}
    <p id="cl-uacc" class="hint"></p>${textField({ label: 'As of (your clock)', name: 'when', value: nowStamp() })}
    <div class="btnrow">${button({ label: 'Save', kind: 'primary', id: 'cl-usave' })}</div></div>`, { title: 'Update from exchange' });
  const q = (n) => s.el.querySelector(`[name=${n}]`);
  s.el.addEventListener('input', (e) => {   // balance and interest are the same fact: balance = borrowed + interest - paid so far
    if (e.target.name === 'bal') q('int').value = e.target.value === '' ? '' : String(r8(num(e.target.value) + a.paid - P));
    if (e.target.name === 'int') q('bal').value = e.target.value === '' ? '' : String(r8(P + num(e.target.value) - a.paid));
    const b = q('bal').value === '' ? NaN : num(q('bal').value); s.el.querySelector('#cl-uacc').textContent = Number.isFinite(b) ? `Error ${errPct(a.owed, b) >= 0 ? '+' : ''}${errPct(a.owed, b).toFixed(2)}% · accuracy ${accuracyPct(a.owed, b).toFixed(2)}%` : '';
  });
  s.el.querySelector('#cl-usave').addEventListener('click', () => { const r = updateFromExchange(id, { balance: q('bal').value, interest: q('int').value, apr: q('apr').value, when: q('when').value.trim() || nowStamp() }); if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg, { ms: 6000 }); rerender(); });
}

ACT['cl-open'] = (el) => openLoans(el.dataset.v);
ACT['cl-update'] = (el) => { closeLoans(); openUpdate(el.dataset.v); };
ACT['cl-new'] = (el) => { closeLoans(); openNewLoan(el.dataset.v); };
ACT['cl-repay'] = (el) => { closeLoans(); openRepay(el.dataset.v); };
