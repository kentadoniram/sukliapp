// The two cards at the top of the Budget page: Budget Management (set, change and remove budgets, by group and by category)
// and Budget Suggestions (what to budget next, from the behavior-based predictor). Nothing here changes a budget unless a button is pressed.
import { get, commit, uid, stamp, softDelete, monthParts, catMap, groupColor, HOME, money } from './core.js';
import { ACT, ic, esc, promptDialog, toast } from './ui.js';
import { button } from './components.js';
import { bgStyle, wStyle } from './dyn.js';
import { budgetStatus, expenseCats, isOver, alertPct, CLASSES } from './budgetsetup.js';
import { suggestBudgets } from './budgetpredict.js';
import { coll, ui } from './screens.js';

const KEY = 'sukli-mg-open';
const openSet = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); } };
const saveSet = (s) => { try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* no storage: the state is just not remembered */ } };
const state = (spent, budget, lim) => (isOver(spent, budget) ? ['over', 'Over'] : spent >= budget ? ['warn', 'At limit'] : spent / budget * 100 >= lim ? ['warn', 'Close'] : ['ok', 'On track']);
const bar = (spent, budget, lim, tall = false) => `<div class="track${tall ? ' tall' : ''}"><div class="fill ${isOver(spent, budget) ? 'over' : spent / budget * 100 >= lim ? 'warn' : ''}"${wStyle(Math.min(100, spent / budget * 100))}></div></div>`;

// what a group's budget is made of: its own amount, what its category budgets add up to, and what is left to hand out
export function allocation(db, ym, group) {
  const st = budgetStatus(db, ym), g = st.find((x) => x.kind === 'group' && x.group === group), cats = st.filter((x) => x.kind === 'cat' && x.group === group);
  const alloc = cats.reduce((t, x) => t + x.budget, 0), spent = g ? g.spent : cats.reduce((t, x) => t + x.spent, 0);
  return { g, cats, alloc, spent, budget: g ? g.budget : alloc, unassigned: g ? g.budget - alloc : 0, tooMuch: !!g && alloc - g.budget > 0.005 };
}
export function manageCard(db, ym) {
  const st = budgetStatus(db, ym), lim = alertPct(db);
  const groups = [...new Set(st.map((x) => x.group))], open = openSet();
  const rows = groups.map((g) => allocation(db, ym, g)).map((a, i) => ({ ...a, name: groups[i] })).sort((a, b) => b.spent - a.spent);
  const budgeted = rows.reduce((t, a) => t + a.budget, 0), spent = rows.reduce((t, a) => t + a.spent, 0), left = budgeted - spent;
  const head = rows.length ? `<div class="facts three"><div><span>Budgeted</span><b>${money(budgeted)}</b></div><div><span>Spent in them</span><b>${money(spent)}</b></div><div><span>${left >= 0 ? 'Left' : 'Over by'}</span><b class="${left < 0 ? 'neg' : 'in'}">${money(Math.abs(left))}</b></div></div>${bar(spent, budgeted, lim, true)}
    <p class="hint">A group budget covers all of its categories. Category budgets inside it are limits within that amount, never added on top.</p>` : '<p class="hint">No budgets yet. Add one below, or start from a suggestion.</p>';
  const body = (a) => { const groupBtns = `${button({ label: a.g ? 'Change group budget' : 'Set a group budget', kind: 'ghost', size: 'sm', act: 'budget', attr: { 'data-g': a.name } })}${a.g ? button({ label: 'Remove group budget', kind: 'ghost', size: 'sm', act: 'budget-clear', attr: { 'data-g': a.name } }) : ''}`;
    // the group's buttons end the last category's row; they only get a row of their own when the group has no category budget
    const catRows = a.cats.map((c, i) => { const [k, t] = state(c.spent, c.budget, lim);
      return `<div class="mgcat"><span class="mgn">${esc(c.label)} <small class="muted">${CLASSES[c.cls]}</small></span><em class="bchip ${k}">${t}</em><small>${money(c.spent)} of ${money(c.budget)}</small>
        <span class="mgbtn">${button({ label: 'Edit', kind: 'ghost', size: 'sm', act: 'budget-cat', attr: { 'data-c': c.key.slice(2) } })}${button({ label: 'Remove', kind: 'ghost', size: 'sm', act: 'budget-cat-clear', attr: { 'data-c': c.key.slice(2) } })}${i === a.cats.length - 1 ? groupBtns : ''}</span></div>`; }).join('');
    const line = a.g ? `<p class="hint${a.tooMuch ? ' warnline' : ''}">Allocated ${money(a.alloc)} of ${money(a.g.budget)} · ${a.tooMuch ? `${money(a.alloc - a.g.budget)} more than the group budget. Raise the group budget or lower a category.` : `Unassigned ${money(a.unassigned)}`}</p>` : '<p class="hint">No group budget. The category budgets below add up to the group total.</p>';
    return `${a.g ? `<div class="bprog">${bar(a.g.spent, a.g.budget, lim)}<small>${money(a.g.spent)} of ${money(a.g.budget)} · ${isOver(a.g.spent, a.g.budget) ? money(a.g.spent - a.g.budget) + ' over' : money(a.g.budget - a.g.spent) + ' left'}</small></div>` : ''}${line}${catRows}
      ${a.cats.length ? '' : `<div class="btnrow left">${groupBtns}</div>`}`; };
  const tree = rows.map((a) => { const [k, t] = a.budget ? state(a.spent, a.budget, lim) : ['ok', ''];
    return `<details class="pierow mgrp" data-k="${esc(a.name)}" ${open.has(a.name) ? 'open' : ''}><summary><i class="dot2"${bgStyle(groupColor(a.name))}></i><span class="pl">${esc(a.name)}</span>${t ? `<em class="bchip ${k}">${t}</em>` : ''}<span class="pp">${a.cats.length || ''}</span><b>${money(a.budget)}</b>${ic('down', 'chev')}</summary><div class="pbody">${body(a)}</div></details>`; }).join('');
  const none = [...new Set(expenseCats(db).map((c) => c.group))].filter((g) => !groups.includes(g)).sort();
  const more = none.length ? `<details class="pierow mgrp" data-k="_none" ${open.has('_none') ? 'open' : ''}><summary><span class="pl">Groups without a budget</span><span class="pp">${none.length}</span>${ic('down', 'chev')}</summary><div class="pbody">${none.map((g) => `<div class="mgcat"><span class="mgn"><i class="dot2"${bgStyle(groupColor(g))}></i> ${esc(g)}</span><span class="mgbtn">${button({ label: 'Set budget', kind: 'ghost', size: 'sm', act: 'budget', attr: { 'data-g': g } })}</span></div>`).join('')}</div></details>` : '';
  const tools = `<div class="btnrow left">${button({ label: 'Add a budget', kind: 'primary', size: 'sm', act: 'budget-setup' })}${rows.length ? button({ label: 'Expand or collapse all', kind: 'ghost', size: 'sm', act: 'mg-all' }) : ''}</div>`;
  return coll('b-manage', 'Budget Management', `${head}${tools}${tree}${more}`);
}
const ACTION = { add: ['New', 'ok'], raise: ['Raise', 'warn'], lower: ['Lower', 'ok'] };
export function suggestCard(db, ym) {
  const { items, months } = suggestBudgets(db, ym), lim = 6;
  if (months < 2) return coll('b-sug', 'Budget Suggestions', '<p class="hint">Suggestions appear after a couple of months of spending. Keep adding entries and Sukli will learn how you spend.</p>');
  if (!items.length) return coll('b-sug', 'Budget Suggestions', `<p class="hint">Your budgets match how you have been spending over the last ${months} months. Nothing to change right now.</p>`);
  const one = (x) => { const [t, k] = ACTION[x.action];
    return `<div class="sugcard"><div class="sugtop"><span class="mgn">${esc(x.name)} <small class="muted">${esc(x.group)} · ${CLASSES[x.cls]}</small></span><em class="bchip ${k}">${t}</em></div>
      <p class="sugamt"><b>${money(x.suggest)}</b> a month${x.fixed ? '' : ` <small class="muted">range ${money(x.low)} to ${money(x.high)}</small>`}${x.current ? ` <small class="muted">now ${money(x.current)}</small>` : ''}</p>
      <ul class="sugwhy">${x.reasons.slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <div class="sugfoot"><small class="muted">${x.confidence} confidence</small>${button({ label: x.action === 'add' ? 'Add budget' : 'Apply', kind: 'ghost', size: 'sm', act: 'budget-apply', attr: { 'data-c': x.id, 'data-a': x.suggest } })}</div></div>`; };
  const rest = items.slice(lim);
  return coll('b-sug', 'Budget Suggestions', `<p class="hint">Worked out from the last ${months} months: recent changes, trends, fixed bills and how steady each category is. They are suggestions only.</p>
    ${items.slice(0, lim).map(one).join('')}${rest.length ? `<details class="pierow"><summary><span class="pl">${rest.length} more</span>${ic('down', 'chev')}</summary><div class="pbody">${rest.map(one).join('')}</div></details>` : ''}
    <div class="btnrow left">${button({ label: `Apply all ${items.length}`, kind: 'primary', size: 'sm', act: 'budget-apply-all' })}</div>`);
}

const upsert = (d, c, amount) => { const b = d.budgets.find((x) => !x.deleted && x.cat === c); if (b) { b.amount = amount; delete b.off; stamp(b); } else d.budgets.push(stamp({ id: uid(), cat: c, amount })); };
ACT['budget-apply'] = (el) => { const n = parseFloat(el.dataset.a); if (n > 0) { commit((d) => upsert(d, el.dataset.c, n)); toast('Budget saved.'); } };
ACT['budget-apply-all'] = () => { const items = suggestBudgets(get(), ui.month).items; if (!items.length) return; commit((d) => items.forEach((x) => upsert(d, x.id, x.suggest))); toast(`Applied ${items.length} budget${items.length === 1 ? '' : 's'}.`); };
ACT['budget-cat'] = async (el) => { const c = catMap(get()).get(el.dataset.c), b = get().budgets.find((x) => !x.deleted && x.cat === el.dataset.c);
  const v = await promptDialog(`Monthly budget for ${c ? c.name : 'this category'} (${HOME})`, b ? b.amount : '', { type: 'number' }); const n = parseFloat(v); if (n > 0) commit((d) => upsert(d, el.dataset.c, n)); };
ACT['budget-cat-clear'] = (el) => commit((d) => { const b = d.budgets.find((x) => !x.deleted && x.cat === el.dataset.c); if (b) softDelete(b); });
ACT['mg-all'] = () => { const all = [...document.querySelectorAll('details.mgrp')], anyOpen = all.some((d) => d.open); all.forEach((d) => { d.open = !anyOpen; }); saveSet(new Set(anyOpen ? [] : all.map((d) => d.dataset.k))); };
document.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches || !d.matches('details.mgrp')) return; const s = openSet(); d.open ? s.add(d.dataset.k) : s.delete(d.dataset.k); saveSet(s); }, true);
