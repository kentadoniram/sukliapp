// The extra windows: menu drawer, Calendar, Budget (donut), Cash flow, Categories, and the detail sheets.
import './xferview.js';
import { button, selectField, card as uiCard } from './components.js';
import { sum } from './basics.js';
import { look } from './appearance.js';
import { catIcon } from './caticons.js';
import { commitQuiet, softDelete, scopeIds, scopeOptionsHtml, withScope, appMode } from './core.js';
import { undoMenuHtml } from './undoui.js';
import {
  get, commit, stamp, fmt, compact, BASE, HOME, monthParts, dayTotals, daysInMonth, shiftMonth, thisMonth, monthLabel, dayLabel, nowStamp,
  reviewCount, catMap, accountMap, groupColor, groupLetter, sortedTxs,
} from './core.js';
import { pace, totals, trend, baselineMonths } from './insights.js';
import { tabIds, ui, hdr, backHdr, monthNav, strip, money, row, gbar, coll, trendChart, budgetOf, pieLabels } from './screens.js';
import { openEntry, openCategoryForm } from './entry.js';
import { cfMode, cfPicker, cfBody } from './cashperiod.js';
import { forecastNext, behaviorNotes, detectRecurring, nextLog, accuracy, safeToSpend, monthlySeries } from './finance.js';
import { reminderBanner } from './accpage.js';
import { alertPct, budgetAlerts, budgetStatus, classCard, isOver, raiseAdvice } from './budgetsetup.js';
import { needsCard } from './dailyneeds.js';
import { manageCard, suggestCard } from './budgetcards.js';
import { ACT, sheet, ic, esc, confirmDialog, promptDialog, pushOverlay, toast } from './ui.js';

import { bgStyle, leftStyle, wStyle } from './dyn.js';
const R = (n) => fmt(n, HOME, { round: true });
const render = () => window.dispatchEvent(new Event('sukli-render'));
const monthStat = (db, ym) => { const i = totals(db, ym, 'income').total, o = totals(db, ym).total; return { income: i, spent: o }; };

// =====================================================================
// Menu drawer (burger)
// =====================================================================
let drawerOpen = null;
const barOpen = () => { try { return localStorage.getItem('sukli-menu-bar') === '1'; } catch { return false; } };
const scanOpen = () => { try { return localStorage.getItem('sukli-menu-scan') === '1'; } catch { return false; } };
const catOpen = () => { try { return localStorage.getItem('sukli-menu-cats') === '1'; } catch { return false; } };
ACT.menu = () => {
  if (drawerOpen) { drawerOpen(); return; }
  const n = reviewCount(get()), simple = appMode(get()) === 'simple';
  const here = location.hash.replace(/^#\/?/, '') || 'home';
  const item = (h, label, icon, badge) => `<li><a href="#/${h}" class="${here === h || (h === 'home' && !location.hash) ? 'on' : ''}">${ic(icon)}<span>${label}</span>${badge ? `<em class="pill">${badge}</em>` : ''}</a></li>`;
  const wrap = document.createElement('div');
  wrap.className = 'drawer-scrim';
  wrap.innerHTML = `<nav class="drawer" aria-label="Menu"><div class="drawer-head"><b>Sukli</b>${button({ html: `${ic('x')}`, kind: 'plain', cls: 'iconbtn', aria: 'Close menu', attr: { 'data-x': true } })}</div>
    <div class="dscan"><a href="#" class="dscanbtn" data-act="scan-menu">Scan</a></div>
    ${(() => {
      const adv = (...ids) => ids.filter((h) => !simple || !['invest', 'cashflow', 'outlook', 'analytics', 'spend', 'trips'].includes(h));
      // Home, Entries, Calendar and Accounts are in the bottom bar already: left out here unless Settings > Tabs says otherwise
      const bar = tabIds(get()), inMenu = ([h]) => !['home', 'ledger', 'calendar', 'accounts'].includes(h) || !bar.includes(h) || !!(get().settings || {}).menuDupes;
      const nav = (ids) => ids.map(([h, l, i, b]) => item(h, l, i, b)).join('');
      const act = (a2, l, i) => `<li><a href="#" data-act="${a2}">${ic(i)}<span>${l}</span></a></li>`;
      const groups = [
        nav([['home', 'Home', 'home'], ['ledger', 'Entries', 'list'], ['calendar', 'Calendar', 'calendar'], ...(look().design === 'legacy' ? [['review', 'Review', 'check', n]] : [])].filter(inMenu)),
        nav([['accounts', 'Accounts', 'wallet']].filter(inMenu).concat([ ['budget', 'Budget', 'pie'], ['savings', 'Savings', 'goal'], ...(simple ? [] : [['cashflow', 'Cash Flow', 'flow'], ['spend', 'Spending by Group', 'pie']])])),
        nav([...(simple ? [] : [['invest', 'Investments', 'spark']]), ['debts', 'Debts', 'calc'], ['owed', 'Owed to You', 'wallet'], ['reimburse', 'Reimbursement', 'wallet']]) + (simple ? '' : act('loan-plan', 'Loan Planner', 'calc') + act('loan-wizard', 'Loan Setup', 'calc')),
        ...(simple ? [] : [nav([['outlook', 'Outlook', 'spark'], ['analytics', 'Analytics', 'chart'], ['trips', 'Trips and Events', 'calendar']])]),
      ];
      return groups.map((g) => `<ul class="dgrp">${g}</ul>`).join('');
    })()}
    ${button({ html: `<span>Categories</span>${ic('down', 'chev')}`, kind: 'plain', cls: 'dhead', attr: { 'data-dtoggle': true, 'aria-expanded': catOpen() } })}
    <ul class="dsub" ${catOpen() ? '' : 'hidden'}>${item('categories?k=expense', 'Expense categories', 'tag')}${item('categories?k=income', 'Income categories', 'tag')}</ul>
    ${undoMenuHtml()}<ul class="last">${item('bin', 'Recycle Bin and Undo History', 'trash')}${item('settings', 'Settings', 'gear')}${simple ? `<li><a href="#" data-act="set-mode" data-v="advanced">${ic('gear')}<span>Show all options (Advanced)</span></a></li>` : ''}</ul></nav>`;
  document.body.appendChild(wrap);
  document.body.classList.add('noscroll');
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const ov = pushOverlay(() => { wrap.remove(); document.body.classList.remove('noscroll'); document.removeEventListener('keydown', onKey); drawerOpen = null; });
  const close = () => ov.close();
  drawerOpen = close;
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-dtoggle]');
    if (tg) { const ul = tg.nextElementSibling, open = ul.hidden; ul.hidden = !open; tg.setAttribute('aria-expanded', open); try { localStorage.setItem(tg.dataset.key || 'sukli-menu-cats', open ? '1' : '0'); } catch { /* blocked */ } return; }
    if (e.target === wrap || e.target.closest('[data-x]') || e.target.closest('a, [data-act]')) close(); });
  const first = wrap.querySelector('a'); if (first && matchMedia('(pointer:fine)').matches) first.focus();
};

// =====================================================================
// Detail sheets: cash inflow / outflow / net income, and one month
// =====================================================================
ACT.flow = (el) => openFlowDetail(el.dataset.k, ui.month, false);
ACT.mon = (el) => openFlowDetail('net', el.dataset.m, true);

function groupRows(db, ym, kind, limit = 12) {
  const t = totals(db, ym, kind);
  const rows = [...t.by.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  const max = rows.length ? rows[0][1] : 1;
  return rows.length ? rows.map(([g, v]) => gbar(db, g, v, max, kind, t.total).replace(/data-act="grp"/g, `data-act="grp" data-m="${ym}"`)).join('') : '<p class="empty">Nothing here.</p>';
}

function openFlowDetail(kind, ym, withGo) {
  const db = get();
  const title = { inflow: 'Cash inflow', outflow: 'Cash outflow', net: 'Net income' }[kind];
  const s = sheet('<div id="fd"></div>', { title: `${title} · ${monthLabel(ym)}`, wide: true });
  const root = s.el.querySelector('#fd');
  const cur = monthStat(db, ym), prev = monthStat(db, shiftMonth(ym, -1));
  const net = cur.income - cur.spent, prevNet = prev.income - prev.spent;
  const delta = (a, b, goodUp) => (b !== 0 ? `<small class="${(a >= b) === goodUp ? 'in' : 'neg'}">${a >= b ? '+' : '−'}${Math.round(Math.abs(a - b) / Math.abs(b) * 100)}%</small>` : '');
  if (kind === 'inflow' || kind === 'outflow') {
    const isIn = kind === 'inflow', v = isIn ? cur.income : cur.spent, pv = isIn ? prev.income : prev.spent;
    const bm = baselineMonths(db, ym, 3);
    const usual = bm.length ? sum(bm.map((m) => totals(db, m, isIn ? 'income' : 'expense').total)) / bm.length : 0;
    root.innerHTML = `<div class="gdhead"><b class="big ${isIn ? 'in' : ''}">${money(v)}</b></div>
      <div class="facts"><div><span>Last month</span><b>${money(pv)}</b>${delta(v, pv, isIn)}</div>
        <div><span>Usual (${bm.length} mo avg)</span><b>${bm.length ? money(usual) : '—'}</b>${bm.length ? delta(v, usual, isIn) : ''}</div>
        <div><span>Per day</span><b>${money(v / (pace(db, ym).day || 1))}</b></div></div>
      <h3>${isIn ? 'Where it came from' : 'Where it went'}</h3>${groupRows(db, ym, isIn ? 'income' : 'expense')}
      <p class="hint tap">Tap a group to see what is in it.</p>`;
  } else {
    const rate = cur.income > 0 ? Math.round(net / cur.income * 100) : null;
    const bm = baselineMonths(db, ym, 3);
    const usualNet = bm.length ? sum(bm.map((m) => { const x = monthStat(db, m); return x.income - x.spent; })) / bm.length : null;
    const tr = trend(db, ym, 6);
    root.innerHTML = `<div class="gdhead"><b class="big ${net < 0 ? 'neg' : 'in'}">${money(net)}</b>
      <span class="muted">${money(cur.income)} came in − ${money(cur.spent)} went out</span></div>
      <div class="facts"><div><span>Kept</span><b>${rate === null ? '—' : rate + '%'}</b><small class="muted">of inflow</small></div>
        <div><span>Last month</span><b>${money(prevNet)}</b>${delta(net, prevNet, true)}</div>
        <div><span>Usual (${bm.length} mo)</span><b>${usualNet === null ? '—' : money(usualNet)}</b></div></div>
      ${netChart(tr, ym, false)}
      <h3>Cash Inflow</h3>${groupRows(db, ym, 'income', 6)}
      <h3>Cash Outflow</h3>${groupRows(db, ym, 'expense', 6)}
      ${withGo ? `<div class="btnrow">${button({ label: 'Open this month', kind: 'primary', attr: { 'data-go': true } })}</div>` : ''}`;
    const go = root.querySelector('[data-go]');
    if (go) go.onclick = () => { ui.month = ym; s.close(); location.hash = '#/home'; render(); };
  }
}

// bars above/below a zero line: green when money was kept, red when more went out than came in
function netChart(list, sel, click = true) {
  const n = list.length, W = 320, H = 140, bw = W / n, mid = 62;
  const nets = list.map((x) => x.income - x.spent);
  const top = Math.max(1, ...nets.map(Math.abs));
  const bars = list.map((x, i) => {
    const v = nets[i], h = Math.abs(v) / top * (mid - 8);
    const lab = new Date(+x.m.slice(0, 4), +x.m.slice(5) - 1, 1).toLocaleDateString('en-US', { month: 'short' });
    return `<g data-tip="${esc(`${monthLabel(x.m)}: net ${money(v)}`)}" ${click ? `data-act="mon" data-m="${x.m}" role="button" tabindex="0" aria-label="${monthLabel(x.m)} details" class="hit"` : ''}><title>${esc(`${monthLabel(x.m)}: net ${money(v)}`)}</title>
      <rect x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent"/>
      <rect x="${i * bw + 5}" y="${v >= 0 ? mid - h : mid}" width="${bw - 10}" height="${Math.max(h, 1)}" rx="2" fill="${v >= 0 ? 'var(--in)' : 'var(--bad)'}" opacity="${x.m === sel ? 1 : .55}"/>
      <text x="${i * bw + bw / 2}" y="${H - 4}" text-anchor="middle" class="axis">${n > 8 ? lab.slice(0, 1) : lab}</text></g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net income by month"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="var(--rule)"/>${bars}</svg>`;
}

// =====================================================================
// Cash flow window
// =====================================================================
export function cashflow(db) {
  const ym = ui.month;
  const st = { income: 0, spent: 0 };
  Object.assign(st, monthStat(db, ym));
  const net = st.income - st.spent;
  const dt = dayTotals(db, ym);
  const moved = sum([...dt.values()].map((x) => x.tr));
  const p = pace(db, ym);
  const tr = trend(db, ym, 12);
  const rate = st.income > 0 ? Math.round(net / st.income * 100) : null;
  // per account, in base currency
  const acc = new Map(), am = accountMap(db);
  for (const q of monthParts(db, ym)) { const x = acc.get(q.t.acct) || { i: 0, o: 0 }; if (q.kind === 'income') x.i += q.v; else x.o += q.v; acc.set(q.t.acct, x); }
  const accRows = [...acc.entries()].map(([id, x]) => ({ id, name: (am.get(id) || { name: '?' }).name, ...x })).sort((a, b) => (b.i + b.o) - (a.i + a.o));
  if (cfMode() !== 'month') return `${monthNav('Cash Flow')}${cfPicker()}${cfBody(db)}`;   // quarter, year or custom range
  return `${monthNav()}${cfPicker()}${strip({ income: st.income, spent: st.spent })}
    <section><div class="facts four2">
      <div><span>Kept</span><b>${rate === null ? '—' : rate + '%'}</b></div>
      <div><span>Net per day</span><b>${R(net / (p.day || 1))}</b></div>
      <div><span>Moved between accounts</span><b>${R(moved)}</b></div></div></section>
    ${coll('c-net', 'Net Income by Month', `${netChart(tr, ym)}<p class="legend"><i class="k inc"></i>Kept <i class="k neg"></i>Overspent · tap a month</p>`)}
    ${coll('c-in', 'Biggest Cash Inflows', groupRows(db, ym, 'income', 5))}
    ${coll('c-out', 'Biggest Cash Outflows', groupRows(db, ym, 'expense', 5))}
    ${coll('c-acc', 'By Account', accRows.length ? `<div class="rows plain">${accRows.map((r) => `${button({ html: `<span class="rmain"><strong>${esc(r.name)}</strong><small><span class="in">+${money(r.i)}</span> · <span class="neg">−${money(r.o)}</span></small></span>
      <span class="ramt"><b class="${r.i - r.o < 0 ? 'neg' : 'in'}">${money(r.i - r.o)}</b></span>`, kind: 'plain', cls: 'row acctflow', act: 'acct-flow', attr: { 'data-id': r.id } })}`).join('')}</div><p class="hint">Entries in each account, valued in ${BASE}. Tap one to see them.</p>` : '<p class="empty">No entries this month.</p>')}`;
}
ACT['acct-flow'] = (el) => { ui.acct = el.dataset.id; ui.filter = 'all'; ui.q = ''; ui.limit = 120; location.hash = '#/ledger'; render(); };

// =====================================================================
// Calendar: tap a day for the details, colour coded
// =====================================================================
export function calendar(db) {
  const ym = ui.month, [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay(), dim = daysInMonth(ym);
  const dt = dayTotals(db, ym), today = nowStamp().slice(0, 10), isNow = ym === today.slice(0, 7), upto = isNow ? +today.slice(8, 10) : (ym < today.slice(0, 7) ? dim : 0);
  const maxOut = Math.max(0, ...[...dt.values()].map((x) => x.out));
  let cells = '<i class="cal-b"></i>'.repeat(first), tOut = 0, tIn = 0, tTr = 0, busy = null, quiet = 0, active = 0;
  const weeks = []; let wk = { from: 1, out: 0 };
  for (let d = 1; d <= dim; d++) {
    const x = dt.get(d) || { out: 0, inc: 0, tr: 0 };
    tOut += x.out; tIn += x.inc; tTr += x.tr; wk.out += x.out;
    if (x.out > 0) { active++; if (!busy || x.out > busy.out) busy = { d, out: x.out }; } else if (d <= upto) quiet++;
    if ((first + d) % 7 === 0 || d === dim) { weeks.push({ ...wk, to: d }); wk = { from: d + 1, out: 0 }; }
    const date = `${ym}-${String(d).padStart(2, '0')}`, heat = maxOut && x.out ? Math.max(0.1, Math.min(0.55, (x.out / maxOut) * 0.55)) : 0;
    const cls = [date === today ? 'today' : '', x.out ? 'o' : '', x.inc ? 'g' : '', x.tr ? 'b' : '', d > upto && upto ? 'later' : ''].join(' ');
    cells += `${button({ kind: 'plain', cls: `cal-d ${cls}`, act: 'day', aria: dayLabel(date), attr: { 'data-d': date, ...(heat ? { style: `--heat:${heat.toFixed(2)}` } : {}) }, html: `<span class="n">${d}</span>
      ${x.out ? `<i class="o">−${compact(x.out, '')}</i>` : ''}${x.inc ? `<i class="g">+${compact(x.inc, '')}</i>` : ''}${x.tr ? `<i class="b">⇄${compact(x.tr, '')}</i>` : ''}` })}`;
  }
  const maxW = Math.max(1, ...weeks.map((w) => w.out)), per = upto ? tOut / upto : 0, entries = db.txs.filter((t) => !t.deleted && t.date.startsWith(ym)).length;
  const st = monthStat(db, ym);
  const t1 = look().design !== 'legacy', net = st.income - st.spent;
  const legend = '<p class="legend cal-l"><i class="k o"></i>Cash Outflow (darker = more) <i class="k g"></i>Cash Inflow <i class="k b"></i>Transfer</p>';
  const t1card = `<section class="t1-card calsum" aria-label="Month totals">
      ${button({ html: `<span>Cash Inflow</span><b class="in">${R(st.income)}</b>`, kind: 'plain', act: 'flow', attr: { 'data-k': 'inflow' } })}
      ${button({ html: `<span>Cash Outflow</span><b>${R(st.spent)}</b>`, kind: 'plain', act: 'flow', attr: { 'data-k': 'outflow' } })}
      ${button({ html: `<span>Net Income</span><b class="${net < 0 ? 'neg' : ''}">${R(net)}</b>`, kind: 'plain', act: 'flow', attr: { 'data-k': 'net' } })}
      ${button({ html: `<span>Transfer</span><b class="cb">${R(tTr)}</b>`, kind: 'plain', act: 'xfer-month', aria: 'Transfers this month', attr: { 'data-m': ym } })}</section>${legend}`;
  const invBtn = `<div class="btnrow left calnav">${button({ html: '<span>Investment</span><span aria-hidden="true">›</span>', kind: 'plain', cls: 'navjump nj-home iv-home', act: 'cal-inv', aria: 'Open the Investments calendar for this month', attr: { 'data-m': ym } })}</div>`;
  return `${monthNav()}
    ${invBtn}
    ${t1 ? t1card : strip(st)}
    <section class="calwrap"><div class="cal-h">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal">${cells}</div>
      ${t1 ? '' : '<p class="legend cal-l"><i class="k o"></i>Cash outflow (darker = more) <i class="k g"></i>Cash inflow <i class="k b"></i>Transfer</p>'}
      ${isNow ? '' : `<div class="btnrow left">${button({ label: 'Go to this month', kind: 'ghost', size: 'sm', act: 'cal-today' })}</div>`}</section>
    ${t1 ? '' : `<section class="facts three"><div><span>Cash outflow</span><b class="cr">${R(tOut)}</b></div><div><span>Cash inflow</span><b class="cg">${R(tIn)}</b></div><div><span>Transfers</span><b class="cb">${R(tTr)}</b></div></section>`}
    <section><h2>This Month by Day</h2>
      <ul class="calfacts">
        <li><span>Average per day${isNow ? ' so far' : ''}</span><b>${upto ? R(per) : '—'}</b></li>
        <li><span>Busiest day</span><b>${busy ? `${button({ html: `${dayLabel(`${ym}-${String(busy.d).padStart(2, '0')}`)}`, kind: 'link', act: 'day', attr: { 'data-d': `${ym}-${String(busy.d).padStart(2, '0')}` } })} · ${R(busy.out)}` : '—'}</b></li>
        <li><span>Days you spent nothing</span><b>${upto ? `${quiet} of ${upto}` : '—'}</b></li>
        <li><span>Entries this month</span><b>${entries}</b></li></ul>
      <h3 class="subh">Spending by Week</h3>
      <div class="wkbars">${weeks.map((w) => `<div class="wk"><span>${w.from}–${w.to}</span><i${wStyle(Math.max(w.out ? 3 : 0, (w.out / maxW) * 100).toFixed(0))}></i><b>${w.out ? R(w.out) : '—'}</b></div>`).join('')}</div></section>
    <p class="hint">Tap a day to see its entries or add one. Amounts are in ${HOME}, shortened (12k = 12,000).</p>`;
}
ACT['cal-today'] = () => { ui.month = thisMonth(); render(); };
ACT.day = (el) => openDay(el.dataset.d);

function openDay(date) {
  const db = get(), ym = date.slice(0, 7), dayN = +date.slice(8, 10);
  const x = dayTotals(db, ym).get(dayN) || { out: 0, inc: 0, tr: 0 };
  const accts = accountMap(db), cats = catMap(db);
  const list = sortedTxs(db).filter((t) => t.date.startsWith(date));
  const s = sheet(`<div class="facts three"><div><span>Cash outflow</span><b class="cr">${money(x.out)}</b></div><div><span>Cash inflow</span><b class="cg">${money(x.inc)}</b></div><div><span>Transfers</span><b class="cb">${money(x.tr)}</b></div></div>
    <div class="gdhead"><span class="muted">Net ${money(x.inc - x.out)} · ${list.length} ${list.length === 1 ? 'entry' : 'entries'}</span></div>
    <div class="rows">${list.map((t) => row(t, accts, cats)).join('') || '<p class="empty">Nothing recorded on this day.</p>'}</div>
    <div class="btnrow">${button({ label: '+ Add an entry on this day', kind: 'primary', attr: { 'data-add': true } })}</div>`, { title: dayLabel(date), wide: true });
  s.el.addEventListener('click', (e) => { if (e.target.closest('[data-act=edit]')) s.close(); });
  s.el.querySelector('[data-add]').onclick = () => { s.close(); openEntry({ preset: { date: date === nowStamp().slice(0, 10) ? nowStamp() : `${date} 12:00:00` } }); };
}

// =====================================================================
// Budget: interactive donut, percentages, expandable rows, warnings
// =====================================================================
// tapping a slice or a warning only changes the highlight, the centre text and the open row: nothing is redrawn, so nothing can flicker
// "View budget" from an alert or the bell: open the Budget page on the group that holds the category, ready to read
ACT['nf-budget'] = (el) => {
  ui.pieBy = 'group'; ui.pie = el.dataset.g || ''; ui.month = thisMonth();
  if (location.hash === '#/budget') render(); else location.hash = '#/budget';
  setTimeout(() => { const d = ui.pie && document.querySelector(`details.pierow[data-k="${CSS.escape(ui.pie)}"]`); if (d) { d.open = true; d.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 300);
};
/* draw the chosen slice (or none) on the budget pie */
function paintPie(svg) {
  const sl = [...svg.querySelectorAll('.slice[data-k]')], sel = sl.find((c) => c.dataset.k === ui.pie);
  sl.forEach((c) => { c.classList.toggle('sel', c === sel); c.classList.toggle('dim', !!sel && c !== sel); c.setAttribute('stroke-width', c === sel ? 34 : 28); });
  const tx = svg.querySelectorAll('text.dl, text.dv');
  if (tx.length === 3) { tx[0].textContent = sel ? sel.dataset.label : svg.dataset.l0; tx[1].textContent = sel ? sel.dataset.val : svg.dataset.v0; tx[2].textContent = sel ? sel.dataset.pct + '% of outflow' : svg.dataset.m0; }
  return sel;
}
/* a slice (or warning) opens a short window at the bottom: the pie stays where it is, with the slice marked */
ACT.slice = (el) => {
  ui.pie = el.dataset.k;
  const svg = document.querySelector('svg.donut:not(.sm)');
  if (!svg) { render(); return; }
  const sel = paintPie(svg), row = document.querySelector(`details.pierow[data-k="${CSS.escape(ui.pie)}"]`);
  if (!sel || !row) return;
  const box = svg.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight * 0.55) window.scrollBy(0, box.top - 60);   // only when the window would cover the pie (or a warning far above it was tapped)
  const s = sheet(`<p class="hint">${esc(sel.dataset.val)} · ${esc(sel.dataset.pct)}% of outflow</p>${row.querySelector('.pbody').innerHTML}`, { title: sel.dataset.label, cls: 'peek', onClose: () => { ui.pie = ''; if (svg.isConnected) paintPie(svg); } });
  s.el.addEventListener('click', (e) => { const act = e.target.closest('[data-act]'); if (act && act.dataset.act !== 'grp') s.close(); });   // changing the budget redraws the page, so this window goes first
};
document.addEventListener('change', (e) => { const el = e.target.closest && e.target.closest('select[data-bscope]'); if (el) { ui.bscope = el.value; render(); } });
// switching By group / By category redraws only the pie block, not the whole screen (no flicker, the scroll position and open cards stay)
ACT.pieby = (el) => {
  ui.pieBy = el.dataset.v; ui.pie = '';
  const cur = document.getElementById('bpie'); if (!cur) { render(); return; }
  const next = new DOMParser().parseFromString(`<body>${budget(get())}</body>`, 'text/html').getElementById('bpie');
  if (!next) { render(); return; }
  cur.innerHTML = next.innerHTML;
};

// Budget can be limited to one platform, wallet or account (platform › wallet › asset)
export function budget(db) {
  const ids = scopeIds(db, ui.bscope || '');
  return withScope(ids, () => budgetInner(db)).replace('<!--scope-->', selectField({ label: 'Spending from', cls: 'bscope', aria: 'Platform, wallet or account', attr: { 'data-bscope': true }, optionsHtml: scopeOptionsHtml(db, ui.bscope || '', esc) }));
}
// category budgets inside a group: each with its status, and, when passed, a suggestion based on what that category usually costs (never changed automatically)
function catBudgetLines(db, ym, group) {
  const rows = budgetStatus(db, ym).filter((c) => c.kind === 'cat' && c.group === group); if (!rows.length) return '';
  return `<div class="catbud">${rows.map((c) => { const ov = isOver(c.spent, c.budget), adv = ov ? raiseAdvice(db, c, ym) : null;
    return `<div class="cbrow"><div class="cbtop"><span>${esc(c.label)}</span><em class="bchip ${ov ? 'over' : c.pct >= 100 ? 'warn' : c.pct >= alertPct(db) ? 'warn' : 'ok'}">${ov ? 'Over' : c.pct >= 100 ? 'At limit' : Math.round(c.pct) + '%'}</em></div>
      <small>${money(c.spent)} of ${money(c.budget)}${ov ? ` · ${money(c.spent - c.budget)} over` : ` · ${money(c.budget - c.spent)} left`}</small>
      ${adv ? `<p class="hint cbadv">${adv.raise ? `Suggestion: you usually spend about ${money(adv.usual)} a month here (last ${adv.months} month${adv.months === 1 ? '' : 's'}). A budget of ${money(adv.suggest)} would fit.` : `Your usual month here (${money(adv.usual)}) is within the budget, so this month looks unusual.`} Nothing was changed.</p>` : ''}</div>`; }).join('')}
    <div class="btnrow left">${button({ label: 'Change category budgets', kind: 'ghost', size: 'sm', act: 'budget-setup' })}</div></div>`;
}
function budgetInner(db) {
  const ym = ui.month, cats = catMap(db);
  const by = ui.pieBy || 'group';
  const out = totals(db, ym), total = out.total;
  const p = pace(db, ym);
  const budgets = db.budgets.filter((b) => !b.deleted && b.amount > 0 && b.group);   // group budgets; category budgets are checked by Budget setup
  const lim = alertPct(db) / 100;
  // warnings
  const warns = [];
  for (const b of budgets) {
    const v = out.by.get(b.group) || 0, r = v / b.amount;
    if (isOver(v, b.amount)) warns.push({ tone: 'over', g: b.group, text: `${b.group}: over budget by ${R(v - b.amount)} (${Math.round(r * 100)}% used).` });
    else if (r >= lim) warns.push({ tone: 'warn', g: b.group, text: `${b.group}: ${Math.round(r * 100)}% of the budget used, ${R(b.amount - v)} left.` });
    else if (p.live && p.day >= 5 && v / p.day * p.dim > b.amount) {
      const hit = Math.ceil(b.amount / (v / p.day));
      warns.push({ tone: 'warn', g: b.group, text: `${b.group}: at this pace the budget runs out around day ${hit}.` });
    }
  }
  for (const a of budgetAlerts(db, ym).filter((x) => x.kind === 'cat')) warns.push({ tone: a.tone === 'info' ? 'warn' : a.tone, g: a.group, text: a.text });
  // slices
  let slices;
  if (by === 'category') {
    const m = new Map();
    for (const q of monthParts(db, ym)) if (q.kind === 'expense') m.set(q.cat || 'none', (m.get(q.cat || 'none') || 0) + q.v);
    const all = [...m.entries()].map(([id, v]) => { const c = cats.get(id); return { key: id, label: c ? c.name : 'No category', v, color: c ? c.group : 'Uncategorized' }; }).sort((a, b) => b.v - a.v);
    slices = all.slice(0, 9);
    const rest = sum(all.slice(9).map((x) => x.v));
    if (rest > 0) slices.push({ key: '_other', label: 'Everything else', v: rest, color: 'Others' });
  } else {
    slices = [...out.by.entries()].sort((a, b) => b[1] - a[1]).map(([g, v]) => ({ key: g, label: g, v, color: g }));
  }
  const sel = slices.find((x) => x.key === ui.pie);
  const C = 2 * Math.PI * 64;
  let acc = 0;
  const arcs = slices.map((x) => {
    const len = total ? x.v / total * C : 0, d = Math.max(0, len - 1.6);
    const el = `<circle data-tip="${esc(`${x.label}: ${money(x.v)} (${total ? Math.round(x.v / total * 100) : 0}%)`)}" class="slice ${sel ? (sel === x ? 'sel' : 'dim') : ''}" cx="90" cy="90" r="64" fill="none" stroke="${groupColor(x.color)}" stroke-width="${sel === x ? 34 : 28}" stroke-dasharray="${d} ${C - d}" stroke-dashoffset="${-acc}" transform="rotate(-90 90 90)" data-act="slice" data-k="${esc(x.key)}" data-label="${esc(x.label)}" data-val="${esc(money(x.v))}" data-pct="${total ? Math.round(x.v / total * 100) : 0}" role="button" tabindex="0" aria-label="${esc(x.label)} ${total ? Math.round(x.v / total * 100) : 0}%"><title>${esc(x.label)}: ${money(x.v)}</title></circle>`;
    acc += len; return el;
  }).join('');
  const pcts = total ? pieLabels(slices.map((x) => x.v / total), { cx: 90, cy: 90, r: 64, hw: 17 }) : '';
  const donut = total
    ? `<svg class="donut" viewBox="-30 -10 240 200" role="img" aria-label="Spending split" data-l0="Cash outflow" data-v0="${esc(money(total))}" data-m0="${esc(monthLabel(ym).split(' ')[0])}">${arcs}${pcts}
        <text x="90" y="84" text-anchor="middle" class="dl">${esc(sel ? sel.label : 'Cash outflow')}</text>
        <text x="90" y="104" text-anchor="middle" class="dv">${sel ? money(sel.v) : money(total)}</text>
        <text x="90" y="121" text-anchor="middle" class="dl">${sel ? Math.round(sel.v / total * 100) + '% of outflow' : monthLabel(ym).split(' ')[0]}</text></svg>`
    : '<p class="empty">Nothing spent in this month yet.</p>';
  // rows
  const rowFor = (x) => {
    const pct = total ? Math.round(x.v / total * 100) : 0;
    const open = ui.pie === x.key ? 'open' : '';
    let chip = '', inner = '';
    if (by === 'group') {
      const b = budgetOf(db, x.key), r = b ? x.v / b : 0;
      const ov = b && isOver(x.v, b);
      chip = b ? `<em class="bchip ${ov ? 'over' : r >= 0.8 ? 'warn' : 'ok'}">${ov ? 'Over' : r >= 1 ? 'At limit' : r >= 0.8 ? 'Close' : 'On track'}</em>` : '';
      const subs = [...monthParts(db, ym).filter((q) => q.kind === 'expense' && q.group === x.key).reduce((m, q) => m.set(q.cat || 'none', (m.get(q.cat || 'none') || 0) + q.v), new Map()).entries()].sort((a, b2) => b2[1] - a[1]);
      inner = `${b ? `<div class="bprog"><div class="track"><div class="fill ${ov ? 'over' : r >= 0.8 ? 'warn' : ''}"${wStyle(Math.min(100, r * 100))}></div></div>
          <small>${money(x.v)} of ${money(b)} · ${Math.round(r * 100)}% used · ${ov ? money(x.v - b) + ' over' : money(b - x.v) + ' left'}</small></div>` : '<p class="hint">No budget for this group yet.</p>'}
        ${catBudgetLines(db, ym, x.key)}
        <ul class="catlist">${subs.map(([id, v]) => `<li><span>${esc((cats.get(id) || { name: 'No category' }).name)} <small class="pct">${x.v ? Math.round(v / x.v * 100) : 0}%</small></span><b>${money(v)}</b></li>`).join('')}</ul>
        <div class="btnrow left">${button({ label: 'See entries', kind: 'ghost', size: 'sm', act: 'grp', attr: { 'data-g': x.key, 'data-k': 'expense' } })}
          ${button({ html: `${b ? 'Change budget' : 'Set a monthly budget'}`, kind: 'ghost', size: 'sm', act: 'budget', attr: { 'data-g': x.key } })}${b ? `${button({ label: 'Remove', kind: 'ghost', size: 'sm', act: 'budget-clear', attr: { 'data-g': x.key } })}` : ''}</div>`;
    } else {
      inner = `<p class="hint">${pct}% of everything spent this month.</p>`;
    }
    return `<details class="pierow" data-k="${esc(x.key)}" ${open}><summary><i class="dot2"${bgStyle(groupColor(x.color))}></i><span class="pl">${esc(x.label)}</span>${chip}<span class="pp">${pct}%</span><b>${money(x.v)}</b>${ic('down', 'chev')}</summary><div class="pbody">${inner}</div></details>`;
  };
  return `${monthNav()}<!--scope-->
    ${warns.length ? `<section class="bwarn">${warns.map((w) => `${button({ html: `${ic('check')}<span>${esc(w.text)}</span>`, kind: 'plain', cls: `warnrow ${w.tone}`, act: 'slice', attr: { 'data-k': w.g } })}`).join('')}</section>` : ''}
    ${manageCard(db, ym)}
    ${suggestCard(db, ym)}
    ${needsCard(db, ym) ? coll('b-needs', 'Daily Needs Outlook', needsCard(db, ym)) : ''}
    ${coll('b-class', 'Needs, Wants and Luxury', classCard(db, ym) || '<p class="hint">Nothing spent in this month yet.</p>')}
    <div id="bpie"><section class="seg-wrap"><div class="segm" role="group" aria-label="Split by">${[['group', 'By group'], ['category', 'By category']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${by === v ? 'on' : ''}`, act: 'pieby', pressed: by === v, attr: { 'data-v': v } })}`).join('')}</div>
      ${donut}${total ? '<p class="hint center">Tap a slice or a row for the detail.</p>' : ''}</section>
    <section>${slices.map(rowFor).join('')}</section></div>`;
}

// =====================================================================
// Categories page (add / edit / delete), reached from the menu
// =====================================================================
export function categories(db) {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const kind = q.get('k') === 'income' ? 'income' : 'expense';
  ui.catKind = kind;
  const used = new Map();
  for (const t of db.txs) if (!t.deleted) { used.set(t.cat, (used.get(t.cat) || 0) + 1); for (const i of t.items || []) if (i.cat) used.set(i.cat, (used.get(i.cat) || 0) + 1); }
  const groups = new Map();
  for (const c of db.categories) {
    if (c.deleted || c.group === 'Adjustments' || !(c.kind === kind || c.kind === 'both')) continue;
    if (!groups.has(c.group)) groups.set(c.group, []);
    groups.get(c.group).push(c);
  }
  const label = kind === 'income' ? 'income' : 'expense';
  return `${hdr(kind === 'income' ? 'Income categories' : 'Expense categories')}
    <div class="segm" role="group">${[['expense', 'Expense'], ['income', 'Income']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${kind === v ? 'on' : ''}`, act: 'catkind', pressed: kind === v, attr: { 'data-v': v } })}`).join('')}</div>
    ${button({ html: `+ New ${label} category`, kind: 'primary', cls: 'wide', act: 'cat-new' })}
    ${button({ label: 'Add Suggested Groups and Categories', kind: 'ghost', cls: 'wide', act: 'cat-suggest' })}
    <div class="searchbar">${ic('search')}<input id="catq" type="search" placeholder="Search ${label} categories and groups" aria-label="Search categories" autocomplete="off"></div>
    <div class="btnrow fit catbar">${button({ label: 'Collapse all', kind: 'ghost', size: 'sm', act: 'cat-fold', attr: { 'data-v': 'in' } })}${button({ label: 'Expand all', kind: 'ghost', size: 'sm', act: 'cat-fold', attr: { 'data-v': 'out' } })}${button({ label: 'Names only', kind: 'ghost', size: 'sm', act: 'cat-compact', pressed: !!ui.catCompact })}</div>
    <p id="catnone" class="hint" hidden>No category or group matches that.</p>
    <div class="catgroups${ui.catCompact ? ' compact' : ''}">${[...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([g, cs]) => coll(`cg:${kind}:${g}`,
      `<i class="badge sm ghd"${bgStyle(groupColor(g))}>${groupLetter(g)}</i> <b class="ghn">${esc(g)}</b> <small class="muted">${cs.length}</small>`,
      `<div class="chips cattiles">${cs.sort((a, b) => a.name.localeCompare(b.name)).map((c) => `${button({ html: `<i${bgStyle(groupColor(g))}>${catIcon(c)}</i><span>${esc(c.name)}${c.keywords ? '<small title="has keywords"> ✎</small>' : ''}</span><small>${used.get(c.id) || 0}</small>`, kind: 'chip', cls: 'cattile', act: 'cat-edit', attr: { 'data-id': c.id, 'data-n': `${c.name} ${c.keywords || ''}`.toLowerCase() } })}`).join('')}
        ${button({ html: `<i class="ghosti">+</i><span>Add</span>`, kind: 'chip', cls: 'more cattile', act: 'cat-new', attr: { 'data-g': g } })}</div>
        <div class="btnrow left oneline">${button({ label: 'Group picture', kind: 'link', size: 'sm', act: 'grp-icon', attr: { 'data-g': g } })}${button({ label: 'Rename group', kind: 'link', size: 'sm', act: 'cat-ren', attr: { 'data-g': g } })}${button({ label: 'Move categories', kind: 'link', size: 'sm', act: 'cat-move', attr: { 'data-g': g } })}${button({ label: 'Merge group', kind: 'link', size: 'sm', act: 'cat-mergegrp', attr: { 'data-g': g } })}${button({ label: 'Delete group', kind: 'link', size: 'sm', cls: 'neg', act: 'cat-delgroup', attr: { 'data-g': g } })}</div>`)).join('') || '<p class="empty">No categories yet.</p>'}
    </div>
    <p class="hint">The small number is how many entries use a category. Tap one to rename it, move it to another group, edit its keywords or delete it. Keywords make the app guess it as you type.</p>`;
}
/* fold every group of this kind in or out; a search always shows the matches whatever the folding */
ACT['cat-fold'] = (el) => {
  const kind = ui.catKind || 'expense', fold = el.dataset.v === 'in';
  for (const sec of document.querySelectorAll('.catgroups > section[data-sec^="cg:"]')) ui.collapsed[sec.dataset.sec] = fold;
  try { localStorage.setItem('sukli-coll', JSON.stringify(ui.collapsed)); } catch { /* blocked */ }
  window.dispatchEvent(new Event('sukli-render')); void kind;
};
ACT['cat-compact'] = () => { ui.catCompact = !ui.catCompact; try { localStorage.setItem('sukli-catcompact', ui.catCompact ? '1' : ''); } catch { /* blocked */ } window.dispatchEvent(new Event('sukli-render')); };
try { ui.catCompact = !!localStorage.getItem('sukli-catcompact'); } catch { /* blocked */ }
function filterCats(q) {
  q = q.trim().toLowerCase(); let any = false;
  for (const sec of document.querySelectorAll('.catgroups > section[data-sec^="cg:"]')) {
    const g = (sec.querySelector('.ghn') || {}).textContent || '', gm = !q || g.toLowerCase().includes(q); let n = 0;
    for (const t of sec.querySelectorAll('.cattile[data-n]')) { const m = gm || t.dataset.n.includes(q); t.hidden = !m; if (m) n++; }
    const add = sec.querySelector('.cattile.more'); if (add) add.hidden = !!q;
    const show = !q || gm || n > 0; sec.hidden = !show; any = any || show;
    const closed = !!ui.collapsed[sec.dataset.sec] && !q, body = sec.querySelector(':scope > .collbody');
    sec.classList.toggle('closed', closed); if (body) body.hidden = closed;
  }
  const none = document.getElementById('catnone'); if (none) none.hidden = !q || any;
}
if (typeof document !== 'undefined') document.addEventListener('input', (e) => { if (e.target && e.target.id === 'catq') filterCats(e.target.value); });
ACT.catkind = (el) => { location.hash = `#/categories?k=${el.dataset.v}`; };
ACT['cat-new'] = (el) => openCategoryForm({ kind: ui.catKind || 'expense', group: el.dataset.g || '' });
ACT['cat-edit'] = (el) => openCategoryForm({ id: el.dataset.id, kind: ui.catKind || 'expense' });
ACT['cal-inv'] = async (el) => { const n = await import('./invnav.js'); n.INV.keep = true; n.setSec('calendar'); location.hash = '#/invest'; };   // keep: the arrival rule in app.js must not send it back to Overview
ACT['cat-move'] = async (el) => (await import('./catorg.js')).openMoveCats(el.dataset.g, ui.catKind || 'expense');
ACT['cat-mergegrp'] = async (el) => (await import('./catorg.js')).openMergeGroup(el.dataset.g, ui.catKind || 'expense');
ACT['cat-suggest'] = async () => (await import('./catsuggest.js')).openSuggestions(ui.catKind || 'expense');
ACT['grp-icon'] = async (el) => { const g = el.dataset.g, { openIconLibrary } = await import('./entry.js'), { groupIconKey } = await import('./core.js');
  openIconLibrary(groupIconKey(g), (k) => commit((d) => { d.settings = d.settings || {}; const m = { ...(d.settings.groupIcons || {}) }; if (k) m[g] = k; else delete m[g]; d.settings.groupIcons = m; }), { group: true, title: 'Group Pictures', hint: 'Pick a picture for this group. It shows on the group header.', auto: 'Automatic (guess from the group name)' }); };
ACT['cat-ren'] = async (el) => {
  const old = el.dataset.g, kind = ui.catKind || 'expense', db0 = get();
  const others = [...new Set(db0.categories.filter((c) => !c.deleted && c.group !== old && (c.kind === kind || c.kind === 'both')).map((c) => c.group))];
  const v = (await promptDialog('Rename or merge group', old, { okLabel: 'Save', hint: others.length ? 'To merge, type the name of another group and everything moves into it: ' + others.join(', ') : '' }))?.trim();
  if (!v || v === old) return;
  const merging = others.includes(v);
  commit((d) => {
    for (const c of d.categories) if (!c.deleted && c.group === old && (c.kind === kind || c.kind === 'both')) { c.group = v; stamp(c); }
    { const gi = { ...((d.settings || {}).groupIcons || {}) }; if (gi[old] && !gi[v]) { gi[v] = gi[old]; } delete gi[old]; if (d.settings) d.settings.groupIcons = gi; }   /* the group picture follows the rename */
    if (!d.categories.some((c) => !c.deleted && c.group === old)) {
      const mine = d.budgets.find((b) => !b.deleted && b.group === old), tgt = d.budgets.find((b) => !b.deleted && b.group === v && b !== mine);
      if (mine) { if (tgt) { tgt.amount = (tgt.amount || 0) + (mine.amount || 0); stamp(tgt); mine.deleted = true; stamp(mine); } else { mine.group = v; stamp(mine); } }
      d.settings.excludeGroups = [...new Set(d.settings.excludeGroups.map((x) => (x === old ? v : x)))];
    }
  });
  toast(merging ? `Merged into “${v}”.` : 'Renamed.', { ms: 3500 });
};
ACT['cat-delgroup'] = async (el) => {
  const g = el.dataset.g, kind = ui.catKind || 'expense', db = get();
  const ids = db.categories.filter((c) => !c.deleted && c.group === g && (c.kind === kind || c.kind === 'both')).map((c) => c.id);
  const n = db.txs.filter((t) => !t.deleted && ids.includes(t.cat)).length;
  if (!(await confirmDialog(`Delete the group “${g}” and its ${ids.length} ${ids.length === 1 ? 'category' : 'categories'}? ${n ? n + ' existing entries keep the names, but you will not be able to pick them for new entries.' : ''}`, 'Delete', true))) return;
  commit((d) => { const at = Date.now(); for (const c of d.categories) if (ids.includes(c.id)) { softDelete(c, at); c.delGroup = c.group; } });
};


// =====================================================================
// Outlook: next month's spending forecast, with warnings, tips and rewards
// =====================================================================
const toneIcon = { warn: '⚠', good: '✓', note: '•' };
export function notesList(notes) {
  return `<ul class="ins">${notes.map((x) => `<li class="${x.tone}">${esc(x.text)}</li>`).join('')}</ul>`;
}
export function outlookCard(db) {
  const f = forecastNext(db, thisMonth());
  if (!f.months.length) return '';
  const notes = behaviorNotes(db, thisMonth()).slice(0, 2);
  return coll('h-outlook', 'Next Month Outlook', `${uiCard({ kind: 'outlook-card', tag: 'a', attr: { 'href': '#/outlook' }, body: `<div><span class="muted">${esc(monthLabel(f.next))} forecast</span><b>${R(f.total)}</b>
    <small class="muted">${f.incomeAvg ? `usual income ${R(f.incomeAvg)}` : 'no usual income yet'}</small></div>${ic('right')}` })}${notes.length ? notesList(notes) : ''}`);
}
function safeCard(db) {
  const x = safeToSpend(db);
  if (!x.cash.length) return '';
  const word = x.tone === 'short' ? 'Your bills before then are more than your cash.' : x.tone === 'tight' ? 'Less per day than you usually spend.' : 'About what you usually spend, or more.';
  return coll('o-safe', 'Safe to Spend', `<div class="facts"><div><span>Per day until ${esc(x.end.slice(5))}</span><b class="${x.free < 0 ? 'neg' : ''}">${R(Math.max(0, x.perDay))}</b></div><div><span>Cash you can use</span><b>${R(x.have)}</b></div><div><span>Bills before then</span><b>${R(x.owe)}</b></div></div>
    <p class="hint">${esc(word)} Counted to the ${esc(x.basis)}, ${x.days} ${x.days === 1 ? 'day' : 'days'}. You usually spend ${R(x.typical)} a day. Bills: ${x.bills.length ? x.bills.map((b) => `${esc(b.name)} ${R(b.v)}`).join(', ') : 'none found'}.</p>`);
}
function accuracyCard(db, ym) {
  const a = accuracy(db, ym), rows = a.real.length ? a.real : a.replay, sm = a.real.length ? a.realSum : a.replaySum;
  if (!rows.length) return '';
  return coll('o-acc', 'How Close Past Forecasts Were', `<p class="hint">${a.real.length ? 'Forecasts this app made before each month began.' : 'No forecast has been recorded yet, so this replays the model on your own past months (using only what was known at the time).'}</p>
    <div class="rows plain">${rows.slice(-6).map((r) => { const e = r.actual ? (r.forecast - r.actual) / r.actual * 100 : 0, inR = r.low != null && r.actual >= r.low && r.actual <= r.high; return `<div class="row ln1"><span class="rmain"><strong>${esc(monthLabel(r.m))}</strong><small>forecast ${R(r.forecast)} · actual ${R(r.actual)}${r.low != null ? (inR ? ' · inside the range' : ' · outside the range') : ''}</small></span><span class="ramt"><b class="${Math.abs(e) <= 15 ? 'in' : 'neg'}">${e > 0 ? '+' : ''}${Math.round(e)}%</b></span></div>`; }).join('')}</div>
    <p class="hint">Typical miss ${Math.round(sm.mape * 100)}% · inside the range ${Math.round(sm.hit * 100)}% of the time${sm.mase != null ? ` · ${sm.mase < 1 ? 'better' : 'worse'} than just repeating last month (${sm.mase.toFixed(2)}; under 1 is better)` : ''}.</p>`);
}
export function outlook(db) {
  const ym = thisMonth(), f = forecastNext(db, ym), notes = behaviorNotes(db, ym);
  if (!f.months.length) return `${backHdr('Outlook')}<p class="empty">Add a month or two of entries and Sukli will forecast the next one.</p>`;
  const left = f.incomeAvg - f.total, shiftM = f.shift && f.fc ? monthlySeries(db, ym, 'expense', 36, true).months[f.fc.usedFrom] : '';
  setTimeout(() => { try { const nl = nextLog(db, ym); if (nl) commitQuiet((d) => { d.settings.forecastLog = nl; }); } catch { /* the log is a nicety */ } }, 60);
  const hist = [];
  for (let i = 4; i >= 0; i--) { const m = shiftMonth(ym, -i); hist.push({ m, v: totals(db, m).total, fc: false }); }
  hist.push({ m: f.next, v: f.total, fc: true });
  const W = 320, H = 120, bw = W / hist.length, top = Math.max(1, ...hist.map((x) => x.v), f.incomeAvg);
  const incY = H - 16 - (f.incomeAvg / top) * (H - 26);
  const bars = hist.map((x, i) => {
    const h = x.v / top * (H - 26);
    const tip = x.fc ? `${monthLabel(x.m)} forecast: ${R(x.v)}${f.incomeAvg ? ` (${left >= 0 ? 'leaves' : 'short by'} ${R(Math.abs(left))})` : ''}` : `${monthLabel(x.m)}: ${R(x.v)}${x.m === ym ? ' so far' : ''}`;
    const lab = new Date(+x.m.slice(0, 4), +x.m.slice(5) - 1, 1).toLocaleDateString('en-US', { month: 'short' });
    return `<g data-tip="${esc(tip)}"><rect x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent"/>
      <rect x="${i * bw + 6}" y="${H - 16 - h}" width="${bw - 12}" height="${Math.max(h, 1)}" rx="3" fill="${x.fc ? 'var(--tint)' : (x.m === ym ? 'var(--line)' : 'var(--bar)')}" ${x.fc ? 'stroke="var(--line)" stroke-dasharray="4 3" stroke-width="1.6"' : ''}/>
      <text x="${i * bw + bw / 2}" y="${H - 3}" text-anchor="middle" class="axis">${lab}</text></g>`;
  }).join('');
  const inc = f.incomeAvg > 0 ? `<line x1="0" x2="${W}" y1="${incY}" y2="${incY}" stroke="var(--in)" stroke-dasharray="2 3"/>` : '';
  const groups = [...f.by.entries()].sort((a, b) => b[1] - a[1]);
  const gmax = groups.length ? groups[0][1] : 1;
  const sofar = totals(db, ym).by;
  const rows = groups.slice(0, 10).map(([g, v]) => {
    const now = sofar.get(g) || 0, pct = f.total ? Math.round(v / f.total * 100) : 0;
    return `${button({ html: `<i class="badge sm"${bgStyle(groupColor(g))}>${groupLetter(g)}</i><div class="gmain"><div class="gtop"><span>${esc(g)}</span><b>${R(v)}</b></div>
      <div class="track"><div class="fill" style="width:${v / gmax * 100}%;background:${groupColor(g)}"></div><div class="mark now"${leftStyle(Math.min(100, now / gmax * 100))}></div></div>
      <small class="muted">${pct}% of forecast · ${R(now)} so far this month</small></div>`, kind: 'plain', cls: 'gbar click', act: 'grp', attr: { 'data-g': g, 'data-k': 'expense', 'data-m': ym, 'data-tip': `${g}: about ${R(v)} next month; ${R(now)} so far this month` } })}`;
  }).join('');
  const why = f.why ? f.why.charAt(0).toUpperCase() + f.why.slice(1) : '';
  const rng = f.low != null && f.high > f.low ? `<div class="fcrange" role="img" aria-label="Likely between ${esc(R(f.low))} and ${esc(R(f.high))}"><div class="fcr-track"><i class="fcr-band"></i><b class="fcr-mark"${leftStyle(Math.max(0, Math.min(100, (f.total - f.low) / (f.high - f.low) * 100)))}></b></div><div class="fcr-ends"><span>${R(f.low)}<small>Low</small></span><span>${R(f.high)}<small>High</small></span></div></div>` : '';
  const verdict = f.incomeAvg ? `<p class="fcverdict ${left >= 0 ? 'good' : 'bad'}"><i>${left >= 0 ? '✓' : '!'}</i><span><b>${left >= 0 ? `About ${R(left)} left` : `About ${R(-left)} over`}</b> ${left >= 0 ? 'after' : 'the'} your usual ${R(f.incomeAvg)} income</span></p>` : '<p class="fcverdict note"><i>•</i><span>Add income entries to compare the forecast with what comes in.</span></p>';
  const how = `<p class="hint">${f.method ? `<b>Based on the ${esc(f.method)}.</b> ` : ''}${esc(why)}${f.low != null ? ` The range comes from ${f.range && f.range.basis === 'tested' ? `how far off it was in ${f.range.n} tests on your own months` : 'a rough 40% either way, as there are not enough months to test'}.` : ''}${shiftM ? ` Your spending moved to a new level around ${esc(monthLabel(shiftM))}, so only the months since then are used.` : ''}</p>
      <p class="hint">The split by group follows your last ${f.months.length === 1 ? 'month' : f.months.length + ' months'} (${f.months.slice().reverse().map((m) => monthLabel(m).split(' ')[0]).join(', ')}), with groups that show up only now and then pulled toward their longer average. It is an estimate from your own history, not a promise.</p>`;
  return `${backHdr('Outlook')}
    ${reminderBanner(db)}
    <section class="outhero"><span class="oh-k">${esc(monthLabel(f.next))} forecast</span><b class="oh-v">${R(f.total)}</b>${rng}${verdict}</section>
    ${(() => { if (ui.collapsed['o-how'] === undefined) ui.collapsed['o-how'] = true; return coll('o-how', 'How This Is Worked Out', how); })()}
    ${coll('o-chart', 'Spending by Month', `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending in recent months and the forecast">${inc}${bars}</svg><p class="legend"><i class="k bar"></i>Actual <i class="k dash"></i>Forecast${f.incomeAvg ? ' <i class="k inc"></i>Usual income' : ''} · tap a bar</p>`)}
    ${safeCard(db)}
    ${coll('o-notes', 'Warnings, Tips and Rewards', notesList(notes))}
    ${accuracyCard(db, ym)}
    ${coll('o-groups', 'Where It Will Probably Go', rows ? `${rows}<p class="hint tap">The tick shows how far this month is. Tap a group for its details.</p>` : '<p class="empty">Nothing to show yet.</p>')}
    ${(() => { const reg = detectRecurring(db); return reg.length ? coll('o-reg', 'Regular Payments Found', `<p class="hint">Found from how often and how much you pay. About ${R(reg.reduce((n, r) => n + r.monthly, 0))} a month in total.</p><div class="rows plain">${reg.slice(0, 8).map((r) => `<div class="row ln1"><span class="rmain"><strong>${esc(r.name)}</strong><small>${esc(r.every)}${r.steady ? '' : ' (varies)'} · next ${esc(r.next)}</small></span><span class="ramt"><b>${R(r.amount)}</b></span></div>`).join('')}</div>`) : ''; })()}
    ${f.fixed.length ? coll('o-fixed', 'Repeats Every Month', `<div class="rows plain">${f.fixed.map((x) => `<div class="row ln1"><span class="rmain"><strong>${esc(x.name)}</strong><small>every one of ${f.months.length} months</small></span><span class="ramt"><b>${R(x.v)}</b></span></div>`).join('')}</div>`) : ''}`;
}
