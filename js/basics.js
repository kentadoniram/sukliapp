// Small pure helpers that many screens need. One copy each, so a fix or a rounding rule is made once.
// (Time constants and day arithmetic live in time.js, interest formulas in interestmath.js, money formatting in core.js.)

// A number typed or pasted by a person: "1,250.50" -> 1250.5. Anything that is not a number gives `bad`.
export const parseNum = (v, bad = 0) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : bad; };
export const num = (v) => parseNum(v);
export const numNaN = (v) => parseNum(v, NaN);    // for forms that must tell "empty or not a number" from zero

export const sum = (a) => a.reduce((s, x) => s + x, 0);
export const r2 = (n) => Math.round(n * 100) / 100;
export const r8 = (n) => Math.round(n * 1e8) / 1e8;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// Share one posted total between parts in proportion to their own sizes (ratio and proportion), in whole units of 1/k.
// Largest-remainder rounding: the shares always add up to `total` exactly, even when some parts are negative (a discount).
// Returns null when the parts cannot carry a ratio (they add up to zero or less).
export function allocateProportional(total, parts, k = 100) {
  const T = sum(parts); if (!(T > 0) || !Number.isFinite(total)) return null;
  const goal = Math.round(total * k), raw = parts.map((p) => (goal * p) / T), base = raw.map(Math.floor);
  let left = goal - sum(base);
  const order = raw.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; left > 0 && order.length; j = (j + 1) % order.length, left--) base[order[j][1]] += 1;
  return base.map((x) => x / k);
}
