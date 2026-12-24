// Cash Flow over any period: a month, a quarter, a year or a custom date range.
// Read it top down, the way an analyst would: the headline numbers against the last comparable period, what stands out,
// the bridge from money in to what was kept, the trend, then the detail by category.
import { partsBetween, shiftMonth, daysInMonth, monthLabel, fmt, compact, HOME, groupColor } from './core.js';
import { button, seg } from './components.js';
import { ACT, esc } from './ui.js';
import { ui, coll, openGroupDetail } from './screens.js';
import { bgStyle } from './dyn.js';
import { today } from './rolling.js';
import { statsBody } from './statsview.js';
import { sum } from './basics.js';
import { DAY_MS, addDays } from './time.js';

const R = (n) => `${n < -0.5 ? '−' : ''}${fmt(Math.abs(n), HOME, { round: true })}`;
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

// the period chooser: Month / Quarter / Year / Custom, the arrows, or the two dates
export function cfPicker() {
  const mode = cfMode(), r = cfRange();
  const nav = mode === 'custom'
    ? `<div class="cfdates">${button({ html: `<span>From</span><b>${esc(r.from)}</b>`, kind: 'plain', cls: 'cfdate', act: 'cf-pick', attr: { 'data-k': 'cfFrom' } })}${button({ html: `<span>To</span><b>${esc(r.to)}</b>`, kind: 'plain', cls: 'cfdate', act: 'cf-pick', attr: { 'data-k': 'cfTo' } })}</div>`
    : mode === 'month' ? '' : `<div class="cfnav">${button({ label: '‹', kind: 'plain', cls: 'iconbtn', act: 'cf-step', aria: `Previous ${mode}`, attr: { 'data-d': '-1' } })}<b>${esc(r.title)}</b>${button({ label: '›', kind: 'plain', cls: 'iconbtn', act: 'cf-step', aria: `Next ${mode}`, attr: { 'data-d': '1' } })}</div>`;
  return `<section class="cfpick" aria-label="Cash flow period">${seg({ options: MODES, value: mode, act: 'cf-mode', aria: 'Period', t1: true })}${nav}</section>`;
}
ACT['cf-view'] = (el) => { ui.cfView = el.dataset.v; render(); };
ACT['cf-mode'] = (el) => { ui.cfMode = el.dataset.v; render(); };
ACT['cf-step'] = (el) => { ui.month = shiftMonth(ui.month, (+el.dataset.d) * (cfMode() === 'year' ? 12 : 3)); render(); };
ACT['cf-pick'] = async (el) => {
  const k = el.dataset.k, { openDatePicker } = await import('./datepicker.js'), r = cfRange();
  openDatePicker(k === 'cfFrom' ? r.from : r.to, (v) => { ui[k] = v.slice(0, 10); if (ui.cfFrom && ui.cfTo && ui.cfFrom > ui.cfTo) { if (k === 'cfFrom') ui.cfTo = ui.cfFrom; else ui.cfFrom = ui.cfTo; } render(); });
};

// the period to compare with: the one just before, cut to the same number of days while this one is still running
export function cfCompare(r) {
  const mode = cfMode(), now = today(), end = r.to < now || r.from > now ? r.to : now, days = dayNum(end) - dayNum(r.from) + 1;
  let from, to;
  if (mode === 'custom') { from = addDays(r.from, -(dayNum(r.to) - dayNum(r.from) + 1)); to = addDays(r.from, -1); }
  else {
    const back = mode === 'year' ? 12 : mode === 'quarter' ? 3 : 1;
    from = `${shiftMonth(r.from.slice(0, 7), -back)}-01`; to = addDays(r.from, -1);
  }
  const partial = end < r.to;
  if (partial && addDays(from, days - 1) < to) to = addDays(from, days - 1);
  const name = mode === 'custom' ? `the ${dayNum(r.to) - dayNum(r.from) + 1} days before` : `${partial ? 'the same days of ' : ''}last ${mode}`;
  return { from, to, name, partial, days: Math.max(1, days), total: dayNum(r.to) - dayNum(r.from) + 1 };
}

const unitLabel = (b, unit) => unit === 'month' ? new Date(+b.k.slice(0, 4), +b.k.slice(5) - 1, 1).toLocaleDateString('en-US', { month: 'short' }) : new Date(`${b.k}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
// "▲ 12% vs ..." (green when the change is good news)
function change(now, was, goodUp) {
  if (!was) return `<small class="muted">${now ? 'nothing to compare' : 'no change'}</small>`;
  const p = ((now - was) / Math.abs(was)) * 100;
  if (Math.abs(p) < 0.5) return '<small class="muted">about the same</small>';
  return `<small class="${(p > 0) === goodUp ? 'cg' : 'cr'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p) >= 1000 ? '999+' : Math.round(Math.abs(p))}%</small>`;
}
function sparkline(values, tone) {
  if (values.length < 2) return '';
  const top = Math.max(1, ...values), W = 100, H = 24;
  return `<svg class="cfspark ${tone}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${values.map((v, i) => `${((i / (values.length - 1)) * W).toFixed(1)},${(H - 2 - (v / top) * (H - 4)).toFixed(1)}`).join(' ')}"/></svg>`;
}
function tile(label, value, cls, delta, extra, flow, month) {
  const html = `<span>${label}</span><b class="${cls}">${value}</b>${delta}${extra}`;
  return month && flow ? button({ kind: 'plain', cls: 'cftile', act: 'flow', attr: { 'data-k': flow }, html }) : `<div class="cftile">${html}</div>`;
}
function headline(st, was, cmp, month) {
  const rate = (x) => (x.income > 0 ? Math.round((x.net / x.income) * 100) : null), now = rate(st), before = rate(was);
  const pts = now != null && before != null ? now - before : null;
  const upTo = cmp.days, seen = st.buckets.filter((b) => b.k <= (st.unit === 'month' ? today().slice(0, 7) : today()));
  const list = seen.length > 1 ? seen : st.buckets;
  return `<section class="cfstrip" aria-label="Totals">
    ${tile('Money in', R(st.income), 'cg', change(st.income, was.income, true), sparkline(list.map((b) => b.income), 'in'), 'inflow', month)}
    ${tile('Money out', R(st.spent), '', change(st.spent, was.spent, false), sparkline(list.map((b) => b.spent), 'out'), 'outflow', month)}
    ${tile('Net (kept)', R(st.net), st.net < 0 ? 'cr' : 'cg', change(st.net, was.net, true), `<small class="muted">${R(st.net / upTo)} a day</small>`, 'net', month)}
    ${tile('Savings rate', now === null ? '—' : `${Math.max(-999, now)}%`, now != null && now < 0 ? 'cr' : '', pts === null || Math.abs(before) > 999 ? '<small class="muted">nothing to compare</small>' : `<small class="${pts >= 0 ? 'cg' : 'cr'}">${pts >= 0 ? '▲' : '▼'} ${Math.min(999, Math.abs(pts))} pts</small>`, '<small class="muted">share of money in you kept</small>', '', false)}
  </section><p class="hint">Arrows compare with ${esc(cmp.name)}.${month ? ' Tap a number for what is in it.' : ''}</p>`;
}
// plain sentences worked out from the numbers
function findings(st, was, cmp, parts) {
  const out = [];
  if (st.spent > 0 && st.income > 0) { const per = Math.round((st.spent / st.income) * 100); out.push([per > 100 ? 'warn' : 'good', per > 100 ? `You spent <b>${per}%</b> of what came in, more than you earned.` : `You spent <b>${per}%</b> of what came in and kept <b>${100 - per}%</b>.`]); }
  const moves = [...new Set([...st.out.keys(), ...was.out.keys()])].map((g) => [g, (st.out.get(g) || 0) - (was.out.get(g) || 0)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (moves.length && was.spent > 0 && Math.abs(moves[0][1]) >= 1) { const [g, d] = moves[0]; out.push([d > 0 ? 'warn' : 'good', `Biggest change: <b>${esc(g)}</b> is ${R(Math.abs(d))} ${d > 0 ? 'higher' : 'lower'} than ${esc(cmp.name)}.`]); }
  const big = parts.filter((p) => p.kind === 'expense').sort((a, b) => b.v - a.v)[0];
  if (big && st.spent > 0) out.push(['', `Largest single expense: <b>${esc(big.t.name || big.group)}</b>, ${R(big.v)} (${Math.round((big.v / st.spent) * 100)}% of money out).`]);
  if (cmp.partial && st.spent > 0) out.push(['', `At this pace, money out ends near <b>${R((st.spent / cmp.days) * cmp.total)}</b> (day ${cmp.days} of ${cmp.total}).`]);
  return out.length ? `<ul class="ins">${out.map(([tone, html]) => `<li class="${tone}"><span>${html}</span></li>`).join('')}</ul>` : '<p class="empty">No entries in this period yet.</p>';
}
// from money in, take away each large spending group, and what is left is what was kept
function bridge(st, month) {
  const list = [...st.out.entries()].sort((a, b) => b[1] - a[1]), top = list.slice(0, 5), others = sum(list.slice(5).map((x) => x[1]));
  if (!st.income && !st.spent) return '<p class="empty">No entries in this period.</p>';
  const steps = [{ label: 'Money in', v: st.income, from: 0, to: st.income, color: 'var(--in)' }];
  let level = st.income;
  for (const [g, v] of [...top, ...(others > 0 ? [['Other spending', others]] : [])]) { steps.push({ label: g, g: top.some((x) => x[0] === g) ? g : '', v: -v, from: level - v, to: level, color: groupColor(g) }); level -= v; }
  steps.push({ label: st.net < 0 ? 'Short' : 'Kept', v: st.net, from: Math.min(0, st.net), to: Math.max(0, st.net), color: st.net < 0 ? 'var(--bad)' : 'var(--in)', end: true });
  const lo = Math.min(0, ...steps.map((x) => x.from)), hi = Math.max(1, ...steps.map((x) => x.to)), at = (v) => ((v - lo) / (hi - lo)) * 100;
  const row = (x) => {
    const html = `<span class="brl">${esc(x.label)}</span><b class="brv">${x.v < 0 && !x.end ? '−' : ''}${R(Math.abs(x.v))}</b><svg class="brbar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><line class="zero" x1="${at(0).toFixed(2)}" x2="${at(0).toFixed(2)}" y1="0" y2="8"/><rect x="${at(x.from).toFixed(2)}" y="1" width="${Math.max(0.6, at(x.to) - at(x.from)).toFixed(2)}" height="6" fill="${x.color}"/></svg>`;
    return `<li class="${x.end ? 'end' : ''}">${x.g && month ? button({ kind: 'plain', cls: 'brrow', act: 'grp', attr: { 'data-g': x.g, 'data-k': 'expense', 'data-m': ui.month }, html }) : `<div class="brrow">${html}</div>`}</li>`;
  };
  return `<ul class="bridge">${steps.map(row).join('')}</ul><p class="hint">Each bar starts where the one above ended.</p>`;
}
// money in and money out side by side for each day, week or month, with the running net as a line
function trendSvg(st) {
  const n = st.buckets.length, W = 320, H = 170, left = 34, base = H - 18, top = 8, bw = (W - left) / Math.max(n, 1);
  let run = 0; const cum = st.buckets.map((b) => (run += b.income - b.spent));
  const hi = Math.max(1, ...st.buckets.map((b) => Math.max(b.income, b.spent)), ...cum), lo = Math.min(0, ...cum), y = (v) => base - ((v - lo) / (hi - lo)) * (base - top);
  const grid = [hi, (hi + lo) / 2, lo].concat(lo < 0 ? [0] : []).map((v) => `<line class="gridline" x1="${left}" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${left - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" class="axis">${esc(`${v < 0 ? '−' : ''}${compact(Math.abs(v), '')}`)}</text>`).join('');
  const step = Math.max(1, Math.ceil(n / 5));
  const cols = st.buckets.map((b, i) => {
    const x = left + i * bw, w = bw * 0.38, tip = `${unitLabel(b, st.unit)}: in ${R(b.income)}, out ${R(b.spent)}`;
    const bar = (v, dx, cls) => (v > 0 ? `<rect class="${cls}" x="${(x + dx).toFixed(2)}" y="${y(v).toFixed(1)}" width="${w.toFixed(2)}" height="${Math.max(0.8, y(0) - y(v)).toFixed(1)}"/>` : '');
    return `<g class="col" data-tip="${esc(tip)}"><rect class="th" x="${x.toFixed(2)}" y="0" width="${bw.toFixed(2)}" height="${base}"/>${bar(b.income, bw * 0.1, 'inbar')}${bar(b.spent, bw * 0.52, 'outbar')}${i % step === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" class="axis">${esc(unitLabel(b, st.unit))}</text>` : ''}</g>`;
  }).join('');
  const now = st.unit === 'month' ? today().slice(0, 7) : today();
  const pts = cum.map((v, i) => [st.buckets[i].k, `${(left + i * bw + bw / 2).toFixed(1)},${y(v).toFixed(1)}`]).filter(([k]) => k <= now).map((x) => x[1]).join(' ');
  return `<svg class="chart cftrend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out by ${st.unit}, with the running net as a line">${grid}${cols}<polyline class="run" points="${pts}"/></svg>
    <p class="legend"><i class="k inc"></i>In <i class="k bar"></i>Out <i class="k run"></i>Running net · tap a ${st.unit} for its numbers</p>`;
}
// one line per group: amount, share of the total and the change since the last comparable period
function table(now, was, goodUp, month, kind) {
  const list = [...now.entries()].sort((a, b) => b[1] - a[1]), total = sum(list.map((x) => x[1]));
  if (!list.length) return '<p class="empty">Nothing here.</p>';
  const row = ([g, v]) => {
    const share = total > 0 ? (v / total) * 100 : 0;
    const html = `<span class="brl"><i class="dot2"${bgStyle(groupColor(g))}></i>${esc(g)}</span><b class="brv">${R(v)}</b><svg class="brbar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="trackr" x="0" y="2" width="100" height="4"/><rect x="0" y="2" width="${Math.max(0.6, share).toFixed(2)}" height="4" fill="${groupColor(g)}"/></svg><small class="muted">${share > 0 && share < 1 ? '<1' : Math.round(share)}% of total</small><span class="brd">${change(v, was.get(g) || 0, goodUp)}</span>`;
    return `<li>${month ? button({ kind: 'plain', cls: 'brrow', act: 'grp', attr: { 'data-g': g, 'data-k': kind, 'data-m': ui.month }, html }) : `<div class="brrow">${html}</div>`}</li>`;
  };
  return `<ul class="bridge">${list.slice(0, 6).map(row).join('')}</ul>${list.length > 6 ? `<details class="needmore"><summary>Show ${list.length - 6} more</summary><ul class="bridge">${list.slice(6).map(row).join('')}</ul></details>` : ''}`;
}

// everything below the period chooser
export function cfBody(db, { history = '', accounts = '' } = {}) {
  const view = ui.cfView || 'summary', tabs = seg({ options: [{ label: 'Summary', value: 'summary' }, { label: 'Statistics', value: 'stats' }], value: view, act: 'cf-view', aria: 'View', t1: true });
  const r = cfRange();
  if (view === 'stats') return `${tabs}${statsBody(db, r)}`;
  const st = cfStats(db, r.from, r.to), cmp = cfCompare(r), was = cfStats(db, cmp.from, cmp.to), month = cfMode() === 'month';
  return `${tabs}${headline(st, was, cmp, month)}
    ${coll('c-find', 'What Stands Out', findings(st, was, cmp, partsBetween(db, r.from, r.to)))}
    ${coll('c-bridge', 'Where the Money Went', bridge(st, month))}
    ${coll('c-trend', `Trend by ${st.unit[0].toUpperCase()}${st.unit.slice(1)}`, st.count ? trendSvg(st) : '<p class="empty">No entries in this period.</p>')}
    ${history}
    ${coll('c-out', 'Spending by Group', table(st.out, was.out, false, month, 'expense'))}
    ${coll('c-in', 'Income by Source', table(st.inc, was.inc, true, month, 'income'))}
    ${accounts}`;
}
