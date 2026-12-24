// The screens for a purchase's cashback: when it is credited, and moving between the purchase and its income.
import { get, commit, stamp, fmt, nowStamp } from './core.js';
import { esc, ic, ACT, sheet, toast } from './ui.js';
import { button, seg, textField } from './components.js';
import { openDatePicker } from './datepicker.js';
import { openEntryView } from './entryview.js';
import { CB_BASIS, cbInfo, cbIncomeOf, cbParentOf, cbDefaultDay, pendingCashback, cbAmountOf } from './cashback.js';

export const cbDay = (s) => { const d = new Date(`${String(s).slice(0, 10)}T12:00:00`); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
const today = () => nowStamp().slice(0, 10);

// what a list row or a summary line says about one cashback
export function cbStatusText(info) {
  if (info.status === 'cancelled') return 'cancelled';
  if (info.status === 'pending') return info.expected ? `pending, expected ${cbDay(info.expected)}` : 'pending';
  return info.basis === 'now' ? 'credited with the purchase' : `credited ${cbDay(info.at)}`;
}
// the controls for "when is it credited?", shared by the entry form and the cashback window. st = { basis, status, day, time, expect }
export function whenHtml(st, info) {
  const basis = st.basis || 'now', status = basis === 'now' && st.status !== 'cancelled' ? 'credited' : st.status || 'pending';
  const chips = CB_BASIS.map(([v, l]) => button({ label: l, kind: 'chip', on: basis === v, pressed: basis === v, e: 'cb-basis', attr: { 'data-v': v } })).join('');
  const note = basis === 'posted' ? (info.postedSet ? `Posts ${cbDay(info.posted)}.` : 'No posted date is set, so the purchase date is used.')
    : basis === 'soa' ? (info.soa ? `The statement is dated ${cbDay(info.soa)}.` : 'Set the statement day on this card to get the date.') : '';
  const dateRow = (label, value, e) => `<div class="field"><span>${label}</span>${button({ html: `${value ? esc(cbDay(value)) : 'Choose a date'}${ic('calendar')}`, kind: 'plain', cls: 'whenbtn', e })}</div>`;
  const state = basis === 'now' ? '' : seg({ options: [{ label: 'Pending', value: 'pending' }, { label: 'Credited', value: 'credited' }], value: status === 'credited' ? 'credited' : 'pending', act: null, e: 'cb-status', aria: 'Credited yet?', t1: true });
  const detail = basis === 'now' ? '' : status === 'credited'
    ? `<div class="two">${dateRow('Credited on', st.day, 'cb-day')}${textField({ label: 'Time (optional)', id: 'f-cbt', type: 'time', value: st.time || '' })}</div>`
    : basis === 'date' ? dateRow('Expected on (optional)', st.expect, 'cb-expect') : '';
  return `<div class="field"><span>When is it credited?</span><div class="chips">${chips}</div></div>${note ? `<p class="hint">${note}</p>` : ''}${state}${detail}`;
}
// apply one tap on those controls to st; true when the controls need drawing again
export function whenTap(st, b, info, redraw) {
  const e = b.dataset.e;
  if (e === 'cb-basis') { st.basis = b.dataset.v; st.status = st.basis === 'now' ? 'credited' : 'pending'; return true; }
  if (e === 'cb-status') { st.status = b.dataset.v; if (st.status === 'credited' && !st.day) st.day = cbDefaultDay(info); return true; }
  if (e === 'cb-day' || e === 'cb-expect') {
    const k = e === 'cb-day' ? 'day' : 'expect';
    openDatePicker(`${st[k] || cbDefaultDay(info)} 12:00:00`, (v) => { const d = v.slice(0, 10); if (k === 'day' && d > today()) { toast('That day has not come yet. Leave it as pending.'); st.day = today(); } else st[k] = d; redraw(); }, { time: false, title: k === 'day' ? 'Credited On' : 'Expected On' });
  }
  return false;
}
// form state -> what is kept on the purchase
export function cbTerms(st, id, amount) {
  const basis = st.basis || 'now', status = st.status === 'cancelled' ? 'cancelled' : basis === 'now' ? 'credited' : st.status || 'pending';
  const out = { mode: st.mode, v: +st.v || 0, id, basis, status };
  if (basis !== 'now' && status === 'credited') { out.on = st.day || today(); if (st.time) out.time = st.time; }
  if (basis === 'date' && st.expect) out.expect = st.expect;
  if (+st.got > 0 && (st.gotFor == null || st.gotFor === amount)) { out.got = +st.got; out.gotFor = amount; }
  return out;
}
export const cbState = (c) => ({ mode: c.mode || 'fixed', v: String(c.v ?? ''), basis: c.basis || 'now', status: c.status || 'credited', day: c.on || '', time: c.time || '', expect: c.expect || '', got: c.got || '', gotFor: c.gotFor });

// the facts shown beside either side of the link
export function cbRows(db, p) {
  const info = cbInfo(db, p, cbIncomeOf(db, p)); if (!info) return [];
  const rows = [['Purchase date', cbDay(info.bought)]];
  if (info.card) rows.push(['Posted date', info.postedSet ? cbDay(info.posted) : 'Not set'], ['Statement date (SOA)', info.soa ? cbDay(info.soa) : 'No statement day set']);
  rows.push(['Cashback', fmt(info.amount, p.cur)]);
  if (info.status === 'credited') rows.push(['Credited on', `${cbDay(info.at)}${info.time ? ` · ${info.time}` : ''}`]);
  else rows.push(['Status', info.status === 'cancelled' ? 'Cancelled, no income' : info.expected ? `Pending, expected ${cbDay(info.expected)}` : 'Pending']);
  return rows;
}
const facts = (rows) => `<ul class="calfacts">${rows.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join('')}</ul>`;
export function cbBox(db, t) {
  const parent = cbParentOf(db, t);
  if (parent) return `<h4>From a Purchase</h4>${facts([['Purchase', `${parent.name || 'Purchase'} · ${fmt(parent.amount, parent.cur)}`], ...(parent.cashback && typeof parent.cashback === 'object' ? cbRows(db, parent) : [['Purchase date', cbDay(parent.date)]])])}<div class="btnrow tight">${button({ label: 'Open Purchase', kind: 'ghost', size: 'sm', act: 'cb-go', attr: { 'data-id': parent.id } })}</div>`;
  if (t.kind !== 'expense' || !t.cashback || typeof t.cashback !== 'object') return '';
  const inc = cbIncomeOf(db, t);
  return `<h4>Cashback</h4>${facts(cbRows(db, t))}<div class="btnrow tight">${button({ label: t.cashback.status === 'pending' ? 'Mark as Credited' : 'Change Cashback', kind: 'ghost', size: 'sm', act: 'cb-sheet', attr: { 'data-id': t.id, ...(t.cashback.status === 'pending' ? { 'data-mark': '1' } : {}) } })}${inc ? button({ label: 'Open Cashback Entry', kind: 'ghost', size: 'sm', act: 'cb-go', attr: { 'data-id': inc.id } }) : ''}</div>`;
}
// waiting cashback of one account, on its page
export function cbPendingCard(db, acct) {
  const list = pendingCashback(db, acct).sort((a, b) => String(a.date).localeCompare(String(b.date))); if (!list.length) return '';
  const cur = list[0].cur, total = list.reduce((q, p) => q + cbAmountOf(p), 0);
  return `<h3>Pending Cashback <small class="muted">${fmt(total, cur)} not yet counted</small></h3><div class="rows plain">${list.map((p) => { const i = cbInfo(db, p); return button({ html: `<span class="rmain"><strong>${esc(p.name || 'Purchase')}</strong><small>Bought ${esc(cbDay(p.date))}${i.expected ? ` · expected ${esc(cbDay(i.expected))}` : ''}</small></span><span class="ramt"><b>${fmt(i.amount, p.cur)}</b></span>`, kind: 'plain', cls: 'row', act: 'cb-sheet', attr: { 'data-id': p.id, 'data-mark': '1' } }); }).join('')}</div>`;
}

export function openCashback(purchaseId, { mark = false } = {}) {
  const p0 = get().txs.find((t) => t.id === purchaseId && !t.deleted); if (!p0 || !p0.cashback || typeof p0.cashback !== 'object') return false;
  const st = cbState(p0.cashback);
  if (mark) { if (st.basis === 'now') st.basis = 'date'; st.status = 'credited'; st.day = st.day || cbDefaultDay(cbInfo(get(), p0)); }
  const s = sheet('<div id="cbs"></div>', { title: 'Cashback', wide: true }), root = s.el.querySelector('#cbs');
  const draw = () => {
    const db = get(), p = db.txs.find((t) => t.id === purchaseId), info = cbInfo(db, p), inc = cbIncomeOf(db, p);
    root.innerHTML = `${facts([['Purchase', `${p.name || 'Purchase'} · ${fmt(p.amount, p.cur)}`], ...cbRows(db, p)])}
      <div class="btnrow tight">${button({ label: 'Open Purchase', kind: 'ghost', size: 'sm', act: 'cb-go', attr: { 'data-id': p.id } })}${inc ? button({ label: 'Open Cashback Entry', kind: 'ghost', size: 'sm', act: 'cb-go', attr: { 'data-id': inc.id } }) : ''}</div>
      ${whenHtml(st, info)}
      ${textField({ label: 'Amount actually credited (optional)', id: 'f-cbgot', inputmode: 'decimal', placeholder: String(cbAmountOf({ ...p, cashback: { ...p.cashback, got: 0 } })), value: String(st.got) })}
      <div class="btnrow">${button({ label: st.status === 'cancelled' ? 'Not Cancelled' : 'Cancelled by the Bank', kind: 'danger-ghost', e: 'cb-cancel' })}${button({ label: 'Save', kind: 'primary', e: 'cb-save' })}</div>`;
  };
  draw();
  root.addEventListener('input', (e) => { if (e.target.id === 'f-cbt') st.time = e.target.value; else if (e.target.id === 'f-cbgot') { st.got = e.target.value.replace(/,/g, ''); st.gotFor = null; } });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    if (b.dataset.e === 'cb-cancel') { st.status = st.status === 'cancelled' ? (st.basis === 'now' ? 'credited' : 'pending') : 'cancelled'; draw(); return; }
    if (b.dataset.e === 'cb-save') {
      commit((d) => { const p = d.txs.find((t) => t.id === purchaseId); if (p) { p.cashback = cbTerms(st, p.cashback.id, p.amount); stamp(p); } });
      s.close(); toast(st.status === 'pending' ? 'Cashback is pending. It is not counted yet.' : st.status === 'cancelled' ? 'Cashback cancelled.' : 'Cashback saved.'); return;
    }
    if (whenTap(st, b, cbInfo(get(), get().txs.find((t) => t.id === purchaseId)), draw)) draw();
  });
  return true;
}
ACT['cb-sheet'] = (el) => openCashback(el.dataset.id, { mark: el.dataset.mark === '1' });
ACT['cb-go'] = (el) => openEntryView(el.dataset.id);
