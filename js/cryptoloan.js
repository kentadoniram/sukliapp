// Crypto Loan: borrow one coin against coins you lock on the SAME platform.
// Interest is charged by the hour and compounds every hour, on the LOAN (the coin you borrowed, never the collateral):  interest = loan × ((1 + APR / (365 × 24))^t − 1)
// t = charged hours: the hour you borrow in is charged at once (t = 1 at 08:59:59, so repaying within seconds still owes that hour), t = 2 at 09:00, 3 at 10:00… (the opposite of Earn). After a payment or an update from the exchange, hours count from that moment.
// Partial payments lower the loan; nothing is recorded as spending until the loan is fully repaid. Then the interest (everything paid above the borrowed amount) is saved as ONE expense.
// Two kinds of loan. FLEXIBLE (above) can be repaid any time and its rate can swing. FIXED TERM (e.g. 3 days) is priced once, by the day: total due = loan × (1 + APR / 365)^days, and it does not grow after that.
// On the maturity time the app finishes it by itself: the due amount is paid from the collateral (at today's prices), the rest of the collateral returns to Spot, and a notification tells you (you can then correct the final numbers).
// LIQUIDATION is never automatic here: when the exchange force-closes a loan (92 % LTV, 2 % penalty fee) you choose that option in Repay and the penalty is saved as its own expense.
// Loans live in settings.cryptoLoans. The ledger gets ordinary entries: collateral moves Spot → Loan (Internal Transfer), the borrowed coin arrives in Spot from a debt
// account, repaying (in parts or at once) pays that debt off, and the interest becomes an expense in Financial loss when the loan is closed.
import { get, commit, uid, stamp, nowStamp, balances, homeFx, rateFor, qtyR, findOrAddCategory, CRYPTO } from './core.js';
import { num } from './basics.js';
import { DAY_MS, DAYS_PER_YEAR, HOURS_PER_YEAR } from './time.js';
import { compound } from './interestmath.js';
import { H, localMs } from './earn.js';
import { internalMove, findWalletAcct } from './internal.js';
import { ensureAsset } from './tokens.js';
import { payNow, knownOf, knowsNow } from './loansync.js';

export const LIMIT = 80, RECORD_MAX = 150;   // real borrowing limit 80 % of the collateral value; for recording, up to 150 %
export const HOUR_COMP = HOURS_PER_YEAR;
export const LIQ_LTV = 92, PENALTY_PCT = 2, TERM_DEFAULT = 3;   // exchange liquidation level (LTV %), penalty fee (% of the loan), default fixed term (days)
const DAY = DAY_MS;

// ---- pure maths (unit-tested) ----
export const hoursSince = (startMs, nowMs) => Math.max(0, Math.floor(nowMs / H) - Math.floor(startMs / H));
// charged hours: the hour you borrow in is charged AT ONCE (repay within seconds and that first hour is owed), then one more at every hour mark
export const chargedHours = (startMs, nowMs) => hoursSince(startMs, nowMs) + 1;
export const growth = (apr, t) => compound(apr, HOUR_COMP, Math.max(0, t));
export const fixedGrowth = (apr, days) => compound(apr, DAYS_PER_YEAR, Math.max(0, +days || 0));
export const termDays = (l) => (l && l.term && +l.term.days > 0 ? Math.round(+l.term.days) : 0);
export const maturityMs = (l) => (termDays(l) ? startMsOf(l) + termDays(l) * DAY : 0);
export const interestOf = (qty, apr, t) => (+qty || 0) * growth(apr, t);
export const ltvPct = (loanValue, collValue) => (collValue > 0 ? (loanValue / collValue) * 100 : 0);
export const maxLoanValue = (collValue, pct = LIMIT) => collValue * pct / 100;

// ---- reading ----
export const loansOf = (db) => ((db.settings && db.settings.cryptoLoans) || []).filter((l) => l && !l.deleted);
export const loansFor = (db, platform, status) => loansOf(db).filter((l) => (l.platform || '').toLowerCase() === (platform || '').toLowerCase() && (!status || l.status === status));
export function startMsOf(l) { return l.startMs != null ? l.startMs : localMs(l.start); }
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
  const low = (platform || '').toLowerCase(), set = new Set(['USDT', 'USDC', 'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'TON', 'TRX', 'ADA', 'LTC', 'DAI', 'FDUSD', 'U']);
  for (const a of db.accounts) if (!a.deleted && a.type === 'crypto' && (a.exchange || '').toLowerCase() === low) set.add(a.cur);
  return [...set].filter((c) => c && c !== 'USD' && c !== 'JPY');
}
export const collValue = (db, coll) => coll.reduce((t, c) => t + (+c.qty || 0) * (homeFx(db, c.cur) || 0), 0);
// what the loan owes now. The balance starts at the borrowed amount; every payment restarts it from what was left, and it grows by the hour. Payments store the balance they were
// made against (owedBefore), so a balance you corrected to match the exchange stays corrected.
// payments as they stand now: one whose entry was deleted is left out, an edited one counts at its new amount (loansync.js)
const allPays = (l) => (Array.isArray(l.pays) ? l.pays : []);
// a payment removed or changed after a later record was made moves that record's balance by the difference (with the interest on it), until an update from the exchange
function shiftOf(l, e) {
  return allPays(l).slice(0, e.pay != null ? allPays(l).indexOf(e) : undefined).reduce((sum, p) => {
    const d = knownOf(e, p) - payNow(p);
    if (!d || p.atMs > e.atMs || snapsOf(l).some((x) => x.atMs >= p.atMs && x.atMs <= e.atMs)) return sum;
    return sum + d * (termDays(l) ? 1 : 1 + growth(l.apr, hoursSince(p.atMs, e.atMs)));
  }, 0);
}
export const paysOf = (l) => allPays(l).filter((p) => !p.off).map((p) => ({ ...p, pay: payNow(p), collUsed: p.now ? p.now.used : p.collUsed, owedBefore: p.owedBefore + shiftOf(l, p) }));
export const snapsOf = (l) => (Array.isArray(l.snaps) ? l.snaps : []);
// the app's numbers are only estimates (the exchange rounds and times interest its own way, and the APR can change). Every time you type what the exchange really shows,
// the gap is kept: error % = (actual - estimate) / estimate x 100, accuracy % = 100 - |error|.
export const errPct = (est, actual) => (est > 0 && Number.isFinite(actual) ? ((actual - est) / est) * 100 : 0);
export const accuracyPct = (est, actual) => Math.max(0, 100 - Math.abs(errPct(est, actual)));
// every time the balance was fixed: after a payment (what was left) or by you typing the exchange's balance. The newest one is where the estimate restarts.
export const adjsOf = (l) => (Array.isArray(l.adjs) ? l.adjs : []);
// extra borrowing re-bases the balance too: from that time the interest runs on (what was owed + what was added)
const eventsOf = (l) => [...paysOf(l).map((p) => ({ ms: p.atMs, amt: Math.max(0, p.owedBefore - p.pay) })), ...snapsOf(l).map((x) => ({ ms: x.atMs, amt: x.balance })), ...adjsOf(l).filter((a) => a.kind === 'borrow').map((a) => ({ ms: a.atMs, amt: Math.max(0, a.after + shiftOf(l, a)) }))].sort((a, b) => a.ms - b.ms);
// what is owed at a moment, from the newest balance fixed before it (the start, a payment, an update or extra borrowing)
export function owedAt(l, ms) {
  const ev = eventsOf(l).filter((e) => e.ms <= ms), last = ev[ev.length - 1], days = termDays(l);
  if (days) return Math.max(0, last ? last.amt : l.principal * (1 + fixedGrowth(l.apr, days)));
  const base = last || { amt: l.principal, ms: startMsOf(l) };
  return Math.max(0, base.amt) * (1 + growth(l.apr, last ? hoursSince(base.ms, ms) : chargedHours(base.ms, ms)));
}
export const checksOf = (l) => [...paysOf(l).filter((p) => p.est > 0).map((p) => ({ at: p.at, est: p.est, actual: p.owedBefore })), ...snapsOf(l).map((x) => ({ at: x.at, est: x.est, actual: x.balance }))].filter((c) => c.est > 0).sort((a, b) => (a.at < b.at ? -1 : 1));
export function accrued(db, l, nowMs = Date.now()) {
  const pays = paysOf(l), ev = eventsOf(l), last = ev[ev.length - 1], base = last ? { amt: last.amt, ms: last.ms } : { amt: l.principal, ms: startMsOf(l) };
  const days = termDays(l), end = l.status === 'closed' && l.endMs ? l.endMs : nowMs;
  // fixed term: the total due is set on day one and stays; flexible: grows every charged hour
  const t = days ? days : last ? hoursSince(base.ms, end) : chargedHours(base.ms, end), owed = owedAt(l, end), paid = pays.reduce((x, y) => x + y.pay, 0);
  const fxL = homeFx(db, l.loanCur) || 0, collHome = collValue(db, l.collateral || []);
  return { t, days, fixed: days > 0, principal: l.principal, owed, paid, interest: Math.max(0, owed + paid - l.principal), collHome, ltv: ltvPct(owed * fxL, collHome) };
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
export function startLoan({ platform, loanCur, apr, amount, collateral, when, termDays: td }) {
  const db = get(), c = check({ db, platform, loanCur, apr, amount, collateral }); if (!c.ok) return c;
  const coll = collateral.filter((x) => x.cur && num(x.qty) > 0).map((x) => ({ cur: x.cur, qty: qtyR(num(x.qty)) })), amt = qtyR(num(amount)), at = when || nowStamp();
  for (const x of coll) { const r = internalMove({ platform, cur: x.cur, from: 'Spot', to: 'Loan', amount: x.qty, when: at }); if (!r.ok) return r; }
  const spot = ensureAsset(platform, loanCur, 'Spot'), id = uid(), debtId = uid();
  commit((d) => {
    const ex = (spot && spot.exchange) || platform;
    d.accounts.push(stamp({ id: debtId, name: `${ex} Crypto Loan ${loanCur}`, cur: loanCur, type: 'loan', open: 0, include: false, archived: false, cryptoLoan: id }));
    d.txs.push(stamp({ id: uid(), kind: 'transfer', amount: amt, cur: loanCur, fx: rateFor(d, loanCur) || 1, date: at, name: `Crypto Loan: borrowed ${loanCur}`, autoName: false, cat: '', acct: debtId, toAcct: spot.id, toAmount: amt, notes: `Collateral ${coll.map((x) => `${x.qty} ${x.cur}`).join(' + ')} · ${num(apr)}% APR${num(td) > 0 ? ` · fixed ${Math.round(num(td))} days` : ''} · LTV ${c.ltv.toFixed(1)}%`, cryptoLoan: id }));
    d.settings.cryptoLoans = d.settings.cryptoLoans || [];
    d.settings.cryptoLoans.push({ id, platform: (spot && spot.exchange) || platform, loanCur, apr: num(apr), principal: amt, collateral: coll, start: at, startMs: localMs(at), status: 'open', debtId, ...(num(td) > 0 ? { term: { days: Math.round(num(td)) } } : {}) });
  });
  return { ok: true, id, ltv: c.ltv, over: c.over, msg: `Loan recorded: ${amt} ${loanCur} against ${coll.map((x) => `${x.qty} ${x.cur}`).join(' + ')}.` };
}

// ---- change collateral or borrow more, at a date and time you choose ----
// kind: 'coll+' lock more collateral (Spot → Loan), 'coll-' take collateral back (Loan → Spot), 'borrow' borrow more of the loan coin.
// The change must be dated after the loan started and after the latest payment, update or change, so the balance stays in order.
export const ADJ_KINDS = ['coll+', 'coll-', 'borrow'];
const lastEventMs = (l) => Math.max(startMsOf(l), ...eventsOf(l).map((e) => e.ms), ...adjsOf(l).map((a) => a.atMs));
export function adjustPlan(db, l, { kind, cur, qty, amount, when } = {}, nowMs = Date.now()) {
  const at = when || nowStamp(), atMs = localMs(at) || nowMs, owedNow = owedAt(l, atMs), fxL = homeFx(db, l.loanCur) || 0;
  let coll = (l.collateral || []).map((c) => ({ cur: c.cur, qty: c.qty })), add = 0, after = owedNow;
  if (kind === 'coll+' || kind === 'coll-') {
    const q = num(qty), sign = kind === 'coll+' ? 1 : -1, row = coll.find((c) => c.cur === cur);
    if (row) row.qty = qtyR(Math.max(0, row.qty + sign * q)); else if (sign > 0 && cur) coll.push({ cur, qty: qtyR(q) });
    coll = coll.filter((c) => c.qty > 0);
  } else if (kind === 'borrow') {
    add = qtyR(num(amount));
    // fixed term: the extra amount is priced for the days left; flexible: it joins the balance and the hours restart
    const dleft = termDays(l) ? Math.max(0, (maturityMs(l) - atMs) / DAY) : 0;
    after = owedNow + (termDays(l) ? add * (1 + fixedGrowth(l.apr, dleft)) : add);
  }
  const collHome = collValue(db, coll);
  return { at, atMs, owedNow, after, add, coll, collHome, ltvBefore: ltvPct(owedNow * fxL, collValue(db, l.collateral || [])), ltv: ltvPct(after * fxL, collHome) };
}
export function adjustLoan(id, o = {}) {
  const db = get(), l = loansOf(db).find((x) => x.id === id); if (!l || l.status !== 'open') return { ok: false, msg: 'This loan is already closed.' };
  if (!ADJ_KINDS.includes(o.kind)) return { ok: false, msg: 'Choose what to change.' };
  const at = o.when || nowStamp(), atMs = localMs(at);
  if (!Number.isFinite(atMs)) return { ok: false, msg: 'Enter a valid date and time.' };
  if (atMs < lastEventMs(l)) return { ok: false, msg: `Date it after the latest change on this loan (${new Date(lastEventMs(l)).toLocaleString()}).` };
  const pl = adjustPlan(db, l, { ...o, when: at }, atMs), q = num(o.qty), amt = num(o.amount);
  if (o.kind === 'borrow') {
    if (!(amt > 0)) return { ok: false, msg: 'Enter how much more you borrow.' };
  } else {
    if (!o.cur) return { ok: false, msg: 'Choose a collateral coin.' };
    if (!(q > 0)) return { ok: false, msg: 'Enter the collateral amount.' };
    const have = (l.collateral.find((c) => c.cur === o.cur) || { qty: 0 }).qty;
    if (o.kind === 'coll-') { if (q > have + 1e-9) return { ok: false, msg: `Only ${qtyR(have)} ${o.cur} is locked as collateral.` }; if (!pl.coll.length) return { ok: false, msg: 'Keep at least one collateral coin, or repay the loan.' }; }
    else { const spot = findWalletAcct(db, l.platform, o.cur, 'Spot'), avail = spot ? (balances(db).get(spot.id) || 0) : 0; if (q > avail + 1e-9) return { ok: false, msg: `You only have ${qtyR(avail)} ${o.cur} in Spot.` }; }
  }
  if (!(pl.collHome > 0) || !(homeFx(db, l.loanCur) > 0)) return { ok: false, msg: 'A price is missing for the loan coin or the collateral. Set it in Prices first.' };
  if (pl.ltv > RECORD_MAX + 1e-9) return { ok: false, msg: `After this change the LTV would be ${pl.ltv.toFixed(1)}%. A loan can be recorded up to ${RECORD_MAX}%.` };
  if (o.kind !== 'borrow') { const r = internalMove({ platform: l.platform, cur: o.cur, from: o.kind === 'coll+' ? 'Spot' : 'Loan', to: o.kind === 'coll+' ? 'Loan' : 'Spot', amount: qtyR(q), when: at }); if (!r.ok) return r; }
  const spot = o.kind === 'borrow' ? ensureAsset(l.platform, l.loanCur, 'Spot') : null;
  commit((d) => {
    const rec = (d.settings.cryptoLoans || []).find((x) => x.id === id);
    const adj = { id: uid(), kind: o.kind, at, atMs, knows: knowsNow(rec.pays), owedBefore: qtyR(pl.owedNow), ...(o.kind === 'borrow' ? { amount: qtyR(amt), after: qtyR(pl.after) } : { cur: o.cur, qty: qtyR(q) }) };
    rec.adjs = [...adjsOf(rec), adj];
    if (o.kind === 'borrow') {
      rec.principal = qtyR(rec.principal + adj.amount);
      d.txs.push(stamp({ id: uid(), kind: 'transfer', amount: adj.amount, cur: l.loanCur, fx: rateFor(d, l.loanCur) || 1, date: at, name: `Crypto Loan: borrowed more ${l.loanCur}`, autoName: false, cat: '', acct: l.debtId, toAcct: spot.id, toAmount: adj.amount, notes: `Additional loan · ${l.apr}% APR`, cryptoLoan: id }));
    } else {
      const c = rec.collateral.find((x) => x.cur === o.cur), sign = o.kind === 'coll+' ? 1 : -1;
      if (c) c.qty = qtyR(Math.max(0, c.qty + sign * q)); else rec.collateral.push({ cur: o.cur, qty: qtyR(q) });
      rec.collateral = rec.collateral.filter((x) => x.qty > 0);
    }
  });
  const label = { 'coll+': `Added ${qtyR(q)} ${o.cur} collateral.`, 'coll-': `Took back ${qtyR(q)} ${o.cur} collateral.`, borrow: `Borrowed ${qtyR(amt)} ${l.loanCur} more.` }[o.kind];
  return { ok: true, ltv: pl.ltv, over: pl.ltv > LIMIT, msg: `${label} LTV is now ${pl.ltv.toFixed(1)}%.` };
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
  const at = o.when || nowStamp(), atMs = localMs(at), liq = !!o.liquidate, debt = db.accounts.find((x) => x.id === l.debtId);
  // liquidation (user-initiated): the whole loan is paid from the collateral, plus the exchange's penalty fee (% of the loan)
  const pl = repayPlan(db, l, liq ? { ...o, pay: '', src: 'collateral' } : o, atMs);
  const penPct = liq ? (o.penaltyPct == null || o.penaltyPct === '' ? PENALTY_PCT : Math.max(0, num(o.penaltyPct))) : 0, penAmt = liq ? qtyR(pl.current * penPct / 100) : 0;
  const penColl = (() => { const fL = homeFx(db, l.loanCur) || 0, fC = homeFx(db, pl.collCur) || 0; return liq && fC > 0 ? qtyR(penAmt * fL / fC) : 0; })();
  if (!(pl.pay > 0)) return { ok: false, msg: 'Enter how much you are paying.' };
  const bal = balances(db), coll = l.collateral.find((c) => c.cur === pl.collCur), cAcct = findWalletAcct(db, l.platform, pl.collCur, 'Loan'), spot = findWalletAcct(db, l.platform, l.loanCur, 'Spot');
  if (pl.src === 'collateral') { if (!coll || !cAcct) return { ok: false, msg: 'Choose a collateral coin.' }; if (!(pl.collUsed > 0)) return { ok: false, msg: 'Enter the collateral used for this payment.' }; if (pl.collUsed + penColl > coll.qty + 1e-9) return { ok: false, msg: liq ? `${pl.collCur} collateral (${qtyR(coll.qty)}) does not cover the loan and the ${penPct}% penalty (${qtyR(pl.collUsed + penColl)}). Pick another coin or untick liquidation.` : `Only ${qtyR(coll.qty)} ${pl.collCur} of collateral is left.` }; }
  else if (!spot || (bal.get(spot.id) || 0) + 1e-9 < pl.pay) return { ok: false, msg: `Spot needs ${qtyR(pl.pay)} ${l.loanCur} to pay this. Add or buy it first.` };
  const owedLedger = (() => { let o2 = 0; for (const t of db.txs) if (!t.deleted && t.cryptoLoan === id) { if (t.acct === l.debtId && t.kind === 'transfer') o2 += t.amount; if (t.toAcct === l.debtId && t.debtPay) o2 -= (t.toAmount != null ? t.toAmount : t.amount); } return o2; })();
  const toDebt = qtyR(Math.min(pl.pay, Math.max(0, owedLedger)));
  const rec0 = { id: uid(), atMs, at, est: qtyR(pl.est), owedBefore: pl.current, pay: pl.pay, collCur: pl.src === 'collateral' ? pl.collCur : '', collUsed: pl.src === 'collateral' ? pl.collUsed : 0, src: pl.src };
  const totalPaid = paysOf(l).reduce((x, y) => x + y.pay, 0) + pl.pay, interest = pl.full ? Math.max(0, qtyR(totalPaid - l.principal)) : 0;
  // the interest is its own expense, so out of collateral the final payment entry takes only the rest (or the collateral would pay the interest twice)
  const intColl = (d) => { const fL = homeFx(d, l.loanCur) || 0, fC = homeFx(d, pl.collCur) || 0; return qtyR(fC > 0 ? interest * fL / fC : 0); };
  const intOut = (d) => (pl.full && pl.src === 'collateral' ? intColl(d) : 0);
  // 1 money out: from the collateral (collateral coin → the debt, in loan-coin units) or from Spot
  commit((d) => {
    const base = { kind: 'transfer', date: at, autoName: false, cat: '', debtPay: true, cryptoLoan: id, toAcct: l.debtId };
    const rec = (d.settings.cryptoLoans || []).find((x) => x.id === id), add = (t) => { d.txs.push(stamp(t)); return t.id; };
    if (toDebt > 0) {
      rec0.txId = uid(); rec0.tx0 = { to: toDebt, amt: pl.src === 'collateral' ? qtyR(Math.max(0, pl.collUsed - intOut(d))) : toDebt };
      if (pl.src === 'collateral') d.txs.push(stamp({ ...base, id: rec0.txId, amount: rec0.tx0.amt, cur: pl.collCur, fx: rateFor(d, pl.collCur) || 1, acct: cAcct.id, toAmount: toDebt, name: `Crypto Loan: ${pl.full ? 'final' : 'partial'} payment with ${pl.collCur} collateral`, notes: `${qtyR(pl.collUsed)} ${pl.collCur} paid ${toDebt} ${l.loanCur}` }));
      else d.txs.push(stamp({ ...base, id: rec0.txId, amount: toDebt, cur: l.loanCur, fx: rateFor(d, l.loanCur) || 1, acct: spot.id, toAmount: toDebt, name: `Crypto Loan: ${pl.full ? 'final' : 'partial'} payment` }));
    }
    Object.assign(rec0, { knows: knowsNow(rec.pays), applied: pl.src === 'collateral' ? qtyR(pl.collUsed + (pl.full ? penColl : 0)) : 0 }, pl.full ? { closes: true, penColl, links: [] } : {});
    rec.pays = [...(rec.pays || []), rec0];
    if (pl.src === 'collateral' && coll) { const c = rec.collateral.find((x) => x.cur === pl.collCur); c.qty = qtyR(Math.max(0, c.qty - pl.collUsed - (pl.full ? penColl : 0))); }
    if (!pl.full) return;
    for (const x of rec.pays) x.seen = payNow(x);   // the total below already counts these
    // fully repaid: ONE expense for all the interest, then the collateral that is left goes back to Spot
    if (interest > 0) {
      const cat = findOrAddCategory(d, 'Financial loss', 'Crypto loan interest', 'expense');
      let acct = pl.src === 'spot' ? spot : cAcct, cur = l.loanCur, amt = interest;
      if (pl.src === 'collateral') { cur = pl.collCur; amt = intColl(d); }
      if (acct && amt > 0) rec0.links.push(add({ id: uid(), kind: 'expense', amount: amt, cur, fx: rateFor(d, cur) || 1, date: at, name: `Crypto Loan interest (${l.loanCur} loan)`, autoName: false, cat: cat.id, acct: acct.id, notes: `${interest} ${l.loanCur} of interest in total, ${termDays(l) ? `${termDays(l)}-day fixed term` : 'hourly compounding'}, ${l.apr}% APR`, cryptoLoan: id, clKind: 'interest' }));
    }
    if (liq && penAmt > 0 && penColl > 0 && cAcct) {
      const cat = findOrAddCategory(d, 'Financial loss', 'Crypto loan penalty', 'expense');
      rec0.links.push(add({ id: uid(), kind: 'expense', amount: penColl, cur: pl.collCur, fx: rateFor(d, pl.collCur) || 1, date: at, name: `Crypto Loan liquidation penalty (${l.loanCur} loan)`, autoName: false, cat: cat.id, acct: cAcct.id, notes: `${penPct}% penalty fee on ${qtyR(pl.current)} ${l.loanCur} = ${penAmt} ${l.loanCur}`, cryptoLoan: id, clKind: 'penalty' }));
    }
    delete rec.reopened; rec.status = 'closed'; rec.end = at; rec.endMs = atMs; rec.paid = { total: totalPaid, interest, loanCur: l.loanCur };
    if (liq) { rec.liquidated = true; rec.penalty = { pct: penPct, amt: penAmt, loanCur: l.loanCur }; }
  });
  if (pl.full) { for (const c of get().settings.cryptoLoans.find((x) => x.id === id).collateral) if (c.qty > 0) { const r = internalMove({ platform: l.platform, cur: c.cur, from: 'Loan', to: 'Spot', amount: c.qty, when: at }); if (!r.ok) return r; commit((d) => { (d.settings.cryptoLoans.find((x) => x.id === id).pays.find((p) => p.id === rec0.id).links).push(r.id); }); } }
  return { ok: true, full: pl.full, left: pl.left, msg: pl.full ? `${liq ? 'Loan liquidated. ' : 'Loan closed. '}Interest ${interest} ${l.loanCur}${liq && penAmt ? ` and ${penPct}% penalty ${penAmt} ${l.loanCur}` : ''} saved as ${liq && penAmt ? 'expenses' : 'an expense'}.` : `Partial payment saved. ${qtyR(pl.left)} ${l.loanCur} left to pay. No spending is recorded until the loan is fully repaid.` };
}

// ---- fixed term: finish by itself on the maturity time ----
// Called when the app starts and then every minute. A matured fixed loan is paid from the collateral at today's prices, dated at the maturity time; what is left of the collateral goes back to Spot.
// If the collateral cannot cover the amount due, everything it can is paid, the loan is finished anyway and `short` keeps what is still owed, so you can correct it.
export function sweepLoans(nowMs = Date.now()) {
  const done = [];
  for (const l0 of loansOf(get())) {
    if (l0.status !== 'open' || l0.reopened || !termDays(l0) || maturityMs(l0) > nowMs) continue;
    const mat = maturityMs(l0), when = nowStamp(new Date(mat)), db = get(), a = accrued(db, l0, mat), fxL = homeFx(db, l0.loanCur) || 0;
    let remaining = a.owed, ok = false;
    const cols = l0.collateral.filter((c) => c.qty > 0).map((c) => ({ ...c, fx: homeFx(db, c.cur) || 0 })).sort((x, y) => y.qty * y.fx - x.qty * x.fx);
    for (const c of cols) {
      if (!(c.fx > 0) || !(fxL > 0)) continue;
      const val = c.qty * c.fx / fxL;
      if (val + 1e-9 >= remaining) { ok = repayLoan(l0.id, { pay: '', collCur: c.cur, collUsed: qtyR(Math.min(c.qty, remaining * fxL / c.fx)), src: 'collateral', when }).ok; break; }
      const r = repayLoan(l0.id, { pay: qtyR(val), collCur: c.cur, collUsed: c.qty, src: 'collateral', when }); if (r.ok) remaining -= val;
    }
    commit((d) => {
      const r = (d.settings.cryptoLoans || []).find((x) => x.id === l0.id); if (!r) return;
      if (ok) { r.auto = true; return; }
      const tot = paysOf(r).reduce((x, y) => x + y.pay, 0); for (const x of r.pays || []) x.seen = payNow(x);
      r.status = 'closed'; r.end = when; r.endMs = mat; r.auto = true; r.short = qtyR(Math.max(0, remaining)); r.paid = { total: tot, interest: Math.max(0, qtyR(tot - r.principal)), loanCur: r.loanCur };
    });
    done.push(l0.id);
  }
  return done;
}

// ---- finished loans: correct the final numbers to what the exchange really charged (loan-coin units) ----
export function editFinished(id, { interest, penalty, reviewed = true } = {}) {
  const db = get(), l = loansOf(db).find((x) => x.id === id); if (!l || l.status !== 'closed') return { ok: false, msg: 'Only a finished loan can be corrected.' };
  const iNew = interest == null || interest === '' ? null : num(interest), pNew = penalty == null || penalty === '' ? null : num(penalty);
  if ((iNew != null && iNew < 0) || (pNew != null && pNew < 0)) return { ok: false, msg: 'Amounts cannot be below zero.' };
  const spot = findWalletAcct(db, l.platform, l.loanCur, 'Spot');
  commit((d) => {
    const r = (d.settings.cryptoLoans || []).find((x) => x.id === id), fxL = homeFx(d, l.loanCur) || 0;
    const fix = (kind, val, name, catName) => {
      if (val == null) return;
      const t = d.txs.find((x) => !x.deleted && x.cryptoLoan === id && (x.clKind === kind || (kind === 'interest' && !x.clKind && x.kind === 'expense' && /interest/i.test(x.name || '')))), conv = (cur) => { const f = homeFx(d, cur) || 0; return f > 0 ? qtyR(val * fxL / f) : val; };
      if (t) { if (val > 0) { t.amount = conv(t.cur); stamp(t); } else { t.deleted = true; stamp(t); } return; }
      if (!(val > 0) || !spot) return;
      const cat = findOrAddCategory(d, 'Financial loss', catName, 'expense');
      d.txs.push(stamp({ id: uid(), kind: 'expense', amount: val, cur: l.loanCur, fx: rateFor(d, l.loanCur) || 1, date: l.end || nowStamp(), name, autoName: false, cat: cat.id, acct: spot.id, notes: 'Corrected to match the exchange', cryptoLoan: id, clKind: kind }));
    };
    fix('interest', iNew, `Crypto Loan interest (${l.loanCur} loan)`, 'Crypto loan interest');
    fix('penalty', pNew, `Crypto Loan liquidation penalty (${l.loanCur} loan)`, 'Crypto loan penalty');
    if (iNew != null) r.paid = { ...(r.paid || { loanCur: l.loanCur }), interest: iNew, total: qtyR(r.principal + iNew) };
    if (pNew != null) r.penalty = { ...(r.penalty || { pct: 0, loanCur: l.loanCur }), amt: pNew };
    r.edited = true; if (reviewed) r.reviewed = true; delete r.short;
  });
  return { ok: true, msg: 'Final values saved. The expenses were updated to match.' };
}
export const markReviewed = (id) => commit((d) => { const r = (d.settings.cryptoLoans || []).find((x) => x.id === id); if (r) r.reviewed = true; });
