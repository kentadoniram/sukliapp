// A limit order that was filled in several parts: one trade entry that keeps every fill (quantity, price, fee), works out the
// total quantity, total cost, fees and the weighted average price, and tracks what is still unfilled until the order is done or cancelled.
import { num } from './basics.js';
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

// the part of the Trade form: a switch, the order size, one row per fill and a summary
export const fillsMarkup = () => `<div class="tr-card tr-fills" id="tr-fills" hidden>
  ${button({ html: '<b>Filled in parts?</b><small>Limit order with several fills: record it once</small><em>Off</em>', kind: 'plain', cls: 'tr-row tr-fillsw', id: 'tr-fillsw', attr: { type: 'button', 'aria-pressed': 'false' } })}
  <div id="tr-fillbody" hidden>
    <div class="two">${textField({ label: 'Order size (optional)', spanId: 'l-osize', lid: 'f-osize', attr: { 'data-osize': true }, inputmode: 'decimal', placeholder: 'What you placed' })}
      <div class="field"><span>In</span><div class="segm" role="group" aria-label="Order size unit">${button({ html: '', kind: 'plain', cls: 'on', attr: { 'data-ounit': 'asset', type: 'button' } })}${button({ html: '', kind: 'plain', attr: { 'data-ounit': 'cash', type: 'button' } })}</div></div></div>
    <div id="tr-fillrows" class="tr-fillrows"></div>
    <div class="tr-fillbtns">${button({ label: '+ Add a fill', kind: 'link', cls: 'tr-addfill', attr: { 'data-addfill': true, type: 'button' } })}${button({ label: 'Fill the rest', kind: 'link', cls: 'tr-addfill', id: 'tr-fillrest', attr: { 'data-fillrest': true, type: 'button' } })}</div>
    <div id="tr-fillsum" class="tr-fillsum" aria-live="polite"></div>
    ${button({ html: 'Cancel the rest of the order', kind: 'plain', cls: 'tr-row tr-cancelrest', id: 'tr-cancelrest', attr: { type: 'button', 'aria-pressed': 'false' } })}
  </div></div>`;

// ctx(): { a: asset cur, c: money cur, feeCur, feeMode, feePct } read fresh each time
export function attachFills({ root, ctx, onChange, initial = null }) {
  const $ = (q) => root.querySelector(q);
  const S = { on: false, rows: [], size: '', unit: 'asset', cancelled: false };
  const blank = () => ({ q: '', p: S.rows.length ? S.rows[S.rows.length - 1].p : '', fee: '', feeTouched: false });   // a limit order fills at its limit price, so the next fill starts from the last price
  const auto = (r) => { const x = ctx(); if (x.feeMode !== 'pct' || !(num(x.feePct) > 0)) return 0; const q = num(r.q), p = num(r.p); return q > 0 && p > 0 ? r6(((x.feeCur === x.a ? q : q * p) * num(x.feePct)) / 100) : 0; };
  const eff = () => S.rows.map((r) => ({ q: r.q, p: r.p, fee: r.feeTouched && r.fee !== '' ? r.fee : auto(r) }));
  const stats = () => fillStats(eff(), { size: S.size, unit: S.unit, status: S.cancelled ? 'cancelled' : '' });
  const draw = () => {
    const x = ctx(), box = $('#tr-fillrows');
    $('#tr-fillsw em').textContent = S.on ? 'On' : 'Off'; $('#tr-fillsw').setAttribute('aria-pressed', String(S.on)); $('#tr-fillbody').hidden = !S.on;
    $('[data-ounit=asset]').textContent = x.a || 'Coin'; $('[data-ounit=cash]').textContent = x.c || 'Money';
    root.querySelectorAll('[data-ounit]').forEach((b) => { const on = b.dataset.ounit === S.unit; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (box.children.length !== S.rows.length) {
      box.innerHTML = S.rows.map((r, i) => `<div class="tr-fillrow" data-i="${i}"><b class="tr-fillno">Fill ${i + 1}</b>
        <div class="tr-fillgrid">${textField({ label: `Quantity (${esc(x.a || '')})`, attr: { 'data-fill': 'q' }, inputmode: 'decimal', value: r.q })}${textField({ label: `Price (${esc(x.c || '')})`, attr: { 'data-fill': 'p' }, inputmode: 'decimal', value: r.p })}${textField({ label: `Fee (${esc(x.feeCur || '')})`, attr: { 'data-fill': 'fee' }, inputmode: 'decimal', value: r.feeTouched ? r.fee : '', placeholder: '0' })}</div>
        ${S.rows.length > 1 ? button({ label: 'Remove', kind: 'link', cls: 'tr-fillx', attr: { 'data-rmfill': i, type: 'button' } }) : ''}</div>`).join('');
    }
    box.querySelectorAll('.tr-fillrow').forEach((row, i) => { const r = S.rows[i], fe = row.querySelector('[data-fill=fee]'); if (fe && !r.feeTouched) { const a = auto(r); fe.placeholder = a > 0 ? String(a) : '0'; } });
    const st = stats(), cur = x.c || '', coin = x.a || '';
    $('#tr-fillsum').innerHTML = st.count ? `<ul class="calfacts tradefacts">
      <li><span>Fills</span><b class="kv">${st.count}</b></li>
      <li><span>Filled quantity</span><b class="kv">${esc(qtyText(st.qty))} ${esc(coin)}</b></li>
      <li><span>Total cost</span><b class="kv">${esc(qtyText(st.total))} ${esc(cur)}</b></li>
      <li><span>Average price</span><b class="kv">${esc(qtyText(+st.avg.toPrecision(8)))} ${esc(cur)}</b></li>
      <li><span>Fees</span><b class="kv">${esc(qtyText(st.fee))} ${esc(x.feeCur || cur)}</b></li>
      ${st.size > 0 ? `<li><span>Still unfilled</span><b class="kv">${st.status === 'cancelled' ? 'Cancelled' : esc(qtyText(st.remaining))} ${st.status === 'cancelled' ? '' : esc(S.unit === 'cash' ? cur : coin)}<small>${st.pct.toFixed(st.pct < 10 ? 1 : 0)}% filled · ${statusWord(st)}</small></b></li>` : ''}</ul>` : '<p class="hint">Add each fill as the exchange shows it. The totals and the average price follow.</p>';
    $('#tr-fillrest').hidden = !(st.size > 0 && st.remaining > 0 && !S.cancelled);
    const cr = $('#tr-cancelrest'); cr.hidden = !(st.size > 0 && (st.remaining > 0 || S.cancelled)); cr.setAttribute('aria-pressed', String(S.cancelled)); cr.innerHTML = S.cancelled ? 'The rest of the order is cancelled <em>Undo</em>' : 'Cancel the rest of the order <em>Cancel</em>';
  };
  const change = () => { draw(); onChange && onChange(S.on ? stats() : null); };
  root.addEventListener('click', (e) => {
    if (e.target.closest('#tr-fillsw')) { S.on = !S.on; if (S.on && !S.rows.length) S.rows.push(blank()); $('#tr-fillrows').innerHTML = ''; change(); return; }
    const u = e.target.closest('[data-ounit]'); if (u) { S.unit = u.dataset.ounit; change(); return; }
    if (e.target.closest('[data-fillrest]')) { const st = stats(); if (!(st.remaining > 0)) return; const r = blank(); const last = S.rows[S.rows.length - 1]; if (last && !(num(last.q) > 0)) S.rows.pop(); const price = num(r.p) || (S.rows.length ? num(S.rows[S.rows.length - 1].p) : 0); let q = st.remaining; if (S.unit === 'cash') q = price > 0 ? r6(st.remaining / price) : 0; S.rows.push({ q: q > 0 ? String(q) : '', p: r.p, fee: '', feeTouched: false }); $('#tr-fillrows').innerHTML = ''; change(); return; }
    if (e.target.closest('[data-addfill]')) { S.rows.push(blank()); $('#tr-fillrows').innerHTML = ''; change(); const l = root.querySelectorAll('.tr-fillrow'); const q = l[l.length - 1] && l[l.length - 1].querySelector('[data-fill=q]'); if (q) q.focus(); return; }
    const rm = e.target.closest('[data-rmfill]'); if (rm) { S.rows.splice(+rm.dataset.rmfill, 1); $('#tr-fillrows').innerHTML = ''; change(); return; }
    if (e.target.closest('#tr-cancelrest')) { S.cancelled = !S.cancelled; change(); }
  });
  root.addEventListener('input', (e) => {
    const t = e.target; if (t.dataset && t.dataset.osize !== undefined) { S.size = t.value; change(); return; }
    if (!t.dataset || !t.dataset.fill) return; const row = t.closest('.tr-fillrow'), r = S.rows[+row.dataset.i]; if (!r) return;
    r[t.dataset.fill] = t.value; if (t.dataset.fill === 'fee') r.feeTouched = t.value !== ''; change();
  });
  if (initial) { S.on = true; S.rows = (initial.fills || []).map((r) => ({ q: String(r.q), p: String(r.p), fee: r.fee ? String(r.fee) : '', feeTouched: r.fee > 0 })); if (!S.rows.length || initial.addBlank) S.rows.push(blank()); const o = initial.order || {}; S.size = o.size ? String(o.size) : ''; S.unit = o.unit === 'cash' ? 'cash' : 'asset'; S.cancelled = o.status === 'cancelled'; const os = $('[data-osize]'); if (os) os.value = S.size; }
  draw();
  return { get on() { return S.on; }, stats, order: () => ({ size: num(S.size), unit: S.unit, status: stats().status }), fills: () => eff().filter((r) => num(r.q) > 0 && num(r.p) > 0).map((r) => ({ q: num(r.q), p: num(r.p), fee: num(r.fee) })), refresh: draw, set visible(v) { $('#tr-fills').hidden = !v; } };
}
