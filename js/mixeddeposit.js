// New entry > "Split this payment": one real deposit, several purposes. See mixgroups.js for how it is stored.
import { get, commit, stamp, softDelete, uid, fmt, balances, homeFx, homeRate, HOME, nowStamp } from './core.js';
import { num, r2 } from './basics.js';
import { ACT, sheet, esc, toast, confirmDialog, keepScroll } from './ui.js';
import { button, textField, selectField, card as uiCard } from './components.js';
import { isOwed, isLiability } from './finance.js';
import { openDatePicker, prettyDate } from './datepicker.js';
import { splitGroups } from './splitbill.js';
import { mixGroups, mixOf, MIX_LABEL } from './mixgroups.js';

export const mixOpen = new Set();
export function mixExtra(g) {
  const open = mixOpen.has(g.id);
  let h = button({ html: `${open ? '▾' : '▸'} Split payment: ${g.parts.length} ${g.parts.length === 1 ? 'part' : 'parts'}${open ? '' : ' (tap to see what it covers)'}`, kind: 'plain', cls: 'splitbar', act: 'mix-toggle', attr: { 'data-id': g.id, 'aria-expanded': open } });
  if (open) h += `<div class="splitkids">${g.list.map((p) => button({ html: `<span>${esc(MIX_LABEL[p.kind])}${p.who ? ' · ' + esc(p.who) : ''}</span><b>${fmt(p.amt, g.cur)}</b>`, kind: 'plain', cls: 'splitkid', act: 'mix-open', attr: { 'data-id': p.id } })).join('')}</div>`;
  return h;
}
ACT['mix-toggle'] = (el) => { const id = el.dataset.id; if (mixOpen.has(id)) mixOpen.delete(id); else mixOpen.add(id); window.dispatchEvent(new Event('sukli-render')); };
ACT['mix-open'] = (el) => openMixed({ id: el.dataset.id });

const incomeCats = (db) => db.categories.filter((c) => !c.deleted && (c.kind === 'income' || c.kind === 'both'));
// what the person still owes you, and which shared bills they were lent a share of
const advanceOf = (id) => Math.max(0, -(balances(get()).get(id) || 0));   // what you hold for them (an advance is a temporary loan)
const owedBy = (id) => Math.max(0, balances(get()).get(id) || 0);
const billsOf = (db, personId) => [...splitGroups(db).values()].map((g) => ({ g, l: g.lents.find((x) => x.toAcct === personId) })).filter((x) => x.l).sort((a, b) => (a.l.date < b.l.date ? 1 : -1));

export function openMixed(opts = {}) {
  const db0 = get(), old = opts.id ? mixOf(db0, opts.id) : null;
  const mine = db0.accounts.filter((a) => !a.deleted && !a.archived && !isOwed(a) && !isLiability(a));
  if (!mine.length) { toast('Add an account first (Accounts tab).'); return false; }
  const st = { id: old ? old.id : uid(), acct: old ? old.bank : (opts.acct && mine.some((a) => a.id === opts.acct) ? opts.acct : (mine.find((a) => a.include) || mine[0]).id), date: old ? old.date : (opts.date || nowStamp()), name: old ? (old.head.mixName || '') : '', total: old ? String(old.total) : (opts.amount ? String(opts.amount) : ''), msg: '', parts: [] };
  const mk = (p) => ({ k: uid(), type: 'debt', who: '', bill: '', cat: '', amt: '', ...p });
  if (old) st.parts = old.parts.map((t) => mk({ type: t.mixKind || 'debt', who: t.kind === 'transfer' ? t.acct : '', bill: t.shareOf || '', cat: t.cat || '', amt: String(t.amount) }));
  else st.parts = [mk({ who: opts.who || '', amt: '' }), mk({ type: 'share', who: opts.who || '' })];
  const s = sheet('<div id="mx"></div>', { title: old ? 'Split Payment' : 'Split This Payment', wide: true }), root = s.el.querySelector('#mx');
  const bank = () => mine.find((a) => a.id === st.acct), cur = () => (bank() || {}).cur || HOME;
  const people = () => get().accounts.filter((a) => !a.deleted && !a.archived && isOwed(a) && a.cur === cur());
  const left = () => r2(num(st.total) - st.parts.reduce((q, p) => q + (num(p.amt) || 0), 0));
  const leftHtml = () => { const l = left(); return l === 0 && num(st.total) > 0 ? `<b class="in">All of ${fmt(num(st.total), cur())} is assigned</b>` : `<span>${l < 0 ? 'Over by' : 'Left to assign'}</span> <b class="${l < 0 ? 'neg' : ''}">${fmt(Math.abs(l), cur())}</b>`; };
  const draw = () => keepScroll(root, () => {
    const ppl = people(), cats = incomeCats(get());
    const row = (p, i) => uiCard({ kind: 'cardbox', tag: 'div', cls: 'mixpart', attr: { 'data-k': p.k }, body: `
      <div class="sbrow2">${selectField({ label: `Part ${i + 1}`, aria: null, attr: { 'data-mx': 'type', 'data-k': p.k }, optionsHtml: Object.entries(MIX_LABEL).map(([k, l]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${l}</option>`).join('') })}
        ${textField({ label: `Amount (${cur()})`, value: p.amt, inputmode: 'decimal', attr: { 'data-mx': 'amt', 'data-k': p.k } })}</div>
      ${p.type === 'income' ? selectField({ label: 'Category', aria: null, attr: { 'data-mx': 'cat', 'data-k': p.k }, optionsHtml: `<option value="">None</option>${cats.map((c) => `<option value="${c.id}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}` })
        : `${selectField({ label: p.type === 'advance' ? 'Who paid in advance' : 'Who paid', aria: null, attr: { 'data-mx': 'who', 'data-k': p.k }, optionsHtml: `<option value="">Choose a person</option>${ppl.map((a) => `<option value="${a.id}" ${a.id === p.who ? 'selected' : ''}>${esc(a.name)} · ${p.type === 'advance' ? 'you hold ' + fmt(advanceOf(a.id), a.cur) : 'owes ' + fmt(owedBy(a.id), a.cur)}</option>`).join('')}` })}
          ${p.type === 'share' && p.who ? selectField({ label: 'Which shared bill', aria: null, attr: { 'data-mx': 'bill', 'data-k': p.k }, optionsHtml: `<option value="">Any shared bill</option>${billsOf(get(), p.who).map((x) => `<option value="${x.g.id}" ${x.g.id === p.bill ? 'selected' : ''}>${esc(x.g.name)} · ${esc(String(x.l.date).slice(0, 10))} · their share ${fmt(x.l.amount, x.l.cur)}</option>`).join('')}` }) : ''}`}
      ${st.parts.length > 1 ? `<div class="btnrow left">${button({ label: 'Remove this part', kind: 'ghost', size: 'sm', attr: { 'data-mx': 'del', 'data-k': p.k } })}</div>` : ''}` });
    root.innerHTML = `<p class="hint">One real deposit in your bank, covering more than one thing. The bank shows a single deposit. Each part goes where it belongs: money paid back lowers what the person owes you, an advance is a temporary loan you owe back, other income counts as income. Nothing is counted twice.</p>
      ${textField({ label: 'What Is It?', placeholder: 'Optional, e.g. Payment from Ana', value: st.name, attr: { 'data-mx': 'name' } })}
      <div class="sbrow2">${selectField({ label: 'Received Into', aria: null, attr: { 'data-mx': 'acct' }, optionsHtml: mine.map((a) => `<option value="${a.id}" ${a.id === st.acct ? 'selected' : ''}>${esc(a.name)} · ${esc(a.cur)}</option>`).join('') })}
        ${textField({ label: `Total in Your Bank (${cur()})`, value: st.total, inputmode: 'decimal', attr: { 'data-mx': 'total' } })}</div>
      <div class="field"><span>Date and Time</span>${button({ label: `${prettyDate(st.date)} ▾`, kind: 'plain', cls: 'acctbtn', attr: { 'data-mx': 'datepick' } })}</div>
      ${!ppl.length ? `<p class="hint">Nobody owes you money in ${esc(cur())} yet. Add the person in Owed to You, or choose Other income.</p>` : ''}
      ${st.parts.map(row).join('')}
      <div class="btnrow left">${button({ label: 'Add a part', kind: 'ghost', size: 'sm', attr: { 'data-mx': 'add' } })}</div>
      <p class="mixleft" id="mxleft">${leftHtml()}</p>
      ${st.msg ? `<p class="warnline">${esc(st.msg)}</p>` : ''}
      <div class="btnrow">${button({ label: 'Save', kind: 'primary', attr: { 'data-mx': 'save' } })}${old ? button({ label: 'Delete the Whole Payment', kind: 'ghost', attr: { 'data-mx': 'del-all' } }) : ''}</div>`;
  });
  const part = (k) => st.parts.find((p) => p.k === k);
  root.addEventListener('input', (e) => { const k = e.target.dataset.mx; if (k === 'total') st.total = e.target.value; else if (k === 'amt') part(e.target.dataset.k).amt = e.target.value; else if (k === 'name') st.name = e.target.value; else return; st.msg = ''; const l = root.querySelector('#mxleft'); if (l) l.innerHTML = leftHtml(); });
  root.addEventListener('change', (e) => { const k = e.target.dataset.mx, p = e.target.dataset.k && part(e.target.dataset.k);
    if (k === 'acct') { st.acct = e.target.value; st.parts.forEach((q) => { if (q.type !== 'income') { q.who = ''; q.bill = ''; } }); }
    else if (k === 'type') { p.type = e.target.value; p.bill = ''; if (p.type === 'income') p.who = ''; }
    else if (k === 'who') { p.who = e.target.value; p.bill = ''; }
    else if (k === 'bill') p.bill = e.target.value; else if (k === 'cat') p.cat = e.target.value; else return;
    st.msg = ''; draw(); });
  s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-mx]'); if (!b) return; const k = b.dataset.mx;
    if (k === 'add') { const l = left(); st.parts.push(mk({ type: st.parts[st.parts.length - 1] ? st.parts[st.parts.length - 1].type : 'debt', who: (st.parts[st.parts.length - 1] || {}).who || '', amt: l > 0 ? String(l) : '' })); st.msg = ''; draw(); }
    else if (k === 'del') { st.parts = st.parts.filter((p) => p.k !== b.dataset.k); st.msg = ''; draw(); }
    else if (k === 'datepick') openDatePicker(st.date, (v) => { st.date = v; draw(); }, { title: 'Date and Time' });
    else if (k === 'del-all') confirmDialog('Delete the whole payment? All of its parts move to the recycle bin together.', 'Delete', true).then((ok) => { if (!ok) return; const ids = [...old.byId]; commit((d) => { for (const t of d.txs) if (ids.includes(t.id) && !t.deleted) softDelete(t); }); toast('Payment moved to the recycle bin'); s.close(); });
    else if (k === 'save') save(); });
  function save() {
    const total = num(st.total), a = bank(); st.msg = '';
    if (!(total > 0)) st.msg = 'Type the total that arrived in your bank.';
    else if (st.parts.some((p) => !(num(p.amt) > 0))) st.msg = 'Every part needs an amount. Remove a part you do not need.';
    else if (Math.abs(left()) > 0.004) st.msg = left() > 0 ? `${fmt(left(), cur())} is not assigned yet. The parts must add up to the deposit.` : `The parts are ${fmt(-left(), cur())} more than the deposit.`;
    else if (st.parts.some((p) => p.type !== 'income' && !p.who)) st.msg = 'Choose who paid for each paid-back part.';
    else {
      const per = new Map(); for (const p of st.parts) if (p.type !== 'income' && p.type !== 'advance') per.set(p.who, (per.get(p.who) || 0) + num(p.amt));
      const oldBack = new Map(); if (old) for (const t of old.parts) if (t.kind === 'transfer' && !t.advance) oldBack.set(t.acct, (oldBack.get(t.acct) || 0) + t.amount);
      for (const [id, v] of per) { const owes = owedBy(id) + (oldBack.get(id) || 0); if (v > owes + 0.005) { const nm = (get().accounts.find((x) => x.id === id) || {}).name; st.msg = `${nm} owes you only ${fmt(owes, cur())}. Put the extra under Other income.`; break; } }
    }
    if (st.msg) return draw();
    const ids = old ? [...old.byId] : [], at = Date.now();
    commit((d) => {
      for (const t of d.txs) if (ids.includes(t.id) && !t.deleted) softDelete(t);
      const hfx = cur() === HOME ? undefined : (homeFx(d, cur()) || 1), fx = cur() === HOME ? 1 : hfx * (homeRate(d, st.date) || 1), who = (id) => (d.accounts.find((x) => x.id === id) || {}).name || '';
      const names = [...new Set(st.parts.filter((p) => p.type !== 'income').map((p) => who(p.who)))].join(', ');
      const mixName = st.name.trim() || (names ? `Payment from ${names}` : 'Payment received');
      const base = { cur: cur(), fx, hfx, date: st.date, autoName: false, fee: 0, feeBy: '', notes: '', labels: '', items: [], counts: [], flag: null, mixId: st.id, mixName, createdAt: at };
      for (const p of st.parts) {
        const v = r2(num(p.amt));
        if (p.type === 'income') d.txs.push(stamp({ id: uid(), ...base, kind: 'income', amount: v, name: mixName, cat: p.cat || '', acct: a.id, mixKind: 'income' }));
        else { const bill = p.type === 'share' && p.bill ? [...splitGroups(d).values()].find((g) => g.id === p.bill) : null;
          d.txs.push(stamp({ id: uid(), ...base, kind: 'transfer', amount: v, toAmount: v, name: p.type === 'advance' ? `Advance from ${who(p.who)}` : p.type === 'share' ? `Paid back by ${who(p.who)}${bill ? ': ' + bill.name : ' (shared bill)'}` : `Paid back by ${who(p.who)}`, cat: '', acct: p.who, toAcct: a.id, ...(p.type === 'advance' ? { advance: true } : { lentBack: true }), mixKind: p.type, ...(bill ? { shareOf: bill.id } : {}) })); }
      }
    });
    toast('Payment saved as one deposit'); s.close();
  }
  draw();
  return true;
}
