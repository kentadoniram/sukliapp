// Investments: the four sections (Overview, the chosen platform, Calendar, Accounts), their bottom bar, the two-level Accounts list,
// the investment-only calendar and the per-platform transaction list.
import { ACT, sheet, esc, ic } from './ui.js';
import { button, seg, selectField } from './components.js';
import { inInvest, platOf, platformSummary } from './invest.js';
import { get, factorFor, thisMonth, shiftMonth, daysInMonth, compact, accountMap, catMap, dayLabel, fmt, HOME } from './core.js';
import { row, ui, syncMonth, monthSelect } from './screens.js';
import { openTransfers, openFlows } from './xferview.js';
import { pickerList } from './picker.js';
import { openDatePicker, prettyDate } from './datepicker.js';
import { earnedPred } from './tokenperf.js';

const rd = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } };
export const SECTIONS = ['overview', 'platform', 'calendar', 'accounts'];
export const INV = { sec: SECTIONS.includes(rd('sukli-invsec', '')) ? rd('sukli-invsec', '') : 'overview', plat: rd('sukli-invplat', ''), cat: rd('sukli-invcat', ''), month: '', rg: 'All' };
const rerender = () => window.dispatchEvent(new Event('sukli-render'));
export const setSec = (s) => { INV.sec = s; wr('sukli-invsec', s); };
export const selectPlatform = (name) => { INV.plat = name; wr('sukli-invplat', name); setSec('platform'); };
// Every move inside Investments (section, category, platform) is a step in the browser history, so the back arrow and a right swipe go to the screen you were just on,
// not out to Accounts. Each history entry remembers {sec, plat, cat}.
const snap = () => ({ sec: INV.sec, plat: INV.plat, cat: INV.cat });
const apply = (v) => { INV.sec = v.sec; INV.plat = v.plat; INV.cat = v.cat; wr('sukli-invsec', v.sec); wr('sukli-invplat', v.plat); wr('sukli-invcat', v.cat); };
const same = (a, b) => a.sec === b.sec && a.plat === b.plat && a.cat === b.cat;
function go(change) {
  const before = snap();
  try { if (!(history.state && history.state.inv)) history.replaceState({ ...(history.state || {}), inv: before }, ''); } catch { /* ignore */ }
  change();
  const after = snap();
  if (!same(before, after)) { try { history.pushState({ inv: after }, ''); } catch { /* ignore */ } }
  INV.fresh = true; window.scrollTo(0, 0); rerender();
}
window.addEventListener('popstate', (e) => { const v = e.state && e.state.inv; if (v && /^#\/invest/.test(location.hash)) { apply(v); rerender(); } });
ACT['inv-sec'] = (el) => go(() => { setSec(el.dataset.v); if (el.dataset.v === 'accounts') { INV.cat = ''; wr('sukli-invcat', ''); } });
ACT['inv-cat'] = (el) => go(() => { INV.cat = el.dataset.v || ''; wr('sukli-invcat', INV.cat); });
ACT['inv-plat'] = (el) => {
  // from Accounts (another page) open the platform in Investments; inside Investments just switch
  if (!/^#\/invest/.test(location.hash)) { INV.keep = true; selectPlatform(el.dataset.ex); location.hash = '#/invest'; return; }
  go(() => selectPlatform(el.dataset.ex));
};
// Overview: a quick way to switch platform without opening the Accounts list
export const platformChoices = (db) => [...new Set([...db.accounts.filter((a) => !a.deleted && inInvest(a) && !a.invHidden && a.exchange).map((a) => platOf(a)), ...(db.settings.platforms || [])].filter(Boolean))].sort((x, y) => x.localeCompare(y));
ACT['inv-platpick'] = () => {
  const db = get(), cur = INV.plat, sum = platformSummary(db), opts = platformChoices(db).map((x) => { const r = sum.get(x); return { value: x, label: x, group: '', big: true, ...(r ? { sub: `${r.n} asset${r.n === 1 ? '' : 's'}`, amt: r.total } : {}) }; });
  if (!opts.length) return;
  pickerList(opts, { title: 'Go to platform', value: cur, onPick: (v) => { if (v) setTimeout(() => ACT['inv-plat']({ dataset: { ex: v } }), 120); } });   // after the list's own history step has settled, so it cannot undo the switch
};
ACT['inv-range'] = (el) => { INV.rg = el.dataset.v; rerender(); };

// the bottom bar of the Investments page: two sections, the + button, two sections
export function invTabs(plat) {
  const item = (id, label, icon) => `<a href="#/invest" class="${INV.sec === id ? 'on' : ''}" data-act="inv-sec" data-v="${id}" ${INV.sec === id ? 'aria-current="page"' : ''}>${ic(icon)}<span class="invlab">${esc(label)}</span></a>`;
  return [item('overview', 'Overview', 'pie'), item('platform', plat || 'Platform', 'spark'), null, item('calendar', 'Calendar', 'calendar'), item('accounts', 'Accounts', 'wallet')];
}

export const CATS = [['crypto', 'Crypto', 'Exchanges and wallets'], ['stock', 'Stock Market', 'Stocks, ETFs and funds'], ['gov', 'Government Bonds', 'MP2, bonds and government savings'], ['other', 'Other Investments', 'Anything else you invest in']];

// level 1: four category cards (same card design as Home)
export function categoryCards(cats) {
  return `<div class="invcats">${cats.map((c) => button({ html: `<span class="ic-t">${esc(c.title)}</span><b class="ic-v">${esc(c.total)}</b><small class="ic-s">${c.count ? `${c.count} ${esc(c.count === 1 ? c.one : c.many)}` : 'Nothing here yet'}</small>${ic('right', 'chev')}`, kind: 'plain', cls: `invcat ui-card ${c.count ? '' : 'empty'}`, act: 'inv-cat', attr: { 'data-v': c.id }, aria: `${c.title}, ${c.total}` })).join('')}</div>`;
}
// level 2: what sits under one category (platform cards show only their total)
export function levelTwo(cat, items, back) {
  return `<div class="invl2"><div class="invback">${button({ html: `${ic('left')}<span>Investment Categories</span>`, kind: 'plain', cls: 'linkbtn invbackbtn', act: 'inv-cat', attr: { 'data-v': '' }, aria: 'Back to investment categories' })}</div><h2 class="invh">${esc(cat[1])}</h2>
    ${items.length ? `<div class="invcats l2">${items.join('')}</div>` : `<p class="empty invemp">Nothing here yet.</p>`}</div>`;
}
// level 2 cards: logo and name on the left, the total (and, when Investments uses another currency, the total in your home currency) on the right; everything centred on one line
const l2 = (left, total, conv, act, attr, aria) => button({ html: `<span class="pl-l">${left}</span><span class="pl-r"><b class="ic-v">${esc(total)}</b>${conv ? `<small class="ic-c">${esc(conv)}</small>` : ''}</span>${ic('right', 'chev')}`, kind: 'plain', cls: 'invcat invplat ui-card', act, attr, aria });
// meta = a short line under the name (for example "3 assets · 2 wallets"): the platform's facts sit in this one card
export const platformCard = (name, total, icon, conv = '', meta = '') => l2(`${icon}<span class="pl-n"><span class="ic-t">${esc(name)}</span>${meta ? `<small class="ic-m">${esc(meta)}</small>` : ''}</span>`, total, conv, 'inv-plat', { 'data-ex': name }, `${name}, ${total}${meta ? `, ${meta}` : ''}`);
export const productCard = (a, total, conv = '') => l2(`<span class="ic-t">${esc(a.name)}</span>`, total, conv, 'acct', { 'data-id': a.id }, `${a.name}, ${total}`);

// an investment transaction = one that touches an investment account. Regular income and spending never do.
export const isInvTx = (t, ids) => !t.deleted && (ids.has(t.acct) || ids.has(t.toAcct));
export function invTxs(db, ids) { return db.txs.filter((t) => isInvTx(t, ids)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); }

// transaction list for one platform (newest first, in steps)
// the filters of the Recent Transactions list: what to show by kind of entry; any number can be ticked, none ticked means all
const TXF = [['buy', 'Buy'], ['sell', 'Sell'], ['p2p', 'P2P'], ['transfer', 'Transfer'], ['earn', 'Interest earned'], ['loan', 'Loan']];
const txOne = (db, f) => { if (f === 'buy' || f === 'sell') return (t) => !!t.trade && t.trade.side === f; if (f === 'p2p') return (t) => !!t.trade && !!t.trade.p2p; if (f === 'transfer') { const e = earnedPred(db); return (t) => t.kind === 'transfer' && !t.trade && !e(t); } if (f === 'earn') return earnedPred(db); const ac = accountMap(db); return (t) => !!t.cryptoLoan || [t.acct, t.toAcct].some((id) => (ac.get(id) || {}).wallet === 'Loan'); };
const txFilter = (db, sel) => { if (!sel.length) return () => true; const any = sel.map((f) => txOne(db, f)); return (t) => any.some((m) => m(t)); };
const picked = () => String(rd('sukli-invtxf', '')).split(',').filter((v) => TXF.some((x) => x[0] === v));
const OPEN = {};   // which lists have the dropdown open, so ticking a box does not close it
const kindPick = (db, key, sel, counted) => {
  const label = sel.length ? TXF.filter((x) => sel.includes(x[0])).map((x) => x[1]).join(', ') : 'All';
  return `<div class="field txfdd"><span>Show</span><details data-txfdd="${esc(key)}"${OPEN[key] ? ' open' : ''}><summary><b>${esc(label)}</b>${ic('down', 'chev')}</summary>
    <div class="txfmenu" role="group" aria-label="Show which transactions">${TXF.map(([v, l]) => `<label class="check"><input type="checkbox" data-txf="${v}"${sel.includes(v) ? ' checked' : ''}> ${esc(l)} <small class="muted">${counted(v).filter(txOne(db, v)).length}</small></label>`).join('')}${sel.length ? button({ label: 'Show all', kind: 'link', act: 'inv-txf', data: 'v', v: '' }) : ''}</div></details></div>`;
};
// the platforms the entries of a list touch (besides the platform whose page this is); a choice keeps the entries that touch it
const PF = {};
const platsOf = (t, accts) => [...new Set([accts.get(t.acct), accts.get(t.toAcct)].filter((a) => a && inInvest(a)).map((a) => platOf(a)))];
export function platformPick(key, list, accts, here = '', match = () => true) {
  const count = new Map(); for (const t of list.filter(match)) for (const p of platsOf(t, accts)) if (p && p !== here) count.set(p, (count.get(p) || 0) + 1);
  const on = PF[key] || ''; if (on && !count.has(on)) count.set(on, 0);
  if (!on && count.size < (here ? 1 : 2)) return { html: '', keep: () => true };
  const options = [{ value: '', label: 'All platforms' }, ...[...count].sort((a, b) => a[0].localeCompare(b[0])).map(([p, n]) => ({ value: p, label: `${p} (${n})` }))];
  return { html: selectField({ label: 'Platform', name: 'pf', options, value: on, attr: { 'data-pf': key } }), keep: on ? (t) => platsOf(t, accts).includes(on) : () => true };
}
export const pickPlatform = (key, v) => { PF[key] = v; };
// interest and crypto earned can be hidden here too; it is the same choice as on the Entry tab
export const hideEarned = (db, list) => { if (!ui.hideEarn) return list; const e = earnedPred(db); return list.filter((t) => !e(t)); };
export const hideEarnBox = (n) => (n || ui.hideEarn ? `<label class="check hideearn"><input type="checkbox" data-hideearn ${ui.hideEarn ? 'checked' : ''}> Hide interest and crypto earned${n ? ` <small class="muted">(${n})</small>` : ''}</label>` : '');
const setHideEarn = (on) => { ui.hideEarn = on; try { localStorage.setItem('sukli-hideearn', on ? '1' : '0'); } catch { /* private window */ } };
// the date range of a list (From / To, either may be empty = no limit); kept per list while the app is open
const TXR = {};
const inRange = (key) => { const r = TXR[key] || {}; return (t) => (!r.from || String(t.date).slice(0, 10) >= r.from) && (!r.to || String(t.date).slice(0, 10) <= r.to); };
const dateBar = (key) => { const r = TXR[key] || {}, b = (w, label, v) => button({ html: `<small>${label}</small><b>${v ? esc(prettyDate(v + ' 00:00:00', false)) : 'Any date'}</b>${ic('down', 'chev')}`, kind: 'plain', cls: 'txdate', act: 'inv-txd', attr: { 'data-w': w, 'data-k': key }, aria: `${label} date` });
  return `<div class="txdates">${b('from', 'From', r.from)}${b('to', 'To', r.to)}${r.from || r.to ? button({ label: 'Clear', kind: 'link', act: 'inv-txd', attr: { 'data-w': 'clear', 'data-k': key } }) : ''}</div>`; };
// the card of a list: a platform's, or (key @cal) the investment entries of the calendar, which also has its own account choice
const scopeIds = (db, key) => key === '@cal' ? calScope(db, invBase(db)) : new Set(db.accounts.filter((a) => !a.deleted && inInvest(a) && platOf(a) === key).map((a) => a.id));
export const txCard = (db, key) => `${key === '@cal' ? `<div class="invacctpick">${button({ html: `<h2 class="pkval">${esc(calLabel(db))}</h2>${ic('down', 'chev')}`, kind: 'plain', cls: 'mscard acctsel', act: 'inv-cal-acct', aria: 'Choose which accounts to list' })}</div>` : ''}${txList(db, scopeIds(db, key), key)}`;
const refreshTx = (key) => { const card = document.querySelector(`.invcard[data-key="${key}"]`); if (card && !card.closest('#plattx')) { card.innerHTML = txCard(get(), key); return true; } return false; };
export function txList(db, ids, key, step = 25) {
  const sel = picked(), keep = txFilter(db, sel);
  const inDates = invTxs(db, ids).filter(inRange(key)), accts = accountMap(db), cats = catMap(db);
  // each line here says only what and when; tapping it opens the rest
  const brief = (t) => { const when = prettyDate(t.date, !String(t.date).endsWith('00:00:00')).replace(`, ${new Date().getFullYear()}`, ''), nm = (id) => (accts.get(id) || {}).name || '?';
    return { ...t, name: t.name || (t.kind === 'transfer' ? `${nm(t.acct)} → ${nm(t.toAcct)}` : ''), _sub: esc(when) }; };
  const wh = key === '@cal' ? 'for this choice' : 'on this platform';
  const here = key === '@cal' ? '' : key, pf = platformPick(key, inDates, accts, here, keep);
  const shown = sel.includes('earn') ? inDates : hideEarned(db, inDates), every = shown.filter(pf.keep), all = every.filter(keep), n = Math.max(step, +(rd('sukli-invtx-' + key, '') || step));
  const hideBox = hideEarnBox(inDates.filter(earnedPred(db)).length);
  if (!inDates.length) return `${dateBar(key)}<p class="empty">No transactions ${wh}${TXR[key] && (TXR[key].from || TXR[key].to) ? ' in these dates' : ' yet'}.</p>`;
  const bar = `${dateBar(key)}<div class="txpicks">${kindPick(db, key, sel, (v) => (v === 'earn' ? inDates.filter(pf.keep) : every))}${pf.html}</div>${hideBox}`;
  if (!all.length) return `${bar}<p class="empty">Nothing of this kind ${wh} yet.</p>`;
  return `${bar}<div class="rows invtx">${all.slice(0, n).map((t) => row(brief(t), accts, cats)).join('')}</div>${all.length > n ? `<div class="btnrow left">${button({ label: `Show more (${all.length - n} left)`, kind: 'ghost', size: 'sm', act: 'inv-more', attr: { 'data-k': key, 'data-n': n + step } })}</div>` : ''}`;
}
// redraws the list after a choice (a card inside a sheet is not redrawn by the page)
const redraw = (card) => { if (card && card.parentElement && !card.closest('#plattx')) card.innerHTML = txCard(get(), card.dataset.key); else rerender(); };
ACT['inv-txf'] = (el) => { wr('sukli-invtxf', el.dataset.v); redraw(el.closest('.invcard')); };
document.addEventListener('change', (e) => {
  const c = e.target.closest && e.target.closest('.invcard [data-hideearn], .invcard [data-pf], .invcard [data-txf]'); if (!c) return;
  const card = c.closest('.invcard');
  if (c.dataset.txf) wr('sukli-invtxf', [...card.querySelectorAll('[data-txf]:checked')].map((x) => x.dataset.txf).join(','));
  else if (c.dataset.pf) PF[c.dataset.pf] = c.value; else setHideEarn(c.checked);
  redraw(card);
});
document.addEventListener('toggle', (e) => { const d = e.target.closest && e.target.closest('[data-txfdd]'); if (d && d.isConnected) OPEN[d.dataset.txfdd] = d.open; }, true);
ACT['inv-txd'] = (el) => {
  const k = el.dataset.k, w = el.dataset.w, r = TXR[k] || (TXR[k] = {}), done = () => { if (!refreshTx(k)) rerender(); };
  if (w === 'clear') { delete TXR[k]; return done(); }
  openDatePicker((r[w] || thisMonthDay()) + ' 00:00:00', (v) => { r[w] = v.slice(0, 10); if (r.from && r.to && r.to < r.from) { if (w === 'from') r.to = r.from; else r.from = r.to; } done(); }, { time: false, title: w === 'from' ? 'From Date' : 'To Date' });
};
const thisMonthDay = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
ACT['inv-entries'] = () => {   // Investment entries on the calendar: the same list as Recent Transactions, for the month shown, with the account choice on top
  const db = get(), ym = ui.month; TXR['@cal'] = { from: `${ym}-01`, to: `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}` };
  sheet(`<section class="invcard" data-key="@cal">${txCard(db, '@cal')}</section>`, { title: 'Investment entries', wide: true });
};
ACT['inv-more'] = (el) => { wr('sukli-invtx-' + el.dataset.k, el.dataset.n); if (!refreshTx(el.dataset.k)) rerender(); };

// investment-only calendar
// which accounts the Investments calendar looks at: every investment account (default), one platform, or any single asset account
const calScope = (db, base) => {
  const v = INV.calAcct || '', accts = db.accounts.filter((a) => !a.deleted);
  if (v.startsWith('p:')) return new Set(accts.filter((a) => inInvest(a) && platOf(a) === v.slice(2)).map((a) => a.id));
  if (v.startsWith('a:')) return new Set([v.slice(2)]);
  return base;
};
const calLabel = (db) => { const v = INV.calAcct || ''; if (v.startsWith('p:')) return v.slice(2); if (v.startsWith('a:')) { const a = db.accounts.find((x) => x.id === v.slice(2)); return a ? a.name : 'All investment accounts'; } return 'All investment accounts'; };
export function invCalendar(db, baseIds, money) {
  syncMonth(); const ids = calScope(db, baseIds), ym = ui.month, [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), dim = daysInMonth(ym), isNow = ym === thisMonth();
  const days = new Map(); let n = 0, tIn = 0, tOut = 0, tTr = 0;
  for (const t of db.txs) {
    if (!isInvTx(t, ids) || !String(t.date).startsWith(ym)) continue;
    const d = +String(t.date).slice(8, 10), x = days.get(d) || { in: 0, out: 0, tr: 0, n: 0 }, v = t.amount * factorFor(db, t);
    x.n++; n++;
    if (t.kind === 'transfer') { x.tr += v; tTr += v; } else if (t.kind === 'income') { x.in += v; tIn += v; } else { x.out += v; tOut += v; }
    days.set(d, x);
  }
  let cells = '<i class="cal-b"></i>'.repeat(first);
  for (let d = 1; d <= dim; d++) {
    const x = days.get(d), date = `${ym}-${String(d).padStart(2, '0')}`;
    cells += button({ html: `<span class="n">${d}</span>${x && x.out ? `<i class="o">−${compact(x.out, '')}</i>` : ''}${x && x.in ? `<i class="g">+${compact(x.in, '')}</i>` : ''}${x && x.tr ? `<i class="b">⇄${compact(x.tr, '')}</i>` : ''}`, kind: 'plain', cls: `cal-d ${x && x.out ? 'o' : ''} ${x && x.in ? 'g' : ''} ${x && x.tr ? 'b' : ''}`, act: 'inv-day', attr: { 'data-d': date }, aria: `${dayLabel(date)}${x ? `, ${x.n} investment ${x.n === 1 ? 'entry' : 'entries'}` : ''}` });
  }
  const scopeNote = (INV.calAcct || '') ? calLabel(db) : '';
  return `<div class="invcal"><div class="btnrow left invact">${button({ html: '<span aria-hidden="true">‹</span><span>Home</span>', kind: 'plain', cls: 'navjump nj-home iv-home', act: 'go-home-cal', aria: 'Back to the Home calendar' })}
    <div class="invacctpick">${button({ html: `<h1 class="pkval">${esc(calLabel(db))}</h1>${ic('down', 'chev')}`, kind: 'plain', cls: 'mscard acctsel', act: 'inv-cal-acct', aria: 'Choose which accounts the calendar shows' })}</div>${monthSelect()}</div>
    <section class="t1-card ui-card invsum">${button({ html: `<span>Investment entries</span><b>${n}</b>`, kind: 'plain', act: 'inv-entries', aria: 'List the investment entries of this month' })}${button({ html: `<span>Inflow</span><b class="in">${esc(money(tIn))}</b>`, kind: 'plain', act: 'inv-flow', aria: 'Inflow this month', attr: { 'data-k': 'inflow', 'data-m': ym } })}${button({ html: `<span>Outflow</span><b>${esc(money(tOut))}</b>`, kind: 'plain', act: 'inv-flow', aria: 'Outflow this month', attr: { 'data-k': 'outflow', 'data-m': ym } })}${button({ html: `<span>Transfer</span><b class="cb">${esc(money(tTr))}</b>`, kind: 'plain', act: 'inv-xfer', aria: 'Transfers this month', attr: { 'data-m': ym } })}</section>
    <p class="legend cal-l"><i class="k o"></i>Outflow <i class="k g"></i>Inflow <i class="k b"></i>Transfer</p>
    <section class="calwrap"><div class="cal-h">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span>${d}</span>`).join('')}</div><div class="cal">${cells}</div></section>
    <p class="hint">${scopeNote ? `Showing ${esc(scopeNote)} only. ` : 'Entries that touch an investment account. '}Pick another platform or any asset account above. Tap a day, Inflow, Outflow or Transfer to see the entries.</p></div>`;
}
const invBase = (db) => new Set(db.accounts.filter((a) => !a.deleted && inInvest(a)).map((a) => a.id));
ACT['inv-xfer'] = (el) => { const db = get(); openTransfers(el.dataset.m, calScope(db, invBase(db))); };
ACT['inv-flow'] = (el) => { const db = get(); openFlows(el.dataset.k, el.dataset.m, calScope(db, invBase(db)), calLabel(db)); };
ACT['inv-cal-acct'] = () => {
  const db = get(), opts = [{ value: '', label: 'All investment accounts', group: 'Investments' }];
  const plats = [...new Set(db.accounts.filter((a) => !a.deleted && inInvest(a)).map((a) => platOf(a)))].sort();
  for (const pl of plats) opts.push({ value: 'p:' + pl, label: `${pl} (whole platform)`, group: 'Investments' });
  for (const a of db.accounts.filter((x) => !x.deleted && !x.archived).sort((x, y) => (x.name < y.name ? -1 : 1))) opts.push({ value: 'a:' + a.id, label: a.name, group: inInvest(a) ? `On ${platOf(a)}` : 'Other asset accounts' });
  pickerList(opts, { title: 'Show account', value: INV.calAcct || '', onPick: (v) => { INV.calAcct = v; refreshTx('@cal'); rerender(); } });
};
ACT['inv-day'] = (el) => {
  const db = get(), date = el.dataset.d, ids = new Set(db.accounts.filter((a) => !a.deleted && inInvest(a)).map((a) => a.id)), accts = accountMap(db), cats = catMap(db);
  const found = db.txs.filter((t) => isInvTx(t, ids) && String(t.date).startsWith(date)), list = hideEarned(db, found), hid = found.length - list.length;
  sheet(`${list.length ? `<div class="rows">${list.map((t) => row(t, accts, cats)).join('')}</div>` : `<p class="empty">${hid ? 'Only interest and crypto earned on this day.' : 'No investment entries on this day.'}</p>`}${hid ? `<p class="hint">${hid} interest or crypto earned ${hid === 1 ? 'entry is' : 'entries are'} hidden.</p>` : ''}`, { title: dayLabel(date) });
};
