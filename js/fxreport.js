// The Currency Exchange report: average rates by year and what conversions gained or lost (see fxbook.js).
import { get, homeFx, rateFor, fmt, HOME } from './core.js';
import { sheet, esc, ACT } from './ui.js';
import { fxBook } from './fxbook.js';

const rate = (v, cur) => `${cur === HOME ? '₱' : ''}${v.toLocaleString(undefined, { maximumSignificantDigits: 6 })}${cur === HOME ? '' : ` ${cur}`}`;
const qty = (v) => v.toLocaleString(undefined, { maximumFractionDigits: v < 1 ? 8 : 2 });
const signed = (v) => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v), HOME)}`;
const li = (k, v, cls = '') => `<li><span>${k}</span><b class="${cls}">${v}</b></li>`;
const tone = (v) => (v >= 0 ? 'cg' : 'cr');

export function fxReportHtml(db) {
  const book = fxBook(db, HOME, (c) => rateFor(db, c) || 0);
  const pairs = book.pairs.map((p) => {
    const avg = (side) => (side[0] > 0 ? rate(side[1] / side[0], p.quote) : '');
    const rows = [...p.years.entries()].sort((a, b) => (a[0] === 'all' ? -1 : b[0] === 'all' ? 1 : b[0].localeCompare(a[0])))
      .map(([y, r]) => li(y === 'all' ? 'All years' : y, [r.bought[0] > 0 ? `Bought ${avg(r.bought)}` : '', r.sold[0] > 0 ? `Sold ${avg(r.sold)}` : ''].filter(Boolean).join('<br>'))).join('');
    const now = rateFor(db, p.base) > 0 && rateFor(db, p.quote) > 0 ? rateFor(db, p.base) / rateFor(db, p.quote) : 0;
    return `<h3 class="subh">Average price of 1 ${esc(p.base)} in ${esc(p.quote)}</h3><ul class="calfacts">${rows}${now ? li('Today', rate(now, p.quote)) : ''}</ul>`;
  }).join('');
  const held = [...book.pool.entries()].filter(([, p]) => p.qty > 1e-9 || p.realized || p.unpriced).map(([cur, p]) => {
    const fx = homeFx(db, cur) || 0, unreal = fx > 0 ? p.qty * fx - p.cost : 0;
    const years = [...p.years.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([y, g]) => li(`Realized in ${y}`, signed(g), tone(g))).join('');
    return `<h3 class="subh">${esc(cur)}: gain and loss</h3><ul class="calfacts">${p.qty > 1e-9 ? li(`Held with a known cost`, `${qty(p.qty)} ${esc(cur)}`) + li('Average cost', rate(p.cost / p.qty, HOME)) + (fx > 0 ? li('Unrealized, at today’s rate', signed(unreal), tone(unreal)) : '') : ''}${p.realized ? li('Realized, all years', signed(p.realized), tone(p.realized)) + years : ''}</ul>${p.unpriced ? `<p class="hint">${p.unpriced} ${esc(cur)} ${p.unpriced === 1 ? 'entry has' : 'entries have'} no rate on record and ${p.unpriced === 1 ? 'is' : 'are'} left out of the cost.</p>` : ''}`;
  }).join('');
  return pairs || held ? `<p class="hint">Averages are weighted by amount: a large conversion counts for more than a small one.</p>${pairs}${held}` : '<p class="empty">No currency conversions yet.</p>';
}
ACT['fx-report'] = () => { sheet(fxReportHtml(get()), { title: 'Currency Exchange', wide: true }); };
