// Owed to you tab: people who owe you money (accounts of type "Money owed to me"), what is still owed, since when, and quick buttons.
// Plain facts only: it shows how long you have waited and never says someone will not pay. Writing off is your own choice.
import { button, textField, card as uiCard } from './components.js';
import { DAY_MS } from './time.js';
import { get, commit, stamp, balances, softDelete, undoLast, fmt, HOME, uid, homeFx, homeRate, BASE, findOrAddCategory, nowStamp, today as todayStr, money } from './core.js';
import { ACT, sheet, esc, toast, confirmDialog, promptDialog } from './ui.js';
import { hdr } from './screens.js';
import { openEntry } from './entry.js';
import { isOwed } from './finance.js';
import { openDatePicker } from './datepicker.js';
import { personName, personKey, groupPeople, addCurrencyFor, siblingsOf } from './people.js';

const live = (l) => l.filter((x) => !x.deleted);
const dayNum = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Math.round(new Date(y, m - 1, d).getTime() / DAY_MS); };
const niceDate = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const daysText = (n) => (n === 0 ? 'today' : `${n} day${n === 1 ? '' : 's'}`);

export function owedList(db) {
  const bal = balances(db), out = [], tdy = dayNum(todayStr());
  for (const a of live(db.accounts)) {
    if (a.archived || !isOwed(a)) continue;
    const owedCur = bal.get(a.id) || 0, fx = homeFx(db, a.cur) || 1;
    const lent = db.txs.filter((t) => !t.deleted && t.kind === 'transfer' && t.toAcct === a.id && !t.lentBack && !t.advSettle), back = db.txs.filter((t) => !t.deleted && t.kind === 'transfer' && t.acct === a.id && !t.lent && !t.advance);
    const since = lent.map((t) => String(t.date).slice(0, 10)).sort()[0] || '';
    out.push({ id: a.id, name: a.name, person: personName(a), key: personKey(a), cur: a.cur, owedCur, rate: fx, owed: owedCur * fx, open: owedCur > 0.004, hold: owedCur < -0.004 ? -owedCur * fx : 0, holdCur: owedCur < -0.004 ? -owedCur : 0, since, waited: since ? Math.max(0, tdy - dayNum(since)) : null,
      due: a.owedDue || '', dueIn: a.owedDue ? dayNum(a.owedDue) - tdy : null, backN: back.length, backSum: back.reduce((q, t) => q + t.amount, 0) * fx, lastBack: back.map((t) => String(t.date).slice(0, 10)).sort().pop() || '' });
  }
  return out.sort((x, y) => y.owed - x.owed || x.name.localeCompare(y.name));
}

export function owed(db) {
  const list = owedList(db), total = list.filter((p) => p.open).reduce((q, p) => q + p.owed, 0);
  // one person can hold several currencies (PHP, JPY...): each is its own account with the same name, shown together as one person
  const people = groupPeople(list).map((g) => { const items = g.items, op = items.filter((p) => p.open); return { ...g, name: items[0].person, items, openItems: op, owed: op.reduce((q, p) => q + p.owed, 0), open: op.length > 0, since: items.map((p) => p.since).filter(Boolean).sort()[0] || '' }; }).sort((x, y) => y.owed - x.owed || x.name.localeCompare(y.name));
  const open = people.filter((g) => g.open), done = list.filter((p) => !p.open && !p.hold), holds = list.filter((p) => p.hold > 0), holdTotal = holds.reduce((q, p) => q + p.hold, 0), multi = (p) => people.find((g) => g.key === p.key).items.length > 1;
  const add = '' + button({ label: 'Add a person', kind: 'primary', act: 'owed-add' }) + '';
  if (!list.length) return `<div class="debtpage owedpage">${hdr('Owed to You')}${uiCard({ kind: 'cardbox', body: `<h3>Nobody Owes You Yet</h3><p class="hint">When you lend money to a friend or family member, record it with <b>Lent</b> in the add button (the round +). It is not counted as spending, and it shows here until they pay you back.</p><div class="btnrow left fit">${add}</div>` })}</div>`;
  const row = (p, sub = false) => `<div class="debtrow${sub ? ' curblock' : ''}"><div class="dr-head"><div>${button({ html: `<b>${esc(sub ? p.cur : p.name)}</b> ›`, kind: 'link', cls: 'oname', act: 'owed-hist', attr: { 'data-id': p.id } })}<small class="muted">${p.since ? `Waiting since ${niceDate(p.since)} (${daysText(p.waited)})` : 'No lending entry yet'}</small></div>${p.cur !== HOME ? `<div class="dr-owedbox"><b class="dr-owed">${fmt(p.owedCur, p.cur)}</b><small class="muted">≈ ${money(p.owed)}</small></div>` : `<b class="dr-owed">${money(p.owed)}</b>`}</div>
    <ul class="calfacts">${p.cur !== HOME ? `<li><span>Rate used (your settings)</span><b>1 ${esc(p.cur)} = ${fmt(p.rate, HOME)}</b></li>` : ''}${p.due ? `<li><span>Expected back by</span><b>${niceDate(p.due)}${p.dueIn >= 0 ? ` (${daysText(p.dueIn)})` : ''}</b>${p.dueIn < 0 ? ' <small class="muted">date has passed</small>' : ''}</li>` : ''}<li><span>Paid back so far</span>${p.backN ? `<b>${money(p.backSum)} in ${p.backN} payment${p.backN === 1 ? '' : 's'}</b>${p.lastBack ? ` <small class="muted">last ${niceDate(p.lastBack)}</small>` : ''}` : '<span class="muted">nothing yet</span>'}</li></ul>
    <div class="btnrow tight fit">${button({ label: 'Paid me back', kind: 'primary', size: 'sm', act: 'owed-back', attr: { 'data-id': p.id } })}${button({ label: 'Lend more', kind: 'ghost', size: 'sm', act: 'owed-more', attr: { 'data-id': p.id } })}${button({ label: 'Change', kind: 'ghost', size: 'sm', act: 'owed-edit', attr: { 'data-id': p.id } })}</div></div>`;
  const personRow = (g) => g.openItems.length < 2 && g.items.length < 2 ? row(g.openItems[0]) : `<div class="debtrow personrow"><div class="dr-head"><div><b>${esc(g.name)}</b><small class="muted">${g.openItems.length} currenc${g.openItems.length === 1 ? 'y' : 'ies'}${g.since ? ` · waiting since ${niceDate(g.since)}` : ''}</small></div><b class="dr-owed">${money(g.owed)}</b></div>
    ${g.openItems.map((p) => row(p, true)).join('')}
    <div class="btnrow tight fit">${button({ label: 'Add currency', kind: 'ghost', size: 'sm', act: 'owed-cur', attr: { 'data-id': g.items[0].id } })}</div></div>`;
  const settled = done.length ? `<details class="needmore"><summary>Show ${done.length} with nothing owed</summary><div class="rows plain">${done.map((p) => `<div class="orow done"><span class="rmain">${button({ html: `<strong>${esc(multi(p) ? `${p.name} · ${p.cur}` : p.name)}</strong> <span aria-hidden="true">›</span>`, kind: 'link', cls: 'oname', act: 'owed-hist', attr: { 'data-id': p.id } })}<small>${p.backN ? `Paid back ${money(p.backSum)}` : 'Nothing owed'}</small></span><span class="obtns">${button({ label: 'Lend again', kind: 'ghost', size: 'sm', act: 'owed-more', attr: { 'data-id': p.id } })}${button({ label: 'Change', kind: 'ghost', size: 'sm', act: 'owed-edit', attr: { 'data-id': p.id } })}</span></div>`).join('')}</div></details>` : '';
  return `<div class="debtpage owedpage">${hdr('Owed to You')}
    ${uiCard({ kind: 'cardbox', body: `<h3>What Others Owe You</h3><div class="debtsum"><div class="dsrow"><span>Total owed to you</span><b>${money(total)}</b></div><div class="dsrow"><span>People</span><b>${open.length}</b></div></div>
      <p class="hint">Money you lent is not counted as spending, and it is not part of your Spendable money until it is paid back. Tap a name to see the whole history.</p><div class="btnrow left fit">${add}${button({ label: 'I lent money', kind: 'ghost', act: 'owed-new' })}${button({ label: 'Advance paid for me', kind: 'ghost', act: 'owed-adv' })}</div>` })}
    ${holds.length ? uiCard({ kind: 'cardbox', body: `<h3>Advances You Hold</h3><div class="debtsum"><div class="dsrow"><span>Temporary loans you owe back</span><b>${money(holdTotal)}</b></div></div><p class="hint">Someone paid ahead for you. It is not your income. Settle it when you pay them back or the expense is done.</p>${holds.map((p) => `<div class="orow"><span class="rmain">${button({ html: `<strong>${esc(multi(p) ? `${p.name} · ${p.cur}` : p.name)}</strong> <span aria-hidden="true">›</span>`, kind: 'link', cls: 'oname', act: 'owed-hist', attr: { 'data-id': p.id } })}<small>You hold ${fmt(p.holdCur, p.cur)}</small></span>${button({ label: 'Settle', kind: 'primary', size: 'sm', act: 'owed-settle', attr: { 'data-id': p.id } })}</div>`).join('')}` }) : ''}
    ${open.length ? `<h2 class="subh">Who owes you (${open.length})</h2>${open.map(personRow).join('')}` : '<section class="cardbox"><p class="hint">Everyone has paid you back.</p></section>'}${settled}</div>`;
}

ACT['owed-back'] = (el) => openEntry({ preset: { kind: 'transfer', debt: true, flow: 'back', acct: el.dataset.id } });
ACT['owed-more'] = (el) => openEntry({ preset: { kind: 'transfer', debt: true, flow: 'lend', toAcct: el.dataset.id } });
ACT['owed-settle'] = (el) => openEntry({ preset: { kind: 'transfer', debt: true, flow: 'settle', toAcct: el.dataset.id } });
ACT['owed-adv'] = () => openEntry({ preset: { kind: 'transfer', debt: true, flow: 'advance' } });
ACT['owed-new'] = () => openEntry({ preset: { kind: 'transfer', debt: true, flow: 'lend' } });
ACT['owed-add'] = async () => {
  const n = (await promptDialog('Add a person', '', { okLabel: 'Add', hint: 'A name is enough, for example Ana or Kuya Ben.' }))?.trim(); if (!n) return;
  if (get().accounts.some((x) => !x.deleted && isOwed(x) && personKey(x) === n.toLowerCase())) { toast('Already in your list. Use Add currency on their card to lend in another currency.'); return; }
  commit((d) => { d.accounts.push(stamp({ id: uid(), name: n, cur: HOME, type: 'owed', open: 0, include: true, archived: false })); }); toast('Added. Tap “I lent money” when you lend.');
};
ACT['owed-cur'] = (el) => addCurrencyFor(el.dataset.id);
ACT['owed-edit'] = (el) => {
  const db = get(), a = db.accounts.find((x) => x.id === el.dataset.id); if (!a) return; let due = a.owedDue || '';
  const p = owedList(db).find((x) => x.id === a.id) || { owedCur: 0 };
  const s = sheet(`<form novalidate>${textField({ label: 'Name', name: 'n', value: a.name })}
    <div class="field"><span>Expected back by (optional)</span><div class="btnrow tight">${button({ html: `${due ? esc(niceDate(due)) : 'Pick a date'}`, kind: 'ghost', size: 'sm', attr: { 'data-due': true } })}${button({ label: 'Clear', kind: 'ghost', size: 'sm', attr: { 'data-nodue': true, hidden: !due } })}</div></div>
    <p class="hint">Only a reminder for you. Nothing is added to the account.</p>
    ${button({ label: 'Add another currency for this person', kind: 'link', attr: { 'data-cur': true } })}
    ${p.owedCur > 0.004 ? button({ label: 'Write off what is left (they will not pay it back)', kind: 'link', attr: { 'data-off': true } }) : ''}
    ${button({ label: 'Remove This Person', kind: 'danger-link', attr: { 'data-del': true } })}
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-no': true } })}${button({ label: 'Save', kind: 'primary', submit: true })}</div></form>`, { title: a.name });
  s.el.querySelector('[data-del]').onclick = () => { s.dispose(); ACT['owed-del']({ dataset: { id: a.id } }); };
  const q = (x) => s.el.querySelector(x), draw = () => { q('[data-due]').textContent = due ? niceDate(due) : 'Pick a date'; q('[data-nodue]').hidden = !due; };
  q('[data-no]').onclick = () => s.close();
  q('[data-due]').onclick = () => openDatePicker((due || todayStr()) + ' 00:00:00', (v) => { due = v.slice(0, 10); draw(); }, { time: false, title: 'Expected Back By' });
  q('[data-nodue]').onclick = () => { due = ''; draw(); };
  q('[data-cur]').onclick = () => { s.dispose(); ACT['owed-cur']({ dataset: { id: a.id } }); };
  const off = q('[data-off]');
  if (off) off.onclick = async () => {
    s.dispose();
    if (!(await confirmDialog(`Write off ${fmt(p.owedCur, a.cur)} that ${a.name} owes you? It is recorded as money not paid back (a loss, kept out of your everyday spending), and what they owe goes to zero. You can still record a payment later with “Lend again” and “They paid me back” is not needed then.`, 'Write it off', true))) return;
    commit((d) => {
      const x = d.accounts.find((z) => z.id === a.id), now = nowStamp(), fx = a.cur === BASE ? 1 : a.cur === HOME ? homeRate(d, now) : (homeFx(d, a.cur) || 1) * homeRate(d, now);
      d.txs.push(stamp({ id: uid(), kind: 'expense', date: now, name: `Not paid back: ${a.name}`, amount: +p.owedCur.toFixed(6), cur: a.cur, fx, cat: findOrAddCategory(d, 'Capital Loss/Distribution', 'Money not paid back', 'expense').id, acct: a.id, toAcct: '', toAmount: null, fee: 0, notes: 'Written off', labels: '', items: [], flag: null, createdAt: Date.now() }));
      if (x) stamp(x);
    });
    toast('Written off.');
  };
  q('form').onsubmit = (e) => {
    e.preventDefault(); const nm = e.target.n.value.trim() || a.name; s.dispose();
    commit((d) => { const x = d.accounts.find((z) => z.id === a.id); if (!x) return; if (nm !== x.name) for (const z of siblingsOf(d, x)) { z.name = nm; z.person = nm; stamp(z); } else x.name = nm; if (due) x.owedDue = due; else delete x.owedDue; stamp(x); }); toast('Saved.');
  };
};

// the whole history with one person: every time you lent or paid for them, every payment back, write-offs, with a running balance and the details of each entry
export function historyOf(db, id) {
  const a = db.accounts.find((x) => x.id === id); if (!a) return null;
  const nameOf = (i) => { const x = db.accounts.find((q) => q.id === i); return x ? x.name : ''; };
  const rows = [];
  for (const t of db.txs) {
    if (t.deleted || (t.acct !== id && t.toAcct !== id)) continue;
    let delta = 0, kind = '', other = '';
    if (t.kind === 'transfer' && t.toAcct === id) { delta = t.toAmount != null ? t.toAmount : t.amount; kind = t.advSettle ? 'Advance settled' : t.lentBack ? (t.mixKind === 'share' ? 'Paid back (shared bill)' : t.mixKind === 'debt' ? 'Paid back (debt)' : 'Paid back') : 'Lent'; other = nameOf(t.acct); }
    else if (t.kind === 'transfer' && t.acct === id) { delta = -t.amount; kind = t.advance ? 'Advance received' : t.lent ? 'Lent (reversed)' : 'Paid back'; other = nameOf(t.toAcct); }
    else if (t.kind === 'expense' && t.acct === id) { delta = -t.amount; kind = 'Written off'; }
    else if (t.kind === 'income' && t.acct === id) { delta = t.amount; kind = 'Added'; }
    else continue;
    const bill = t.splitId ? db.txs.find((x) => !x.deleted && x.splitId === t.splitId && x.id !== t.id && x.paidFor) : null;
    rows.push({ t, delta, kind, other, bill });
  }
  rows.sort((x, y) => (String(x.t.date) < String(y.t.date) ? -1 : String(x.t.date) > String(y.t.date) ? 1 : 0));
  let run = a.open || 0; for (const r of rows) { run += r.delta; r.after = run; }
  const lent = rows.filter((r) => r.delta > 0).reduce((q, r) => q + r.delta, 0), back = rows.filter((r) => r.kind === 'Paid back').reduce((q, r) => q - r.delta, 0), off = rows.filter((r) => r.kind === 'Written off').reduce((q, r) => q - r.delta, 0);
  return { a, rows, lent, back, off, owed: run };
}
// remove a person: hide them and keep every record, or delete them together with their records (after a clear warning)
ACT['owed-del'] = (el) => {
  const db = get(), a = db.accounts.find((x) => x.id === el.dataset.id && !x.deleted); if (!a) return;
  const recs = db.txs.filter((t) => !t.deleted && (t.acct === a.id || t.toAcct === a.id)), bal = balances(db).get(a.id) || 0, n = recs.length;
  const finish = (mode) => {
    const ids = new Set(recs.map((t) => t.id));
    commit((d) => { const x = d.accounts.find((z) => z.id === a.id);
      if (mode === 'all') { for (const t of d.txs) if (ids.has(t.id)) softDelete(t); softDelete(x); }
      else if (n) { x.archived = true; stamp(x); } else softDelete(x); });
    toast(mode === 'all' ? `Removed ${a.name} and ${n} ${n === 1 ? 'record' : 'records'}. You can undo this.` : n ? `${a.name} is hidden. Records are kept.` : `Removed ${a.name}.`, { ms: 7000, undo: () => undoLast() });
  };
  if (!n) { confirmDialog(`Remove ${a.name} from your list? There are no records with this person.`, 'Remove', true).then((y) => { if (y) finish('hide'); }); return; }
  const s = sheet(`<p class="confirm-text">${esc(a.name)} has ${n} ${n === 1 ? 'record' : 'records'}${bal > 0.004 ? ` and still owes ${fmt(bal, a.cur)}` : ''}.</p>
    <p class="hint"><b>Hide Person</b> takes them off the list and keeps every record, so your balances do not change. <b>Delete Person and Records</b> also deletes the ${n} ${n === 1 ? 'entry' : 'entries'} lent to or paid back by them, which changes your account balances (use it for test entries).</p>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-no': true } })}${button({ label: 'Hide Person', kind: 'ghost', attr: { 'data-hide': true } })}${button({ label: 'Delete Person and Records', kind: 'danger', attr: { 'data-all': true } })}</div>`, { title: `Remove ${a.name}?` });
  s.el.querySelector('[data-no]').onclick = () => s.close(); s.el.querySelector('[data-hide]').onclick = () => { s.close(); finish('hide'); }; s.el.querySelector('[data-all]').onclick = () => { s.close(); finish('all'); };
};
ACT['owed-hist'] = (el) => {
  const db = get(), h = historyOf(db, el.dataset.id); if (!h) return; const a = h.a, m = (n) => fmt(n, a.cur);
  const li = (r) => { const t = r.t, inn = r.delta > 0;
    const why = r.bill ? `Part of: ${esc(r.bill.name)} (bill ${fmt(r.bill.paidFor.total, r.bill.cur)}, your own part ${fmt(r.bill.amount, r.bill.cur)})` : (t.splitId ? 'Paid for them as part of a shared bill' : '');
    const det = [r.other ? `${inn && r.kind === 'Lent' ? 'From' : 'To/from'} ${esc(r.other)}` : '', why, t.notes ? esc(t.notes) : ''].filter(Boolean).join(' · ');
    return `<li class="ohr">${button({ html: `<span class="ohl"><b>${esc(r.kind)}</b><small>${esc(niceDate(t.date))}${t.name ? ' · ' + esc(t.name) : ''}</small>${det ? `<small>${det}</small>` : ''}</span><span class="ohr-r"><b class="${inn ? 'oh-up' : 'oh-down'}">${inn ? '+' : '-'}${m(Math.abs(r.delta))}</b><small>owed after: ${m(r.after)}</small></span>`, kind: 'plain', cls: 'ohbtn', act: 'edit', attr: { 'data-id': t.id } })}</li>`; };
  sheet(`<ul class="calfacts"><li><span>Lent or paid for them</span><b>${m(h.lent)}</b></li><li><span>Paid back so far</span><b>${m(h.back)}</b></li>${h.off > 0.004 ? `<li><span>Written off</span><b>${m(h.off)}</b></li>` : ''}<li><span><b>Still owed</b></span><b>${m(h.owed)}</b></li>${a.cur !== HOME ? `<li><span>In ${HOME} (1 ${esc(a.cur)} = ${fmt(homeFx(db, a.cur) || 0, HOME)})</span><b>≈ ${fmt(h.owed * (homeFx(db, a.cur) || 0), HOME)}</b></li>` : ''}</ul>
    ${h.rows.length ? `<ul class="ohist">${h.rows.slice().reverse().map(li).join('')}</ul><p class="hint">Newest first. Tap a line to see or change that entry.</p>` : '<p class="empty">Nothing recorded with this person yet.</p>'}
    <div class="btnrow left">${button({ label: 'Remove This Person', kind: 'danger-ghost', size: 'sm', act: 'owed-del', attr: { 'data-id': a.id } })}</div>`, { title: `${a.name}: History` });
};
