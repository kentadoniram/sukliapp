// INTEGRATION: IDEMPOTENCY. Doing a migration, a repair, an import, a merge, an automatic posting or a text clean-up twice must
// leave the data exactly as doing it once (a retry, a double tap, opening the app twice, a sync that runs again).
// "Exactly" includes updatedAt: a second run that only re-stamps records would make every device upload them again.
import { ok, readCsv, done } from '../lib.mjs';
import { emptyDb, live, stamp, seedCategories, fixRouteNames, mergeDbs, purgeExpired, purgeRec, softDelete, restoreRec, ensureCurrency, balances, uid } from '../../js/core.js';
import { importBluecoins } from '../../js/importer.js';
import { exportSukliCSV, importSukliCSV } from '../../js/sukliCsv.js';
import { postInterest, postDebtInterest } from '../../js/finance.js';
import { runEarn } from '../../js/earn.js';
import { canon } from '../../js/textnorm.js';
import { merchantKey, norm } from '../../js/merchants.js';
import { repairStation } from '../../js/stations.js';
import { placeKey, routeName, parseRoute } from '../../js/route.js';

// a frozen clock: two runs that are the same must also stamp the same time, so a difference means a real write
let CLOCK = Date.UTC(2026, 11, 8, 12, 30, 0); Date.now = () => CLOCK;
const J = (x) => JSON.stringify(x);
const clone = (x) => JSON.parse(J(x));
// the fields that say "this record was written just now": a second run must not touch them either, so they stay in the comparison
const same = (a, b) => J(a) === J(b);
const twice = (name, make, op, view = (d) => d) => {   // op(db) twice == op(db) once
  const one = make(), two = make(); op(one); op(two); op(two);
  const a = view(one), b = view(two), eq = same(a, b);
  ok(eq, `${name}: running it twice leaves exactly what running it once does`);
  if (!eq) { const sa = J(a), sb = J(b); let i = 0; while (i < sa.length && sa[i] === sb[i]) i++; console.log('INFO first difference near: ' + sa.slice(Math.max(0, i - 60), i + 80) + '  <>  ' + sb.slice(Math.max(0, i - 60), i + 80)); }
};

// ---- the data to work on: the real sample plus a few hand-made accounts for the automatic postings
const base = emptyDb(); importBluecoins(base, readCsv());
const start = '2026-01-01';
base.accounts.push(stamp({ id: 'a-sav', name: 'Savings', cur: 'PHP', type: 'bank', open: 50000, openDate: start, apy: 5, compound: 'daily', interestFrom: start, include: true }));
base.accounts.push(stamp({ id: 'a-loan', name: 'Card loan', cur: 'PHP', type: 'loan', open: -20000, openDate: start, debtInt: { rate: 12, comp: 'monthly', start, kind: 'ear' } }));
base.accounts.push(stamp({ id: 'a-spot', name: 'Bitget USDT', cur: 'USDT', type: 'crypto', exchange: 'Bitget', wallet: 'Spot', open: 1000, openDate: start }));
base.accounts.push(stamp({ id: 'a-earn', name: 'Bitget Earn USDT', cur: 'USDT', type: 'crypto', exchange: 'Bitget', wallet: 'Earn', earn: { on: true, apy: 6 } }));
base.txs.push(stamp({ id: 'sub-1', kind: 'transfer', date: '2026-11-01 10:00:00', acct: 'a-spot', toAcct: 'a-earn', cur: 'USDT', amount: 500, fx: 1, name: 'Subscribe' }));
const fresh = () => clone(base);
const DAY = '2026-12-08', NOW = CLOCK;

// ---- A. repairs and seeds that run on every start
twice('seeding the standard categories', () => emptyDb(), (d) => seedCategories(d), (d) => d.categories.map(({ id, ...r }) => r));
twice('seeding the standard categories on top of existing ones', fresh, (d) => seedCategories(d), (d) => d.categories.length);
twice('route names follow the account names', fresh, (d) => fixRouteNames(d));
{ const d = fresh(); const t = live(d.txs).find((x) => x.kind === 'transfer' && !x.trade); if (t) { const a = d.accounts.find((x) => x.id === t.acct); if (a) { a.name = a.name + ' Renamed'; fixRouteNames(d); const after = J(d.txs); fixRouteNames(d); ok(after === J(d.txs), 'a renamed account is followed once, and a second pass changes nothing'); } } }
{ const d = emptyDb(); const r1 = ensureCurrency(d, 'XYZW'), r2 = ensureCurrency(d, 'XYZW'); ok(r1 === true && r2 === false && d.settings.curDec.XYZW === 8, 'registering a new asset ticker twice registers it once'); }

// ---- B. automatic postings (they run every time the app is opened)
twice('daily interest on a savings account', fresh, (d) => postInterest(d, DAY));
twice('interest on a debt', fresh, (d) => postDebtInterest(d, DAY));
twice('interest and debt interest together, then again a day later', fresh, (d) => { postInterest(d, DAY); postDebtInterest(d, DAY); postInterest(d, '2026-12-09'); postDebtInterest(d, '2026-12-09'); });
{ const d = fresh(); postInterest(d, DAY); const n1 = live(d.txs).length; postInterest(d, '2026-12-09'); postInterest(d, '2026-12-09'); ok(live(d.txs).length === n1 + 1, 'one more day adds exactly one more interest entry, even if asked twice'); }
twice('Earn hourly payouts and the daily Interest Earned entry', fresh, (d) => runEarn(d, NOW));
{ CLOCK = NOW; // the app calls Earn every minute: a second call in the same minute (nothing new to pay) must not rewrite anything, or every device would upload the account each minute
  const d = fresh(); runEarn(d, NOW); const noSlot = (x) => J(x).replace(/"lastSlot":\d+/g, '"lastSlot":0'), before = noSlot(d); CLOCK += 20000; runEarn(d, NOW + 20 * 1000); if (noSlot(d) !== before) { const sa = before, sb = noSlot(d); let i = 0; while (sa[i] === sb[i]) i++; console.log('INFO re-stamped near: ' + sa.slice(Math.max(0, i - 120), i + 20)); } ok(noSlot(d) === before, 'Earn called again 20 seconds later with nothing new to pay stamps and writes nothing (only its own "last checked" mark moves)'); }
{ CLOCK = NOW; const d = fresh(); runEarn(d, NOW); CLOCK = NOW + 3600e3; runEarn(d, CLOCK); const once = J(d); runEarn(d, CLOCK); ok(J(d) === once, 'Earn called twice at the same moment, an hour after it started, changes nothing the second time');
  CLOCK = NOW + 2 * 3600e3; runEarn(d, CLOCK); runEarn(d, CLOCK); const e = live(d.txs).filter((t) => t.earnAcct === 'a-earn'); ok(e.length >= 1 && new Set(e.map((t) => t.id)).size === e.length && e.length === new Set(e.map((t) => t.earnDay)).size, `two hours on there is still one Interest Earned entry per day (${e.length})`); }

// ---- C. imports
{ const d = emptyDb(); const r1 = importBluecoins(d, readCsv()), after = J(d), r2 = importBluecoins(d, readCsv()); ok(r2.added === 0 && J(d) === after, `Bluecoins import twice: the second run adds nothing and changes nothing (first ${r1.added}, second ${r2.added})`); }
{ const src = emptyDb(); importBluecoins(src, readCsv()); const csv = exportSukliCSV(src), d = emptyDb(); importSukliCSV(d, csv); const after = J(d); const r2 = importSukliCSV(d, csv); ok(J(d) === after && !(r2.added > 0), 'Sukli CSV import twice: the second run changes nothing'); 
  ok(exportSukliCSV(d) === exportSukliCSV(d), 'exporting twice gives the same file');
  const d2 = emptyDb(); importSukliCSV(d2, exportSukliCSV(d)); ok(exportSukliCSV(d2) === exportSukliCSV(d), 'export, import, export: the second file equals the first'); }

// ---- D. merging two copies (Drive sync), and the recycle bin
{ const a = fresh(), b = fresh(); const t = live(b.txs)[5]; t.name = 'Edited on the other phone'; t.updatedAt = (t.updatedAt || 0) + 1000; const x = live(a.txs)[9]; x.deleted = true; x.updatedAt = (x.updatedAt || 0) + 2000;
  const m = mergeDbs(a, b), m2 = mergeDbs(m, b), m3 = mergeDbs(m, m), m4 = mergeDbs(m, a);
  const byId = (db) => J(['accounts', 'categories', 'txs', 'budgets', 'goals'].map((k) => (db[k] || []).slice().sort((p, q) => (p.id < q.id ? -1 : 1))));
  ok(byId(m2) === byId(m) && byId(m3) === byId(m) && byId(m4) === byId(m), 'merging the same copy in again (or the result with itself) changes nothing');
  ok(byId(mergeDbs(b, a)) === byId(m), 'merge order does not matter when the edits have different times');
  ok(J(m.settings) === J(a.settings), 'the merge keeps this device\'s settings (they are per device)'); }
twice('emptying expired bin items', () => { const d = fresh(); const t = live(d.txs).slice(0, 5); d.settings.binDays = 30; for (const r of t) { softDelete(r, Date.now() - 40 * 864e5); } return d; }, (d) => purgeExpired(d), (d) => d.txs.map((r) => r.deleted ? { id: r.id, p: !!r.purged, k: Object.keys(r).length } : 0));
{ const d = fresh(); d.settings.binDays = 30; const r = live(d.txs)[0]; softDelete(r, Date.now() - 40 * 864e5); ok(purgeExpired(d) === 1 && purgeExpired(d) === 0, 'purging the bin the second time finds nothing more to purge'); }
{ const d = fresh(); const r = live(d.txs)[0]; purgeRec(r); const keys = Object.keys(r).sort().join(), id = r.id; purgeRec(r); ok(Object.keys(r).sort().join() === keys && r.id === id && r.purged === true, 'purging an already purged entry keeps the same small tombstone'); }
{ const d = fresh(); const r = live(d.txs)[0], c0 = clone(r); softDelete(r, 111); restoreRec(r); restoreRec(r); const { updatedAt: u1, ...r1 } = clone(r), { updatedAt: u0, ...r0 } = c0; ok(J(r1) === J({ ...r0, deleted: false }) , 'restoring twice gives the same entry as restoring once, with no leftover deletion time'); }

// ---- E. balances do not depend on how often they are asked for (no hidden state)
{ const d = fresh(), a = balances(d), b = balances(d); ok(J([...a]) === J([...b]), 'asking for the balances twice gives the same numbers'); }

// ---- F. text clean-ups: cleaning clean text changes nothing, on every real name in the sample
{ const names = [...new Set(live(base.txs).flatMap((t) => [t.name, t.note, t.place]).filter(Boolean).map(String))];
  const check = (label, f) => { let bad = 0, eg = ''; for (const n of names) { let once; try { once = f(n); } catch { continue; } let again; try { again = f(once); } catch { again = '(throws)'; } if (once !== again) { bad++; if (!eg) eg = `${J(n)} -> ${J(once)} -> ${J(again)}`; } } ok(bad === 0, `${label}: cleaning twice equals cleaning once on ${names.length} real names${bad ? ` (${bad} differ, e.g. ${eg})` : ''}`); };
  check('name matching key (canon)', canon); check('merchant key', merchantKey); check('name normaliser', norm); check('station repair', repairStation); check('place key', placeKey);
  check('route name', (n) => { const r = parseRoute(n); return r ? routeName(r.from, r.to) : n; }); }
done();
