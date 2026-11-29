// Investments > Gains and Fees: windows with the full records behind the short lists on the cards.
// The cards only store what they computed in DETAIL; tapping a row or the "Recent" / "Latest Fees" select opens it here.
import { esc, ACT, sheet } from './ui.js';
import { money as homeMoney } from './screens.js';
import { button, segChoice, selectField } from './components.js';

export const DETAIL = { earned: [], recent: [], fees: [], yr: '' };
// amounts are shown in the Investments currency (set at the top of Investments); the home-currency equivalent goes under the totals
const money = (n) => (DETAIL.money || homeMoney)(n), homeNote = (n) => { const h = DETAIL.home ? DETAIL.home(n) : ''; return h ? `<small>≈ ${esc(h)}</small>` : ''; };
const cls = (v) => (v >= 0 ? 'cg' : 'cr'), sg = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`;
const li = (d, label, v, c = '') => `<li class="ohr"><span class="ohl"><b>${esc(label)}</b><small>${esc(String(d).slice(0, 10))}</small></span><b class="${c}">${v}</b></li>`;
const group = (rows, key) => { const m = new Map(); for (const r of rows) { const k = key(r); m.set(k, (m.get(k) || 0) + r.v); } return [...m].sort((a, b) => b[1] - a[1]); };
const block = (title, g) => (g.length ? `<h3 class="subh">${title}</h3><div class="debtsum">${g.map(([n, v]) => `<div class="dsrow"><span>${esc(n)}</span><b>${money(v)}</b></div>`).join('')}</div>` : '');

// Earned, this year / all time: where the figure comes from, so a surprisingly large total can be traced
ACT['inv-earned'] = (el) => {
  const yrOnly = el && el.dataset && el.dataset.r === 'yr', rows = DETAIL.earned.filter((r) => !yrOnly || String(r.date).startsWith(DETAIL.yr)), tot = rows.reduce((q, r) => q + r.v, 0);
  const ds = rows.map((r) => String(r.date).slice(0, 10)).sort(), days = new Set(ds).size, list = rows.slice().sort((a, b) => (String(a.date) < String(b.date) ? 1 : -1)).slice(0, 10);
  const amt = (r) => `${r.amt.toLocaleString('en-US', { maximumFractionDigits: 8 })} ${esc(r.cur || '')}`;
  const s = sheet(`<div class="debtsum"><div class="dsrow"><span>Earned, ${yrOnly ? `this year (${DETAIL.yr})` : 'all time'}</span><b>${money(tot)}${homeNote(tot)}</b></div><div class="dsrow"><span>Entries</span><b>${rows.length}</b></div>
    <div class="dsrow"><span>Days with interest</span><b>${days}</b></div>${days ? `<div class="dsrow"><span>First / last entry</span><b>${esc(ds[0])} · ${esc(ds[ds.length - 1])}</b></div><div class="dsrow"><span>Average per day with interest</span><b>${money(tot / days)}${homeNote(tot / days)}</b></div>` : ''}</div>
    ${block('By account', group(rows, (r) => r.acct))}${block('By kind', group(rows, (r) => r.kind))}${block('By month', group(rows, (r) => String(r.date).slice(0, 7)).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 18))}
    <h3 class="subh">Entries, newest first</h3><ul class="calfacts">${list.map((r) => li(r.date, `${r.acct} · ${r.kind}`, `${money(r.v)}<small>${amt(r)}</small>`)).join('') || '<li><span>Nothing earned yet</span></li>'}</ul>
    ${rows.length > list.length ? selectBtn('inv-recent', `See more (${rows.length - list.length} more)`, '') : ''}`, { title: yrOnly ? 'Earned This Year' : 'Earned All Time', wide: true, cls: 'invdet' });
};
// Recent earnings or recent sales, one block per day: the day's total first, the individual records inside (tap the day to open it)
const dayName = (d) => { const t = new Date(`${String(d).slice(0, 10)}T00:00:00`); return Number.isNaN(+t) ? String(d).slice(0, 10) : t.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
const byDay = (kind, title, word) => {
  const all = DETAIL.recent.filter((x) => x.kind === kind); let by = 'day', per = 'all';
  const years = [...new Set(all.map((x) => String(x.date).slice(0, 4)))].sort().reverse(), months = [...new Set(all.map((x) => String(x.date).slice(0, 7)))].sort().reverse();
  const monthName = (m) => { const t = new Date(`${m}-01T00:00:00`); return Number.isNaN(+t) ? m : t.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); };
  const s = sheet('<div id="ivr"></div>', { title, wide: true, cls: 'invdet' });
  const draw = () => {
    const rows = all.filter((x) => per === 'all' || String(x.date).startsWith(per)), tot = rows.reduce((q, x) => q + x.v, 0), n = by === 'year' ? 4 : by === 'month' ? 7 : 10, g = new Map();
    for (const x of rows) { const k = String(x.date).slice(0, n); (g.get(k) || g.set(k, []).get(k)).push(x); }
    const list = [...g].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 120);
    const name = (k) => (by === 'year' ? k : by === 'month' ? monthName(k) : dayName(k));
    const inner = (rs) => by === 'day' ? rs.map((x) => li(x.date, x.label, sg(x.v), cls(x.v))).join('')
      : [...rs.reduce((m, x) => { const k = String(x.date).slice(0, by === 'year' ? 7 : 10); (m.get(k) || m.set(k, []).get(k)).push(x); return m; }, new Map())].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([k, r2]) => { const t2 = r2.reduce((q, x) => q + x.v, 0); return li(k, `${r2.length} record${r2.length === 1 ? '' : 's'}`, sg(t2), cls(t2)); }).join('');
    const blocks = list.map(([k, rs], i) => { const t = rs.reduce((q, x) => q + x.v, 0);
      return `<details class="dayblk"${i === 0 ? ' open' : ''}><summary><span class="dayd">${esc(name(k))}</span><span class="dayt"><b class="${cls(t)}">${sg(t)}</b><small>${rs.length} record${rs.length === 1 ? '' : 's'}</small></span></summary><ul class="calfacts">${inner(rs)}</ul></details>`; }).join('');
    const opts = `<option value="all"${per === 'all' ? ' selected' : ''}>All time</option>${years.map((y) => `<option value="${y}"${per === y ? ' selected' : ''}>Year ${y}</option>`).join('')}${months.map((m) => `<option value="${m}"${per === m ? ' selected' : ''}>${esc(monthName(m))}</option>`).join('')}`;
    s.el.querySelector('#ivr').innerHTML = `<div class="invfilt"><div class="segm" role="group" aria-label="Group by">${[['day', 'By day'], ['month', 'By month'], ['year', 'By year']].map(([v, l]) => segChoice({ label: l, on: by === v, attr: { 'data-by': v } })).join('')}</div>${selectField({ label: 'Show', optionsHtml: opts, attr: { 'data-per': '1' } })}</div>
      <div class="debtsum"><div class="dsrow"><span>${word}, ${per === 'all' ? 'all time' : per.length === 4 ? `year ${per}` : monthName(per)}</span><b>${money(tot)}${homeNote(tot)}</b></div><div class="dsrow"><span>Records</span><b>${rows.length}</b></div></div>
      ${blocks || '<p class="hint">Nothing in this period.</p>'}${g.size > list.length ? `<p class="hint">Showing the latest ${list.length} of ${g.size}. Pick a year or month above to narrow it down.</p>` : ''}`;
    s.el.querySelectorAll('[data-by]').forEach((b) => { b.onclick = () => { by = b.dataset.by; draw(); }; });
    s.el.querySelector('[data-per]').onchange = (e) => { per = e.target.value; draw(); };
  };
  draw();
};
ACT['inv-recent'] = () => byDay('earn', 'Recent Earnings by Day', 'Earned');
ACT['inv-sales'] = () => byDay('gain', 'Recent Sales by Day', 'Realized');
ACT['inv-fees'] = () => {
  const yr = DETAIL.yr, all = DETAIL.fees, tot = all.reduce((q, p) => q + p.v, 0), thisYr = all.filter((p) => String(p.date).startsWith(yr)).reduce((q, p) => q + p.v, 0);
  sheet(`<div class="debtsum"><div class="dsrow"><span>All time</span><b>${money(tot)}${homeNote(tot)}</b></div><div class="dsrow"><span>This year</span><b>${money(thisYr)}</b></div><div class="dsrow"><span>Records</span><b>${all.length}</b></div></div>
    <ul class="calfacts">${all.map((p) => li(p.date, p.name, money(p.v))).join('') || '<li><span>No fees recorded</span></li>'}</ul>`, { title: 'Latest Fees', wide: true, cls: 'invdet' });
};
// the select-like control that opens one of these windows (same look as the other selects)
export const selectBtn = (act, label, value = '') => button({ html: `<span class="pkval">${esc(label)}${value ? ` <small class="muted">${esc(value)}</small>` : ''}</span><span class="pkcar" aria-hidden="true">▾</span>`, kind: 'plain', cls: 'pkbtn', act, aria: label });
export const rowBtn = (act, label, valueHtml, r) => button({ html: `<span>${label}</span>${valueHtml}`, kind: 'plain', cls: 'rowbtn', act, attr: { 'data-r': r } });
