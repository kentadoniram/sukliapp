// Spendable this month: what is really yours to spend until the month ends, with two income scenarios.
// Cash you hold now is real. Income that has not arrived is only a projection, so it is shown on its own line and never added to "available now".
import { get, nowStamp, thisMonth, daysInMonth, fmt, HOME, monthLabel } from './core.js';
import { safeToSpend } from './safe.js';
import { detectRecurring } from './finance.js';
import { needsOutlook } from './dailyneeds.js';
import { totals } from './insights.js';
import { shiftMonth } from './core.js';
import { ACT, sheet, esc } from './ui.js';
import { button } from './components.js';

const m = (n) => fmt(n, HOME, { round: true });
const pctile = (list, q) => { const a = [...list].sort((x, y) => x - y); if (!a.length) return 0; const i = (a.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); };

export function monthSpendable(db, now = nowStamp().slice(0, 10)) {
  const ym = now.slice(0, 7), eom = `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`;
  const safe = safeToSpend(db), received = totals(db, ym, 'income').total, spent = totals(db, ym, 'expense').total;
  // bills that repeat and still fall before the month ends (skip any the person already listed by hand)
  const listed = new Set(safe.items.map((x) => x.name.toLowerCase()));
  const recurring = detectRecurring(db, now).filter((r) => r.next >= now && r.next <= eom && !listed.has(String(r.name).toLowerCase())).map((r) => ({ name: r.name, amount: r.amount, due: r.next }));
  const recurringTotal = recurring.reduce((s, r) => s + r.amount, 0);
  let needs = 0, daysLeft = 0; try { const o = needsOutlook(db, ym); if (o) { needs = o.reserve; daysLeft = o.daysLeft; } } catch { /* no estimate */ }
  // what a month of income has looked like: the last 6 full months that had any
  const hist = []; for (let i = 1; i <= 6; i++) { const v = totals(db, shiftMonth(ym, -i), 'income').total; if (v > 0.5) hist.push(v); }
  const have = hist.length >= 2;
  const total = { best: have ? pctile(hist, 0.75) : 0, worst: have ? Math.min(...hist) : 0 };   // optimistic but reasonable = 3 in 4 months were this or less; conservative = your lowest month
  const scen = {};
  for (const k of ['best', 'worst']) {
    const toCome = have ? Math.max(0, total[k] - received) : 0;
    scen[k] = { month: total[k], toCome, spendable: availableNow(safe, recurringTotal, needs) + toCome };
  }
  // this month's own money: what came in minus what went out, less what still has to be paid before the month ends
  const net = received - spent, monthLeft = net - safe.committed - recurringTotal - needs, now_ = availableNow(safe, recurringTotal, needs);
  return { ym, eom, income: received, spent, net, monthLeft, carry: now_ - monthLeft, cash: safe.money, liabilities: safe.items, committed: safe.committed, recurring, recurringTotal, needs, daysLeft, received, have, months: hist.length,
    now: availableNow(safe, recurringTotal, needs), best: scen.best, worst: scen.worst };
}
const availableNow = (safe, recurringTotal, needs) => safe.money - safe.committed - recurringTotal - needs;

const tone = (n) => (n < 0 ? ' class="neg"' : '');
export function monthSpendableHtml(db) {
  const s = monthSpendable(db);
  const li = (l, v, sub = '') => `<li><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><b${tone(v)}>${v < 0 ? '−' : ''}${m(Math.abs(v))}</b></li>`;
  const out = (l, v, sub = '') => `<li><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><b>−${m(v)}</b></li>`;
  const col = (name, sc) => `<div class="ms-col"><span class="ms-k">${name}</span><b${tone(sc.spendable)}>${sc.spendable < 0 ? '−' : ''}${m(Math.abs(sc.spendable))}</b><small>${s.have ? `if ${m(sc.month)} comes in this month` : 'needs 2 months of income history'}</small></div>`;
  const bridge = `<h3 class="subh">This Month's Net Income</h3>
    <ul class="calfacts ms-list">${li('Income received (actual)', s.income)}${out('Expenses so far (actual)', s.spent)}${li('<b>Net income so far</b>', s.net, 'income minus expenses')}
      ${s.committed > 0 ? out('Cards, loans and bills still owed', s.committed) : ''}
      ${s.recurringTotal > 0 ? out('Repeating bills still to come', s.recurringTotal) : ''}
      ${s.needs > 0 ? out('Usual daily needs', s.needs, `${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left`) : ''}
      ${li('<b>Left from this month\'s own money</b>', s.monthLeft)}
      ${li('Money carried over from before', s.carry, 'balances minus this month\'s net')}
      ${li('<b>Available now</b>', s.now, 'what you can spend until month end')}</ul>`;
  return `<p class="hint">For ${esc(monthLabel(s.ym))} only, up to ${esc(s.eom)}. Money you hold today is real. Income that has not arrived yet is only a projection and is kept separate.</p>
    ${bridge}
    <h3 class="subh">Actual Money (Cash in Hand)</h3>
    <ul class="calfacts ms-list">${li('Cash, bank and e-wallet', s.cash)}
      ${s.liabilities.map((x) => out(esc(x.name), x.amount, esc(x.kind))).join('')}
      ${s.recurring.map((r) => out(esc(r.name), r.amount, `repeats, due ${esc(r.due)}`)).join('')}
      ${s.needs > 0 ? out('Usual daily needs', s.needs, `${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left`) : ''}
      ${li('<b>Available now</b>', s.now, 'no projected income')}</ul>
    <h3 class="subh">Projected Income (Not Received)</h3>
    <ul class="calfacts ms-list">${li('Income received this month', s.received)}
      ${s.have ? `${li('Best case: still to come', s.best.toCome, `${m(s.best.month)} in the month`)}${li('Worst case: still to come', s.worst.toCome, `${m(s.worst.month)} in the month`)}` : '<li><span>Not enough history to project income yet. Two months with income are needed.</span><b></b></li>'}</ul>
    <h3 class="subh">Spendable This Month</h3>
    <div class="ms-cols">${col('Worst case', s.worst)}${col('Best case', s.best)}</div>
    <p class="hint">${s.have ? `Best case is a month like the better ones of your last ${s.months} (3 in 4 were lower). Worst case is a month like your lowest.` : ''} The line to rely on is Available now. Anything above it depends on income that has not been paid yet.</p>`;
}
ACT['sp-month'] = () => { sheet(monthSpendableHtml(get()), { title: 'Spendable This Month' }); };
export const monthSpendButton = () => button({ label: 'This month: best and worst case', kind: 'link', cls: 'sp-month', act: 'sp-month' });
