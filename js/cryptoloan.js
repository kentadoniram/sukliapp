// Crypto Loan: borrow one coin against coins you lock on the SAME platform.
// Interest is charged by the hour and compounds every hour, in the SAME coin as each collateral:  interest = collateral × ((1 + APR / (365 × 24))^t − 1)
// t counts the hour marks passed since the loan began. The first mark is the one right after the start (08:59:59 → 09:00 is t = 1), the opposite of Earn.
// Loans live in settings.cryptoLoans. The ledger gets ordinary entries: collateral moves Spot → Loan (Internal Transfer), the borrowed coin arrives in Spot from a debt
// account, repaying moves it back, and the interest becomes an expense in Financial loss, in the collateral coin.
import { get, commit, uid, stamp, nowStamp, balances, homeFx, rateFor, qtyR, findOrAddCategory, CRYPTO } from './core.js';
import { H, localMs } from './earn.js';
import { internalMove, findWalletAcct } from './internal.js';
import { ensureAsset } from './tokens.js';

export const LIMIT = 80, RECORD_MAX = 150;   // real borrowing limit 80 % of the collateral value; for recording, up to 150 %
export const HOUR_COMP = 365 * 24;
const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

// ---- pure maths (unit-tested) ----
export const hoursSince = (startMs, nowMs) => Math.max(0, Math.floor(nowMs / H) - Math.floor(startMs / H));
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
// what the loan owes now: principal (loan coin) and the interest of each collateral (in that collateral's own coin)
export function accrued(db, l, nowMs = Date.now()) {
  const t = hoursSince(startMsOf(l), l.status === 'closed' && l.endMs ? l.endMs : nowMs);
  const ints = (l.collateral || []).map((c) => ({ cur: c.cur, qty: c.qty, units: interestOf(c.qty, l.apr, t) }));
  const fxL = homeFx(db, l.loanCur) || 0, intHome = ints.reduce((s, i) => s + i.units * (homeFx(db, i.cur) || 0), 0);
  const intLoan = fxL > 0 ? intHome / fxL : 0;
  return { t, ints, intHome, intLoan, principal: l.principal, owed: l.principal + intLoan, ltv: ltvPct(l.principal * fxL, collValue(db, l.collateral || [])), collHome: collValue(db, l.collateral || []) };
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

// ---- repay ----
// loaned = the loan coin you pay back for the borrowed amount; current = the whole amount you owe now (borrowed + interest, in the loan coin). Both can be edited.
// What is left (current − loaned) is the interest; it is taken from the collateral, in the collateral's own coin, split in proportion to what each earned.
export function repayPlan(db, l, { current, loaned } = {}, nowMs = Date.now()) {
  const a = accrued(db, l, nowMs), cur = current == null || current === '' ? a.owed : num(current), lo = loaned == null || loaned === '' ? l.principal : num(loaned);
  const intLoan = Math.max(0, cur - lo), fxL = homeFx(db, l.loanCur) || 0, base = a.intHome || 0;
  const ints = (l.collateral || []).map((c) => { const home = (c.qty ? c.qty : 0) * (homeFx(db, c.cur) || 0), share = base > 0 ? (a.ints.find((i) => i.cur === c.cur).units * (homeFx(db, c.cur) || 0)) / base : 1 / (l.collateral.length || 1), fxC = homeFx(db, c.cur) || 0;
    return { cur: c.cur, qty: c.qty, units: qtyR(fxC > 0 ? (intLoan * fxL * share) / fxC : 0), home }; });
  return { ...a, current: cur, loaned: lo, intLoan, ints };
}
export function repayLoan(id, { current, loaned, when } = {}) {
  const db = get(), l = loansOf(db).find((x) => x.id === id); if (!l || l.status !== 'open') return { ok: false, msg: 'This loan is already closed.' };
  const plan = repayPlan(db, l, { current, loaned }), at = when || nowStamp();
  if (!(plan.loaned > 0)) return { ok: false, msg: 'Enter how much of the loan you are paying back.' };
  const spot = findWalletAcct(db, l.platform, l.loanCur, 'Spot'), bal = balances(db);
  if (!spot || (bal.get(spot.id) || 0) + 1e-9 < plan.loaned) return { ok: false, msg: `Spot needs ${qtyR(plan.loaned)} ${l.loanCur} to pay this back. Add or buy it first.` };
  for (const c of l.collateral) { const r = internalMove({ platform: l.platform, cur: c.cur, from: 'Loan', to: 'Spot', amount: c.qty, when: at }); if (!r.ok) return r; }
  commit((d) => {
    d.txs.push(stamp({ id: uid(), kind: 'transfer', amount: qtyR(plan.loaned), cur: l.loanCur, fx: rateFor(d, l.loanCur) || 1, date: at, name: `Crypto Loan: repaid ${l.loanCur}`, autoName: false, cat: '', acct: spot.id, toAcct: l.debtId, toAmount: qtyR(plan.loaned), debtPay: true, cryptoLoan: id }));
    const cat = findOrAddCategory(d, 'Financial loss', 'Crypto loan interest', 'expense');
    for (const i of plan.ints) {
      if (!(i.units > 0)) continue;
      const sp = d.accounts.find((x) => !x.deleted && x.cur === i.cur && (x.exchange || '').toLowerCase() === l.platform.toLowerCase() && (x.wallet || 'Spot') === 'Spot');
      if (sp) d.txs.push(stamp({ id: uid(), kind: 'expense', amount: i.units, cur: i.cur, fx: rateFor(d, i.cur) || 1, date: at, name: `Crypto Loan interest (${i.cur})`, autoName: false, cat: cat.id, acct: sp.id, notes: `Hourly compounding, ${l.apr}% APR`, cryptoLoan: id }));
    }
    const rec = (d.settings.cryptoLoans || []).find((x) => x.id === id);
    if (rec) { rec.status = 'closed'; rec.end = at; rec.endMs = localMs(at); rec.paid = { current: plan.current, loaned: plan.loaned, interest: plan.ints.map((i) => ({ cur: i.cur, units: i.units })) }; }
  });
  return { ok: true, msg: `Loan closed. Interest ${plan.ints.map((i) => `${i.units} ${i.cur}`).join(' + ')} recorded as an expense.` };
}
