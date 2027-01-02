import { accountStats, netWorthStats } from './statviews.js';
// Accounts page (grouped and sorted), account detail with history, net worth, interest and credit-card details.
import { goalsOn } from './savings.js';
import { transferBalances } from './entryview.js';
import { cbPendingCard } from './cashbackui.js';
import { catIcon } from './caticons.js';
import { numNaN as num, sum } from './basics.js';
import { DAY_MS } from './time.js';
import { dailyRate } from './interestmath.js';
import { button, textField, selectField, card as uiCard } from './components.js';
import { pickAll } from './picker.js';
import { appMode, isEarnAcct, EARN_BLOCK, openDateOf, openDates, WALLETS, WALLET_INFO, walletOf, qtyText } from './core.js';
import { tipBtn, calcHtml, bindCalc, COMP_LABEL, rateAt, hasRate } from './interest.js';
import { exchangeOf, canonPlatform, nearPlatform, platformNames, assetPerfHtml, platOf, catOf } from './invest.js';
import { CATS, setSec, INV } from './invnav.js';
import { assetIcon } from './curpicker.js';
import { platIcon } from './platicons.js';
import { softDelete, subscribe } from './core.js';
import { acctPic, isImg } from './pictures.js';
import {
  get, commit, uid, stamp, nowStamp, rateFor, fmt, BASE, HOME, homeFx, allCurrencies, curName, CUR, balances, catMap, accountMap, live, groupColor, groupLetter,
  adjustmentCategory, r9, shiftMonth, thisMonth, monthLabel, monthParts, deltaFor, dayLabel,
} from './core.js';
import { isOwed, transferHints } from './finance.js';
import { lockInfo, interestPreview, promoStatus, rateHistory, debtPreview, hasDebtInt, accountHistory, netWorth, cardInfo, billingPeriods, statementSummary, postedDay, cardReminders, cardIcs, interestChangeFrom, isLiability, setLiab, today, postInterest, postDebtInterest, interestTaxPct, retaxInterest } from './finance.js';
import { esc, ic, ACT, sheet, toast, download, confirmDialog, promptDialog } from './ui.js';
import { applyHide, look } from './appearance.js';
import { money, eq, hdr, coll, ui, tradeKids, effectLine, t1seg, tagBits } from './screens.js';
import { openEntry } from './entry.js';
import './earnui.js';
import { earnedBtn } from './earnedsofar.js';
import './platform.js';
import './tradereview.js';

import { loanBox } from './loans.js';
import { favCurs, openCurrencyPicker, flagOf, curIcon } from './curpicker.js';
import { openDatePicker } from './datepicker.js';

import { bgStyle, wStyle } from './dyn.js';
// where each kind of account shows up, in plain words (used by the Change type shortcut)
export const typeWhere = { cash: 'Cash and bank. Counted in Spendable now.', bank: 'Cash and bank. Counted in Spendable now.', ewallet: 'Cash and bank. Counted in Spendable now.', ic: 'Cash and bank. Counted in Spendable now.', card: 'Credit cards, under what you owe. Not spendable.', crypto: 'Investments tab, with prices and gains.', invest: 'Investments tab, with prices and gains.', asset: 'Property and other assets.', owed: 'Money other people owe you. See the Owed to you tab. Not spendable.', loan: 'Loans and money owed, under what you owe.', other: 'Other. Not counted in Spendable now.' };
const SPEND = ['cash', 'bank', 'ewallet', 'ic'], INVT = ['crypto', 'invest'];
// quick way to say what an account is, without opening the whole edit form (for example a bank account that is really a crypto exchange)
export function openReclass(id) {
  const a0 = get().accounts.find((x) => x.id === id); if (!a0) return;
  const s = sheet(`<p class="hint">What is <b>${esc(a0.name)}</b>? Its balance and entries stay exactly as they are. Only where it shows up changes.</p>
    <div class="invopts">${Object.entries(typeNames).map(([k, l]) => `${button({ html: `<b>${esc(l)}${a0.type === k ? ' (now)' : ''}</b><small>${esc(typeWhere[k] || '')}</small>`, kind: 'plain', cls: `invopt ${a0.type === k ? 'main' : ''}`, attr: { 'data-t': k } })}`).join('')}</div>`, { title: 'Change Account Type' });
  s.el.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { const t = b.dataset.t; s.close(); if (t === a0.type) return;
    const before = { type: a0.type, include: a0.include, invtab: a0.invtab, guessed: a0.guessed, apy: a0.apy };
    commit((d) => { const x = d.accounts.find((q) => q.id === id); if (!x) return; const was = x.type; x.type = t; x.guessed = false; x.include = SPEND.includes(t);
      x.invtab = INVT.includes(t) ? true : (INVT.includes(was) ? false : !!x.invtab); if (isLiability({ type: t })) x.apy = 0; stamp(x);
      if (t === 'owed') for (const tx of d.txs) if (!tx.deleted && tx.kind === 'transfer' && !tx.lent && !tx.lentBack && !tx.advance && !tx.advSettle && !tx.debtPay && !tx.debtBorrow && !tx.trade) { if (tx.toAcct === id) { tx.lent = true; stamp(tx); } else if (tx.acct === id) { tx.lentBack = true; stamp(tx); } } });
    toast(`${a0.name} is now ${typeNames[t]}. ${typeWhere[t]}`, { undo: () => commit((d) => { const x = d.accounts.find((q) => q.id === id); if (x) { Object.assign(x, before); stamp(x); } }) }); }; });
}
export const typeNames = { cash: 'Cash', bank: 'Bank', ewallet: 'E-wallet / card balance', ic: 'IC wallet (Suica, PASMO…)', card: 'Credit card', crypto: 'Crypto', invest: 'Investment', asset: 'Asset (property, vehicle…)', owed: 'Money owed to me', loan: 'Loan or money owed', other: 'Other' };
const DEFAULT_TYPES = { ...typeNames };
// account types you can rename and add to (Settings, Account types). Custom ones count as an asset or a liability.
export function applyTypes(st = {}) {
  for (const k of Object.keys(typeNames)) delete typeNames[k];
  Object.assign(typeNames, DEFAULT_TYPES);
  const custom = st.customTypes || {}, labels = st.typeLabels || {};
  for (const k of Object.keys(DEFAULT_TYPES)) if (labels[k]) typeNames[k] = labels[k];
  for (const [k, v] of Object.entries(custom)) typeNames[k] = labels[k] || v.label;
  typeOrder.length = 0;
  typeOrder.push('cash', 'bank', 'ewallet', 'ic', 'crypto', 'invest', 'asset', 'owed', 'other', ...Object.keys(custom), 'card', 'loan');
  setLiab(Object.entries(custom).filter(([, v]) => v.liab).map(([k]) => k));
}
const typeOrder = ['cash', 'bank', 'ewallet', 'ic', 'crypto', 'invest', 'asset', 'owed', 'other', 'card', 'loan'];

// ---- view choices (remembered on this device) ----
const VKEY = 'sukli-acctview2';
const view = (() => { try { return { group: 'class', sort: 'high', ...JSON.parse(localStorage.getItem(VKEY) || '{}') }; } catch { return { group: 'class', sort: 'high' }; } })();
const saveView = () => { try { localStorage.setItem(VKEY, JSON.stringify(view)); } catch { /* blocked */ } };
const render = () => window.dispatchEvent(new Event('sukli-render'));
const baseOf = (db, a, v) => v * (homeFx(db, a.cur) || 0);

function spendable(db, bal) {
  let total = 0;
  for (const a of live(db.accounts)) if (!a.archived && a.include) total += baseOf(db, a, bal.get(a.id) || 0);
  return total;
}

// banner used on Home and Accounts: cards due soon, cards near their limit
export function reminderBanner(db) {
  const list = cardReminders(db, db.settings.remindDays || 3);
  if (!list.length) return '';
  return `<section class="remind" aria-label="Credit card reminders">${list.map((r) => {
    const due = r.due && r.dueAmount > 0.005 && (r.days <= (db.settings.remindDays || 3));
    const when = r.overdue ? `was due ${dayLabel(r.due + ' 00:00:00')}` : r.days === 0 ? 'is due today, until midnight' : r.days === 1 ? 'is due tomorrow' : `is due in ${r.days} days`;
    return `${button({ html: `<i>${ic('wallet')}</i><span><strong>${esc(r.a.name)} ${due ? when : `is ${r.used}% of its limit`}</strong>
      <small>${due ? `Pay ${money(r.dueAmount, r.a.cur)}${r.dueAmount < r.owed - 0.005 ? ` (total owed ${money(r.owed, r.a.cur)})` : ''}` : `Owed ${money(r.owed, r.a.cur)} of ${money(r.limit, r.a.cur)}`}</small></span>${ic('right')}`, kind: 'plain', cls: `rem ${due ? (r.days <= 1 ? 'urgent' : '') : 'high'}`, act: due ? 'card-pay' : 'acct', attr: { 'data-id': r.a.id } })}`;
  }).join('')}</section>`;
}

// ---------- the page ----------
// platform > wallet totals (home currency) for the investments block
function walletTotals(list, val) {
  const m = new Map(); for (const a of list) { const ex = a.exchange || 'Other products', w = a.exchange ? walletOf(a) : ''; if (!m.has(ex)) m.set(ex, new Map()); const ws = m.get(ex); ws.set(w, (ws.get(w) || 0) + val(a)); }
  return `<ul class="calfacts wtots">${[...m.entries()].map(([ex, ws]) => `<li><span><b>${esc(ex)}</b>${ws.size > 1 || ![...ws.keys()].every((w) => !w || w === 'Spot') ? ` <small class="muted">${[...ws.entries()].filter(([w]) => w).map(([w, v]) => `${esc(w)} ${money(v)}`).join(' · ')}</small>` : ''}</span><b>${money([...ws.values()].reduce((x, y) => x + y, 0))}</b></li>`).join('')}</ul>`;
}
// Assets / Liabilities switch: Theme 1 uses its sliding .t1seg, Legacy its own .seg buttons
function sideSwitch(side) {
  const opts = [['assets', 'Assets', 'Show assets, what you own'], ['liabs', 'Liabilities', 'Show liabilities, what you owe']];
  if (look().design === 'legacy') return `<div class="segm" role="group" aria-label="Show assets or liabilities">${opts.map(([v, l, aria]) => button({ html: l, kind: 'plain', cls: side === v ? 'on' : '', act: 'accside', pressed: side === v, aria, attr: { 'data-v': v } })).join('')}</div>`;
  return t1seg({ options: opts.map(([value, label, aria]) => ({ value, label, aria })), value: side, act: 'accside', aria: 'Show assets or liabilities', wide: true });
}
// Accounts > Investments (v16.21): one expandable section per kind of investment (Crypto, Stock Market, ...), built like the other Accounts sections.
// Inside: each platform is a collapsible line (colour dot, name, total) holding its products; nothing opens another page, a product opens its sheet.
const tint = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${h % 360} 58% 46%)`; };
function invCards(list, val, db, bal) {
  const tick = db.settings.tickers || {};
  const prod = (a) => { const v = bal.get(a.id) || 0, ic = assetIcon(a, tick), sym = a.cur === HOME || a.cur === 'USD' ? a.name : ((tick[a.cur] && tick[a.cur].ticker) || a.cur), n = qtyText(v);
    return button({ html: `<i class="badge sm ${ic.coin ? 'coinbadge' : ''}"${bgStyle(ic.coin ? 'transparent' : 'var(--xfer)')}>${ic.html}</i>
      <span class="rmain"><strong>${esc(sym)}</strong><small>${esc(walletOf(a) || 'Other')} · ${esc(n)} ${esc(a.cur)}</small></span>
      <span class="ramt"><b class="${val(a) < 0 ? 'neg' : ''}">${money(val(a))}</b></span>`, kind: 'plain', cls: 'row acct invprod', act: 'acct', attr: { 'data-id': a.id, style: `--pc:${tint(a.cur)}` } }); };
  const keep = (id) => { if (!(id in ui.collapsed)) ui.collapsed[id] = true; return id; };            // platforms start folded, so the section is short
  return CATS.map(([key, label]) => {
    const inCat = list.filter((a) => catOf(a) === key); if (!inCat.length) return '';
    const m = new Map(); for (const a of inCat) { const k = platOf(a); if (!m.has(k)) m.set(k, []); m.get(k).push(a); }
    const plats = [...m.entries()].map(([name, l]) => ({ name, l, tot: sum(l.map(val)) })).sort((x, y) => y.tot - x.tot);
    const body = plats.map(({ name, l, tot }) => coll(keep(`acc-${key}-${name}`), `<i class="platdot"${bgStyle(tint(name))} aria-hidden="true"></i>${esc(name)} <small class="muted gsum">${money(tot)}</small>`,
      `<div class="rows plain">${l.slice().sort((x, y) => val(y) - val(x)).map(prod).join('')}</div>`, '', true)).join('');
    return coll(`acc-${key}`, `${esc(label)} <small class="muted gsum">${money(sum(inCat.map(val)))}</small> <small class="muted">${plats.length} platform${plats.length === 1 ? '' : 's'}</small>`, `<div class="invgrp">${body}</div>`);
  }).join('');
}

export function accounts(db) {
  const bal = balances(db), nw = netWorth(db);
  const allShown = live(db.accounts).filter((a) => !a.archived);
  const invAccts = allShown.filter(inInvestAcct);          // investments live in their own tab; here they are one separate block
  const side = view.side === 'liabs' ? 'liabs' : 'assets';                 // the switch under the cards: only one of the two lists is drawn
  const nonInv = allShown.filter((a) => !inInvestAcct(a));
  const shown = nonInv.filter((a) => (side === 'liabs') === isLiability(a));
  const hidden = live(db.accounts).length - allShown.length;
  const val = (a) => baseOf(db, a, bal.get(a.id) || 0);
  const grp = view.sort === 'cat' ? 'class' : view.group;             // sorting by category groups assets and debts, then sorts inside each group by the second choice
  const key = view.sort === 'cat' ? (view.then || 'high') : view.sort;
  const cmp = key === 'name' ? (a, b) => a.name.localeCompare(b.name)
    : key === 'low' ? (a, b) => val(a) - val(b) || a.name.localeCompare(b.name)
      : (a, b) => val(b) - val(a) || a.name.localeCompare(b.name);
  let groups;
  if (grp === 'cur') {
    const m = new Map(); for (const a of shown) { if (!m.has(a.cur)) m.set(a.cur, []); m.get(a.cur).push(a); }
    groups = [...m.entries()].map(([k, list]) => ({ key: 'cur-' + k, title: k, list, native: k, total: sum(list.map((a) => bal.get(a.id) || 0)), base: sum(list.map(val)) }))
      .sort((a, b) => (a.title === HOME ? -1 : b.title === HOME ? 1 : b.base - a.base));
  } else if (grp === 'exchange') {
    const m = new Map(); for (const a of shown) { const k = a.exchange || 'No exchange'; if (!m.has(k)) m.set(k, []); m.get(k).push(a); }
    groups = [...m.entries()].map(([k, list]) => ({ key: 'ex-' + k, title: k, list, native: null, total: sum(list.map(val)), base: sum(list.map(val)) }))
      .sort((a, b) => (a.title === 'No exchange') - (b.title === 'No exchange') || b.base - a.base);
  } else if (grp === 'class' && view.sort === 'cat') {
    // assets and debts first, then each kind of account inside (Cash, Bank, E-wallet…)
    groups = [];
    for (const top of ['Assets', 'Liabilities']) {
      const inTop = shown.filter((a) => (top === 'Liabilities') === isLiability(a));
      const kinds = [...new Set(inTop.map((a) => a.type))].sort((x, y) => (typeOrder.indexOf(x) < 0 ? 99 : typeOrder.indexOf(x)) - (typeOrder.indexOf(y) < 0 ? 99 : typeOrder.indexOf(y)));
      for (const k of kinds) { const list = inTop.filter((a) => a.type === k); groups.push({ key: 'cls-' + top + '-' + k, title: typeNames[k] || k, list, native: null, total: sum(list.map(val)), base: sum(list.map(val)), top }); }
    }
  } else if (grp === 'class') {
    const cls = (a) => {
      if (isLiability(a)) return a.type === 'card' ? 'Credit cards' : (a.type === 'loan' || a.loan) ? 'Loans and money owed' : 'Other debts';
      return ['invest', 'crypto'].includes(a.type) ? 'Investments and crypto' : a.type === 'asset' ? 'Property and other assets' : a.type === 'owed' ? 'Money owed to me' : 'Cash and bank';
    };
    const order = [['Assets', ['Cash and bank', 'Investments and crypto', 'Property and other assets', 'Money owed to me']], ['Liabilities', ['Credit cards', 'Loans and money owed', 'Other debts']]];
    const m = new Map(order.flatMap(([, ks]) => ks).map((k) => [k, []])); for (const a of shown) m.get(cls(a)).push(a);
    groups = []; for (const [top, ks] of order) for (const k of ks) { const list = m.get(k); if (list.length) groups.push({ key: 'cls-' + k, title: k, list, native: null, total: sum(list.map(val)), base: sum(list.map(val)), top }); }
  } else if (grp === 'type') {
    const m = new Map(); for (const a of shown) { if (!m.has(a.type)) m.set(a.type, []); m.get(a.type).push(a); }
    groups = [...m.entries()].map(([k, list]) => ({ key: 'type-' + k, title: typeNames[k] || k, list, native: null, total: sum(list.map(val)), base: sum(list.map(val)), t: k }))
      .sort((a, b) => (typeOrder.indexOf(a.t) - typeOrder.indexOf(b.t)));
  } else groups = [{ key: 'all', title: 'All Accounts', list: shown, native: null, total: sum(shown.map(val)), base: sum(shown.map(val)) }];
  const sp = spendable(db, bal);
  const rowFor = (a) => {
    const v = bal.get(a.id) || 0, c = a.type === 'card' ? cardInfo(db, a, v) : null;
    const meta = [typeNames[a.type] || a.type];
    if (rateAt(a, today()) > 0 || hasRate(a)) meta.push(`${rateAt(a, today())}% a year`);
    if (c && c.due && c.owed > 0) meta.push(c.days === 0 ? 'due today' : `due in ${c.days}d`);
    if (!a.include && !isLiability(a)) meta.push('not in spendable');
    for (const g of goalsOn(db, a.id)) meta.push(`saving for ${g.name}`);
    const bar = c && c.limit ? `<span class="util ${c.used >= 80 ? 'hot' : c.used >= 50 ? 'mid' : ''}" role="img" aria-label="${c.used}% of limit used"><i${wStyle(c.used)}></i></span>` : '';
    return `${button({ html: `<i class="badge sm"${bgStyle(groupColor(a.type))}>${acctPic(a)}</i>
      <span class="rmain"><strong>${esc(a.name)}</strong><small>${esc(meta.join(' · '))}</small>${bar}</span>
      <span class="ramt"><b class="${v < 0 ? 'neg' : ''}">${money(v, a.cur)}</b>${eq(v, a.cur, rateFor(db, a.cur)) ? `<small>${eq(v, a.cur, rateFor(db, a.cur))}</small>` : ''}</span>`, kind: 'plain', cls: 'row acct', act: 'acct', attr: { 'data-id': a.id } })}`;
  };
  // people who owe you nothing wait behind "Show more", so the list stays short; totals still count every account
  const rowsOf = (list) => { const paid = (a) => isOwed(a) && Math.abs(bal.get(a.id) || 0) < 0.005, rows = (l) => `<div class="rows plain">${l.map(rowFor).join('')}</div>`, all = list.slice().sort(cmp), done = all.filter(paid);
    return done.length ? `${rows(all.filter((a) => !paid(a)))}<details class="needmore"><summary>Show ${done.length} with nothing owed</summary>${rows(done)}</details>` : rows(all); };
  // when grouped by exchange, each group can be renamed on all its accounts at once
  const exBtn = (g) => (grp === 'exchange' && g.key.startsWith('ex-') && g.title !== 'No exchange' ? `${button({ label: 'Rename', kind: 'link', size: 'sm', act: 'inv-rename', attr: { 'data-ex': g.title } })}` : '');
  const secOf = (g) => coll(g.key, `${esc(g.title)} <small class="muted gsum">${g.native ? money(g.total, g.native) : money(g.top === 'Liabilities' ? Math.abs(g.total) : g.total)}</small>`,
    rowsOf(g.list), exBtn(g));
  const sections = grp === 'class' ? ['Assets', 'Liabilities'].map((top) => { const gs = groups.filter((g) => g.top === top); if (!gs.length) return ''; const all = gs.flatMap((g) => g.list), tot = top === 'Assets' ? sum(all.map((a) => Math.max(0, val(a)))) : sum(groups.flatMap((g) => g.list).map((a) => Math.max(0, -val(a))));   // the same rule as Net worth: what is above zero is an asset, what is below zero is a debt
    return `<section class="topgrp ${top === 'Assets' ? 'assets' : 'liabs'}"><div class="tophead"><h2>${top}</h2><b>${money(Math.abs(tot))}</b></div><p class="hint">${top === 'Assets' ? `What you own: cash, bank, property${invAccts.length ? '. Investments are listed below and are added in the Assets of the Net worth card.' : '.'}` : 'What you owe: credit cards, loans, money owed.'}</p>${gs.map(secOf).join('')}</section>`; }).join('') : groups.map((g) => coll(g.key, `${esc(g.title)} <small class="muted gsum">${g.native ? money(g.total, g.native) : money(g.total)}</small>`,
    rowsOf(g.list), exBtn(g))).join('');
  const segs = (name, opts, cur) => `<div class="segm" role="group" aria-label="${name}">${opts.map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${cur === v ? 'on' : ''}`, act: 'aview', pressed: cur === v, attr: { 'data-k': name, 'data-v': v } })}`).join('')}</div>`;
  return `${hdr('Accounts', `${button({ html: '<span>Investments</span><span aria-hidden="true">›</span>', kind: 'plain', cls: 'navjump nj-inv', act: 'open-inv-accounts', aria: 'Open Investments, Accounts' })} ${button({ label: 'Loan planner', kind: 'ghost', size: 'sm', act: 'loan-plan' })} ${button({ label: 'Loan setup', kind: 'ghost', size: 'sm', act: 'loan-wizard' })} ${button({ label: 'Bills', kind: 'ghost', size: 'sm', act: 'bills-open' })} `, { below: true, beside: button({ label: 'Add account', kind: 'primary', size: 'sm', act: 'acct-new', cls: 'hdr-add' }) })}
    ${reminderBanner(db)}
    ${look().design === 'legacy' ? `<section class="nwcard">${button({ html: `<span>Net worth</span><b class="${nw.net < 0 ? 'neg' : ''}">${money(nw.net)}</b>
      <small>Assets ${money(nw.assets)} · Debts ${money(nw.debts)}</small>
      ${nw.assets + nw.debts > 0 ? `<span class="nwbar" role="img" aria-label="Assets against debts"><i${wStyle(Math.round(nw.assets / (nw.assets + nw.debts) * 100))}></i></span>` : ''}`, kind: 'plain', cls: 'nwmain', act: 'nw', aria: 'Net worth details' })}
      <div class="nwside">${button({ html: `<span>Spendable now</span><b>${money(sp)}</b>`, kind: 'plain', cls: 'nwsp', act: 'acct-sp' })}
      ${earnedBtn(db, inInvestAcct)}</div></section>` : `<section class="nwcard t1nw">${button({ html: `<span class="nwk">Net worth</span><b class="nwv ${nw.net < 0 ? 'neg' : ''}">${money(nw.net)}</b>
      <span class="nwrow"><i class="nwdot up"></i>Assets: <b>${money(nw.assets)}</b></span><span class="nwrow"><i class="nwdot dn"></i>Debts: <b>${money(nw.debts)}</b></span>
      ${nw.assets + nw.debts > 0 ? `<span class="nwbar" role="img" aria-label="Assets against debts"><i${wStyle(Math.round(nw.assets / (nw.assets + nw.debts) * 100))}></i></span>` : ''}`, kind: 'plain', cls: 'nwmain', act: 'nw', aria: 'Net worth details' })}
      <div class="nwside">${button({ html: `<span class="nwk">Spendable now</span><b class="nwv">${money(sp)}</b>`, kind: 'plain', cls: 'nwsp', act: 'acct-sp' })}
      ${earnedBtn(db, inInvestAcct)}</div></section>`}
    ${nw.missing ? `<p class="hint">Some accounts have no exchange rate yet, so they are left out of these totals. Set rates in Settings.</p>` : ''}
    <div class="accside">${sideSwitch(side, nonInv.filter((a) => !isLiability(a)).length + (invAccts.length ? 1 : 0), nonInv.filter((a) => isLiability(a)).length)}</div>
    <div class="aview compact"><label>Group <select data-aview="group" aria-label="Group accounts by">${[['class', 'Assets / debts'], ['cur', 'Currency'], ['type', 'Category'], ['exchange', 'Exchange'], ['none', 'None']].map(([v, l]) => `<option value="${v}" ${grp === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Sort <select data-aview="sort" aria-label="Sort accounts">${[['high', 'High → low'], ['low', 'Low → high'], ['name', 'A–Z'], ['cat', 'Category']].map(([v, l]) => `<option value="${v}" ${view.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${view.sort === 'cat' ? `<label>Then <select data-aview="then" aria-label="Sort inside each category">${[['high', 'High → low'], ['low', 'Low → high'], ['name', 'A–Z']].map(([v, l]) => `<option value="${v}" ${(view.then || 'high') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}</div>
    ${sections || (invAccts.length || side === 'liabs' ? '' : '<p class="empty">No accounts yet. Tap “Add account” and start with the money you have today, for example your wallet or a bank account.</p>')}
    ${side === 'assets' && invAccts.length ? invCards(invAccts, val, db, bal) : ''}
    ${side === 'liabs' && !shown.length ? '<p class="empty">No liabilities. Credit cards, loans and money you owe will be listed here.</p>' : ''}
    ${hidden ? `<p class="muted center">${hidden} archived ${hidden === 1 ? 'account' : 'accounts'}. ${button({ label: 'View archived', kind: 'chip', act: 'acct-archived' })}</p>` : ''}
    ${appMode(db) === 'simple' ? '' : netWorthStats(db)}`;
}
document.addEventListener('change', (e) => { const el = e.target.closest && e.target.closest('select[data-aview]'); if (el) { view[el.dataset.aview] = el.value; saveView(); render(); } });
ACT.accside = (el) => { view.side = el.dataset.v; saveView(); render(); };
ACT.aview = (el) => { view[el.dataset.k] = el.dataset.v; saveView(); render(); };
// move an asset to another wallet of the same platform in one tap (the name follows when it carried the wallet)
ACT['wallet-move'] = async (el) => {
  const db = get(), a = db.accounts.find((x) => x.id === el.dataset.id); if (!a) return;
  let w = el.dataset.w;
  if (w === '__new') { w = (await promptDialog('New wallet', '', { okLabel: 'Move', hint: 'For example: Launchpool, Savings, Copy trading' }))?.trim(); if (!w) return; }
  const old = walletOf(a); if (w.toLowerCase() === old.toLowerCase()) return;
  if (w.toLowerCase() === 'earn' && !isEarnAcct(a)) { toast(EARN_BLOCK, { ms: 9000 }); return; }
  if (db.accounts.some((x) => !x.deleted && x.id !== a.id && x.cur === a.cur && (x.exchange || '').toLowerCase() === (a.exchange || '').toLowerCase() && walletOf(x).toLowerCase() === w.toLowerCase())) { toast(`${a.exchange} already has ${a.cur} in ${w}. Open that one instead.`); return; }
  commit((d) => { const x = d.accounts.find((q) => q.id === a.id); const pre = `${x.exchange}${old === 'Spot' ? '' : ' ' + old} `; if (x.name.startsWith(pre)) x.name = `${x.exchange}${w === 'Spot' ? '' : ' ' + w} ${x.name.slice(pre.length)}`; x.wallet = w; stamp(x); });
  toast(`Moved to ${w}.`);
};
// move coins between two wallets of one platform (Spot, Earn…): they are separate balances, so it is a transfer between two accounts.
// The account in the other wallet is made when it does not exist yet.
ACT['wallet-xfer'] = async (el) => {
  const db = get(), a = db.accounts.find((x) => x.id === el.dataset.id), w = el.dataset.w; if (!a || !w) return;
  const ex = (a.exchange || '').toLowerCase(), same = (x) => !x.deleted && x.cur === a.cur && (x.exchange || '').toLowerCase() === ex && walletOf(x).toLowerCase() === w.toLowerCase();
  let to = db.accounts.find(same);
  if (!to) {
    const old = walletOf(a), pre = `${a.exchange}${old === 'Spot' ? '' : ' ' + old} `, nid = uid();
    const name = a.name.startsWith(pre) ? `${a.exchange}${w === 'Spot' ? '' : ' ' + w} ${a.name.slice(pre.length)}` : `${a.name} ${w}`;
    commit((d) => { d.accounts.push(stamp({ id: nid, name, wallet: w, cur: a.cur, type: a.type, assetType: a.assetType, market: a.market, exchange: a.exchange, open: 0, include: false, archived: false, invtab: true })); });
    to = get().accounts.find((x) => x.id === nid); toast(`Made ${name} for the move.`);
  }
  const { openEntry } = await import('./entry.js');
  openEntry({ preset: { kind: 'transfer', acct: a.id, toAcct: to.id } });
};
ACT['earn-toggle'] = (el) => { const cur = get().accounts.find((q) => q.id === el.dataset.id), on = !(cur && cur.earn && cur.earn.on); commit((d) => { const x = d.accounts.find((q) => q.id === el.dataset.id); if (!x) return; x.earn = { ...(x.earn || {}), on }; stamp(x); }); import('./earn.js').then((m) => { commit((d) => { m.runEarn(d); }); }); };
ACT['acct-sp'] = () => toast('Spendable counts cash, bank, e-wallet and card accounts marked “Count in spendable total”.');

// ---------- net worth ----------
ACT.nw = () => openNetWorth();
function openNetWorth() {
  const s = sheet('<div id="nw"></div>', { title: 'Net Worth', wide: true });
  const db = get(), nw = netWorth(db);
  const byType = new Map();
  for (const i of nw.items) { const k = i.a.type; byType.set(k, (byType.get(k) || 0) + i.base); }
  const types = [...byType.entries()].sort((a, b) => b[1] - a[1]);
  const maxT = Math.max(1, ...types.map(([, v]) => Math.abs(v)));
  // net worth at each of the last 12 month ends (today's exchange rates)
  const pts = [];
  for (let i = 11; i >= 0; i--) {
    const ym = shiftMonth(thisMonth(), -i), last = i === 0 ? '9999-12-31' : ym + '-31 23:59:59';
    const b = balances(db, last);
    let v = 0; for (const a of live(db.accounts)) v += (b.get(a.id) || 0) * (homeFx(db, a.cur) || 0);
    pts.push({ ym, v });
  }
  const mx = Math.max(1, ...pts.map((p) => Math.abs(p.v))), W = 320, H = 110, bw = W / pts.length, mid = pts.some((p) => p.v < 0) ? 70 : H - 18;
  const bars = pts.map((p, i) => {
    const h = Math.abs(p.v) / mx * (mid - 8);
    return `<g data-tip="${esc(`${monthLabel(p.ym)}: ${money(p.v)}`)}"><rect x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent"/>
      <rect x="${i * bw + 4}" y="${p.v >= 0 ? mid - h : mid}" width="${bw - 8}" height="${Math.max(h, 1)}" rx="2" fill="${p.v >= 0 ? (i === 11 ? 'var(--line)' : 'var(--bar)') : 'var(--bad)'}"/>
      <text x="${i * bw + bw / 2}" y="${H - 3}" text-anchor="middle" class="axis">${monthLabel(p.ym).slice(0, 1)}</text></g>`;
  }).join('');
  const rowOf = (i) => `${button({ html: `<i class="badge sm"${bgStyle(groupColor(i.a.type))}>${acctPic(i.a)}</i>
    <span class="rmain"><strong>${esc(i.a.name)}</strong><small>${esc(typeNames[i.a.type] || i.a.type)}</small></span>
    <span class="ramt"><b class="${i.base < 0 ? 'neg' : ''}">${money(i.base)}</b>${i.a.cur !== HOME ? `<small>${money(i.v, i.a.cur)}</small>` : ''}</span>`, kind: 'plain', cls: 'row acct', act: 'acct', attr: { 'data-id': i.a.id } })}`;
  s.el.querySelector('#nw').innerHTML = `
    <div class="gdhead"><b class="big ${nw.net < 0 ? 'neg' : ''}">${money(nw.net)}</b><span class="muted">Assets ${money(nw.assets)} − debts ${money(nw.debts)}, in ${HOME} at your current rates.</span></div>
    <h3>Last 12 months <small class="muted">(today’s rates · tap a bar)</small></h3>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net worth at each month end"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="var(--rule)"/>${bars}</svg>
    <h3>By Kind</h3>${types.map(([k, v]) => `<div class="gbar" data-tip="${esc(`${typeNames[k] || k}: ${money(v)}`)}"><i class="badge sm"${bgStyle(groupColor(k))}>${groupLetter(typeNames[k] || k)}</i>
      <div class="gmain"><div class="gtop"><span>${esc(typeNames[k] || k)}</span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></div><div class="track"><div class="fill" style="width:${Math.abs(v) / maxT * 100}%;background:${v < 0 ? 'var(--bad)' : groupColor(k)}"></div></div></div></div>`).join('')}
    <h3>Assets</h3><div class="rows plain">${nw.items.filter((i) => i.base > 0).sort((a, b) => b.base - a.base).map(rowOf).join('') || '<p class="empty">None yet.</p>'}</div>
    <h3>Debts</h3><div class="rows plain">${nw.items.filter((i) => i.base < 0).sort((a, b) => a.base - b.base).map(rowOf).join('') || '<p class="empty">None.</p>'}</div>
    <p class="hint">Houses, vehicles and investments: add them as an account of type Asset or Investment, then use “Update value” on the account whenever the worth changes. The change is kept out of your income and spending.</p>`;
}

// ---------- account detail ----------
ACT.acct = (el) => openAccountDetail(el.dataset.id);
// a card reminder goes straight to the payment window (a debt payment: lowers what you owe, never counted as spending)
ACT['card-pay'] = (el) => { const db = get(), a = db.accounts.find((x) => x.id === el.dataset.id); if (!a) return; const c = cardInfo(db, a, balances(db).get(a.id)), other = db.accounts.find((x) => !x.deleted && !x.archived && x.type !== 'card' && x.cur === a.cur) || db.accounts.find((x) => !x.deleted && !x.archived && x.type !== 'card');
  openEntry({ preset: { kind: 'transfer', debt: true, toAcct: a.id, acct: other ? other.id : '', amount: String(Math.round((c.dueAmount > 0.005 ? c.dueAmount : c.owed) * 100) / 100) } }); };
ACT['acct-new'] = () => openAccount(null);

// a new transfer from an account page: this account on its usual side, the usual other account on the other side.
// Cards and loans usually receive money, otherwise the most used route decides (this account can be the receiver).
export const inInvestAcct = (a) => !!a && !a.archived && (a.type === 'crypto' || a.type === 'invest' || !!a.invtab);
export function transferPreset(db, id) {
  const a = db.accounts.find((x) => x.id === id), h = transferHints(db), ok = (x) => { const o = db.accounts.find((q) => q.id === x); return o && !o.deleted && !o.archived; };
  const mine = h.routes.filter((r) => (r.from === id && ok(r.to)) || (r.to === id && ok(r.from))).sort((x, y) => y.n - x.n || (x.last < y.last ? 1 : -1))[0];
  // the account you opened is always the From side; the usual other side of your past transfers is suggested as To
  if (mine) return mine.from === id ? { kind: 'transfer', acct: id, toAcct: mine.to, ...(mine.amount ? { amount: String(mine.amount) } : {}) } : { kind: 'transfer', acct: id, toAcct: mine.from };
  if (a && ['card', 'loan'].includes(a.type)) return { kind: 'transfer', toAcct: id, acct: (db.accounts.find((x) => !x.deleted && !x.archived && x.id !== id && x.include) || {}).id || '' };
  return { kind: 'transfer', acct: id };
}
export function openAccountDetail(id) {
  const s = sheet('<div id="ad"></div>', { title: 'Account', wide: true });
  const root = s.el.querySelector('#ad');
  const st = { range: 90, more: 25, from: '', to: '', type: 'all' };
  const draw = () => {
    const db = get(), a = db.accounts.find((x) => x.id === id);
    if (!a || a.deleted) { s.close(); return; }
    const bal = balances(db).get(id) || 0, r = homeFx(db, a.cur);
    const hist = accountHistory(db, id);                         // newest first
    const dayOf = (h) => (a.type === 'card' ? postedDay(h.t) : h.t.date.slice(0, 10));           // a card entry counts on the day it was posted
    const inRange = (h) => (!st.from || dayOf(h) >= st.from) && (!st.to || dayOf(h) <= st.to);
    const typeOk = (h) => st.type === 'all' || (st.type === 'in' && h.d > 0 && h.t.kind !== 'transfer') || (st.type === 'out' && h.d < 0 && h.t.kind !== 'transfer') || (st.type === 'tr' && h.t.kind === 'transfer');
    // a fee that belongs to a trade or transfer shown on the same account is folded into that row (its amount and balance follow)
    const kidsInfo = tradeKids(db), idx = new Map(hist.map((h, i) => [h.t.id, i])), absorbed = new Map(), hidden = new Set();
    for (const h of hist) { const par = kidsInfo.parentOf.get(h.t.id); if (par && idx.has(par.id)) { hidden.add(h.t.id); if (!absorbed.has(par.id)) absorbed.set(par.id, []); absorbed.get(par.id).push(h); } }
    const ranged = hist.filter(inRange), shownH = ranged.filter(typeOk).filter((h) => !hidden.has(h.t.id));
    const rsum = { inc: 0, exp: 0, tin: 0, tout: 0 };
    for (const h of ranged) { if (h.t.kind === 'transfer') { if (h.d > 0) rsum.tin += h.d; else rsum.tout -= h.d; } else if (h.d > 0) rsum.inc += h.d; else rsum.exp -= h.d; }
    const closeBal = ranged.length ? ranged[0].bal : null, openBal = ranged.length ? ranged[ranged.length - 1].bal - ranged[ranged.length - 1].d : null;
    const cm = catMap(db);
    const ym = thisMonth();
    const monthRows = hist.filter((h) => h.t.date.startsWith(ym));
    const inM = sum(monthRows.filter((h) => h.d > 0).map((h) => h.d)), outM = sum(monthRows.filter((h) => h.d < 0).map((h) => -h.d));
    // day-by-day balance for the chart
    const t0 = today(), days = st.range === 0 ? Math.min(730, Math.max(30, hist.length ? Math.round((new Date(t0) - new Date(hist[hist.length - 1].t.date.slice(0, 10))) / DAY_MS) + 1 : 30)) : st.range;
    const series = [];
    const asc = hist.slice().reverse();
    const od = openDates(db).get(a.id) || '', openV = a.open || 0; let k = 0, cum = 0;
    const startDay = new Date(new Date(t0).getTime() - (days - 1) * DAY_MS);
    const val = (dstr) => (od && dstr < od ? 0 : openV) + cum;                 // the opening balance counts from its own date
    for (; k < asc.length && asc[k].t.date.slice(0, 10) < startDay.toISOString().slice(0, 10); k++) cum += asc[k].d;
    for (let i = 0; i < days; i++) {
      const dstr = new Date(startDay.getTime() + i * DAY_MS).toISOString().slice(0, 10);
      while (k < asc.length && asc[k].t.date.slice(0, 10) <= dstr) { cum += asc[k].d; k++; }
      series.push({ d: dstr, v: val(dstr) });
    }
    const W = 320, H = 110, lo = Math.min(...series.map((x) => x.v), 0), hi = Math.max(...series.map((x) => x.v), 0.0001), span = hi - lo || 1;
    const X = (i) => 4 + i / Math.max(1, series.length - 1) * (W - 8), Y = (v) => H - 8 - (v - lo) / span * (H - 20);
    const pts = series.map((x, i) => [+X(i).toFixed(1), +Y(x.v).toFixed(1), dayLabel(x.d + ' 00:00:00'), fmt(x.v, a.cur)]);
    const path = series.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.v).toFixed(1)}`).join('');
    const area = `${path}L${X(series.length - 1).toFixed(1)} ${Y(lo).toFixed(1)}L${X(0).toFixed(1)} ${Y(lo).toFixed(1)}Z`;
    const card = a.type === 'card' ? cardInfo(db, a, bal) : null;
    const mineInt = hasRate(a) ? db.txs.filter((t) => !t.deleted && t.auto && t.kind === 'income' && (t.acct === a.id || String(t.id).startsWith(`int-${a.id}-`))) : [], earned = sum(mineInt.map((t) => t.amount)), earnedYr = sum(mineInt.filter((t) => String(t.date).startsWith(String(today()).slice(0, 4))).map((t) => t.amount)), taxed = sum(mineInt.map((t) => t.tax || 0)), taxPct = interestTaxPct(a);
    const perDay = rateAt(a, today()) > 0 && bal > 0 ? bal * dailyRate(rateAt(a, today())) * (1 - taxPct / 100) : 0;
    const openRowHtml = (o) => `<div class="row openrow"><i class="badge sm bg-line">O</i><span class="rmain"><strong>Opening balance</strong><small>${dayLabel(o.date + ' 00:00:00')} · starting amount of this account</small></span><span class="ramt ${o.amount >= 0 ? 'income' : 'expense'}"><b>${money(o.amount, a.cur)}</b></span></div>`;
    const cd = a.archived ? (a.closeDate || '') : '';
    const closeRowHtml = () => `<div class="row openrow"><i class="badge sm bg-line">C</i><span class="rmain"><strong>Account closed</strong><small>${dayLabel(cd + ' 00:00:00')} · history kept, reopen any time</small></span><span class="ramt"><b>${money(bal, a.cur)}</b></span></div>`;
    const showClose = !!cd && st.type === 'all' && (!st.from || cd >= st.from) && (!st.to || cd <= st.to);
    const showOpen = hist.opening && st.type === 'all' && (!st.from || hist.opening.date >= st.from) && (!st.to || hist.opening.date <= st.to);
    const rowOf = (h) => {
      const t = h.t, c = cm.get(t.cat), tr = t.kind === 'transfer';
      const other = tr ? (t.acct === id ? (db.accounts.find((x) => x.id === t.toAcct) || {}).name : (db.accounts.find((x) => x.id === t.acct) || {}).name) : '';
      const title = t.name || (c ? c.name : tr ? 'Transfer' : 'Entry');
      const kids = absorbed.get(t.id) || [], feeD = kids.reduce((m, k) => m + k.d, 0), top = kids.reduce((m, k) => (idx.get(k.t.id) < idx.get(t.id) && idx.get(k.t.id) < m.i ? { i: idx.get(k.t.id), bal: k.bal } : m), { i: idx.get(t.id), bal: h.bal });
      const dShow = h.d + feeD, balShow = top.bal;
      const feeTxt = kids.length ? kids.map((k) => `fee ${money(k.t.amount, k.t.cur)}`).join(', ') : (t.fee > 0 ? `fee ${money(t.fee, t.feeCur || t.cur)}` : '');
      const sub = `${dayLabel(t.date)} · ${tr ? (t.acct === id ? 'to ' : 'from ') + esc(other || '?') : esc(c ? c.name : 'No category')}${t.auto || t.autoDebt ? ' · automatic' : ''}${t.posted && t.posted > String(t.date).slice(0, 10) ? ' · posted ' + esc(dayLabel(t.posted + ' 00:00:00').split(',')[0]) : ''}${feeTxt ? ' · ' + esc(feeTxt) : ''}`, tb = tagBits(t);
      return `${button({ html: `<i class="badge sm"${bgStyle(tr ? 'var(--xfer)' : groupColor(c ? c.group : 'Uncategorized'))}>${tr || !c ? groupLetter(tr ? 'Transfer' : 'U') : catIcon(c)}</i>
        <span class="rmain"><strong>${esc(title)}${tb.pill}</strong><small>${sub}${tb.line ? ' · ' + tb.line : ''}</small><small class="eff">${effectLine(t, null)}</small></span>
        <span class="ramt ${dShow >= 0 ? 'income' : 'expense'}"><b>${dShow >= 0 ? '+' : ''}${money(dShow, a.cur)}</b><small>${money(balShow, a.cur)}</small></span>`, kind: 'plain', cls: 'row', act: 'edit', attr: { 'data-id': t.id } })}`;
    };
    const listed = shownH.slice(0, st.more); let rowsHtml = '', placed = !showOpen;
    let cPlaced = !showClose;
    for (const h of listed) { if (!cPlaced && h.t.date.slice(0, 10) <= cd) { rowsHtml += closeRowHtml(); cPlaced = true; } if (!placed && h.t.date.slice(0, 10) < hist.opening.date) { rowsHtml += openRowHtml(hist.opening); placed = true; } rowsHtml += rowOf(h); }
    if (!cPlaced && shownH.length <= st.more) rowsHtml += closeRowHtml();
    if (!placed && shownH.length <= st.more) rowsHtml += openRowHtml(hist.opening);
    const openLine = hist.opening ? `<p class="hint openline">Opening balance ${money(hist.opening.amount, a.cur)} on ${dayLabel(hist.opening.date + ' 00:00:00')} ${button({ label: 'change', kind: 'link', attr: { 'data-ad': 'edit' } })}</p>` : '';
    root.innerHTML = `
      <div class="gdhead"><span class="muted">${esc(typeNames[a.type] || a.type)} · ${a.cur}</span><b class="big ${bal < 0 ? 'neg' : ''}">${money(bal, a.cur)}</b>
        ${a.cur !== HOME && r ? `<span class="muted">≈ ${money(bal * r)} at ${fmt(r, HOME)} per ${a.cur}</span>` : ''}<strong class="adname">${esc(a.name)}</strong></div>
      ${openLine}${cd ? `<p class="hint openline">Closed on ${dayLabel(cd + ' 00:00:00')} ${button({ label: 'change', kind: 'link', attr: { 'data-ad': 'edit' } })}</p>` : ''}
      <div class="btnrow tight${a.exchange && walletOf(a) === 'Earn' ? ' earnacts' : ''}">${isEarnAcct(a) ? '' : button({ label: 'Add entry', kind: 'primary', size: 'sm', attr: { 'data-ad': 'add' } })}${isLiability(a) ? `${button({ label: 'Add charge', kind: 'ghost', size: 'sm', act: 'loan-charge', attr: { 'data-id': a.id } })}` : ''}
        ${['asset', 'invest', 'other'].includes(a.type) ? button({ label: 'Update value', kind: 'ghost', size: 'sm', attr: { 'data-ad': 'reval' } }) : ''}
        ${button({ label: 'Edit', kind: 'ghost', size: 'sm', attr: { 'data-ad': 'edit' } })}${button({ label: 'Change type', kind: 'ghost', size: 'sm', attr: { 'data-ad': 'reclass' } })}${a.exchange && a.type === 'crypto' && walletOf(a) === 'Earn' ? `${button({ label: 'Subscription Settings', kind: 'ghost', size: 'sm', act: 'earn-open', attr: { 'data-id': a.id } })}${button({ label: 'APR Changes', kind: 'ghost', size: 'sm', act: 'earn-open', attr: { 'data-id': a.id, 'data-focus': 'apr' } })}<label class="switch" aria-label="Subscription Settings On or Off"><input type="checkbox" data-act="earn-toggle" data-id="${a.id}" ${a.earn && a.earn.on ? 'checked' : ''}><span>${a.earn && a.earn.on ? 'On' : 'Off'}</span></label>` : ''}</div>
      ${a.exchange ? `<details class="wmove"><summary class="muted">Wrong wallet on ${esc(a.exchange)}? Change this account’s wallet</summary><div class="chips">${[...new Set([...WALLETS, ...db.accounts.filter((x) => !x.deleted && x.exchange === a.exchange).map(walletOf)])].map((w) => `${button({ label: w, kind: 'chip', cls: `${walletOf(a) === w ? 'on' : ''}`, act: 'wallet-move', pressed: walletOf(a) === w, attr: { 'data-id': a.id, 'data-w': w } })}`).join('')}${button({ label: '+ New wallet', kind: 'chip', act: 'wallet-move', attr: { 'data-id': a.id, 'data-w': '__new' } })}</div></details>` : ''}
      <div class="rangebar segm" role="group" aria-label="Chart range">${[[30, '30 days'], [90, '90 days'], [365, '1 year'], [0, 'All']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${st.range === v ? 'on' : ''}`, pressed: st.range === v, attr: { 'data-ad': 'range', 'data-v': v } })}`).join('')}</div>
      <svg class="chart scrub" data-pts="${esc(JSON.stringify(pts))}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance over time. Touch and drag to read each day.">
        <path d="${area}" fill="var(--tint)"/><path d="${path}" fill="none" stroke="var(--line)" stroke-width="2.4" stroke-linejoin="round"/></svg>
      <p class="hint tap">Touch and drag along the line to read the balance on each day.</p>
      <div class="facts"><div><span>In this month</span><b class="in">${money(inM, a.cur)}</b></div><div><span>Out this month</span><b>${money(outM, a.cur)}</b></div><div><span>Entries</span><b>${hist.length}</b></div></div>
      ${assetPerfHtml(db, a)}
      ${accountStats(db, a)}
      ${card ? `${uiCard({ kind: 'cardbox', tag: 'div', body: `<h3>Credit Card</h3>
        <div class="facts"><div><span>Owed</span><b>${money(card.owed, a.cur)}</b></div><div><span>Limit</span><b>${card.limit ? money(card.limit, a.cur) : '—'}</b></div><div><span>Available</span><b>${card.avail != null ? money(Math.max(0, card.avail), a.cur) : '—'}</b></div></div>
        ${card.limit ? `<span class="util big ${card.used >= 80 ? 'hot' : card.used >= 50 ? 'mid' : ''}" role="img" aria-label="${card.used}% used"><i${wStyle(card.used)}></i></span><p class="hint">${card.used}% of the limit is used. Staying under about 30% is easier on your credit.</p>` : '<p class="hint">Add the credit limit in Edit to see how much is used.</p>'}
        ${card.stmt ? `<p class="hint">Statement date: <strong>${dayLabel(card.stmt + ' 00:00:00')}</strong>. Owed at the statement ${money(card.owedAtStmt, a.cur)}, paid since ${money(card.paid, a.cur)}.</p>` : '<p class="hint">Add the statement day in Edit to track each billing cycle.</p>'}
        ${card.due ? `<p>${card.dueAmount > 0.005 ? `Amount due: <strong>${money(card.dueAmount, a.cur)}</strong> by <strong>${dayLabel(card.due + ' 00:00:00')}</strong> (${card.overdue ? 'overdue' : card.days === 0 ? 'today, until midnight' : card.days + ' days'}).` : `Paid in full for this cycle. Next due date ${dayLabel(card.due + ' 00:00:00')}.`}</p>` : '<p class="hint">Add the due day in Edit to get reminders.</p>'}
        <div class="btnrow tight">${card.owed > 0.005 ? button({ label: 'Pay card', kind: 'primary', size: 'sm', attr: { 'data-ad': 'pay' } }) : ''}${card.due ? button({ label: 'Add reminders to my calendar (.ics)', kind: 'ghost', size: 'sm', attr: { 'data-ad': 'ics' } }) : ''}</div>
        <p class="hint">Paying moves money from one of your accounts into the card. It lowers what you owe and is not counted as spending a second time.</p>` })}` : ''}
      ${(a.type === 'loan' || a.loan) ? loanBox(db, a, money) : ''}
      ${a.type === 'card' && a.limits && a.limits.length > 1 ? `${uiCard({ kind: 'cardbox', tag: 'div', body: `<h3>Credit Limit History</h3><ul class="calfacts">${[...a.limits].reverse().map((l, i, arr) => { const nx = arr[i + 1]; return `<li><span>${l.date ? esc(l.date) : 'Earlier'}</span><b>${money(l.limit, a.cur)}${nx ? ` <small class="${l.limit >= nx.limit ? 'in' : 'neg'}">${l.limit >= nx.limit ? '+' : '−'}${money(Math.abs(l.limit - nx.limit), a.cur)}</small>` : ''}</b></li>`; }).join('')}</ul>` })}` : ''}
      ${hasRate(a) ? `${uiCard({ kind: 'cardbox', tag: 'div', body: `<h3>Interest</h3><p>${rateAt(a, today())}% a year${perDay ? `, about <strong>${money(perDay, a.cur)}</strong> a day after tax on today’s balance` : ''}. Earned this year: <strong>${money(earnedYr, a.cur)}</strong>. Earned so far in Sukli: <strong>${money(earned, a.cur)}</strong>${taxPct > 0 ? ` after ${taxPct}% tax${taxed ? ` (${money(taxed, a.cur)} withheld)` : ''}` : ''}.</p>
        <p class="hint">Approximate: Sukli adds one entry a day (category ${a.type === 'crypto' ? 'Crypto earned' : 'Interest'})${a.interestTo === 'spot' && a.exchange ? ` to your ${esc(a.exchange)} Spot account` : ''}. Set the rate your app shows; edit or delete any entry that differs.</p>` })}` : ''}
      ${hasRate(a) ? (() => { const pv = interestPreview(db, a, 7), rh = rateHistory(a), ps = promoStatus(db, a), t0 = today();
        const cur = [...rh].reverse().find((r) => !r.from || r.from <= t0) || rh[0];
        return `${uiCard({ kind: 'cardbox', tag: 'div', body: `<h3>Interest Details</h3>
        ${(() => { const li = lockInfo(db, a); return li.locked > 0 ? `<p class="lockline"><strong>Locked: ${money(li.locked, a.cur)}</strong> · free to take out: ${money(li.available, a.cur)} · next part unlocks ${esc(li.nextUnlock)}<br><small class="muted">Taking out more than the free amount before then may cost you the promo rate (Sukli stops counting it as promo money).</small></p>` : ''; })()}
        <h4 class="subh">Rate History</h4><ul class="calfacts">${rh.map((r) => `<li><span>${r.from ? 'From ' + esc(r.from) : 'Starting rate'}${r === cur ? ' · now' : ''}</span><b>${r.rate}% a year</b></li>`).join('')}</ul>
        ${ps.length ? `<h4 class="subh">Promotional Rates</h4><ul class="calfacts">${ps.map((x) => `<li><span>${x.p.rate}% on money deposited ${esc(x.p.depFrom)} to ${esc(x.p.depTo)}<br><small class="muted">${esc(x.status)} · ${money(x.deposited, a.cur)} deposited in that window${x.lock ? ` · ${esc(x.lock)}` : ''}</small></span><b class="promo ${/^Earning/.test(x.status) ? 'on' : ''}">${/^Earning/.test(x.status) ? 'Active' : /^Ended/.test(x.status) ? 'Ended' : /^Starts/.test(x.status) ? 'Upcoming' : 'Open'}</b></li>`).join('')}</ul>` : ''}
        <h4 class="subh">Next 7 days <small class="muted">(if the balance stays at ${money(pv.balance, a.cur)})</small></h4>
        <ul class="calfacts ipreview">${pv.rows.map((r) => `<li><span>${esc(dayLabel(r.date + ' 12:00:00'))}${r.promo ? ' · promo' : ''}${r.note ? ` <small class="muted">· ${esc(r.note)}</small>` : ''}</span><b>${money(pv.taxPct > 0 ? r.net : r.gross, a.cur, { force: false })}</b></li>`).join('')}</ul>
        <p class="hint">${pv.taxPct > 0 ? `After ${pv.taxPct}% tax. ` : ''}Interest is added ${pv.comp === 'daily' ? 'every day' : pv.comp} at 23:55${pv.comp === 'daily' ? '' : ` (next: ${esc(pv.nextCredit)})`}.</p>` })}`; })() : ''}
      ${hasDebtInt(a) ? (() => { const dv = debtPreview(db, a, 7), D = a.debtInt;
        return `${uiCard({ kind: 'cardbox', tag: 'div', body: `<h3>Interest on This Debt</h3><p>${D.rate}% a year (${D.kind === 'addon' ? 'add-on, flat on the amount borrowed' : 'effective'}), added ${esc(dv.comp)}. ${D.fromDue ? 'Starts after each payment due date that passes with money still owed.' : `Starts on ${esc(D.start || '?')} if money is still owed.`}</p>
        <ul class="calfacts ipreview">${dv.rows.map((r) => `<li><span>${esc(dayLabel(r.date + ' 12:00:00'))}</span><b>${r.on ? money(r.charge, a.cur, { force: false }) : '<span class="muted">not yet</span>'}</b></li>`).join('')}</ul>
        <p class="hint">Charges are added at 23:55 (next: ${esc(dv.nextCharge)}) and count as a financial loss. Paying the debt off stops them.</p>` })}`; })() : ''}
      ${cbPendingCard(db, a.id)}
      <h3>History</h3>
      <div class="histfilter"><div class="segm" role="group" aria-label="Show">${[['all', 'All'], ['in', 'Money in'], ['out', 'Money out'], ['tr', 'Transfers']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${st.type === v ? 'on' : ''}`, pressed: st.type === v, attr: { 'data-ad': 'type', 'data-v': v } })}`).join('')}</div>
        <div class="segm" role="group" aria-label="Period">${[['m', 'This month'], ['p', 'Last month'], ['y', 'This year'], ['', 'All time']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${(st.preset ?? '') === v && (v === '' ? (!st.from && !st.to) : true) ? 'on' : ''}`, pressed: (st.preset ?? '') === v, attr: { 'data-ad': 'preset', 'data-v': v } })}`).join('')}</div>
        ${a.type === 'card' && a.stmtDay > 0 ? (() => { const ps = billingPeriods(a), cur = ps.find((p) => p.from === st.from && p.to === st.to); return `${selectField({ label: 'Billing period', cls: 'bperiod', attr: { 'data-bp': true }, optionsHtml: `<option value="">Any (use the dates below)</option>${ps.map((p, i) => `<option value="${p.from}|${p.to}" ${cur === p ? 'selected' : ''}>${i === 0 ? 'Current: ' : ''}${esc(p.label)}</option>`).join('')}`, hint: 'From the day after the statement date to the next statement date. An entry counts on the day it was posted.' })}`; })() : ''}
        <div class="two">${button({ html: `<span>${st.from ? esc(st.from) : 'From: any date'}</span>${ic('calendar')}`, kind: 'plain', cls: 'whenbtn', attr: { 'data-ad': 'from' } })}${button({ html: `<span>${st.to ? esc(st.to) : 'To: any date'}</span>${ic('calendar')}`, kind: 'plain', cls: 'whenbtn', attr: { 'data-ad': 'to' } })}</div></div>
      ${(st.from || st.to || st.type !== 'all') && !(a.type === 'card' && a.stmtDay > 0 && billingPeriods(a).some((p) => p.from === st.from && p.to === st.to)) ? `<div class="facts"><div><span>Income / in</span><b class="in">${money(rsum.inc, a.cur)}</b></div><div><span>Expenses / out</span><b>${money(rsum.exp, a.cur)}</b></div><div><span>Transfers in</span><b>${money(rsum.tin, a.cur)}</b></div><div><span>Transfers out</span><b>${money(rsum.tout, a.cur)}</b></div><div><span>Opening</span><b>${openBal == null ? '—' : money(openBal, a.cur)}</b></div><div><span>Closing</span><b>${closeBal == null ? '—' : money(closeBal, a.cur)}</b></div></div>` : ''}
      ${(() => { const per = a.type === 'card' && a.stmtDay > 0 ? billingPeriods(a).find((p) => p.from === st.from && p.to === st.to) : null; if (!per) return ''; const m = statementSummary(db, a, per), $ = (n) => money(n, a.cur);
        return `${uiCard({ kind: 'cardbox', tag: 'div', cls: 'stmt', body: `<h3>Statement ${esc(per.label)}${m.closed ? '' : ' <small class="muted">· not closed yet</small>'}</h3><ul class="calfacts">
          <li><span>Owed at the start</span><b>${$(m.start)}</b></li><li><span>Charges (${m.nCharge})${m.big ? ` <small class="muted">biggest: ${esc(m.big.name || '')} ${$(m.big.v)}</small>` : ''}</span><b>+ ${$(m.charges)}</b></li>
          ${m.advances ? `<li><span>Cash taken out</span><b>+ ${$(m.advances)}</b></li>` : ''}${m.credits ? `<li><span>Refunds and credits</span><b>− ${$(m.credits)}</b></li>` : ''}<li><span>Payments made in this period (${m.nPay})</span><b>− ${$(m.payments)}</b></li>
          <li class="tot"><span><b>${m.closed ? 'Owed at the statement date' : 'Owed so far'}</b></span><b>${$(m.closing)}</b></li>
          ${m.closed && m.due ? `<li><span>Pay by <b>${esc(dayLabel(m.due + ' 00:00:00'))}</b></span><b>${m.stillDue > 0.005 ? $(m.stillDue) : 'Paid'}</b></li>${m.paidAfter > 0 ? `<li><span>Paid since the statement</span><b>− ${$(m.paidAfter)}</b></li>` : ''}` : ''}</ul>
          ${m.overdue ? '<p class="hint warnline">The due date has passed and some of this statement is still unpaid.</p>' : ''}<p class="hint">Entries count on their posted date when one is set. Payments before the statement date are counted in that period.</p>` })}`; })()}
      <div class="rows plain">${rowsHtml || '<p class="empty">No entries for this filter.</p>'}</div>
      ${shownH.length > st.more ? `${button({ html: `Show more (${shownH.length - st.more} left)`, kind: 'ghost', cls: 'wide', attr: { 'data-ad': 'more' } })}` : ''}
      <div class="adfab ${st.fab ? 'open' : ''}">${st.fab ? `<div class="adfab-menu" role="menu">${(isEarnAcct(a) ? ['internal'] : inInvestAcct(a) ? ['trade', ...(a.exchange ? ['internal'] : []), 'transfer', 'expense', 'income'] : ['expense', 'income', 'transfer']).map((k) => button({ label: k === 'transfer' ? 'Transfer/Move' : k === 'internal' ? 'Internal Transfer' : k[0].toUpperCase() + k.slice(1), kind: 'plain', attr: { role: 'menuitem', 'data-ad': 'fab-new', 'data-v': k } })).join('')}</div>` : ''}${button({ html: `${ic(st.fab ? 'x' : 'plus')}`, kind: 'plain', cls: 'adfab-btn', aria: 'Add to this account', attr: { 'data-ad': 'fab', 'aria-expanded': !!st.fab } })}</div>`;
  };
  draw();
  const un = (() => { let q = false; const f = () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; if (root.isConnected) draw(); }); }; window.addEventListener('sukli-render', f); const u2 = subscribe(f); return () => { window.removeEventListener('sukli-render', f); u2(); }; })();
  const oldClose = s.close; s.close = () => { un(); oldClose(); };
  s.root.querySelector('[data-close]').onclick = () => s.close();
  root.addEventListener('change', (e) => { const sel = e.target.closest('select[data-bp]'); if (!sel) return; const [f0, t0] = (sel.value || '|').split('|'); st.from = f0; st.to = t0; st.preset = f0 ? 'custom' : ''; st.more = 25; draw(); });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ad]'); if (!b) return;
    const db = get(), a = db.accounts.find((x) => x.id === id);
    switch (b.dataset.ad) {
      case 'add': openEntry({ preset: { acct: id } }); break;
      case 'fab': st.fab = !st.fab; draw(); break;
      case 'fab-new': { st.fab = false; draw(); const k = b.dataset.v;
        if (k === 'trade') { import('./trades.js').then((m) => m.openTrade({ asset: id })); break; }
        if (k === 'internal') { import('./internal.js').then((m) => m.openInternal({ asset: id })); break; }
        if (k === 'income' && inInvestAcct(db.accounts.find((x) => x.id === id))) { import('./invest.js').then((m) => m.openIncome({ asset: id })); break; } openEntry({ preset: k === 'transfer' ? transferPreset(db, id) : { kind: k, acct: id } }); break; }
      case 'edit': openAccount(id); break;
      case 'reclass': openReclass(id); break;
      case 'range': st.range = +b.dataset.v; draw(); break;
      case 'more': st.more += 25; draw(); break;
      case 'type': st.type = b.dataset.v; st.more = 25; draw(); break;
      case 'preset': {
        const v = b.dataset.v, ym = thisMonth(); st.more = 25; st.preset = v;
        if (v === 'm') { st.from = ym + '-01'; st.to = ym + '-31'; }
        else if (v === 'p') { const pm = shiftMonth(ym, -1); st.from = pm + '-01'; st.to = pm + '-31'; }
        else if (v === 'y') { st.from = ym.slice(0, 4) + '-01-01'; st.to = ym.slice(0, 4) + '-12-31'; }
        else { st.from = ''; st.to = ''; }
        draw(); break;
      }
      case 'from': openDatePicker((st.from || today()) + ' 00:00:00', (v) => { st.preset = 'custom'; st.from = v.slice(0, 10); if (st.to && st.to < st.from) st.to = st.from; draw(); }, { title: 'From Date', time: false }); break;
      case 'to': openDatePicker((st.to || today()) + ' 00:00:00', (v) => { st.preset = 'custom'; st.to = v.slice(0, 10); if (st.from && st.to < st.from) st.from = st.to; draw(); }, { title: 'To Date', time: false }); break;
      case 'pay': {
        const other = db.accounts.find((x) => !x.deleted && !x.archived && x.type !== 'card' && x.cur === a.cur) || db.accounts.find((x) => !x.deleted && !x.archived && x.type !== 'card');
        const c2 = cardInfo(db, a, balances(db).get(id));
        openEntry({ preset: { kind: 'transfer', debt: true, toAcct: id, acct: other ? other.id : '', amount: String(Math.round((c2.dueAmount > 0.005 ? c2.dueAmount : c2.owed) * 100) / 100) } }); break;
      }
      case 'ics': { const t = cardIcs(db); if (t) { download('sukli-card-reminders.ics', t, 'text/calendar'); toast('Open the file to add the reminders to your calendar app.'); } break; }
      case 'reval': {
        const cur = balances(db).get(id) || 0;
        const v = await askValue(a, cur);
        if (v == null) return;
        const diff = Math.round((v - cur) * 1e6) / 1e6;
        if (!diff) { toast('Already that value.'); return; }
        commit((d) => {
          const c = adjustmentCategory(d);
          d.txs.push(stamp({ id: uid(), kind: diff > 0 ? 'income' : 'expense', date: nowStamp(), name: 'Value update', amount: Math.abs(diff), cur: a.cur, fx: rateFor(d, a.cur) || 1, cat: c.id, acct: id, reval: true, notes: 'Worth changed. Not counted as income or spending.', items: [] }));
        });
        toast(`Value updated to ${fmt(v, a.cur, { force: false })}.`);
        break;
      }
    }
  });
}
function askValue(a, cur) {
  return new Promise((res) => {
    const s = sheet(`<form>${textField({ label: `What is it worth now? (${a.cur})`, name: 'v', inputmode: 'decimal', value: String(cur), attr: { autofocus: true } })}
      <p class="hint">The change is recorded as a value update, and left out of income and spending.</p>
      <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-no': true } })}${button({ label: 'Update', kind: 'primary', submit: true })}</div></form>`, { title: 'Update Value', onClose: () => res(null) });
    s.el.querySelector('[data-no]').onclick = () => s.close();
    s.el.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = num(e.target.v.value); if (!isFinite(v)) return; s.dispose(); res(v); };
  });
}

// ---------- add / edit an account ----------
export function openAccount(id, preset = {}) {
  const db = get();
  const a = id ? db.accounts.find((x) => x.id === id) : { name: '', cur: HOME, type: 'bank', open: 0, include: true, archived: false, ...preset };
  const used = id && db.txs.some((t) => !t.deleted && (t.acct === id || t.toAcct === id));
  const bal = id ? (balances(db).get(id) || 0) : 0;
  const curs = [...new Set([...favCurs(), ...db.accounts.map((x) => x.cur), ...allCurrencies()])];
  const s = sheet(`<form id="acct-form">
    ${textField({ label: 'Name', name: 'name', value: a.name, attr: { required: true, autofocus: id ? undefined : true } })}
    <div class="field"><span>Picture</span><input type="hidden" name="icon" value="${isImg(a.icon) ? '' : esc(a.icon || '')}">${button({ html: `<i class="badge sm"${bgStyle(groupColor(a.type))}>${acctPic(a)}</i><span>${a.icon ? (isImg(a.icon) ? 'Your own image' : 'Chosen picture') : 'Automatic'} · tap to change</span>`, kind: 'plain', cls: 'picbtn', id: 'acct-pic', aria: 'Choose a picture for this account' })}</div>
    ${selectField({ label: 'Exchange or platform (optional)', name: 'exchange', aria: null, attr: { 'data-keep': exchangeOf(a) }, optionsHtml: (() => { const cur = exchangeOf(a), pn = platformNames(), all = [...new Set([...(cur ? [cur] : []), ...pn.used])]; return `<option value="">None</option><optgroup label="Yours">${all.map((x) => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup><optgroup label="Popular">${pn.popular.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</optgroup>`; })() })}
    ${selectField({ label: 'Trading Account Inside the Platform', lid: 'walletf', hidden: !exchangeOf(a), name: 'wallet', aria: null, optionsHtml: `${[...new Set([...WALLETS, ...Object.values(db.settings.acctTypes || {}).flat(), ...db.accounts.map((x) => x.wallet).filter(Boolean)])].map((w) => `<option value="${esc(w)}" ${(a.wallet || 'Spot') === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}`, after: '<small class="muted" id="wallet-h">One coin can sit in several trading accounts, for example USDT in Spot and USDT in Earn. Each keeps its own balance.</small>' })}
    <div class="two"><div class="field"><span>Currency</span><input type="hidden" name="cur" value="${esc(a.cur)}">${button({ html: `${curIcon(a.cur)} ${esc(a.cur)} ▾`, kind: 'plain', cls: 'curbtn wide', act: 'acct-cur', attr: { disabled: !!used } })}</div>
    ${selectField({ label: 'Type', name: 'type', aria: null, attr: { 'data-prev': a.type }, optionsHtml: `${Object.entries(typeNames).map(([v, l]) => `<option value="${v}" ${v === a.type ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="__new">＋ New account type…</option>` })}</div>
    <div class="two">${textField({ label: isLiability(a) ? 'Amount You Owe Now' : 'Balance on the Opening Date', spanId: 'open-l', tip: tipBtn('openbal'), name: 'open', inputmode: 'decimal', value: String(isLiability(a) ? (a.open < 0 ? -a.open : a.open || 0) : (a.open || 0)) })}
    ${textField({ label: 'Opening Date', tip: tipBtn('opendate'), name: 'openDate', type: 'date', value: openDateOf(a) })}</div>
    <p class="hint" id="open-h"></p>
    <div id="assetfields" ${a.type === 'asset' ? '' : 'hidden'}>${textField({ label: 'Yearly Value Loss % (Optional)', name: 'lossPct', inputmode: 'decimal', value: a.lossPct || '', placeholder: 'e.g. 15', hint: 'For a car, phone or other thing whose resale value drops each year, counted from the day you bought it. Leave empty for land or a house.' })}</div>
    <div id="cardfields" ${a.type === 'card' ? '' : 'hidden'}>
      ${textField({ label: 'Credit limit', name: 'limit', inputmode: 'decimal', value: a.limit || '', placeholder: 'e.g. 50000' })}
      <div class="two">${textField({ label: 'Statement closes on day', name: 'stmtDay', inputmode: 'numeric', value: a.stmtDay || '', placeholder: '1–31' })}
      ${textField({ label: 'Payment due on day', name: 'dueDay', inputmode: 'numeric', value: a.dueDay || '', placeholder: '1–31' })}</div>
      <p class="hint">Sukli shows a banner on Home when the payment is near, and can give you calendar reminders (.ics) from the account page.</p></div>
    <p class="hint" id="earnnote" hidden>Exchanges pay interest on coins in <b>Earn</b>, not in Spot. To earn interest, move this coin to an Earn account with an Internal Transfer (the + menu), and set the rate on that account.</p>
    <div id="intfields" class="${(+a.apy > 0 || (a.promos || []).length || (a.rates || []).length) ? 'keep' : 'adv-only'}" ${isLiability(a) ? 'hidden' : ''}><div class="field"><span>Interest (optional) ${tipBtn('rate')}${tipBtn('start')}${tipBtn('tax')}</span>
      <small class="hint">For Maya Savings, Binance Earn and the like. Sukli adds one small entry a day (Interest, or Crypto earned for crypto accounts) based on that day’s balance. It is an estimate, so set the rate your app shows.</small></div>
      <div class="two ifld">${textField({ label: 'Rate (% a year)', name: 'apy', inputmode: 'decimal', value: String(a.apy || ''), placeholder: '0', aria: 'Yearly interest percent', attr: { readonly: !!(a.exchange && walletOf(a) === 'Earn') } })}
      ${textField({ label: 'Starts on', name: 'interestFrom', type: 'date', value: a.interestFrom || today(), aria: 'Start date' })}</div>
      <div class="two ifld">${textField({ label: 'Tax on interest (%)', name: 'taxPct', inputmode: 'decimal', value: interestTaxPct(a), placeholder: '0', aria: 'Tax withheld on interest percent' })}
      ${selectField({ label: 'Added to balance', tip: tipBtn('compounding'), name: 'compound', aria: 'Compounding', options: Object.entries(COMP_LABEL).map(([v, l]) => ({ value: v, label: l })), value: a.compound || 'daily' })}</div>
      ${selectField({ label: 'Interest Is Received In', lid: 'f-intto', hidden: !a.exchange, name: 'interestTo', aria: 'Where interest is received', optionsHtml: `<option value="" ${a.interestTo === 'spot' ? '' : 'selected'}>This account (stays in ${esc(a.wallet || 'Earn')})</option><option value="spot" ${a.interestTo === 'spot' ? 'selected' : ''}>Spot (same coin on this platform)</option>`, after: '<small class="hint">Most exchanges pay Earn interest straight to Spot. Pick where it really arrives. Interest paid to Spot does not grow this Earn balance.</small>' })}
      <small class="hint">Local banks withhold tax on interest before crediting it (usually 20%), so only the rest is added. Use 0 for e-wallets, crypto or anything that pays gross. It applies to interest added from now on.</small>
      <p class="hint" id="aprnote" ${a.exchange && walletOf(a) === 'Earn' ? '' : 'hidden'}>For Earn, the rate and every rate change are kept by the hour (date and exact time) in Subscription Settings, under APR History. This page shows the same rates; change them there. Earnings are worked out again from the moment a rate changes.</p>
      <div class="field tiphost" id="ratefld" ${a.exchange && walletOf(a) === 'Earn' ? 'hidden' : ''}><span>When the rate changes ${tipBtn('ratechange')}</span><div data-rows="rc">${(a.rates || []).map(rateRow).join('')}</div>${button({ label: 'Add a rate change', kind: 'link', cls: 'addrow', attr: { 'data-add-row': 'rc' } })}</div>
      <div class="field tiphost"><span>Promotional rates ${tipBtn('promo')}</span><div data-rows="pr">${(a.promos || []).map(promoRow).join('')}</div>${button({ label: 'Add a promotional rate', kind: 'link', cls: 'addrow', attr: { 'data-add-row': 'pr' } })}</div>
      ${calcHtml(a.compound || 'monthly')}</div>
    <div id="debtfields" ${isLiability(a) ? '' : 'hidden'}>${debtInt(a)}</div>
    <p class="hint" id="liabnote" hidden>Debts do not earn interest. Record interest charges, late fees and penalties from the account page with “Add charge”.</p>
    ${textField({ label: 'Tags (optional)', name: 'tags', value: (a.tags || []).join(', '), placeholder: 'e.g. Daily, Travel, Savings', hint: 'Separate with commas. Manage every tag in Settings, Accounts.' })}
    <label class="check"><input type="checkbox" name="include" ${a.include ? 'checked' : ''}> Count in spendable total</label>
    <label class="check"><input type="checkbox" name="invtab" ${a.invtab || ['crypto', 'invest'].includes(a.type) ? 'checked' : ''}> Show in the Investments tab (crypto, funds, MP2…)</label>
    ${id ? `<label class="check"><input type="checkbox" name="archived" ${a.archived ? 'checked' : ''}> Account closed (archive): keeps all its history, hides it from lists and new entries</label>
    <div id="closef" ${a.archived ? '' : 'hidden'}>${textField({ label: 'Closing Date', name: 'closeDate', type: 'date', value: a.closeDate || today() })}<p class="hint">Closing is an event on the account, like its opening. Everything before and after this date stays in your history and reports. You can reopen it any time.</p></div>` : ''}
    ${used ? '<p class="hint">Currency is locked because this account has entries.</p>' : ''}
    <div class="btnrow">${id && !used ? button({ label: 'Delete', kind: 'danger-ghost', attr: { 'data-del': true } }) : ''}${button({ label: 'Save', kind: 'primary', submit: true })}</div></form>
    ${id ? `<form id="recon" class="recon"><h3>Does the Real Balance Differ?</h3>
      <p class="hint">App says ${money(bal, a.cur)}. Type what your bank or wallet really shows and the app adds one correcting entry.</p>
      <div class="two"><input name="real" inputmode="decimal" placeholder="Real balance" aria-label="Real balance">${button({ label: 'Correct it', kind: 'ghost', submit: true })}</div></form>` : ''}`,
  { title: id ? 'Edit account' : 'New account' });
  const walletAdd = { title: 'Trading Account', addLabel: 'Add a new trading account', onAdd: async () => { const nm = (await promptDialog('New trading account', '', { okLabel: 'Add', hint: 'For example: Launchpool, Savings, Copy trading' }))?.trim(); if (!nm) return; const sel = s.el.querySelector('select[name=wallet]'); if (![...sel.options].some((o) => o.value.toLowerCase() === nm.toLowerCase())) sel.add(new Option(nm, nm)); sel.value = [...sel.options].find((o) => o.value.toLowerCase() === nm.toLowerCase()).value; sel.dispatchEvent(new Event('change', { bubbles: true })); } };
  const arch = s.el.querySelector('input[name=archived]'); if (arch) arch.addEventListener('change', () => { s.el.querySelector('#closef').hidden = !arch.checked; });
  s.el.querySelector('select[name=exchange]').addEventListener('change', (e) => { s.el.querySelector('#walletf').hidden = !e.target.value; syncInt(); });
  pickAll(s.el, { wallet: walletAdd, exchange: { title: 'Exchange or Platform', addLabel: 'Add a new platform', onAdd: async () => { const sel = s.el.querySelector('select[name=exchange]'); const nm = (await promptDialog('New platform', '', { okLabel: 'Add', hint: 'For example: Binance, Moomoo, SBI Securities' }))?.trim(); if (!nm) return; let v = canonPlatform(nm); const nr = nearPlatform(v); if (nr && await confirmDialog(`Did you mean ${nr}? You typed ${v}.`, `Yes, ${nr}`, false, `No, keep ${v}`)) v = nr; if (![...sel.options].some((o) => o.value === v)) sel.add(new Option(v, v)); sel.value = v; } }, type: { title: 'Account Type', addLabel: 'Add a new account type', onAdd: () => { const t = s.el.querySelector('select[name=type]'); t.value = '__new'; t.dispatchEvent(new Event('change', { bubbles: true })); } } });
  const form = s.el.querySelector('#acct-form');
  // interest belongs to Earn: a coin on a platform's Spot (or Margin, Futures…) wallet has no interest options, unless it already has a rate
  const legacyInt = !!(a.apy > 0 || (a.rates || []).length || (a.promos || []).length), spotCrypto = () => form.type.value === 'crypto' && !!form.exchange.value && (form.wallet.value || 'Spot') !== 'Earn' && !legacyInt;
  const syncInt = () => { const L = isLiability({ type: form.type.value }), sc = spotCrypto(); s.el.querySelector('#intfields').hidden = L || sc; s.el.querySelector('#earnnote').hidden = L || !sc; s.el.querySelector('#debtfields').hidden = !L; };
  form.wallet.addEventListener('change', syncInt);
  { const w = form.querySelector('select[name=wallet]'), h = s.el.querySelector('#wallet-h'); if (w && h) { const say = () => { h.textContent = WALLET_INFO[w.value] || 'One coin can sit in several trading accounts, each with its own balance.'; }; w.addEventListener('change', () => { if (a && a.id && !isEarnAcct(a) && /^earn$/i.test(w.value)) { toast(EARN_BLOCK, { ms: 9000 }); w.value = a.wallet || 'Spot'; w.dispatchEvent(new Event('input', { bubbles: true })); } say(); }); say(); } }
  const openWords = () => { const liab = isLiability({ type: form.type.value }), l = s.el.querySelector('#open-l'), h = s.el.querySelector('#open-h'); if (l) l.firstChild.textContent = liab ? 'Amount You Owe Now ' : 'Balance on the Opening Date ';
    if (h) h.textContent = liab ? 'Type what you owe on the opening date as a positive number: your current outstanding balance, not your credit limit or your available credit. Example: you owe 45,000, type 45000. Entries dated after the opening date add to it.' : 'Starting today? Type the balance you have now and keep today as the date. Account opened years ago? Type the balance it had on the date you pick; entries dated before that date stay as history and do not change it.'; };
  openWords();
  form.type.addEventListener('change', () => { s.el.querySelector('#cardfields').hidden = form.type.value !== 'card'; s.el.querySelector('#assetfields').hidden = form.type.value !== 'asset'; syncInt(); openWords(); });
  syncInt();
  // add / remove rows, debt interest switch, calculators
  s.el.addEventListener('click', (e) => { const add = e.target.closest('[data-add-row]'), rm = e.target.closest('[data-rm-row]');
    if (add) { const box = s.el.querySelector(`[data-rows="${add.dataset.addRow}"]`); box.insertAdjacentHTML('beforeend', add.dataset.addRow === 'rc' ? rateRow() : promoRow()); box.lastElementChild.querySelector('input').focus(); }
    if (rm) rm.closest('[data-row]').remove(); });
  const dOn = form.querySelector('[name=d-on]'); if (dOn) dOn.onchange = () => { s.el.querySelector('[data-debtbox]').hidden = !dOn.checked; };
  { const w = form.wallet, nt = s.el.querySelector('#aprnote'), rf = s.el.querySelector('#ratefld'); if (w && nt && rf) { const tg = () => { const e = w.value === 'Earn'; nt.hidden = !e; rf.hidden = e && !rf.querySelector('[data-row]'); }; w.addEventListener('change', tg); } }
  { const ex = form.exchange, io = s.el.querySelector('#f-intto'); if (ex && io) { const tg = () => { io.hidden = !ex.value; }; ex.addEventListener('change', tg); tg(); } }
  s.el.querySelectorAll('#intfields, #debtfields').forEach((box) => bindCalc(box, { onUse: (nm, comp) => { const inp = box.id === 'intfields' ? form.apy : form['d-rate']; inp.value = String(+nm.toFixed(4)); const sel = box.id === 'intfields' ? form.compound : form['d-comp']; if (sel && [...sel.options].some((o) => o.value === comp)) sel.value = comp; toast('Rate filled in.'); } }));
  let ownImg = isImg(a.icon) ? a.icon : '';
  const picBtn = form.querySelector('#acct-pic');
  if (picBtn) picBtn.onclick = async () => {
    const { openIconLibrary } = await import('./entry.js');
    openIconLibrary(form.icon.value, (v) => {
      if (v.startsWith('data:')) { ownImg = v; form.icon.value = ''; } else { ownImg = ''; form.icon.value = v; }
      const cur = { ...a, name: form.name.value, type: form.type.value, icon: ownImg || form.icon.value };
      picBtn.innerHTML = `<i class="badge sm"${bgStyle(groupColor(cur.type))}>${acctPic(cur)}</i><span>${cur.icon ? (ownImg ? 'Your own image' : 'Chosen picture') : 'Automatic'} · tap to change</span>`;
    }, { own: true, title: 'Account Pictures', hint: 'Pick a picture for this account. It shows in your accounts list and pickers.', auto: 'Automatic (from the name and type)' });
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (a && a.id && !isEarnAcct(a) && fd.get('exchange') && /^earn$/i.test(String(fd.get('wallet') || '').trim())) { toast(EARN_BLOCK, { ms: 9000 }); return; }
    const name = fd.get('name').trim();
    let open = num(fd.get('open')) || 0; if (isLiability({ type: fd.get('type') }) && open > 0) open = -open;   // a card or loan is typed as what you owe (positive) and kept as a negative balance
    const extra = {
      limit: num(fd.get('limit')) > 0 ? num(fd.get('limit')) : 0,
      stmtDay: Math.min(31, Math.max(0, Math.round(num(fd.get('stmtDay')) || 0))),
      dueDay: Math.min(31, Math.max(0, Math.round(num(fd.get('dueDay')) || 0))),
      apy: num(fd.get('apy')) > 0 ? num(fd.get('apy')) : 0,
      lossPct: fd.get('type') === 'asset' ? Math.min(100, Math.max(0, num(fd.get('lossPct')) || 0)) : 0,
      taxPct: Math.min(100, Math.max(0, num(fd.get('taxPct')) || 0)),
      interestTo: fd.get('exchange') && fd.get('interestTo') === 'spot' ? 'spot' : '',
      exchange: canonPlatform(fd.get('exchange') || ''), noEx: !fd.get('exchange'), wallet: fd.get('exchange') ? (fd.get('wallet') || 'Spot') : '', invtab: fd.has('invtab'),
      interestFrom: fd.get('interestFrom') || today(),
      openDate: fd.get('openDate') || '',
      icon: ownImg || fd.get('icon') || '',
      tags: [...new Set(String(fd.get('tags') || '').split(/[,;，]/).map((x) => x.trim().replace(/^#+/, '').trim()).filter(Boolean))],
    };
    const rcF = fd.getAll('rc-from'), rcR = fd.getAll('rc-rate'), pF = fd.getAll('pr-from'), pT = fd.getAll('pr-to'), pR = fd.getAll('pr-rate'), pU = fd.getAll('pr-until'), pL = fd.getAll('pr-lock'), pLE = fd.getAll('pr-lockend');
    extra.compound = fd.get('compound') || 'daily';
    extra.rates = rcF.map((f, i) => ({ from: f, rate: num(rcR[i]) })).filter((r, i) => r.from && String(rcR[i]).trim() !== '');
    extra.promos = pF.map((f, i) => ({ depFrom: f, depTo: pT[i], rate: num(pR[i]), until: pU[i] || '', lockDays: Math.max(0, Math.round(num(pL[i]))) || 0, lockEnd: pLE[i] || '' })).filter((p) => p.depFrom && p.depTo && p.rate > 0);
    extra.debtInt = fd.has('d-on') ? { on: true, rate: num(fd.get('d-rate')), kind: fd.get('d-kind') || 'effective', comp: fd.get('d-comp') || 'monthly', fromDue: fd.has('d-due'), start: fd.get('d-start') || today(), principal: num(fd.get('d-principal')) } : { on: false };
    if (isLiability({ type: fd.get('type') }) || spotCrypto()) { extra.apy = 0; extra.rates = []; extra.promos = []; }
    if (a.id && a.exchange && walletOf(a) === 'Earn') { extra.apy = a.apy || 0; extra.rates = a.rates || []; }   // Earn rates live in Subscription Settings > APR History if (!isLiability({ type: fd.get('type') })) extra.debtInt = { on: false };
    if (fd.get('type') !== 'card') { extra.limit = 0; extra.stmtDay = 0; extra.dueDay = 0; }
    let retaxed = 0, recalced = 0, redo = null;
    commit((d) => {
      if (id) {
        const x = d.accounts.find((q) => q.id === id);
        if (extra.limit > 0 && (x.limit || 0) !== extra.limit && x.type === 'card') { x.limits = [...(x.limits || (x.limit ? [{ date: x.limitSince || '', limit: x.limit }] : [])), { date: today(), limit: extra.limit }]; x.limitSince = today(); }
        if (extra.taxPct !== interestTaxPct(x)) retaxed = retaxInterest(d, id, extra.taxPct);
        const was = JSON.parse(JSON.stringify(x));
        Object.assign(x, { name, type: fd.get('type'), open, include: fd.has('include'), archived: fd.has('archived'), closeDate: fd.has('archived') ? (fd.get('closeDate') || today()) : '', guessed: false }, extra);
        if (!used) x.cur = fd.get('cur');
        stamp(x);
        redo = interestChangeFrom(was, x) ? { [id]: interestChangeFrom(was, x) } : null;
      } else d.accounts.push(stamp({ id: uid(), name, cur: fd.get('cur'), type: fd.get('type'), open, include: fd.has('include'), archived: false, ...extra, ...(extra.limit > 0 && fd.get('type') === 'card' ? { limits: [{ date: today(), limit: extra.limit }], limitSince: today() } : {}) }));
      if (hasRate(extra) || redo) recalced = postInterest(d, today(), redo || {}).redone || 0;
      if (extra.debtInt && extra.debtInt.on) postDebtInterest(d);
    });
    s.close();
    if (recalced) toast(`Interest recalculated from the changed date: ${recalced} ${recalced === 1 ? 'entry' : 'entries'} corrected.`);
    else if (retaxed) toast(`Tax rate updated on ${retaxed} interest ${retaxed === 1 ? 'entry' : 'entries'}.`);
  };
  const del = s.el.querySelector('[data-del]');
  if (del) del.onclick = () => { commit((d) => { const x = d.accounts.find((q) => q.id === id); softDelete(x); }); s.close(); toast('Account deleted'); };
  const rec = s.el.querySelector('#recon');
  if (rec) rec.onsubmit = (e) => {
    e.preventDefault();
    const real = num(new FormData(rec).get('real'));
    if (!isFinite(real)) return;
    const diff = r9(real - (balances(get()).get(id) || 0));   // every decimal counts: rounding to cents left a small rest when the real balance was 0 and the app held a fraction
    if (!diff) { toast('Already matches.'); s.close(); return; }
    commit((d) => {
      const c = adjustmentCategory(d);
      d.txs.push(stamp({ id: uid(), kind: diff > 0 ? 'income' : 'expense', date: nowStamp(), name: 'Balance correction', amount: Math.abs(diff),
        cur: a.cur, fx: rateFor(d, a.cur) || 1, cat: c.id, acct: id, notes: 'Added to match the real balance', items: [] }));
    });
    s.close();
    toast(`Added a ${money(Math.abs(diff), a.cur)} correction.`);
  };
}

ACT['acct-cur'] = (el) => openCurrencyPicker((c) => { el.closest('form').elements.cur.value = c; el.innerHTML = `${curIcon(c)} ${c} ▾`; }, { title: 'Currency', keep: false });

// a type that does not exist yet can be made right inside the account form
export function createAccountType(name, liab) {
  const key = 'c_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) + '_' + Math.random().toString(36).slice(2, 5);
  commit((d) => { d.settings.customTypes = { ...(d.settings.customTypes || {}), [key]: { label: name, liab } }; });
  applyTypes(get().settings);
  return key;
}
document.addEventListener('change', async (e) => {
  const sel = e.target; if (!sel.matches || !sel.matches('select[name="type"]') || sel.value !== '__new') return;
  const back = () => { sel.value = sel.dataset.prev || 'bank'; };
  const name = (await promptDialog('New account type', '', { okLabel: 'Next', hint: 'For example: Money owed to me, Savings pot, Prepaid card' }))?.trim();
  if (!name) { back(); return; }
  if (Object.values(typeNames).some((l) => l.toLowerCase() === name.toLowerCase())) { toast('That type already exists. Pick it from the list.'); back(); return; }
  const liab = await confirmDialog(`Is “${name}” money you owe (a liability)?`, 'Yes, I owe it', false, 'No, it is mine or owed to me');
  const key = createAccountType(name, liab);
  const o = new Option(name, key); sel.insertBefore(o, sel.querySelector('option[value="__new"]')); sel.value = key; sel.dataset.prev = key;
  toast(`Added “${name}” and selected it.`, { ms: 4000 });
});

// ---- interest fields in the account form ----
const rateRow = (r = {}) => `<div class="rcline rowline" data-row>${textField({ label: 'Changes on', type: 'date', name: 'rc-from', value: r.from || '', aria: 'Rate changes on' })}${textField({ label: 'New rate (% a year)', name: 'rc-rate', inputmode: 'decimal', value: r.rate ?? '', placeholder: '0', aria: 'New yearly rate' })}${button({ label: '✕', kind: 'link', cls: 'rmx', aria: 'Remove this rate change', attr: { 'data-rm-row': true } })}</div>`;
const promoRow = (p = {}) => `<div class="promoline rowline" data-row><div class="two">${textField({ label: 'Deposited from', type: 'date', name: 'pr-from', value: p.depFrom || '' })}${textField({ label: 'Deposited to', type: 'date', name: 'pr-to', value: p.depTo || '' })}</div><div class="two">${textField({ label: 'Rate (% a year)', name: 'pr-rate', inputmode: 'decimal', value: p.rate ?? '', placeholder: '0' })}${textField({ label: 'Rate ends on', type: 'date', name: 'pr-until', value: p.until || '' })}</div><div class="two">${textField({ label: 'Lock (days after deposit)', name: 'pr-lock', inputmode: 'numeric', value: p.lockDays || '', placeholder: '0 = none' })}${textField({ label: 'Or locked until', type: 'date', name: 'pr-lockend', value: p.lockEnd || '' })}</div>${button({ label: 'Remove this promotional rate', kind: 'link', cls: 'rmx', attr: { 'data-rm-row': true } })}</div>`;
function debtInt(a) {
  const D = a.debtInt || {};
  return `<div class="field tiphost"><label class="check"><input type="checkbox" name="d-on" ${D.on ? 'checked' : ''}> This debt charges interest when the deadline passes ${tipBtn('debt')}</label>
    <div class="debtbox" ${D.on ? '' : 'hidden'} data-debtbox>
      <div class="two">${textField({ label: 'Rate % a year', tip: tipBtn('rate'), name: 'd-rate', inputmode: 'decimal', value: String(D.rate || ''), placeholder: 'e.g. 24' })}
      ${selectField({ label: 'Kind', tip: `${tipBtn('effective')}${tipBtn('addon')}`, name: 'd-kind', aria: null, options: [{ value: 'effective', label: 'Effective (counts compounding)' }, { value: 'addon', label: 'Add-on (flat on the amount borrowed)' }], value: D.kind === 'addon' ? 'addon' : 'effective' })}</div>
      <div class="two">${selectField({ label: 'Compounding', tip: tipBtn('compounding'), name: 'd-comp', aria: null, options: Object.entries(COMP_LABEL).filter(([v]) => v !== 'yearly').map(([v, l]) => ({ value: v, label: l })), value: D.comp || 'monthly' })}
      ${textField({ label: 'Interest starts on (deadline)', tip: tipBtn('start'), name: 'd-start', type: 'date', value: D.start || '' })}</div>
      <label class="check"><input type="checkbox" name="d-due" ${D.fromDue ? 'checked' : ''}> Credit card: charge interest after each payment due date that passes with money still owed</label>
      ${textField({ label: 'Principal (amount borrowed, for add-on)', tip: tipBtn('principal'), name: 'd-principal', inputmode: 'decimal', value: String(D.principal || ''), placeholder: 'optional' })}
      <small class="hint">If the amount is still owed on that date, Sukli adds an interest charge to this debt (at 23:55 each day, month or quarter, as you choose). It counts as a financial loss.</small></div></div>
    ${calcHtml(D.comp || 'monthly')}`;
}
// tap an automatic interest entry: gross, tax, net, and a way to change the account's tax rate
export function openInterestDetail(t) {
  if (t.earnDay) { import('./earnui.js').then((m) => m.openEarnDay(t)); return true; }
  const db = get(), a = db.accounts.find((x) => x.id === t.acct); if (!a) return false;
  const pct = t.taxPct != null ? t.taxPct : 0, gross = t.gross != null ? t.gross : t.amount;
  const s = sheet(`<div class="facts three"><div><span>Interest</span><b>${money(gross, a.cur)}</b></div><div><span>Tax ${pct}%</span><b class="cr">${money(t.tax || 0, a.cur)}</b></div><div><span>Credited</span><b class="cg">${money(t.amount, a.cur)}</b></div></div>
    <p class="hint">Credited to <b>${esc(a.name)} (${esc(walletOf(a))})</b> · ${esc(String(t.date).slice(0, 10))}. Current tax rate for this account: <b>${interestTaxPct(a)}%</b>. Changing it recalculates every interest entry this account has earned.</p>
    ${transferBalances(db, t)}
    <label class="amtwrap sm"><input id="it-pct" inputmode="decimal" value="${interestTaxPct(a)}" aria-label="Tax percent"><b>% tax on interest</b></label>
    <div class="btnrow">${button({ label: 'Close', kind: 'ghost', attr: { 'data-close2': true } })}${button({ label: 'Apply to all', kind: 'primary', attr: { 'data-go': true } })}</div>`, { title: 'Interest Details' });
  s.el.querySelector('[data-close2]').onclick = () => s.close();
  s.el.querySelector('[data-go]').onclick = () => { const p = Math.min(100, Math.max(0, parseFloat(s.el.querySelector('#it-pct').value) || 0)); let n = 0; commit((d) => { const x = d.accounts.find((q) => q.id === a.id); x.taxPct = p; stamp(x); n = retaxInterest(d, a.id, p); }); s.close(); toast(`Tax rate ${p}%: ${n} ${n === 1 ? 'entry' : 'entries'} updated.`); };
  return true;
}

// v16.23: Investments button here opens Investments > Accounts
ACT['open-inv-accounts'] = () => { INV.plat = ''; INV.cat = ''; INV.keep = true; setSec('accounts'); location.hash = '#/invest'; };
