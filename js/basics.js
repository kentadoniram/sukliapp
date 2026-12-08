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
