// The little charts on Quick Glance cards (and in the notification list's insights). Each one says what it shows: a legend with the real amounts, labels at both ends, and one highlighted point.
import { compact, moneyR as money } from './core.js';
import { esc } from './ui.js';

const W = 320, H = 96, PAD = 6;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (ym) => MON[(+String(ym).slice(5, 7) || 1) - 1];
const legend = (items) => `<div class="gc-legend">${items.map(([cls, label, val]) => `<span class="gc-key"><i class="gc-sw ${cls}"></i>${esc(label)}${val != null ? ` <b>${esc(val)}</b>` : ''}</span>`).join('')}</div>`;
const axis = (a, b, mid) => `<div class="gc-axis"><span>${esc(a)}</span>${mid ? `<span>${esc(mid)}</span>` : ''}<span>${esc(b)}</span></div>`;
const grid = () => [0.25, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${(H * f).toFixed(1)}" y2="${(H * f).toFixed(1)}" class="gc-grid"/>`).join('');

// bars over time; the last bar is the one the sentence is about. ref = a dashed reference line (an average).
export function barsChart(vals, { from, to, key, ref, refLabel, label }) {
  const neg = vals.some((v) => v < 0), mx = Math.max(...vals.map(Math.abs), 1), n = vals.length, gap = n > 14 ? 2 : 6, bw = (W - gap * (n - 1)) / n;
  const base = neg ? H / 2 : H - PAD, room = neg ? H / 2 - PAD : H - PAD * 2, y = (v) => (v < 0 ? base : base - Math.max(2, Math.abs(v) / mx * room));
  const bars = vals.map((v, i) => { const h = Math.max(2, Math.abs(v) / mx * room); return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(v < 0 ? base : base - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(4, bw / 2).toFixed(1)}" class="gc-bar${i === n - 1 ? ' hi' : ''}${v < 0 ? ' neg' : ''}"/>`; }).join('');
  const rl = ref > 0 ? `<line x1="0" x2="${W}" y1="${(base - ref / mx * room).toFixed(1)}" y2="${(base - ref / mx * room).toFixed(1)}" class="gc-ref"/>` : '';
  return `<figure class="gc" role="img" aria-label="${esc(label)}">${legend([['hi', key[0], key[1]], ...(ref > 0 ? [['ref', refLabel, money(ref)]] : [])])}<svg viewBox="0 0 ${W} ${H}" class="gc-svg">${grid()}${neg ? `<line x1="0" x2="${W}" y1="${base}" y2="${base}" class="gc-zero"/>` : ''}${bars}${rl}</svg>${axis(from, to)}</figure>`;
}

// this month's running total against the usual line; the dot is today
export function paceChart(now, usual, dim, { nowLabel, usualLabel, label }) {
  const mx = Math.max(...now, ...usual, 1), x = (i) => (i / Math.max(1, dim - 1)) * (W - PAD * 2) + PAD, y = (v) => H - PAD - (v / mx) * (H - PAD * 2 - 4);
  const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const last = now.length - 1, ex = x(last), ey = y(now[last]);
  return `<figure class="gc" role="img" aria-label="${esc(label)}">${legend([['now', 'This month', nowLabel], ['ref', 'Usual pace', usualLabel]])}<svg viewBox="0 0 ${W} ${H}" class="gc-svg">${grid()}<path d="${path(now)}L${ex.toFixed(1)} ${H - PAD}L${x(0).toFixed(1)} ${H - PAD}Z" class="gc-area"/><path d="${path(usual)}" class="gc-line ref"/><path d="${path(now)}" class="gc-line now"/><line x1="${ex.toFixed(1)}" x2="${ex.toFixed(1)}" y1="${ey.toFixed(1)}" y2="${H - PAD}" class="gc-drop"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4.5" class="gc-dot"/></svg>${axis('Day 1', `Day ${dim}`, `Day ${now.length} · today`)}</figure>`;
}

// two amounts side by side as bars with their names and values on the same row
export function compareChart(rows, { label }) {
  const mx = Math.max(...rows.map((r) => r.v), 1);
  return `<div class="gc gc-cmp" role="img" aria-label="${esc(label)}">${rows.map((r) => `<div class="gc-row"><span class="gc-name">${esc(r.name)}</span><span class="gc-track"><i class="gc-fill${r.hi ? ' hi' : ''}" style="width:${Math.max(3, r.v / mx * 100).toFixed(1)}%"></i></span><b class="gc-val">${esc(money(r.v))}</b></div>`).join('')}</div>`;
}

// budget or goal progress: the bar, the percentage, and a tick at 80%
export function progressChart(p, { left, right, label }) {
  const pc = Math.max(0, Math.min(100, p));
  return `<div class="gc gc-prog" role="img" aria-label="${esc(label)}"><div class="gc-meter"><i class="gc-fill ${p >= 100 ? 'over' : p >= 80 ? 'warn' : 'hi'}" style="width:${Math.max(3, pc).toFixed(1)}%"></i><u class="gc-tick"></u></div><div class="gc-axis"><span>${esc(left)}</span><b class="gc-pct">${Math.round(p)}%</b><span>${esc(right)}</span></div></div>`;
}
