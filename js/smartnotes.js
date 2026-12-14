// Smarter warnings, tips and rewards for the Outlook. Each note is built from YOUR own history (your median, your spread, your own words for groups),
// says what it saw, and ends with something you can do. Nothing here guesses a cause. finance.js passes in the forecast, safe-to-spend and regular payments.
import { partsBetween, shiftMonth, daysInMonth, thisMonth, today, fmt, HOME } from './core.js';
import { DAY_MS, addDays } from './time.js';
import { sum, clamp } from './basics.js';
import { median, mad, quantile } from './stats.js';

export const SMART = { runwayMin: 2, subsShareWarn: 0.15, paceZ: 1.5, paceMinRel: 0.25, paceMinAmt: 1500, smallQ: 0.25, smallMinCount: 15, smallShare: 0.05, bigShare: 0.25, noSpendMin: 4, streakMin: 3, saveGood: 0.2, fundWarn: 1, fundGood: 3, billsDays: 7 };
const gap = (a, b) => Math.round((new Date(a) - new Date(b)) / DAY_MS);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function smartNotes(db, ym, ctx) {
  const now = today(), money = (n) => fmt(n, HOME, { round: true }), out = [], { f, sts, rec } = ctx, inc = f.incomeAvg || 0;
  const add = (tone, key, text, pri = 5) => out.push({ tone, key, text, pri });
  const months = [1, 2, 3, 4, 5, 6].map((i) => shiftMonth(ym, -i));
  const mTot = (m, kind) => sum(partsBetween(db, `${m}-01`, `${m}-31`).filter((p) => p.kind === kind).map((p) => p.v));
  const spent = months.map((m) => mTot(m, 'expense')), earned = months.map((m) => mTot(m, 'income'));

  // 1. runway: will the cash you hold last until the next payday at your usual pace?
  if (sts && sts.typical > 0 && sts.have > 0) {
    const days = sts.have / sts.typical;
    if (sts.tone === 'short') add('warn', 'bills-short', `Bills due before ${sts.end} add up to ${money(sts.owe)}, which is ${money(-sts.free)} more than the ${money(sts.have)} you hold in cash and bank accounts. Move money in or push a payment before it is due.`, 1);
    else if (days < sts.days && days < 60) add('warn', 'runway', `At your usual ${money(sts.typical)} a day, what you hold lasts about ${plural(Math.floor(days), 'day')}, but the next payday is in ${plural(sts.days, 'day')}. About ${money(sts.typical - sts.have / sts.days)} less a day gets you there.`, 2);
  }
  // 2. regular payments: what they cost a month and a year, and the one to look at first
  const steady = (rec || []).filter((r) => r.monthly > 0);
  if (steady.length >= 1) {
    const tot = sum(steady.map((r) => r.monthly)), big = steady[0];
    const share = inc > 0 ? tot / inc : 0;
    add(share >= SMART.subsShareWarn ? 'warn' : 'note', 'recurring', `${plural(steady.length, 'regular payment')} ${steady.length === 1 ? 'takes' : 'take'} about ${money(tot)} a month${inc > 0 ? ` (${Math.round(share * 100)}% of usual income)` : ''}. ${steady.length === 1 ? `It is ${big.name}` : `The biggest is ${big.name}`} at ${money(big.monthly)} a month. Dropping it would free ${money(big.monthly * 12)} a year.`, share >= SMART.subsShareWarn ? 2 : 6);
  }
  // 3. bills due soon
  const soon = (rec || []).filter((r) => r.next >= now && gap(r.next, now) <= SMART.billsDays);
  if (soon.length) add('note', 'bills-soon', `${plural(soon.length, 'regular payment')} should land in the next ${SMART.billsDays} days, about ${money(sum(soon.map((r) => r.amount)))} in all (${soon.slice(0, 3).map((r) => r.name).join(', ')}${soon.length > 3 ? ' and more' : ''}).`, 3);
  // 4. a group on pace to run well above its own usual month
  const done = months.slice(0, 4), day = +now.slice(8, 10), frac = ym === thisMonth() ? clamp(day / daysInMonth(ym), 0.2, 1) : 1;
  const byG = (m) => { const o = new Map(); for (const p of partsBetween(db, `${m}-01`, ym === m ? now : `${m}-31`)) if (p.kind === 'expense') o.set(p.group, (o.get(p.group) || 0) + p.v); return o; };
  if (ym === thisMonth() && day >= 8) {
    const curG = byG(ym), hist = done.map(byG), hot = [];
    for (const [g, v] of curG) {
      const past = hist.map((h) => h.get(g) || 0), med = median(past), sp = mad(past) || med * 0.2, proj = v / frac;
      if (past.filter((x) => x > 0).length >= 3 && med >= SMART.paceMinAmt && proj > med + SMART.paceZ * sp && proj / med - 1 >= SMART.paceMinRel) hot.push({ g, proj, med, rel: proj / med - 1 });
    }
    hot.sort((a, b) => b.rel - a.rel);
    if (hot[0]) add('warn', 'pace', `${hot[0].g} is on pace for ${money(hot[0].proj)} this month, ${Math.round(hot[0].rel * 100)}% above your usual ${money(hot[0].med)}. Holding it at your usual leaves ${money(hot[0].proj - hot[0].med)} for something else.`, 2);
  }
  // 5. many small purchases that add up
  const from = addDays(now, -29), recent = partsBetween(db, from, now).filter((p) => p.kind === 'expense'), all90 = partsBetween(db, addDays(now, -89), now).filter((p) => p.kind === 'expense').map((p) => p.v);
  if (all90.length >= 40) {
    const cut = quantile(all90, SMART.smallQ), small = recent.filter((p) => p.v <= cut), tot = sum(recent.map((p) => p.v)), st = sum(small.map((p) => p.v));
    if (cut > 0 && small.length >= SMART.smallMinCount && tot > 0 && st / tot >= SMART.smallShare) add('note', 'small', `${plural(small.length, 'small purchase')} of ${money(cut)} or less added up to ${money(st)} in the last 30 days (${Math.round(st / tot * 100)}% of your spending). Small ones are easy to miss. Pick the one you would not miss.`, 5);
    // 6. one big purchase that shaped the month
    const big = [...recent].sort((a, b) => b.v - a.v)[0];
    if (big && tot > 0 && big.v / tot >= SMART.bigShare && recent.length >= 10) add('note', 'big', `One purchase, ${big.t.name || 'an expense'} (${money(big.v)}), is ${Math.round(big.v / tot * 100)}% of the last 30 days. Without it the month looks ${money(tot - big.v)}. Worth a look before you call the month high.`, 6);
  }
  // 7. days with nothing spent, and the current run
  const first = (db.txs || []).filter((t) => !t.deleted).map((t) => t.date.slice(0, 10)).sort()[0];
  const last = (db.txs || []).filter((t) => !t.deleted).map((t) => t.date.slice(0, 10)).sort().pop();
  if (first && last && gap(now, last) <= 3) {   // only while you are logging, so a quiet app is not read as a quiet month
    const days = new Set(recent.map((p) => p.t.date.slice(0, 10))); let free = 0, run = 0, counting = true;
    for (let i = 0; i < 30; i++) { const d = addDays(now, -i); if (d < first) break; if (!days.has(d)) { free++; if (counting) run++; } else counting = false; }
    if (run >= SMART.streakMin) add('good', 'streak', `${plural(run, 'day')} in a row with nothing spent logged. Keep it to a week and you will have beaten your own pace.`, 4);
    else if (free >= SMART.noSpendMin) add('good', 'nospend', `${plural(free, 'day')} in the last 30 had no spending logged. Each one is room for the days you do spend.`, 6);
  }
  // 8. what you keep: savings rate against the 3 months before
  const s3 = sum(spent.slice(0, 3)), e3 = sum(earned.slice(0, 3)), s3b = sum(spent.slice(3, 6)), e3b = sum(earned.slice(3, 6));
  if (e3 > 0) {
    const rate = (e3 - s3) / e3, before = e3b > 0 ? (e3b - s3b) / e3b : null;
    if (rate < 0) add('warn', 'save-neg', `Over the last 3 full months you spent ${money(s3 - e3)} more than came in. Savings or credit covered it. One steady cut beats a one-off squeeze.`, 1);
    else if (rate >= SMART.saveGood) add('good', 'save-good', `You kept ${Math.round(rate * 100)}% of what came in over the last 3 full months${before != null && rate - before >= 0.03 ? (before < 0 ? ', a turnaround from the 3 months before, when more went out than came in' : `, up from ${Math.round(before * 100)}% before`) : ''}. That is ${money(e3 - s3)} you did not spend.`, 3);
    else if (before != null && rate - before >= 0.05) add('good', 'save-up', `Your saving rate rose from ${before < 0 ? 'below zero' : `${Math.round(before * 100)}%`} to ${Math.round(rate * 100)}% over the last 3 full months. Whatever you changed is working.`, 4);
    // 9. months in a row spending less than came in
    let run = 0; for (let i = 0; i < 6; i++) { if (earned[i] > 0 && spent[i] < earned[i]) run++; else break; }
    if (run >= SMART.streakMin && rate >= 0 && rate < SMART.saveGood) add('good', 'under', `${run} full months in a row you spent less than came in. A habit worth protecting.`, 5);
  }
  // 10. emergency cushion: months of spending the cash you hold would cover
  const avg = spent.slice(0, 3).filter((x) => x > 0), mo = avg.length ? sum(avg) / avg.length : 0;
  if (sts && mo > 0 && sts.have > 0) {
    const m = sts.have / mo;
    if (m < SMART.fundWarn) add('warn', 'cushion-low', `Cash and bank accounts cover about ${(Math.round(m * 10) / 10)} of a month of your usual spending (${money(mo)}). One unplanned bill could dent it. A first target is one full month, ${money(mo - sts.have)} more.`, 3);
    else if (m >= SMART.fundGood) add('good', 'cushion-good', `Cash and bank accounts cover about ${Math.floor(m)} months of your usual spending. That is a real cushion. Money above it can work harder in savings or investing.`, 5);
  }
  return out.sort((a, b) => a.pri - b.pri);
}
