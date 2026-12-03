// Transfers in the Calendar and in the Investments calendar: tap the Transfer total to see every transfer of the month,
// and from each one every other entry between the same two accounts.
import { get, accountMap, catMap, sortedTxs, monthLabel, fmt, HOME, factorFor } from './core.js';
import { ACT, sheet, esc } from './ui.js';
import { button } from './components.js';
import { row } from './screens.js';

const isXfer = (t) => !t.deleted && t.kind === 'transfer';
const pairKey = (t) => [t.acct, t.toAcct].sort().join('|');
// the other entries of the same transfer: its own loan, trade or split mates, and every other transfer between the same two accounts
export const relatedTo = (db, t) => db.txs.filter((x) => !x.deleted && x.id !== t.id && ((t.cryptoLoan && x.cryptoLoan === t.cryptoLoan) || (t.splitId && x.splitId === t.splitId) || (isXfer(x) && isXfer(t) && pairKey(x) === pairKey(t))));
// ids: limit to transfers that touch these accounts (the Investments calendar); omit for every transfer
export function openTransfers(ym, ids = null) {
  const db = get(), accts = accountMap(db), cats = catMap(db), list = sortedTxs(db).filter((t) => isXfer(t) && t.date.startsWith(ym) && (!ids || ids.has(t.acct) || ids.has(t.toAcct)));
  const total = list.reduce((s, t) => s + t.amount * factorFor(db, t), 0);
  const body = list.length ? `<div class="gdhead"><span class="muted">${list.length} ${list.length === 1 ? 'transfer' : 'transfers'} · ${esc(fmt(total, HOME, { round: true }))}</span></div>${list.map((t) => { const n = relatedTo(db, t).length; return `<div class="xferitem">${row(t, accts, cats)}${n ? `<div class="btnrow left">${button({ label: `Related entries (${n})`, kind: 'ghost', size: 'sm', act: 'xfer-rel', attr: { 'data-id': t.id } })}</div>` : ''}</div>`; }).join('')}<p class="hint">Tap a transfer to read it. Related entries shows everything else between the same two accounts.</p>` : '<p class="empty">No transfers this month.</p>';
  const s = sheet(body, { title: `Transfers · ${monthLabel(ym)}`, wide: true }); return s;
}
ACT['xfer-rel'] = (el) => {
  const db = get(), t = db.txs.find((x) => x.id === el.dataset.id); if (!t) return;
  const accts = accountMap(db), cats = catMap(db), rel = [t, ...relatedTo(db, t)].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  sheet(`<p class="hint">${esc((accts.get(t.acct) || {}).name || '?')} ⇄ ${esc((accts.get(t.toAcct) || {}).name || '?')} · ${rel.length} entries</p><div class="rows">${rel.map((x) => row(x, accts, cats)).join('')}</div>`, { title: 'Related entries', wide: true });
};
ACT['xfer-month'] = (el) => openTransfers(el.dataset.m);
