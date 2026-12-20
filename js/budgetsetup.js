// Budget setup: tick expense categories on or off, give each a monthly amount, tell Sukli which are needs, wants or luxury,
// and choose when to be warned (default 80%). Category budgets are budget records with `cat`; the older group budgets (`group`) keep working.
import { get, commit, uid, stamp, softDelete, monthParts, catMap, fmt, HOME, thisMonth, shiftMonth, money } from './core.js';
import { ACT, sheet, esc, toast, ic } from './ui.js';
import { button, textField } from './components.js';
import { needsAlert } from './dailyneeds.js';
import { predictions } from './budgetpredict.js';

export const CLASSES = { need: 'Need', want: 'Want', luxury: 'Luxury' };
const NEED = /grocer|food at home|household|utilit|rent|mortgage|electric|water|gas bill|internet|phone|mobile|transport|commute|fare|train|bus|fuel|health|medic|doctor|pharmac|insur|tax|education|school|tuition|loan|debt|child|bills?\b|fees?\b|supplies/i;
const LUXURY = /travel|vacation|trip|hotel|flight|gadget|luxur|jewel|beauty|salon|spa\b|gift|hobby|gaming|designer|watch|electronics|furniture|decor/i;
// a first guess from the names; the user can change any of them
export const guessClass = (c) => { const n = `${c.group || ''} ${c.name || ''}`; if (LUXURY.test(n)) return 'luxury'; if (NEED.test(n)) return 'need'; return 'want'; };
export const classOf = (c) => (c && CLASSES[c.need] ? c.need : c ? guessClass(c) : 'want');
// spending is over a budget only when it goes past it; reaching exactly 100% is on the line, not over
export const isOver = (spent, budget) => spent - budget > 0.005;
export const alertPct = (db) => { const n = Number(db.settings.budgetAlertPct); return n >= 1 && n <= 150 ? n : 80; };

export function expenseCats(db) { return db.categories.filter((c) => !c.deleted && c.group !== 'Adjustments' && (c.kind === 'expense' || c.kind === 'both')); }
export function budgetStatus(db, ym = thisMonth()) {
  const parts = monthParts(db, ym).filter((p) => p.kind === 'expense'), cm = catMap(db);
  const byCat = new Map(), byGroup = new Map();
  for (const p of parts) { byCat.set(p.cat, (byCat.get(p.cat) || 0) + p.v); byGroup.set(p.group, (byGroup.get(p.group) || 0) + p.v); }
  const out = [];
  for (const b of db.budgets) {
    if (b.deleted || !(b.amount > 0) || b.off) continue;
    if (b.cat) { const c = cm.get(b.cat); if (!c || c.deleted) continue; const s = byCat.get(b.cat) || 0; out.push({ key: 'c:' + b.cat, label: c.name, group: c.group, kind: 'cat', budget: b.amount, spent: s, pct: s / b.amount * 100, cls: classOf(c) }); }
    else if (b.group) { const cs = expenseCats(db).filter((c) => c.group === b.group), cl = new Map(); for (const c of cs) cl.set(classOf(c), (cl.get(classOf(c)) || 0) + 1);
      const s = byGroup.get(b.group) || 0; out.push({ key: 'g:' + b.group, label: b.group, group: b.group, kind: 'group', budget: b.amount, spent: s, pct: s / b.amount * 100, cls: [...cl.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || 'want' }); }
  }
  return out;
}
// Advice for a budget that has been passed: what this category (or group) usually costs, taken from up to the last 3 months that had spending in it.
// It is only a recommendation: nothing here changes a budget. raise = the usual month is above the current budget, so the budget itself is probably too low.
export function raiseAdvice(db, x, ym = thisMonth()) {
  const vals = [];
  for (let i = 1; i <= 3; i++) { const v = monthParts(db, shiftMonth(ym, -i)).filter((p) => p.kind === 'expense' && (x.kind === 'cat' ? 'c:' + p.cat === x.key : p.group === x.group)).reduce((t, p) => t + p.v, 0); if (v > 0) vals.push(v); }
  if (!vals.length) return null;
  const usual = vals.reduce((a, b) => a + b, 0) / vals.length, step = usual >= 10000 ? 1000 : usual >= 1000 ? 100 : 10, suggest = Math.ceil(usual / step) * step;
  return { usual, suggest, months: vals.length, raise: suggest > x.budget + 0.005 };
}
const adviceText = (a, x) => (!a ? '' : a.raise ? ` Over the last ${a.months} month${a.months === 1 ? '' : 's'} you usually spent about ${money(a.usual)} here, so a budget of ${money(a.suggest)} would fit. This is only a suggestion; nothing was changed.` : ` Your usual month here is about ${money(a.usual)}, within the budget, so this month looks unusual rather than the budget being too low.`);
// what to warn about now: everything at or past the alert percentage. Needs get a gentler message, so overspending on essentials is not made to feel like a fault.
export function budgetAlerts(db, ym = thisMonth()) {
  const lim = alertPct(db);
  return budgetStatus(db, ym).filter((x) => x.pct >= lim).sort((a, b) => b.pct - a.pct).map((x) => {
    const over = isOver(x.spent, x.budget), p = Math.round(x.pct), left = x.budget - x.spent;
    const text = x.cls === 'need'
      ? (over ? `${x.label} is ${p}% of its budget. It is a need, so this is not overspending on wants.` : `${x.label} (need) is at ${p}% of its budget, ${money(left)} left.`)
      : (over ? `${x.label} (${CLASSES[x.cls].toLowerCase()}) is over budget by ${money(-left)} (${p}% used).` : `${x.label} (${CLASSES[x.cls].toLowerCase()}) is at ${p}%: ${money(left)} left of ${money(x.budget)}.`);
    const advice = over ? raiseAdvice(db, x, ym) : null;
    return { ...x, over, advice, tone: x.cls === 'need' ? 'info' : over ? 'over' : 'warn', text: text + adviceText(advice, x) };
  }).concat(ym === thisMonth() ? [needsAlert(db)].filter(Boolean) : []);
}
export function budgetBanner(db) {
  const a = budgetAlerts(db).filter((x) => x.kind === 'cat' || x.kind === 'group').slice(0, 2); if (!a.length) return '';
  const row = (x) => {
    const p = Math.round(x.pct), left = x.budget - x.spent, cls = x.cls ? CLASSES[x.cls] : '';
    const line = x.over ? `${money(-left)} over a budget of ${money(x.budget)}` : `${money(left)} left of ${money(x.budget)}`;
    return `<div class="bal ${x.tone}"><div class="bal-h"><b>${esc(x.label)}</b>${cls ? `<small>${esc(cls)}</small>` : ''}<span class="bal-pct">${p}%</span></div>
      <div class="bal-bar" style="--bal-p:${Math.min(100, p)}"><i></i></div>
      <p class="bal-t">${esc(line)}</p>${x.advice ? `<p class="bal-adv">${esc(adviceText(x.advice, x).trim())}</p>` : ''}</div>`;
  };
  return `<a class="balert" href="#/budget" data-act="nf-budget" data-g="${esc(a[0].group || '')}">${a.map(row).join('')}<span class="bal-go">Open budget ${ic('right')}</span></a>`;
}
// what you spent this month by need / want / luxury, next to what you budgeted for each
export function classSplit(db, ym = thisMonth()) {
  const cm = catMap(db), spent = { need: 0, want: 0, luxury: 0 }, bud = { need: 0, want: 0, luxury: 0 };
  for (const p of monthParts(db, ym)) if (p.kind === 'expense') spent[classOf(cm.get(p.cat))] += p.v;
  for (const x of budgetStatus(db, ym)) if (x.kind === 'cat') bud[x.cls] += x.budget;
  const total = spent.need + spent.want + spent.luxury;
  return { spent, bud, total };
}
export function classCard(db, ym) {
  const s = classSplit(db, ym); if (!s.total) return '';
  const row = (k) => `<li><span>${CLASSES[k]}s</span><b>${money(s.spent[k])} <small class="muted">${Math.round(s.spent[k] / s.total * 100)}%${s.bud[k] ? ` · budget ${money(s.bud[k])}` : ''}</small></b></li>`;
  return `<ul class="calfacts">${['need', 'want', 'luxury'].map(row).join('')}</ul><p class="hint">Needs are essentials (food at home, bills, transport, health). Wants and luxury are the ones to watch. Change a category's kind in Budget setup.</p>`;
}
// after saving an entry: say so if it just pushed something past the warning line
// an alert is new when its budget was not in the list before, or it has just got worse (near the limit -> over it); a budget that was already over is not announced again
const alertState = (x) => `${x.key}|${x.over ? 'over' : 'near'}`;
export function newAlertsSince(before, after) { const had = new Set(before.map(alertState)); return after.filter((x) => x.key && !had.has(alertState(x)) && (x.over || !before.some((y) => y.key === x.key))); }

// what each category usually costs per month: the average of the last 3 months that had any spending, and a round amount just above it
export function usualByCat(db) {
  const tot = new Map(); let months = 0;
  for (let i = 1; i <= 3; i++) { const ps = monthParts(db, shiftMonth(thisMonth(), -i)).filter((p) => p.kind === 'expense'); if (!ps.length) continue; months++; for (const p of ps) tot.set(p.cat, (tot.get(p.cat) || 0) + p.v); }
  const out = new Map(); if (months) for (const [c, v] of tot) { const u = v / months, step = u >= 10000 ? 1000 : u >= 1000 ? 100 : 10; out.set(c, { usual: u, suggest: Math.ceil(u / step) * step }); }
  return out;
}
export function openBudgetSetup() {
  const db = get(), cats = expenseCats(db), spent = new Map(), usual = usualByCat(db), recent = new Map(), pred = predictions(db, thisMonth());
  for (const [c, p] of pred) usual.set(c, { usual: usual.get(c)?.usual || p.suggest, suggest: p.suggest });   // behavior-based amounts replace the plain average
  for (const p of monthParts(db, thisMonth())) if (p.kind === 'expense') spent.set(p.cat, (spent.get(p.cat) || 0) + p.v);
  for (const [c, u] of usual) recent.set(c, u.usual);
  for (const [c, v] of spent) recent.set(c, Math.max(recent.get(c) || 0, v));   // recent spending: this month or the usual month, whichever is higher
  const gbud = new Map(db.budgets.filter((b) => !b.deleted && b.group && b.amount > 0).map((b) => [b.group, b.amount])), openG = (() => { try { return new Set(JSON.parse(localStorage.getItem('sukli-bs-open') || 'null')); } catch { return null; } })();
  const cb = new Map(db.budgets.filter((b) => !b.deleted && b.cat).map((b) => [b.cat, b]));
  const groups = new Map(); for (const c of cats) { if (!groups.has(c.group)) groups.set(c.group, []); groups.get(c.group).push(c); }
  const rowOf = (c) => { const b = cb.get(c.id), on = !!b && !b.off, cls = classOf(c);
    return `<div class="bsrow" data-cat="${c.id}"><label class="bson"><input type="checkbox" data-on ${on ? 'checked' : ''} aria-label="Budget for ${esc(c.name)}"><span>${esc(c.name)}${spent.get(c.id) ? ` <small class="muted">${money(spent.get(c.id))} this month</small>` : ''}${usual.get(c.id) ? ` <small class="muted usual">usual ${money(usual.get(c.id).usual)}/mo</small>` : ''}</span></label>
      <div class="bscls" role="group" aria-label="Kind">${Object.entries(CLASSES).map(([k, l]) => `${button({ html: `${l[0]}<span>${l.slice(1)}</span>`, kind: 'plain', cls: `${cls === k ? 'on' : ''}`, pressed: cls === k, attr: { 'data-cls': k } })}`).join('')}</div>
      <input class="bsamt" data-amt inputmode="decimal" placeholder="${usual.get(c.id) ? 'try ' + usual.get(c.id).suggest : 'Monthly ' + HOME}" data-sug="${usual.get(c.id) ? usual.get(c.id).suggest : ''}" value="${b && b.amount ? b.amount : ''}" ${on ? '' : 'disabled'} aria-label="Monthly budget for ${esc(c.name)}"></div>`; };
  const html = `<form id="bs" novalidate><div class="bsalert">${textField({ label: 'Warn me when a budget reaches (%)', name: 'alert', inputmode: 'numeric', value: alertPct(db) })}
      <p class="hint">You will see an alert on Home and the Budget tab, and a message when an entry pushes you past this line. Needs get a gentler message.</p></div>
    <p class="hint">Tick the categories to budget, choose Need / Want / Luxury (a first guess is made from the name), and type the monthly amount. The grey “try” number is a round figure just above what you usually spend.</p>
    <div class="bssum" id="bssum" aria-live="polite"></div>
    <div class="btnrow left">${button({ label: 'Expand or collapse all', kind: 'ghost', size: 'sm', attr: { 'data-allgrp': true } })}</div>
    ${usual.size ? `<div class="btnrow left">${button({ label: 'Suggest budgets from my spending', kind: 'ghost', size: 'sm', attr: { 'data-suggest': true } })}</div>` : ''}
    ${[...groups.entries()].sort((a, b) => (b[1].reduce((q, c) => q + (recent.get(c.id) || 0), 0) - a[1].reduce((q, c) => q + (recent.get(c.id) || 0), 0)) || a[0].localeCompare(b[0])).map(([g, l]) => { l.sort((a, b2) => (recent.get(b2.id) || 0) - (recent.get(a.id) || 0) || a.name.localeCompare(b2.name)); const n = l.filter((c) => cb.get(c.id) && !cb.get(c.id).off).length, open = n || l.some((c) => recent.get(c.id) > 0); return `<details class="bsgrp" data-g="${esc(g)}" ${(openG && openG.size ? openG.has(g) : open) ? 'open' : ''}><summary><b>${esc(g)}</b> <small class="muted bscount">${n ? n + ' budgeted' : l.length + (l.length === 1 ? ' category' : ' categories')}</small><small class="bssub"></small></summary><div class="bsgbud"><label>Whole group, a month<input data-gamt inputmode="decimal" placeholder="Optional ${HOME}" value="${gbud.get(g) || ''}" aria-label="Monthly budget for the whole ${esc(g)} group"></label><small class="hint bsalloc"></small></div>${l.sort((a, b) => a.name.localeCompare(b.name)).map(rowOf).join('')}</details>`; }).join('')}
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Save budget', kind: 'primary', submit: true })}</div></form>`;
  const s = sheet(html, { title: 'Budget Setup', wide: true });
  const f = s.el.querySelector('#bs');
  f.addEventListener('change', (e) => { if (e.target.matches('[data-on]')) { const r = e.target.closest('.bsrow'), a = r.querySelector('[data-amt]'); a.disabled = !e.target.checked; if (e.target.checked) a.focus(); } });
  f.addEventListener('click', (e) => { const b = e.target.closest('[data-cls]'); if (!b) return; b.parentNode.querySelectorAll('[data-cls]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
  s.el.querySelector('[data-x]').onclick = () => s.close();
  // running total of what is ticked, next to what you usually spend in all
  const usualAll = [...usual.values()].reduce((q, x) => q + x.usual, 0);
  const sumUp = () => { let n = 0, t = 0; f.querySelectorAll('.bsrow').forEach((r) => { if (r.querySelector('[data-on]').checked) { n++; t += parseFloat(String(r.querySelector('[data-amt]').value).replace(/,/g, '')) || 0; } });
    f.querySelectorAll('details.bsgrp').forEach((d) => { let k = 0, gt = 0; d.querySelectorAll('.bsrow').forEach((r) => { if (r.querySelector('[data-on]').checked) { k++; gt += parseFloat(String(r.querySelector('[data-amt]').value).replace(/,/g, '')) || 0; } });
      const ga = parseFloat(String(d.querySelector('[data-gamt]').value).replace(/,/g, '')) || 0, al = d.querySelector('.bsalloc');
      d.querySelector('.bscount').textContent = k ? k + ' budgeted' : d.querySelectorAll('.bsrow').length + ' categories'; d.querySelector('.bssub').textContent = k || ga ? money(ga || gt) : '';
      al.textContent = ga ? `Allocated ${money(gt)} of ${money(ga)} · ${gt > ga ? money(gt - ga) + ' more than the group budget' : 'unassigned ' + money(ga - gt)}` : gt ? 'No group budget: the category budgets add up to ' + money(gt) + '.' : ''; al.classList.toggle('warnline', gt > ga && ga > 0); });
    f.querySelector('#bssum').innerHTML = n ? `<b>${n}</b> ${n === 1 ? 'category' : 'categories'} budgeted, <b>${money(t)}</b> a month${usualAll ? ` <small class="muted">(you usually spend about ${money(usualAll)} a month in all)</small>` : ''}` : '<small class="muted">Nothing ticked yet.</small>'; };
  f.addEventListener('toggle', () => { try { localStorage.setItem('sukli-bs-open', JSON.stringify([...f.querySelectorAll('details.bsgrp[open]')].map((d) => d.dataset.g))); } catch { /* not remembered */ } }, true);
  f.querySelector('[data-allgrp]').onclick = () => { const all = [...f.querySelectorAll('details.bsgrp')], any = all.some((d) => d.open); all.forEach((d) => { d.open = !any; }); };
  f.addEventListener('input', sumUp); f.addEventListener('change', sumUp); sumUp();
  const sg = f.querySelector('[data-suggest]');
  if (sg) sg.onclick = () => { let n = 0; f.querySelectorAll('.bsrow').forEach((r) => { const a = r.querySelector('[data-amt]'), on = r.querySelector('[data-on]'); if (!a.dataset.sug || (on.checked && a.value)) return; on.checked = true; a.disabled = false; a.value = a.dataset.sug; n++; });
    f.querySelectorAll('details.bsgrp').forEach((d) => { if (d.querySelector('[data-on]:checked')) d.open = true; }); sumUp(); toast(n ? `Filled ${n} ${n === 1 ? 'category' : 'categories'} from your usual spending. Adjust anything, then save.` : 'Nothing new to suggest.'); };
  f.onsubmit = (e) => { e.preventDefault();
    const pct = Math.round(Number(String(f.alert.value).replace(/[^\d.]/g, '')) || 80);
    const rows = [...f.querySelectorAll('.bsrow')].map((r) => ({ id: r.dataset.cat, on: r.querySelector('[data-on]').checked, amt: parseFloat(String(r.querySelector('[data-amt]').value).replace(/,/g, '')) || 0, cls: (r.querySelector('[data-cls].on') || {}).dataset?.cls }));
    const gr = [...f.querySelectorAll('details.bsgrp')].map((d) => ({ g: d.dataset.g, amt: parseFloat(String(d.querySelector('[data-gamt]').value).replace(/,/g, '')) || 0 }));
    let n = 0;
    commit((d) => { for (const x of gr) { const gb = d.budgets.find((b) => !b.deleted && b.group === x.g); if (x.amt > 0) { if (gb) { gb.amount = x.amt; stamp(gb); } else d.budgets.push(stamp({ id: uid(), group: x.g, amount: x.amt })); } else if (gb) softDelete(gb); }
      d.settings.budgetAlertPct = Math.min(150, Math.max(1, pct));
      for (const r of rows) { const c = d.categories.find((x) => x.id === r.id); if (c && r.cls && c.need !== r.cls && !(r.cls === guessClass(c) && !c.need)) { c.need = r.cls; stamp(c); }
        const b = d.budgets.find((x) => !x.deleted && x.cat === r.id);
        if (r.on && r.amt > 0) { n++; if (b) { b.amount = r.amt; delete b.off; stamp(b); } else d.budgets.push(stamp({ id: uid(), cat: r.id, amount: r.amt })); }
        else if (b) softDelete(b); } });
    s.close(); toast(n ? `Budget saved for ${n} ${n === 1 ? 'category' : 'categories'}. Warning at ${pct}%.` : 'Budget saved. No categories are ticked.'); };
}
ACT['budget-setup'] = () => openBudgetSetup();
