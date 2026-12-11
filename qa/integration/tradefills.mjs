// INTEGRATION: a limit order filled in several parts (tradefills.js): totals, weighted average price, fees, the unfilled rest, cancel, and the same answer every time.
import { ok, done } from '../lib.mjs';
import { fillStats } from '../../js/tradefills.js';

const t = (n, c, x) => ok(!!c, n + (c ? '' : ' ' + JSON.stringify(x)));
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
// 10,000 USDT limit buy in three fills
const F = [{ q: 0.05, p: 60000, fee: 0.3 }, { q: 0.06, p: 59800, fee: 0.2 }, { q: 0.03, p: 59500, fee: 0.1 }];
const s = fillStats(F, { size: 10000, unit: 'cash' });
const tot = 0.05 * 60000 + 0.06 * 59800 + 0.03 * 59500;
t('quantity is the sum of the fills', near(s.qty, 0.14), s.qty);
t('total cost is the sum of quantity × price', near(s.total, Math.round(tot * 1e6) / 1e6), s.total);
t('average price is the weighted one, not the plain mean', near(s.avg, tot / 0.14) && Math.abs(s.avg - (60000 + 59800 + 59500) / 3) > 1, s.avg);
t('fees add up', near(s.fee, 0.6), s.fee);
t('an order in money keeps what is unfilled in money', near(s.remaining, Math.round((10000 - tot) * 1e6) / 1e6) && s.status === 'open', [s.remaining, s.status]);
t('percent filled', s.pct > 0 && s.pct < 100, s.pct);
const q = fillStats([{ q: 0.4, p: 100 }, { q: 0.3, p: 110 }], { size: 1, unit: 'asset' });
t('an order in coins: 0.7 of 1 filled leaves 0.3', near(q.remaining, 0.3) && q.status === 'open' && near(q.avg, (40 + 33) / 0.7), q);
t('the last fill completes the order', fillStats([{ q: 0.4, p: 100 }, { q: 0.3, p: 110 }, { q: 0.3, p: 90 }], { size: 1 }).status === 'filled');
t('cancelling closes it and keeps the unfilled rest', (() => { const c = fillStats([{ q: 0.4, p: 100 }], { size: 1, status: 'cancelled' }); return c.status === 'cancelled' && near(c.remaining, 0.6); })());
t('no order size: simply filled, nothing remaining', (() => { const c = fillStats([{ q: 2, p: 5 }], {}); return c.status === 'filled' && c.remaining === 0 && c.pct === 100; })());
t('rows without quantity or price are ignored', fillStats([{ q: '', p: '5' }, { q: 1, p: 2 }], {}).count === 1);
t('empty list is safe', (() => { const c = fillStats([], { size: 5 }); return c.qty === 0 && c.avg === 0 && c.status === 'open'; })());
t('the same input gives the same answer (idempotent)', JSON.stringify(fillStats(F, { size: 10000, unit: 'cash' })) === JSON.stringify(fillStats(F.map((x) => ({ ...x })), { size: 10000, unit: 'cash' })));
t('floating point: 0.1 + 0.2 of 0.3 is filled, not open', fillStats([{ q: 0.1, p: 1 }, { q: 0.2, p: 1 }], { size: 0.3 }).status === 'filled');
done();
