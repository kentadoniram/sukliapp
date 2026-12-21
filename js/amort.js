// Amortization: how each payment of a loan splits into interest and principal, and charts that show where the big chunks go.
// Pure maths (amortSchedule, amortFacts) is kept apart from the drawing (amortHtml) so it can be tested without a page.
import { loanCalc } from './loancalc.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MAX_COLS = 36, W = 320, H = 120, PAD = 6;

// one row per month: what is paid, how much of it is interest, how much is principal, and what is still owed after it
export function amortSchedule({ principal, rate, months }) {
  const P = +principal || 0, n = Math.max(1, Math.round(months) || 1), r = (+rate || 0) / 100 / 12, { monthly } = loanCalc({ principal: P, rate, months: n });
  const rows = []; let bal = P, cumI = 0;
  for (let k = 1; k <= n; k++) {
    const i = k === n && r > 0 ? Math.min(bal * r, monthly) : bal * r, pr = k === n ? bal : Math.min(bal, monthly - i);
    bal = Math.max(0, bal - pr); cumI += i; rows.push({ n: k, pay: i + pr, interest: i, principal: pr, balance: bal, cumInterest: cumI });
  }
  return { rows, monthly, totalInterest: cumI, principal: P };
}

// the sentences worth reading: what the first payment buys, when principal overtakes interest, when half the interest is behind you
export function amortFacts(sch) {
  const { rows, totalInterest } = sch, first = rows[0], n = rows.length;
  const cross = rows.find((x) => x.principal >= x.interest), half = rows.find((x) => x.cumInterest >= totalInterest / 2);
  return {
    firstInterestPct: first && first.pay > 0 ? (first.interest / first.pay) * 100 : 0,
    first, lastInterestPct: rows[n - 1] && rows[n - 1].pay > 0 ? (rows[n - 1].interest / rows[n - 1].pay) * 100 : 0,
    crossAt: cross ? cross.n : 0,                           /* 0 = principal is the bigger part from the first payment */
    interestFirst: !!first && first.interest > first.principal,
    halfAt: half ? half.n : n, halfPct: half ? (half.n / n) * 100 : 100,
    n,
  };
}

// group months into at most MAX_COLS columns (a 30-year loan would otherwise be 360 slivers)
function buckets(rows) {
  const size = Math.max(1, Math.ceil(rows.length / MAX_COLS)), out = [];
  for (let i = 0; i < rows.length; i += size) { const g = rows.slice(i, i + size); out.push({ from: g[0].n, to: g[g.length - 1].n, interest: g.reduce((s, x) => s + x.interest, 0), principal: g.reduce((s, x) => s + x.principal, 0), balance: g[g.length - 1].balance, cum: g[g.length - 1].cumInterest }); }
  return { size, cols: out };
}
const span = (b) => (b.from === b.to ? `Payment ${b.from}` : `Payments ${b.from}–${b.to}`);

// done = how many payments are already made (draws a "you are here" mark); fees = upfront fees, shown in the split bar
export function amortHtml(L, fmt, { done = 0, fees = 0 } = {}) {
  const sch = amortSchedule(L); if (!(sch.principal > 0)) return '';
  const f = amortFacts(sch), { size, cols } = buckets(sch.rows), cw = (W - PAD * 2) / cols.length, top = Math.max(...cols.map((c) => c.interest + c.principal), 1), ph = H - 18;
  const bars = cols.map((c, i) => {
    const x = PAD + i * cw, hi = (c.interest / top) * ph, hp = (c.principal / top) * ph, past = done >= c.to;
    return `<g class="amcol${past ? ' done' : ''}" data-tip="${esc(`${span(c)}: interest ${fmt(c.interest)}, principal ${fmt(c.principal)}`)}"><rect x="${x}" y="0" width="${cw}" height="${H}" class="th"/>
      <rect x="${x + 1}" y="${ph - hp - hi}" width="${Math.max(1, cw - 2)}" height="${Math.max(0, hi)}" class="ami"/><rect x="${x + 1}" y="${ph - hp}" width="${Math.max(1, cw - 2)}" height="${Math.max(0, hp)}" class="amp"/></g>`;
  }).join('');
  const lab = (i, anchor) => `<text x="${anchor === 'end' ? W - PAD : PAD}" y="${H - 3}" text-anchor="${anchor}" class="axis">${i}</text>`;
  const x2 = (k) => PAD + ((k - 0.5) / sch.rows.length) * (W - PAD * 2), y2 = (v, mx) => PAD + (1 - v / mx) * (H - 18 - PAD);
  const bmax = Math.max(sch.principal, sch.totalInterest, 1), line = (key, mx) => `M${PAD} ${y2(key === 'balance' ? sch.principal : 0, mx).toFixed(1)}` + sch.rows.filter((_, i) => i % Math.ceil(sch.rows.length / 120) === 0 || i === sch.rows.length - 1).map((x) => `L${x2(x.n).toFixed(1)} ${y2(x[key], mx).toFixed(1)}`).join('');
  const crossX = f.crossAt ? x2(f.crossAt) : 0, nowX = done > 0 && done < sch.rows.length ? x2(done) : 0;
  const total = sch.principal + sch.totalInterest + (+fees || 0), pc = (v) => `${((v / total) * 100).toFixed(1)}%`;
  const say = [
    f.interestFirst ? `In your first payment ${Math.round(f.firstInterestPct)}% (${fmt(f.first.interest)}) goes to interest and only ${fmt(f.first.principal)} reduces what you owe.` : `In your first payment ${Math.round(f.firstInterestPct)}% (${fmt(f.first.interest)}) is interest and ${fmt(f.first.principal)} reduces what you owe.`,
    f.crossAt > 1 ? `Principal first becomes the bigger part at payment ${f.crossAt} of ${f.n}. Until then, most of each payment is the cost of borrowing.` : '',
    sch.totalInterest > 0 ? `Half of all the interest (${fmt(sch.totalInterest / 2)}) is already paid by payment ${f.halfAt}, ${Math.round(f.halfPct)}% of the way through. The last payment is only ${Math.round(f.lastInterestPct)}% interest.` : '',
    sch.totalInterest > 0 ? 'Paying extra early on cuts the most interest, because early payments carry the most.' : '',
  ].filter(Boolean);
  const yearly = []; for (let y = 0; y * 12 < sch.rows.length; y++) { const g = sch.rows.slice(y * 12, y * 12 + 12); yearly.push(`<tr><th>${y + 1}</th><td>${fmt(g.reduce((s, x) => s + x.interest, 0))}</td><td>${fmt(g.reduce((s, x) => s + x.principal, 0))}</td><td>${fmt(g[g.length - 1].balance)}</td></tr>`); }
  return `<div class="amort">
    <h3>Where your payments go</h3>
    <div class="amkey"><span><i class="ami"></i>Interest</span><span><i class="amp"></i>Principal</span>${done ? '<span><i class="amd"></i>Already paid</span>' : ''}</div>
    <svg class="chart amchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Interest and principal in each payment">${bars}${lab(`1`, 'start')}${lab(`${f.n}`, 'end')}${size > 1 ? `<text x="${W / 2}" y="${H - 3}" text-anchor="middle" class="axis">each bar = ${size} payments</text>` : ''}</svg>
    <h3>What you owe and the interest you have paid</h3>
    <div class="amkey"><span><i class="amb"></i>Still owed</span><span><i class="ami"></i>Interest paid so far</span></div>
    <svg class="chart amchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance falling and interest adding up"><path d="${line('balance', bmax)}" class="aml bal"/><path d="${line('cumInterest', bmax)}" class="aml int"/>${crossX ? `<line x1="${crossX}" x2="${crossX}" y1="${PAD}" y2="${H - 18}" class="amx"/><text x="${crossX}" y="${H - 6}" text-anchor="${crossX > W / 2 ? 'end' : 'start'}" class="axis">${crossX > W / 2 ? '' : ' '}principal passes interest${crossX > W / 2 ? ' ' : ''}</text>` : ''}${nowX ? `<line x1="${nowX}" x2="${nowX}" y1="${PAD}" y2="${H - 18}" class="amnow"/>` : ''}${lab('1', 'start')}${lab(`${f.n}`, 'end')}</svg>
    <h3>How your repayment splits</h3>
    <svg class="amsplit" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="Share of principal, interest and fees"><rect x="0" width="${(sch.principal / total) * 100}" height="8" class="amp"/><rect x="${(sch.principal / total) * 100}" width="${(sch.totalInterest / total) * 100}" height="8" class="ami"/>${fees > 0 ? `<rect x="${((sch.principal + sch.totalInterest) / total) * 100}" width="${(fees / total) * 100}" height="8" class="amf"/>` : ''}</svg>
    <ul class="calfacts"><li><span><i class="amp"></i>Principal (what you borrowed)</span><b>${fmt(sch.principal)} · ${pc(sch.principal)}</b></li><li><span><i class="ami"></i>Interest</span><b>${fmt(sch.totalInterest)} · ${pc(sch.totalInterest)}</b></li>${fees > 0 ? `<li><span><i class="amf"></i>Upfront fees</span><b>${fmt(fees)} · ${pc(fees)}</b></li>` : ''}</ul>
    ${say.map((t) => `<p class="amnote">${esc(t)}</p>`).join('')}
    <details class="amyear"><summary>Year by year</summary><table><thead><tr><th>Year</th><th>Interest</th><th>Principal</th><th>Owed at end</th></tr></thead><tbody>${yearly.join('')}</tbody></table></details>
    <p class="hint">An estimate from the standard monthly formula. Your lender’s schedule is the one that counts.</p></div>`;
}
