// Small, robust statistics. Pure functions: nothing leaves the device, no AI service.
import { sum } from './basics.js';
export { sum };
export const mean = (a) => (a.length ? sum(a) / a.length : 0);
export const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const mad = (a) => { const m = median(a); return median(a.map((v) => Math.abs(v - m))); };          // spread that one big dinner cannot distort
export const quantile = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
// how far v is from your own usual, in robust "standard deviations". Needs a floor so a perfectly regular history is not infinitely sensitive.
export const robustZ = (v, a, floor = 0.5) => (v - median(a)) / Math.max(1.4826 * mad(a), floor);

// Trend: Theil-Sen slope (the median of the slopes between every pair of months, so one huge month cannot tilt it) and a Mann-Kendall test
// (counts how many later months sit above or below earlier ones). z of 1.96 is about 95% sure, 2.58 about 99%.
export function trend(series) {
  const n = series.length; if (n < 4) return { conf: 'none', n };
  const sl = []; let S = 0;
  for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { sl.push((series[j] - series[i]) / (j - i)); S += Math.sign(series[j] - series[i]); }
  const slope = median(sl), ties = new Map(); for (const v of series) ties.set(v, (ties.get(v) || 0) + 1);
  const varS = (n * (n - 1) * (2 * n + 5) - [...ties.values()].reduce((t, k) => t + k * (k - 1) * (2 * k + 5), 0)) / 18, sd = Math.sqrt(Math.max(varS, 1e-9));
  const z = S > 0 ? (S - 1) / sd : S < 0 ? (S + 1) / sd : 0, my = mean(series);
  const conf = Math.abs(z) >= 2.58 && n >= 6 ? 'high' : Math.abs(z) >= 1.96 ? 'medium' : 'low';
  return { slope, t: z, z, S, conf, n, rel: my ? slope / my : 0, dir: slope > 0 ? 'up' : 'down', method: 'Theil-Sen + Mann-Kendall' };
}

// A level shift: spending moved to a new normal and stayed there. Looks for a month k where the months from k on sit far from the old level
// (median gap over 3 times the old spread, and at least 40% of the old level), with at least 3 months after it and no more than one of them back near the old level.
export const SHIFT = { minAfter: 3, score: 3, minRel: 0.4 };
export function levelShift(series) {
  const n = series.length; let best = null;
  for (let k = 3; k <= n - SHIFT.minAfter; k++) {
    const a = series.slice(0, k), b = series.slice(k), ma = median(a), mb = median(b);
    const spread = Math.max(1.4826 * mad(a), 0.2 * Math.abs(ma), 1), score = Math.abs(mb - ma) / spread, mid = (ma + mb) / 2, side = Math.sign(mb - ma);
    const far = b.filter((v) => Math.sign(v - mid) === side).length;
    if (!(score >= SHIFT.score && Math.abs(mb - ma) >= SHIFT.minRel * Math.max(Math.abs(ma), 1) && far >= b.length - 1)) continue;
    let at = k; while (at < n && Math.sign(series[at] - mid) !== side) at++;      // the break is the first month actually on the new side
    if (n - at >= SHIFT.minAfter && (!best || score > best.score)) best = { at, from: ma, to: mb, score, spread };
  }
  return best;
}

// ---- forecasting: simple methods, picked by how well each would have predicted your own past months ----
export const METHODS = {
  mean3: { label: 'average of the last 3 months', f: (h) => mean(h.slice(-3)), need: 2 },
  median3: { label: 'median of the last 3 months', f: (h) => median(h.slice(-3)), need: 2 },
  median6: { label: 'median of the last 6 months', f: (h) => median(h.slice(-6)), need: 4 },
  ewma: { label: 'recent months weighted more', f: (h) => h.reduce((e, v, i) => (i ? 0.5 * v + 0.5 * e : v), 0), need: 3 },
  trend: { label: 'recent trend continued', f: (h) => { const w = h.slice(-6), t = trend(w), sl = t.slope || 0, b0 = median(w.map((v, i) => v - sl * i)); return Math.max(0, b0 + sl * w.length); }, need: 5 },
  fixvar: { label: 'fixed bills plus the usual variable spending', f: (h, aux) => { const n = h.length, a = aux.slice(0, n); return Math.max(0, median(a.slice(-3)) + median(h.map((v, i) => v - a[i]).slice(-3))); }, need: 4, aux: true },
  seasonal: { label: 'same month last year, adjusted to your recent level', f: (h) => { const n = h.length, then = mean(h.slice(n - 14, n - 11)), now = mean(h.slice(-3)); return h[n - 12] * Math.min(2, Math.max(0.5, then > 0 ? now / then : 1)); }, need: 14 },
};
export function backtest(series, aux = null) {
  const out = [];
  for (const [name, m] of Object.entries(METHODS)) {
    if (m.aux && !aux) continue;
    const errs = [];
    for (let t = Math.max(3, m.need); t < series.length; t++) errs.push(Math.abs(m.f(series.slice(0, t), aux) - series[t]));
    if (errs.length >= 3) out.push({ name, label: m.label, mae: mean(errs), p80: quantile(errs, 0.8), n: errs.length });
  }
  return out.sort((a, b) => a.mae - b.mae);
}
// Safer choice: the plain median of the last 3 months unless another method has proved itself. It must have at least 6 tests AND an average miss at least 10% smaller.
export const CHOOSE = { minTests: 6, margin: 0.9, fallback: 'median3' };
export function chooseMethod(series, aux = null) {
  const ranked = backtest(series, aux), best = ranked[0], base = ranked.find((r) => r.name === CHOOSE.fallback);
  if (!best) return { name: CHOOSE.fallback, ranked, why: 'Fewer than 3 months could be tested, so the plain median of the last 3 months is used.', tests: 0, best: null, base: null };
  if (best.name === CHOOSE.fallback) return { name: CHOOSE.fallback, ranked, why: 'The plain median was also the best method on your own months.', tests: best.n, best, base };
  if (best.n < CHOOSE.minTests) return { name: CHOOSE.fallback, ranked, why: `${best.label} did best, but only ${best.n} tests (needs ${CHOOSE.minTests}), so the plain median is used.`, tests: best.n, best, base };
  if (base && best.mae >= CHOOSE.margin * base.mae) return { name: CHOOSE.fallback, ranked, why: `${best.label} was only ${Math.round((1 - best.mae / base.mae) * 100)}% closer than the median (needs 10%), so the plain median is used.`, tests: best.n, best, base };
  return { name: best.name, ranked, why: `${best.label} beat the plain 3-month median by ${base ? Math.round((1 - best.mae / base.mae) * 100) : 0}% over ${best.n} tests.`, tests: best.n, best, base };
}
// Honest range: the real misses of this method on your own past months, as ratios (so a big month can miss by more money than a small one),
// the 10th and 90th percentile of them, widened when there are few tests. Under 4 tests it is a plain +/-40% and says so.
export const RANGE = { lo: 0.1, hi: 0.9, minTests: 4, fallbackPct: 0.4, floor: 0.15, widen: 3 };
export function rangeFor(series, predict, value) {
  const K = 0.1 * mean(series) + 1, errs = [];
  for (let t = 3; t < series.length; t++) errs.push(Math.log((series[t] + K) / (Math.max(0, predict(series.slice(0, t))) + K)));
  if (errs.length < RANGE.minTests) return { low: Math.max(0, value * (1 - RANGE.fallbackPct)), high: value * (1 + RANGE.fallbackPct), n: errs.length, basis: 'default', q10: null, q90: null, widen: null, coverage: null };
  const w = 1 + RANGE.widen / errs.length, q10 = Math.min(quantile(errs, RANGE.lo) * w, -RANGE.floor), q90 = Math.max(quantile(errs, RANGE.hi) * w, RANGE.floor);
  const cover = errs.filter((e) => e >= q10 && e <= q90).length / errs.length;
  return { low: Math.max(0, (value + K) * Math.exp(q10) - K), high: (value + K) * Math.exp(q90) - K, n: errs.length, basis: 'tested', q10, q90, widen: w, coverage: cover };
}
// series: monthly totals, oldest first, zero months kept. aux (optional): the fixed bills inside each month. A level shift restarts the history.
export function forecastSeries(series, aux = null) {
  if (series.length < 2) return null;
  const shift = levelShift(series), from = shift ? shift.at : 0, s = series.slice(from), a = aux ? aux.slice(from) : null;
  const pick = chooseMethod(s, a), m = METHODS[pick.name], value = Math.max(0, m.f(s, a)), rg = rangeFor(s, (h) => m.f(h, a), value);
  return { method: pick.name, label: m.label, value, tested: pick.tests, mae: ((pick.ranked.find((r) => r.name === pick.name)) || {}).mae ?? null, low: rg.low, high: rg.high, range: rg, ranked: pick.ranked, why: pick.why, shift, usedFrom: from, used: s.length };
}

// ---- descriptive statistics (Cash Flow, Statistics view) ----
// sample variance and standard deviation (divide by n - 1): the months you have are a sample of your habit
export const variance = (a) => { if (a.length < 2) return 0; const m = mean(a); return sum(a.map((v) => (v - m) ** 2)) / (a.length - 1); };
export const stdev = (a) => Math.sqrt(variance(a));

// frequency distribution over round 1-2-5 steps, so small and large amounts are both readable; at most `max` classes
export function frequency(values, max = 8) {
  if (!values.length) return [];
  const lo = Math.min(...values), hi = Math.max(...values), edges = [];
  for (let p = 1; p <= 1e12 && (!edges.length || edges[edges.length - 1] <= hi); p *= 10) for (const k of [1, 2, 5]) { edges.push(k * p); if (k * p > hi) break; }
  let cut = edges.filter((e) => e > lo && e <= hi);
  while (cut.length > max - 1) cut = cut.filter((_, i) => (cut.length - 1 - i) % 2 === 0);
  const bins = [0, ...cut].map((from, i) => ({ from, to: cut[i] ?? null, n: 0, total: 0 }));
  for (const v of values) { let i = bins.length - 1; while (i > 0 && v < bins[i].from) i--; bins[i].n++; bins[i].total += v; }
  return bins;
}

// classical additive decomposition: value = trend + seasonal + residual, for a cycle of `period` steps.
// Trend is a centred moving average (2 x 12 when the period is even); seasonal is the average gap from the trend at each place in the cycle.
// `phase` is the place in the cycle of the first value. Needs two full cycles.
export function decompose(series, period, phase = 0) {
  const n = series.length; if (n < 2 * period) return null;
  const h = period >> 1;
  const tr = series.map((_, i) => {
    if (i < h || i + h >= n) return null;
    const w = series.slice(i - h, i + h + 1);
    return period % 2 ? mean(w) : (sum(w) - (w[0] + w[w.length - 1]) / 2) / period;
  });
  const slot = (i) => (i + phase) % period;
  const raw = Array.from({ length: period }, (_, s) => mean(series.map((v, i) => (tr[i] != null && slot(i) === s ? v - tr[i] : null)).filter((v) => v != null)));
  const mid = mean(raw), index = raw.map((v) => v - mid);
  const seasonal = series.map((_, i) => index[slot(i)]), residual = series.map((v, i) => (tr[i] == null ? null : v - tr[i] - seasonal[i]));
  const res = residual.filter((v) => v != null), both = residual.map((v, i) => (v == null ? null : v + seasonal[i])).filter((v) => v != null);
  const strength = variance(both) > 0 ? Math.max(0, Math.min(1, 1 - variance(res) / variance(both))) : 0;
  return { trend: tr, seasonal, residual, index, strength };
}

// linearly weighted average: the newest value counts n times, the oldest once
export const weightedMean = (a) => (a.length ? sum(a.map((v, i) => v * (i + 1))) / ((a.length * (a.length + 1)) / 2) : 0);
export const covariance = (x, y) => { const n = Math.min(x.length, y.length); if (n < 2) return 0; const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n)); return sum(x.slice(0, n).map((v, i) => (v - mx) * (y[i] - my))) / (n - 1); };
// exponential moving average with a span: alpha = 2 / (span + 1); the first value starts it
export const ema = (a, span) => { const k = 2 / (span + 1), out = []; a.forEach((v, i) => out.push(i ? k * v + (1 - k) * out[i - 1] : v)); return out; };
// p is a function (t, degrees) -> two-sided p value (mlkit.js tTwoSidedP)
export function meanInterval(a, p) {
  const n = a.length; if (n < 2) return null;
  let lo = 0, hi = 1000; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (p(m, n - 1) > 0.05) lo = m; else hi = m; }
  const half = hi * Math.sqrt(variance(a) / n), m = mean(a);
  return { low: m - half, high: m + half, t: hi };
}
// Welch's t-test: did the average really change between two groups with their own spreads?
export function welch(a, b, p) {
  if (a.length < 2 || b.length < 2) return null;
  const x = variance(a) / a.length, y = variance(b) / b.length, diff = mean(a) - mean(b);
  if (!(x + y > 0)) return { diff, t: 0, df: a.length + b.length - 2, p: diff ? 0 : 1 };
  const t = diff / Math.sqrt(x + y), df = (x + y) ** 2 / (x ** 2 / (a.length - 1) + y ** 2 / (b.length - 1));
  return { diff, t, df, p: p(Math.abs(t), df) };
}

// the most frequent exact value (to the cent). Null when nothing repeats: then there is no mode. Several equally common values are all returned.
export function mode(a) {
  const count = new Map(); for (const v of a) { const k = Math.round(v * 100) / 100; count.set(k, (count.get(k) || 0) + 1); }
  const top = Math.max(0, ...count.values());
  return top < 2 ? null : { values: [...count].filter(([, n]) => n === top).map(([v]) => v).sort((x, y) => x - y), count: top, n: a.length };
}
// shape of a distribution, sample-adjusted (the same as Excel SKEW and KURT). Kurtosis is "excess": a bell curve is 0.
const moment = (a, k) => { const m = mean(a); return sum(a.map((v) => (v - m) ** k)) / a.length; };
export function skewness(a) {
  const n = a.length, m2 = n >= 3 ? moment(a, 2) : 0; if (!(m2 > 1e-12)) return null;
  return (moment(a, 3) / m2 ** 1.5) * (Math.sqrt(n * (n - 1)) / (n - 2));
}
export function kurtosis(a) {
  const n = a.length, m2 = n >= 4 ? moment(a, 2) : 0; if (!(m2 > 1e-12)) return null;
  return ((n + 1) * (moment(a, 4) / m2 ** 2 - 3) + 6) * ((n - 1) / ((n - 2) * (n - 3)));
}
// compound annual growth rate as a fraction. Only for positive values at least a year apart: a shorter span exaggerates when annualised.
export const cagr = (start, end, years) => (start > 0 && end > 0 && years >= 1 - 1 / 365 ? (end / start) ** (1 / years) - 1 : null);
// autocorrelation of an evenly spaced series at one lag. Null when there is too little data (under 8 values or two lags) or no variation.
export function autocorr(a, lag) {
  const n = a.length; if (n < Math.max(8, 2 * lag)) return null;
  const m = mean(a), den = sum(a.map((v) => (v - m) ** 2)); if (!(den > 1e-12)) return null;
  let num = 0; for (let i = 0; i + lag < n; i++) num += (a[i] - m) * (a[i + lag] - m);
  return num / den;
}

// partial autocorrelation at one lag: the link left after the shorter lags have had their say (Durbin-Levinson). Same data rules as autocorr.
export function pacf(a, lag) {
  const r = [1]; for (let k = 1; k <= lag; k++) { const v = autocorr(a, k); if (v === null) return null; r.push(v); }
  let phi = [];
  for (let k = 1; k <= lag; k++) {
    let top = r[k], bottom = 1;
    phi.forEach((f, j) => { top -= f * r[k - 1 - j]; bottom -= f * r[j + 1]; });
    const kk = Math.abs(bottom) > 1e-12 ? top / bottom : 0;
    phi = [...phi.map((f, j) => f - kk * phi[phi.length - 1 - j]), kk];
  }
  return phi[lag - 1];
}
// one-way ANOVA: do these groups have different averages? p is fP from mlkit.js. etaSq = share of all the variation the grouping explains.
export function anova(groups, p) {
  const g = groups.filter((x) => x.length > 1), n = sum(g.map((x) => x.length)), k = g.length;
  if (k < 2 || n <= k) return null;
  const grand = sum(g.map(sum)) / n, between = sum(g.map((x) => x.length * (mean(x) - grand) ** 2)), within = sum(g.map((x) => { const m = mean(x); return sum(x.map((v) => (v - m) ** 2)); }));
  if (!(within > 0)) return null;
  const F = between / (k - 1) / (within / (n - k));
  return { F, df1: k - 1, df2: n - k, p: p(F, k - 1, n - k), etaSq: between / (between + within) };
}
// chi-square test of independence on a table of counts. p is chiSqP from mlkit.js. minExpected under 5 means the answer cannot be trusted.
export function chiSquare(table, p) {
  const rows = table.map(sum), cols = table[0] ? table[0].map((_, j) => sum(table.map((r) => r[j]))) : [], n = sum(rows);
  if (rows.length < 2 || cols.length < 2 || rows.some((v) => !v) || cols.some((v) => !v)) return null;
  let chi = 0, minExpected = Infinity; const expected = table.map((r, i) => r.map((v, j) => { const e = (rows[i] * cols[j]) / n; chi += (v - e) ** 2 / e; minExpected = Math.min(minExpected, e); return e; }));
  const df = (rows.length - 1) * (cols.length - 1);
  return { chi, df, p: p(chi, df), expected, minExpected, v: Math.sqrt(chi / (n * (Math.min(rows.length, cols.length) - 1))), n };
}
// ABC / Pareto: largest first; A = the items that make up the first 80% of the total, B the next 15%, C the rest
export function abc(list) {
  const sorted = list.filter((x) => x.v > 0).sort((a, b) => b.v - a.v), total = sum(sorted.map((x) => x.v));
  let run = 0;
  return sorted.map((x) => { const before = run / total; run += x.v; return { ...x, share: x.v / total, cum: run / total, cls: before < 0.8 ? 'A' : before < 0.95 ? 'B' : 'C' }; });
}
