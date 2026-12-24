// Cashback stays its own income entry, permanently linked to the purchase that earned it.
// The purchase holds the terms (purchase.cashback); the income exists only once the money has been credited.
// syncCashback runs after every change to the data, so editing, deleting, restoring or undoing either side can never leave them out of step.
import { uid, stamp, softDelete, findOrAddCategory, CUR, nowStamp } from './core.js';
import { postedDay, periodFor } from './finance.js';

export const CB_BASIS = [['now', 'Right away'], ['posted', 'When it posts'], ['soa', 'After the statement'], ['date', 'On a later date']];
const terms = (p) => (p && p.cashback && typeof p.cashback === 'object' ? p.cashback : null);
const dayOf = (d) => String(d || '').slice(0, 10);

// the money: a percentage follows the purchase amount, a fixed amount is capped by it; what the bank really paid wins until the purchase amount changes
export function cbAmountOf(p) {
  const c = terms(p); if (!c) return 0;
  if (c.got > 0 && c.gotFor === p.amount) return c.got;
  const x = c.mode === 'pct' ? (p.amount * (+c.v || 0)) / 100 : +c.v || 0, dec = (CUR[p.cur] || { dec: 2 }).dec;
  return +Math.min(Math.max(x, 0), p.amount).toFixed(dec);
}
// every date about one cashback, kept apart: bought, posted, statement (SOA), expected, credited
export function cbInfo(db, p, income = null) {
  const c = terms(p); if (!c) return null;
  const a = db.accounts.find((x) => x.id === p.acct), card = !!(a && a.type === 'card');
  const bought = dayOf(p.date), posted = card ? postedDay(p) : bought, per = card ? periodFor(a, posted) : null, soa = per ? per.to : '';
  const basis = c.basis || 'now', status = c.status || 'credited';
  const expected = basis === 'now' ? bought : basis === 'posted' ? posted : basis === 'soa' ? soa : c.expect || '';
  let at = '';
  if (status === 'credited') {
    if (basis === 'now') at = p.date;
    else if (c.on) at = `${c.on} ${c.time ? `${c.time}:00` : c.on === bought ? String(p.date).slice(11) || '12:00:00' : '12:00:00'}`;
    else at = income ? income.date : p.date;
  }
  return { basis, status, amount: cbAmountOf(p), card, bought, posted, postedSet: !!p.posted, soa, expected, at, time: c.time || '' };
}
export const cbIncomeOf = (db, p) => (terms(p) ? db.txs.find((t) => t.id === p.cashback.id && !t.deleted) || null : null);
export const cbParentOf = (db, t) => (t && t.cashbackOf ? db.txs.find((x) => x.id === t.cashbackOf && !x.deleted) || null : null);
export const pendingCashback = (db, acct = '') => db.txs.filter((p) => !p.deleted && p.kind === 'expense' && terms(p) && p.cashback.status === 'pending' && (!acct || p.acct === acct));
export const cbDefaultDay = (info) => { const today = nowStamp().slice(0, 10); return info.expected && info.expected <= today ? info.expected : today; };

const set = (o, k, v) => { if (o[k] !== v) { o[k] = v; return true; } return false; };
export function syncCashback(d) {
  const parents = d.txs.filter((t) => t.cashback && typeof t.cashback === 'object' && t.cashback.id);
  if (!parents.length) return;
  const byId = new Map(d.txs.map((t) => [t.id, t]));
  // an income removed here carries cbHold, so it can come back when its purchase does
  const hold = (c) => { if (!c.deleted) softDelete(c); if (!c.cbHold) { c.cbHold = true; stamp(c); } };
  for (const p of parents) {
    let c = byId.get(p.cashback.id);
    if (c && c.cashbackOf && c.cashbackOf !== p.id) { p.cashback = { ...p.cashback, id: uid() }; stamp(p); c = null; }   // a copied purchase gets its own cashback
    if (p.deleted || p.kind !== 'expense') { if (c) hold(c); continue; }
    if (c && !c.deleted && c.cbHold) {   // brought back from the recycle bin: it was credited after all
      delete c.cbHold;
      if (p.cashback.status === 'pending') { p.cashback = { ...p.cashback, status: 'credited', basis: p.cashback.basis === 'now' ? 'date' : p.cashback.basis, on: dayOf(c.date) }; stamp(p); }
    }
    const status = p.cashback.status;
    if (!status) { if (!c || c.deleted) continue; }   // saved by an older version and nothing to keep in step
    if (status === 'pending' || status === 'cancelled') { if (c && !c.deleted) hold(c); continue; }
    if (c && c.deleted && !c.cbHold) {   // the income was deleted on its own: the cashback is waiting again, not gone
      p.cashback = { ...p.cashback, status: 'pending', basis: p.cashback.basis === 'now' || !p.cashback.basis ? 'date' : p.cashback.basis }; stamp(p); c.cbHold = true; stamp(c); continue;
    }
    const info = cbInfo(d, p, c);
    if (!(info.amount > 0) || dayOf(info.at) > nowStamp().slice(0, 10)) { if (c && !c.deleted) hold(c); continue; }
    if (!c) {
      c = stamp({ id: p.cashback.id, kind: 'income', date: info.at, acct: p.acct, cur: p.cur, amount: info.amount, fx: p.fx, cat: findOrAddCategory(d, 'Earn', 'Cashback', 'income').id, name: `Cashback: ${p.name || 'purchase'}`, cashbackOf: p.id, auto: false, createdAt: Date.now() });
      d.txs.push(c); byId.set(c.id, c); continue;
    }
    let changed = false;
    if (c.deleted) { c.deleted = false; delete c.deletedAt; delete c.cbHold; changed = true; }
    for (const [k, v] of [['date', info.at], ['acct', p.acct], ['cur', p.cur], ['amount', info.amount], ['fx', p.fx], ['cashbackOf', p.id]]) changed = set(c, k, v) || changed;
    if (String(c.name || '').startsWith('Cashback: ')) changed = set(c, 'name', `Cashback: ${p.name || 'purchase'}`) || changed;
    if (changed) stamp(c);
  }
}
// cashback saved before credit dates existed: it was credited, on the day its income shows (nothing is re-stamped)
export function upgradeCashback(d) {
  const byId = new Map(d.txs.map((t) => [t.id, t]));
  for (const p of d.txs) {
    const c = p.cashback; if (!c || typeof c !== 'object' || c.status) continue;
    const inc = byId.get(c.id); if (!inc || inc.deleted || p.deleted) continue;
    const same = dayOf(inc.date) === dayOf(p.date);
    p.cashback = { ...c, status: 'credited', basis: same ? 'now' : 'date', ...(same ? {} : { on: dayOf(inc.date), time: String(inc.date).slice(11, 16) }) };
  }
}
