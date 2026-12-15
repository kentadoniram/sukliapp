// Budget suggestions that learn from behavior instead of copying an average.
// For each expense category: a recency-weighted level (outlier months are pulled in), a damped trend, a recent-change check,
// the same month last year (only when there is enough history), fixed bills, and a buffer sized by how steady the spending is.
import { monthParts, shiftMonth, thisMonth, catMap, money } from './core.js';
import { expenseCats, classOf, isOver } from './budgetsetup.js';
import { sum, clamp } from './basics.js';

const med = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const niceStep = (v) => (v >= 10000 ? 1000 : v >= 1000 ? 100 : v >= 100 ? 10 : 1);
export const roundUp = (v) => Math.ceil(v / niceStep(v)) * niceStep(v);
// Theil-Sen slope: the median of all pairwise slopes, so one odd month cannot tilt the line
const slope = (ys) => { const s = []; for (let i = 0; i < ys.length; i++) for (let j = i + 1; j < ys.length; j++) s.push((ys[j] - ys[i]) / (j - i)); return med(s); };

// monthly series (oldest first) for the 12 full months before ym, with how many entries each month had
export function history(db, ym = thisMonth(), n = 12) {
  const by = new Map(), ms = []; for (let i = n; i >= 1; i--) ms.push(shiftMonth(ym, -i));
  const first = ms.findIndex((m) => monthParts(db, m).some((p) => p.kind === 'expense'));
  const use = first < 0 ? [] : ms.slice(first);   // months before the first recorded spending are not "zero spending"
  for (const m of use) for (const p of monthParts(db, m)) if (p.kind === 'expense' && p.cat) { const r = by.get(p.cat) || { v: new Map(), n: new Map() }; r.v.set(m, (r.v.get(m) || 0) + p.v); r.n.set(m, (r.n.get(m) || 0) + 1); by.set(p.cat, r); }
  return { months: use, by };
}

// one category: returns null when there is nothing to base a budget on
export function predictCategory(months, vals, counts, ym = thisMonth(), cls = 'want') {
  const xs = months.map((m) => vals.get(m) || 0), active = xs.filter((v) => v > 0);
  if (!active.length) return null;
  const reasons = [], freq = active.length / xs.length, perMonth = sum(months.map((m) => counts.get(m) || 0)) / months.length;
  const last3 = xs.slice(-3), recent = xs.slice(-2);
  // fixed bill: the same amount (within 3%) three months running
  const tail = xs.slice(-3);
  if (tail.length === 3 && tail.every((v) => v > 0) && Math.max(...tail) - Math.min(...tail) <= Math.max(...tail) * 0.03) {
    const v = Math.max(...tail); return { suggest: roundUp(v), low: v, high: v, confidence: 'high', fixed: true, freq, trend: 0, reasons: [`The same ${money(v)} was paid three months in a row, so it looks like a fixed bill.`] };
  }
  const thin = active.length < 3;
  // level: robust and recency weighted. Months far above the typical one are pulled toward it first, so a single holiday does not set the budget.
  const m0 = med(active), mad = med(active.map((v) => Math.abs(v - m0))) || m0 * 0.25, cap = m0 + 3 * 1.4826 * mad;
  const adj = xs.map((v) => (v > 0 ? Math.min(v, cap) : 0));
  let w = 0, acc = 0; adj.forEach((v, i) => { const k = Math.pow(0.5, (adj.length - 1 - i) / 2.5); w += k; acc += k * v; });
  let level = acc / w;
  const occasional = freq < 0.34;
  if (occasional) { level = sum(adj) / xs.length; reasons.push(`Spent in only ${active.length} of ${xs.length} months, so the amount is spread across all months.`); }   // happens rarely: a monthly share, not a full month
  // recent change: the last two months against the four before them
  const prior = xs.slice(-6, -2).filter((v) => v > 0), pm = prior.length >= 2 ? med(prior) : 0;
  let change = 0, stepped = false;
  if (pm > 0 && recent.every((v) => v > 0)) { change = med(recent) / pm - 1; }
  if (Math.abs(change) >= 0.2 && active.length >= 4) {
    const target = med(recent), keep = cls === 'need' ? 0.7 : 0.4;   // essentials follow a real change faster; wants only partly follow a jump
    level = level * (1 - keep) + target * keep; stepped = true;
    reasons.push(change > 0 ? `Spending stepped up about ${Math.round(change * 100)}% in the last two months${cls === 'need' ? '.' : '; the suggestion follows only part of it, since this is not essential.'}` : `Spending has dropped about ${Math.round(-change * 100)}% in the last two months, and the suggestion follows it.`);
  }
  // trend over the last 6 months, damped and capped
  const t6 = xs.slice(-6); let trend = 0;
  if (!stepped && !occasional && t6.filter((v) => v > 0).length >= 4 && level > 0) { trend = clamp(slope(t6) / level, -0.25, 0.25); level *= 1 + trend * 0.5; if (Math.abs(trend) >= 0.06) reasons.push(trend > 0 ? 'The trend over six months is rising.' : 'The trend over six months is falling.'); }
  // season: the same calendar month last year, only when a year or more of history exists
  let sea = 1;
  const ly = shiftMonth(ym, -12), li = months.indexOf(ly);
  if (li >= 0 && months.length >= 12) { const lv = xs[li], base = med(active); if (lv > 0 && base > 0) { const r = clamp(lv / base, 0.6, 1.6), wt = months.length >= 24 ? 1 : 0.25; sea = 1 + (r - 1) * wt * 0.5; if (Math.abs(sea - 1) >= 0.07) reasons.push(sea > 1 ? 'This month was higher than usual last year.' : 'This month was lower than usual last year.'); level *= sea; } }
  // buffer by steadiness: steady spending needs little room; erratic needs more. Needs get more room than wants.
  const cv = active.length >= 3 ? (1.4826 * mad) / (m0 || 1) : 0.4, room = clamp(cv * (cls === 'need' ? 0.6 : cls === 'want' ? 0.3 : 0.2), 0.03, 0.35);
  const top = Math.max(...xs.slice(-3), 0), suggest = Math.min(roundUp(level * (1 + room)), top > 0 && !occasional ? roundUp(top * 1.05) : Infinity), low = roundUp(level), high = roundUp(level * (1 + clamp(cv, 0.1, 0.5)));
  if (cv >= 0.5) reasons.push('Spending here swings a lot from month to month, so the range is wide.');
  const confidence = thin || perMonth < 1 && active.length < 4 ? 'low' : active.length >= 6 && cv < 0.5 ? 'high' : 'medium';
  if (thin) reasons.push(`Only ${active.length} month${active.length === 1 ? '' : 's'} of spending so far, so treat this as a rough start.`);
  if (!reasons.length) reasons.push(`Based on ${active.length} months of spending, weighted toward the recent ones.`);
  return { suggest, low: Math.min(low, suggest), high: Math.max(high, suggest), confidence, fixed: false, occasional, freq, trend, reasons };
}

// a prediction for every category with spending, no filtering: used for the "try" amounts in Budget Setup
export function predictions(db, ym = thisMonth()) {
  const { months, by } = history(db, ym), cats = new Map(expenseCats(db).map((c) => [c.id, c])), out = new Map();
  for (const [id, r] of by) { const c = cats.get(id); const p = c && predictCategory(months, r.v, r.n, ym, classOf(c)); if (p) out.set(id, p); }
  return out;
}
// all suggestions for month ym, compared with the budgets already set
export function suggestBudgets(db, ym = thisMonth()) {
  const { months, by } = history(db, ym), cm = catMap(db), out = [];
  if (!months.length) return { items: [], months: 0 };
  const cats = new Map(expenseCats(db).map((c) => [c.id, c]));
  const totals = []; for (const [id, r] of by) { const c = cats.get(id); if (!c) continue; totals.push([id, sum([...r.v.values()])]); }
  const grand = sum(totals.map((t) => t[1])) || 1; let run = 0; const rank = new Map();   // Pareto: the categories that make up the first 85% of spending
  for (const [id, t] of totals.sort((a, b) => b[1] - a[1])) { rank.set(id, run / grand < 0.85); run += t; }
  const bud = new Map(db.budgets.filter((b) => !b.deleted && b.cat && !b.off && b.amount > 0).map((b) => [b.cat, b.amount]));
  const gb = new Map(db.budgets.filter((b) => !b.deleted && b.group && b.amount > 0).map((b) => [b.group, b.amount]));
  for (const [id, r] of by) {
    const c = cats.get(id); if (!c) continue;
    const p = predictCategory(months, r.v, r.n, ym, classOf(c)); if (!p) continue;
    const cur = bud.get(id) || 0, xs = months.map((m) => r.v.get(m) || 0).slice(-3);
    let action = 'add', note = '';
    if (cur) {
      const over = xs.filter((v) => isOver(v, cur)).length, low = xs.filter((v) => v <= cur * 0.7).length;
      if (cur < p.suggest * 0.9 && over >= 2) { action = 'raise'; note = `Spending went past ${money(cur)} in ${over} of the last 3 months.`; }
      else if (cur > p.suggest * 1.3 && xs.length === 3 && low === 3) { action = 'lower'; note = `Spending stayed under 70% of ${money(cur)} for 3 months.`; }
      else action = 'keep';
    } else if (p.occasional || (!rank.get(id) && p.confidence === 'low')) continue;   // small, thin categories are not worth a budget yet
    else if (!rank.get(id) && p.freq < 0.5) continue;
    if (action === 'keep') continue;
    out.push({ id, name: c.name, group: c.group, cls: classOf(c), current: cur, groupBudget: gb.get(c.group) || 0, action, note, ...p, reasons: note ? [note, ...p.reasons] : p.reasons, size: r.v.size });
  }
  const order = { raise: 0, add: 1, lower: 2 };
  out.sort((a, b) => order[a.action] - order[b.action] || b.suggest - a.suggest);
  return { items: out, months: months.length };
}
