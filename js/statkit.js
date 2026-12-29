// Shared statistics blocks: mode, skewness, kurtosis, CAGR and autocorrelation with plain-language readings.
// Every screen that shows statistics builds them here (maths in stats.js), so they are worded and limited the same way everywhere.
import { mean, median, mode, skewness, kurtosis, cagr, autocorr, pacf } from './stats.js';
import { DAY_MS } from './time.js';

export const MIN_SHAPE = 8;   // below this, skewness and kurtosis swing too much to mean anything
export const tile = (label, value, note = '') => `<div class="cftile"><span>${label}</span><b>${value}</b>${note ? `<small class="muted">${note}</small>` : ''}</div>`;
export const tiles = (list) => `<div class="cfstrip">${list.join('')}</div>`;
export const stable = (head, rows) => `<div class="sttable"><table class="stats"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const num = (v) => (v === null ? '—' : v.toFixed(2));
export const percent = (v) => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(1)}%`);

export const skewWord = (s) => (s === null ? '' : s > 1 ? 'a few much larger ones pull it up' : s > 0.5 ? 'leans towards larger ones' : s < -1 ? 'a few much smaller ones pull it down' : s < -0.5 ? 'leans towards smaller ones' : 'fairly even on both sides');
export const kurtWord = (k) => (k === null ? '' : k > 1 ? 'extremes are more common than usual' : k < -1 ? 'spread flat, few extremes' : 'about the usual number of extremes');
export function modeText(values, money) {
  const m = mode(values); if (!m) return { value: 'None', note: 'no amount repeats' };
  const more = m.values.length > 2 ? `, and ${m.values.length - 2} more` : '';
  return { value: m.values.slice(0, 2).map(money).join(' and ') + more, note: `${m.count} of ${m.n} times` };
}

// mode, median, mean, skewness and kurtosis of a list of amounts (noun: what one value is, in the plural)
export function shapeBlock(values, money, noun = 'entries') {
  if (values.length < 2) return `<p class="empty">Needs at least 2 ${noun}.</p>`;
  const md = modeText(values, money), enough = values.length >= MIN_SHAPE, s = enough ? skewness(values) : null, k = enough ? kurtosis(values) : null;
  const said = !enough ? `Skewness and kurtosis need at least ${MIN_SHAPE} ${noun}; you have ${values.length}.`
    : s === null ? 'All the values are the same, so there is no shape to measure.'
      : `${s > 0.5 ? `Most ${noun} are below the average of ${money(mean(values))}; the median is the better “usual” figure.` : s < -0.5 ? `Most ${noun} are above the average of ${money(mean(values))}; the median is the better “usual” figure.` : 'The average is a fair “usual” figure.'}${k > 1 ? ' Expect an occasional one far from the rest.' : ''}`;
  return `${tiles([tile('Mode (most common)', md.value, md.note), tile('Median', money(median(values))), tile('Mean', money(mean(values))), tile('Skewness', num(s), skewWord(s)), tile('Kurtosis (excess)', num(k), kurtWord(k))])}<p class="hint">${said} From ${values.length} ${noun}.</p>`;
}

const acWord = (r, band) => (Math.abs(r) <= band ? 'no clear link' : r > 0 ? 'high tends to follow high' : 'high tends to follow low');
// series must be evenly spaced (one value per step, gaps already filled). lags: [[steps, label]]
export function autocorrBlock(series, lags, unit) {
  const rows = [], short = [];
  const band = series.length ? 1.96 / Math.sqrt(series.length) : 0;
  for (const [lag, label] of lags) {
    const r = autocorr(series, lag);
    if (r === null) short.push(`${label} needs ${Math.max(8, 2 * lag)} ${unit}`);
    else rows.push(`<tr><td>${label}</td><td>${num(r)}</td><td>${num(pacf(series, lag))}</td><td>${acWord(r, band)}</td></tr>`);
  }
  if (!rows.length) return `<p class="empty">Not enough history: ${series.length} ${unit} so far (at least 8 are needed, and they must vary).</p>`;
  return `${stable(['Repeats after', 'ACF', 'PACF', 'Meaning'], rows)}<p class="hint">ACF is the whole link with that earlier value; PACF is what is left after the steps in between. Both run from −1 to +1. Within ±${band.toFixed(2)} it cannot be told apart from chance (${series.length} ${unit}).${short.length ? ` Not shown yet: ${short.join(', ')}.` : ''}</p>`;
}

export const yearsBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / (365.25 * DAY_MS);
// CAGR of a level (a balance or a price) between its first and last point [{d:'YYYY-MM-DD', v}]
export function growthTile(points, label = 'CAGR (yearly growth)') {
  if (points.length < 2) return tile(label, '—', 'needs a year of history');
  const a = points[0], b = points[points.length - 1], years = yearsBetween(a.d, b.d), g = cagr(a.v, b.v, years);
  if (g !== null) return tile(label, percent(g), `a year, ${a.d} to ${b.d}`);
  const why = years < 1 - 1 / 365 ? `needs 1 year; ${Math.max(0, Math.round(years * 12))} months so far` : 'needs amounts above zero at both ends';
  return tile(label, '—', why);
}
// CAGR of money flowing in or out: the first 12 months against the latest 12, so one odd month or a season cannot decide it
export function flowGrowth(totals, labels, money) {
  if (totals.length < 24) return `<p class="empty">Needs 24 finished months (two whole years) to compare. You have ${totals.length}.</p>`;
  const first = totals.slice(0, 12).reduce((s, v) => s + v, 0), last = totals.slice(-12).reduce((s, v) => s + v, 0), years = (totals.length - 12) / 12, g = cagr(first, last, years);
  return `${tiles([tile('First 12 months', money(first), `${labels[0]} to ${labels[11]}`), tile('Latest 12 months', money(last), `${labels[labels.length - 12]} to ${labels[labels.length - 1]}`), tile('CAGR', percent(g), g === null ? 'needs amounts above zero' : 'a year, compounded')])}`;
}
