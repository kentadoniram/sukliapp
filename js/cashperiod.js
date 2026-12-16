// Cash Flow over any period: a month, a quarter, a year or a custom date range.
// Shows income, spending and net income (income minus spending), where each came from, and the trend inside the period.
import { partsBetween, shiftMonth, daysInMonth, monthLabel, fmt, HOME, groupColor, groupLetter } from './core.js';
import { button, seg } from './components.js';
import { ACT, esc } from './ui.js';
import { ui } from './screens.js';
import { bgStyle, wStyle } from './dyn.js';
import { today } from './rolling.js';
import { sum } from './basics.js';
import { DAY_MS, addDays } from './time.js';

const R = (n) => fmt(n, HOME, { round: true });
const MODES = [{ label: 'Month', value: 'month' }, { label: 'Quarter', value: 'quarter' }, { label: 'Year', value: 'year' }, { label: 'Custom', value: 'custom' }];
const pad = (n) => String(n).padStart(2, '0');
const render = () => window.dispatchEvent(new Event('sukli-render'));
export const cfMode = () => ui.cfMode || 'month';

// the first and last day (YYYY-MM-DD) of the chosen period, plus a title
export function cfRange() {
  const [y, m] = ui.month.split('-').map(Number), mode = cfMode();
  if (mode === 'quarter') { const q = Math.floor((m - 1) / 3), m0 = q * 3 + 1; return { from: `${y}-${pad(m0)}-01`, to: `${y}-${pad(m0 + 2)}-${pad(daysInMonth(`${y}-${pad(m0 + 2)}`))}`, title: `Q${q + 1} ${y}` }; }
  if (mode === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, title: String(y) };
  if (mode === 'custom') {
    const to = ui.cfTo || today(), from = ui.cfFrom || `${to.slice(0, 8)}01`;
    return { from, to: to < from ? from : to, title: `${from} to ${to < from ? from : to}` };
  }
  return { from: `${ui.month}-01`, to: `${ui.month}-${pad(daysInMonth(ui.month))}`, title: monthLabel(ui.month) };
}
const dayNum = (s) => Math.round(Date.parse(s.slice(0, 10) + 'T00:00:00Z') / DAY_MS);

// the totals, the groups and the buckets for the trend (days, weeks or months, depending on how long the period is)
export function cfStats(db, from, to) {
  const parts = partsBetween(db, from, to), span = dayNum(to) - dayNum(from) + 1;
  const unit = span <= 45 ? 'day' : span <= 150 ? 'week' : 'month';
  const keyOf = (d) => unit === 'day' ? d : unit === 'week' ? addDays(from, Math.floor((dayNum(d) - dayNum(from)) / 7) * 7) : d.slice(0, 7);
  const buckets = new Map(), inc = new Map(), out = new Map();
  let income = 0, spent = 0;
  for (let d = from; d <= to && buckets.size < 400; d = unit === 'month' ? addDays(d, 1) : addDays(d, 1)) { const k = keyOf(d); if (!buckets.has(k)) buckets.set(k, { k, income: 0, spent: 0 }); }
  for (const p of parts) {
    const b = buckets.get(keyOf(p.t.date.slice(0, 10)));
    if (p.kind === 'income') { income += p.v; if (b) b.income += p.v; inc.set(p.group, (inc.get(p.group) || 0) + p.v); }
    else { spent += p.v; if (b) b.spent += p.v; out.set(p.group, (out.get(p.group) || 0) + p.v); }
  }
  return { from, to, span, unit, income, spent, net: income - spent, buckets: [...buckets.values()], inc, out, count: new Set(parts.map((p) => p.t.id)).size };
}

const label = (b, unit) => unit === 'month' ? new Date(+b.k.slice(0, 4), +b.k.slice(5) - 1, 1).toLocaleDateString('en-US', { month: 'short' }) : b.k.slice(5).replace('-', '/');
// bars: net of each bucket; line: running net over the period
function trendSvg(st) {
  const n = st.buckets.length, W = 320, H = 150, mid = 70, bw = W / Math.max(n, 1);
  const nets = st.buckets.map((b) => b.income - b.spent);
  let run = 0; const cum = nets.map((v) => (run += v));
  const top = Math.max(1, ...nets.map(Math.abs), ...cum.map(Math.abs)), sc = (mid - 10) / top;
  const bars = st.buckets.map((b, i) => { const v = nets[i], h = Math.abs(v) * sc; return `<rect x="${(i * bw + bw * .12).toFixed(1)}" y="${(v >= 0 ? mid - h : mid).toFixed(1)}" width="${(bw * .76).toFixed(1)}" height="${Math.max(h, 0.5).toFixed(1)}" fill="${v >= 0 ? 'var(--in)' : 'var(--bad)'}" opacity=".55"><title>${esc(`${label(b, st.unit)}: net ${R(v)}`)}</title></rect>`; }).join('');
  const pts = cum.map((v, i) => `${(i * bw + bw / 2).toFixed(1)},${(mid - v * sc).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil(n / 6)), ticks = st.buckets.map((b, i) => (i % step === 0 ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" class="axis">${esc(label(b, st.unit))}</text>` : '')).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net income by ${st.unit}, with the running total as a line"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="var(--rule)"/>${bars}<polyline points="${pts}" fill="none" stroke="var(--ink)" stroke-width="var(--bw-2)" stroke-linejoin="round"/>${ticks}</svg>`;
}
function rows(map, tone) {
  const list = [...map.entries()].sort((a, b) => b[1] - a[1]), total = sum(list.map((x) => x[1])), max = list.length ? list[0][1] : 1;
  return list.length ? list.map(([g, v]) => `<div class="gbar static"><i class="badge sm"${bgStyle(groupColor(g))}>${groupLetter(g)}</i><div class="gmid"><div class="gtop"><span>${esc(g)}${total > 0 ? ` <small class="pct">${Math.round(v / total * 100)}%</small>` : ''}</span><b>${R(v)}</b></div><div class="track"><div class="fill"${wStyle(Math.min(100, v / max * 100))} style="background:${tone === 'in' ? 'var(--in)' : groupColor(g)}"></div></div></div></div>`).join('') : '<p class="empty">Nothing here.</p>';
}

// the period chooser: Month / Quarter / Year / Custom, the arrows, or the two dates
export function cfPicker() {
  const mode = cfMode(), r = cfRange();
  const nav = mode === 'custom'
    ? `<div class="cfdates">${button({ html: `<span>From</span><b>${esc(r.from)}</b>`, kind: 'plain', cls: 'cfdate', act: 'cf-pick', attr: { 'data-k': 'cfFrom' } })}${button({ html: `<span>To</span><b>${esc(r.to)}</b>`, kind: 'plain', cls: 'cfdate', act: 'cf-pick', attr: { 'data-k': 'cfTo' } })}</div>`
    : mode === 'month' ? '' : `<div class="cfnav">${button({ label: '‹', kind: 'plain', cls: 'iconbtn', act: 'cf-step', aria: `Previous ${mode}`, attr: { 'data-d': '-1' } })}<b>${esc(r.title)}</b>${button({ label: '›', kind: 'plain', cls: 'iconbtn', act: 'cf-step', aria: `Next ${mode}`, attr: { 'data-d': '1' } })}</div>`;
  return `<section class="cfpick" aria-label="Cash flow period">${seg({ options: MODES, value: mode, act: 'cf-mode', aria: 'Period', t1: true })}${nav}</section>`;
}
ACT['cf-mode'] = (el) => { ui.cfMode = el.dataset.v; render(); };
ACT['cf-step'] = (el) => { ui.month = shiftMonth(ui.month, (+el.dataset.d) * (cfMode() === 'year' ? 12 : 3)); render(); };
ACT['cf-pick'] = async (el) => {
  const k = el.dataset.k, { openDatePicker } = await import('./datepicker.js'), r = cfRange();
  openDatePicker(k === 'cfFrom' ? r.from : r.to, (v) => { ui[k] = v.slice(0, 10); if (ui.cfFrom && ui.cfTo && ui.cfFrom > ui.cfTo) { if (k === 'cfFrom') ui.cfTo = ui.cfFrom; else ui.cfFrom = ui.cfTo; } render(); });
};

// everything below the picker for a quarter, a year or a custom range
export function cfBody(db) {
  const r = cfRange(), st = cfStats(db, r.from, r.to), kept = st.income > 0 ? Math.round(st.net / st.income * 100) : null;
  const days = st.span, per = Math.round(st.net / Math.max(1, days));
  const prevTo = addDays(r.from, -1), pst = cfStats(db, addDays(r.from, -days), prevTo), delta = st.net - pst.net;
  return `<section class="strip cfstrip" aria-label="Totals for ${esc(r.title)}">
      <div><span>Total income</span><b class="in">${R(st.income)}</b></div>
      <div><span>Total expenses</span><b>${R(st.spent)}</b></div>
      <div><span>Net income</span><b class="${st.net < 0 ? 'neg' : 'in'}">${R(st.net)}</b></div></section>
    <section><div class="facts four2">
      <div><span>Kept</span><b>${kept === null ? '—' : kept + '%'}</b></div>
      <div><span>Net per day</span><b>${R(per)}</b></div>
      <div><span>Vs previous ${days} days</span><b class="${delta < 0 ? 'neg' : 'in'}">${delta >= 0 ? '+' : '−'}${R(Math.abs(delta))}</b></div></div></section>
    <section><h2>Trend · ${esc(r.title)}</h2>${st.count ? trendSvg(st) : '<p class="empty">No entries in this period.</p>'}<p class="legend"><i class="k inc"></i>Net per ${st.unit} <i class="k neg"></i>Overspent · line = running net</p></section>
    <section><h2>Income Breakdown</h2>${rows(st.inc, 'in')}</section>
    <section><h2>Expense Breakdown</h2>${rows(st.out, 'out')}</section>`;
}
