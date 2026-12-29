// Cash Flow, Statistics view: what the numbers mean. A written report of which patterns are likely real, then the
// chi-square, ANOVA and Pareto (ABC) working behind it. All on the device, from your own entries.
import { partsBetween, monthLabel, fmt, HOME, groupColor } from './core.js';
import { seg } from './components.js';
import { ACT, esc } from './ui.js';
import { ui } from './screens.js';
import { bgStyle } from './dyn.js';
import { tile, tiles, stable } from './statkit.js';
import { mean, median, sum, welch, anova, chiSquare, abc, autocorr, pacf } from './stats.js';
import { tTwoSidedP, chiSqP, fP } from './mlkit.js';
import { today } from './rolling.js';
import { addDays, DAY_MS } from './time.js';

const R = (n) => `${n < -0.5 ? '−' : ''}${fmt(Math.abs(n), HOME, { round: true })}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayOfWeek = (d) => new Date(Math.round(Date.parse(`${d}T00:00:00Z`) / DAY_MS) * DAY_MS).getUTCDay();
const pText = (p) => (p < 0.001 ? 'p under 0.001' : `p = ${p.toFixed(3)}`);
const total = (parts) => sum(parts.map((p) => p.v));
const spending = (db, from, to) => partsBetween(db, from, to).filter((p) => p.kind === 'expense');

// ---- the data each test reads ----
// finished days only, newest 26 weeks at most; a day without spending is a zero, not a gap
function dailyTotals(db) {
  const end = addDays(today(), -1), parts = spending(db, addDays(end, -181), end), by = new Map();
  for (const p of parts) { const d = p.t.date.slice(0, 10); by.set(d, (by.get(d) || 0) + p.v); }
  const first = [...by.keys()].sort()[0], out = [];
  if (first) for (let d = first; d <= end; d = addDays(d, 1)) out.push({ d, v: by.get(d) || 0 });
  return out;
}
const weekdayGroups = (days) => DAYS.map((_, i) => days.filter((x) => dayOfWeek(x.d) === i).map((x) => x.v));
const weekdayAnova = (days) => (days.length >= 56 ? anova(weekdayGroups(days), fP) : null);   // 8 weeks, so each weekday has 8 values

// spending entries of the last 12 months, one per entry and group
function yearEntries(db) {
  const seen = new Map();
  for (const p of spending(db, addDays(today(), -365), today())) { const k = `${p.t.id}|${p.group}`; const x = seen.get(k) || { group: p.group, weekend: [0, 6].includes(dayOfWeek(p.t.date.slice(0, 10))), v: 0 }; x.v += p.v; seen.set(k, x); }
  return [...seen.values()];
}
// group against weekday or weekend, counting entries. Small groups are folded into "Other" until every expected count is at least 5.
function weekendTable(db) {
  const by = new Map();
  for (const e of yearEntries(db)) { const c = by.get(e.group) || [0, 0]; c[e.weekend ? 1 : 0]++; by.set(e.group, c); }
  const sorted = [...by].sort((a, b) => b[1][0] + b[1][1] - (a[1][0] + a[1][1]));
  for (let keep = Math.min(6, sorted.length); keep >= 1; keep--) {
    const rest = sorted.slice(keep), rows = sorted.slice(0, keep);
    if (rest.length) rows.push(['Everything else', [sum(rest.map((r) => r[1][0])), sum(rest.map((r) => r[1][1]))]]);
    const test = chiSquare(rows.map((r) => r[1]), chiSqP);
    if (test && test.minExpected >= 5) return { rows, test };
  }
  return null;
}
function finishedMonths(db) {
  const now = today().slice(0, 7), by = new Map();
  for (const p of partsBetween(db, '0000-01-01', today())) { const k = p.t.date.slice(0, 7); if (k >= now) continue; const m = by.get(k) || { k, spent: 0, income: 0 }; if (p.kind === 'expense') m.spent += p.v; else if (p.kind === 'income') m.income += p.v; by.set(k, m); }
  return [...by.values()].sort((a, b) => a.k.localeCompare(b.k));
}
// correlation with its own two-sided p value
function link(x, y) {
  const n = x.length; if (n < 8) return null;
  const mx = mean(x), my = mean(y), sxy = sum(x.map((v, i) => (v - mx) * (y[i] - my))), sxx = sum(x.map((v) => (v - mx) ** 2)), syy = sum(y.map((v) => (v - my) ** 2));
  if (!(sxx > 0 && syy > 0)) return null;
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  return { r, n, slope: sxy / sxx, p: Math.abs(r) === 1 ? 0 : tTwoSidedP(r * Math.sqrt((n - 2) / (1 - r * r)), n - 2) };
}
const strength = (e) => (e >= 0.14 ? 'large' : e >= 0.06 ? 'medium' : 'small');

// ---- the report ----
// each finding: q = the question, state = yes | no | wait (tested: real, could be chance, not enough data) or info (a fact, not a test)
export function findings(db) {
  const out = [], months = finishedMonths(db), days = dailyTotals(db);
  const add = (q, state, say, num = '') => out.push({ q, state, say, num });

  if (months.length >= 12) {
    const a = months.slice(-6).map((m) => m.spent), b = months.slice(-12, -6).map((m) => m.spent), t = welch(a, b, tTwoSidedP), d = mean(a) - mean(b);
    add('Has your monthly spending changed?', t.p < 0.05 ? 'yes' : 'no', t.p < 0.05
      ? `Yes. You now spend about ${R(Math.abs(d))} ${d > 0 ? 'more' : 'less'} a month than in the 6 months before. ${d > 0 ? 'Check which group grew under Year on Year or Pareto.' : 'Whatever you changed is working.'}`
      : `Not clearly. The last 6 months differ by ${R(Math.abs(d))} a month, which your normal ups and downs can explain.`, `${R(mean(b))} → ${R(mean(a))} a month, ${pText(t.p)} (t-test)`);
  } else add('Has your monthly spending changed?', 'wait', `Needs 12 finished months; you have ${months.length}.`);

  const last = months.slice(-24), tr = link(last.map((_, i) => i), last.map((m) => m.spent));
  if (tr) add('Is spending trending up or down?', tr.p < 0.05 ? 'yes' : 'no', tr.p < 0.05
    ? `There is a steady ${tr.slope > 0 ? 'rise' : 'fall'} of about ${R(Math.abs(tr.slope))} each month. ${tr.slope > 0 ? 'If it continues, plan your budget for it.' : 'Keep it up.'}`
    : 'No steady rise or fall. Months go up and down without a clear direction.', `${tr.n} months, r = ${tr.r.toFixed(2)}, ${pText(tr.p)}`);
  else add('Is spending trending up or down?', 'wait', `Needs 8 finished months that differ; you have ${months.length}.`);

  const av = weekdayAnova(days);
  if (av) {
    const means = weekdayGroups(days).map(mean), hi = means.indexOf(Math.max(...means)), lo = means.indexOf(Math.min(...means));
    add('Does the day of the week matter?', av.p < 0.05 ? 'yes' : 'no', av.p < 0.05
      ? `Yes. ${DAYS[hi]} is your most expensive day (about ${R(means[hi])}) and ${DAYS[lo]} the cheapest (about ${R(means[lo])}). Plan big errands with that in mind.`
      : `No clear difference. ${DAYS[hi]} averages the most, but not by more than chance would give.`, `ANOVA ${pText(av.p)}; the weekday explains ${Math.round(av.etaSq * 100)}% of the daily differences (${strength(av.etaSq)} effect)`);
  } else add('Does the day of the week matter?', 'wait', 'Needs 8 weeks of entries.');

  const wt = weekendTable(db);
  if (wt) {
    const all = wt.rows.reduce((s, r) => [s[0] + r[1][0], s[1] + r[1][1]], [0, 0]), base = all[1] / (all[0] + all[1]);
    const lean = wt.rows.map(([g, c]) => ({ g, share: c[1] / (c[0] + c[1]) })).sort((a, b) => Math.abs(b.share - base) - Math.abs(a.share - base))[0];
    add('Do you buy different things on weekends?', wt.test.p < 0.05 ? 'yes' : 'no', wt.test.p < 0.05
      ? `Yes. ${esc(lean.g)} stands out: ${Math.round(lean.share * 100)}% of those purchases are on a weekend, against ${Math.round(base * 100)}% for everything.`
      : 'Not noticeably. The mix of what you buy is about the same on weekdays and weekends.', `Chi-square ${pText(wt.test.p)}, link strength ${wt.test.v.toFixed(2)} on a 0 to 1 scale`);
  } else add('Do you buy different things on weekends?', 'wait', 'Needs more entries in the last 12 months.');

  const v = days.map((x) => x.v), week = pacf(v, 7), next = autocorr(v, 1), band = v.length ? 1.96 / Math.sqrt(v.length) : 0;
  if (week !== null && next !== null) add('Does your spending repeat?', Math.abs(week) > band || Math.abs(next) > band ? 'yes' : 'no',
    Math.abs(week) > band ? `A weekly rhythm shows up: a day tends to ${week > 0 ? 'resemble' : 'be the opposite of'} the same day a week earlier.`
      : Math.abs(next) > band ? `One day affects the next: ${next > 0 ? 'expensive days tend to come together' : 'an expensive day is usually followed by a quieter one'}.`
        : 'No. Yesterday, or the same day last week, tells you little about today.', `${v.length} days; next day r = ${next.toFixed(2)}, weekly PACF = ${week.toFixed(2)}, chance level ±${band.toFixed(2)}`);
  else add('Does your spending repeat?', 'wait', 'Needs at least 14 days of entries.');

  const both = months.filter((m) => m.income > 0).slice(-24), io = link(both.map((m) => m.income), both.map((m) => m.spent));
  if (io) add('Do you spend more when you earn more?', io.p < 0.05 ? 'yes' : 'no', io.p < 0.05
    ? `${io.r > 0 ? 'Yes. Higher income months are also higher spending months. Moving money to savings on payday protects the extra.' : 'The opposite: higher income months are lower spending months.'}`
    : 'No clear link. Your spending does not follow your income month by month.', `${io.n} months, r = ${io.r.toFixed(2)}, ${pText(io.p)}`);
  else add('Do you spend more when you earn more?', 'wait', 'Needs 8 finished months with income.');

  const amounts = yearEntries(db).map((e) => e.v);
  if (amounts.length >= 8) add('What does a usual purchase cost?', 'info', mean(amounts) > median(amounts) * 1.25
    ? `${R(median(amounts))}. The average is ${R(mean(amounts))} because a few large ones pull it up, so budget from the usual figure and plan the big ones separately.`
    : `About ${R(median(amounts))}, close to the average of ${R(mean(amounts))}.`, `${amounts.length} purchases in 12 months`);

  const list = abc(groupTotals(spending(db, addDays(today(), -365), today()), 'group')), top = list.filter((x) => x.cls === 'A');
  if (list.length) add('Where would a cut count most?', 'info', `${top.length} of ${list.length} groups make up ${Math.round(sum(top.map((x) => x.share)) * 100)}% of your spending: ${top.map((x) => esc(x.name)).join(', ')}. A 10% cut in ${esc(list[0].name)} saves about ${R(list[0].v * 0.1)} a year.`, 'Pareto (80/20), last 12 months');
  return out;
}
const STATE = { yes: 'Likely real', no: 'Could be chance', wait: 'Not enough data', info: 'Good to know' };
export function significanceReport(db) {
  const list = findings(db), tested = list.filter((f) => f.state === 'yes' || f.state === 'no'), real = tested.filter((f) => f.state === 'yes').length;
  const head = tested.length ? `<p><b>${real} of ${tested.length} tested patterns ${real === 1 ? 'is' : 'are'} likely real.</b> All from your own spending entries.</p>` : '<p><b>Not enough history to test anything yet.</b></p>';
  return `${head}<ul class="siglist">${list.map((f) => `<li class="sig ${f.state}"><small class="sigstate">${STATE[f.state]}</small><h3>${f.q}</h3><p>${f.say}</p>${f.num ? `<small class="muted">${f.num}</small>` : ''}</li>`).join('')}</ul>
    <p class="hint"><b>How to read this.</b> “Likely real” means a pattern this strong would appear by chance less than 1 time in 20 (p under 0.05). It does not say the pattern is big or what caused it. With several tests, one can pass by luck.</p>`;
}

// ---- chi-square ----
export function chiSection(db) {
  const wt = weekendTable(db);
  if (!wt) return '<p class="empty">Needs more entries in the last 12 months (at least 5 expected in every box).</p>';
  const { rows, test } = wt;
  return `${stable(['Group', 'Weekdays', 'Weekends', 'If no link'], rows.map(([g, c], i) => `<tr><td>${esc(g)}</td><td>${c[0]}</td><td>${c[1]}</td><td>${test.expected[i][1].toFixed(0)}</td></tr>`))}
    ${tiles([tile('Chi-square', test.chi.toFixed(1), `${test.df} degrees of freedom`), tile('p-value', test.p < 0.001 ? '&lt; 0.001' : test.p.toFixed(3), test.p < 0.05 ? 'the mix differs' : 'could be chance'), tile('Cramér’s V', test.v.toFixed(2), test.v >= 0.3 ? 'strong link' : test.v >= 0.1 ? 'mild link' : 'very weak link')])}
    <p class="hint">The test asks whether what you buy depends on the kind of day. “If no link” is the weekend count you would expect if it did not. ${test.n} purchases, last 12 months.</p>`;
}
// ---- ANOVA ----
export function anovaSection(db) {
  const days = dailyTotals(db), av = weekdayAnova(days);
  if (!av) return '<p class="empty">Needs 8 weeks of entries.</p>';
  return `${stable(['Day', 'Days', 'Average', 'Usual (median)'], weekdayGroups(days).map((g, i) => `<tr><td>${DAYS[i]}</td><td>${g.length}</td><td>${R(mean(g))}</td><td>${R(median(g))}</td></tr>`))}
    ${tiles([tile('F ratio', av.F.toFixed(2), `${av.df1} and ${av.df2} degrees of freedom`), tile('p-value', av.p < 0.001 ? '&lt; 0.001' : av.p.toFixed(3), av.p < 0.05 ? 'the days differ' : 'could be chance'), tile('Effect (eta²)', `${Math.round(av.etaSq * 100)}%`, `${strength(av.etaSq)}: share explained by the weekday`)])}
    <p class="hint">ANOVA asks whether the weekday averages differ by more than the day-to-day noise. From ${monthLabel(days[0].d.slice(0, 7))} to yesterday; days without spending count as zero. One very large payment can sway it.</p>`;
}
// ---- Pareto / ABC ----
function groupTotals(parts, by) {
  const m = new Map();
  for (const p of parts) { const name = by === 'group' ? p.group : p.t.merchant || p.t.name || p.group; const x = m.get(name) || { name, group: p.group, v: 0 }; x.v += p.v; m.set(name, x); }
  return [...m.values()];
}
export function paretoSection(db, r) {
  const by = ui.stAbc || 'group', parts = spending(db, r.from, r.to), list = abc(groupTotals(parts, by));
  const pick = seg({ options: [{ label: 'By group', value: 'group' }, { label: 'By shop or name', value: 'name' }], value: by, act: 'st-abc', aria: 'What to rank', t1: true });
  if (!list.length) return `${pick}<p class="empty">No spending in this period.</p>`;
  const cls = (c) => list.filter((x) => x.cls === c), share = (c) => Math.round(sum(cls(c).map((x) => x.share)) * 100);
  const shown = list.slice(0, 20);
  return `${pick}${tiles(['A', 'B', 'C'].map((c) => tile(`Class ${c}`, `${cls(c).length} ${by === 'group' ? 'groups' : 'names'}`, `${share(c)}% of spending`)))}
    ${stable(['Name', 'Spent', 'Share', 'Running', 'Class'], shown.map((x) => `<tr><td><i class="dot2"${bgStyle(groupColor(x.group))}></i>${esc(x.name)}</td><td>${R(x.v)}</td><td>${Math.round(x.share * 100)}%</td><td>${Math.round(x.cum * 100)}%</td><td><b>${x.cls}</b></td></tr>`))}
    <p class="hint">A = the few that make the first 80% of ${R(total(parts))}: watch these. B = the next 15%. C = the small rest.${list.length > shown.length ? ` Showing the first ${shown.length} of ${list.length}.` : ''}</p>`;
}
ACT['st-abc'] = (el) => { ui.stAbc = el.dataset.v; window.dispatchEvent(new Event('sukli-render')); };
