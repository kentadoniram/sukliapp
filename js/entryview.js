// Tapping an entry in a list opens it here first, to read only. Nothing can change by accident: Edit and Delete are separate buttons.
import { get, commit, stamp, softDelete, fmt, HOME, homePer, balanceAround, subscribe } from './core.js';
import { esc, ACT, sheet, toast, confirmDialog } from './ui.js';
import { splitOf, openSplit, deleteWithMates } from './splitbill.js';
import { openMixed } from './mixeddeposit.js';
import { mixOf } from './mixgroups.js';
import { effectLine } from './screens.js';
import { button, card as uiCard } from './components.js';
import { cbBox } from './cashbackui.js';
import { parseTags, joinTags, tagCounts } from './tags.js';
import { whatIfHtml, priceFormHtml, saveShopPrice, onPayChange } from './paycompare.js';

const KIND = { expense: 'Spending', income: 'Income', transfer: 'Transfer' };
const pretty = (d) => { const s = String(d || ''), dt = new Date(s.slice(0, 10) + 'T12:00:00'); return isNaN(dt) ? s : dt.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }) + (s.length > 10 ? ' · ' + s.slice(11, 16) : ''); };


// everything about a reimbursable expense, readable without opening Edit
function reimbRows(db, t) { const r = t.reimb, paid = r.st === 'paid', rows = [], add = (k, v) => { if (v !== undefined && v !== null && String(v) !== '') rows.push([k, v]); };
  add('Status', paid ? 'Paid back' : 'Waiting for the money');
  add('Who pays you back', r.co || 'Not set');
  add('Amount to get back', fmt(t.amount, t.cur));
  if (paid) { const got = r.got != null ? r.got : t.amount; add('Received', fmt(got, t.cur)); if (r.on) add('Received on', pretty(r.on)); if (got + 0.005 < t.amount) add('Not paid back', `${fmt(t.amount - got, t.cur)} (counts as your spending)`); }
  else add('Counts as spending?', 'Not yet. It is left out until it is paid back.');
  if (paid && r.rid) { const inc = db.txs.find((x) => x.id === r.rid && !x.deleted); if (inc) add('Money came in as', `${inc.name || 'Income'} · ${fmt(inc.amount, inc.cur)}`); }
  return { paid, rows }; }
export function entryFacts(db, t) {
  const A = new Map(db.accounts.map((a) => [a.id, a])), cat = (db.categories || []).find((c) => c.id === t.cat), a = A.get(t.acct), b = A.get(t.toAcct);
  const rows = [];
  const add = (k, v) => { if (v !== undefined && v !== null && String(v) !== '') rows.push([k, v]); };
  const kind = t.lent ? 'Lent (money owed to you)' : t.trade ? 'Trade' : KIND[t.kind] || t.kind;
  add('Kind', kind); add('Date', pretty(t.date));
  if (t.kind === 'transfer') { add('From', a ? a.name : ''); add('To', b ? b.name : ''); if (b && t.toAmount != null && b.cur !== t.cur) add('Received', fmt(t.toAmount, b.cur)); }
  else add('Account', a ? a.name : '');
  if (cat) add('Category', `${cat.name}${cat.group ? ' · ' + cat.group : ''}`);
  if (t.cur && t.cur !== HOME && t.fx) add('Rate used', `1 ${t.cur} = ${+homePer(db, t).toFixed(4)} ${HOME} (the rate saved with this entry)`);
  if (t.orig && t.orig.amt > 0) {
    add('Shop price', fmt(t.orig.amt, t.orig.cur));
    const over = t.orig.mid > 0 ? (t.orig.rate - t.orig.mid) / t.orig.mid * 100 : null;
    add('Posted rate', `1 ${t.orig.cur} = ${+t.orig.rate.toFixed(4)} ${HOME}${t.orig.mid > 0 ? ` (market ${t.orig.late ? 'when added' : 'then'} ${+t.orig.mid.toFixed(4)}${over != null ? `, ${over >= 0 ? '+' : ''}${over.toFixed(2)}%` : ''})` : ''}`);
  }
  if (t.fee > 0) add('Fee', fmt(t.fee, t.feeCur || t.cur));
  if (t.merchant) add('Shop', t.merchant + (t.branch ? ' · ' + t.branch : ''));
  if (t.from || t.to) add('Trip', `${t.from || '?'} → ${t.to || '?'}`);
  if (t.place) add('Place', t.place); else if (t.loc) add('Place', `about ${(+t.loc.la).toFixed(2)}, ${(+t.loc.lo).toFixed(2)}`);
  if (t.labels) add('Tags', String(t.labels).split(',').map((x) => '#' + x.trim()).filter((x) => x.length > 1).join(' '));
  if (t.paidFor) add('Shared bill', `whole bill ${fmt(t.paidFor.total, t.cur)}${t.paidFor.who ? ' · paid for ' + t.paidFor.who : ''}`);
  // a flagged expense shows its reimbursement details in their own box (see reimbBox), not as one line here
  if (t.reimbBack) add('Reimbursement', 'money paid back for an expense');
  if (t.cashback && typeof t.cashback === 'object') { const v = +t.cashback.v || 0, am = t.cashback.mode === 'pct' ? t.amount * v / 100 : v; add('Cashback', `${fmt(Math.min(am, t.amount), t.cur)}${t.cashback.mode === 'pct' ? ` (${v}% of ${fmt(t.amount, t.cur)})` : ' (fixed amount)'} · its own income entry`); }
  else if (t.cashback) add('Cashback', 'yes (its own income entry)');
  { const g = (db.goals || []).find((x) => x.id === t.goalId && !x.deleted); if (g) add('Goal', g.name); }
  if (t.fee > 0 && t.feeCat) { const fc = (db.categories || []).find((c) => c.id === t.feeCat); if (fc) add('Fee category', fc.name); }
  if (t.createdAt > 1) add('Added', new Date(t.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }));
  if (t.flag === 'review') add('Needs a check', 'yes');
  add('Notes', t.notes);
  return { rows, reimb: t.reimb ? reimbRows(db, t) : null, items: (t.items || []).filter((i) => i.n || i.amt), counts: t.counts || [] };
}

// one line of the shared-bill summary: the amount in the bill's currency and, below it, the same amount in HOME at the rate saved with the bill
const billLine = (who, amt, g, hp) => `<li><span>${esc(who)}</span><b>${esc(fmt(amt, g.cur))}${g.cur !== HOME && hp > 0 ? `<small class="homeeq">≈ ${esc(fmt(amt * hp, HOME))}</small>` : ''}</b></li>`;
// "If you had paid another way": only for a finished expense; open when its shop price is known, otherwise offered as a small form
function payBox(db, t) {
  if (t.kind !== 'expense' || t.lent || t.trade || t.reimbBack) return '';
  const wi = whatIfHtml(db, t);
  return `<div class="pcwrap">${button({ label: 'Card rate vs market rate', kind: 'link', attr: { 'data-ev': 'pc-toggle', 'aria-expanded': String(!!wi) } })}<div id="pc-body"${wi ? '' : ' hidden'}>${wi || priceFormHtml(db, t)}</div></div>`;
}
// a transfer: what each account held just before and just after it
export function transferBalances(db, t) {
  const tr = t.kind === 'transfer';
  const A = new Map(db.accounts.map((a) => [a.id, a])), side = (label, id) => { const a = A.get(id); if (!a) return ''; const b = balanceAround(db, id, t), up = b.after > b.before + 0.00001, dn = b.after < b.before - 0.00001; return `<li><span>${label}${esc(a.name)}</span><b class="${up ? 'up' : dn ? 'dn' : ''}"><i aria-hidden="true">${up ? '▲' : dn ? '▼' : '•'}</i> <span class="sr">${up ? 'Up' : dn ? 'Down' : 'No change'}: </span>${esc(fmt(b.before, a.cur))} → ${esc(fmt(b.after, a.cur))}</b></li>`; };
  const list = tr ? side('From · ', t.acct) + side('To · ', t.toAcct) : side('', t.acct);
  return list ? `<h4>Balances</h4><ul class="calfacts">${list}</ul><p class="hint">Before and after this ${tr ? 'transfer' : 'entry'}. They update by themselves when an earlier entry changes.</p>` : '';
}
// the items of a saved entry, closed until opened: name, price of one, quantity, the shop price and its currency, and the amount in the currency it was paid in
export function savedItemDetails(t, db = get()) {
  const list = (t.items || []).filter((i) => i && (i.n || i.amt)), goods = list.filter((i) => !i.tax && !i.wd), extra = list.filter((i) => i.tax || i.wd);
  if (!list.length) return '';
  const shop = t.orig && t.orig.cur && t.orig.cur !== t.cur ? t.orig.cur : '';
  const row = (i) => {
    const q = (i.so && i.so.q) || i.q || 1, u = i.so ? i.so.u : i.u != null ? i.u : q > 0 ? i.amt / q : i.amt, ucur = i.so && shop ? shop : t.cur;
    const dm = i.so ? i.so.dm : i.dm, dv = i.so ? i.so.dv : i.dv, tp = i.so ? i.so.tp : i.tp, cat = (db.categories || []).find((c) => c.id === i.cat);
    const sub = [cat ? cat.name : '', dm && dv > 0 ? `discount ${dm === 'pct' ? `${dv}%` : fmt(dv, i.so && shop ? shop : t.cur)}` : '', tp > 0 ? `tax ${tp}%` : ''].filter(Boolean).join(' · ');
    return `<div class="idrow"><span class="idn">${esc(i.n || 'Item')}${sub ? `<small class="idsub">${esc(sub)}</small>` : ''}</span><span class="idp">${esc(fmt(u, ucur))}</span><span class="idq">× ${q}</span><span class="idc">${esc(ucur)}</span><b class="idv">${esc(fmt(i.amt, t.cur))}</b></div>`;
  };
  const note = (i) => `<div class="idrow"><span class="idn">${i.wd ? 'Discount' : 'Tax'}${i.n && !/^(tax|discount)$/i.test(i.n) ? ` · ${esc(i.n)}` : ''}${(i.wd ? i.dm : i.tm) ? `<small class="idsub">${(i.wd ? i.dm : i.tm) === 'pct' ? `${i.wd ? i.dv : i.tv}%` : 'fixed amount'}${i.pi ? ' · plus tax set on single items' : ''}</small>` : ''}</span><span class="idp"></span><span class="idq"></span><span class="idc">${esc(t.cur)}</span><b class="idv">${i.wd ? '−' : ''}${esc(fmt(Math.abs(i.amt), t.cur))}</b></div>`;
  const head = `<div class="idrow idhead"><span class="idn">Item</span><span class="idp">Price</span><span class="idq">Qty</span><span class="idc">Cur.</span><span class="idv">${esc(shop ? `In ${t.cur}` : 'Amount')}</span></div>`;
  return `<details class="itemdet"><summary>Item details (${goods.length})</summary><div class="idlist">${head}${goods.map(row).join('')}${extra.map(note).join('')}${shop ? `<p class="hint">Shop price: ${esc(fmt(t.orig.amt, shop))} · paid ${esc(fmt(t.amount, t.cur))}</p>` : ''}</div></details>`;
}
export function openEntryView(id) {
  if (mixOf(get(), id)) return openMixed({ id });   // a part of a split payment opens as the whole payment
  
  const db = get(), t = db.txs.find((x) => x.id === id); if (!t) return false;
  const g = splitOf(db, id), hp = homePer(db, t), f = entryFacts(db, t), mineAmt = g ? Math.max(0, Math.round((g.total - g.people.reduce((q, x) => q + x.amt, 0)) * 100) / 100) : 0, big = `${t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''}${fmt(t.amount, t.cur)}`;
  const s = sheet(`<div class="evw"><div class="evtop"><h3>${esc(t.name || 'Untitled')}</h3><b class="ramt ${t.kind}">${esc(big)}</b></div>
    <ul class="calfacts">${f.rows.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join('')}</ul>
    <p class="hint">${effectLine(t, null)}</p>
    <div id="evbal">${transferBalances(db, t)}</div>
    ${f.reimb ? `${uiCard({ kind: 'reimbview', tag: 'div', body: `<h4>Reimbursable <em class="pill reimbpill ${f.reimb.paid ? 'paid' : ''}">${f.reimb.paid ? 'Reimbursed' : 'Waiting'}</em></h4><ul class="calfacts">${f.reimb.rows.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join('')}</ul><p class="hint">Mark it as paid back from Reimbursement in the menu.</p>` })}` : ''}
    ${cbBox(db, t)}
    ${savedItemDetails(t)}
    ${g ? `<h4>Part of a Shared Bill</h4><ul class="calfacts">${billLine('Whole bill', g.total, g, hp)}${g.mine || mineAmt > 0.004 ? billLine('You', mineAmt, g, hp) : ''}${g.people.map((p) => billLine(p.who, p.amt, g, hp)).join('')}</ul>
      <p class="hint">This entry is one share of a single bill. Editing or deleting it changes the whole bill, all ${g.people.length + (g.mine ? 1 : 0)} entries together.</p>` : '<p class="hint">Read only. Tap Edit to change this entry.</p>'}
    ${payBox(db, t)}
    <div class="btnrow">${button({ label: g ? 'Delete Whole Bill' : 'Delete', kind: 'danger-ghost', attr: { 'data-ev': 'del' } })}${button({ label: parseTags(t.labels).length ? 'Tags' : 'Add Tag', kind: 'ghost', attr: { 'data-ev': 'tag' } })}${button({ html: `${g ? 'Edit Whole Bill' : 'Edit'}`, kind: 'primary', attr: { 'data-ev': 'edit' } })}</div></div>`, { title: 'Entry', wide: true });
  const unsub = subscribe(() => { const el = s.el.querySelector('#evbal'), tx = get().txs.find((x) => x.id === id); if (!el || !s.el.isConnected) { unsub(); return; } if (tx && !tx.deleted) el.innerHTML = transferBalances(get(), tx); });
  const drawPay = () => { const body = s.el.querySelector('#pc-body'), tx = get().txs.find((x) => x.id === id); if (body && tx) body.innerHTML = whatIfHtml(get(), tx) || priceFormHtml(get(), tx); };
  onPayChange(drawPay);
  s.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ev]'); if (!b) return;
    if (b.dataset.ev === 'pc-toggle') { const body = s.el.querySelector('#pc-body'); body.hidden = !body.hidden; b.setAttribute('aria-expanded', String(!body.hidden)); return; }
    if (b.dataset.ev === 'pc-save') { const amt = parseFloat(String((s.el.querySelector('#pc-amt') || {}).value || '').replace(/,/g, '')), cur = (s.el.querySelector('#pc-cur') || {}).value; if (saveShopPrice(id, cur, amt)) drawPay(); else toast('Enter the shop price and a different currency.'); return; }
    if (b.dataset.ev === 'tag') { openTagSheet(id, () => { s.close(); openEntryView(id); }); return; }
    if (b.dataset.ev === 'edit') { s.close(); ACT['edit-now']({ dataset: { id } }); return; }
    if (b.dataset.ev === 'del') {
      if (!(await confirmDialog(g ? `Delete the whole shared bill (${g.people.length + (g.mine ? 1 : 0)} entries)? It moves to the recycle bin.` : 'Move this entry to the recycle bin?', 'Delete', true))) return;
      deleteWithMates([id]); s.close();
    }
  });
  return true;
}

// Add or remove tags on a finished entry without opening Edit: tap a tag to switch it on or off, or type a new one. Each tap is saved at once.
function openTagSheet(id, done) {
  const sh = sheet(`<div class="chips tagchips" id="tg-on"></div><input type="search" id="tg-q" class="search" data-noclear="1" placeholder="Search tags or type a new one" autocomplete="off"><div id="tg-list" class="chips tagchips taglist"></div><div class="sheetfoot">${button({ label: 'Done', kind: 'primary', id: 'tg-done' })}</div>`, { title: 'Tags', onClose: () => done && done() });
  const q = sh.el.querySelector('#tg-q'), list = sh.el.querySelector('#tg-list'), onBox = sh.el.querySelector('#tg-on');
  const cur = () => { const t = get().txs.find((x) => x.id === id); return parseTags(t && t.labels); };
  const save = (arr) => { commit((d) => { const t = d.txs.find((x) => x.id === id); if (t) { t.labels = joinTags(arr); stamp(t); } }); draw(); };
  const draw = () => {
    const on = cur(), set = new Set(on.map((x) => x.toLowerCase())), term = q.value.trim().replace(/^#+/, ''), low = term.toLowerCase();
    onBox.innerHTML = on.length ? on.map((x) => button({ label: `#${x} ×`, kind: 'chip', on: true, pressed: true, attr: { 'data-t': x } })).join('') : '<p class="hint">No tags on this entry yet.</p>';
    const all = tagCounts(get()).filter((x) => !set.has(x.tag.toLowerCase()) && (!low || x.tag.toLowerCase().includes(low)));
    const fresh = term && !all.some((x) => x.tag.toLowerCase() === low) && !set.has(low) ? button({ label: `+ New tag #${term}`, kind: 'chip', attr: { 'data-new': term } }) : '';
    list.innerHTML = all.map((x) => button({ label: `#${x.tag} · ${x.n}`, kind: 'chip', pressed: false, attr: { 'data-t': x.tag } })).join('') + fresh || '<p class="hint">No other tags yet. Type one above.</p>';
  };
  sh.el.addEventListener('click', (e) => {
    const n = e.target.closest('[data-new]'); if (n) { save([...cur(), n.dataset.new]); q.value = ''; draw(); return; }
    const b = e.target.closest('[data-t]'); if (b) { const c = cur(), i = c.findIndex((x) => x.toLowerCase() === b.dataset.t.toLowerCase()); if (i >= 0) c.splice(i, 1); else c.push(b.dataset.t); save(c); return; }
    if (e.target.closest('#tg-done')) sh.close();
  });
  q.addEventListener('input', draw); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = q.value.trim().replace(/^#+/, ''); if (v) { save([...cur(), v]); q.value = ''; draw(); } } });
  draw();
}
