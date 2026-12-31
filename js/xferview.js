// Transfers in the Calendar and in the Investments calendar: tap the Transfer total to see every transfer of the month,
// and from each one every other entry between the same two accounts.
import { get, accountMap, catMap, sortedTxs, monthLabel, fmt, HOME, factorFor } from './core.js';
import { ACT, sheet, esc } from './ui.js';
import { button, segChoice } from './components.js';
import { inInvest } from './finance.js';
import { row } from './screens.js';
import { platformPick, pickPlatform, hideEarned } from './invnav.js';

const isXfer = (t) => !t.deleted && t.kind === 'transfer';
const pairKey = (t) => [t.acct, t.toAcct].sort().join('|');
// the other entries of the same transfer: its own loan, trade or split mates, and every other transfer between the same two accounts
export const relatedTo = (db, t) => db.txs.filter((x) => !x.deleted && x.id !== t.id && ((t.cryptoLoan && x.cryptoLoan === t.cryptoLoan) || (t.splitId && x.splitId === t.splitId) || (isXfer(x) && isXfer(t) && pairKey(x) === pairKey(t))));
// ids: limit to transfers that touch these accounts (the Investments calendar); omit for every transfer
// scope: 'all' or 'inv'. The Investment button at the top switches the list between every transfer and the ones that touch an investment account.
const invIdsOf = (db) => new Set(db.accounts.filter((a) => !a.deleted && inInvest(a)).map((a) => a.id));
export function openTransfers(ym, ids = null, scope = ids ? 'inv' : 'all') {
  const db = get(), accts = accountMap(db), cats = catMap(db), use = ids || (scope === 'inv' ? invIdsOf(db) : null);
  const found = sortedTxs(db).filter((t) => isXfer(t) && t.date.startsWith(ym) && (!use || use.has(t.acct) || use.has(t.toAcct)));
  const pf = platformPick('@xfer', found, accts), list = found.filter(pf.keep);
  const total = list.reduce((s, t) => s + t.amount * factorFor(db, t), 0);
  const top = `<div class="segm" role="group" aria-label="Which transfers">${segChoice({ label: 'All transfers', on: scope === 'all', attr: { 'data-sc': 'all' } })}${segChoice({ label: 'Investment', on: scope === 'inv', attr: { 'data-sc': 'inv' } })}</div>`;
  const body = list.length ? `<div class="gdhead"><span class="muted">${list.length} ${list.length === 1 ? 'transfer' : 'transfers'} · ${esc(fmt(total, HOME, { round: true }))}</span></div>${list.map((t) => { const n = relatedTo(db, t).length, tag = n ? `<span class="relink" role="link" tabindex="0" data-act="xfer-rel" data-id="${esc(t.id)}" aria-label="Related entries: ${n}">Related (${n})</span>` : ''; return `<div class="xferitem">${row(n ? { ...t, _tag: tag } : t, accts, cats)}</div>`; }).join('')}<p class="hint">Tap a transfer to read it. Related shows everything else between the same two accounts.</p>` : '<p class="empty">No transfers this month.</p>';
  const s = sheet(top + pf.html + `<div id="xfbody">${body}</div>`, { title: `Transfers · ${monthLabel(ym)}`, wide: true });
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sc]');
    if (b && b.dataset.sc !== scope) { s.close(); openTransfers(ym, null, b.dataset.sc); }
  });
  s.el.addEventListener('change', (e) => { if (e.target.dataset.pf) { pickPlatform('@xfer', e.target.value); s.close(); openTransfers(ym, ids, scope); } });
  return s;
}
// Inflow or Outflow of a month for a set of accounts (the Investments calendar): the entries behind the total
export function openFlows(kind, ym, ids, label) {
  const db = get(), accts = accountMap(db), cats = catMap(db), isIn = kind === 'inflow';
  const list = hideEarned(db, sortedTxs(db)).filter((t) => !t.deleted && t.date.startsWith(ym) && (ids.has(t.acct) || ids.has(t.toAcct)) && (isIn ? t.kind === 'income' : t.kind !== 'income' && t.kind !== 'transfer'));
  const total = list.reduce((s, t) => s + t.amount * factorFor(db, t), 0);
  return sheet(list.length ? `<div class="gdhead"><span class="muted">${esc(label)} · ${list.length} ${list.length === 1 ? 'entry' : 'entries'} · ${esc(fmt(total, HOME, { round: true }))}</span></div><div class="rows">${list.map((t) => row(t, accts, cats)).join('')}</div>` : `<p class="empty">No ${isIn ? 'inflow' : 'outflow'} this month.</p>`, { title: `${isIn ? 'Inflow' : 'Outflow'} · ${monthLabel(ym)}`, wide: true });
}
ACT['xfer-rel'] = (el) => {
  const db = get(), t = db.txs.find((x) => x.id === el.dataset.id); if (!t) return;
  const accts = accountMap(db), cats = catMap(db), rel = [t, ...relatedTo(db, t)].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  sheet(`<p class="hint">${esc((accts.get(t.acct) || {}).name || '?')} ⇄ ${esc((accts.get(t.toAcct) || {}).name || '?')} · ${rel.length} entries</p><div class="rows">${rel.map((x) => row(x, accts, cats)).join('')}</div>`, { title: 'Related entries', wide: true });
};
ACT['xfer-month'] = (el) => openTransfers(el.dataset.m);
