// A limit order that was filled in several parts: one trade entry that keeps every fill (quantity, price, fee), works out the
// total quantity, total cost, fees and the weighted average price, and tracks what is still unfilled until the order is done or cancelled.
import { num, r8 } from './basics.js';
import { button, textField } from './components.js';
import { esc } from './ui.js';
import { qtyText } from './core.js';

const r6 = (n) => Math.round(n * 1e6) / 1e6;
const EPS = 1e-9;

// fills: [{ q, p, fee }]; order: { size, unit: 'asset' | 'cash', status?: 'cancelled' }
export function fillStats(fills = [], order = {}) {
  const rows = (fills || []).map((r) => ({ q: num(r.q), p: num(r.p), fee: num(r.fee) })).filter((r) => r.q > 0 && r.p > 0);
  const qty = rows.reduce((s, r) => s + r.q, 0), total = r6(rows.reduce((s, r) => s + r.q * r.p, 0)), fee = r6(rows.reduce((s, r) => s + r.fee, 0));
  const unit = order.unit === 'cash' ? 'cash' : 'asset', size = Math.max(0, num(order.size)), filled = unit === 'cash' ? total : qty;
  const left = size > 0 ? Math.max(0, r6(size - filled)) : 0, remaining = left <= size * 1e-9 + EPS ? 0 : left;
  const status = order.status === 'cancelled' ? 'cancelled' : size > 0 && remaining > 0 ? 'open' : 'filled';
  return { count: rows.length, qty: r6(qty), total, fee, avg: qty > 0 ? total / qty : 0, size, unit, remaining, pct: size > 0 ? Math.min(100, (filled / size) * 100) : 100, status, rows };
}
export const statusWord = (st) => (st.status === 'open' ? 'Open' : st.status === 'cancelled' ? 'Cancelled' : 'Filled');

// the part of the Trade form: a switch, the limit price and order size, one row per fill and a summary.
// The limit price is entered ONCE. Each fill needs only its quantity OR its amount: the other one follows from the price.
export const fillsMarkup = () => `<div class="tr-card tr-fills" id="tr-fills" hidden>
  ${button({ html: '<b>Filled in parts?</b><small>Limit order with several fills: record it once</small><em>Off</em>', kind: 'plain', cls: 'tr-row tr-fillsw', id: 'tr-fillsw', attr: { type: 'button', 'aria-pressed': 'false' } })}
  <div id="tr-fillbody" hidden>
    ${textField({ label: 'Limit price', spanId: 'l-limit', lid: 'f-limit', attr: { 'data-limit': true }, inputmode: 'decimal', placeholder: 'The price you set, the same for every fill' })}
    <div class="two">${textField({ label: 'Total order size', spanId: 'l-osize', lid: 'f-osize', attr: { 'data-osize': true }, inputmode: 'decimal', placeholder: 'What you placed' })}
      <div class="field"><span>In</span><div class="segm" role="group" aria-label="Order size unit">${button({ html: '', kind: 'plain', cls: 'on', attr: { 'data-ounit': 'asset', type: 'button' } })}${button({ html: '', kind: 'plain', attr: { 'data-ounit': 'cash', type: 'button' } })}</div></div></div>
    <div id="tr-fillrows" class="tr-fillrows"></div>
    <div class="tr-fillbtns">${button({ label: '+ Add a fill', kind: 'link', cls: 'tr-addfill', attr: { 'data-addfill': true, type: 'button' } })}${button({ label: 'Fill the rest', kind: 'link', cls: 'tr-addfill', id: 'tr-fillrest', attr: { 'data-fillrest': true, type: 'button' } })}</div>
    <div id="tr-fillsum" class="tr-fillsum" aria-live="polite"></div>
    ${button({ html: 'Cancel the rest of the order', kind: 'plain', cls: 'tr-row tr-cancelrest', id: 'tr-cancelrest', attr: { type: 'button', 'aria-pressed': 'false' } })}
  </div></div>`;


export const exactQty = (n) => String(r8(+n || 0));   // a quantity of coins in full: 0.555556, never rounded to 0.56
const show = (n) => (n > 0 ? String(r8(n)) : '');

// ctx(): { a: asset cur, c: money cur, feeCur, feeMode, feePct } read fresh each time
export function attachFills({ root, ctx, onChange, initial = null }) {
  const $ = (q) => root.querySelector(q);
  // a row keeps what was typed (q or amt, `from` says which) and `own`, a price kept from an older entry that was recorded with different prices
  const S = { on: false, rows: [], size: '', unit: 'asset', cancelled: false, limit: '' };
  const blank = () => ({ q: '', amt: '', from: 'q', fee: '', feeTouched: false, own: 0 });
  // prices are kept as money per 1 coin; the limit box is typed in the quoted direction (ctx().inv), like the price above it
  const limit = () => { const v = num(S.limit); return v > 0 && ctx().inv ? 1 / v : v; };
  const px = (r) => r.own || limit();
  const qOf = (r) => (r.from === 'amt' ? (px(r) > 0 ? r8(num(r.amt) / px(r)) : 0) : num(r.q));
  const amtOf = (r) => (r.from === 'amt' ? num(r.amt) : r8(num(r.q) * px(r)));
  const auto = (r) => { const x = ctx(); if (x.feeMode !== 'pct' || !(num(x.feePct) > 0)) return 0; const q = qOf(r), p = px(r); return q > 0 && p > 0 ? r6(((x.feeCur === x.a ? q : q * p) * num(x.feePct)) / 100) : 0; };
  const eff = () => S.rows.map((r) => ({ q: qOf(r), p: px(r), fee: r.feeTouched && r.fee !== '' ? r.fee : auto(r) }));
  const stats = () => fillStats(eff(), { size: S.size, unit: S.unit, status: S.cancelled ? 'cancelled' : '' });
  const draw = () => {
    const x = ctx(), box = $('#tr-fillrows'), act = document.activeElement;
    $('#tr-fillsw em').textContent = S.on ? 'On' : 'Off'; $('#tr-fillsw').setAttribute('aria-pressed', String(S.on)); $('#tr-fillbody').hidden = !S.on;
    $('#l-limit').textContent = x.a && x.c ? `Limit price (${x.inv ? `${x.a} per ${x.c}` : `${x.c} per ${x.a}`})` : 'Limit price';
    $('[data-ounit=asset]').textContent = x.a || 'Coin'; $('[data-ounit=cash]').textContent = x.c || 'Money';
    root.querySelectorAll('[data-ounit]').forEach((b) => { const on = b.dataset.ounit === S.unit; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (box.children.length !== S.rows.length) {
      box.innerHTML = S.rows.map((r, i) => `<div class="tr-fillrow" data-i="${i}"><b class="tr-fillno">Fill ${i + 1}${r.own && r.own !== limit() ? ` <small>at ${esc(qtyText(+(x.inv ? 1 / r.own : r.own).toPrecision(8)))}</small>` : ''}</b>
        <div class="tr-fillgrid">${textField({ label: `Quantity (${esc(x.a || '')})`, attr: { 'data-fill': 'q' }, inputmode: 'decimal', value: r.from === 'q' ? r.q : '' })}${textField({ label: `Amount (${esc(x.c || '')})`, attr: { 'data-fill': 'amt' }, inputmode: 'decimal', value: r.from === 'amt' ? r.amt : '' })}${textField({ label: `Fee (${esc(x.feeCur || '')})`, attr: { 'data-fill': 'fee' }, inputmode: 'decimal', value: r.feeTouched ? r.fee : '', placeholder: '0' })}</div>
        ${S.rows.length > 1 ? button({ label: 'Remove', kind: 'link', cls: 'tr-fillx', attr: { 'data-rmfill': i, type: 'button' } }) : ''}</div>`).join('');
    }
    box.querySelectorAll('.tr-fillrow').forEach((row, i) => { const r = S.rows[i], q = row.querySelector('[data-fill=q]'), am = row.querySelector('[data-fill=amt]'), fe = row.querySelector('[data-fill=fee]');
      // the field that was not typed in shows what follows from the price
      if (r.from === 'q' && am && am !== act) am.value = num(r.q) > 0 && px(r) > 0 ? show(amtOf(r)) : '';
      if (r.from === 'amt' && q && q !== act) q.value = num(r.amt) > 0 && px(r) > 0 ? show(qOf(r)) : '';
      if (fe && !r.feeTouched) { const a = auto(r); fe.placeholder = a > 0 ? String(a) : '0'; } });
    const st = stats(), cur = x.c || '', coin = x.a || '', noPrice = !(limit() > 0) && S.rows.some((r) => !r.own && (num(r.q) > 0 || num(r.amt) > 0));
    $('#tr-fillsum').innerHTML = st.count ? `<ul class="calfacts tradefacts">
      <li><span>Fills</span><b class="kv">${st.count}</b></li>
      <li><span>Filled quantity</span><b class="kv">${esc(exactQty(st.qty))} ${esc(coin)}</b></li>
      <li><span>Total executed</span><b class="kv">${esc(qtyText(st.total))} ${esc(cur)}</b></li>
      <li><span>Average price</span><b class="kv">${esc(qtyText(+(x.inv && st.avg > 0 ? 1 / st.avg : st.avg).toPrecision(8)))} ${esc(x.inv ? `${coin} per ${cur}` : cur)}</b></li>
      <li><span>Fees</span><b class="kv">${esc(qtyText(st.fee))} ${esc(x.feeCur || cur)}</b></li>
      ${st.size > 0 ? `<li><span>Still unfilled</span><b class="kv">${st.status === 'cancelled' ? 'Cancelled' : `${esc(S.unit === 'cash' ? qtyText(st.remaining) : exactQty(st.remaining))} ${esc(S.unit === 'cash' ? cur : coin)}`}<small>${st.status === 'cancelled' ? `${esc(S.unit === 'cash' ? qtyText(st.remaining) : exactQty(st.remaining))} ${esc(S.unit === 'cash' ? cur : coin)} was not filled · ` : ''}${st.pct.toFixed(st.pct < 10 ? 1 : 0)}% filled · ${statusWord(st)}</small></b></li>` : ''}</ul>` : `<p class="hint">${noPrice ? 'Enter the limit price first: each fill then needs only its quantity or its amount.' : 'Enter the limit price once, then each fill only needs its quantity or its amount. The other one, the totals and the average price follow.'}</p>`;
    $('#tr-fillrest').hidden = !(st.size > 0 && st.remaining > 0 && !S.cancelled);
    const cr = $('#tr-cancelrest'); cr.hidden = !(st.size > 0 && (st.remaining > 0 || S.cancelled)); cr.setAttribute('aria-pressed', String(S.cancelled)); cr.innerHTML = S.cancelled ? 'The rest of the order is cancelled <em>Undo</em>' : 'Cancel the rest of the order <em>Cancel</em>';
  };
  const redo = () => { $('#tr-fillrows').innerHTML = ''; };
  const change = () => { draw(); onChange && onChange(S.on ? stats() : null); };
  root.addEventListener('click', (e) => {
    if (e.target.closest('#tr-fillsw')) { S.on = !S.on; if (S.on && !S.rows.length) S.rows.push(blank()); redo(); change(); return; }
    const u = e.target.closest('[data-ounit]'); if (u) { S.unit = u.dataset.ounit; change(); return; }
    if (e.target.closest('[data-fillrest]')) { const st = stats(); if (!(st.remaining > 0)) return; const last = S.rows[S.rows.length - 1]; if (last && !(qOf(last) > 0)) S.rows.pop(); const r = blank(); if (S.unit === 'cash') { r.from = 'amt'; r.amt = String(st.remaining); } else r.q = String(st.remaining); S.rows.push(r); redo(); change(); return; }
    if (e.target.closest('[data-addfill]')) { S.rows.push(blank()); redo(); change(); const l = root.querySelectorAll('.tr-fillrow'); const q = l[l.length - 1] && l[l.length - 1].querySelector('[data-fill=q]'); if (q) q.focus(); return; }
    const rm = e.target.closest('[data-rmfill]'); if (rm) { S.rows.splice(+rm.dataset.rmfill, 1); redo(); change(); return; }
    if (e.target.closest('#tr-cancelrest')) { S.cancelled = !S.cancelled; change(); }
  });
  root.addEventListener('input', (e) => {
    const t = e.target; if (!t.dataset) return;
    if (t.dataset.osize !== undefined) { S.size = t.value; change(); return; }
    if (t.dataset.limit !== undefined) { S.limit = t.value; change(); return; }
    if (!t.dataset.fill) return; const row = t.closest('.tr-fillrow'), r = S.rows[+row.dataset.i]; if (!r) return;
    const k = t.dataset.fill;
    if (k === 'fee') { r.fee = t.value; r.feeTouched = t.value !== ''; } else { r.from = k; r[k] = t.value; r.own = 0; }
    change();
  });
  if (initial) {
    S.on = true; const fl = initial.fills || [], ps = fl.map((r) => r.p).filter((v) => v > 0), o = initial.order || {};
    const at = o.limit || ps[0] || 0; S.limit = at ? String(+(ctx().inv ? 1 / at : at).toPrecision(10)) : '';
    S.rows = fl.map((r) => ({ q: String(r.q), amt: '', from: 'q', fee: r.fee ? String(r.fee) : '', feeTouched: r.fee > 0, own: r.p > 0 && Math.abs(r.p - limit()) > 1e-9 * r.p ? r.p : 0 }));
    if (!S.rows.length || initial.addBlank) S.rows.push(blank());
    S.size = o.size ? String(o.size) : ''; S.unit = o.unit === 'cash' ? 'cash' : 'asset'; S.cancelled = o.status === 'cancelled';
    const os = $('[data-osize]'), li = $('[data-limit]'); if (os) os.value = S.size; if (li) li.value = S.limit;
  }
  draw();
  return { get on() { return S.on; }, stats, order: () => ({ size: num(S.size), unit: S.unit, status: stats().status, ...(limit() > 0 ? { limit: limit() } : {}) }), fills: () => eff().filter((r) => num(r.q) > 0 && num(r.p) > 0).map((r) => ({ q: num(r.q), p: num(r.p), fee: num(r.fee) })), refresh: draw, set visible(v) { $('#tr-fills').hidden = !v; } };
}
