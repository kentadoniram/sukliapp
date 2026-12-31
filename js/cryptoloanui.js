// Crypto Loan screens: the section at the top of an exchange's Overview, the "New loan" sheet and the "Repay" sheet. The maths and the entries are in cryptoloan.js.
import { get, HOME, nowStamp, homeFx, exactAmt, qtyR, fmt } from './core.js';
import { num, r8 } from './basics.js';
import { ACT, sheet, esc, toast, ic } from './ui.js';
import { coll, ui } from './screens.js';
import { openDatePicker, prettyDate } from './datepicker.js';
import { button, selectField, textField, segChoice, listRow, statTiles, sectionBlock } from './components.js';
import { localMs } from './earn.js';
import { LIMIT, RECORD_MAX, LIQ_LTV, PENALTY_PCT, TERM_DEFAULT, fixedGrowth, maturityMs, editFinished, markReviewed, loansFor, loanCoins, collateralChoices, accrued, check, startLoan, repayPlan, repayLoan, ltvPct, collValue, paysOf, checksOf, errPct, accuracyPct, updateFromExchange } from './cryptoloan.js';

import { adjustLoan, adjustPlan, adjsOf } from './cryptoloan.js';
// the same When control as New Entry: a button showing the date and time that opens the date and time picker; the value lives in a hidden input named when
const whenField = (label) => `<div class="field"><span>${label}</span><input type="hidden" name="when" value="${esc(nowStamp())}">${button({ label: '', kind: 'plain', cls: 'whenbtn' })}</div>`;
function bindWhen(root, title = 'When Was It?') {
  const inp = root.querySelector('[name=when]'), btn = root.querySelector('.whenbtn'); if (!inp || !btn) return;
  const show = () => { const [d, t] = prettyDate(inp.value).split(' · '), cy = String(new Date().getFullYear()); btn.innerHTML = `<span class="w2"><b>${esc(d.replace(new RegExp(',? ' + cy + '$'), ''))}</b>${t ? `<small>${esc(t)}</small>` : ''}</span>${ic('calendar')}`; };
  btn.addEventListener('click', () => openDatePicker(inp.value, (v) => { inp.value = v; show(); inp.dispatchEvent(new Event('input', { bubbles: true })); }, { title }));
  show();
}
const d4 = (n) => exactAmt(Math.round(n * 1e4) / 1e4);   // short figures for the cards (the Repay and Update windows keep every digit)
const stampOf = (ms) => nowStamp(new Date(ms)).slice(0, 16);
const rerender = () => window.dispatchEvent(new Event('sukli-render'));
let MONEY = (v) => fmt(v, HOME);   // the Investments currency formatter, handed over by the Overview
const chip = (pct) => `<span class="ltvchip${pct > LIMIT ? ' bad' : ''}" title="Loan-to-Value: the loan compared with the collateral">LTV ${pct.toFixed(1)}%</span>`;

// how close the app's estimate was each time you typed what the exchange shows
const accLine = (l) => { const c = checksOf(l); if (!c.length) return '<small class="muted">Estimate only. Tap Update to type what the exchange shows.</small>'; const x = c[c.length - 1], av = c.reduce((t, y) => t + accuracyPct(y.est, y.actual), 0) / c.length, e = errPct(x.est, x.actual);
  return `<small class="muted" title="Error % = (exchange - app estimate) / app estimate">Last check: app ${exactAmt(r8(x.est))} vs exchange ${exactAmt(r8(x.actual))} (${e >= 0 ? '+' : ''}${e.toFixed(2)}%) · accuracy ${av.toFixed(2)}% over ${c.length} check${c.length === 1 ? '' : 's'}</small>`; };

const adjLine = (l) => { const a = adjsOf(l); if (!a.length) return ''; const x = a[a.length - 1]; return `<small class="muted">${a.length} change${a.length === 1 ? '' : 's'} · last: ${x.kind === 'borrow' ? `borrowed ${d4(x.amount)} ${esc(l.loanCur)} more` : `${x.kind === 'coll+' ? 'added' : 'took back'} ${d4(x.qty)} ${esc(x.cur)}`} (${esc(x.at.slice(0, 16))})</small>`; };
// ---- the Loan button in the header of an exchange (next to the currency selector) and the sheet it opens ----
let LS = null;   // the open Loan sheet, so Update / Repay / New loan can replace it
export function loanChip(db, ex) {
  const open = loansFor(db, ex, 'open'), worst = open.reduce((m, l) => Math.max(m, accrued(db, l).ltv), 0), bad = worst > LIMIT;
  return button({ label: open.length ? `Crypto Loan ${open.length}` : 'Crypto Loan', kind: 'ghost', size: 'sm', cls: `loanchip${bad ? ' bad' : ''}`, act: 'cl-open', v: ex, aria: open.length ? `Crypto Loan: ${open.length} open${bad ? ', LTV above ' + LIMIT + '%' : ''}` : 'Crypto Loan: none open. Tap to borrow.', title: 'Crypto Loan' });
}
function loanBody(db, ex) {
  if (ui.collapsed['cl-closed'] === undefined) ui.collapsed['cl-closed'] = true;   // finished loans start folded; the heading opens them
  const open = loansFor(db, ex, 'open'), closed = loansFor(db, ex, 'closed'), rows = open.map((l) => ({ l, a: accrued(db, l) }));
  const card = ({ l, a }) => { const np = paysOf(l).length; return listRow({ attr: { 'data-loan': l.id }, tone: a.ltv > LIMIT ? 'bad' : '',
    title: `${d4(a.owed)} ${esc(l.loanCur)} <small class="muted">owed</small>`, aside: chip(a.ltv),
    lines: [`Borrowed ${d4(l.principal)}${np ? ` · paid ${d4(a.paid)}` : ''} · ${+l.apr}% APR · ${a.fixed ? `fixed ${a.days}-day term, ends ${esc(stampOf(maturityMs(l)))}` : `${a.t} h charged`}`, `${l.collateral.map((c) => `${d4(c.qty)} ${esc(c.cur)}`).join(' + ')} collateral`, `${a.fixed ? 'Interest for the term' : 'Interest so far'} ${d4(a.interest)} ${esc(l.loanCur)} (estimate)`, accLine(l), adjLine(l), a.ltv >= LIQ_LTV ? `<span class="clwarn" role="alert">LTV is at the ${LIQ_LTV}% liquidation level. If the exchange liquidated it, choose Liquidated in Repay.</span>` : a.ltv > LIMIT ? `<span class="clwarn" role="alert">LTV is above ${LIMIT}%. The exchange may ask for more collateral.</span>` : ''],
    actions: `${button({ label: 'Update', kind: 'ghost', size: 'sm', act: 'cl-update', v: l.id })}${button({ label: 'Add Collateral / Additional Loan', kind: 'ghost', size: 'sm', act: 'cl-adjust', v: l.id })}${button({ label: 'Repay', kind: 'secondary', size: 'sm', act: 'cl-repay', v: l.id })}` }); };
  const done = (l) => listRow({ title: `${d4(l.principal)} ${esc(l.loanCur)}`, aside: `<small class="muted">${l.liquidated ? 'Liquidated' : l.auto ? 'Finished (fixed term)' : 'Closed'}</small>`,
    lines: [`${esc((l.start || '').slice(0, 10))} to ${esc((l.end || '').slice(0, 10))} · interest ${d4((l.paid && +l.paid.interest) || 0)} ${esc(l.loanCur)}${l.penalty && l.penalty.amt ? ` · penalty ${d4(l.penalty.amt)} ${esc(l.loanCur)}` : ''}${l.edited ? ' · corrected' : ''}`, l.short ? `<span class="clwarn" role="alert">The collateral fell short by ${d4(l.short)} ${esc(l.loanCur)}.</span>` : ''],
    actions: button({ label: 'Edit final values', kind: 'ghost', size: 'sm', act: 'cl-final', v: l.id }) });
  const owed = rows.map((r) => `${d4(r.a.owed)} ${esc(r.l.loanCur)}`).join(' + '), worst = rows.reduce((m, r) => Math.max(m, r.a.ltv), 0);
  return `<div class="cloan" data-ex="${esc(ex)}"><div class="btnrow">${button({ label: 'New loan', kind: 'primary', act: 'cl-new', v: ex })}</div>
    ${open.length ? statTiles([{ label: 'Owed now', value: owed }, { label: 'Highest LTV', value: `${worst.toFixed(1)}%`, tone: worst > LIMIT ? 'clwarn' : '' }]) : ''}
    ${sectionBlock({ title: 'Open loans', body: open.length ? rows.map(card).join('') : '<p class="hint">No open loan. Lock coins from your Spot wallet as collateral and borrow another coin.</p>' })}
    ${closed.length ? coll('cl-closed', `Closed loans (${closed.length})`, closed.map(done).join(''), '', true) : ''}</div>`;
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
  let rows = [{ cur: have[0].cur, qty: '' }], fixed = false;
  const s = sheet(`<div id="clf" class="clf"><p class="hint">Inside <b>${esc(ex)}</b>. You do not need to own the coin you borrow. Type the amounts your exchange shows; the app's interest is an estimate. Flexible: every hour, compounding, on the loan amount. Fixed term: priced once by the day.</p>
    ${selectField({ label: 'Loan asset', name: 'lcur', aria: null, optionsHtml: coins.map((c) => `<option value="${esc(c)}"${c === 'USDT' ? ' selected' : ''}>${esc(c)}</option>`).join('') })}
    <div class="segm" role="group" aria-label="Loan term">${segChoice({ label: 'Flexible (hourly)', on: true, attr: { 'data-term': 'flex' } })}${segChoice({ label: 'Fixed term (daily)', on: false, attr: { 'data-term': 'fixed' } })}</div>
    <div id="cl-term" hidden>${textField({ label: 'Term (days)', name: 'days', inputmode: 'numeric', value: String(TERM_DEFAULT) })}<p id="cl-due" class="hint"></p></div>
    <div class="iadj">${textField({ label: 'APR (%)', name: 'apr', inputmode: 'decimal', placeholder: '0' })}${textField({ label: 'Loan amount', name: 'amt', inputmode: 'decimal', placeholder: '0' })}</div>
    <div class="field"><span>Collateral (only coins in your ${esc(ex)} Spot)</span><div id="cl-rows"></div>${button({ label: '+ Add collateral', kind: 'ghost', id: 'cl-add' })}</div>
    <div class="clsum"><p id="cl-sum" class="hint"></p><div id="cl-ltv"></div><p id="cl-warn" class="clwarn" role="alert" hidden></p></div>
    ${whenField('Start')}
    <div class="btnrow">${button({ label: 'Take loan', kind: 'primary', id: 'cl-go' })}</div></div>`, { title: 'New Crypto Loan' });
  bindWhen(s.el);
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
    el('cl-term').hidden = !fixed;
    if (fixed) { const dd = Math.round(num(q('days').value)), P = num(q('amt').value), apr = num(q('apr').value); el('cl-due').textContent = dd > 0 && P > 0 ? `Total due after ${dd} days: ${exactAmt(r8(P * (1 + fixedGrowth(apr, dd))))} ${q('lcur').value} (priced once, daily compounding). The loan and collateral finish by themselves then.` : 'Interest is set once for the whole term: loan × (1 + APR/365)^days.'; }
    const w = el('cl-warn'); w.hidden = !(pct > LIMIT); w.textContent = pct > RECORD_MAX ? `LTV ${pct.toFixed(1)}% is above the ${RECORD_MAX}% that can be recorded.` : `LTV is above ${LIMIT}%. The real limit is ${LIMIT}%; you can still record it (up to ${RECORD_MAX}%).`;
  };
  s.el.addEventListener('input', (e) => { const r = e.target.closest('.clcoll'); if (r) rows[+r.dataset.i][e.target.dataset.k] = e.target.value; info(); });
  s.el.addEventListener('change', (e) => { const r = e.target.closest('.clcoll'); if (r && e.target.dataset.k === 'cur') { rows[+r.dataset.i].cur = e.target.value; rows[+r.dataset.i].qty = ''; draw(); } else info(); });
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.term) { fixed = b.dataset.term === 'fixed'; s.el.querySelectorAll('[data-term]').forEach((x) => x.classList.toggle('on', x === b)); info(); }
    else if (b.id === 'cl-add') { const left = have.find((h) => !rows.some((r) => r.cur === h.cur)); if (left) { rows.push({ cur: left.cur, qty: '' }); draw(); } }
    else if (b.dataset.del != null) { rows.splice(+b.dataset.del, 1); draw(); }
    else if (b.dataset.max != null) { const r = rows[+b.dataset.max], h = have.find((x) => x.cur === r.cur); r.qty = String(r8(h ? h.qty : 0)); draw(); }
    else if (b.id === 'cl-go') {
      const arg = { platform: ex, loanCur: q('lcur').value, apr: num(q('apr').value), amount: q('amt').value, collateral: rows, when: q('when').value.trim() || nowStamp(), termDays: fixed ? q('days').value : 0 };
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
    ${textField({ label: `Amount you actually paid (${l.loanCur})`, name: 'pay', inputmode: 'decimal' })}
    <label class="clliq"><input type="checkbox" name="full"> This payment closed the loan</label>
    <div id="cl-curbox">${textField({ label: `Loan balance on the exchange (${l.loanCur}), if it differs`, name: 'cur', inputmode: 'decimal' })}</div>
    <div class="segm" role="group" aria-label="Pay with">${segChoice({ label: 'Collateral', on: true, attr: { 'data-src': 'collateral' } })}${segChoice({ label: `${l.loanCur} in Spot`, on: false, attr: { 'data-src': 'spot' } })}</div>
    <div id="cl-cbox" class="iadj">${selectField({ label: 'Collateral used', name: 'ccur', aria: null, optionsHtml: cols.map((c) => `<option value="${esc(c.cur)}">${esc(c.cur)} · ${exactAmt(r8(c.qty))}</option>`).join('') })}${textField({ label: 'Collateral actually used', name: 'eq', inputmode: 'decimal' })}</div>
    <label class="clliq"><input type="checkbox" name="liq"> Liquidated by the exchange (LTV ${LIQ_LTV}%, penalty fee)</label>
    <div id="cl-pen" hidden>${textField({ label: 'Penalty fee (% of the loan)', name: 'pen', inputmode: 'decimal', value: String(PENALTY_PCT) })}</div>
    <p id="cl-rint" class="hint"></p><p id="cl-racc" class="hint"></p>${whenField('Paid on')}
    <div class="btnrow">${button({ label: 'Pay', kind: 'primary', id: 'cl-pay' })}</div></div>`, { title: 'Repay Crypto Loan' });
  bindWhen(s.el);
  const q = (n) => s.el.querySelector(`[name=${n}]`); let src = 'collateral', fullTouched = false;
  // the app's estimates are only grey hints: what is recorded is what you type from the exchange
  const liq = () => !!q('liq').checked, full = () => !liq() && q('full').checked;
  const args = () => ({ liquidate: liq(), penaltyPct: q('pen').value, current: full() ? q('pay').value : q('cur').value, pay: liq() ? '' : q('pay').value, collCur: q('ccur').value, collUsed: q('eq').value, src });
  const info = () => {
    const at = localMs(q('when').value.trim()) || Date.now(), est = accrued(get(), l, at).owed, paid = q('pay').value.trim();
    if (!fullTouched) q('full').checked = !!paid && num(paid) + 1e-9 >= (q('cur').value.trim() ? num(q('cur').value) : r8(est));
    const p = repayPlan(get(), l, args(), at), coll = src === 'collateral' || liq();
    q('pay').placeholder = q('cur').placeholder = String(r8(est)); q('eq').placeholder = String(r8(p.eq));
    q('eq').closest('label').firstElementChild.textContent = `${p.collCur} actually used from the collateral`;
    s.el.querySelector('#cl-cbox').hidden = !coll; s.el.querySelector('#cl-pen').hidden = !liq(); s.el.querySelector('#cl-curbox').hidden = full();
    q('pay').closest('label').hidden = liq(); q('full').closest('label').hidden = liq();
    const pen = liq() ? r8(p.current * num(q('pen').value) / 100) : 0;
    s.el.querySelector('#cl-rint').textContent = liq() ? `Liquidation: type the loan balance the exchange took from the collateral. It adds a ${num(q('pen').value)}% penalty of ${exactAmt(pen)} ${l.loanCur}, saved as its own expense. The rest of the collateral returns to Spot.` : !paid ? 'Type what the exchange shows you paid.' : p.full ? `Closes the loan. Interest in total ${exactAmt(r8(Math.max(0, p.paid + p.pay - l.principal)))} ${l.loanCur}; the rest of the collateral returns to Spot.` : `${exactAmt(r8(p.left))} ${l.loanCur} left to pay after this.`;
    const typed = full() ? paid : q('cur').value.trim();
    s.el.querySelector('#cl-racc').textContent = typed && Math.abs(p.err) > 1e-9 ? `App estimate ${exactAmt(r8(p.est))} ${l.loanCur}; your number differs by ${p.err >= 0 ? '+' : ''}${p.err.toFixed(2)}% (accuracy ${accuracyPct(p.est, p.current).toFixed(2)}%). Your number is used.` : `App estimate owed: ${exactAmt(r8(est))} ${l.loanCur}.`;
    s.el.querySelector('#cl-pay').textContent = liq() ? 'Record liquidation' : p.full && paid ? 'Pay and close the loan' : 'Make partial payment';
  };
  // what still has to be typed before this can be saved
  const missing = () => {
    if (liq() && !q('cur').value.trim()) return 'Type the loan balance the exchange liquidated.';
    if (!liq() && !q('pay').value.trim()) return 'Type the amount you actually paid.';
    if ((src === 'collateral' || liq()) && !q('eq').value.trim()) return 'Type how much collateral was actually used.';
    if (liq()) return '';
    const p = repayPlan(get(), l, args(), localMs(q('when').value.trim()) || Date.now());
    if (full()) return p.paid + p.pay + 1e-9 < l.principal ? 'That is less than what you borrowed. Untick “closed the loan” if some is still owed.' : '';
    return p.full ? 'This pays all of it. Tick “This payment closed the loan”, or type the balance the exchange still shows.' : '';
  };
  s.el.addEventListener('input', (e) => { if (e.target.name === 'full') fullTouched = true; info(); });
  s.el.addEventListener('change', (e) => { if (e.target.name === 'full') fullTouched = true; info(); });
  s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (!b) return; src = b.dataset.src; s.el.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x === b)); info(); });
  info();
  s.el.querySelector('#cl-pay').addEventListener('click', () => { const need = missing(); if (need) { toast(need); return; } const r = repayLoan(id, { ...args(), when: q('when').value.trim() || nowStamp() }); if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg); rerender(); });
}

// ---- Update from the exchange: real balance or interest, and the APR if it changed ----
export function openUpdate(id) {
  const db = get(), l = (db.settings.cryptoLoans || []).find((x) => x.id === id); if (!l || l.status !== 'open') return;
  let a = accrued(db, l); const P = l.principal;
  const s = sheet(`<div class="clf"><p class="hint">The app's numbers are estimates: the exchange rounds its own way and the APR can change. Type what the exchange shows and the estimate restarts from it. The gap is saved as the error %.</p>
    <p class="hint" id="cl-uest"></p>
    <div class="iadj">${textField({ label: `Loan balance (${l.loanCur})`, name: 'bal', inputmode: 'decimal', placeholder: String(r8(a.owed)) })}${textField({ label: `Interest so far (${l.loanCur})`, name: 'int', inputmode: 'decimal', placeholder: String(r8(a.interest)) })}</div>
    ${textField({ label: 'APR now (%)', name: 'apr', inputmode: 'decimal', value: String(+l.apr) })}
    <p id="cl-uacc" class="hint"></p>${whenField('As of')}
    <div class="btnrow">${button({ label: 'Save', kind: 'primary', id: 'cl-usave' })}</div></div>`, { title: 'Update from exchange' });
  bindWhen(s.el);
  const q = (n) => s.el.querySelector(`[name=${n}]`);
  const estimate = () => {   // what the app thinks was owed on the "As of" date
    a = accrued(get(), l, localMs(q('when').value.trim()) || Date.now());
    s.el.querySelector('#cl-uest').innerHTML = `App estimate at that time: <b>${exactAmt(r8(a.owed))} ${esc(l.loanCur)}</b> (interest ${exactAmt(r8(a.interest))}).`;
    q('bal').placeholder = String(r8(a.owed)); q('int').placeholder = String(r8(a.interest));
  };
  estimate();
  s.el.addEventListener('input', (e) => {   // balance and interest are the same fact: balance = borrowed + interest - paid so far
    if (e.target.name === 'when') estimate();
    if (e.target.name === 'bal') q('int').value = e.target.value === '' ? '' : String(r8(num(e.target.value) + a.paid - P));
    if (e.target.name === 'int') q('bal').value = e.target.value === '' ? '' : String(r8(P + num(e.target.value) - a.paid));
    const b = q('bal').value === '' ? NaN : num(q('bal').value); s.el.querySelector('#cl-uacc').textContent = Number.isFinite(b) ? `Error ${errPct(a.owed, b) >= 0 ? '+' : ''}${errPct(a.owed, b).toFixed(2)}% · accuracy ${accuracyPct(a.owed, b).toFixed(2)}%` : '';
  });
  s.el.querySelector('#cl-usave').addEventListener('click', () => { const r = updateFromExchange(id, { balance: q('bal').value, interest: q('int').value, apr: q('apr').value, when: q('when').value.trim() || nowStamp() }); if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg, { ms: 6000 }); rerender(); });
}

// ---- finished loan: correct the final numbers to what the exchange really charged ----
export function openFinal(id) {
  const l = (get().settings.cryptoLoans || []).find((x) => x.id === id); if (!l || l.status !== 'closed') return;
  const p = l.paid || {}, pen = (l.penalty && +l.penalty.amt) || 0, showPen = !!l.liquidated || pen > 0;
  const s = sheet(`<div class="clf"><p class="hint">${l.auto ? `This ${l.platform} ${l.loanCur} loan finished by itself${l.short ? ` but the collateral fell short by ${exactAmt(r8(l.short))} ${l.loanCur}` : ''}.` : 'This loan is finished.'} The app's numbers are estimates; type what the exchange really charged (in ${l.loanCur}) and the expenses are updated.</p>
    <p class="hint">Borrowed ${exactAmt(r8(l.principal))} ${esc(l.loanCur)} · app interest ${exactAmt(r8(+p.interest || 0))}${showPen ? ` · penalty ${exactAmt(r8(pen))}` : ''}</p>
    ${textField({ label: `Final interest (${l.loanCur})`, name: 'fint', inputmode: 'decimal', value: String(r8(+p.interest || 0)) })}
    ${showPen ? textField({ label: `Penalty fee (${l.loanCur})`, name: 'fpen', inputmode: 'decimal', value: String(r8(pen)) }) : ''}
    <p id="cl-facc" class="hint"></p>
    <div class="btnrow">${button({ label: 'Save final values', kind: 'primary', id: 'cl-fsave' })}${l.auto && !l.reviewed ? button({ label: 'Looks right', kind: 'ghost', id: 'cl-fok' }) : ''}</div></div>`, { title: 'Final values' });
  const q = (n) => s.el.querySelector(`[name=${n}]`), est = +p.interest || 0;
  s.el.addEventListener('input', () => { const v = num(q('fint').value); s.el.querySelector('#cl-facc').textContent = est > 0 ? `Error ${errPct(est, v) >= 0 ? '+' : ''}${errPct(est, v).toFixed(2)}% · accuracy ${accuracyPct(est, v).toFixed(2)}%` : ''; });
  s.el.querySelector('#cl-fsave').addEventListener('click', () => { const r = editFinished(id, { interest: q('fint').value, penalty: showPen ? q('fpen').value : null }); if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg); rerender(); });
  const ok = s.el.querySelector('#cl-fok'); if (ok) ok.addEventListener('click', () => { markReviewed(id); s.close(); rerender(); });
}

// ---- Add Collateral / Additional Loan: more or less collateral, or borrow more, at a date and time you choose ----
const ADJ_LABEL = { 'coll+': 'Add collateral', 'coll-': 'Take back collateral', borrow: 'Borrow more' };
export function openAdjust(id, kind0 = 'coll+') {
  const db0 = get(), l = (db0.settings.cryptoLoans || []).find((x) => x.id === id); if (!l || l.status !== 'open') return;
  let kind = kind0;
  const s = sheet(`<div class="clf"><p class="hint">Change this loan from a date and time you choose. The balance and the interest are worked out again from that moment: more borrowing adds to what was owed then and interest runs on the new amount; collateral changes the LTV.</p>
    <div class="segm segwrap" role="group" aria-label="What to change">${Object.entries(ADJ_LABEL).map(([k, v]) => segChoice({ label: v, on: k === kind, attr: { 'data-kind': k } })).join('')}${segChoice({ label: 'Partial pay', on: false, attr: { 'data-kind': 'pay' } })}</div>
    <div id="cl-acoin">${selectField({ label: 'Collateral coin', name: 'acur', aria: null, optionsHtml: '' })}</div>
    ${textField({ label: 'Amount', name: 'aamt', inputmode: 'decimal', placeholder: '0' })}
    ${whenField('Date and time')}
    <div class="clsum"><p id="cl-asum" class="hint"></p><div id="cl-altv"></div><p id="cl-awarn" class="clwarn" role="alert" hidden></p></div>
    <div class="btnrow">${button({ label: 'Save change', kind: 'primary', id: 'cl-asave' })}</div></div>`, { title: 'Add Collateral / Additional Loan' });
  bindWhen(s.el);
  const q = (n) => s.el.querySelector(`[name=${n}]`), el = (i) => s.el.querySelector('#' + i);
  const coins = () => kind === 'coll+' ? collateralChoices(get(), l.platform).map((c) => ({ cur: c.cur, qty: c.qty })) : l.collateral;
  const draw = () => {
    const borrow = kind === 'borrow', sel = q('acur');
    el('cl-acoin').hidden = borrow; q('aamt').closest('label').firstElementChild.textContent = borrow ? `Extra amount to borrow (${l.loanCur})` : 'Collateral amount';
    sel.innerHTML = coins().map((c) => `<option value="${esc(c.cur)}">${esc(c.cur)} · ${exactAmt(r8(c.qty))} ${kind === 'coll+' ? 'in Spot' : 'locked'}</option>`).join('');
    s.el.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('on', x.dataset.kind === kind));
    info();
  };
  const info = () => {
    const db = get(), amt = num(q('aamt').value), at = q('when').value.trim() || nowStamp(), o = { kind, cur: q('acur').value, qty: amt, amount: amt, when: at };
    const p = adjustPlan(db, l, o, localMs(at) || Date.now());
    el('cl-asum').textContent = `Owed at that time ${exactAmt(r8(p.owedNow))} ${l.loanCur}${kind === 'borrow' && amt > 0 ? ` → ${exactAmt(r8(p.after))} after borrowing` : ''} · collateral worth ${MONEY(p.collHome)}`;
    el('cl-altv').innerHTML = p.collHome > 0 ? chip(p.ltv) : '';
    const w = el('cl-awarn'); w.hidden = !(p.ltv > LIMIT); w.textContent = p.ltv > RECORD_MAX ? `LTV ${p.ltv.toFixed(1)}% is above the ${RECORD_MAX}% that can be recorded.` : `LTV is above ${LIMIT}%. The real limit is ${LIMIT}%; you can still record it.`;
  };
  s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (!b) return; if (b.dataset.kind === 'pay') { s.close(); openRepay(id); return; } kind = b.dataset.kind; q('aamt').value = ''; draw(); });
  s.el.addEventListener('input', info); s.el.addEventListener('change', info);
  el('cl-asave').addEventListener('click', () => {
    const amt = q('aamt').value, r = adjustLoan(id, { kind, cur: q('acur').value, qty: amt, amount: amt, when: q('when').value.trim() || nowStamp() });
    if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg, { ms: 6000 }); rerender();
  });
  draw();
}
ACT['cl-adjust'] = (el) => { closeLoans(); openAdjust(el.dataset.v); };

ACT['cl-open'] = (el) => openLoans(el.dataset.v);
ACT['cl-update'] = (el) => { closeLoans(); openUpdate(el.dataset.v); };
ACT['cl-new'] = (el) => { closeLoans(); openNewLoan(el.dataset.v); };
ACT['cl-repay'] = (el) => { closeLoans(); openRepay(el.dataset.v); };
ACT['cl-final'] = (el) => { closeLoans(); openFinal(el.dataset.v); };
ACT['cl-finished'] = (el) => openFinal(el.dataset.id);
