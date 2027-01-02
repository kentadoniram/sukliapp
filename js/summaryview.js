// Summary Report: the totals of any period, narrowed by type, category, platform, account, currency, merchant or tag.
// Income and spending come from the same parts as every other report (items, fees and reimbursements counted the same way).
import { get, partsOf, factorFor, fmt, HOME, accountMap, catMap, monthLabel, today, thisMonth, shiftMonth, daysInMonth } from './core.js';
import { hdr, money, coll } from './screens.js';
import { button, seg, statTiles, listRow } from './components.js';
import { ACT, esc, ic } from './ui.js';
import { platOf } from './invest.js';
import { tradeBook } from './tradecalc.js';
import { earnedPred } from './tokenperf.js';
import { hasTag, tagCounts } from './tags.js';
import { openDatePicker, prettyDate } from './datepicker.js';

// the lists you can tick (any number; none ticked means all) and the words for "all"
const PICKS = [['group', 'Category Group'], ['cat', 'Category'], ['plat', 'Platform'], ['acct', 'Account'], ['cur', 'Currency'], ['merchant', 'Merchant'], ['tag', 'Tag']];
const blank = () => ({ preset: 'month', from: '', to: '', type: '', group: [], cat: [], plat: [], acct: [], cur: [], merchant: [], tag: [] });
const load = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem('sukli-summary') || '{}') }; } catch { return blank(); } };
let F = load();
const OPEN = {};
const save = () => { try { localStorage.setItem('sukli-summary', JSON.stringify(F)); } catch { /* private window */ } window.dispatchEvent(new Event('sukli-render')); };
const PRESETS = [['month', 'This Month'], ['last', 'Last Month'], ['year', 'This Year'], ['all', 'All']];
export function rangeOf(f) {
  const ym = f.preset === 'last' ? shiftMonth(thisMonth(), -1) : thisMonth();
  if (f.preset === 'month' || f.preset === 'last') return { from: `${ym}-01`, to: `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}` };
  if (f.preset === 'year') return { from: `${today().slice(0, 4)}-01-01`, to: `${today().slice(0, 4)}-12-31` };
  return f.preset === 'custom' ? { from: f.from, to: f.to } : { from: '', to: '' };
}
const any = (sel, v) => !sel.length || sel.includes(v);

export function summarize(db, f) {
  const amap = accountMap(db), cats = catMap(db), { from, to } = rangeOf(f);
  const inRange = (t) => { const d = String(t.date).slice(0, 10); return (!from || d >= from) && (!to || d <= to); };
  const side = (id, cur) => { const a = amap.get(id); return !!a && any(f.acct, id) && any(f.plat, platOf(a)) && any(f.cur, cur || a.cur); };
  const extra = (t) => any(f.merchant, t.merchant || '') && (!f.tag.length || f.tag.some((x) => hasTag(t, x)));
  const out = { from, to, income: 0, spent: 0, earned: 0, entries: 0, moved: 0, moves: 0, bought: 0, sold: 0, converted: 0, gain: 0, sales: 0, expenseCats: new Map(), incomeCats: new Map(), by: { month: new Map(), acct: new Map(), plat: new Map(), cur: new Map(), merchant: new Map() } };
  const add = (map, key, kind, v) => { const x = map.get(key) || { in: 0, out: 0 }; x[kind === 'income' ? 'in' : 'out'] += v; map.set(key, x); };
  const earned = earnedPred(db), seen = new Set();
  for (const p of partsOf(db, inRange)) {
    const t = p.t, a = amap.get(p.acct), cur = p.fee ? t.feeCur || (a && a.cur) : t.cur;
    if (f.type && f.type !== p.kind) continue;
    if (!any(f.group, p.group) || !any(f.cat, p.cat || '') || !side(p.acct, cur) || !extra(t)) continue;
    seen.add(t.id);
    if (p.kind === 'income') { out.income += p.v; if (earned(t)) out.earned += p.v; } else out.spent += p.v;
    add(p.kind === 'income' ? out.incomeCats : out.expenseCats, p.cat || '', p.kind, p.v);
    add(out.by.month, String(t.date).slice(0, 7), p.kind, p.v);
    add(out.by.acct, p.acct, p.kind, p.v);
    add(out.by.plat, a ? platOf(a) : '', p.kind, p.v);
    add(out.by.cur, cur, p.kind, p.v);
    if (t.merchant) add(out.by.merchant, t.merchant, p.kind, p.v);
  }
  // money moved between your own accounts, and what was bought, sold and converted (a category or merchant choice leaves these out)
  if ((!f.type || f.type === 'transfer') && !f.group.length && !f.cat.length) {
    const gains = new Map(); for (const r of tradeBook(db.txs, db.accounts).realized) gains.set(r.id, (gains.get(r.id) || 0) + r.gain);
    for (const t of db.txs) {
      if (t.deleted || t.kind !== 'transfer' || t.memo || !inRange(t) || !extra(t)) continue;
      const toCur = (amap.get(t.toAcct) || {}).cur;
      if (!side(t.acct, t.cur) && !side(t.toAcct, toCur)) continue;
      seen.add(t.id);
      const tr = t.trade;
      if (tr) { const k = tr.side === 'buy' ? 'bought' : tr.side === 'sell' ? 'sold' : 'converted'; out[k] += tr.valueHome || 0; if (gains.has(t.id)) { out.gain += gains.get(t.id); out.sales += 1; } }
      else { out.moves += 1; out.moved += t.amount * factorFor(db, t); }
    }
  }
  out.entries = seen.size;
  return out;
}

// what can be ticked in each list, from your own data: [value, label]
function choices(db, key) {
  const accts = db.accounts.filter((a) => !a.deleted), live = db.categories.filter((c) => !c.deleted), az = (l) => l.sort((a, b) => a[1].localeCompare(b[1])), uniq = (l) => [...new Set(l.filter(Boolean))];
  if (key === 'group') return az(uniq(live.map((c) => c.group)).map((g) => [g, g]));
  if (key === 'cat') return az(live.filter((c) => any(F.group, c.group)).map((c) => [c.id, c.name]));
  if (key === 'plat') return az(uniq(accts.map(platOf)).map((p) => [p, p]));
  if (key === 'acct') return az(accts.filter((a) => any(F.plat, platOf(a))).map((a) => [a.id, a.exchange ? `${a.name} (${a.exchange} ${a.wallet || 'Spot'})` : a.name]));
  if (key === 'cur') return az(uniq(accts.map((a) => a.cur)).map((c) => [c, c]));
  if (key === 'merchant') return az(uniq(db.txs.filter((t) => !t.deleted).map((t) => t.merchant)).map((m) => [m, m]));
  return az(tagCounts(db).map((x) => [x.tag, x.tag]));
}
// one box: small title, the choice under it; the list floats over the page so no box ever moves
const box = (key, title, label, list) => `<details class="srcell" data-srdd="${key}"${OPEN[key] ? ' open' : ''}><summary class="txdate"><small>${title}</small><b>${esc(label)}</b>${ic('down', 'chev')}</summary><div class="srmenu" role="group" aria-label="${title}">${list}</div></details>`;
const opt = (kind, key, v, l, on) => `<label class="check"><input type="${kind}" data-sr="${key}" name="sr-${key}" value="${esc(v)}"${on ? ' checked' : ''}> ${esc(l)}</label>`;
const TYPES = [['', 'All types'], ['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer, buy and sell']];
function pickList(db, key, title) {
  const list = choices(db, key), sel = F[key].filter((v) => list.some((x) => x[0] === v));
  if (!list.length) return '';
  const label = !sel.length ? 'All' : list.filter((x) => sel.includes(x[0])).map((x) => x[1]).join(', ');
  return box(key, title, label, `${list.map(([v, l]) => opt('checkbox', key, v, l, sel.includes(v))).join('')}${sel.length ? button({ label: 'Show all', kind: 'link', act: 'sr-all', data: 'k', v: key }) : ''}`);
}
function filterCard(db) {
  const date = (w, title) => button({ html: `<small>${title}</small><b>${rangeOf(F)[w] ? esc(prettyDate(`${rangeOf(F)[w]} 00:00:00`, false)) : 'Any date'}</b>${ic('down', 'chev')}`, kind: 'plain', cls: 'txdate', act: 'sr-date', data: 'w', v: w, aria: `${title} date` });
  const type = box('type', 'Type', (TYPES.find((x) => x[0] === F.type) || TYPES[0])[1], TYPES.map(([v, l]) => opt('radio', 'type', v, l, v === F.type)).join(''));
  const dirty = JSON.stringify(F) !== JSON.stringify(blank());
  return coll('sr-filter', 'Filters', `${seg({ options: PRESETS.map(([value, label]) => ({ value, label })), value: F.preset, act: 'sr-preset', aria: 'Period' })}
    <div class="srgrid">${date('from', 'From')}${date('to', 'To')}${type}${PICKS.map(([k, t]) => pickList(db, k, t)).join('')}</div>${dirty ? button({ label: 'Clear all filters', kind: 'link', act: 'sr-clear' }) : ''}`);
}

const signed = (v) => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`;
export function summary(db) {
  const s = summarize(db, F), amap = accountMap(db), cats = catMap(db), net = s.income - s.spent;
  const day = (d) => prettyDate(`${d} 00:00:00`, false);
  const period = s.from || s.to ? `${s.from ? day(s.from) : 'First entry'} to ${s.to ? day(s.to) : 'today'}` : 'All dates';
  const tiles = statTiles([{ label: 'Income', value: money(s.income), tone: 'in' }, { label: 'Spent', value: money(s.spent) }, { label: 'Net', value: signed(net), tone: net < 0 ? 'neg' : 'in' }, { label: 'Entries', value: String(s.entries) }]);
  const line = (title, v, sub = '') => listRow({ title, aside: `<b>${v}</b>`, lines: [sub] });
  const moves = [s.bought ? line('Bought', money(s.bought)) : '', s.sold ? line('Sold', money(s.sold)) : '', s.converted ? line('Converted', money(s.converted)) : '', s.sales ? line('Gain or loss from selling and converting', signed(s.gain)) : '', s.earned ? line('Interest and crypto earned', money(s.earned), 'part of Income') : '', s.moves ? line('Moved between accounts', money(s.moved), `${s.moves} ${s.moves === 1 ? 'transfer' : 'transfers'}`) : ''].join('');
  const catRows = (map, total, side) => [...map.entries()].sort((a, b) => b[1][side] - a[1][side]).map(([id, x]) => { const c = cats.get(id); return line(esc(c ? c.name : 'No category'), money(x[side]), `${c ? `${esc(c.group)} · ` : ''}${total ? Math.round(x[side] / total * 100) : 0}%`); }).join('');
  // a row with money in and out: the net figure, and both sides under the name
  const both = (map, name, byKey = false) => [...map.entries()].sort((a, b) => (byKey ? b[0].localeCompare(a[0]) : (b[1].in + b[1].out) - (a[1].in + a[1].out))).map(([k, x]) => line(esc(name(k)), signed(x.in - x.out), `In ${money(x.in)} · Out ${money(x.out)}`)).join('');
  const sec = (id, title, body) => (body ? coll(id, title, body) : '');
  return `${hdr('Summary Report')}${filterCard(db)}
    <p class="hint">${esc(period)}. Amounts are in ${esc(HOME)}.</p>${tiles}
    ${sec('sr-moves', 'Transfers, Buying and Selling', moves)}
    ${sec('sr-exp', 'Spending by Category', catRows(s.expenseCats, s.spent, 'out'))}
    ${sec('sr-inc', 'Income by Category', catRows(s.incomeCats, s.income, 'in'))}
    ${sec('sr-month', 'By Month', both(s.by.month, monthLabel, true))}
    ${sec('sr-plat', 'By Platform', both(s.by.plat, (k) => k))}
    ${sec('sr-acct', 'By Account', both(s.by.acct, (k) => (amap.get(k) || {}).name || '?'))}
    ${sec('sr-cur', 'By Currency', both(s.by.cur, (k) => k))}
    ${sec('sr-mer', 'By Merchant', both(s.by.merchant, (k) => k))}
    ${s.entries ? '' : '<p class="empty">Nothing matches these filters.</p>'}`;
}

ACT['sr-preset'] = (el) => { F.preset = el.dataset.v; F.from = F.to = ''; save(); };
ACT['sr-date'] = (el) => { const w = el.dataset.w, r = rangeOf(F); openDatePicker(`${r[w] || today()} 00:00:00`, (v) => { F.preset = 'custom'; F.from = r.from; F.to = r.to; F[w] = v.slice(0, 10); if (F.from && F.to && F.from > F.to) F[w === 'from' ? 'to' : 'from'] = F[w]; save(); }, { time: false, title: w === 'from' ? 'From Date' : 'To Date' }); };
ACT['sr-all'] = (el) => { F[el.dataset.k] = []; save(); };
ACT['sr-clear'] = () => { F = blank(); save(); };
const SCROLL = {};   // a tick redraws the page: keep the open list where it was
document.addEventListener('change', (e) => {
  const c = e.target.closest && e.target.closest('[data-sr]'); if (!c) return;
  const key = c.dataset.sr, menu = c.closest('.srmenu'); SCROLL[key] = menu ? menu.scrollTop : 0;
  if (key === 'type') { F.type = c.value; OPEN.type = false; } else F[key] = [...document.querySelectorAll(`[data-sr="${key}"]:checked`)].map((x) => x.value);
  save();
  const again = document.querySelector(`[data-srdd="${key}"] .srmenu`); if (again) again.scrollTop = SCROLL[key];
});
// only one list is open at a time, and a tap anywhere else closes it
const shut = (keep) => document.querySelectorAll('details.srcell[open]').forEach((d) => { if (d !== keep) { d.open = false; OPEN[d.dataset.srdd] = false; } });
document.addEventListener('click', (e) => { if (e.target.isConnected) shut(e.target.closest('details.srcell')); });
document.addEventListener('toggle', (e) => { const d = e.target.closest && e.target.closest('[data-srdd]'); if (d && d.isConnected) OPEN[d.dataset.srdd] = d.open; }, true);
