// Crypto Loan screens: the section at the top of an exchange's Overview, the "New loan" sheet and the "Repay" sheet. The maths and the entries are in cryptoloan.js.
import { get, HOME, nowStamp, homeFx, exactAmt, qtyR, fmt } from './core.js';
import { ACT, sheet, esc, toast } from './ui.js';
import { button, selectField, textField } from './components.js';
import { LIMIT, RECORD_MAX, loansFor, loanCoins, collateralChoices, accrued, check, startLoan, repayPlan, repayLoan, ltvPct, collValue } from './cryptoloan.js';

const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const r8 = (n) => Math.round(n * 1e8) / 1e8;
const rerender = () => window.dispatchEvent(new Event('sukli-render'));
let MONEY = (v) => fmt(v, HOME);   // the Investments currency formatter, handed over by the Overview
const chip = (pct) => `<span class="ltvchip${pct > LIMIT ? ' bad' : ''}" title="Loan-to-Value: the loan compared with the collateral">LTV ${pct.toFixed(1)}%</span>`;

// ---- the section shown in Overview ----
export function loanSection(db, ex, money) {
  MONEY = money || MONEY;
  const open = loansFor(db, ex, 'open'), closed = loansFor(db, ex, 'closed');
  const card = (l) => { const a = accrued(db, l); return `<div class="clrow${a.ltv > LIMIT ? ' bad' : ''}" data-loan="${esc(l.id)}">
    <span class="rmain"><strong>${exactAmt(r8(l.principal))} ${esc(l.loanCur)}</strong><small>${l.collateral.map((c) => `${exactAmt(r8(c.qty))} ${esc(c.cur)}`).join(' + ')} · ${+l.apr}% APR · ${a.t} h</small>
      <small class="cl-int">Interest so far ${a.ints.map((i) => `${exactAmt(r8(i.units))} ${esc(i.cur)}`).join(' + ')}</small></span>
    <span class="ramt">${chip(a.ltv)}${button({ label: 'Repay', kind: 'secondary', size: 'sm', act: 'cl-repay', v: l.id })}</span></div>
    ${a.ltv > LIMIT ? `<p class="clwarn" role="alert">LTV is above ${LIMIT}%. The exchange may ask for more collateral or close the loan.</p>` : ''}`; };
  const done = (l) => `<div class="clrow done"><span class="rmain"><strong>${exactAmt(r8(l.principal))} ${esc(l.loanCur)}</strong><small>${esc((l.start || '').slice(0, 10))} to ${esc((l.end || '').slice(0, 10))} · interest ${((l.paid && l.paid.interest) || []).map((i) => `${exactAmt(r8(i.units))} ${esc(i.cur)}`).join(' + ') || '0'}</small></span><span class="ramt muted">Closed</span></div>`;
  return `<div class="cloan" data-ex="${esc(ex)}"><div class="clhead"><b>Crypto Loan</b>${button({ label: 'New loan', kind: 'primary', size: 'sm', act: 'cl-new', v: ex })}</div>
    ${open.length ? open.map(card).join('') : '<p class="hint">No open loan. Lock coins as collateral and borrow another coin.</p>'}
    ${closed.length ? `<details class="clclosed"><summary>Closed loans (${closed.length})</summary>${closed.map(done).join('')}</details>` : ''}</div>`;
}

// ---- New loan ----
export function openNewLoan(ex) {
  const db0 = get(), coins = loanCoins(db0, ex), have = collateralChoices(db0, ex);
  if (!have.length) { toast(`${ex} has no coin in Spot to use as collateral. Buy or move some into Spot first.`); return; }
  let rows = [{ cur: have[0].cur, qty: '' }];
  const s = sheet(`<div id="clf" class="clf"><p class="hint">Inside <b>${esc(ex)}</b>. You do not need to own the coin you borrow. Interest is charged every hour, compounding, in the collateral's own coin.</p>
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

// ---- Repay ----
export function openRepay(id) {
  const db = get(), l = (db.settings.cryptoLoans || []).find((x) => x.id === id); if (!l || l.status !== 'open') return;
  const a = accrued(db, l);
  const s = sheet(`<div class="clf"><p class="hint">Collateral ${l.collateral.map((c) => `${exactAmt(r8(c.qty))} ${esc(c.cur)}`).join(' + ')} comes back to Spot. The interest is taken from it, in the same coin, and saved as an expense.</p>
    ${textField({ label: `Current Loan (${l.loanCur}): the loan plus the interest so far`, name: 'cur', inputmode: 'decimal', value: String(r8(a.owed)) })}
    ${textField({ label: `Loaned Asset (Equivalent) (${l.loanCur}): the borrowed part`, name: 'lo', inputmode: 'decimal', value: String(r8(l.principal)) })}
    <p id="cl-rint" class="hint"></p>${textField({ label: 'Paid on (your clock)', name: 'when', value: nowStamp() })}
    <div class="btnrow">${button({ label: 'Repay and release collateral', kind: 'primary', id: 'cl-pay' })}</div></div>`, { title: 'Repay Crypto Loan' });
  const q = (n) => s.el.querySelector(`[name=${n}]`);
  const info = () => { const p = repayPlan(get(), l, { current: q('cur').value, loaned: q('lo').value }); s.el.querySelector('#cl-rint').textContent = `Interest ${p.ints.map((i) => `${exactAmt(r8(i.units))} ${i.cur}`).join(' + ')} · ${a.t} hour${a.t === 1 ? '' : 's'}`; };
  s.el.addEventListener('input', info); info();
  s.el.querySelector('#cl-pay').addEventListener('click', () => { const r = repayLoan(id, { current: q('cur').value, loaned: q('lo').value, when: q('when').value.trim() || nowStamp() }); if (!r.ok) { toast(r.msg); return; } s.close(); toast(r.msg); rerender(); });
}

ACT['cl-new'] = (el) => openNewLoan(el.dataset.v);
ACT['cl-repay'] = (el) => openRepay(el.dataset.v);
