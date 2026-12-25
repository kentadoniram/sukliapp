// Where the shared statistics appear outside Cash Flow: budgets, account balances, net worth, investment prices and entry lists.
import { live, balances, fmt, money, HOME, homeFx, monthParts, monthLabel, shiftMonth, thisMonth, daysInMonth } from './core.js';
import { accountHistory, isLiability } from './finance.js';
import { budgetStatus } from './budgetsetup.js';
import { esc } from './ui.js';
import { ui, coll } from './screens.js';
import { mean, median, stdev, skewness, sum } from './stats.js';
import { today } from './rolling.js';
import { MIN_SHAPE, tile, tiles, stable, percent, shapeBlock, modeText, autocorrBlock, growthTile, skewWord } from './statkit.js';

// a statistics card that starts closed
export function statCard(id, title, body, lite = false) {
  if (ui.collapsed[id] === undefined) ui.collapsed[id] = true;
  return coll(id, title, body, '', lite);
}
const firstDay = (db) => live(db.txs).reduce((m, t) => (t.date < m ? t.date : m), '9999-99-99').slice(0, 10);
// finished months with records, oldest first. The month your records begin in counts only if they begin in its first 3 days.
function finishedMonths(first, max, before = thisMonth()) {
  const out = []; if (!/^\d/.test(first) || first.startsWith('9999')) return out;
  let m = first.slice(0, 7); if (+first.slice(8, 10) > 3) m = shiftMonth(m, 1);
  for (; m < before; m = shiftMonth(m, 1)) out.push(m);
  return out.slice(-max);
}
const monthEnd = (ym) => `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`;

// ---- budgets: how each budgeted category has really behaved, month by month ----
export function budgetStats(db, ym) {
  const list = budgetStatus(db, ym); if (!list.length) return '';
  const months = finishedMonths(firstDay(db), 12, ym < thisMonth() ? ym : thisMonth());
  if (months.length < 3) return statCard('b-stats', 'Budget Statistics', `<p class="empty">Needs at least 3 finished months. You have ${months.length}.</p>`);
  const parts = months.map((m) => monthParts(db, m).filter((p) => p.kind === 'expense'));
  const blocks = list.map((x) => {
    const mine = parts.map((ps) => ps.filter((p) => (x.kind === 'cat' ? `c:${p.cat}` === x.key : p.group === x.group))), v = mine.map((ps) => sum(ps.map((p) => p.v)));
    const amounts = mine.flat().map((p) => p.v), avg = mean(v), over = v.filter((n) => n - x.budget > 0.005).length, gap = avg - x.budget, cv = avg > 0 ? stdev(v) / avg : null;
    const md = modeText(amounts, money), sk = v.length >= MIN_SHAPE ? skewness(v) : null;
    const read = !amounts.length ? 'Nothing was spent here in these months.'
      : `${over > v.length / 2 ? 'Over the budget in most months, so the budget may be too low.' : over ? 'Over the budget now and then.' : 'Stayed within the budget every month.'} ${cv === null ? '' : cv < 0.15 ? 'Spending is steady.' : cv < 0.35 ? 'Spending swings moderately.' : 'Spending swings a lot.'}`;
    return `<h3>${esc(x.label)}</h3>${tiles([tile('Typical month (median)', money(median(v))), tile('Average against budget', `${gap > 0 ? '+' : '−'}${money(Math.abs(gap))}`, gap > 0 ? 'above on average' : 'below on average'), tile('Months over', `${over} of ${v.length}`), tile('Swing (CV)', cv === null ? '—' : `${Math.round(cv * 100)}%`), tile('Most common amount', md.value, md.note), tile('Skewness of months', sk === null ? '—' : sk.toFixed(2), sk === null ? `needs ${MIN_SHAPE} months that differ` : skewWord(sk))])}<p class="hint">${read}</p>`;
  }).join('');
  return statCard('b-stats', 'Budget Statistics', `<p class="hint">${esc(monthLabel(months[0]))} to ${esc(monthLabel(months[months.length - 1]))}, against today's budget amounts (earlier budget amounts are not kept).</p>${blocks}`);
}

// ---- a balance over month ends (a level, so a month without entries keeps the balance it had) ----
function levelStats(points, show, noun) {
  if (points.length < 3) return `<p class="empty">Needs at least 3 finished months of history. You have ${points.length}.</p>`;
  const diff = points.slice(1).map((p, i) => p.v - points[i].v), up = diff.filter((d) => d > 0.005).length, down = diff.filter((d) => d < -0.005).length;
  const signed = (n) => `${n < -0.005 ? '−' : n > 0.005 ? '+' : ''}${show(Math.abs(n))}`;
  return `${tiles([growthTile(points), tile('Usual change a month', signed(median(diff)), 'median'), tile('Average change a month', signed(mean(diff))), tile('Standard deviation of change', show(stdev(diff))), tile('Months up / down', `${up} / ${down}`, `of ${diff.length}`)])}
    <h3>Shape of the Monthly Changes</h3>${shapeBlock(diff, signed, 'monthly changes')}
    <h3>Does One Month Predict the Next?</h3>${autocorrBlock(diff, [[1, '1 month'], [3, '3 months'], [12, '12 months']], 'monthly changes')}
    <p class="hint">Month-end ${noun}, ${points[0].d} to ${points[points.length - 1].d}. Growth here includes money you added or took out; it is not an investment return.</p>`;
}
export function accountStats(db, a) {
  const hist = accountHistory(db, a.id); if (!hist.length) return '';
  const asc = [...hist].reverse(), open = a.open || 0, debt = isLiability(a) || a.type === 'card';
  const since = hist.opening && hist.opening.date < asc[0].t.date.slice(0, 10) ? hist.opening.date : asc[0].t.date.slice(0, 10);
  let k = 0, bal = hist.opening ? 0 : open;
  const points = finishedMonths(since, 60).map((m) => { const end = monthEnd(m); while (k < asc.length && asc[k].t.date.slice(0, 10) <= end) bal = asc[k++].bal; const level = k === 0 && hist.opening && hist.opening.date <= end ? open : bal; return { d: end, v: debt ? -level : level }; });
  const show = (n) => fmt(n, a.cur);
  const amounts = asc.filter((h) => h.t.kind !== 'transfer' && !h.t.reval).map((h) => Math.abs(h.d)).filter((v) => v > 0);
  return statCard(`as-${a.id}`, debt ? 'Debt Statistics' : 'Balance Statistics', `${levelStats(points, show, debt ? 'amount owed' : 'balance')}<h3>Entry Amounts on This Account</h3>${shapeBlock(amounts, show)}`);
}
export function netWorthStats(db) {
  const accts = live(db.accounts);
  const points = finishedMonths(firstDay(db), 36).map((m) => { const b = balances(db, `${monthEnd(m)} 23:59:59`); return { d: monthEnd(m), v: sum(accts.map((a) => (b.get(a.id) || 0) * (homeFx(db, a.cur) || 0))) }; });
  return statCard('acc-stats', 'Net Worth Statistics', `${levelStats(points, (n) => fmt(n, HOME, { round: true }), 'net worth')}<p class="hint">Other currencies are converted at today's rates.</p>`);
}

// ---- investment prices: returns over whole, evenly spaced periods ----
const weekOf = (d) => Math.floor((Date.parse(`${d}T00:00:00Z`) / 864e5 + 3) / 7);
const monthNo = (d) => +d.slice(0, 4) * 12 + +d.slice(5, 7);
// return between neighbouring periods that both have a price (a gap is never filled with a made-up zero); `run` is the newest unbroken stretch
function returnsBy(points, key, now) {
  const last = new Map(); for (const p of points) if (key(p.d) < key(now)) last.set(key(p.d), p.v);
  const keys = [...last.keys()].sort((a, b) => a - b), all = []; let run = [];
  for (let i = 1; i < keys.length; i++) { if (keys[i] - keys[i - 1] !== 1) { run = []; continue; } const r = last.get(keys[i]) / last.get(keys[i - 1]) - 1; all.push(r); run.push(r); }
  return { all, run };
}
export function priceStats(db, cur) {
  const tk = (db.settings.tickers || {})[cur] || {}, hist = (tk.history || []).filter((p) => p && p.price > 0 && p.date).slice().sort((x, y) => (x.date + (x.ts || 0) < y.date + (y.ts || 0) ? -1 : 1));
  if (hist.length < 2) return '<p class="empty">Price statistics need more price history (live prices, your updates or trades).</p>';
  const quote = hist[hist.length - 1].quote, points = hist.filter((p) => p.quote === quote).map((p) => ({ d: p.date, v: p.price }));
  const now = today(), options = [['month', 'monthly', monthNo], ['week', 'weekly', weekOf], ['day', 'daily', (d) => Date.parse(`${d}T00:00:00Z`) / 864e5]].map(([unit, word, key]) => ({ unit, word, ...returnsBy(points, key, now) }));
  const pick = options.find((o) => o.all.length >= 12) || options.reduce((a, b) => (b.all.length > a.all.length ? b : a));
  const first = points[0], latest = points[points.length - 1], total = first.v > 0 ? latest.v / first.v - 1 : null;
  const head = tiles([growthTile(points, 'CAGR of the price'), tile('Price change', percent(total), `${first.d} to ${latest.d}`), ...(pick.all.length >= 2 ? [tile(`Typical ${pick.word} move`, percent(median(pick.all)), 'median'), tile(`Volatility (${pick.word})`, `${(stdev(pick.all) * 100).toFixed(1)}%`, 'standard deviation of returns')] : [])]);
  if (pick.all.length < 2) return `${head}<p class="hint">Return statistics need prices in neighbouring days, weeks or months.</p>`;
  return `${head}<h3>Shape of ${pick.word[0].toUpperCase() + pick.word.slice(1)} Returns</h3>${shapeBlock(pick.all, percent, `${pick.word} returns`)}
    <h3>Do Moves Carry Over?</h3>${autocorrBlock(pick.run, [[1, `1 ${pick.unit}`], [4, `4 ${pick.unit}s`]], `unbroken ${pick.word} returns`)}
    <p class="hint">From recorded prices in ${esc(quote || 'USD')}, so exchange rates are not in these figures. The running ${pick.unit} is left out. Past prices do not predict future ones.</p>`;
}

// ---- any list of entries (a category, a group, a merchant, an amount range) ----
export function listStats(parts) {
  const by = new Map(); for (const p of parts) by.set(p.t.id, (by.get(p.t.id) || 0) + (p.kind === 'income' ? p.v : -p.v));
  const values = [...by.values()].map(Math.abs).filter((v) => v > 0);
  if (values.length < MIN_SHAPE) return '';
  return statCard('txl-stats', 'Statistics of These Entries', shapeBlock(values, money), true);
}
