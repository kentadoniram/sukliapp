// Ratio and proportion: the shares of a posted total always add up to it exactly (largest remainder), including a discount line.
import './nodeenv.mjs';
import { allocateProportional } from '../js/basics.js';
import { TAX, TAX_PCT } from '../js/taxrates.js';
import { LIMIT, LIQ_LTV, PENALTY_PCT, TERM_DEFAULT } from '../js/cryptoloan.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const cents = (a) => Math.round(a.reduce((s, x) => s + x, 0) * 100);
const A = allocateProportional(3456.78, [2980, 4120, 2900], 100);
ok(cents(A) === 345678, 'sum is exact ' + A);
ok(Math.abs(A[0] - 1030.1204) < 0.011, 'first share ' + A[0]);
let worst = 0;
for (let n = 0; n < 2000; n++) { const k = 2 + (n % 7), parts = Array.from({ length: k }, () => 1 + Math.floor(Math.random() * 5000)), tot = Math.round(Math.random() * 1e6) / 100, r = allocateProportional(tot, parts, 100); if (cents(r) !== Math.round(tot * 100)) worst++; }
ok(worst === 0, 'random sums exact, misses ' + worst);
const D = allocateProportional(100, [600, 500, -100], 100); ok(cents(D) === 10000 && D[2] < 0, 'with a discount ' + D);
ok(allocateProportional(0, [1, 2], 100).every((x) => x === 0), 'zero total');
ok(allocateProportional(10, [], 100) === null && allocateProportional(10, [0, 0], 100) === null, 'no ratio gives null');
const Y = allocateProportional(1000, [1, 1, 1], 1); ok(cents(Y.map((x) => x / 1)) === 100000 && Y.every((x) => Number.isInteger(x)), 'whole units ' + Y);
ok(TAX.reduced === 0.08 && TAX.standard === 0.1 && TAX_PCT.reduced === 8 && TAX_PCT.standard === 10, 'tax rates');
ok(LIMIT === 80 && LIQ_LTV === 92 && PENALTY_PCT === 2 && TERM_DEFAULT === 3, 'loan limits');
console.log(bad ? 'FAILED ' + bad : 'alloc-test ok'); process.exit(bad ? 1 : 0);
