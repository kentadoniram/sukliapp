// Realized trading profit and loss as income or expense (v16.86).
// A sale's gain is already inside the holding's balance, so the entry made here is report-only (t.memo): it shows in Income, Expenses and the
// cash flow, and never moves an account balance. t.pnlOf links it to the sale it came from, so a sale is never recorded twice.
import { get, commit, uid, stamp, findOrAddCategory, HOME, fmt } from './core.js';
import { button } from './components.js';
import { ACT, sheet, esc, toast } from './ui.js';
import { tradeBook } from './tradecalc.js';

const GROUP = 'Trading', INC = 'Realized trading profit', EXP = 'Realized trading loss';
const nameOf = (d, id) => (d.accounts.find((a) => a.id === id) || { name: '?' }).name;
const when = (x) => String(x.date).slice(0, 10);

function state(db) {
  const book = tradeBook(db.txs, db.accounts), done = new Map(db.txs.filter((t) => !t.deleted && t.pnlOf).map((t) => [t.pnlOf, t]));
  const sales = book.realized.filter((r) => Math.abs(r.gain) > 1e-9 && r.knownQty > 0);
  return { todo: sales.filter((r) => !done.has(r.id)).sort((a, b) => (a.date < b.date ? 1 : -1)), recorded: [...done.values()].sort((a, b) => (a.date < b.date ? 1 : -1)) };
}
export function recordRealized(ids) {
  const db0 = get(), { todo } = state(db0), pick = todo.filter((r) => !ids || ids.includes(r.id));
  if (!pick.length) return 0;
  commit((d) => {
    for (const r of pick) {
      const inc = r.gain > 0, cat = findOrAddCategory(d, GROUP, inc ? INC : EXP, inc ? 'income' : 'expense'), a = d.accounts.find((x) => x.id === r.acct);
      d.txs.push(stamp({ id: uid(), kind: inc ? 'income' : 'expense', date: r.date, name: `${inc ? 'Profit' : 'Loss'} on sale${a ? ' · ' + a.name : ''}`, cat: cat.id, acct: r.acct, cur: HOME, fx: 1, hfx: 1, amount: Math.abs(r.gain), memo: true, pnlOf: r.id,
        notes: 'Realized trading result, recorded for your reports. Your balances are not changed.' }));
    }
  });
  return pick.length;
}
export function openRealized() {
  const db = get(), { todo, recorded } = state(db);
  const rows = (l, act, label) => l.map((r) => { const g = r.gain != null ? r.gain : (r.kind === 'income' ? 1 : -1) * r.amount, id = r.id; return `<li class="ohr"><span class="ohl"><b>${esc(nameOf(db, r.acct))}</b><small>${esc(when(r))}</small></span><b class="${g >= 0 ? 'cg' : 'cr'}">${g >= 0 ? '+' : '\u2212'}${esc(fmt(Math.abs(g), HOME))}</b>${button({ label, kind: 'ghost', act, attr: { 'data-id': id } })}</li>`; }).join('');
  const s = sheet(`<h2>Record Profit and Loss</h2>
    <p class="hint">Turn what you made or lost by selling into income or expense for your reports. Your balances stay as they are, because the gain is already inside them.</p>
    ${todo.length ? `<h3 class="subh">Not recorded yet <span class="pillcount">${todo.length}</span></h3><ul class="oh">${rows(todo, 'pnl-one', 'Record')}</ul>${button({ label: `Record all ${todo.length}`, kind: 'primary', act: 'pnl-all' })}` : '<p class="hint">Every sale is recorded.</p>'}
    ${recorded.length ? `<h3 class="subh">Recorded <span class="pillcount">${recorded.length}</span></h3><ul class="oh">${rows(recorded, 'pnl-undo', 'Remove')}</ul>` : ''}`, { title: 'Profit and loss' });
  s.el.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return; const id = b.dataset.id;
    if (b.dataset.act === 'pnl-one') recordRealized([id]);
    else if (b.dataset.act === 'pnl-all') { const n = recordRealized(); toast(`${n} recorded.`); }
    else if (b.dataset.act === 'pnl-undo') commit((d) => { const t = d.txs.find((x) => x.id === id); if (t) { t.deleted = true; stamp(t); } });
    else return;
    e.stopPropagation(); s.close(); openRealized();
  };
}
ACT['pnl-open'] = () => openRealized();
