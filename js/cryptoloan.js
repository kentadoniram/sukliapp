// Crypto Loan: borrow one coin against coins you lock on the SAME platform.
// Interest is charged by the hour and compounds every hour, on the LOAN (the coin you borrowed, never the collateral):  interest = loan × ((1 + APR / (365 × 24))^t − 1)
// t = charged hours: the hour you borrow in is charged at once (t = 1 at 08:59:59, so repaying within seconds still owes that hour), t = 2 at 09:00, 3 at 10:00… (the opposite of Earn). After a payment or an update from the exchange, hours count from that moment.
// Partial payments lower the loan; nothing is recorded as spending until the loan is fully repaid. Then the interest (everything paid above the borrowed amount) is saved as ONE expense.
// Loans live in settings.cryptoLoans. The ledger gets ordinary entries: collateral moves Spot → Loan (Internal Transfer), the borrowed coin arrives in Spot from a debt
// account, repaying (in parts or at once) pays that debt off, and the interest becomes an expense in Financial loss when the loan is closed.
import { get, commit, uid, stamp, nowStamp, balances, homeFx, rateFor, qtyR, findOrAddCategory, CRYPTO } from './core.js';
import { H, localMs } from './earn.js';
import { internalMove, findWalletAcct } from './internal.js';
import { ensureAsset } from './tokens.js';

export const LIMIT = 80, RECORD_MAX = 150;   // real borrowing limit 80 % of the collateral value; for recording, up to 150 %
export const HOUR_COMP = 365 * 24;
const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

// ---- pure maths (unit-tested) ----
export const hoursSince = (startMs, nowMs) => Math.max(0, Math.floor(nowMs / H) - Math.floor(startMs / H));
// charged hours: the hour you borrow in is charged AT ONCE (repay within seconds and that first hour is owed), then one more at every hour mark
export const chargedHours = (startMs, nowMs) => hoursSince(startMs, nowMs) + 1;
export const growth = (apr, t) => Math.pow(1 + (+apr || 0) / 100 / HOUR_COMP, Math.max(0, t)) - 1;
export const interestOf = (qty, apr, t) => (+qty || 0) * growth(apr, t);
export const ltvPct = (loanValue, collValue) => (collValue > 0 ? (loanValue / collValue) * 100 : 0);
export const maxLoanValue = (collValue, pct = LIMIT) => collValue * pct / 100;

// ---- reading ----
export const loansOf = (db) => ((db.settings && db.settings.cryptoLoans) || []).filter((l) => l && !l.deleted);
export const loansFor = (db, platform, status) => loansOf(db).filter((l) => (l.platform || '').toLowerCase() === (platform || '').toLowerCase() && (!status || l.status === status));
export const startMsOf = (l) => (l.startMs != null ? l.startMs : localMs(l.start));
// coins you can post as collateral: only those held on this platform's Spot wallet; fiat is not accepted
export function collateralChoices(db, platform) {
  const bal = balances(db), low = (platform || '').toLowerCase(), out = new Map();
  for (const a of db.accounts) {
    if (a.deleted || a.archived || a.type !== 'crypto' || (a.exchange || '').toLowerCase() !== low || (a.wallet || 'Spot') !== 'Spot') continue;
    const q = bal.get(a.id) || 0; if (q > 0) out.set(a.cur, (out.get(a.cur) || 0) + q);
  }
  return [...out.entries()].map(([cur, qty]) => ({ cur, qty })).sort((x, y) => y.qty * (homeFx(db, y.cur) || 0) - x.qty * (homeFx(db, x.cur) || 0));
}
// every coin of this platform you could borrow (the coins the app knows, plus the platform's own); you do not need to own it
export function loanCoins(db, platform) {
  const low = (platform || '').toLowerCase(), set = new Set(['USDT', 'USDC', 'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'TON', 'TRX', 'ADA', 'LTC', 'DAI', 'FDUSD']);
  for (const a of db.accounts) if (!a.deleted && a.type === 'crypto' && (a.exchange || '').toLowerCase() === low) set.add(a.cur);
  return [...set].filter((c) => c && c !== 'USD' && c !== 'JPY');
}
export const collValue = (db, coll) => coll.reduce((t, c) => t + (+c.qty || 0) * (homeFx(db, c.cur) || 0), 0);
// what the loan owes now. The balance starts at the borrowed amount; every payment restarts it from what was left, and it grows by the hour. Payments store the balance they were
// made against (owedBefore), so a balance you corrected to match the exchange stays corrected.
export const paysOf = (l) => (Array.isArray(l.pays) ? l.pays : []);
export const snapsOf = (l) => (Array.isArray(l.snaps) ? l.snaps : []);
// the app's numbers are only estimates (the exchange rounds and times interest its own way, and the APR can change). Every time you type what the exchange really shows,
// the gap is kept: error % = (actual - estimate) / estimate x 100, accuracy % = 100 - |error|.
export const errPct = (est, actual) => (est > 0 && Number.isFinite(actual) ? ((actual - est) / est) * 100 : 0);
export const accuracyPct = (est, actual) => Math.max(0, 100 - Math.abs(errPct(est, actual)));
// every time the balance was fixed: after a payment (what was left) or by you typing the exchange's balance. The newest one is where the estimate restarts.
const eventsOf = (l) => [...paysOf(l).map((p) => ({ ms: p.atMs, amt: Math.max(0, p.owedBefore - p.pay) })), ...snapsOf(l).map((x) => ({ ms: x.atMs, amt: x.balance }))].sort((a, b) => a.ms - b.ms);
export const checksOf = (l) => [...paysOf(l).filter((p) => p.est > 0).map((p) => ({ at: p.at, est: p.est, actual: p.owedBefore })), ...snapsOf(l).map((x) => ({ at: x.at, est: x.est, actual: x.balance }))].filter((c) => c.est > 0).sort((a, b) => (a.at < b.at ? -1 : 1));
export function accrued(db, l, nowMs = Date.now()) {
  const pays = paysOf(l), ev = eventsOf(l), last = ev[ev.length - 1], base = last ? { amt: last.amt, ms: last.ms } : { amt: l.principal, ms: startMsOf(l) };
  const end = l.status === 'closed' && l.endMs ? l.endMs : nowMs, t = last ? hoursSince(base.ms, end) : chargedHours(base.ms, end), owed = Math.max(0, base.amt) * (1 + growth(l.apr, t)), paid = pays.reduce((x, y) => x + y.pay, 0);
  const fxL = homeFx(db, l.loanCur) || 0, collHome = collValue(db, l.collateral || []);
  return { t, principal: l.principal, owed, paid, interest: Math.max(0, owed + paid - l.principal), collHome, ltv: ltvPct(owed * fxL, collHome) };
}
// type what the exchange shows (balance, or the interest so far, and the APR if it changed): the estimate restarts from it and the gap is kept as the error %
export function updateFromExchange(id, { balance, interest, apr, when } = {}) {
  const db = get(), l = loansOf(db).find((x) => x.id === id); if (!l || l.status !== 'open') return { ok: false, msg: 'This loan is already closed.' };
  const at = when || nowStamp(), atMs = localMs(at), a = accrued(db, l, atMs);
  let bal = balance == null || balance === '' ? NaN : num(balance); if (!(bal >= 0) || Number.isNaN(bal)) { if (interest != null && interest !== '') bal = l.principal + num(interest) - a.paid; else return { ok: false, msg: 'Enter the loan balance or the interest shown by the exchange.' }; }
  if (!(bal >= 0)) return { ok: false, msg: 'That balance is below zero.' };
  const newApr = apr == null || apr === '' ? l.apr : num(apr);
  commit((d) => { const r = (d.settings.cryptoLoans || []).find((x) => x.id === id); r.snaps = [...snapsOf(r), { atMs, at, balance: qtyR(bal), est: qtyR(a.owed), apr: newApr, interest: qtyR(bal + a.paid - l.principal) }]; r.apr = newApr; });
  const e = errPct(a.owed, bal);
  return { ok: true, err: e, msg: `Saved. The app estimated ${qtyR(a.owed)} ${l.loanCur}; yours is ${qtyR(bal)} (${e >= 0 ? '+' : ''}${e.toFixed(2)}%, accuracy ${accuracyPct(a.owed, bal).toFixed(2)}%).` };
}

// ---- checks shared by the form and the saving code ----
export function check({ db = get(), platform, loanCur, apr, amount, collateral }) {
  if (!platform) return { ok: false, msg: 'Open this inside an exchange.' };
  if (!loanCur) return { ok: false, msg: 'Choose the coin to borrow.' };
  if (!(num(amount) > 0)) return { ok: false, msg: 'Enter the loan amount.' };
  const coll = (collateral || []).filter((c) => c.cur && num(c.qty) > 0); if (!coll.length) return { ok: false, msg: 'Add at least one collateral coin.' };
  const avail = new Map(collateralChoices(db, platform).map((c) => [c.cur, c.qty]));
  for (const c of coll) { if (!CRYPTO.includes(c.cur) && !avail.has(c.cur)) return { ok: false, msg: `${c.cur} is not on this platform.` }; if (num(c.qty) > (avail.get(c.cur) || 0) + 1e-9) return { ok: false, msg: `You only have ${qtyR(avail.get(c.cur) || 0)} ${c.cur} in Spot.` }; }
  if (new Set(coll.map((c) => c.cur)).size !== coll.length) return { ok: false, msg: 'Each collateral coin can be added once.' };
  const fxL = homeFx(db, loanCur) || 0, cv = collValue(db, coll.map((c) => ({ cur: c.cur, qty: num(c.qty) }))), pct = ltvPct(num(amount) * fxL, cv);
  if (!(cv > 0) || !(fxL > 0)) return { ok: false, msg: 'A price is missing for the loan coin or the collateral. Set it in Prices first.' };
  if (pct > RECORD_MAX + 1e-9) return { ok: false, msg: `A loan can be recorded up to ${RECORD_MAX}% LTV. This one is ${pct.toFixed(1)}%.` };
  return { ok: true, ltv: pct, over: pct > LIMIT, collHome: cv };
}

// ---- take a loan ----
export function startLoan({ platform, loanCur, apr, amount, collateral, when }) {
  const db = get(), c = check({ db, platform, loanCur, apr, amount, collateral }); if (!c.ok) return c;
  const coll = collateral.filter((x) => x.cur && num(x.qty) > 0).map((x) => ({ cur: x.cur, qty: qtyR(num(x.qty)) })), amt = qtyR(num(amount)), at = when || nowStamp();
  for (const x of coll) { const r = internalMove({ platform, cur: x.cur, from: 'Spot', to: 'Loan', amount: x.qty, when: at }); if (!r.ok) return r; }
  const spot = ensureAsset(platform, loanCur, 'Spot'), id = uid(), debtId = uid();
  commit((d) => {
    const ex = (spot && spot.exchange) || platform;
    d.accounts.push(stamp({ id: debtId, name: `${ex} Crypto Loan ${loanCur}`, cur: loanCur, type: 'loan', open: 0, include: false, archived: false, cryptoLoan: id }));
    d.txs.push(stamp({ id: uid(), kind: 'transfer', amount: amt, cur: loanCur, fx: rateFor(d, loanCur) || 1, date: at, name: `Crypto Loan: borrowed ${loanCur}`, autoName: false, cat: '', acct: debtId, toAcct: spot.id, toAmount: amt, notes: `Collateral ${coll.map((x) => `${x.qty} ${x.cur}`).join(' + ')} · ${num(apr)}% APR · LTV ${c.ltv.toFixed(1)}%`, cryptoLoan: id }));
    d.settings.cryptoLoans = d.settings.cryptoLoans || [];
    d.settings.cryptoLoans.push({ id, platform: (spot && spot.exchange) || platform, loanCur, apr: num(apr), principal: amt, collateral: coll, start: at, startMs: localMs(at), status: 'open', debtId });
  });
  return { ok: true, id, ltv: c.ltv, over: c.over, msg: `Loan recorded: ${amt} ${loanCur} against ${coll.map((x) => `${x.qty} ${x.cur}`).join(' + ')}.` };
}

// ---- repay (all at once or in parts) ----
// current = the balance owed now (borrowed + interest, in the loan coin; app-calculated, you can correct it); pay = what is paid now, in the loan coin (all of it closes the loan);
// collUsed = the equivalent in the collateral coin when the payment is made out of the collateral (default), or src 'spot' to pay from the loan coin in Spot.
export function repayPlan(db, l, { current, pay, collCur, collUsed, src } = {}, nowMs = Date.now()) {
  const a = accrued(db, l, nowMs), cur = current == null || current === '' ? a.owed : num(current), pp = pay == null || pay === '' ? cur : num(pay);
  const cc = collCur || (l.collateral[0] && l.collateral[0].cur), fxL = homeFx(db, l.loanCur) || 0, fxC = homeFx(db, cc) || 0, source = src === 'spot' ? 'spot' : 'collateral';
  const eq = fxC > 0 ? qtyR(pp * fxL / fxC) : 0, used = collUsed == null || collUsed === '' ? eq : num(collUsed);
  return { ...a, est: a.owed, err: errPct(a.owed, cur), current: cur, pay: pp, full: pp + 1e-9 >= cur, left: Math.max(0, cur - pp), collCur: cc, collUsed: used, eq, src: source };
}
export function repayLoan(id, o = {}) {
  const db = get(), l = loansOf(db).find((x) => x.id === id); if (!l || l.status !== 'open') return { ok: false, msg: 'This loan is already closed.' };
  const at = o.when || nowStamp(), atMs = localMs(at), pl = repayPlan(db, l, o, atMs), debt = db.accounts.find((x) => x.id === l.debtId);
  if (!(pl.pay > 0)) return { ok: false, msg: 'Enter how much you are paying.' };
  const bal = balances(db), coll = l.collateral.find((c) => c.cur === pl.collCur), cAcct = findWalletAcct(db, l.platform, pl.collCur, 'Loan'), spot = findWalletAcct(db, l.platform, l.loanCur, 'Spot');
  if (pl.src === 'collateral') { if (!coll || !cAcct) return { ok: false, msg: 'Choose a collateral coin.' }; if (!(pl.collUsed > 0)) return { ok: false, msg: 'Enter the collateral used for this payment.' }; if (pl.collUsed > coll.qty + 1e-9) return { ok: false, msg: `Only ${qtyR(coll.qty)} ${pl.collCur} of collateral is left.` }; }
  else if (!spot || (bal.get(spot.id) || 0) + 1e-9 < pl.pay) return { ok: false, msg: `Spot needs ${qtyR(pl.pay)} ${l.loanCur} to pay this. Add or buy it first.` };
  const owedLedger = (() => { let o2 = 0; for (const t of db.txs) if (!t.deleted && t.cryptoLoan === id) { if (t.acct === l.debtId && t.kind === 'transfer') o2 += t.amount; if (t.toAcct === l.debtId && t.debtPay) o2 -= (t.toAmount != null ? t.toAmount : t.amount); } return o2; })();
  const toDebt = qtyR(Math.min(pl.pay, Math.max(0, owedLedger)));
  const rec0 = { atMs, at, est: qtyR(pl.est), owedBefore: pl.current, pay: pl.pay, collCur: pl.src === 'collateral' ? pl.collCur : '', collUsed: pl.src === 'collateral' ? pl.collUsed : 0, src: pl.src };
  const totalPaid = paysOf(l).reduce((x, y) => x + y.pay, 0) + pl.pay, interest = pl.full ? Math.max(0, qtyR(totalPaid - l.principal)) : 0;
  // 1 money out: from the collateral (collateral coin → the debt, in loan-coin units) or from Spot
  commit((d) => {
    const base = { kind: 'transfer', date: at, autoName: false, cat: '', debtPay: true, cryptoLoan: id, toAcct: l.debtId };
    if (toDebt > 0) {
      if (pl.src === 'collateral') d.txs.push(stamp({ ...base, id: uid(), amount: qtyR(pl.collUsed), cur: pl.collCur, fx: rateFor(d, pl.collCur) || 1, acct: cAcct.id, toAmount: toDebt, name: `Crypto Loan: ${pl.full ? 'final' : 'partial'} payment with ${pl.collCur} collateral`, notes: `${qtyR(pl.collUsed)} ${pl.collCur} paid ${toDebt} ${l.loanCur}` }));
      else d.txs.push(stamp({ ...base, id: uid(), amount: toDebt, cur: l.loanCur, fx: rateFor(d, l.loanCur) || 1, acct: spot.id, toAmount: toDebt, name: `Crypto Loan: ${pl.full ? 'final' : 'partial'} payment` }));
    }
    const rec = (d.settings.cryptoLoans || []).find((x) => x.id === id);
    rec.pays = [...paysOf(rec), rec0];
    if (pl.src === 'collateral' && coll) { const c = rec.collateral.find((x) => x.cur === pl.collCur); c.qty = qtyR(Math.max(0, c.qty - pl.collUsed)); }
    if (!pl.full) return;
    // fully repaid: ONE expense for all the interest, then the collateral that is left goes back to Spot
    if (interest > 0) {
      const cat = findOrAddCategory(d, 'Financial loss', 'Crypto loan interest', 'expense');
      let acct = pl.src === 'spot' ? spot : cAcct, cur = l.loanCur, amt = interest;
      if (pl.src === 'collateral') { const fxL = homeFx(d, l.loanCur) || 0, fxC = homeFx(d, pl.collCur) || 0; cur = pl.collCur; amt = qtyR(fxC > 0 ? interest * fxL / fxC : 0); }
      if (acct && amt > 0) d.txs.push(stamp({ id: uid(), kind: 'expense', amount: amt, cur, fx: rateFor(d, cur) || 1, date: at, name: `Crypto Loan interest (${l.loanCur} loan)`, autoName: false, cat: cat.id, acct: acct.id, notes: `${interest} ${l.loanCur} of interest in total, hourly compounding, ${l.apr}% APR`, cryptoLoan: id }));
    }
    rec.status = 'closed'; rec.end = at; rec.endMs = atMs; rec.paid = { total: totalPaid, interest, loanCur: l.loanCur };
  });
  if (pl.full) { for (const c of get().settings.cryptoLoans.find((x) => x.id === id).collateral) if (c.qty > 0) { const r = internalMove({ platform: l.platform, cur: c.cur, from: 'Loan', to: 'Spot', amount: c.qty, when: at }); if (!r.ok) return r; } }
  return { ok: true, full: pl.full, left: pl.left, msg: pl.full ? `Loan closed. Interest ${interest} ${l.loanCur} saved as an expense.` : `Partial payment saved. ${qtyR(pl.left)} ${l.loanCur} left to pay. No spending is recorded until the loan is fully repaid.` };
}
