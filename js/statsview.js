// Cash Flow, Statistics view: variance and standard deviation, frequency distribution, seasonal decomposition and year on year.
// Every figure is worked out on the device from your own entries.
import { partsBetween, monthLabel, shiftMonth, fmt, compact, HOME, groupColor } from './core.js';
import { seg, button } from './components.js';
import { ACT, esc } from './ui.js';
import { ui, coll } from './screens.js';
import { openTxList } from './analytics.js';
import { budgetStatus } from './budgetsetup.js';
import { mean, median, variance, stdev, frequency, decompose, sum, quantile, weightedMean, covariance, ema, meanInterval, welch } from './stats.js';
import { tTwoSidedP } from './mlkit.js';
import { today } from './rolling.js';
import { addDays, DAY_MS } from './time.js';
import { bgStyle } from './dyn.js';
import { shapeBlock, modeText, autocorrBlock, flowGrowth } from './statkit.js';
import { skewness } from './stats.js';
import { significanceReport, chiSection, anovaSection, paretoSection } from './significance.js';

const R = (n) => `${n < -0.5 ? '−' : ''}${fmt(Math.abs(n), HOME, { round: true })}`;
const short = (v) => `${v < 0 ? '−' : ''}${compact(Math.abs(v), '')}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const KINDS = [{ label: 'Spending', value: 'expense' }, { label: 'Income', value: 'income' }, { label: 'Net', value: 'net' }];
const render = () => window.dispatchEvent(new Event('sukli-render'));
const kindOf = () => ui.stKind || 'expense';
const amount = (p, kind) => (kind === 'net' ? (p.kind === 'income' ? p.v : -p.v) : p.kind === kind ? p.v : 0);
const pct = (a, b) => (b ? ((a - b) / Math.abs(b)) * 100 : null);
const signed = (p) => (p === null ? '—' : `${p > 0 ? '+' : ''}${Math.abs(p) >= 1000 ? '999+' : Math.round(p)}%`);
const tone = (p, kind) => (p === null || Math.abs(p) < 0.5 ? 'muted' : (p > 0) !== (kind === 'expense') ? 'cg' : 'cr');
const stat = (label, value, note = '') => `<div class="cftile"><span>${label}</span><b>${value}</b>${note ? `<small class="muted">${note}</small>` : ''}</div>`;
const table = (head, rows) => `<div class="sttable"><table class="stats"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

// month by month, from the first month with entries to the last one with entries (never past the chosen period)
function history(db, end) {
  const stop = end < today() ? end : today();
  const parts = partsBetween(db, '0000-01-01', stop), by = new Map();
  for (const p of parts) { const k = p.t.date.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
  const keys = [...by.keys()].sort(), months = [];
  if (keys.length) for (let m = keys[0]; m <= keys[keys.length - 1]; m = shiftMonth(m, 1)) months.push({ k: m, parts: by.get(m) || [] });
  return { parts, months };
}
const total = (parts, kind) => sum(parts.map((p) => amount(p, kind)));
const mlabel = (k) => `${MON[+k.slice(5, 7) - 1]} ${k.slice(2, 4)}`;

// an SVG of columns (values may be negative), with optional mean line, one standard deviation band, or a second column beside each
function columns(labels, values, { second = null, avg = null, sd = 0, names = ['', ''], line = false, label = '' } = {}) {
  const W = 320, H = 130, left = 34, base = H - 16, top = 8, n = values.length, bw = (W - left) / Math.max(1, n);
  const all = [...values, ...(second || []), 0, ...(avg != null ? [avg + sd, avg - sd] : [])].filter((v) => v != null);
  const lo = Math.min(0, ...all), hi = Math.max(1, ...all), y = (v) => base - ((v - lo) / (hi - lo)) * (base - top);
  const grid = [hi, lo < 0 ? 0 : (hi + lo) / 2, lo].map((v) => `<line class="gridline" x1="${left}" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${left - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" class="axis">${esc(short(v))}</text>`).join('');
  const band = avg != null ? `<rect class="band" x="${left}" width="${W - left}" y="${y(avg + sd).toFixed(1)}" height="${Math.max(0, y(avg - sd) - y(avg + sd)).toFixed(1)}"/>` : '';
  const step = Math.max(1, Math.ceil(n / 6)), w = bw * (second ? 0.38 : 0.7);
  const bar = (v, x, cls) => (v == null || line ? '' : `<rect class="${cls}" x="${x.toFixed(2)}" y="${Math.min(y(v), y(0)).toFixed(1)}" width="${w.toFixed(2)}" height="${Math.max(0.8, Math.abs(y(0) - y(v))).toFixed(1)}"/>`);
  const cols = values.map((v, i) => {
    const x = left + i * bw, far = avg != null && sd > 0 && Math.abs(v - avg) > sd;
    const tip = `${labels[i]}: ${v == null ? 'no value' : R(v)}${names[0] ? ` ${names[0]}` : ''}${second && second[i] != null ? `, ${R(second[i])} ${names[1]}` : ''}`;
    return `<g class="col" data-tip="${esc(tip)}"><rect class="th" x="${x.toFixed(2)}" y="0" width="${bw.toFixed(2)}" height="${base}"/>${second ? bar(second[i], x + bw * 0.1, 'outbar') + bar(v, x + bw * 0.52, 'inbar') : bar(v, x + bw * 0.15, far ? 'farbar' : 'inbar')}${i % step === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 3}" text-anchor="middle" class="axis">${esc(labels[i])}</text>` : ''}</g>`;
  }).join('');
  const path = line ? `<polyline class="run" points="${values.map((v, i) => (v == null ? '' : `${(left + i * bw + bw / 2).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(' ')}"/>` : '';
  const mid = avg != null ? `<line class="meanline" x1="${left}" x2="${W}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}"/>` : '';
  return `<svg class="chart cftrend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${band}${cols}${mid}${path}</svg>`;
}

// ---- minimum, maximum and the other summary figures ----
const finished = (hist) => hist.months.filter((m) => m.k < today().slice(0, 7));
function summary(hist) {
  const kind = kindOf(), full = finished(hist).slice(-36);
  if (full.length < 2) return '<p class="empty">Needs at least 2 finished months.</p>';
  const v = full.map((m) => total(m.parts, kind)), lo = v.indexOf(Math.min(...v)), hi = v.indexOf(Math.max(...v)), ci = meanInterval(v, tTwoSidedP);
  const other = kind === 'income' ? 'expense' : 'income', cov = kind === 'net' ? null : covariance(v, full.map((m) => total(m.parts, other)));
  const test = v.length >= 12 ? welch(v.slice(-6), v.slice(-12, -6), tTwoSidedP) : null;
  const tiles = `<div class="cfstrip">${stat('Minimum month', R(v[lo]), mlabel(full[lo].k))}${stat('Maximum month', R(v[hi]), mlabel(full[hi].k))}${stat('Range', R(v[hi] - v[lo]))}${stat('25th to 75th percentile', `${R(quantile(v, 0.25))} to ${R(quantile(v, 0.75))}`, 'the middle half of months')}${stat('Weighted average', R(weightedMean(v.slice(-12))), 'recent months count more')}${stat('95% interval of the mean', `${R(ci.low)} to ${R(ci.high)}`)}${cov === null ? '' : stat(`Covariance with ${other === 'income' ? 'income' : 'spending'}`, `${R(cov)}²`, cov > 0 ? 'they tend to move together' : cov < 0 ? 'they tend to move apart' : 'no joint movement')}</div>`;
  const said = test === null ? '<p class="hint">Testing whether your average changed needs 12 finished months.</p>'
    : `<p class="hint"><b>Did your average change?</b> The last 6 months average ${R(mean(v.slice(-6)))}, the 6 before ${R(mean(v.slice(-12, -6)))}. p = ${test.p < 0.001 ? 'under 0.001' : test.p.toFixed(3)} (Welch t-test): ${test.p < 0.05 ? 'a real change.' : 'within your normal month-to-month swings.'}</p>`;
  return `${tiles}${said}<p class="hint">${full.length} finished months, ${esc(monthLabel(full[0].k))} to ${esc(monthLabel(full[full.length - 1].k))}.</p>`;
}
// whole months only: the first month counts when records begin in its first 3 days
const whole = (hist) => { const list = finished(hist); const start = hist.parts.reduce((m, p) => (p.t.date < m ? p.t.date : m), '9999-99-99'); return list.length && list[0].k === start.slice(0, 7) && +start.slice(8, 10) > 3 ? list.slice(1) : list; };
// ---- mode, skewness and kurtosis of the entries in the chosen period ----
function shape(db, r) {
  const kind = kindOf() === 'income' ? 'income' : 'expense', by = new Map(), groups = new Map();
  for (const p of partsBetween(db, r.from, r.to)) if (p.kind === kind) { by.set(p.t.id, (by.get(p.t.id) || 0) + p.v); if (!groups.has(p.group)) groups.set(p.group, []); groups.get(p.group).push(p.v); }
  const values = [...by.values()].filter((v) => v > 0);
  if (!values.length) return `<p class="empty">No ${kind === 'income' ? 'income' : 'spending'} entries in this period.</p>`;
  const rows = [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([g, v]) => { const sk = v.length >= 8 ? skewness(v) : null; return `<tr><td><i class="dot2"${bgStyle(groupColor(g))}></i>${esc(g)}</td><td>${v.length}</td><td>${modeText(v, R).value}</td><td>${R(median(v))}</td><td>${sk === null ? '—' : sk.toFixed(1)}</td></tr>`; });
  return `${kindOf() === 'net' ? '<p class="hint">These describe single entries, so spending is shown.</p>' : ''}${shapeBlock(values, R)}<h3>By Group</h3>${table(['Group', 'Items', 'Mode', 'Median', 'Skew'], rows)}`;
}
// ---- autocorrelation: does a pattern repeat? ----
function repeats(hist) {
  const kind = kindOf(), months = whole(hist), days = new Map();
  for (const p of hist.parts) { const d = p.t.date.slice(0, 10); days.set(d, (days.get(d) || 0) + amount(p, kind)); }
  const first = [...days.keys()].sort()[0], list = [];
  if (first) { const end = addDays(today(), -1); for (let d = addDays(end, -179) > first ? addDays(end, -179) : first; d <= end; d = addDays(d, 1)) list.push(days.get(d) || 0); }
  return `<h3>Month to Month</h3>${autocorrBlock(months.map((m) => total(m.parts, kind)), [[1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '12 months']], 'finished months')}
    <h3>Day to Day</h3>${autocorrBlock(list, [[1, '1 day'], [7, '1 week'], [14, '2 weeks'], [30, '30 days']], 'days')}<p class="hint">A day or month without entries counts as zero.</p>`;
}
// ---- compound annual growth rate ----
function growth(hist) {
  if (kindOf() === 'net') return '<p class="empty">A growth rate needs amounts above zero, and net can be negative. Choose Spending or Income.</p>';
  const months = whole(hist);
  return flowGrowth(months.map((m) => total(m.parts, kindOf())), months.map((m) => mlabel(m.k)), R);
}
// ---- month on month ----
function monthly(hist) {
  const kind = kindOf(), full = finished(hist).slice(-13);
  if (full.length < 2) return '<p class="empty">Needs at least 2 finished months.</p>';
  const v = full.map((m) => total(m.parts, kind)), rows = [];
  for (let i = full.length - 1; i > 0; i--) { const p = pct(v[i], v[i - 1]); rows.push(`<tr><td>${mlabel(full[i].k)}</td><td>${R(v[i])}</td><td>${R(v[i] - v[i - 1])}</td><td class="${tone(p, kind)}">${signed(p)}</td></tr>`); }
  return `${columns(full.slice(1).map((m) => mlabel(m.k)), v.slice(1).map((x, i) => x - v[i]), { label: 'Change from the month before' })}${table(['Month', 'Total', 'Change', 'MoM'], rows)}`;
}
// ---- exponential moving average ----
function smooth(hist) {
  const full = finished(hist).slice(-24), span = +(ui.stSpan || 3);
  if (full.length < 3) return '<p class="empty">Needs at least 3 finished months.</p>';
  const v = full.map((m) => total(m.parts, kindOf())), e = ema(v, span);
  const pick = seg({ options: [3, 6, 12].map((n) => ({ label: `${n} months`, value: String(n) })), value: String(span), act: 'st-span', aria: 'Span of the moving average', t1: true });
  return `${pick}<h3>Actual</h3>${columns(full.map((m) => mlabel(m.k)), v, { label: 'Actual totals' })}<h3>Moving Average</h3>${columns(full.map((m) => mlabel(m.k)), e, { line: true, label: 'Exponential moving average' })}<p class="hint">Latest: ${R(e[e.length - 1])}. Each new month gets ${Math.round(200 / (span + 1))}% of the weight, the past keeps the rest.</p>`;
}
ACT['st-span'] = (el) => { ui.stSpan = el.dataset.v; render(); };

// ---- variance and standard deviation ----
function spread(db, hist) {
  const kind = kindOf(), now = today().slice(0, 7), full = hist.months.filter((m) => m.k < now).slice(-12);
  if (full.length < 2) return '<p class="empty">Needs at least 2 finished months.</p>';
  const v = full.map((m) => total(m.parts, kind)), avg = mean(v), sd = stdev(v), cv = avg ? (sd / Math.abs(avg)) * 100 : null;
  const steady = cv === null ? '' : cv < 15 ? 'steady' : cv < 35 ? 'moderate swings' : 'large swings';
  const outside = full.filter((m, i) => Math.abs(v[i] - avg) > sd).map((m) => mlabel(m.k));
  const tiles = `<div class="cfstrip">${stat('Mean a month', R(avg))}${stat('Median a month', R(median(v)))}${stat('Standard deviation', R(sd), `a usual month is ${R(avg - sd)} to ${R(avg + sd)}`)}${stat('Variance', `${R(variance(v))}²`, 'standard deviation squared')}${stat('Coefficient of variation', cv === null ? '—' : `${Math.round(cv)}%`, steady)}${stat('Range', R(Math.max(...v) - Math.min(...v)), `${R(Math.min(...v))} to ${R(Math.max(...v))}`)}</div>`;
  const chart = `${columns(full.map((m) => mlabel(m.k)), v, { avg, sd, label: 'Monthly totals against the mean and one standard deviation' })}<p class="legend"><i class="k inc"></i>Month <i class="k far"></i>Outside 1 standard deviation <i class="k run"></i>Mean, shaded ±1</p>`;
  let groups = '';
  if (kind !== 'net') {
    const names = new Set(); for (const m of full) for (const p of m.parts) if (p.kind === kind) names.add(p.group);
    const rows = [...names].map((g) => { const s = full.map((m) => sum(m.parts.filter((p) => p.kind === kind && p.group === g).map((p) => p.v))); return { g, avg: mean(s), sd: stdev(s) }; }).sort((a, b) => b.sd - a.sd).slice(0, 8);
    groups = `<h3>Which Groups Swing Most</h3>${table(['Group', 'Mean', 'Std dev', 'CV'], rows.map((r) => `<tr><td><i class="dot2"${bgStyle(groupColor(r.g))}></i>${esc(r.g)}</td><td>${R(r.avg)}</td><td>${R(r.sd)}</td><td>${r.avg ? Math.round((r.sd / r.avg) * 100) : 0}%</td></tr>`))}`;
  }
  return `${tiles}${chart}<p class="hint">${full.length} finished months, ${esc(monthLabel(full[0].k))} to ${esc(monthLabel(full[full.length - 1].k))}.${outside.length ? ` Unusual: ${esc(outside.join(', '))}.` : ''}</p>${groups}`;
}
// budget variance: what was planned for the month against what was spent
function budgetVariance(db, ym) {
  const list = budgetStatus(db, ym).sort((a, b) => (a.budget - a.spent) - (b.budget - b.spent));
  if (!list.length) return '<p class="empty">No budgets are set.</p>';
  const plan = sum(list.map((x) => x.budget)), spent = sum(list.map((x) => x.spent));
  const row = (name, b, s) => `<tr><td>${name}</td><td>${R(b)}</td><td>${R(s)}</td><td class="${b - s < 0 ? 'cr' : 'cg'}">${R(b - s)}</td></tr>`;
  return `${table(['Budget', 'Planned', 'Actual', 'Variance'], [...list.map((x) => row(esc(x.label), x.budget, x.spent)), row('<b>Total</b>', plan, spent)])}<p class="hint">${esc(monthLabel(ym))}. A minus variance means over budget.</p>`;
}

// ---- frequency distribution ----
let BINS = [];
function distribution(db, r) {
  const kind = kindOf() === 'income' ? 'income' : 'expense', noun = kind === 'income' ? 'income' : 'spending';
  const by = new Map();   // one value per entry (an itemised receipt is one payment)
  for (const p of partsBetween(db, r.from, r.to)) if (p.kind === kind) { const x = by.get(p.t.id) || { v: 0, parts: [] }; x.v += p.v; x.parts.push(p); by.set(p.t.id, x); }
  const list = [...by.values()].filter((x) => x.v > 0), v = list.map((x) => x.v);
  if (!v.length) return `<p class="empty">No ${noun} entries in this period.</p>`;
  const bins = frequency(v), most = Math.max(...bins.map((b) => b.n));
  BINS = bins.map((b) => ({ ...b, title: b.to == null ? `${R(b.from)} and up` : `${R(b.from)} to under ${R(b.to)}`, parts: list.filter((x) => x.v >= b.from && (b.to == null || x.v < b.to)).flatMap((x) => x.parts) }));
  let run = 0;
  const rows = BINS.map((b, i) => {
    run += b.n;
    const html = `<span class="brl">${b.title}</span><b class="brv">${b.n}</b><svg class="brbar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="trackr" x="0" y="2" width="100" height="4"/><rect class="freq" x="0" y="1" width="${((b.n / most) * 100).toFixed(2)}" height="6"/></svg><small class="muted">${Math.round((b.n / v.length) * 100)}% of entries</small><span class="brd"><small class="muted">${Math.round((run / v.length) * 100)}% so far</small></span>`;
    return `<li>${button({ kind: 'plain', cls: 'brrow', act: 'st-bin', attr: { 'data-i': i }, html })}</li>`;
  });
  const avg = mean(v), mid = median(v);
  const skew = avg > mid * 1.25 ? 'A few large payments pull the average above the usual one.' : 'The average and the usual payment are close.';
  return `<div class="cfstrip">${stat('Entries', String(v.length))}${stat('Usual (median)', R(mid))}${stat('Average (mean)', R(avg))}${stat('Standard deviation', R(stdev(v)))}</div><ul class="bridge">${rows.join('')}</ul><p class="hint">${skew} Tap a range for its ${noun} entries.</p>`;
}
ACT['st-bin'] = (el) => { const b = BINS[+el.dataset.i]; if (b) openTxList(b.title, b.parts); };

// ---- seasonal decomposition ----
function season(db, hist) {
  const kind = kindOf(), now = today().slice(0, 7), full = hist.months.filter((m) => m.k < now);
  const cycle = ui.stCycle || (full.length >= 24 ? 'month' : 'week');
  const pick = seg({ options: [{ label: 'Months of the year', value: 'month' }, { label: 'Days of the week', value: 'week' }], value: cycle, act: 'st-cycle', aria: 'Repeating cycle', t1: true });
  let values, labels, period, phase, names;
  if (cycle === 'month') {
    if (full.length < 24) return `${pick}<p class="empty">The yearly pattern needs 24 finished months (2 years). You have ${full.length}. Until then, use the days of the week.</p>`;
    const use = full.slice(-48);
    values = use.map((m) => total(m.parts, kind)); labels = use.map((m) => mlabel(m.k)); period = 12; phase = +use[0].k.slice(5) - 1; names = MON;
  } else {
    const days = new Map(); for (const p of hist.parts) { const d = p.t.date.slice(0, 10); days.set(d, (days.get(d) || 0) + amount(p, kind)); }
    const keys = [...days.keys()].filter((d) => d < today()).sort();
    if (!keys.length) return `${pick}<p class="empty">No entries yet.</p>`;
    const end = keys[keys.length - 1], list = [];
    for (let d = addDays(end, -90) > keys[0] ? addDays(end, -90) : keys[0]; d <= end; d = addDays(d, 1)) list.push(d);
    if (list.length < 21) return `${pick}<p class="empty">Needs at least 3 weeks of entries.</p>`;
    values = list.map((d) => days.get(d) || 0); labels = list.map((d) => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8)}`); period = 7; names = DOW;
    phase = new Date(Math.round(Date.parse(`${list[0]}T00:00:00Z`) / DAY_MS) * DAY_MS).getUTCDay();
  }
  const d = decompose(values, period, phase);
  if (!d) return `${pick}<p class="empty">Not enough history yet.</p>`;
  const order = d.index.map((v, i) => i).sort((a, b) => d.index[b] - d.index[a]), hi = order[0], lo = order[order.length - 1];
  const part = (title, note, chart) => `<h3>${title}</h3><p class="hint">${note}</p>${chart}`;
  const noun = kind === 'expense' ? 'Spending' : kind === 'income' ? 'Income' : 'Net';
  return `${pick}<div class="cfstrip">${stat('Highest', names[hi], `${R(d.index[hi])} above the trend`)}${stat('Lowest', names[lo], `${R(d.index[lo])} against the trend`)}${stat('Pattern strength', `${Math.round(d.strength * 100)}%`, d.strength >= 0.6 ? 'clear and repeating' : d.strength >= 0.3 ? 'visible but noisy' : 'weak: mostly random')}${stat('Based on', String(values.length), cycle === 'month' ? 'months' : 'days')}</div>
    ${part('Observed', `${noun} as it happened.`, columns(labels, values, { label: 'Observed values' }))}
    ${part('Trend', 'The level with the repeating pattern and the noise smoothed out.', columns(labels, d.trend, { line: true, label: 'Trend' }))}
    ${part('Seasonal', 'What this place in the cycle usually adds or takes away.', columns(names, d.index, { label: 'Seasonal effect' }))}
    ${part('Residual', 'What neither the trend nor the pattern explains: one-offs.', columns(labels, d.residual, { label: 'Residual' }))}`;
}
ACT['st-cycle'] = (el) => { ui.stCycle = el.dataset.v; render(); };

// ---- year on year ----
function yearly(db, hist, year) {
  const kind = kindOf(), now = today();
  if (!hist.months.length) return '<p class="empty">No entries yet.</p>';
  const first = hist.months[0].k, last = hist.months[hist.months.length - 1].k;
  const at = new Map(hist.months.map((m) => [m.k, m.parts]));
  const pad = (i) => String(i + 1).padStart(2, '0');
  // the month still running is compared with the same days of last year
  const cut = (k) => { const ps = at.get(k); if (!ps) return []; return k.slice(5) === now.slice(5, 7) && `${year}` === now.slice(0, 4) ? ps.filter((p) => p.t.date.slice(8, 10) <= now.slice(8, 10)) : ps; };
  const has = (k) => k >= first && k <= last;
  const cur = MON.map((_, i) => (has(`${year}-${pad(i)}`) ? total(at.get(`${year}-${pad(i)}`) || [], kind) : null));
  const prev = MON.map((_, i) => (has(`${year - 1}-${pad(i)}`) ? total(at.get(`${year - 1}-${pad(i)}`) || [], kind) : null));
  const both = MON.map((_, i) => i).filter((i) => cur[i] != null && prev[i] != null);
  if (!both.length) return `<p class="empty">No month has entries in both ${year - 1} and ${year} yet.</p>`;
  const a = sum(both.map((i) => cur[i])), before = both.map((i) => total(cut(`${year - 1}-${pad(i)}`), kind)), b = sum(before);
  const span = both.length === 1 ? MON[both[0]] : `${MON[both[0]]} to ${MON[both[both.length - 1]]}`;
  const rows = both.map((i, n) => { const p = pct(cur[i], before[n]); return `<tr><td>${MON[i]}</td><td>${R(before[n])}</td><td>${R(cur[i])}</td><td class="${tone(p, kind)}">${signed(p)}</td></tr>`; });
  let groups = '';
  if (kind !== 'net') {
    const sumBy = (y) => { const m = new Map(); for (const i of both) for (const p of (y === year ? at.get(`${y}-${pad(i)}`) || [] : cut(`${y}-${pad(i)}`))) if (p.kind === kind) m.set(p.group, (m.get(p.group) || 0) + p.v); return m; };
    const x = sumBy(year), w = sumBy(year - 1), keys = [...new Set([...x.keys(), ...w.keys()])].sort((g, h) => Math.abs((x.get(h) || 0) - (w.get(h) || 0)) - Math.abs((x.get(g) || 0) - (w.get(g) || 0))).slice(0, 8);
    groups = `<h3>Biggest Changes by Group</h3>${table(['Group', String(year - 1), String(year), 'Change'], keys.map((g) => { const p = pct(x.get(g) || 0, w.get(g) || 0); return `<tr><td><i class="dot2"${bgStyle(groupColor(g))}></i>${esc(g)}</td><td>${R(w.get(g) || 0)}</td><td>${R(x.get(g) || 0)}</td><td class="${tone(p, kind)}">${p === null ? 'new' : signed(p)}</td></tr>`; }))}`;
  }
  const d = pct(a, b);
  const opened = hist.parts.reduce((m, p) => (p.t.date < m ? p.t.date : m), '9999').slice(0, 10);
  const partStart = both.some((i) => `${year - 1}-${pad(i)}` === first) && +opened.slice(8) > 3 ? `<p class="hint">Your records start on ${opened}, so ${MON[+opened.slice(5, 7) - 1]} ${year - 1} is only part of a month.</p>` : '';
  return `<div class="cfstrip">${stat(`${year - 1}, ${span}`, R(b))}${stat(`${year}, ${span}`, R(a))}${stat('Change', `<span class="${tone(d, kind)}">${signed(d)}</span>`, R(a - b))}${stat('Months compared', String(both.length), 'only months with both years')}</div>${partStart}
    ${columns(MON, cur, { second: prev, names: [String(year), String(year - 1)], label: `${year} against ${year - 1} by month` })}<p class="legend"><i class="k bar"></i>${year - 1} <i class="k inc"></i>${year}</p>
    ${table(['Month', String(year - 1), String(year), 'Change'], rows)}${groups}`;
}
ACT['st-kind'] = (el) => { ui.stKind = el.dataset.v; render(); };

export function statsBody(db, r) {
  const hist = history(db, r.to), ym = (r.to < today() ? r.to : today()).slice(0, 7);
  return `${seg({ options: KINDS, value: kindOf(), act: 'st-kind', aria: 'What to measure', t1: true })}
    ${coll('st-sig', 'Significance Report', significanceReport(db))}
    ${coll('st-sum', 'Minimum, Maximum and Summary', summary(hist))}
    ${coll('st-mom', 'Month on Month', monthly(hist))}
    ${coll('st-ema', 'Exponential Moving Average', smooth(hist))}
    ${coll('st-spread', 'Variance and Standard Deviation', spread(db, hist))}
    ${coll('st-budget', 'Budget Variance', budgetVariance(db, ym))}
    ${coll('st-freq', 'Frequency Distribution', distribution(db, r))}
    ${coll('st-shape', 'Mode, Skewness and Kurtosis', shape(db, r))}
    ${coll('st-auto', 'Autocorrelation and PACF', repeats(hist))}
    ${coll('st-anova', 'ANOVA: Days of the Week', anovaSection(db))}
    ${coll('st-chi', 'Chi-Square Test', chiSection(db))}
    ${coll('st-abc', 'Pareto and ABC Analysis', paretoSection(db, r))}
    ${coll('st-cagr', 'Compound Annual Growth Rate', growth(hist))}
    ${coll('st-season', 'Seasonal Decomposition', season(db, hist))}
    ${coll('st-yoy', 'Year on Year', yearly(db, hist, +r.to.slice(0, 4)))}`;
}
