// Keeps each Crypto Loan in step with the ledger. A payment counts only while its entry exists, and at the amount that entry shows now:
// delete it, edit it, undo it or restore it from the Recycle bin and the balance, the collateral and the closed state follow.
// Runs after every change to the data. It works from the current state only, so running it again changes nothing.
const EPS = 1e-9;
const toOf = (t) => (t.toAmount != null ? t.toAmount : t.amount);
// what a payment is worth now, in the loan coin (0 once its entry is gone)
export const payNow = (p) => (p.off ? 0 : p.now ? p.now.pay : p.pay);
const usedNow = (p) => (p.off ? 0 : p.now ? p.now.used : p.collUsed || 0);
// what another record (a later payment or extra borrowing) believed this payment was worth when it was made
export const knownOf = (e, p) => (e.knows && e.knows[p.id] != null ? e.knows[p.id] : p.pay);
export const knowsNow = (pays) => Object.fromEntries((pays || []).filter((p) => p.id).map((p) => [p.id, payNow(p)]));

const gone = (t, on) => { if (on) { if (t.deleted) return; t.deleted = true; t.loanGone = true; t.deletedAt = Date.now(); } else { if (!t.loanGone) return; t.deleted = false; delete t.loanGone; delete t.deletedAt; } t.updatedAt = Date.now(); };

// payments saved before entries were linked to them: find each one's entry (same date, then same amount, then whatever is left, in order)
function link(db, l) {
  const fresh = l.pays.filter((p) => !p.id); if (!fresh.length) return;
  const taken = new Set(l.pays.map((p) => p.txId));
  const free = db.txs.filter((t) => t.cryptoLoan === l.id && t.kind === 'transfer' && t.debtPay && t.toAcct === l.debtId && !taken.has(t.id));
  const take = (p, ok) => { if (p.txId) return; const i = free.findIndex(ok); if (i < 0) return; const t = free.splice(i, 1)[0]; p.txId = t.id; };
  const sameAmt = (p, t) => Math.abs((p.src === 'collateral' ? t.amount - p.collUsed : toOf(t) - p.pay)) < 1e-6;
  for (const p of fresh) take(p, (t) => t.date === p.at && sameAmt(p, t));
  for (const p of fresh) take(p, (t) => t.date === p.at);
  for (const p of fresh) take(p, (t) => sameAmt(p, t));
  for (const p of fresh) take(p, (t) => !t.deleted);
  let before = 0;
  l.pays.forEach((p, i) => {
    if (!p.id) {
      p.id = `${l.id}-p${i}`;
      const t = p.txId && db.txs.find((x) => x.id === p.txId), owed = Math.max(0, l.principal - before);
      // the entry is as it was saved unless it was changed since: what was saved is worked out from the payment itself
      if (t) p.tx0 = { to: Math.min(p.pay, owed), amt: p.src === 'collateral' ? p.collUsed : Math.min(p.pay, owed) };
      else if (owed > EPS) p.gone = true;   // it needed an entry and there is none any more
      p.applied = p.collUsed || 0;
    }
    before += p.pay;
  });
  const last = l.pays[l.pays.length - 1];
  if (l.status === 'closed' && !l.short && !l.pays.some((p) => p.closes) && fresh.includes(last)) {
    const loanWallets = new Set(db.accounts.filter((a) => a.wallet === 'Loan' && a.exchange === l.platform).map((a) => a.id));
    last.closes = true;
    last.links = db.txs.filter((t) => !t.deleted && ((t.cryptoLoan === l.id && t.kind === 'expense') || (t.internal && t.date === l.end && loanWallets.has(t.acct)))).map((t) => t.id);
  }
}

// a final payment's entry leaves out the interest, which is its own expense. While the loan is open again that expense is gone, so the entry takes all of the collateral used
function wholeEntry(t, extra) {
  if (!t) return;
  const d = +(extra - (t.loanWhole || 0)).toFixed(10); if (Math.abs(d) <= EPS) return;
  t.amount = +(t.amount + d).toFixed(10); if (extra > EPS) t.loanWhole = extra; else delete t.loanWhole; t.updatedAt = Date.now();
}

const END = ['end', 'endMs', 'paid', 'liquidated', 'penalty', 'auto', 'reviewed', 'edited'];
function syncOne(db, l, byId) {
  link(db, l);
  for (const p of l.pays) {
    const t = p.txId ? byId.get(p.txId) : null;
    p.off = !!p.gone || (!!p.txId && (!t || !!t.deleted));
    delete p.now;
    if (p.off || !t || !p.tx0) continue;
    const pay = Math.max(0, p.pay + toOf(t) - p.tx0.to), used = p.src === 'collateral' ? Math.max(0, (p.collUsed || 0) + t.amount - (t.loanWhole || 0) - p.tx0.amt) : 0;
    if (Math.abs(pay - p.pay) > EPS || Math.abs(used - (p.collUsed || 0)) > EPS) p.now = { pay, used };
  }
  // closed only while the payment that closed it, and everything that payment counted on, is still there
  const closers = l.pays.filter((p) => p.closes);
  const closer = [...closers].reverse().find((c) => !c.off && payNow(c) >= c.pay - EPS && l.pays.slice(0, l.pays.indexOf(c)).every((p) => payNow(p) >= knownOf(c, p) - EPS));
  if (closers.length && closer && l.status === 'open') {
    Object.assign(l, closer.end || {}, { status: 'closed' }); delete l.reopened;
    wholeEntry(byId.get(closer.txId), 0);
    for (const id of closer.links || []) if (byId.get(id)) gone(byId.get(id), false);
  } else if (closers.length && !closer && l.status === 'closed') {
    const c = closers[closers.length - 1];
    c.end = Object.fromEntries(END.filter((k) => l[k] !== undefined).map((k) => [k, l[k]]));
    for (const k of END) delete l[k];
    l.status = 'open'; l.reopened = true;   // a fixed term must not finish itself again on top of your change
    wholeEntry(byId.get(c.txId), c.src === 'collateral' && c.tx0 ? (c.collUsed || 0) - c.tx0.amt : 0);
    for (const id of c.links || []) if (byId.get(id)) gone(byId.get(id), true);
  }
  // collateral: what each payment took follows its entry
  for (const p of l.pays) {
    if (p.src !== 'collateral') continue;
    const target = usedNow(p) + (p === closer && l.status === 'closed' ? p.penColl || 0 : 0), delta = (p.applied != null ? p.applied : p.collUsed || 0) - target;
    if (Math.abs(delta) <= EPS) continue;
    let c = l.collateral.find((x) => x.cur === p.collCur); if (!c) { c = { cur: p.collCur, qty: 0 }; l.collateral.push(c); }
    c.qty = +Math.max(0, c.qty + delta).toFixed(10); p.applied = target;
  }
  // a finished loan whose payment amounts changed (and still covers it): the interest follows
  if (l.status !== 'closed' || !l.paid) return;
  let diff = 0; for (const p of l.pays) { const v = payNow(p); diff += v - (p.seen != null ? p.seen : p.pay); p.seen = v; }
  if (Math.abs(diff) <= EPS) return;
  const was = +l.paid.interest || 0, interest = +Math.max(0, was + diff).toFixed(10);
  l.paid = { ...l.paid, total: +(l.paid.total + diff).toFixed(10), interest };
  const x = db.txs.find((t) => !t.deleted && t.cryptoLoan === l.id && t.clKind === 'interest');
  if (x && was > 0) { x.amount = +(x.amount * interest / was).toFixed(10); x.updatedAt = Date.now(); }
}

export function syncLoans(db) {
  const loans = ((db.settings && db.settings.cryptoLoans) || []).filter((l) => l && !l.deleted && Array.isArray(l.pays) && l.pays.length);
  if (!loans.length) return;
  const byId = new Map(db.txs.map((t) => [t.id, t]));
  for (const l of loans) syncOne(db, l, byId);
}
