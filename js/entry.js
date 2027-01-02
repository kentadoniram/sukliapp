// The add / edit sheet, the category picker and the "add many at once" sheet.
import { cbState, cbTerms, whenHtml, whenTap, openCashback, cbStatusText } from './cashbackui.js';
import { cbInfo, cbParentOf } from './cashback.js';
import { usualExtras, habitText } from './extrahints.js';
import { allocateProportional } from './basics.js';
import { TAX_PCT } from './taxrates.js';
import { addCfg, KIND_META } from './addset.js';
import { DAY_MS } from './time.js';
import { suggestedGroups, suggestedCats } from './catsuggest.js';
import { iconGroupsFull, catIcon, ICONS, ICON_KEYS, iconKeyOf, iconSvg, guessIcon } from './caticons.js';
import { GICONS, GKEYS, gsvg, pickOwnImage, merchPic } from './pictures.js';
import {
  get, commit, undoLast, uid, stamp, nowStamp, toLocalInput, fromLocalInput, rateFor, fmt, freqNames, accountMap, catMap,
  findOrAddCategory, groupColor, groupLetter, accLabel, accDot, BASE, HOME, homeFx, homeRate, balances, CUR, priv, softDelete, exactAmt, balanceAround, r9, qtyR, commitQuiet, isEarnAcct, isSpotAcct, platformOf, EARN_MSG, appMode
} from './core.js';
import { buildGraph, makeResolver, explain } from './simgraph.js';
import { priceCurs } from './paycompare.js';
import { seg, segChoice, toggle, box, popBox, button, textField, selectField, areaField } from './components.js';
import { nameRules } from './merchants.js';
import { compareCard, relatedNames } from './compare.js';
import { smartKind, openLoanPlanner } from './loans.js';
import { fxBlockHtml, fxBlockUpdate, openConverter } from './fxview.js';
import { parseTags, joinTags, tagCounts } from './tags.js';
import { tipBtn } from './interest.js';
import { captureLoc, hereWhy, permState, parsePt } from './loc.js';
import { pickOnMap } from './mappick.js';
import { goalChoices, goalAdds } from './goaltx.js';
import { suggestBranch, branchFar } from './merchantset.js';
import { splitOf, openSplit, deleteWithMates } from './splitbill.js';
import { guessItemCat, itemCatIndex, itemsForWhat, knownItemNames, rankItemNames, lastItemPrice } from './itemcat.js';
import { cachedAddress, lookupAddress, saveAddress } from './geo.js';
import { isLiability, isOwed, lockInfo, periodFor, addDay } from './finance.js';
import { companies as companiesOf, lastCompany as lastCompanyOf, rememberCompany } from './reimburse.js';
import { budgetAlerts, newAlertsSince } from './budgetsetup.js';
import { guessLabel, transferLabel } from './label.js';
import { parseRoute, routeName, routeStats, suggestTrips, rankRouteNames, isTransportCat, transportWord, modeOf, tripLabel, bareMode } from './route.js';
import { crossSuggest } from './crosssuggest.js';
import { openMixed } from './mixeddeposit.js';
import { mixOf } from './mixgroups.js';
import { buildModel, predict, suggest, lookup, catCandidates, byAmount, recentNames } from './predict.js';
import { predictSmart, basketOf, nameHints } from './semcat.js';
import { itemSummary } from './itemsummary.js';
import { evalExpr, isExpr, tidy } from './calc.js';
import { openCalculator } from './calcwin.js';
import { predictFee, safetyCheck, typeGroupName, typeGroupOrder, transferHints } from './finance.js';
import { patchHtml } from './morph.js';
import { esc, sheet, toast, ic, confirmDialog, promptDialog, keepScroll } from './ui.js';
import { personName, siblingsOf, addCurrencyNow } from './people.js';
import { applyHide } from './appearance.js';
import { openDatePicker, prettyDate } from './datepicker.js';
import { openCurrencyPicker, favCurs, flagOf, curIcon, isCoin } from './curpicker.js';
import { openAccountPicker, balLine as holding } from './acctpicker.js';
import { followNote } from './savings.js';
import { ensureAsset } from './tokens.js';
import { tradeSides, askTrade, asTrade, priceNote, needsAsk } from './p2p.js';
import { pickerList, enhanceSelect } from './picker.js';
import { similarNames } from './merchants.js';
import { openMerchantPicker, canonMerchant, guessMerchant } from './merchantpick.js';
import { guessMerchantBranch } from './pasmomerch.js';
import { groupsOf, unitOf, addGroup, countLines, splitParts, countsFromParts } from './spendgroups.js';

import { bgStyle } from './dyn.js';
// ---- models are rebuilt only when the data changed ----
const cache = {};
export function modelFor(kind) {
  const db = get();
  const key = db.txs.length + ':' + db.txs.reduce((m, t) => Math.max(m, t.updatedAt || 0), 0) + ':' + db.categories.length + ':' + db.categories.reduce((m, c) => Math.max(m, c.updatedAt || 0), 0) + ':' + JSON.stringify(nameRules());
  if (!cache[kind] || cache[kind].key !== key) cache[kind] = { key, m: buildModel(db.txs, kind, db.categories, makeResolver(buildGraph(db))) };
  return cache[kind].m;
}

// "grocery shopping" -> "Grocery Shopping". Only words typed fully in lower case change; anything with a capital (iPhone, GCash, JR, McDonald's) or a digit is left as typed; small joining words stay small.
const SMALLW = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'at', 'by', 'with', 'from', 'vs', 'per', 'as', 'but', 'nor', 'into']);
export function titleCase(t) {
  let first = true;
  return String(t).replace(/(^|[\s(\/-])([a-z][a-z'’]*)(?![A-Za-z0-9])/g, (m, pre, w, off) => { const lead = first; first = false; return pre + (!lead && SMALLW.has(w) ? w : w[0].toUpperCase() + w.slice(1)); });
}
const titleOn = () => (get().settings || {}).titleCase !== false;
const commasOn = () => { try { return localStorage.getItem('sukli.commas') !== '0'; } catch { return true; } };
const withCommas = (v) => {
  const m = String(v).match(/^(-?)(\d[\d,]*)(\.\d*)?$/);   // plain numbers only; sums like 120+45 are left alone
  return m ? m[1] + m[2].replace(/,/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (m[3] || '') : v;
};
function formatAmountInput(inp) {
  if (!commasOn()) return;
  const raw = inp.value, out = withCommas(raw);
  if (out === raw) return;
  const left = raw.slice(0, inp.selectionStart ?? raw.length).replace(/[^\d.]/g, '').length;
  inp.value = out;
  let i = 0, c = 0;
  while (i < out.length && c < left) { if (/[\d.]/.test(out[i])) c++; i++; }
  try { inp.setSelectionRange(i, i); } catch { /* ignore */ }
}
const num = (s) => evalExpr(s);   // plain numbers, or a sum like 120+45*2
const hourOf = (d) => parseInt(String(d).slice(11, 13), 10);
const prec = (x) => String(Number(Number(x).toPrecision(6)));

function blank() {
  const db = get();
  const accts = db.accounts.filter((a) => !a.deleted && !a.archived);
  const last = accts.find((a) => a.id === db.settings.lastAcct) || accts.find((a) => a.include) || accts[0];
  return { reimbOn: false, reimbCo: '', cb: { on: false, mode: 'fixed', v: '' }, kind: 'expense', debt: false, flow: '', merchant: '', merchTouched: false, merchSuggested: false, amount: '', name: '', acct: last ? last.id : '', toAcct: '', toAmount: '', fx: '', cat: '',
    catTouched: false, acctTouched: false, acctSuggested: false, fxMode: 'rate', peso: '', date: nowStamp(), posted: '', postedOn: false, orig: null, notes: '', labels: '', items: [], adj: null, tax: { on: false, mode: 'pct', v: '' }, wd: { on: false, mode: 'pct', v: '' }, counts: [], parts: [], partsOff: '', showCounts: false, flag: null, id: null, pred: null, showItems: false, from: '', to: '', autoName: '',
    fee: '', feeMode: 'none', feePct: '', feeModeSet: false, feeCat: '', feeBy: 'from', feeTouched: false, convert: false, cRate: '', qtab: '', qtabManual: false, goalId: '' };
}
function fromTx(t) {
  const db = get();
  const cross = t.kind === 'transfer' && t.toAmount != null && Math.abs(t.toAmount - t.amount) > 1e-9;
  const flow = t.kind !== 'transfer' ? '' : t.debtPay ? 'pay' : t.debtBorrow ? 'borrow' : t.lent ? 'lend' : t.lentBack ? 'back' : t.advance ? 'advance' : t.advSettle ? 'settle' : '';
  return { goalId: t.goalId || '', cb: t.cashback && typeof t.cashback === 'object' ? { on: true, ...cbState(t.cashback) } : { on: false, mode: 'fixed', v: '' }, branch: t.branch || '', loc: t.loc || null, place: t.place || '', kind: t.kind, debt: !!flow, flow, merchant: t.merchant || '', merchTouched: true, merchSuggested: false, amount: String(t.amount), name: t.name || '', acct: t.acct, toAcct: t.toAcct || '',
    toAmount: t.toAmount != null ? String(t.toAmount) : '', fx: t.hfx > 0 ? prec(t.hfx) : t.fx ? prec(t.fx / homeRate(db, t.date)) : '', cat: t.cat || '',
    fee: t.fee > 0 ? String(t.fee) : '', feeMode: t.fee > 0 ? 'fixed' : 'none', feePct: '', feeModeSet: true, feeCat: t.feeCat || '', feeBy: t.feeBy || 'from', feeTouched: true, calc: false,
    convert: cross, cRate: cross ? prec(t.toAmount / t.amount) : '', qtab: '', qtabManual: false,
    reimbOn: !!t.reimb, reimbCo: t.reimb ? (t.reimb.co || '') : '', catTouched: true, acctTouched: true, date: t.date, posted: t.posted || '', postedOn: !!t.posted, orig: t.orig || null, shopItems: (t.items || []).some((i) => i.so) || !(t.items || []).length, notes: t.notes || '', labels: t.labels || '', flag: t.flag || null, id: t.id, pred: null,
    adj: t.adj ? { ...t.adj, disc: { ...t.adj.disc }, tax: { ...t.adj.tax } } : null,
    items: (t.items || []).filter((i) => !i.tax && !i.wd).map((i) => (i.so ? { n: i.n, amt: String(i.so.u), q: i.so.q || 1, cat: i.cat || '', ...(i.so.dm ? { disc: { on: true, mode: i.so.dm, v: String(i.so.dv) } } : {}), ...(i.so.tp ? { tx: { on: true, v: String(i.so.tp) } } : {}) } : i.u != null ? { n: i.n, amt: String(i.u), q: i.q || 1, cat: i.cat || '', ...(i.dm ? { disc: { on: true, mode: i.dm, v: String(i.dv) } } : {}), ...(i.tp ? { tx: { on: true, v: String(i.tp) } } : {}) } : { n: i.n, amt: String(i.amt), q: 1, cat: i.cat || '', ...(i.tp ? { tx: { on: true, v: String(i.tp) } } : {}) })), tax: (() => { const x = (t.items || []).find((i) => i.tax); return x && !(x.pi && !x.tm) ? { on: true, mode: x.tm || 'amt', v: String(x.tv != null ? x.tv : x.amt) } : { on: false, mode: 'pct', v: '' }; })(), wd: (() => { const x = (t.items || []).find((i) => i.wd); return x ? { on: true, mode: x.dm || 'amt', v: String(x.dv != null ? x.dv : Math.abs(x.amt)) } : { on: false, mode: 'pct', v: '' }; })(), showItems: !!(t.items && t.items.length), counts: (t.counts || []).map((c) => ({ g: c.g, n: String(c.n) })), showCounts: !!(t.counts && t.counts.length), parts: (t.parts || []).map((x) => ({ ...x })), partsOff: '', from: t.from || '', to: t.to || '' };
}

// accounts grouped by kind (Banks, E-wallets, Crypto…), most recently used first inside each group
function acctOptions(sel, skip, cur, spotOnly = false) {
  const db = get();
  const lastUsed = new Map();
  for (const t of db.txs) { if (t.deleted) continue; for (const id of [t.acct, t.toAcct]) if (id && (lastUsed.get(id) || '') < t.date) lastUsed.set(id, t.date); }
  const groups = new Map();
  for (const a of db.accounts) {
    if (a.deleted || a.id === skip || (a.archived && a.id !== sel) || (cur && a.cur !== cur) || (spotOnly && a.id !== sel && !isSpotAcct(a))) continue;
    const g = a.exchange && (a.type === 'crypto' || a.type === 'invest' || a.invtab) ? a.exchange : typeGroupName(a.type);
    if (!groups.has(g)) groups.set(g, { o: typeGroupOrder(a.type), list: [] });
    groups.get(g).list.push(a);
  }
  const opt = (a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(accLabel(a))} · ${a.cur}</option>`;
  return [...groups.entries()].sort((x, y) => x[1].o - y[1].o || x[0].localeCompare(y[0])).map(([g, v]) =>
    `<optgroup label="${esc(g)}">${v.list.sort((a, b) => (lastUsed.get(b.id) || '').localeCompare(lastUsed.get(a.id) || '') || a.name.localeCompare(b.name)).map(opt).join('')}</optgroup>`).join('');
}
const norm0 = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9぀-ヿ一-鿿]/g, '');
// Categories that go with `ctx`: ones used together in earlier split receipts, then the others in the same group.
function relatedCats(db, ctx, kind) {
  const co = new Map(), cs = new Map((db.categories || []).filter((c) => !c.deleted && (c.kind === kind || c.kind === 'both')).map((c) => [c.id, c]));
  for (const t of db.txs || []) { if (t.deleted || !t.items || t.items.length < 2) continue; const set = new Set([t.cat, ...t.items.map((i) => i.cat)].filter(Boolean)); if (!set.has(ctx)) continue; for (const c of set) if (c !== ctx) co.set(c, (co.get(c) || 0) + 1); }
  const base = cs.get(ctx), sib = base ? [...cs.values()].filter((c) => c.group === base.group && c.id !== ctx) : [];
  for (const c of sib) co.set(c.id, (co.get(c.id) || 0) + 0.5);
  return [...co.entries()].filter(([id]) => cs.has(id)).sort((a, b) => b[1] - a[1] || cs.get(a[0]).name.localeCompare(cs.get(b[0]).name)).slice(0, 6).map(([id]) => cs.get(id));
}
function catOptions(sel, kind, ctx = '') {
  const db = get();
  const groups = new Map();
  for (const c of db.categories) {
    if (c.deleted || !(c.kind === kind || c.kind === 'both')) continue;
    if (!groups.has(c.group)) groups.set(c.group, []);
    groups.get(c.group).push(c);
  }
  const rel = ctx ? relatedCats(db, ctx, kind) : [];
  const top = rel.length ? `<optgroup label="Goes with ${esc(((db.categories || []).find((c) => c.id === ctx) || {}).name || 'the last item')}">${rel.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>` : '';
  return top + [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([g, cs]) =>
    `<optgroup label="${esc(g)}">${cs.sort((a, b) => a.name.localeCompare(b.name)).map((c) =>
      `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
}

// Pay debt works like a transfer, but the form asks plain questions: which debt, paid from where. Keep the two sides sensible.
const owedOf = (id) => Math.max(0, -(balances(get()).get(id) || 0));
const owedToMe = (id) => Math.max(0, balances(get()).get(id) || 0);
const isMine = (a) => !!a && !isLiability(a) && !isOwed(a);
// The four guided money flows. All are plain transfers underneath (never spending or income); the form asks plain questions instead.
// person = which side is the card/loan/person ('to' or 'from'); the other side is always one of your own accounts.
const FLOWS = {
  pay: { person: 'to', only: 'debt', pLabel: 'What will you pay?', pEmpty: 'Choose a card or loan', mLabel: 'Paid from', ph: 'e.g. Monthly payment', hint: 'This is not counted as spending. It lowers what you owe and the money in the account you pay from.', auto: (p) => `Paid ${p.name}`, flag: 'debtPay' },
  borrow: { person: 'from', only: 'debt', pLabel: 'Who did you borrow from?', pEmpty: 'Choose a card or loan', mLabel: 'Received into', ph: 'e.g. Loan payout, cash from card', hint: 'This is not income. It adds to what you owe and to the money in the account that received it. Borrowing from a lender in a new currency adds that currency for them after a warning.', auto: (p) => `Borrowed from ${p.name}`, flag: 'debtBorrow' },
  lend: { person: 'to', only: 'owed', pLabel: 'Who did you lend to?', pEmpty: 'Choose or add a person', mLabel: 'Lent from', ph: 'e.g. Lent for rent', hint: 'This is not spending. The money moves to “money owed to me”, so you can see who still owes you. If you lend in a currency they do not have yet, it is added for them after a warning.', auto: (p) => `Lent to ${p.name}`, flag: 'lent' },
  back: { person: 'from', only: 'owed', pLabel: 'Who paid you back?', pEmpty: 'Choose a person', mLabel: 'Received into', ph: 'e.g. Paid back', hint: 'This is not income. It lowers what they owe you.', auto: (p) => `Paid back by ${p.name}`, flag: 'lentBack' },
  advance: { person: 'from', only: 'owed', pLabel: 'Who paid in advance?', pEmpty: 'Choose or add a person', mLabel: 'Received into', ph: 'e.g. Advance for the trip', hint: 'This is not income. It is a temporary loan: you owe them this money until you settle it. It is kept under “Advances you hold”.', auto: (p) => `Advance from ${p.name}`, flag: 'advance' },
  settle: { person: 'to', only: 'owed', pLabel: 'Who are you settling with?', pEmpty: 'Choose a person', mLabel: 'Paid from', ph: 'e.g. Settled the advance', hint: 'This is not spending. It lowers the advance you owe them.', auto: (p) => `Settled with ${p.name}`, flag: 'advSettle' },
};
const SEGNOTE = { transfer: 'Move money between your own accounts. Not spending.', debt: 'Pay a card or loan, or record money you borrowed.', lent: 'Money you lent to someone, or that they paid back. Or an advance: someone paid ahead for you, so it is a temporary loan.' };
const LENT_FLOWS = ['lend', 'back', 'advance', 'settle'];   // the Lent group: lending, being paid back, and advances paid for you
const FLOW_FLAGS = ['debtPay', 'debtBorrow', 'lent', 'lentBack', 'advance', 'advSettle'];
function setFlow(f, nf) {
  const o = f.flow ? FLOWS[f.flow].person : 'to', n = FLOWS[nf].person;
  if (o !== n) { const t = f.acct; f.acct = f.toAcct; f.toAcct = t; }
  f.flow = nf; f.debt = true; f.acctTouched = false; f.extraKind = '';
}
function debtFix(f) {
  const fl = FLOWS[f.flow || 'pay'], pk = fl.person === 'to' ? 'toAcct' : 'acct', mk = pk === 'toAcct' ? 'acct' : 'toAcct';
  const live = get().accounts.filter((a) => !a.deleted && !a.archived), mine = live.filter(isMine), people = live.filter((a) => (fl.only === 'debt' ? isLiability(a) : isOwed(a)));
  const amt = (id) => (fl.only === 'debt' ? owedOf(id) : owedToMe(id));
  const p0 = live.find((a) => a.id === f[pk]);
  if (!p0 || !people.includes(p0)) { const d = people.filter((a) => amt(a.id) > 0.004).sort((x, y) => amt(y.id) - amt(x.id))[0] || people[0]; f[pk] = d ? d.id : ''; }
  const m0 = live.find((a) => a.id === f[mk]), pp = live.find((a) => a.id === f[pk]);
  if (!m0 || !isMine(m0) || (!f.acctTouched && pp && m0.cur !== pp.cur)) { const same = (x) => !pp || x.cur === pp.cur, p = mine.find((a) => same(a) && a.include) || mine.find(same) || mine.find((a) => a.include) || mine[0]; f[mk] = p ? p.id : ''; }
}

export function openEntry(opts = {}) {
  const db = get();
  if (opts.id && !opts.preset && mixOf(db, opts.id) && openMixed({ id: opts.id })) return;   // a part of a split payment is managed as the whole payment
  if (opts.id && !opts.preset && splitOf(db, opts.id) && openSplit(opts.id)) return;      // a part of a shared bill is always managed as the whole bill
  const existing = opts.id ? db.txs.find((t) => t.id === opts.id) : null;
  { const parent = existing && !opts.preset && cbParentOf(db, existing); if (parent && openCashback(parent.id)) return; }   // cashback is changed from the terms kept on its purchase
  const f = existing ? fromTx(existing) : { ...blank(), ...(opts.preset || {}) };
  if (opts.showItems) { f.showItems = true; f.itemsOpen = true; if (!f.items.length) f.items.push({ n: '', amt: '', q: 1, cat: '' }); }
  if (f.debt && !f.flow) f.flow = 'pay'; if (f.flow) f.debt = true;
  if (f.debt && f.kind === 'transfer') debtFix(f);
  if (!db.accounts.some((a) => !a.deleted)) {
    toast('Add an account first (Accounts tab), then you can record entries.');
    location.hash = '#/accounts';
    return;
  }
  const s = sheet('<form id="entry" novalidate></form>', { title: existing ? 'Edit entry' : 'New entry', wide: true });
  const form = s.el.querySelector('form');
  form.innerHTML = `
    <div class="segbox" id="seg" role="group" aria-label="Entry type"></div>
    <div id="freq" class="qp"></div>
    <div class="field" id="namefield"><span id="namelabel">What was it?</span>
      <div class="namewrap"><i class="nameic" id="nameic" aria-hidden="true"></i><input id="f-what" name="memo" type="text" role="combobox" aria-autocomplete="list" aria-controls="sugg" aria-expanded="false" autocomplete="off" data-form-type="other" data-lpignore="true" value="${esc(f.name)}" placeholder="e.g. Grab, Matcha, Cheesecake, . . ." ${existing ? '' : 'autofocus'}></div>
      <div id="sugg" class="sugg" hidden></div></div>
    <div class="field adv-only" id="merchrow" hidden></div>
    <div class="field amount" id="amountbox"><span class="amtlabel"><b>Amount</b> ${button({ html: `${priv.on ? 'Show' : 'Hide'} amounts`, kind: 'link', cls: 'eye', e: 'eye', aria: 'Hide or show amounts' })}</span>
      <div class="amtrow"><div class="amtwrap"><input id="f-amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(commasOn() ? withCommas(f.amount) : f.amount)}">${button({ label: '×', kind: 'plain', cls: 'amtx', e: 'amtclear', aria: 'Clear amount', attr: f.amount ? {} : { style: 'visibility:hidden' } })}${button({ label: 'All', kind: 'plain', cls: 'allin', id: 'f-all', e: 'allamt', title: 'Use the whole balance of the From account', attr: { 'hidden': true } })}${button({ html: `${ic('calc')}`, kind: 'plain', cls: 'calcbtn', e: 'calc', aria: 'Calculator', title: 'Calculator' })}</div><span id="curwrap" class="curwrap"></span></div>
      <div id="calcres" class="calcres" hidden></div></div>
    <div id="adjgroup" class="adjgroup"><div id="adjrow" class="adjrow"></div><div id="cbrow" class="adjx"></div><div id="shoprow" class="adjx"></div></div>
    <div id="fxline"></div>
    <div id="acctwhen" class="acctwhen"><div id="acctrow"></div><div class="field" id="whenrow"><span>When</span>${button({ label: ``, kind: 'plain', cls: 'whenbtn', id: 'f-when', e: 'when' })}</div></div>
    <small id="followwarn" class="hint" role="status" hidden></small>
    <div id="postedrow" class="postedrow" hidden></div>
    <div id="convrow"></div>
    <div id="feerow"></div>
    <div id="catrow"></div>
    <div id="triprow"></div>
    <div class="field" id="reimbrow"></div>
    <div id="itemsrow"></div>
    <div class="adv-only" id="countsrow"></div>
    <div id="othrow"></div>
    <div class="field" id="tagsrow"></div>
    <div class="field" id="locrow"></div>
    <div class="field" id="branchrow"></div>
    <div class="field" id="goalrow"></div>
    ${areaField({ label: 'Notes', lid: 'notesrow', id: 'f-notes', rows: 2, placeholder: 'Optional', value: f.notes })}
    <div id="safety" class="safety" aria-live="polite"></div>
    <p class="err" id="err" role="alert" hidden></p>
    <div id="morerow">${button({ label: 'More options', kind: 'link', e: 'more' })}</div>
    <div class="btnrow" id="btns"></div>`;
  const $f = (id) => form.querySelector('#' + id);
  // Simple mode: only what you spent, where from and what it was. The rest stays one tap away; nothing is removed from the entry.
  form.classList.toggle('lite', appMode(get()) === 'simple' && !f.debt);
  $f('morerow').hidden = !form.classList.contains('lite');
  // iPhone (installed web app): giving a "name"-like field focus again after a tap makes Safari offer contact autofill. Do not re-focus a field that already has focus.
  const focusKeep = (el) => { if (el && document.activeElement !== el) el.focus(); };
  const acctOf = (id) => get().accounts.find((a) => a.id === id);
  const ORDER = {
    flow: ['seg', 'freq', 'namefield', 'smarthint', 'merchrow', 'amountbox', 'adjgroup', 'fxline', 'acctwhen', 'followwarn', 'mixhint', 'postedrow', 'catrow', 'triprow', 'reimbrow', 'itemsrow', 'countsrow', 'othrow', 'tagsrow', 'notesrow', 'locrow', 'branchrow', 'goalrow', 'morerow', 'safety', 'err', 'btns'],
    transfer: ['seg', 'freq', 'namefield', 'smarthint', 'acctrow', 'followwarn', 'amountbox', 'adjgroup', 'convrow', 'fxline', 'mixhint', 'feerow', 'whenrow', 'tagsrow', 'notesrow', 'locrow', 'branchrow', 'morerow', 'safety', 'err', 'btns'],
  };
  function arrange() {
    const ids = f.kind === 'transfer' ? ORDER.transfer : ORDER.flow;
    if (f.kind !== 'transfer') $f('acctwhen').append($f('acctrow'), $f('whenrow'));          // Account and When share one block (a row) for expense and income
    for (const id of ids) { const el = $f(id); if (el) form.appendChild(el); }   // the hint rows exist only once they have something to say
    renderReimb();
    const nh = form.querySelector('#namehelp'), nr = $f('notesrow'); if (nh && nr) nr.after(nh);
  }

  // ---------- renderers ----------
  // Merchant: where it was bought. Only for expenses; one fixed-height row, so nothing moves while typing.
  function renderMerch() {
    const el = $f('merchrow'); el.hidden = f.kind !== 'expense'; el.classList.toggle('keep', !!f.merchant); if (el.hidden) return;   // Simple mode hides this row unless the entry already has a merchant
    // Merchant and Branch share one row (they belong together); the row keeps its height, Branch just waits until a merchant is chosen
    el.innerHTML = `<div class="mbpair"><div class="mbcell"><span>Merchant (optional) ${f.merchSuggested && f.merchant ? '<small class="sugnote">· suggested</small>' : ''}</span>${button({ html: `${f.merchant ? `<i class="minipic">${merchPic(get(), f.merchant)}</i>${esc(f.merchant)}` : '<span class="muted">e.g. 7-Eleven, Starbucks, McDo, ...</span>'} ▾`, kind: 'plain', cls: 'acctbtn', e: 'merchpick' })}</div><div class="mbcell" id="branchcell"></div></div>`;
    renderBranch();
  }
  function suggestMerchant() {
    if (f.merchTouched || existing) return;
    /* the same reader as the Wallet screenshot: a chain name in the text gives the merchant and the rest of the text the branch ("Seven Eleven Kawasaki" = 7-Eleven, Kawasaki) */
    const mb = f.name.trim() ? guessMerchantBranch(get(), f.name) : null, g = guessMerchant(get(), f.name) || (mb && mb.merchant) || '';
    if (g && g !== f.merchant) { f.merchant = g; f.merchSuggested = true; f.branch = ''; f.branchTouched = false; f.branchSuggested = ''; renderMerch(); renderBranch(); autoBranch(); }
    else if (!g && f.merchSuggested) { f.merchant = ''; f.merchSuggested = false; renderMerch(); renderBranch(); }
    if (g && mb && mb.branch && !f.branchTouched && !f.branch && norm0(mb.merchant) === norm0(g)) { f.branch = mb.branch; f.branchSuggested = mb.why; renderBranch(); }
  }
  const isPersonSide = (to) => (to ? FLOWS[f.flow].person === 'to' : FLOWS[f.flow].person === 'from');
  // v16.25: from the Debt / Lent form you can add the missing person (or lender, card, loan) and the missing money account on the spot
  const personLike = (x) => !!x && (isOwed(x) || x.type === 'loan');
  async function addPerson() {
    const fl = FLOWS[f.flow || 'lend'], pk = fl.person === 'to' ? 'toAcct' : 'acct', mk = pk === 'toAcct' ? 'acct' : 'toAcct', ma = acctOf(f[mk]);
    const owedSide = fl.only === 'owed', q = f.flow === 'borrow' ? 'Who did you borrow from?' : f.flow === 'pay' ? 'Name of the card or loan' : f.flow === 'back' ? 'Who paid you back?' : f.flow === 'advance' ? 'Who paid in advance?' : f.flow === 'settle' ? 'Who are you settling with?' : 'Who did you lend to?';
    const n = (await promptDialog(q, '', { okLabel: 'Add', hint: owedSide ? 'A name is enough, for example Ana or Kuya Ben. It is kept under “money owed to me”.' : 'A name is enough, for example Homer. It is kept under what you owe.' }))?.trim(); if (!n) return;
    const type = owedSide ? 'owed' : 'loan', ex = get().accounts.find((x) => !x.deleted && x.type === type && x.name.toLowerCase() === n.toLowerCase() && (!ma || x.cur === ma.cur)); let id = ex ? ex.id : uid();
    if (!ex) commit((d) => { d.accounts.push(stamp({ id, name: n, ...(owedSide ? {} : { person: n }), cur: ma ? ma.cur : HOME, type, open: 0, include: !owedSide ? false : true, archived: false })); });
    f[pk] = id; f.acctTouched = true; debtFix(f); renderAccts(); renderFx(); syncCross();
  }
  async function addMine() {
    const fl = FLOWS[f.flow || 'lend'], pk = fl.person === 'to' ? 'toAcct' : 'acct', mk = pk === 'toAcct' ? 'acct' : 'toAcct', pa = acctOf(f[pk]);
    const acc = await newAccountFor((pa && pa.cur) || HOME); if (!acc) return;
    f[mk] = acc.id; f.acctTouched = true; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; renderAccts(); renderFx(); syncCross();
  }
  // they paid back more than they owed: say what the extra is (never silently negative)
  function askExtra(extra, cur, onPick) {
    const s2 = sheet(`<p class="confirm-text">They paid ${esc(fmt(extra, cur, { force: true }))} more than they owed you. What is the extra?</p>
      <div class="chips">${button({ label: 'Interest earned', kind: 'chip', attr: { 'data-x': 'Interest earned' } })}${button({ label: 'Other income', kind: 'chip', attr: { 'data-x': 'Other income' } })}${button({ label: 'A gift', kind: 'chip', attr: { 'data-x': 'Gift' } })}</div>
      <p class="hint">The extra is counted as income. The rest only lowers what they owe you.</p><div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-no': true } })}</div>`, { title: 'Paid Back Extra' });
    s2.el.querySelector('[data-no]').onclick = () => s2.close();
    s2.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) { s2.close(); onPick(b.dataset.x); } });
  }
  function renderSeg() {
    const kc = '', sh = form.closest('.sheet'); if (sh) sh.dataset.ek = f.flow === 'pay' || f.flow === 'borrow' ? 'debt' : LENT_FLOWS.includes(f.flow) ? 'lent' : f.kind;   // the whole card carries the type colour (red / green / blue); the buttons stay the same
    setTimeout(() => { if ($f('btns')) renderBtns(); }, 0);
    const dOn = f.flow === 'pay' || f.flow === 'borrow', lOn = LENT_FLOWS.includes(f.flow), on3 = (v) => (v === 'transfer' ? f.kind === 'transfer' && !f.flow : f.kind === v);
    const four = /^#\/invest/.test(location.hash) || (existing && existing.internal);
    const b3 = [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']].map(([v, l]) => segChoice({ label: l, on: on3(v), cls: `${kc} k-${v}`.trim(), e: 'kind', attr: { 'data-v': v } })).join('') + (four ? segChoice({ label: 'Internal', cls: 'segint', e: 'internal', title: 'Move a coin between wallets of the same platform (Spot, Earn, Futures…)' }) : '');
    const big = (v, l, sub, on) => segChoice({ label: l, sub, on, e: 'kind', attr: { 'data-v': v } });
    const sub = (items) => `<div class="chips segsub" role="group">${items.map(([v, l]) => `${button({ html: `${l}`, kind: 'chip', cls: `${f.flow === v ? 'on' : ''}`, e: 'flow', pressed: f.flow === v, attr: { 'data-v': v } })}`).join('')}</div>`;
    const note = f.kind === 'transfer' && !f.flow ? SEGNOTE.transfer : dOn ? SEGNOTE.debt : lOn ? SEGNOTE.lent : '';
    $f('seg').innerHTML = `<div class="segm kindseg" role="group" aria-label="Entry type">${b3}</div><div class="segm segloan stack" role="group" aria-label="Debt or lent">${big('debt', 'Debt', 'Pay or borrow', dOn)}${big('lent', 'Lent', 'Lend, paid back or advance', lOn)}</div>${dOn ? sub([['pay', 'I paid a debt'], ['borrow', 'I borrowed money']]) : lOn ? sub([['lend', 'I lent money'], ['back', 'They paid me back'], ['advance', 'They paid in advance'], ['settle', 'I settled an advance']]) : ''}${note ? `<p class="segnote">${note}</p>` : ''}`;
    $f('namelabel').textContent = f.kind === 'transfer' ? (f.debt ? 'Note (optional)' : 'Label (optional, remembers the route)') : f.kind === 'income' ? 'Where from?' : 'What was it?';
    $f('f-what').placeholder = f.kind === 'transfer' ? (f.debt ? FLOWS[f.flow].ph : 'e.g. Card payment, Top up Maya') : f.kind === 'income' ? 'e.g. Salary, Bonus, Refund, . . .' : 'e.g. Grab, Matcha, Cheesecake, . . .';
    syncItemName();
  }
  // quick picks: tap one and the name, amount, account and category are filled in
  function renderFreq() {
    const el = $f('freq');
    el.classList.toggle('qp-off', !!(f.debt && f.flow !== 'pay' && !existing));
    if (existing || (f.debt && f.flow !== 'pay')) { el.innerHTML = ''; return; }
    const db2 = get(), am = accountMap(db2);
    let tabs, chips = '', hint = '';
    if (f.kind === 'transfer') {
      const hints = transferHints(db2);
      tabs = [['routes', 'Usual routes'], ['recent', 'Recent']];
      if (!f.qtab || !tabs.some((t) => t[0] === f.qtab)) f.qtab = 'routes';
      const nm = (id) => (am.get(id) || { name: '?' }).name;
      const routes = hints.routes.filter((r) => am.has(r.from) && am.has(r.to) && !am.get(r.from).deleted && !am.get(r.to).deleted && (!f.debt || (f.flow === 'pay' && isLiability(am.get(r.to)))));
      const list = (f.qtab === 'routes' ? routes.sort((a, b) => b.n - a.n) : routes.sort((a, b) => (a.last < b.last ? 1 : -1))).slice(0, 6);
      chips = list.map((r) => `${button({ html: `${esc(nm(r.from))} → ${esc(nm(r.to))}${r.name && r.name !== `${nm(r.from)} → ${nm(r.to)}` ? ` <small>${esc(r.name)}</small>` : ''}`, kind: 'chip', e: 'route', attr: { 'data-from': r.from, 'data-to': r.to } })}`).join('');
      hint = chips ? '' : (f.flow === 'pay' ? 'Debts you pay often will show here.' : f.debt ? '' : 'Routes you use often will show here.');
    } else {
      const amt = num(f.amount), a = acctOf(f.acct);
      tabs = [['usual', 'Usual'], ['recent', 'Recent']];
      if (f.qtab !== 'usual' && f.qtab !== 'recent') f.qtab = 'usual';
      const m = modelFor(f.kind);
      let names = [];
      if (f.qtab === 'usual') { const isT = isTransportCat(db2.categories); names = rankRouteNames(db2, isT, freqNames(db2, 90, 14, f.kind), hourOf(f.date)).slice(0, 6).map((n) => ({ name: n })); }
      else if (f.qtab === 'recent') names = recentNames(m, 6);
      chips = names.map((x) => `${button({ html: `${esc(x.name)}${x.amount ? ` <small>${esc(fmt(x.amount, a ? a.cur : HOME, { force: !priv.on }).replace(/\.00$/, ''))}</small>` : ''}`, kind: 'chip', e: 'pick', attr: { 'data-v': x.name } })}`).join('');
    }
    el.innerHTML = `<div class="qptabs" role="tablist" aria-label="Quick picks">${tabs.map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `qtab ${f.qtab === v ? 'on' : ''}`, e: 'qtab', attr: { 'role': 'tab', 'aria-selected': f.qtab === v, 'data-v': v } })}`).join('')}</div>
      <div class="chips ${f.kind === 'transfer' ? 'qpone' : ''}">${chips || ''}</div><span class="qphint">${hint}</span>`;
  }
  function currencies() {
    const cnt = new Set(favCurs());
    for (const a of get().accounts) if (!a.deleted && !a.archived) cnt.add(a.cur);
    const a = acctOf(f.acct); if (a) cnt.add(a.cur);
    return [...cnt];
  }
  function renderCur() {
    const a = acctOf(f.acct), list = currencies(), cur = (a && a.cur) || list[0];
    if (!list.includes(cur)) list.push(cur);
    $f('curwrap').innerHTML = `${button({ html: `${curIcon(cur)} ${cur} ▾`, kind: 'plain', size: 'sm', cls: 'curbtn', e: 'curpick', aria: 'Choose currency', title: 'Currency' })}<select id="f-cur" hidden aria-hidden="true">${list.map((c) => `<option value="${c}" ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
  }
  function updateNamePh() {                                             // a transfer left unnamed will be called "from - to"
    const el = form.querySelector('#f-what'); if (!el) return;
    el.placeholder = f.kind === 'transfer' && f.debt ? 'Optional. Blank is filled in for you' : f.kind === 'transfer' ? (acctOf(f.acct) && acctOf(f.toAcct) ? `Leave blank: ${acctOf(f.acct).name} - ${acctOf(f.toAcct).name}` : 'Leave blank to use the two account names') : f.kind === 'income' ? 'e.g. Salary, Bonus, Refund, . . .' : 'e.g. Grab, Matcha, Cheesecake, . . .';
  }
  const balLine = (id) => holding(acctOf(id));
  // spending money you are saving: say so before it is saved (new entries only, an edit is already in the balance)
  const followWarn = () => { const el = $f('followwarn'); if (!el) return; const t = existing ? '' : followNote(get(), { kind: f.debt ? '' : f.kind, acct: f.acct, toAcct: f.toAcct, amount: num(f.amount) }); el.textContent = t; el.hidden = !t; };
  // In Investments a Transfer/Move moves a coin to the same coin (swapping is Trade); sending it to your bank is a sale and asks so.
  // Everywhere else a transfer may convert, so any account can be chosen and the rate is shown.
  const moveOnly = () => location.hash.startsWith('#/invest');
  const moveCoin = () => { const a = acctOf(f.acct); if (!moveOnly() || f.kind !== 'transfer' || f.debt || !a || !platformOf(a) || !isCoin(a.cur)) return ''; const to = existing && acctOf(existing.toAcct); return to && to.cur !== a.cur && existing.acct === a.id ? '' : a.cur; };
  const sameCoinTo = (coin) => { const a = acctOf(f.acct), hints = transferHints(get()).routes.filter((r) => r.from === f.acct).sort((x, y) => y.n - x.n).map((r) => acctOf(r.to)); const ok = (o) => o && !o.deleted && !o.archived && o.id !== a.id && o.cur === coin; return (hints.find(ok) || get().accounts.find((o) => ok(o) && platformOf(o) && platformOf(o) !== platformOf(a) && isSpotAcct(o)) || {}).id || ''; };
  // exchanges you use that have no line for this coin yet
  const otherPlats = (coin) => { const live = get().accounts.filter((o) => !o.deleted && !o.archived && o.type === 'crypto' && o.exchange), mine = platformOf(acctOf(f.acct)); return [...new Set(live.map((o) => o.exchange))].filter((p) => p !== mine && !live.some((o) => o.exchange === p && o.cur === coin)).sort().map((p) => ({ label: p, run: () => { const n = ensureAsset(p, coin); f.toAcct = n.id; renderAccts(); renderFx(); syncCross(); } })); };
  function renderAccts() {
    queueMicrotask(followWarn);
    updateNamePh();
    const el = $f('acctrow');
    const a = acctOf(f.acct);
    renderCur(); renderPosted();
    $f('acctwhen').classList.toggle('inrow', f.kind !== 'transfer'); $f('f-all').hidden = f.kind !== 'transfer' || f.debt; renderWhen();                  // Account and When share a row, except for transfers (From / To need the width)
    if (f.kind !== 'transfer') {
      const sug = f.acctSuggested && !f.acctTouched;
      el.innerHTML = `<div class="field ${sug ? 'suggested' : ''}"><span>Account ${sug ? '<small class="sugnote">· suggested</small>' : ''}</span>${button({ html: `${esc(accLabel(acctOf(f.acct)) || 'Choose account')}${acctOf(f.acct) ? ' · ' + acctOf(f.acct).cur : ''} ▾`, kind: 'plain', cls: 'acctbtn', e: 'acctpick', attr: { 'data-which': 'acct' } })}<select id="f-acct" hidden aria-hidden="true">${acctOptions(f.acct, '', '')}</select></div>`;
    } else if (f.debt) {
      debtFix(f); const fl = FLOWS[f.flow], pk = fl.person === 'to' ? 'toAcct' : 'acct', mk = pk === 'toAcct' ? 'acct' : 'toAcct', pa = acctOf(f[pk]), ma = acctOf(f[mk]);
      const owed = pa ? (fl.only === 'debt' ? owedOf(pa.id) : owedToMe(pa.id)) : 0, same = pa && ma && pa.cur === ma.cur, fm = (v, c) => esc(fmt(v, c, { force: !priv.on }));
      let q = '';
      if (same && owed > 0.004 && f.flow === 'pay') { const L = pa.loan, minV = (pa.dm && pa.dm.min) || (L && L.monthly) || 0; q = `<div class="chips debtq">${minV > 0 && minV < owed ? `${button({ html: `Minimum <small>${fm(minV, pa.cur)}</small>`, kind: 'chip', e: 'debtamt', attr: { 'data-v': minV } })}` : ''}${button({ html: `All I owe <small>${fm(owed, pa.cur)}</small>`, kind: 'chip', e: 'debtamt', attr: { 'data-v': owed } })}</div>`; }
      else if (same && owed > 0.004 && f.flow === 'back') q = `<div class="chips debtq">${button({ html: `All they owe <small>${fm(owed, pa.cur)}</small>`, kind: 'chip', e: 'debtamt', attr: { 'data-v': owed } })}</div>`;
      const sel = (key, other, third) => `<select id="${key === 'toAcct' ? 'f-to' : 'f-acct'}" hidden aria-hidden="true">${third === undefined ? acctOptions(f[key], other) : acctOptions(f[key], other, third)}</select>`, which = (k) => (k === 'toAcct' ? 'to' : 'acct');
      const owedNote = pa ? `<small class="acctbal ${fl.only === 'debt' ? 'neg' : ''}">${fl.only === 'debt' ? 'You owe ' : 'Owes you '}${fm(owed, pa.cur)}</small>` : '';
      const pBtn = `<div class="field"><span>${fl.pLabel}</span>${button({ html: `${esc(accLabel(pa) || fl.pEmpty)} ▾${owedNote}`, kind: 'plain', cls: 'acctbtn', e: 'acctpick', attr: { 'data-which': which(pk) } })}${sel(pk, f[mk], pk === 'acct' ? '' : undefined)}</div>`;
      const mBtn = `<div class="field"><span>${fl.mLabel}</span>${button({ html: `${esc(accLabel(ma) || 'Choose')} ▾${balLine(f[mk])}`, kind: 'plain', cls: 'acctbtn', e: 'acctpick', attr: { 'data-which': which(mk) } })}${sel(mk, f[pk], mk === 'acct' ? '' : undefined)}</div>`;
      el.innerHTML = `<div class="two dbtpair">${pBtn}${mBtn}</div>${q}<p class="hint">${fl.hint}</p>`;
    } else {
      const coin = moveCoin();
      if (coin) { const to = acctOf(f.toAcct); if (!to || (to.cur !== coin && isCoin(to.cur))) f.toAcct = sameCoinTo(coin); }
      else if (!f.toAcct) { const o = get().accounts.find((x) => !x.deleted && !x.archived && x.id !== f.acct); f.toAcct = o ? o.id : ''; }
      el.innerHTML = `<div class="two sw"><div class="field"><span>From</span>${button({ html: `${esc(accDot(acctOf(f.acct)) || 'Choose')} ▾${balLine(f.acct)}`, kind: 'plain', cls: 'acctbtn', e: 'acctpick', attr: { 'data-which': 'acct' } })}<select id="f-acct" hidden aria-hidden="true">${acctOptions(f.acct, f.toAcct, '', true)}</select></div>
        <div class="swapcol field"><span aria-hidden="true">&nbsp;</span>${button({ html: `${ic('swap')}`, kind: 'plain', cls: 'swapbtn', e: 'swapacct', aria: 'Swap From and To', title: 'Swap From and To' })}</div>
        <div class="field"><span>To</span>${button({ html: `${esc(accDot(acctOf(f.toAcct)) || 'Choose')} ▾${balLine(f.toAcct)}`, kind: 'plain', cls: 'acctbtn', e: 'acctpick', attr: { 'data-which': 'to' } })}<select id="f-to" hidden aria-hidden="true">${acctOptions(f.toAcct, f.acct, undefined, true)}</select></div></div>${coin && (acctOf(f.toAcct) || {}).cur === coin ? `<p class="hint">Moves ${esc(coin)} as it is. To swap it for another coin, use Trade.</p>` : ''}`;
    }
    renderConv();
    if (f.kind === 'transfer' && $f('fxline')) renderFx();
    renderFee();
    renderAdj();
    renderSafety();
  }
  const diffNote = (f, a) => { const d = num(f.amount) - num(f.toAmount); return d > 0 ? `${fmt(d, a.cur, { force: false })} less arrived than was sent (a fee or a loss on the way).` : d < 0 ? `${fmt(-d, a.cur, { force: false })} more arrived than was sent.` : ''; };
  // converting between currencies is optional: off means the same number arrives
  function renderConv() {
    const el = $f('convrow');
    const a = acctOf(f.acct), b = acctOf(f.toAcct);
    if (f.kind === 'transfer' && a && b && a.cur === b.cur) {
      // the received amount differs from the sent amount in the same currency (a fee or loss in the transfer): keep it visible and keep it on save
      if (f.diffInit === undefined) f.diffInit = num(f.toAmount) > 0 && Math.abs(num(f.toAmount) - num(f.amount)) > 1e-9;
      f.sameDiff = f.diffInit;
      el.innerHTML = f.sameDiff ? `<div class="convbox"><label class="fxpeso"><span>Received in ${esc(b.name)} (${b.cur})</span><input id="f-toamt" inputmode="decimal" value="${esc(f.toAmount)}" placeholder="0"></label><small class="hint" id="diffnote">${diffNote(f, a)}</small>${button({ label: 'Make the received amount the same', kind: 'link', e: 'samediff' })}</div>` : '';
      f.convert = false; return;
    }
    f.sameDiff = false;
    if (f.kind !== 'transfer' || !a || !b || a.cur === b.cur) { el.innerHTML = ''; f.convert = false; return; }
    // two coins are never exactly 1:1, and neither is money going into or out of a coin or an investment (a buy or sell)
    const real = (a.type === 'crypto' && b.type === 'crypto') || (!existing && !!tradeSides(a, b));
    const sides = tradeSides(a, b), bought = sides && sides.kind !== 'property' ? sides : null;
    // money turned into a coin or a holding (or back) is always a conversion: there is no "same number arrives" choice
    if (bought && !f.convert) { f.convert = f.convAuto = true; if (!f.cRate && crossRate()) f.cRate = prec(crossRate()); }
    if (!f.convTouched && (real || f.convAuto)) { f.convert = f.convAuto = real; if (real && !f.cRate && crossRate()) f.cRate = prec(crossRate()); }
    const toggle = bought ? `<p class="hint">${bought.side === 'convert' ? `Converting ${a.cur} to ${b.cur}` : `${bought.side === 'buy' ? 'Buying' : 'Selling'} ${bought.hold.cur}`}: type what arrived.</p>`
      : `<label class="check"><input type="checkbox" id="f-conv" ${f.convert ? 'checked' : ''}> Convert ${a.cur} to ${b.cur} (use an exchange rate)</label>`;
    el.innerHTML = `${toggle}
      ${f.convert ? `<div class="convbox">${fxBlockHtml({ from: a.cur, to: b.cur, amount: num(f.amount), rate: num(f.cRate), always: true, open: 'data-e="fxopen2"' })}<input id="f-crate" type="hidden" value="${esc(f.cRate)}">
        <label class="fxpeso"><span>Received (${b.cur})</span><input id="f-toamt" inputmode="decimal" value="${esc(f.toAmount)}" placeholder="0"></label>
        ${sides ? `<p class="hint" id="f-gain">${esc(gainText())}</p>` : ''}
        ${a.type === 'crypto' || b.type === 'crypto' ? '<small class="hint">Add the exchange’s buy or sell fee below (Fee, type “Trading fee”).</small>' : ''}</div>`
        : `<small class="hint">Off: the same number arrives in ${esc(b.name)}. Turn on when the amounts differ, like USDT to PHP.</small>`}`;
  }
  // the estimated gain or loss of the buy or sell being typed, against what you paid before
  function gainText() {
    const s = tradeSides(acctOf(f.acct), acctOf(f.toAcct)); if (!s) return '';
    const buy = s.side === 'buy', amt = num(f.amount), got = num(f.toAmount);
    return priceNote(get(), s, { qty: buy ? got : amt, paid: buy ? amt : got, fee: f.fee ? num(f.fee) || 0 : 0, skip: existing ? existing.id : '' });
  }
  function crossRate() {
    const a = acctOf(f.acct), b = acctOf(f.toAcct); if (!a || !b) return 0;
    const ra = rateFor(get(), a.cur), rb = rateFor(get(), b.cur);
    return ra > 0 && rb > 0 ? ra / rb : 0;
  }
  function syncCross(from) {
    const amt = num(f.amount), cr = $f('f-crate'), ta = $f('f-toamt');
    if (!cr || !ta) return;
    const showInv = () => { const a2 = acctOf(f.acct), b2 = acctOf(f.toAcct), box = $f('convrow'); if (a2 && b2 && box) fxBlockUpdate(box, { from: a2.cur, to: b2.cur, amount: num(f.amount), rate: num(f.cRate) }); };
    if (from === 'rate') { const r = num(f.cRate); if (amt > 0 && r > 0) { f.toAmount = String(Math.round(amt * r * 1e6) / 1e6); ta.value = f.toAmount; } }
    else if (from === 'to') { const t = num(f.toAmount); if (amt > 0 && t > 0) { f.cRate = prec(t / amt); cr.value = f.cRate; } }
    else { const r = num(f.cRate); if (amt > 0 && r > 0) { f.toAmount = String(Math.round(amt * r * 1e6) / 1e6); ta.value = f.toAmount; } }
    showInv();
    const gn = $f('f-gain'); if (gn) gn.textContent = gainText();
  }
  // a transfer of one asset from one place to another: no conversion, no rate
  const movesSame = () => { const a = acctOf(f.acct), b = acctOf(f.toAcct); return moveOnly() && f.kind === 'transfer' && !f.debt && !!a && !!b && a.cur === b.cur; };
  function renderFx() {
    renderShop();
    const a = acctOf(f.acct);
    const el = $f('fxline');
    if (!a || a.cur === HOME || a.cur === BASE) { el.innerHTML = ''; return; }
    if (!f.fx && f.fxMode !== 'peso') { const r = homeFx(get(), a.cur); f.fx = r ? prec(r) : ''; }
    if (movesSame()) { el.innerHTML = ''; return; }   // the same asset moving between places: nothing is converted, so no rate is asked
    // the rate and the home value are kept in two hidden fields; the person sees "Exchange Rate" and a three-line summary
    el.innerHTML = `${fxBlockHtml({ from: a.cur, to: HOME, amount: num(f.amount), rate: num(f.fx), always: true, open: 'data-e="fxopen"' })}<input id="f-fx" type="hidden" value="${esc(f.fx)}"><input id="f-peso" type="hidden" value="${esc(f.peso)}">`;
    updateFxVal();
  }
  function refreshFxView() { const a = acctOf(f.acct), el = $f('fxline'); if (a && el && a.cur !== HOME) fxBlockUpdate(el, { from: a.cur, to: HOME, amount: num(f.amount), rate: num(f.fx) }); }
  // two-way: whichever of the rate and the home value you typed last is kept, the other follows the amount
  function updateFxVal() {
    const pe = $f('f-peso'), fe = $f('f-fx');
    if (!pe || !fe) return;
    const amt = num(f.amount);
    if (f.fxMode === 'peso') {
      const pv = num(f.peso);
      if (amt > 0 && pv > 0) { f.fx = prec(pv / amt); fe.value = f.fx; }
    } else {
      const x = amt * num(f.fx);
      f.peso = x > 0 ? String(Math.round(x * 100) / 100) : '';
      pe.value = f.peso;
    }
    fe.value = f.fx; refreshFxView();
  }
  // ---- transfer fee (bank service fee, network fee, transfer fee): predicted from earlier transfers ----
  function feeCatOptions(sel) {
    const have = get().categories.filter((c) => !c.deleted && c.group === 'Fees' && (c.kind === 'expense' || c.kind === 'both'));
    const names = ['Transfer fee', 'Trading fee', 'Bank service fee', 'Network fee', 'Tax'].filter((n) => !have.some((c) => c.name === n));
    return `${have.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}${names.map((n) => `<option value="__new:${n}" ${sel === '__new:' + n ? 'selected' : ''}>${n}</option>`).join('')}<optgroup label="Other categories">${catOptions(sel, 'expense')}</optgroup>`;
  }
  function suggestFee() {
    if (f.kind !== 'transfer' || f.feeTouched) return;
    const p = predictFee(get(), f.acct, f.toAcct, num(f.amount) || 0);
    if (!p) { if (f.feeSuggested) { f.fee = ''; f.feeSuggested = false; } return; }
    f.fee = String(p.fee); f.feeCat = p.feeCat; f.feeBy = p.feeBy; f.feeSuggested = true;
  }
  function feeCalcTxt() { const a = acctOf(f.acct), b = acctOf(f.toAcct); const cur = f.feeBy === 'to' ? (b && b.cur) : (a && a.cur); return num(f.fee) > 0 ? `= ${fmt(num(f.fee), cur || HOME)}` : ''; }
  function recalcFee() { if (f.feeMode === 'pct') { const v = r9(((num(f.amount) || 0) * (num(f.feePct) || 0)) / 100); f.fee = v > 0 ? String(v) : ''; } }

  // ---- tax or discount on a plain entry (v16.29): the price you type is the base; the entry is saved at the final total, and the parts are kept so Edit can show them again ----
  function adjMath(base, disc, tax, fees = { x: { mode: 'pct', v: '' }, o: '' }) {
    const k = 10 ** (CUR[(acctOf(f.acct) || {}).cur] || { dec: 2 }).dec, r = (x) => Math.round(x * k) / k;
    const d = r(Math.min(Math.max(disc.mode === 'pct' ? base * (num(disc.v) || 0) / 100 : (num(disc.v) || 0), 0), base)), after = r(base - d), tv = num(tax.v) || 0;
    const inc = !!tax.incl, t = r(tax.mode === 'pct' ? (inc ? after - after / (1 + tv / 100) : after * tv / 100) : tv), goods = inc ? after : r(after + t);
    // credit card charges are added on top of what the shop charges: a cross-border (foreign transaction) fee, as a percent of the charge or an amount, and any other fee
    const fx = r(Math.max(fees.x.mode === 'pct' ? goods * (num(fees.x.v) || 0) / 100 : (num(fees.x.v) || 0), 0)), fo = r(Math.max(num(fees.o) || 0, 0));
    return { discAmt: d, taxAmt: t, feeX: fx, feeO: fo, feeAmt: r(fx + fo), total: r(goods + fx + fo) };
  }
  const isCard = () => (acctOf(f.acct) || {}).type === 'card';
  function renderAdj() {
    const el = $f('adjrow'); if (!el) return;
    if (f.kind === 'transfer' || f.showItems || f.debt) { el.innerHTML = ''; return; }
    if (f.adj && Math.abs((num(f.amount) || 0) - f.adj.total) > 1e-9) f.adj = null;   // you typed a different total: the breakdown no longer matches
    const cur = (acctOf(f.acct) || {}).cur || HOME, a = f.adj;
    el.innerHTML = a ? button({ html: `<span>Price ${esc(fmt(a.base, cur))}${a.discAmt ? ` − discount ${esc(fmt(a.discAmt, cur))}` : ''}${a.taxAmt ? ` ${a.tax.incl ? 'incl.' : '+'} tax ${esc(fmt(a.taxAmt, cur))}` : ''}${a.feeAmt ? ` + fees ${esc(fmt(a.feeAmt, cur))}` : ''}</span><b>Edit</b>`, kind: 'plain', cls: 'adjbtn on', e: 'adj-open' })
      : button({ label: isCard() ? 'Add tax, discount or card fees' : 'Add tax or discount', kind: 'link', cls: 'adjlink', e: 'adj-open' });
  }
  function openAdj() {
    const cur = (acctOf(f.acct) || {}).cur || HOME, a0 = f.adj, st = { base: a0 ? String(a0.base) : f.amount, disc: a0 ? { ...a0.disc } : { mode: 'pct', v: '' }, tax: a0 ? { ...a0.tax } : { mode: 'pct', v: cur === 'JPY' ? P8 : '', incl: false }, fees: a0 && a0.fees ? { x: { ...a0.fees.x }, o: a0.fees.o } : { x: { mode: 'pct', v: '' }, o: '' } };   // yen: the reduced 8% (food and daily needs) is filled in; change it to 10% for the standard rate
    const first8 = cur === 'JPY';
    const s2 = sheet(`<div id="adjf" data-nofocus>
      <div class="field"><span>Price before tax and discount</span><input id="aj-base" inputmode="decimal" autocomplete="off" value="${esc(st.base)}"></div>
      <div class="taxbox"><div class="taxhead"><span class="feelab">Discount</span></div><div class="taxrow"><input id="aj-d" inputmode="decimal" autocomplete="off" placeholder="e.g. 10" value="${esc(st.disc.v)}" aria-label="Discount"><div id="aj-dseg"></div></div></div>
      <div class="taxbox"><div class="taxhead"><span class="feelab">Tax</span></div><div class="taxrow"><input id="aj-t" inputmode="decimal" autocomplete="off" placeholder="e.g. 10" value="${esc(st.tax.v)}" aria-label="Tax"><div id="aj-tseg"></div></div>${first8 ? `<div class="chips" id="aj-tq">${button({ label: `${P8}% food`, kind: 'chip', attr: { 'data-q': P8 } })}${button({ label: `${P10}%`, kind: 'chip', attr: { 'data-q': P10 } })}</div>` : ''}<label class="chk"><input type="checkbox" id="aj-inc" ${st.tax.incl ? 'checked' : ''}> The price already includes the tax</label></div>
      ${isCard() ? `<div class="taxbox"><div class="taxhead"><span class="feelab">Credit card charges</span></div><small class="muted">Added on top of the price. Check your statement for the exact fee.</small>
        <div class="field"><span>Cross-border (foreign transaction) fee</span><div class="taxrow"><input id="aj-x" inputmode="decimal" autocomplete="off" placeholder="e.g. 1.6" value="${esc(st.fees.x.v)}" aria-label="Cross-border fee"><div id="aj-xseg"></div></div></div>
        <div class="field"><span>Other fees (amount)</span><input id="aj-o" inputmode="decimal" autocomplete="off" placeholder="e.g. 150" value="${esc(st.fees.o)}" aria-label="Other fees"></div></div>` : ''}
      <p class="hint" id="aj-res"></p>
      <div class="btnrow">${button({ label: 'Apply', kind: 'primary', id: 'aj-ok' })}${a0 ? button({ label: 'Remove', kind: 'ghost', id: 'aj-rm' }) : ''}</div></div>`, { title: isCard() ? 'Tax, discount and card fees' : 'Tax or discount' });
    const q = (id) => s2.el.querySelector(id), cu = (x) => esc(fmt(x, cur));
    const segs = () => { patchHtml(q('#aj-dseg'), seg({ options: [{ label: 'Percent %', value: 'pct' }, { label: 'Amount', value: 'amt' }], value: st.disc.mode, act: 'aj-dm', aria: 'Discount type', t1: true })); patchHtml(q('#aj-tseg'), seg({ options: [{ label: 'Rate %', value: 'pct' }, { label: 'Amount', value: 'amt' }], value: st.tax.mode, act: 'aj-tm', aria: 'Tax type', t1: true })); if (q('#aj-xseg')) patchHtml(q('#aj-xseg'), seg({ options: [{ label: 'Percent %', value: 'pct' }, { label: 'Amount', value: 'amt' }], value: st.fees.x.mode, act: 'aj-xm', aria: 'Cross-border fee type', t1: true })); };
    const calc = () => { const base = num(st.base) || 0, m = adjMath(base, st.disc, st.tax, st.fees); q('#aj-res').innerHTML = base > 0 ? `${cu(base)}${m.discAmt ? ` − discount ${cu(m.discAmt)}` : ''}${m.taxAmt && !st.tax.incl ? ` + tax ${cu(m.taxAmt)}` : ''}${m.taxAmt && st.tax.incl ? ` (includes tax ${cu(m.taxAmt)})` : ''}${m.feeX ? ` + cross-border fee ${cu(m.feeX)}` : ''}${m.feeO ? ` + other fees ${cu(m.feeO)}` : ''} = <b>${cu(m.total)}</b>` : 'Type the price to see the total.'; return m; };
    segs(); calc();
    s2.el.addEventListener('input', (e) => { if (e.target.id === 'aj-base') st.base = e.target.value; else if (e.target.id === 'aj-d') st.disc.v = e.target.value; else if (e.target.id === 'aj-t') st.tax.v = e.target.value; else if (e.target.id === 'aj-x') st.fees.x.v = e.target.value; else if (e.target.id === 'aj-o') st.fees.o = e.target.value; else if (e.target.id === 'aj-inc') return; calc(); });
    s2.el.addEventListener('change', (e) => { if (e.target.id === 'aj-inc') { st.tax.incl = e.target.checked; calc(); } });
    s2.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const act = b.dataset.act, v = b.dataset.v;
      if (act === 'aj-dm') { st.disc.mode = v; segs(); calc(); } else if (act === 'aj-tm') { st.tax.mode = v; segs(); calc(); } else if (act === 'aj-xm') { st.fees.x.mode = v; segs(); calc(); }
      else if (b.dataset.q) { st.tax = { ...st.tax, mode: 'pct', v: b.dataset.q }; q('#aj-t').value = b.dataset.q; segs(); calc(); }
      else if (b.id === 'aj-rm') { if (f.adj) { f.amount = tidy(f.adj.base); const fa = $f('f-amount'); fa.value = commasOn() ? withCommas(f.amount) : f.amount; } f.adj = null; s2.close(); fa_sync(); }
      else if (b.id === 'aj-ok') {
        const base = num(st.base) || 0; if (!(base > 0)) { toast('Type the price first.'); return; }
        const m = adjMath(base, st.disc, st.tax, st.fees);
        if (!(m.total > 0)) { toast('The total must be more than zero.'); return; }
        f.adj = { base, disc: { mode: st.disc.mode, v: st.disc.v }, tax: { mode: st.tax.mode, v: st.tax.v, incl: !!st.tax.incl }, discAmt: m.discAmt, taxAmt: m.taxAmt, fees: isCard() ? { x: { mode: st.fees.x.mode, v: st.fees.x.v }, o: st.fees.o } : undefined, feeX: m.feeX, feeO: m.feeO, feeAmt: m.feeAmt, total: m.total };
        f.amount = tidy(m.total); const fa = $f('f-amount'); fa.value = commasOn() ? withCommas(f.amount) : f.amount; s2.close(); fa_sync(); }
    });
  }
  function fa_sync() { const fa = $f('f-amount'); if (fa) fa.dispatchEvent(new Event('input', { bubbles: true })); renderAdj(); renderShop(); }
  function renderFee() {
    const el = $f('feerow');
    if (f.kind !== 'transfer' || f.debt) { el.innerHTML = ''; return; }
    suggestFee();
    const a = acctOf(f.acct), b = acctOf(f.toAcct);
    if (!a || !b) { el.innerHTML = ''; return; }
    const cur = f.feeBy === 'to' ? b.cur : a.cur;
    const sug = f.feeSuggested && !f.feeTouched;
    if (f.feeMode === 'none' && num(f.fee) > 0 && !f.feeModeSet) f.feeMode = 'fixed';   // a usual fee for the route, or a saved fee, opens the amount row
    const md = f.feeMode, who = (f.feeBy === 'to' ? b : a).name;
    el.innerHTML = `<div class="field feebox ${sug ? 'suggested' : ''}"><div class="feehead"><span class="feelab">Fee (optional)</span>${seg({ options: [['none', '0 Fee'], ['fixed', 'Fixed Amount'], ['pct', '% of the Transfer']].map(([value, label]) => ({ value, label })), value: md, e: 'feemode', aria: 'Fee' })}</div>
      ${sug && md !== 'none' ? '<small class="sugnote">usual fee for this route · change if different</small>' : ''}
      ${md === 'none' ? '' : `<div class="feedet">${textField({ label: md === 'pct' ? 'Fee % of the Transfer' : `Fee Amount (${cur})`, id: 'f-fee', inputmode: 'decimal', aria: 'Fee', placeholder: md === 'pct' ? 'e.g. 0.1' : '0', value: String(md === 'pct' ? f.feePct : f.fee) })}
        <div class="field"><span>Fee Responsibility</span>${seg({ options: [{ value: 'from', label: 'Maker', title: `Taken from the sender (${a.name})` }, { value: 'to', label: 'Taker', title: `Taken from the receiver (${b.name})` }], value: f.feeBy === 'to' ? 'to' : 'from', e: 'feeby', aria: 'Fee responsibility' })}</div>
        ${md === 'pct' ? `<small class="muted" id="feecalc">${feeCalcTxt()}</small>` : ''}
        <select id="f-feecat" aria-label="Fee type">${f.feeCat ? '' : '<option value="">Fee type</option>'}${feeCatOptions(f.feeCat)}</select>
        <small class="muted feewho">Taken from ${esc(who)}</small></div>`}</div>`;
    const fs = el.querySelector('#f-feecat');
    if (fs) enhanceSelect(fs, { title: 'Fee Type', addLabel: 'Add a new fee type', onAdd: async () => { const n = (await promptDialog('New fee type', '', { okLabel: 'Add', hint: 'For example: Withdrawal fee, Gas fee' }))?.trim(); if (!n) return; fs.add(new Option(n, '__new:' + n)); fs.value = '__new:' + n; fs.dispatchEvent(new Event('change', { bubbles: true })); } });
  }
  function topCats(kind, n) {
    const m = modelFor(kind);
    const top = [...m.classes.entries()].sort((x, y) => y[1].n - x[1].n).slice(0, n).map(([id]) => ({ id, p: 0 })), have = new Set([...m.classes.keys()]);
    // a category you just made has no entries yet, so the model does not know it: offer the newest ones straight away
    const fresh = get().categories.filter((c) => !c.deleted && !have.has(c.id) && c.group !== 'Adjustments' && (c.kind === kind || c.kind === 'both') && Date.now() - (c.createdAt || c.updatedAt || 0) < 30 * DAY_MS)
      .sort((a, b) => (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0)).slice(0, 2).map((c) => ({ id: c.id, p: 0 }));
    return [...top, ...fresh];
  }
  function candidates() { return f.name.trim() ? catCandidates(modelFor(f.kind), get().categories, f.name, f.kind, 6) : []; }
  // no category yet: offer the existing groups (the larger headings), most used first; tapping one lists its categories
  function groupSuggest(cm) {
    const m = modelFor(f.kind), use = new Map();
    for (const [id, v] of m.classes.entries()) { const c = cm.get(id); if (c) use.set(c.group, (use.get(c.group) || 0) + v.n); }
    for (const c of get().categories) if (!c.deleted && c.group !== 'Adjustments' && (c.kind === f.kind || c.kind === 'both') && !use.has(c.group)) use.set(c.group, 0);
    const gs = [...use.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([g]) => g);
    if (!gs.length) return '';
    return `<small class="muted">Not sure which category? Choose a group first:</small><div class="chips cattiles grptiles">${gs.map((g) => `${button({ html: `<i${bgStyle(groupColor(g))}>${groupLetter(g)}</i><span>${esc(g)}</span>`, kind: 'chip', cls: 'cattile', e: 'catgroup', attr: { 'data-v': g } })}`).join('')}</div>`;
  }
  // the icon inside the name box shows what the entry looks like it is: its category once known, a pen until then
  function renderNameIcon() {
    const el = $f('nameic'); if (!el) return;
    const c = f.kind !== 'transfer' && f.cat ? catMap(get()).get(f.cat) : null;
    el.innerHTML = c ? catIcon(c) : iconSvg(f.kind === 'transfer' ? 'swap' : 'pen');
  }
  function renderCats() {
    renderNameIcon();
    const el = $f('catrow');
    if (f.kind === 'transfer') { el.innerHTML = ''; return; }
    const cm = catMap(get());
    const typed = f.name.trim(), short = typed.length < 3;
    const cands = candidates().filter((x) => cm.has(x.id));
    const pl = (f.pred && f.pred.cats.length && typed) ? f.pred.cats.slice() : [];
    let list = typed ? (short ? [...cands, ...pl] : [...pl, ...cands]) : topCats(f.kind, 4);
    const seen = new Set(); list = list.filter((x) => !seen.has(x.id) && seen.add(x.id));
    if (f.cat && !list.some((x) => x.id === f.cat)) list.unshift({ id: f.cat, p: 0 });
    list = list.filter((x) => cm.has(x.id)).slice(0, 6);
    const guess = typed && !f.catTouched && f.cat && (f.guessWhy || (f.pred && f.pred.cats[0] ? `${Math.round(f.pred.cats[0].p * 100)}% sure` : ''));
    const nofit = typed.length >= 2 && !cands.length && !(f.pred && f.pred.cats.length && f.pred.conf >= 0.35);
    el.innerHTML = `<div class="field"><span>Category ${guess ? `<small class="muted">· guessed: ${esc(f.guessWhy || guess)}</small>` : ''}</span>
      ${guess && f.pred && f.pred.via ? `<small class="muted via">Matched through: ${esc(explain({ path: f.pred.via.path }))}</small>` : ''}
      <div class="chips cattiles">${list.map((x) => { const c = cm.get(x.id); return ` ${button({ html: `<i${bgStyle(groupColor(c.group))}>${catIcon(c)}</i><span>${esc(c.name)}</span>`, kind: 'chip', cls: `cat cattile ${f.cat === x.id ? 'on' : ''} ${guess && f.cat === x.id ? 'guess' : ''}`, e: 'cat', attr: { 'data-v': x.id } })}`; }).join('')}
      ${button({ html: `<i class="ghosti">${iconSvg('dots')}</i><span>All</span>`, kind: 'chip', cls: 'more cattile', e: 'allcats' })}
      ${button({ html: `<i class="ghosti"><svg class="cico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></i><span>New</span>`, kind: 'chip', cls: 'more cattile', e: 'newcat' })}</div>
      ${!f.cat || nofit ? groupSuggest(cm) : ''}
      ${nofit ? `${button({ label: `No category fits “${typed.slice(0, 24)}”. Add it as a new category`, kind: 'link', cls: 'nofit', e: 'newcat' })}` : ''}</div>`;
  }
  // Shop-price items: with a shop price set, the rows are typed in the shop's currency, as printed on the receipt.
  // On save the posted total is shared between the rows by ratio, so the parts add up to what the card posted.
  const shopMode = () => !!(f.orig && num(f.orig.amt) > 0 && f.shopItems !== false && f.kind === 'expense');
  const itemCur = () => (shopMode() ? f.orig.cur : (acctOf(f.acct) || {}).cur || HOME);
  const accK = () => 10 ** (CUR[(acctOf(f.acct) || {}).cur] || { dec: 2 }).dec;
  const P8 = String(TAX_PCT.reduced), P10 = String(TAX_PCT.standard);   // the two Japan tax rates as typed in the form
  const itemPh = () => fmt(0, itemCur(), { force: true });   /* the empty price shows the currency the row is typed in, like ₱0.00 or ¥0 */   /* the empty price shows the account's own currency, like ₱0.00 or ¥0 */
  const grossOf = (i) => Math.round((num(i.amt) || 0) * (i.q > 0 ? i.q : 1) * 100) / 100;
  const discOf = (i) => { if (!i.disc || !i.disc.on) return 0; const g = grossOf(i), v = num(i.disc.v) || 0; return Math.round(Math.min(Math.max(i.disc.mode === 'pct' ? (g * v) / 100 : v, 0), g) * 100) / 100; };
  const lineOf = (i) => Math.round((grossOf(i) - discOf(i)) * 100) / 100;
  const itemBase = () => f.items.reduce((s2, i) => s2 + lineOf(i), 0);
  const kOf = () => 10 ** (CUR[itemCur()] || { dec: 2 }).dec;
  const wdOf = () => { if (!f.wd || !f.wd.on) return 0; const b = itemBase(), v = num(f.wd.v) || 0, k = kOf(); return Math.round(Math.min(Math.max(f.wd.mode === 'pct' ? (b * v) / 100 : v, 0), b) * k) / k; };   // a discount on the whole bill, taken off the items before the whole-bill tax
  const wRatio = () => { const b = itemBase(); return b > 0 ? wdOf() / b : 0; };
  // the category a row's suggestions follow: the nearest earlier item that has one, else the entry's own category
  // in yen the reduced 8% (food) comes first: most receipts are food
  const taxFirst8 = () => (((($f('f-cur') || {}).value) || (acctOf(f.acct) || {}).cur || '') === 'JPY');
  const ctxCat = (i) => { for (let j = i - 1; j >= 0; j--) if (f.items[j] && f.items[j].cat) return f.items[j].cat; return f.cat || ''; };
  const ownTax = (i) => { if (!i.tx || !i.tx.on) return 0; const k = kOf(); return Math.round(Math.max(lineOf(i) * (1 - wRatio()) * (num(i.tx.v) || 0) / 100, 0) * k) / k; };   // this line's own tax (for example 8% on food)
  const ownTaxSum = () => f.items.reduce((s2, i) => s2 + ownTax(i), 0);
  const plainBase = () => f.items.reduce((s2, i) => s2 + (i.tx && i.tx.on ? 0 : lineOf(i)), 0) * (1 - wRatio());   // lines without their own tax: the whole-bill rate applies to these
  const taxOf = () => { if (!f.tax || !f.tax.on) return 0; const v = num(f.tax.v) || 0, k = kOf(); return Math.round(Math.max(f.tax.mode === 'pct' ? (plainBase() * v) / 100 : v, 0) * k) / k; };
  function itemSum() { return itemBase() - wdOf() + ownTaxSum() + taxOf(); }
  // the rows, the whole-bill discount and the tax in shop money, then the same parts in the card's money (they add up to the posted amount)
  function shopParts(paid) {
    const rows = f.items.map((i, ix) => [i, ix]).filter(([i]) => i.n.trim() || num(i.amt));
    const wd = wdOf(), tb = taxOf(), to = ownTaxSum(), tx = Math.round((tb + to) * kOf()) / kOf();
    const shop = [...rows.map(([i]) => lineOf(i)), ...(rows.length && wd > 0 ? [-wd] : []), ...(rows.length && tx > 0 ? [tx] : [])];
    const own = shopMode() ? allocateProportional(paid, shop, accK()) : null;
    return { rows: rows.map(([, ix]) => ix), shop, own, hasWd: rows.length && wd > 0, hasTx: rows.length && tx > 0 };
  }
  const rowOwn = (ix) => { const p = shopParts(num(f.amount) || 0); const j = p.rows.indexOf(ix); return p.own && j >= 0 ? p.own[j] : null; };
  function wdText() { const d = wdOf(), cur = itemCur(); return d > 0 ? `Discount ${fmt(d, cur)} off ${fmt(itemBase(), cur)}` : 'Type the percent or the amount taken off at the till.'; }
  const itemLineBase = (it) => { const g = grossOf(it), d = discOf(it); const base = (it.q > 1 ? `${it.q} × ${esc(it.amt || 0)}` : ''); const tx0 = ownTax(it); if (!d && !base && !tx0) return ''; const cur = itemCur(); const tx = ownTax(it); return `${base}${base && d ? ' ' : ''}${d ? `− ${fmt(d, cur)} discount` : ''}${tx ? `${base || d ? ' ' : ''}+ ${fmt(tx, cur)} tax (${num(it.tx.v) || 0}%)` : ''} = ${fmt(lineOf(it) + tx, cur)}`; };
  const itemLine = (it) => `${itemLineBase(it)}${itemConv(f.items.indexOf(it))}`;
  const itemConv = (ix) => { const v = shopMode() ? rowOwn(ix) : null, a = acctOf(f.acct); return v == null || !a ? '' : ` → ${fmt(v, a.cur)} of what your card posted`; };
  function taxText() { const t = taxOf(), cur = itemCur(); return t > 0 ? `Tax ${fmt(t, cur)} on ${fmt(plainBase(), cur)}` : 'Type the tax rate or the amount from the receipt.'; }
  function renderItems(reveal) { const box = $f('itemsrow'); if (box) keepScroll(box, renderItemsNow, reveal); }
  function renderItemsNow() {
    const el = $f('itemsrow'); syncItemName();
    if (f.kind !== 'expense') { el.innerHTML = ''; return; }
    if (!f.showItems) { el.innerHTML = `${button({ html: `${ic('split')} Split into items (groceries, receipts)`, kind: 'link', cls: 'split', e: 'items-on' })}`; return; }
    const nIt = f.items.filter((x) => x.n || x.amt).length || f.items.length;
    const sumRow = `<div class="itemsum">${button({ kind: 'plain', cls: 'itemsumbtn', e: 'items-open', html: `${ic('split')}<span class="sumtx"><b>${nIt} item${nIt === 1 ? '' : 's'} on this receipt</b><small id="itemsumline"></small></span><em>Edit</em>` })}</div>`;
    if (!f.itemsOpen) { el.innerHTML = sumRow + itemDetails(); updateItemLeft(); const dt = el.querySelector('.itemdet'); if (dt) dt.addEventListener('toggle', () => { f.itemDetOpen = dt.open; }); return; }
    el.innerHTML = sumRow + popBox({ fresh: !el.querySelector('#itembox'), title: 'Items on This Receipt', hint: 'Price of one, then tap + for more of the same.', done: { e: 'items-done' }, remove: { label: 'Remove items', e: 'items-off' }, cls: 'items itembox', id: 'itembox', body: `${shopMode() || (f.orig && num(f.orig.amt) > 0) ? `<div class="taxhead shopitems"><span class="feelab">Prices as on the shop receipt (${esc(f.orig.cur)})</span>${toggle({ label: 'Shop prices', on: shopMode(), e: 'items-shop' })}</div><small class="muted" id="itemshopnote">${esc(shopNote())}</small>` : ''}
      <div class="chips itemsugg" id="itemsugg" aria-label="Items you often add"></div><datalist id="itemnames">${rankItemNames(get(), '', f.name, f.cat, f.items.map((x) => x.n), 40).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <div id="itemlist">${f.items.map((it, i) => `<div class="item" data-i="${i}">
        <input class="in-n" list="itemnames" autocomplete="off" placeholder="Item" value="${esc(it.n)}" aria-label="Item name">
        <select class="in-c" aria-label="Item category"><option value="">Same as above</option>${catOptions(it.cat, 'expense', ctxCat(i))}</select>
        <div class="inamt"><input class="in-a" inputmode="decimal" placeholder="${esc(itemPh())}" value="${esc(it.amt)}" aria-label="Price of one, you can type a sum like 120+45">${button({ label: '=', kind: 'plain', cls: 'calcin', e: 'item-calc', aria: 'Calculator: type a sum such as 120+45*2, then tap = ', title: 'Calculator', attr: { 'data-v': i } })}</div>
        <div class="qty" role="group" aria-label="Quantity">${button({ label: '−', kind: 'plain', e: 'item-q', v: `${i}:-1`, aria: 'One less' })}<input class="in-q" data-noclear="1" inputmode="numeric" autocomplete="off" value="${it.q > 0 ? it.q : 1}" aria-label="Quantity, you can type it">${button({ label: '+', kind: 'plain', e: 'item-q', v: `${i}:1`, aria: 'One more' })}</div>
        ${it.disc && it.disc.on ? `<div class="idisc iadj"><span class="iadjlab">Discount</span><input class="in-d" inputmode="decimal" autocomplete="off" placeholder="${it.disc.mode === 'pct' ? 'e.g. 20' : 'e.g. 50'}" value="${esc(it.disc.v)}" aria-label="Discount ${it.disc.mode === 'pct' ? 'percent' : 'amount'}">${seg({ options: [{ label: 'Amount', value: 'amt' }, { label: '%', value: 'pct' }], value: it.disc.mode === 'pct' ? 'pct' : 'amt', e: 'disc-mode', aria: 'Discount type', t1: true, pack: (m) => `${i}:${m}` })}</div>` : ''}
        ${it.tx && it.tx.on ? `<div class="itax iadj"><span class="iadjlab">Tax</span><input class="in-t" inputmode="decimal" autocomplete="off" placeholder="Other %" value="${esc(it.tx.v)}" aria-label="Tax rate percent for this item">${seg({ options: [...(taxFirst8() ? [{ label: `${P8}%`, value: P8, title: 'Reduced rate: food and non-alcoholic drinks' }, { label: `${P10}%`, value: P10, title: 'Standard consumption tax' }] : [{ label: `${P10}%`, value: P10, title: 'Standard consumption tax' }, { label: `${P8}%`, value: P8, title: 'Reduced rate: food and non-alcoholic drinks' }])], value: [P10, P8].includes(String(it.tx.v)) ? String(it.tx.v) : null, e: 'item-tax-set', aria: 'Tax rate', t1: true, pack: (m) => `${i}:${m}` })}</div>` : ''}
        <div class="itail"><small class="muted iline">${itemLine(it)}</small>${toggle({ label: `${it.disc && it.disc.on ? '✓ ' : ''}Discount`, on: !!(it.disc && it.disc.on), e: 'item-disc', v: i })}${toggle({ label: `${it.tx && it.tx.on ? '✓ ' : ''}Tax`, on: !!(it.tx && it.tx.on), e: 'item-tax', v: i })}${button({ label: 'Remove item', kind: 'link', cls: 'rm', e: 'item-del', v: i, aria: 'Remove this item' })}</div></div>`).join('')}</div>
      <div class="itemfoot">${button({ label: '+ Add item', kind: 'link', e: 'item-add' })}<span id="itemleft"></span></div>
      <div class="taxbox wbbox" id="wdbox"><div class="taxhead"><span class="feelab">Whole Bill</span><span class="wbtog">${toggle({ label: 'Discount', on: f.wd.on, e: 'wd-toggle' })}${toggle({ label: 'Tax', on: f.tax.on, e: 'tax-toggle' })}</span></div>
        ${f.wd.on || f.tax.on ? `<div class="wbcols">
        ${f.wd.on ? `<div class="taxdet wbcol" id="wdcol"><span class="feelab">Discount</span><input id="f-wdv" inputmode="decimal" autocomplete="off" placeholder="${f.wd.mode === 'pct' ? 'e.g. 10' : 'e.g. 100'}" value="${esc(f.wd.v)}" aria-label="Discount ${f.wd.mode === 'pct' ? 'percent' : 'amount'}">${seg({ options: [{ label: '%', value: 'pct' }, { label: 'Amount', value: 'amt' }], value: f.wd.mode === 'pct' ? 'pct' : 'amt', e: 'wd-mode', aria: 'Discount type', t1: true })}
          <small class="muted" id="wdcalc">${wdText()}</small></div>` : ''}
        ${f.tax.on ? `<div class="taxdet wbcol" id="taxcol"><span class="feelab">Tax</span><input id="f-taxv" inputmode="decimal" autocomplete="off" placeholder="${f.tax.mode === 'pct' ? 'e.g. 10' : 'e.g. 150'}" value="${esc(f.tax.v)}" aria-label="Tax ${f.tax.mode === 'pct' ? 'rate percent' : 'amount'}">${seg({ options: [{ label: '%', value: 'pct' }, { label: 'Amount', value: 'amt' }], value: f.tax.mode === 'pct' ? 'pct' : 'amt', e: 'tax-mode', aria: 'Tax type', t1: true })}
          ${f.tax.mode === 'pct' ? '<div class="chips taxchips">' + (taxFirst8() ? button({ label: `${P8}% (reduced)`, kind: 'chip', e: 'tax-set', v: P8 }) + button({ label: `${P10}%`, kind: 'chip', e: 'tax-set', v: P10 }) : button({ label: `${P10}%`, kind: 'chip', e: 'tax-set', v: P10 }) + button({ label: `${P8}% (reduced)`, kind: 'chip', e: 'tax-set', v: P8 })) + '</div>' : ''}
          <small class="muted" id="taxcalc">${taxText()}${ownTaxSum() ? ' (items with their own tax are left out)' : ''}</small></div>` : ''}</div>` : ''}</div>` });
    el.querySelectorAll('select.in-c').forEach((sel) => enhanceSelect(sel, { title: 'Category', addLabel: 'Add a new category', onAdd: () => openCategoryForm({ kind: 'expense', onDone: (c) => { sel.add(new Option(c.name, c.id)); sel.value = c.id; sel.dispatchEvent(new Event('change', { bubbles: true })); } }) }));
    updateItemLeft(); fillItemSugg();
  }
  // chips of items you usually list for this "What is it?" (or category); tap one to add it with its usual category
  function fillItemSugg() {
    const el = $f('itemsugg'); if (!el) return;
    const list = itemsForWhat(get(), f.name, f.cat, f.items.map((x) => x.n));
    el.innerHTML = list.length ? `<small class="hint">${f.name.trim() ? `Often on "${esc(f.name.trim())}"` : 'Often listed'}:</small>` + list.map((s, k) => `${button({ label: `+ ${s.n}`, kind: 'chip', e: 'item-sug', attr: { 'data-v': k } })}`).join('') : '';
    el._list = list;
  }
  function updateItemLeft() {
    const el = $f('itemleft');
    const a = acctOf(f.acct), sm = shopMode(); const total = sm ? num(f.orig.amt) : num(f.amount) || 0; const left = total - itemSum();
    const cur = sm ? f.orig.cur : a ? a.cur : HOME, okk = Math.abs(left) < 0.005;
    const msg = okk ? (sm ? 'Items add up to the shop price' : 'Items add up to the total') : (left > 0 ? `${fmt(left, cur)} not assigned yet` : `Items are ${fmt(-left, cur)} over the ${sm ? 'shop price' : 'total'}`);
    if (el) { el.className = okk ? 'ok' : 'off'; el.textContent = msg; }
    syncItemName();
    const sl = $f('itemsumline'); if (sl) { sl.className = okk ? 'ok' : 'off'; sl.textContent = msg; }
    const sh = $f('itemshopnote'); if (sh) sh.textContent = shopNote();
    if (sm) document.querySelectorAll('#itemlist .item').forEach((row) => { const ln = row.querySelector('.iline'); const it = f.items[+row.dataset.i]; if (ln && it) ln.innerHTML = itemLine(it); });
  }
  // read-only breakdown of the items: name, price of one, quantity, the shop currency and the amount in the account's currency (collapsed until opened)
  function itemDetails() {
    const rows = f.items.map((it, ix) => [it, ix]).filter(([it]) => it.n.trim() || num(it.amt));
    if (!rows.length) return '';
    const sm = shopMode(), a = acctOf(f.acct), cur = itemCur(), acur = a ? a.cur : HOME;
    const body = rows.map(([it, ix]) => {
      const own = sm ? rowOwn(ix) : null, shown = own != null ? own : lineOf(it) + ownTax(it);
      return `<div class="idrow"><span class="idn">${esc(it.n.trim() || 'Item')}</span><span class="idp">${fmt(num(it.amt) || 0, cur)}</span><span class="idq">× ${it.q > 0 ? it.q : 1}</span><span class="idc">${esc(cur)}</span><b class="idv">${fmt(shown, acur)}</b></div>`;
    }).join('');
    const head = `<div class="idrow idhead"><span class="idn">Item</span><span class="idp">Price</span><span class="idq">Qty</span><span class="idc">Cur.</span><span class="idv">${sm ? `In ${esc(acur)}` : 'Amount'}</span></div>`;
    return `<details class="itemdet" ${f.itemDetOpen ? 'open' : ''}><summary>Item details</summary><div class="idlist">${head}${body}</div></details>`;
  }
  function shopNote() {
    if (!shopMode()) return '';
    const a = acctOf(f.acct), paid = num(f.amount) || 0;
    if (!(paid > 0)) return 'Type the amount your card posted above; each item is then worked out from it.';
    const sumShop = itemSum(); if (!(sumShop > 0)) return '';
    return `Prices are in ${f.orig.cur}. Your card posted ${fmt(paid, a.cur)}, shared by each item's part of ${fmt(sumShop, f.orig.cur)} (1 ${f.orig.cur} = ${+(paid / sumShop).toFixed(4)} ${a.cur}), so the items add up to exactly ${fmt(paid, a.cur)}.`;
  }
  // Count by group (Advanced): how many drinks, snacks... no names, no prices. Sukli works out roughly what each group costs from many receipts.
  function partsHint() {
    const pts = f.kind === 'expense' && !document.body.classList.contains('simple') && f.name !== f.partsOff ? splitParts(f.name) : null;
    const listHint = pts && !parseRoute(f.name) ? `<p class="relhint partshint">Looks like one receipt with ${pts.length} things (${esc(pts.map((x) => (x.k > 1 ? x.k + ' ' : '') + x.n).join(', '))}). The total is split between them. ${button({ label: 'Count them by group', kind: 'link', e: 'parts-use' })} ${button({ label: 'Not a list', kind: 'link', cls: 'muted', e: 'parts-off' })}</p>` : '';
    return listHint;
  }
  // "Paid for others": you paid the whole bill and part of it belongs to other people (one or many, equal / amounts / percent, with or without your own share).
  // Your part is the expense; each person's part is a Lent transfer to their line under Owed to you. Nothing of theirs counts as your spending.
  const owedPeople = () => get().accounts.filter((x) => !x.deleted && !x.archived && isOwed(x));
  const r2c = (x) => Math.round(x * 100) / 100;
  const newOth = () => ({ on: true, mode: 'equal', me: true, rows: [{ who: (owedPeople()[0] || {}).id || '', v: '' }] });
  function othParts() {
    const o = f.others || newOth(), T = num(f.amount) || 0, rows = o.rows.filter((r) => r.who), n = rows.length; let list = [], mine = 0, err = '';
    if (new Set(rows.map((r) => r.who)).size !== n) err = 'Choose each person only once.';
    if (o.mode === 'equal') {
      const parts = n + (o.me ? 1 : 0), sh = parts ? r2c(T / parts) : 0; list = rows.map((r) => ({ who: r.who, amt: sh }));
      const diff = r2c(T - sh * n); if (o.me) mine = Math.max(0, diff); else if (list.length) list[list.length - 1].amt = r2c(sh + diff);
    } else if (o.mode === 'amount') {
      list = rows.map((r) => ({ who: r.who, amt: r2c(num(r.v) || 0) })); const sum = list.reduce((q, x) => q + x.amt, 0); mine = r2c(T - sum);
      if (T > 0 && mine < -0.004) err = err || 'Their parts add up to more than the bill.';
      if (T > 0 && !o.me && Math.abs(mine) > 0.004) err = err || 'Their parts must add up to the whole bill when you are not part of it.';
      if (o.me) mine = Math.max(0, mine); else mine = 0;
    } else {
      const P = rows.reduce((q, r) => q + (num(r.v) || 0), 0); list = rows.map((r) => ({ who: r.who, amt: r2c(T * (num(r.v) || 0) / 100) }));
      if (P > 100.004) err = err || 'The percentages add up to more than 100.';
      if (!o.me && Math.abs(P - 100) > 0.004) err = err || 'The percentages must add up to 100 when you are not part of the bill.';
      const sum = list.reduce((q, x) => q + x.amt, 0); if (o.me) mine = Math.max(0, r2c(T - sum)); else { mine = 0; const d = r2c(T - sum); if (list.length && Math.abs(d) < 0.05) list[list.length - 1].amt = r2c(list[list.length - 1].amt + d); }
    }
    return { total: T, list, mine, err };
  }
  function othSum() {
    const sl = $f('othsumline'), el = $f('oth-sum'); if (!el && !sl) return; const a = acctOf(f.acct), c = (a && a.cur) || HOME, P = othParts(), nm = (id) => { const x = acctOf(id); return x ? x.name : '?'; }, m = (n) => esc(fmt(n, c, { force: true }));
    const line = P.total > 0 ? `${f.others.me ? `You (spending): <b>${m(P.mine)}</b> · ` : 'You paid it all and are not part of it · '}${P.list.map((x) => `${esc(nm(x.who))}: <b>${m(x.amt)}</b>`).join(' · ') || 'choose who you paid for'}` : 'Type the total first.';
    form.querySelectorAll('.othrow.eq').forEach((row) => { const x = P.list.find((q) => q.who === (f.others.rows[+row.dataset.i] || {}).who); const out = row.querySelector('.othshare'); if (out) out.innerHTML = x && P.total > 0 ? m(x.amt) : ''; });
    if (el) el.innerHTML = line + (P.total > 0 && P.err ? `<br><span class="oth-err">${esc(P.err)}</span>` : '');
    if (sl) sl.innerHTML = line + (P.total > 0 && P.err ? ` · <span class="oth-err">${esc(P.err)}</span>` : '');
  }
  function othersHtml() {
    if (f.kind !== 'expense' || (existing && (existing.splitId || existing.paidFor || existing.lent))) return '';
    if (!f.others || !f.others.on) return `${button({ html: `${ic('split')} Paid for others? (they pay you back later)`, kind: 'link', cls: 'split', e: 'oth-on' })}`;
    const o = f.others, ppl = owedPeople(), mode = o.mode, ph = mode === 'pct' ? '%' : 'Amount';
    const nP = o.rows.filter((x) => x.who).length, sumRow = `<div class="itemsum">${button({ kind: 'plain', cls: 'itemsumbtn', e: 'oth-open', html: `${ic('split')}<span class="sumtx"><b>Paid for ${nP || 'others'}${nP ? (nP === 1 ? ' person' : ' people') : ''}</b><small id="othsumline"></small></span><em>Edit</em>` })}</div>`;
    if (!f.othOpen) return sumRow;
    return sumRow + popBox({ fresh: !$f('othbox'), title: 'Paid for Others', hint: 'Their parts are not your spending. Each waits under Owed to You until that person pays you back.', done: { e: 'oth-done' }, remove: { label: 'Remove', e: 'oth-off' }, cls: 'items othbox', id: 'othbox', body: `
      <div class="chips othmode">${[['equal', 'Split Equally'], ['amount', 'Set Each Amount'], ['pct', 'Percentages']].map(([k, l]) => `${button({ html: `${l}`, kind: 'chip', cls: `${mode === k ? 'on' : ''}`, e: 'oth-mode', attr: { 'data-v': k } })}`).join('')}</div>
      <div id="othrows">${o.rows.map((r, i) => `<div class="cnt othrow ${mode === 'equal' ? 'eq' : ''}" data-i="${i}"><select class="oth-who" aria-label="Who owes you"><option value="">Choose a person</option>${ppl.filter((x) => x.id === r.who || !o.rows.some((q, j) => j !== i && q.who === x.id)).map((x) => `<option value="${x.id}" ${r.who === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="__new">+ Add a new person</option></select>${mode === 'equal' ? '<b class="othshare"></b>' : `<div class="inamt othamt"><input class="oth-n" data-noclear="1" inputmode="decimal" placeholder="${ph}" value="${esc(r.v || '')}" aria-label="${mode === 'pct' ? 'Percent they owe, you can type a sum' : 'Amount they owe, you can type a sum like 120+45'}">${button({ label: '=', kind: 'plain', cls: 'calcin', e: 'oth-calc', aria: 'Calculator: type a sum such as 120+45, then tap =', title: 'Calculator', attr: { 'data-v': i } })}</div>`}${o.rows.length > 1 ? `${button({ html: `${ic('x')}`, kind: 'plain', cls: 'iconbtn', e: 'oth-del', aria: 'Remove person', attr: { 'data-v': i } })}` : ''}</div>`).join('')}</div>
      <div class="itemfoot">${button({ label: '+ Add another person', kind: 'link', e: 'oth-add' })}</div>
      ${mode === 'equal' ? `<small class="muted othcount">${nP ? `${nP + (o.me ? 1 : 0)} ways: ${o.me ? 'you and ' : ''}${nP} ${nP === 1 ? 'person' : 'people'}, the same share each` : 'Choose each person you paid for.'}</small>` : ''}
      <label class="check"><input type="checkbox" class="oth-me" ${o.me ? '' : 'checked'}> <span>I paid the bill but I am not part of it (I did not use any of it)</span></label>
      <p class="hint" id="oth-sum"></p>` });
  }
  /* each person can be in the bill only once: choosing someone again takes them out of the row they were in before */
  function othOnce(i) { const w = f.others.rows[i].who; if (!w) return; const gone = []; f.others.rows.forEach((r, j) => { if (j !== i && r.who === w) gone.push(j); });
    if (!gone.length) return; for (const j of gone.reverse()) { if (f.others.rows.length > 1) { f.others.rows.splice(j, 1); if (j < i) i -= 1; } else f.others.rows[j].who = ''; } toast('That person was already in this bill, so the earlier line was removed.'); renderCounts(); }
  async function othNew(i) {
    const n = (await promptDialog('Who did you pay for?', '', { okLabel: 'Add', hint: 'A name is enough, for example Ana or Kuya Ben.' }))?.trim(); if (!n) { f.others.rows[i].who = ''; renderCounts(); return; }
    const ex = get().accounts.find((x) => !x.deleted && isOwed(x) && x.name.toLowerCase() === n.toLowerCase()); const id = ex ? ex.id : uid();
    if (!ex) commit((d) => { d.accounts.push(stamp({ id, name: n, cur: HOME, type: 'owed', open: 0, include: true, archived: false })); });
    f.others.rows[i].who = id; othOnce(i); renderCounts();
  }
  function fillOth() { const o = $f('othrow'); if (!o) return; o.innerHTML = othersHtml();
    o.querySelectorAll('select.oth-who').forEach((sel) => enhanceSelect(sel, { title: 'Who Did You Pay For?', addLabel: 'Add a new person', onAdd: () => othNew(+sel.closest('.othrow').dataset.i) })); }   // the picker hides the "+ Add a new person" choice of the list, so it is given back as the picker's own Add button
  function renderCounts() {
    const el = $f('countsrow');
    if (f.kind !== 'expense') { el.innerHTML = ''; fillOth(); return; }
    const ph = partsHint();      // below the keypad on purpose: a row appearing above it would move the keys while typing
    if (!f.showCounts) { el.innerHTML = ph + `${button({ html: `${ic('split')} Count by group (drinks, snacks...)`, kind: 'link', cls: 'split', e: 'counts-on' })}` ; fillOth(); othSum(); return; }
    const db3 = get(), gs = Object.keys(groupsOf(db3));
    const nC = f.counts.filter((x) => x.g).length, sumRow = `<div class="itemsum">${button({ kind: 'plain', cls: 'itemsumbtn', e: 'counts-open', html: `${ic('split')}<span class="sumtx"><b>${nC ? `${nC} group${nC === 1 ? '' : 's'} counted` : 'Count by group'}</b><small>${esc(f.counts.filter((x) => x.g && num(x.n) > 0).map((x) => `${tidy(num(x.n))} ${x.g}`).join(' · ') || 'Choose a group and how many')}</small></span><em>Edit</em>` })}</div>`;
    if (!f.countsOpen) { el.innerHTML = ph + sumRow; fillOth(); othSum(); return; }
    el.innerHTML = ph + sumRow + popBox({ fresh: !$f('countbox'), title: 'Count by Group', hint: 'No names or prices, just how many.', done: { e: 'counts-done' }, remove: { label: 'Remove', e: 'counts-off' }, cls: 'items countbox', id: 'countbox', body: `
      <div id="countlist">${f.counts.map((c, i) => `<div class="cnt" data-i="${i}">
        <select class="cnt-g" aria-label="Group"><option value="">Choose group</option>${gs.map((g) => `<option value="${esc(g)}" ${c.g === g ? 'selected' : ''}>${esc(g)}${unitOf(db3, g) === 'kg' ? ' (kg)' : ''}</option>`).join('')}</select>
        <input class="cnt-n" inputmode="decimal" placeholder="${c.g && unitOf(db3, c.g) === 'kg' ? 'kg, e.g. 0.35' : 'how many'}" value="${esc(c.n)}" aria-label="How many">
        ${button({ label: 'Remove', kind: 'link', cls: 'rm', e: 'count-del', v: i, aria: 'Remove this group' })}</div>`).join('')}</div>
      <div class="itemfoot">${button({ label: '+ Add group', kind: 'link', e: 'count-add' })}</div>` }); fillOth(); othSum();
    el.querySelectorAll('select.cnt-g').forEach((sel) => enhanceSelect(sel, { title: 'Group', addLabel: 'Add a new group', onAdd: async () => {
      const nm = await promptDialog('New group', '', { okLabel: 'Next', hint: 'Group by price level, for example "drinks" and "ready meals" apart.' }); if (!nm || !nm.trim()) return;
      const kg = await confirmDialog('Is it counted by weight (kg)?', 'Yes, by weight', false, 'No, by pieces');
      const g = addGroup(nm, kg ? 'kg' : 'pc'); if (!g) return; sel.add(new Option(g, g)); sel.value = g; sel.dispatchEvent(new Event('change', { bubbles: true })); } }));
  }
  // optional "posted" date for a card entry: it counts in the statement of that day (for a charge made on the statement day that the bank posts the next day)
  function renderPosted() {
    const el = $f('postedrow'), a = acctOf(f.acct), show = f.kind !== 'transfer' && a && a.type === 'card' && a.stmtDay > 0;
    if (!show) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false; const day = String(f.date).slice(0, 10);
    if (f.postedOn && (!f.posted || f.posted <= day)) f.posted = addDay(day, 1);
    if (!f.postedOn) { el.innerHTML = `${button({ label: 'Posted on a later day? (optional)', kind: 'link', e: 'postedon' })}`; return; }
    const p = periodFor(a, f.posted);
    el.innerHTML = `<div class="field"><span>Posted date ${button({ label: 'Remove', kind: 'link', e: 'postedoff' })}</span>${button({ html: `${esc(prettyDate(f.posted + ' 00:00:00').split(' · ')[0])}${ic('calendar')}`, kind: 'plain', cls: 'whenbtn', e: 'posted' })}<small class="muted">Counts in the statement ${p ? esc(p.label) : ''}, not the one for ${esc(prettyDate(f.date).split(' · ')[0])}.</small></div>`;
  }
  function renderWhen() {
    const pd = prettyDate(f.date);
    if (f.kind === 'transfer') { $f('f-when').innerHTML = `<span>${esc(pd)}</span>${ic('calendar')}`; return; }
    const [d, t] = pd.split(' · '), cy = String(new Date().getFullYear());                  // beside Account there is little room: date on top, time under it
    $f('f-when').innerHTML = `<span class="w2"><b>${esc(d.replace(new RegExp(',? ' + cy + '$'), ''))}</b>${t ? `<small>${esc(t)}</small>` : ''}</span>${ic('calendar')}`;
  }
  function renderBtns() {
    $f('btns').innerHTML = `${existing ? `${button({ label: 'Delete', kind: 'danger-ghost', e: 'del' })}` : ''}
      ${existing ? '' : `${button({ label: 'Save and add another', kind: 'ghost', e: 'save-again' })}`}
      ${button({ label: (() => { const c = addCfg(get()), k = f.kind === 'transfer' && !f.flow ? 'transfer' : f.debt ? '' : f.kind; return c.confirmSave && KIND_META[k] && !existing ? `Save ${KIND_META[k].label.toLowerCase()}` : 'Save'; })(), kind: 'primary', e: 'save' })}`;
  }
  // warnings: budget and spending limit, income, card bills, cash for upcoming payments
  let safeTimer;
  function renderSafety() {
    clearTimeout(safeTimer);
    safeTimer = setTimeout(() => {
      const el = $f('safety'); if (!el) return;
      if (f.kind !== 'expense' && f.kind !== 'transfer') { el.innerHTML = ''; return; }
      const cm = catMap(get()), c = cm.get(f.cat);
      const list = f.kind === 'expense' ? safetyCheck(get(), { amount: num(f.amount), acctId: f.acct, kind: f.kind, date: f.date, group: c ? c.group : '' }) : [];
      const fa = acctOf(f.acct); if (fa && (fa.promos || []).length) { const li = lockInfo(get(), fa, (f.date || '').slice(0, 10) || undefined); if (li.locked > 0 && num(f.amount) > li.available) list.push({ level: 'warn', text: `${fmt(li.locked, fa.cur)} in ${fa.name} is locked until ${li.nextUnlock}. Taking out more than ${fmt(li.available, fa.cur)} may cost you the promo rate.` }); }
      el.innerHTML = list.map((x) => `<div class="sf ${x.level}" role="${x.level === 'danger' ? 'alert' : 'note'}"><strong>${x.level === 'danger' ? 'Careful: ' : x.level === 'warn' ? 'Heads up: ' : ''}</strong>${esc(x.text)}</div>`).join('');
    }, 120);
  }

  // ---------- prediction ----------
  function refreshPred() {
    if (f.kind === 'transfer') return;
    const a = acctOf(f.acct);
    f.pred = predictSmart(modelFor(f.kind), get().categories, f.name, num(f.amount) || 0, { acct: f.acct, cur: a && a.cur, hour: hourOf(f.date) }, f.kind);   // your history first, then what the words mean (semcat.js)
    if (!f.catTouched && f.name.trim()) {
      const cands = candidates(), typed = f.name.trim();
      if (typed.length >= 3 && f.pred.cats[0] && f.pred.conf >= 0.3) { f.cat = f.pred.cats[0].id; f.guessWhy = f.pred.why || ''; }
      else if (cands[0]) { f.cat = cands[0].id; f.guessWhy = cands[0].why; }
      else if (f.pred.cats[0]) { f.cat = f.pred.cats[0].id; f.guessWhy = ''; }
    }
    typedTransport();
    renderSmart();
    renderCats();
    if (tripCat() !== tripShown) renderTrip();
    renderSafety();
  }
  function renderSugg() {
    const el = $f('sugg');
    let list;
    const done = existing ? f.name.trim() : (f._picked || '');   // hidden only once you took it: typing a saved name in full still offers it, with its account and amount
    if (f.kind === 'transfer') {
      const q = f.name.trim().toLowerCase();
      const am = accountMap(get());
      list = q ? transferHints(get()).names.filter((x) => x.name.toLowerCase().includes(q) && x.name !== done).sort((a, b) => b.n - a.n).slice(0, 5)
        .map((x) => ({ name: x.name, n: x.n, route: `${(am.get(x.from) || {}).name || '?'} → ${(am.get(x.to) || {}).name || '?'}` })) : [];
    } else { list = suggest(modelFor(f.kind), f.name, 5).filter((x) => x.name !== done); if (list.length < 4) list = list.concat(nameHints(f.name, f.kind, list.map((x) => x.name).concat([f.name.trim()]), 4 - list.length)); }   // only hide a suggestion that is exactly what is typed: "Gu" still offers "GU"
    /* entries of the other two types that match. One with the same name as a suggestion of this type is kept (never hidden), and goes first when you made it at least as often: "BDO → Maribank" is a transfer even if it was once an expense */
    const all = existing ? [] : crossSuggest(get(), f.name, f.kind, 40), mine = (x) => list.find((y) => !y.kn && y.name === x.name);
    const twins = all.filter(mine), cross = twins.concat(all.filter((x) => !mine(x) && !list.some((y) => y.name === x.name && !y.kn)).slice(0, 3)); el._cross = cross;
    el.hidden = !list.length && !cross.length; const wf = $f('f-what'); if (wf) wf.setAttribute('aria-expanded', String(!el.hidden));
    const an = (id) => (acctOf(id) || {}).name || '', kindName = { expense: 'Expense', income: 'Income', transfer: 'Transfer' }[f.kind];
    const own = (x) => button({ kind: 'plain', e: 'pick', v: x.name, html: `${esc(x.name)} ${x.kn ? '' : `<small>${twins.some((t) => t.name === x.name) ? kindName + ' · ' : ''}${x.route ? esc(x.route) + ' · ' : (an(x.acct) ? esc(an(x.acct)) + ' · ' : '')}${x.n}×</small>`}` });
    const other = (x) => button({ kind: 'plain', e: 'pickx', v: String(cross.indexOf(x)), html: `${esc(x.name)} <small>${x.kindName} · ${x.kind === 'transfer' ? esc(an(x.acct) + ' → ' + an(x.toAcct)) : an(x.acct) ? esc(an(x.acct)) : ''} · ${x.n}×</small>` });
    const first = twins.filter((x) => x.n >= mine(x).n);
    el.innerHTML = first.map(other).join('') + list.map(own).join('') + cross.filter((x) => !first.includes(x)).slice(0, 3).map(other).join('');
  }
  // while typing: guess the account you usually pay that name with (shown highlighted until you choose one yourself)
  function suggestAcct() {
    if (f.kind === 'transfer' || f.acctTouched || existing || !f.name.trim()) return;
    const sg = suggest(modelFor(f.kind), f.name, 1)[0];
    if (!sg || !sg.acct) return;
    const a = acctOf(sg.acct);
    if (!a || a.archived) return;
    if (sg.acct === f.acct) { if (!f.acctSuggested) { f.acctSuggested = true; renderAccts(); } return; }
    f.acct = sg.acct; f.acctSuggested = true; f.fx = ''; f.fxMode = 'rate'; f.peso = '';
    renderAccts(); renderFx();
  }
  function useAccount(id) { f.acct = id; f.acctSuggested = true; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; renderAccts(); renderFx(); }
  // remember what the app guessed when you pick something else: a fixed guess teaches the model more
  // ---------- trips: optional From / To for public transport ----------
  const tripCat = () => { if (f.kind !== 'expense') return false; if (transportWord(f.name)) return true; return !!f.cat && isTransportCat(get().categories)(f.cat); };
  // typing "bus" or "MRT" means a trip: move to a transport category (unless you picked one yourself) and show From / To
  let tripShown = false;
  function typedTransport() {
    if (f.kind !== 'expense' || f.catTouched || !transportWord(f.name)) return;
    const cats = get().categories.filter((c) => !c.deleted && c.kind !== 'income'), isT = isTransportCat(get().categories);
    if (f.cat && isT(f.cat)) return;
    const w = (String(f.name).toLowerCase().match(/bus|mrt|lrt|jeep|train|tricycle|taxi|grab|ferry|metro|subway/) || [''])[0];
    const c = (w && cats.find((x) => isT(x.id) && x.name.toLowerCase().includes(w))) || cats.find((x) => x.group === 'Transportation') || cats.find((x) => isT(x.id));
    if (c) { f.cat = c.id; f.guessWhy = 'you typed a transport word'; }
  }
  // where the last trip you entered today ended: you are probably there now. Entry ORDER counts, not the clock time, so a night of catching up
  // ("Shibuya - Harajuku" then "Harajuku - Shibuya") still chains correctly.
  function prevTrip() {
    const day = String(f.date).slice(0, 10), isT = isTransportCat(get().categories), txs = get().txs; let best = '';
    const stop = existing ? txs.findIndex((t) => t.id === existing.id) : txs.length;
    for (let i = 0; i < (stop < 0 ? txs.length : stop); i++) { const t = txs[i]; if (t.deleted || t.kind !== 'expense' || !isT(t.cat) || String(t.date).slice(0, 10) !== day) continue; const r = parseRoute(t.name) || (t.from && t.to ? { to: t.to } : null); if (r) best = r.to; }
    return best;
  }
  const modeNow = () => modeOf(f.name, (catMap(get()).get(f.cat) || {}).name);
  function tripName() {
    if (f.from.trim() && f.to.trim() && (!f.name.trim() || f.name === f.autoName || parseRoute(f.name) || bareMode(f.name))) { f.name = tripLabel(modeNow(), f.from, f.to); f.autoName = f.name; $f('f-what').value = f.name; refreshPred(); renderSugg(); renderNameHelp(); }
    if (f.from.trim() && f.to.trim() && !f.catTouched) { const x = suggestTrips(get(), isTransportCat(get().categories), { hour: hourOf(f.date), from: f.from, to: f.to, limit: 1 })[0]; if (x && x.cat && x.cat !== f.cat) { f.cat = x.cat; f.guessWhy = 'your usual for this trip'; renderCats(); } }
  }
  function pickTrip(x) {
    f.from = x.from; f.to = x.to; if (!f.name.trim() || f.name === f.autoName || parseRoute(f.name) || bareMode(f.name)) { f.name = tripLabel(modeNow(), x.from, x.to); f.autoName = f.name; $f('f-what').value = f.name; }
    if (x.cat && (!f.catTouched || !tripCat())) { f.cat = x.cat; f.catTouched = false; f.guessWhy = 'your usual for this trip'; }
    if (!num(f.amount) && x.amount) { f.amount = String(x.amount); $f('f-amount').value = f.amount; updateFxVal && updateFxVal(); }
    refreshPred(); renderCats(); renderTrip(); renderSugg();
  }
  function tripChips() {
    const el = form.querySelector('#tripchips'); if (!el) return;
    const db2 = get(), isT = isTransportCat(db2.categories), cm = catMap(db2), both = f.from.trim() && f.to.trim();
    const list = both ? [] : suggestTrips(db2, isT, { hour: hourOf(f.date), from: f.from, to: f.to, prevTo: prevTrip() });
    f._trips = list;
    const guess = list[0] && !f.to.trim() ? list[0].to : '', inp = form.querySelector('#f-to'); if (inp) inp.placeholder = guess ? `${guess}?` : 'To';
    el.innerHTML = list.length ? `<small class="muted">${f.from.trim() ? 'Where to from ' + esc(f.from.trim()) + '?' : 'Likely trips now'}</small><div class="chips">${list.map((x, i) => `${button({ html: `${esc(x.from)} → ${esc(x.to)} <small>${esc((cm.get(x.cat) || {}).name || '')} · ${Math.round(x.p * 100)}%</small>`, kind: 'chip', e: 'trip', attr: { 'data-v': i } })}`).join('')}</div>` : '';
  }
  // tag or event: pick one you used before, or add a new one (several are fine)
  // Cashback: a percentage or a fixed amount, saved as its own linked income entry
  const cbAmount = () => { const am = num(f.amount) || 0, v = num(f.cb.v) || 0, dec = (CUR[(acctOf(f.acct) || {}).cur] || { dec: 2 }).dec; const x = f.cb.mode === 'pct' ? am * v / 100 : v; return +Math.min(Math.max(x, 0), am || x).toFixed(dec); };
  const cbDraft = () => ({ date: f.date, posted: f.postedOn ? f.posted : '', acct: f.acct, amount: num(f.amount) || 0, cashback: cbTerms(f.cb, 'draft', num(f.amount) || 0) });
  const cbNow = () => cbInfo(get(), cbDraft());
  function cbText() { const a = acctOf(f.acct), cur = a ? a.cur : HOME, v = cbAmount(); return v > 0 ? `Cashback: ${fmt(v, cur)}${f.cb.mode === 'pct' ? ` (${f.cb.v}% of ${fmt(num(f.amount) || 0, cur)})` : ''} · ${cbStatusText(cbNow())}` : 'Type the cashback you get.'; }
  function renderCb() {
    const el = $f('cbrow'); if (!el) return; el.hidden = f.kind !== 'expense' || f.debt; if (el.hidden) return;
    if (!f.cb.on) { el.innerHTML = button({ label: '+ Cashback', kind: 'link', cls: 'adjxlink', e: 'cb-on' }); return; }
    const sum = `<div class="itemsum">${button({ kind: 'plain', cls: 'itemsumbtn', e: 'cb-open', html: `<span class="sumtx"><b>Cashback</b><small id="cbsumline">${esc(cbText())}</small></span><em>Edit</em>` })}</div>`;
    if (!f.cbOpen) { el.innerHTML = sum; return; }
    patchHtml(el, sum + popBox({ fresh: !el.querySelector('#cbbox'), title: 'Cashback', hint: 'Money the card or shop gives back. It becomes its own income, linked to this purchase, once it is credited.', done: { e: 'cb-done' }, remove: { label: 'Remove cashback', e: 'cb-off' }, cls: 'cbbox', id: 'cbbox', body: `<div class="taxrow"><input id="f-cbv" inputmode="decimal" autocomplete="off" aria-label="${f.cb.mode === 'pct' ? 'Cashback percent' : 'Cashback amount'}" placeholder="${f.cb.mode === 'pct' ? 'e.g. 5' : 'e.g. 50'}" value="${esc(f.cb.v)}">${seg({ options: [{ label: 'Amount', value: 'fixed' }, { label: 'Percent %', value: 'pct' }], value: f.cb.mode, e: 'cb-mode', aria: 'Cashback type', t1: true })}</div><small class="muted" id="cbcalc">${esc(cbText())}</small>${whenHtml(f.cb, cbNow())}` }));
  }
  // Shop price: paid 1,500 JPY at the shop, but a card in another currency can only post, say, 613 PHP. Both are kept, the posted amount stays the amount.
  const shopCurs = () => priceCurs(get()).filter((c) => c !== (acctOf(f.acct) || {}).cur);   // the quick choices; the picker offers every currency
  function shopText() {
    const a = acctOf(f.acct), o = f.orig, db = get(), price = o ? num(o.amt) : 0, paid = num(f.amount) || 0;
    if (!a || !(price > 0)) return 'Type the price you saw at the shop. The amount above stays what your card posted.';
    if (!(paid > 0)) return 'Type the amount your card posted above.';
    const perP = homeFx(db, o.cur), perK = a.cur === HOME ? 1 : homeFx(db, a.cur), rate = paid / price;
    let t = `Shop price ${fmt(price, o.cur)}, card posted ${fmt(paid, a.cur)} (1 ${o.cur} = ${+rate.toFixed(4)} ${a.cur}).`;
    if (perP > 0 && perK > 0) { const eq = perP / perK, d = (rate - eq) / eq * 100; t += ` Market rate today ${+eq.toFixed(4)}: the card is ${Math.abs(d).toFixed(1)}% ${d >= 0 ? 'above' : 'below'} it. An estimate; the posted amount is what is recorded.`; }
    return t;
  }
  const shopSum = () => { const o = f.orig; return o && num(o.amt) > 0 ? `Shop price ${fmt(num(o.amt), o.cur)}` : 'Type the price you saw at the shop.'; };
  function renderShop() {
    const el = $f('shoprow'); if (!el) return; const a = acctOf(f.acct); el.hidden = f.kind !== 'expense' || !!f.debt || !a; if (el.hidden) return;
    
    const sig = `${!!f.orig}|${a.cur}|${f.orig ? f.orig.cur : ''}|${!!f.shopOpen}`; if (el.dataset.sig === sig) { const c = $f('shopcalc'); if (c) c.textContent = shopText(); const l = $f('shopsumline'); if (l) l.textContent = shopSum(); return; } el.dataset.sig = sig;
    if (!f.orig) { el.innerHTML = button({ label: '+ Shop price', kind: 'link', cls: 'adjxlink', e: 'shop-on', title: 'Paid in a shop price in another currency, for example 1,500 JPY posted as pesos' }); return; }
    const sum = `<div class="itemsum">${button({ kind: 'plain', cls: 'itemsumbtn', e: 'shop-open', html: `<span class="sumtx"><b>Shop price in another currency</b><small id="shopsumline">${esc(shopSum())}</small></span><em>Edit</em>` })}</div>`;
    if (!f.shopOpen) { el.innerHTML = sum; return; }
    el.innerHTML = sum + popBox({ fresh: true, title: 'Shop Price', hint: 'Paid in a shop price in another currency, for example 1,500 JPY posted as pesos. The amount above stays what your card posted.', done: { e: 'shop-done' }, remove: { label: 'Remove shop price', e: 'shop-off' }, cls: 'shopbox', id: 'shopbox', body: `<div class="two">${textField({ label: 'Price at the shop', id: 'f-shopamt', inputmode: 'decimal', placeholder: 'e.g. 1500', value: f.orig.amt > 0 ? String(f.orig.amt) : '' })}<div class="field"><span>Currency</span>${button({ html: `${curIcon(f.orig.cur)} ${esc(f.orig.cur)} ▾`, kind: 'plain', size: 'sm', cls: 'curbtn shopcurbtn', id: 'f-shopcur', e: 'shopcurpick', aria: 'Choose the shop currency', title: 'Currency' })}</div></div><small class="muted" id="shopcalc">${esc(shopText())}</small>` });
  }
  // Savings: a transfer can count toward a savings goal that you add money to by hand (a goal that follows an account already follows its balance)
  function renderGoal() {
    const el = $f('goalrow'); if (!el) return; const gs = goalChoices(get(), f.goalId); el.hidden = f.kind !== 'transfer' || f.debt || !gs.length; if (el.hidden) return;
    el.innerHTML = `${selectField({ label: 'Counts toward a savings goal (optional)', id: 'f-goal', value: f.goalId, options: [{ value: '', label: 'No goal' }, ...gs.map((g) => ({ value: g.id, label: g.cur && g.cur !== HOME ? `${g.name} (${g.cur})` : g.name }))] })}<small class="muted" id="goalhint"></small>`; goalHint();
  }
  // a goal saved in another currency: say what this transfer adds to it (or that there is no rate to work it out)
  function goalHint() {
    const h = $f('goalhint'); if (!h) return; const db = get(), g = (db.goals || []).find((x) => x.id === f.goalId), a = db.accounts.find((x) => x.id === f.acct), r = g && a ? goalAdds(db, g, a.cur, num(f.amount)) : null;
    h.textContent = !r ? '' : r.amt == null ? `There is no exchange rate for ${r.cur} yet, so this cannot be counted toward the goal in ${r.cur}.` : `Adds about ${fmt(r.amt, r.cur)} to this goal.`;
  }
  const updCb = () => { const c = $f('cbcalc'); if (c) c.textContent = cbText(); const l = $f('cbsumline'); if (l) l.textContent = cbText(); };
  // Branch of the merchant (Life > Tsukagoshi): below the keypad, shown once a merchant is chosen
  function renderBranch() {
    const bh = $f('branchrow'); if (bh) bh.hidden = true;   // the old separate row is no longer used
    const el = form.querySelector('#branchcell'); if (!el) return;
    const far = f.merchant && f.branch ? branchFar(get(), f.merchant, f.branch, f.loc) : 0, note = f.branchSuggested && f.branch ? `<small class="sugnote">· ${esc(f.branchSuggested)}</small>` : far ? `<small class="sugnote warn">· ${far.toFixed(1)} km from here</small>` : '';
    el.innerHTML = f.merchant ? `<span>Branch (optional) ${note}</span>${button({ html: `${f.branch ? esc(f.branch) : '<span class="muted">Which branch?</span>'} ▾`, kind: 'plain', cls: 'acctbtn', e: 'branchpick' })}` : `<span>Branch (optional)</span>${button({ html: `<span class="muted">Pick a merchant first</span>`, kind: 'plain', cls: 'acctbtn', disabled: true })}`;
  }
  function autoBranch() {   /* suggest a branch for the merchant: the one near this place, else the one used last; never over a branch the person chose */
    if (f.branchTouched || !f.merchant || f.kind !== 'expense' || (existing && existing.branch)) return;
    const g = suggestBranch(get(), f.merchant, f.loc);
    if (g && g.name !== f.branch) { f.branch = g.name; f.branchSuggested = g.why; renderBranch(); } else if (!g && f.branchSuggested) { f.branch = ''; f.branchSuggested = ''; renderBranch(); }
  }
  async function pickBranch() {
    const { branchesOf, removeBranch } = await import('./merchantset.js');
    const rows = () => `<div class="rows plain">${button({ html: `<span class="rmain"><strong class="onel">No branch</strong><small>Leave it empty for this entry</small></span>${f.branch ? '' : '<span class="ramt">✓</span>'}`, kind: 'plain', cls: 'row cur', attr: { 'data-b': '' } })}${branchesOf(get(), f.merchant).map((b) => `<div class="delrow">${button({ html: `<span class="rmain"><strong>${esc(b.name)}</strong><small>${b.n} ${b.n === 1 ? 'entry' : 'entries'}</small></span>${b.name === f.branch ? '<span class="ramt">✓</span>' : ''}`, kind: 'plain', cls: 'row cur', attr: { 'data-b': b.name } })}${button({ kind: 'icon', icon: 'trash', label: `Delete ${b.name}`, attr: { 'data-del': b.name } })}</div>`).join('')}</div>`;
    const s = sheet(`<div id="blist">${rows()}</div><div class="btnrow left">${button({ label: 'Add a New Branch', kind: 'ghost', attr: { 'data-new': true } })}</div>`, { title: `${f.merchant}: Branch`, cls: 'pickfix' });
    s.el.addEventListener('click', async (e) => { const x = e.target.closest('[data-del]'); if (x) { if (await removeBranch(f.merchant, x.dataset.del)) { if (f.branch === x.dataset.del) { f.branch = ''; f.branchTouched = true; f.branchSuggested = ''; renderBranch(); } s.el.querySelector('#blist').innerHTML = rows(); } return; }
      const r = e.target.closest('[data-b]'); if (r) { s.close(); f.branch = r.dataset.b; f.branchTouched = true; f.branchSuggested = ''; renderBranch(); return; }
      if (e.target.closest('[data-new]')) { s.dispose(); let v = ((await promptDialog('New branch', '', { okLabel: 'Add', hint: `A place of ${f.merchant}, for example Kawasaki Station.` })) || '').replace(/\s+/g, ' ').trim(); if (!v) return; v = titleCase(v);   /* branch names are saved in Title Case */ f.branch = v; f.newBranch = v; f.branchTouched = true; f.branchSuggested = ''; renderBranch(); } });
  }
  // Current Location: below the keypad, so nothing above it moves
  function renderLoc() {
    autoBranch();
    const el = $f('locrow'); if (!el) return; const L = f.locUi || (f.locUi = { perm: 'unknown', msg: '', edit: false });
    const pt = f.loc, permTxt = { granted: 'Location permission: allowed', denied: 'Location permission: blocked. Allow it in your phone’s settings for this app, or type a place below.', prompt: 'Location permission: will ask when you tap', unknown: 'Location permission: not known yet (your phone asks when you tap)' }[L.perm];
    el.innerHTML = `<span>Location (optional)</span><div class="locbox">${button({ html: `${pt ? `📍 ${f.place ? esc(f.place) : L.busy ? 'Finding the address…' : 'Location saved, address not found yet'}` : 'Add Location'}`, kind: 'plain', cls: 'acctbtn', e: 'loc-get' })}
      <div class="chips">${pt ? (f.place ? '' + button({ label: 'Edit Address', kind: 'chip', e: 'addr-edit' }) + '' : '' + button({ label: 'Show Address', kind: 'chip', e: 'addr-get' }) + '') + '' + button({ label: 'Remove', kind: 'chip', e: 'loc-clear' }) + '' + button({ label: L.detail ? 'Hide Details' : 'Details', kind: 'chip', e: 'loc-detail' }) + '' : ''}${button({ label: 'Pick on Map', kind: 'chip', e: 'loc-map' })}${button({ html: `${L.edit ? 'Close' : 'Type It'}`, kind: 'chip', e: 'loc-edit' })}</div></div>
      ${pt && L.detail ? `<pre class="locjson" aria-label="Location details">${esc(JSON.stringify({ latitude: pt.la, longitude: pt.lo, address: f.place || null, approx: 'about 1 km' }, null, 2))}</pre>` : ''}
      ${L.edit ? `<input id="f-loc" inputmode="decimal" placeholder="Latitude, longitude (e.g. 35.53, 139.69)" value="${pt ? `${pt.la}, ${pt.lo}` : ''}" aria-label="Location as latitude and longitude">` : ''}
      ${pt && L.addrEdit ? `<input id="f-place" autocomplete="off" placeholder="Type the address or place name" value="${esc(f.place || '')}" aria-label="Address">` : ''}
      <small class="muted">${esc(permTxt)}</small>${L.msg ? `<small class="locmsg">${esc(L.msg)}</small>` : ''}`;
  }
  const fillAddr = () => { if (f.loc && !f.place) { const c = cachedAddress(get(), f.loc); if (c) f.place = c; } };
  async function getAddr(fresh = false) {
    const L = f.locUi; if (!f.loc) return; const at = f.loc; L.msg = 'Looking up the address (one request, then it is kept)…'; L.busy = true; renderLoc();
    const r = await lookupAddress(f.loc, undefined, { fresh }); if (f.loc !== at) return; L.busy = false;   // the pin moved while this was running: the newer lookup decides
    if (r.text && existing && existing.loc && !existing.place) commitQuiet((d) => { const t = d.txs.find((q) => q.id === existing.id); if (t && !t.place) t.place = r.text; });
    if (r.text) { f.place = r.text; L.msg = r.cached ? 'Address from your saved places.' : 'Address found. Tap Edit Address if it is not right.'; }
    else L.msg = r.err === 'busy' ? 'The address service is busy. Try again in a minute, or type the address.' : r.err === 'none' ? 'No address found for this spot. Type one with Edit Address.' : 'Could not reach the address service. Try again later, or type the address.';
    renderLoc();
  }
  async function getLoc() {
    const L = f.locUi || (f.locUi = { perm: 'unknown', msg: '', edit: false }); L.msg = 'Finding where you are…'; renderLoc();
    const r = await hereWhy(); L.perm = await permState();
    if (r.p) { f.loc = r.p; f.place = ''; fillAddr(); L.msg = 'Saved with this entry (about 1 km accuracy). Tap Remove to drop it.'; if (L.perm === 'unknown') L.perm = 'granted'; renderLoc(); if (!f.place) await getAddr(); return; }
    else { L.msg = r.err === 'denied' ? 'Location is blocked for this app. Allow it in your phone’s settings, or type a place with Type It.' : r.err === 'timeout' ? 'Could not find you in time. Try again, or type it.' : 'Location is not available on this device. You can type it.'; if (r.err === 'denied') L.perm = 'denied'; }
    renderLoc();
  }
  function renderTags() {
    const el = $f('tagsrow'); if (!el) return;
    const on = parseTags(f.labels), onSet = new Set(on.map((x) => x.toLowerCase())), more = tagCounts(get()).filter((x) => !onSet.has(x.tag.toLowerCase())).slice(0, 8);
    const chipsOn = on.map((x) => `${button({ label: `#${x} ×`, kind: 'chip', on: true, e: 'tag', pressed: true, attr: { 'data-v': x } })}`).join('');
    // after a change the row says so and offers Done; Done folds the suggestions away so it is clear the tags are applied
    const note = f.tagsTouched ? `<div class="tagconfirm"><span class="tagok">${ic('check')}${on.length ? `Applied to this entry: ${on.map((x) => `#${esc(x)}`).join(' ')}` : 'No tag on this entry'}</span>${button({ label: 'Done', kind: 'primary', size: 'sm', e: 'tagdone' })}</div>` : '';
    const body = f.tagsFolded ? `${chipsOn}${button({ label: on.length ? 'Edit tags' : '+ Add tag', kind: 'chip', e: 'tagedit' })}`
      : `${chipsOn}${more.map((x) => `${button({ label: `#${x.tag}`, kind: 'chip', e: 'tag', pressed: false, attr: { 'data-v': x.tag } })}`).join('')}${button({ label: 'All tags…', kind: 'chip', e: 'alltags', title: 'Browse every tag you have used' })}${button({ label: '+ New tag', kind: 'chip', e: 'newtag' })}`;
    el.innerHTML = `<span>Tag or event (optional) ${tipBtn('tags')}</span><div class="chips tagchips">${body}</div>${note}`;
  }
  // every tag you ever used, newest first, searchable; tap to add or remove (the chips above show only the latest few)
  function openTagBrowser() {
    const s = sheet(`<input type="search" id="tagq" class="search" data-noclear="1" placeholder="Search tags" autocomplete="off" autofocus><div id="taglist" class="chips tagchips taglist"></div><div class="sheetfoot">${button({ label: 'Done', kind: 'primary', id: 'tagdone' })}</div>`, { title: 'All Tags' });
    const list = s.el.querySelector('#taglist');
    const draw = (q = '') => { const all = tagCounts(get()), on = new Set(parseTags(f.labels).map((x) => x.toLowerCase())), m = all.filter((x) => !q.trim() || x.tag.toLowerCase().includes(q.trim().toLowerCase()));
      list.innerHTML = m.length ? m.map((x) => button({ label: `${on.has(x.tag.toLowerCase()) ? '✓ ' : ''}#${x.tag} · ${x.n}`, kind: 'chip', on: on.has(x.tag.toLowerCase()), pressed: on.has(x.tag.toLowerCase()), attr: { 'data-t': x.tag } })).join('') : `<p class="hint">${all.length ? 'No tag matches.' : 'No tags yet. Add one with + New tag.'}</p>`; };
    draw(); s.el.querySelector('#tagq').addEventListener('input', (e) => draw(e.target.value));
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const cur = parseTags(f.labels), i = cur.findIndex((x) => x.toLowerCase() === b.dataset.t.toLowerCase()); if (i >= 0) cur.splice(i, 1); else cur.push(b.dataset.t); f.labels = joinTags(cur); f.tagsTouched = true; renderTags(); draw(s.el.querySelector('#tagq').value); });
    s.el.querySelector('#tagdone').addEventListener('click', () => s.close());
  }
  // Reimbursable: the company pays this back, so it is not counted as your spending while it waits (see the Reimbursement page)
  function renderReimb() {
    const el = $f('reimbrow'); if (!el) return;
    if (f.kind !== 'expense') { el.innerHTML = ''; return; }
    const paid = existing && existing.reimb && existing.reimb.st === 'paid', cos = companiesOf(get());
    el.innerHTML = `<div class="reimbbox">${button({ label: 'Reimbursable', kind: 'toggle', on: !!f.reimbOn, e: 'reimb' })}
      ${f.reimbOn ? `${textField({ label: 'Who pays you back?', id: 'f-reimbco', value: f.reimbCo, placeholder: `e.g. ${cos[0] || 'My Company'}`, attr: { 'list': 'reimbcos' } })}<datalist id="reimbcos">${cos.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <small class="muted">${paid ? 'The company already paid this back.' : 'Not counted as your spending while you wait. It is kept in Reimbursement. This is not Owed to You, which is for people.'}</small>` : ''}</div>`;
  }
  function renderTrip() {
    tripShown = tripCat();
    const el = $f('triprow'); if (!tripCat()) { el.innerHTML = ''; return; }
    const r = parseRoute(f.name); if (!f.from && !f.to && r) { f.from = r.from; f.to = r.to; }
    const places = [...routeStats(get(), isTransportCat(get().categories)).places.values()].sort((a, b) => b.n - a.n).slice(0, 40);
    el.innerHTML = `<div class="field trip"><span>Trip <small class="muted">· optional</small></span>
      <div class="tripin"><input id="f-from" list="placelist" placeholder="From" value="${esc(f.from)}" autocomplete="off" aria-label="From"><b aria-hidden="true">→</b><input id="f-to" list="placelist" placeholder="To" value="${esc(f.to)}" autocomplete="off" aria-label="To"></div>
      <datalist id="placelist">${places.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist><div id="tripchips"></div></div>`;
    tripChips();
  }
  function pickCat(id) { const nm = $f('f-what'); if (nm && nm.value !== f.name) f.name = nm.value; if (!f.catTouched && f.cat && f.cat !== id) f.guessed = f.cat; f.cat = id; f.catTouched = true; }

  // a new name that looks like one you already use: ask, remember the answer
  // labels like "Loan Payment", "Credit Card Payment", "Credit to Cash" point to a different kind of entry: offer it (never switches by itself)
  function renderSmart() {
    let el = form.querySelector('#smarthint');
    if (!el) { const nf = $f('namefield'); if (!nf) return; el = document.createElement('div'); el.id = 'smarthint'; nf.after(el); }
    const k = smartKind(f.name); let html = '';
    if (k === 'cash') html = `${button({ label: 'Credit to cash: see the fees and interest first', kind: 'chip', e: 'smart', v: 'cash' })}`;
    else if (k === 'loan') html = `${button({ label: 'Taking a loan? Open the loan planner', kind: 'chip', e: 'smart', v: 'loan' })}`;
    else if ((k === 'cardpay' || k === 'loanpay') && !(f.kind === 'transfer' && f.debt)) html = `${button({ html: `Paying ${k === 'cardpay' ? 'your card' : 'your loan'}? Use Debt`, kind: 'chip', e: 'smart', attr: { 'data-v': k } })}`;
    // "One payment, several purposes" belongs with the amount and accounts, not under the name, and only where it applies (Income, or being paid back)
    { let mx = form.querySelector('#mixhint');
      const showMix = !existing && (f.kind === 'income' || (f.kind === 'transfer' && f.flow === 'back'));
      if (showMix && !mx) { mx = document.createElement('div'); mx.id = 'mixhint'; form.appendChild(mx); arrange(); }
      if (mx) { if (showMix) mx.innerHTML = `<div class="chips">${button({ html: `${ic('split')} One payment, several purposes? Split it`, kind: 'chip', e: 'smart', attr: { 'data-v': 'mix' } })}</div>`; else mx.remove(); } }
    if (!html && f.kind === 'expense' && !(existing && existing.items && existing.items.length)) {
      const b = basketOf(f.name, num(f.amount) || 0, f.kind), hasItems = f.showItems && f.items.some((x) => x.n || x.amt);
      if (b && b.kind === 'basket' && !hasItems) html = `${button({ html: `${ic('split')} Looks like ${b.items.length} items (${esc(b.items.slice(0, 3).join(', '))}${b.items.length > 3 ? '...' : ''}). List them separately`, kind: 'chip', e: 'smart', attr: { 'data-v': 'basket' } })}`;
      else if (b && b.kind === 'shop' && !f.showItems) html = `${button({ html: `${ic('split')} Add what you bought at ${esc(f.name.trim())} (optional)`, kind: 'chip', e: 'smart', attr: { 'data-v': 'shop' } })}`;
    }
    // what this purchase usually comes with (cashback, tax, discount): one tap adds it
    if (f.kind === 'expense' && !existing) {
      const x = usualExtras(get(), f.name), cur = (acctOf(f.acct) || {}).cur || HOME, m = (n) => fmt(n, cur), chip = (w, v) => button({ html: `${ic('spark')} ${esc(habitText(w, v, m))}. Add it`, kind: 'chip', e: 'smart', attr: { 'data-v': `x-${w}` } });
      if (x.cb && !f.cb.on) html += chip('cb', x.cb);
      if (x.tax && f.showItems && !f.tax.on) html += chip('tax', x.tax);
      if (x.wd && f.showItems && !f.wd.on) html += chip('wd', x.wd);
    }
    el.innerHTML = html ? `<div class="chips">${html}</div>` : '';
  }
  function smartAct(v) {
    if (v === 'x-cb' || v === 'x-tax' || v === 'x-wd') {
      const x = usualExtras(get(), f.name)[v.slice(2)]; if (!x) return;
      if (v === 'x-cb') { f.cb = { on: true, mode: x.mode, v: String(x.v) }; f.cbOpen = false; renderCb(); }
      else { f[v.slice(2)] = { on: true, mode: x.mode, v: String(x.v) }; renderItems(); }
      renderSmart(); return;
    }
    if (v === 'mix') { const bk = f.kind === 'transfer' ? f.toAcct : f.acct, pe = f.kind === 'transfer' ? f.acct : ''; s.close(); openMixed({ acct: bk, who: acctOf(pe) && isOwed(acctOf(pe)) ? pe : '', amount: num(f.amount) || '' }); return; }
    if (v === 'basket' || v === 'shop') return basketAct(v);
    if (v === 'cash') return openLoanPlanner({ kind: 'cash' });
    if (v === 'loan') return openLoanPlanner({ kind: 'personal' });
    const accts = get().accounts.filter((a) => !a.deleted && !a.archived), t = accts.filter((a) => (v === 'cardpay' ? a.type === 'card' : a.type === 'loan' || a.loan) && a.id !== f.acct).sort((x, y) => (y.loan ? 1 : 0) - (x.loan ? 1 : 0))[0];
    form.querySelector('[data-e=kind][data-v=debt]').click();
    if (t) { f.toAcct = t.id; if (!num(f.amount) && t.loan && t.loan.monthly) { f.amount = String(t.loan.monthly); $f('f-amount').value = f.amount; } renderAccts(); renderFx(); syncCross(); }
  }
  // "milk, eggs, bread" becomes three item lines (each with the category it usually has); the entry is named after its category. A shop name just opens the Items window.
  function basketAct(v) {
    const b = basketOf(f.name, num(f.amount) || 0, f.kind); if (!b) return;
    f.showItems = true; f.itemsOpen = true;
    if (v === 'basket') {
      const have = new Set(f.items.map((x) => x.n.trim().toLowerCase()));
      const rows = b.items.filter((n) => !have.has(n.toLowerCase())).map((n) => { const g = guessItemCat(get(), n); return { n, amt: '', q: 1, cat: g ? g.cat : '', catTouched: !!g }; });
      f.items = f.items.filter((x) => x.n || x.amt).concat(rows);
      const top = f.pred && f.pred.cats[0] && catMap(get()).get(f.pred.cats[0].id);
      if (top) { f.name = top.name; const w = $f('f-what'); if (w) w.value = f.name; f.catTouched = false; }
      if (!f.items.length) f.items.push({ n: '', amt: '', q: 1, cat: '' });
    } else if (!f.items.length) f.items.push({ n: '', amt: '', q: 1, cat: '' });
    refreshPred(); renderItems();
  }
  // What was it? may stay blank: with split items it is then saved as a short list of them ("Milk, Eggs ×2, Bread +3 more"), shown here as the placeholder and a hint
  function syncItemName() {
    const w = $f('f-what'); if (!w || f.kind !== 'expense') { const h0 = form.querySelector('#nameitems'); if (h0) h0.hidden = true; return; }
    const sm = f.showItems ? itemSummary(f.items) : '', base = 'e.g. Grab, Matcha, Cheesecake, . . .';
    w.placeholder = sm || base;
    let h = form.querySelector('#nameitems'); if (!h) { h = document.createElement('small'); h.id = 'nameitems'; h.className = 'hint'; const nf = $f('namefield'); if (!nf) return; nf.appendChild(h); }
    h.hidden = !(sm && !f.name.trim()); h.textContent = sm ? `Left blank, this is saved as "${sm}".` : '';
  }
  function renderNameHelp() {
    let el = form.querySelector('#namehelp');
    if (!el) { const nf = $f('notesrow'); if (!nf) return; el = document.createElement('div'); el.id = 'namehelp'; el.className = 'namehelp'; nf.after(el); }
    const c = f.kind === 'transfer' ? [] : similarNames(get(), f.name, 1);
    const rel = f.kind === 'transfer' || !f.name.trim() ? [] : relatedNames(get(), f.name).slice(0, 2);
    el.innerHTML = c.map((x) => compareCard(get(), f.name.trim(), x.name)).join('') + (c.length ? '' : rel.map((x) => `<p class="relhint muted">Related to <b>${esc(x.name)}</b>${x.cat ? ` (${esc(x.cat)})` : ''}, ${Math.round(x.w * 100)}% close. It keeps its own category.</p>`).join(''));
  }
  function applyPick(name) {
    f._picked = name;
    f.name = name; $f('f-what').value = name;
    if (f.kind === 'transfer') {
      const h = transferHints(get()).names.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (h) {
        if (acctOf(h.from) && !acctOf(h.from).archived) { f.acct = h.from; f.acctTouched = true; }
        if (acctOf(h.to) && !acctOf(h.to).archived) f.toAcct = h.to;
        if (!num(f.amount) && h.amount) { f.amount = String(h.amount); $f('f-amount').value = f.amount; }
        f.feeTouched = false; renderAccts(); renderFx(); syncCross();
      }
      renderSugg(); renderFreq();
      return;
    }
    const lk = lookup(modelFor(f.kind), name);
    if (lk) {
      if (!f.catTouched) f.cat = lk.cat;
      if (!f.acctTouched && lk.acct && acctOf(lk.acct) && !acctOf(lk.acct).archived) useAccount(lk.acct);
      if (!num(f.amount) && lk.amount) { f.amount = String(lk.amount); $f('f-amount').value = f.amount; }
    }
    refreshPred(); renderSugg(); updateFxVal(); updateItemLeft(); renderFreq();
    focusKeep($f(num(f.amount) ? 'f-what' : 'f-amount'));
  }
  // a suggestion of another type: switch to that type, then fill the name, accounts, category and amount from your history
  function applyCross(x) {
    if (!x) return;
    const nm = f.name;
    form.querySelector(`#seg [data-e=kind][data-v="${x.kind}"]`)?.click();
    f.name = f._picked = x.name; $f('f-what').value = x.name;
    const ok = (id) => id && acctOf(id) && !acctOf(id).archived;
    if (x.kind === 'transfer') {
      if (ok(x.acct)) { f.acct = x.acct; f.acctTouched = true; }
      if (ok(x.toAcct)) f.toAcct = x.toAcct;
      f.feeTouched = false;
    } else {
      if (!f.catTouched && x.cat) f.cat = x.cat;
      if (ok(x.acct)) useAccount(x.acct);
    }
    if (!num(f.amount) && x.amount) { f.amount = String(x.amount); $f('f-amount').value = f.amount; }
    renderAccts(); renderFx(); if (x.kind === 'transfer') syncCross(); refreshPred(); renderCats(); renderSugg(); updateFxVal(); renderFreq();
    focusKeep($f(num(f.amount) ? 'f-what' : 'f-amount'));
  }
  function pickRoute(from, to) {
    const h = transferHints(get()).routes.find((r) => r.from === from && r.to === to);
    f.acct = from; f.toAcct = to; f.acctTouched = true; f.feeTouched = false;
    if (h) { if (!f.name.trim() && h.name) { f.name = h.name; $f('f-what').value = h.name; } if (!num(f.amount) && h.amount) { f.amount = String(h.amount); $f('f-amount').value = f.amount; } }
    renderAccts(); renderFx(); syncCross(); renderSugg();
    focusKeep($f(num(f.amount) ? 'f-what' : 'f-amount'));
  }

  // ---------- events ----------
  form.addEventListener('focusout', (e) => { if (e.target.id === 'f-amount') formatAmountInput(e.target); if (e.target.id === 'f-what' && titleOn()) { const v = titleCase(e.target.value); if (v !== e.target.value) { e.target.value = v; f.name = v; renderNameHelp && renderNameHelp(); } } });
  form.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'f-amount') {
      formatAmountInput(e.target); f.amount = e.target.value; if (f.showItems && shopMode()) updateItemLeft(); goalHint(); followWarn(); if (f.feeMode === 'pct') { recalcFee(); const fc = $f('feecalc'); if (fc) fc.textContent = feeCalcTxt(); } showCalcRes(); syncX(); updateFxVal(); heavy(); othSum(); updCb(); updateItemLeft(); renderAdj(); renderShop();
    }
    else if (e.target.classList.contains('oth-n')) { f.others.rows[+e.target.closest('.othrow').dataset.i].v = e.target.value; othSum(); }
    else if (id === 'f-cbv') { f.cb.v = e.target.value; updCb(); }
    else if (id === 'f-cbt') { f.cb.time = e.target.value; }
    else if (id === 'f-shopamt' && f.orig) { f.orig = Object.assign({}, f.orig, { amt: num(e.target.value) || 0 }); renderShop(); if (f.showItems) renderItems(); }
    else if (e.target.classList.contains('in-d')) { const it = f.items[+e.target.closest('.item').dataset.i]; if (it && it.disc) { it.disc.v = e.target.value; const ln = e.target.closest('.item').querySelector('.iline'); if (ln) ln.innerHTML = itemLine(it); updateItemLeft(); const tc = $f('taxcalc'); if (tc) tc.textContent = taxText(); } }
    else if (e.target.classList.contains('in-t')) { const it = f.items[+e.target.closest('.item').dataset.i]; if (it && it.tx) { it.tx.v = e.target.value; const ln = e.target.closest('.item').querySelector('.iline'); if (ln) ln.innerHTML = itemLine(it); const sg = e.target.closest('.itax').querySelector('.seg, .t1seg'); if (sg) { let sel = -1; sg.querySelectorAll('button').forEach((bt, k) => { const on = bt.dataset.v && bt.dataset.v.split(':')[1] === String(it.tx.v); bt.classList.toggle('on', !!on); bt.setAttribute('aria-pressed', String(!!on)); if (on) sel = k; }); if (sg.classList.contains('t1seg')) { sg.dataset.sel = String(sel); sg.style.setProperty('--sel', String(Math.max(0, sel))); } } updateItemLeft(); const tc = $f('taxcalc'); if (tc) tc.textContent = taxText(); } }
    else if (id === 'f-wdv') { f.wd.v = e.target.value; const wc = $f('wdcalc'); if (wc) wc.textContent = wdText(); const tc = $f('taxcalc'); if (tc) tc.textContent = taxText(); updateItemLeft(); }
    else if (id === 'f-taxv') { f.tax.v = e.target.value; const tc = $f('taxcalc'); if (tc) tc.textContent = taxText(); updateItemLeft(); }
    else if (id === 'f-fee') { if (f.feeMode === 'pct') { f.feePct = e.target.value; recalcFee(); const fc = $f('feecalc'); if (fc) fc.textContent = feeCalcTxt(); } else f.fee = e.target.value; f.feeTouched = true; f.feeSuggested = false; }
    else if (id === 'f-from' || id === 'f-to') { if (id === 'f-from') f.from = e.target.value; else f.to = e.target.value; tripName(); tripChips(); }
    else if (id === 'f-place') { f.place = e.target.value.trim(); if (f.loc) saveAddress(f.loc, f.place); f.locUi.msg = f.place ? 'Address saved for this place.' : ''; }
    else if (id === 'f-loc') { const q = parsePt(e.target.value); if (q) { f.loc = q; f.place = ''; fillAddr(); f.locUi.msg = 'Saved with this entry.'; if (!f.place) setTimeout(getAddr, 0); } else if (!e.target.value.trim()) { f.loc = null; f.locUi.msg = 'Location removed.'; } else f.locUi.msg = 'Type latitude and longitude, like 35.53, 139.69.'; renderLoc(); }
    else if (id === 'f-what') { f.name = e.target.value; syncItemName(); if (f.showItems) fillItemSugg(); renderNameHelp(); if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest('#countsrow')) renderCounts(); suggestAcct(); suggestMerchant(); refreshPred(); renderSugg(); if (f.kind !== 'transfer' && !f.qtabManual) renderFreq(); }
    else if (id === 'f-fx') { f.fx = e.target.value; f.fxMode = 'rate'; updateFxVal(); }
    else if (id === 'f-peso') { f.peso = e.target.value; f.fxMode = 'peso'; updateFxVal(); }
    else if (id === 'f-crate') { f.cRate = e.target.value; f.crossTyped = 'rate'; syncCross('rate'); }
    else if (id === 'f-toamt') { f.toAmount = e.target.value; f.crossTyped = 'to'; syncCross('to'); const dn = $f('diffnote'); if (dn && f.sameDiff) dn.textContent = diffNote(f, acctOf(f.acct)); }
    else if (id === 'f-notes') f.notes = e.target.value;
    else if (id === 'f-reimbco') f.reimbCo = e.target.value;
    else if (e.target.classList.contains('cnt-n')) f.counts[+e.target.closest('.cnt').dataset.i].n = e.target.value;
    else if (e.target.closest('.item')) {
      const row = e.target.closest('.item'), i = +row.dataset.i, it = f.items[i];
      if (e.target.classList.contains('in-n')) {
        it.n = e.target.value; syncItemName();
        { const dl = $f('itemnames') || document.getElementById('itemnames'); if (dl) dl.innerHTML = rankItemNames(get(), it.n, f.name, f.cat, f.items.filter((_, j) => j !== i).map((x) => x.n), 12).map((n) => `<option value="${esc(n)}">`).join(''); }   // the list follows what you type: names that start with it, then contain it, then close spellings
        if (!it.amt && !it.amtTouched && it.n.trim().length > 1) { const lp = lastItemPrice(get(), it.n); if (lp) { it.amt = String(lp); const ai = row.querySelector('.in-a'); if (ai) ai.value = it.amt; updateItemLeft(); } }   // a name you have bought before brings its latest price
        if (!it.catTouched) {
          const sel = row.querySelector('.in-c'); let c = '';
          const g = it.n.trim().length > 1 ? guessItemCat(get(), it.n) : null;           // what you chose before, then a word list (Meat, Rice, Coke...)
          if (g) c = g.cat; else { const p = predict(modelFor('expense'), it.n, num(it.amt) || 0, {}); if (p.cats[0] && it.n.trim().length > 2 && p.conf > 0.35) c = p.cats[0].id; }
          if (c !== it.cat) { it.cat = c; f._autoCat = true; sel.value = c; sel.dispatchEvent(new Event('change', { bubbles: true })); f._autoCat = false; }
        }
      } else if (e.target.classList.contains('in-q')) { const q = parseInt(String(e.target.value).replace(/\D/g, ''), 10); if (q > 0) { it.q = Math.min(99, q); updateItemLeft(); const tc = $f('taxcalc'); if (tc) tc.textContent = taxText(); }
      } else if (e.target.classList.contains('in-a')) { it.amt = e.target.value; it.amtTouched = true; updateItemLeft(); { const tc = $f('taxcalc'); if (tc) tc.textContent = taxText(); } const ln = row.querySelector('.iline'); if (ln && isExpr(it.amt) && num(it.amt) > 0) ln.textContent = '= ' + tidy(num(it.amt)) + (it.q > 1 ? `  ·  ${it.q} × = ${lineOf(it)}` : ''); else if (ln) ln.textContent = it.q > 1 ? `${it.q} × ${it.amt || 0} = ${lineOf(it)}` : ''; if (shopMode()) updateItemLeft(); }
    }
  });
  async function newAccountFor(cur) {
    const nm = await promptDialog(`Name for your new ${cur} account`, `${cur} wallet`, { okLabel: 'Create' });
    if (!nm || !nm.trim()) return null;
    let acc;
    commit((d) => { acc = stamp({ id: uid(), name: nm.trim(), cur, type: cur === 'USDT' || /^(BTC|ETH|BNB|SOL|XRP|USDC)$/.test(cur) ? 'crypto' : 'bank', open: 0, include: true, archived: false }); d.accounts.push(acc); });
    return acc;
  }
  form.addEventListener('change', async (e) => {
    const id = e.target.id;
    if (id === 'f-acct') { f.acct = e.target.value; f.acctTouched = true; f.acctSuggested = false; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; if (f.kind === 'transfer' && f.toAcct === f.acct) f.toAcct = ''; renderAccts(); renderFx(); refreshPred(); updateItemLeft(); if (f.kind !== 'transfer') renderFreq(); }
    else if (id === 'f-to') { f.toAcct = e.target.value; f.feeTouched = f.feeTouched && !f.feeSuggested; renderAccts(); syncCross(); }
    else if (id === 'f-conv') {
      f.convTouched = true;
      f.convert = e.target.checked;
      if (f.convert && !f.cRate) { const r = crossRate(); if (r) f.cRate = prec(r); }
      renderConv(); syncCross('rate');
      const note = $f('crossnote'); if (note && f.convert) note.textContent = crossRate() ? '' : 'No rate known for this pair yet. Type one.';
    }
    else if (id === 'f-cur') {
      const cur = e.target.value, db2 = get();
      const choose = async (c) => {
        if (f.debt && f.kind === 'transfer' && f.flow) {   // v16.25: in Debt / Lent the person never changes with the currency; they get a new currency of their own if they lack it
          const fl = FLOWS[f.flow], pk = fl.person === 'to' ? 'toAcct' : 'acct', mk = pk === 'toAcct' ? 'acct' : 'toAcct', pa = acctOf(f[pk]);
          if (pa && pa.cur !== c) {
            const sib = siblingsOf(get(), pa).find((b) => b.cur === c && !b.archived);
            if (sib) f[pk] = sib.id;
            else if (personLike(pa)) {
              const nm = personName(pa);
              if (!(await confirmDialog(`${nm} has no ${c} yet (only ${siblingsOf(get(), pa).map((b) => b.cur).join(', ')}). Continuing adds ${c} as a new currency for ${nm}. The person stays the same.`, `Add ${c} for ${nm}`))) { renderCur(); return; }
              f[pk] = addCurrencyNow(pa.id, c) || f[pk];
            }
          }
          const mine = get().accounts.filter((a) => !a.deleted && !a.archived && isMine(a) && a.cur === c);
          let m = mine.find((a) => a.id === get().settings.lastAcct) || mine.find((a) => a.include) || mine[0];
          if (!m) m = await newAccountFor(c);
          if (m) f[mk] = m.id;
          f.acctTouched = true; f.acctSuggested = false; f.fx = ''; f.fxMode = 'rate'; f.peso = '';
          renderAccts(); renderFx(); refreshPred(); updateItemLeft(); renderFreq(); renderCur(); return;
        }
        const pool = db2.accounts.filter((a) => !a.deleted && !a.archived && a.cur === c && a.id !== (f.kind === 'transfer' ? f.toAcct : ''));
        let pick = pool.find((a) => a.id === db2.settings.lastAcct) || pool.find((a) => a.include) || pool[0];
        if (!pick) pick = await newAccountFor(c);
        if (pick) { f.acct = pick.id; f.acctTouched = true; f.acctSuggested = false; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; if (f.toAcct === f.acct) f.toAcct = ''; }
        renderAccts(); renderFx(); refreshPred(); updateItemLeft(); renderFreq();
      };
      if (cur === '__more') { renderCur(); openCurrencyPicker((c) => choose(c), { title: 'More Currencies' }); }
      else await choose(cur);
    }
    else if (id === 'f-feecat') { f.feeCat = e.target.value; f.feeTouched = true; f.feeSuggested = false; renderFee(); }
    else if (e.target.classList.contains('in-q')) { const it = f.items[+e.target.closest('.item').dataset.i]; if (it) { it.q = Math.max(1, Math.min(99, parseInt(String(e.target.value).replace(/\D/g, ''), 10) || 1)); renderItems(); } }
    else if (e.target.classList.contains('in-c')) { const it = f.items[+e.target.closest('.item').dataset.i]; it.cat = e.target.value; if (!f._autoCat) it.catTouched = true; if (f.items.some((x, j) => j > +e.target.closest('.item').dataset.i)) {
      if (!f._autoCat) renderItems();
      else { const at = +e.target.closest('.item').dataset.i; form.querySelectorAll('#itemlist .item').forEach((row, j) => { const sl = row.querySelector('.in-c'); if (j > at && sl && f.items[j]) sl.innerHTML = `<option value="">Same as above</option>${catOptions(f.items[j].cat, 'expense', ctxCat(j))}`; }); }   // typing a name picks a category on its own: only the later rows' category lists follow, so the keyboard stays open
    } }
    else if (e.target.classList.contains('oth-who')) { const i = +e.target.closest('.othrow').dataset.i; if (e.target.value === '__new') othNew(i); else { f.others.rows[i].who = e.target.value; renderCounts(); } }
    else if (e.target.id === 'f-goal') { f.goalId = e.target.value; goalHint(); }
    
    else if (e.target.classList.contains('oth-me')) { f.others.me = !e.target.checked; othSum(); }
    else if (e.target.classList.contains('cnt-g')) { const c = f.counts[+e.target.closest('.cnt').dataset.i]; c.g = e.target.value; const inp = e.target.closest('.cnt').querySelector('.cnt-n'); if (inp) inp.placeholder = c.g && unitOf(get(), c.g) === 'kg' ? 'kg, e.g. 0.35' : 'how many'; }
  });
  form.addEventListener('focusout', (e) => {
    if (e.target.classList && e.target.classList.contains('in-a')) { const it = f.items[+e.target.closest('.item').dataset.i]; if (it && isExpr(it.amt) && num(it.amt) > 0) { const v = tidy(num(it.amt)); it.amt = v; e.target.value = v; updateItemLeft(); const ln = e.target.closest('.item').querySelector('.iline'); if (ln) ln.textContent = it.q > 1 ? `${it.q} × ${v} = ${lineOf(it)}` : ''; if (shopMode()) updateItemLeft(); } }
    if (e.target.id === 'f-amount' && isExpr(f.amount) ) { const v = num(f.amount); if (v > 0) { f.amount = tidy(v); e.target.value = f.amount; showCalcRes(); updateFxVal(); } }
  });
  // tapping a suggestion must not take focus from the text box (no blur, no re-focus, so Safari never shows the contact bar)
  form.addEventListener('mousedown', (e) => { if (e.target.closest('#sugg')) e.preventDefault(); });
  // Touch: choose on lift-off instead of waiting for the synthesized click, which the installed iPhone app can swallow or deliver to the wrong row
  let sgDown = null, sgDone = 0;
  form.addEventListener('pointerdown', (e) => { const b = e.pointerType !== 'mouse' && e.target.closest('#sugg [data-e=pick], #sugg [data-e=pickx]'); sgDown = b ? { b, x: e.clientX, y: e.clientY } : null; });
  form.addEventListener('pointercancel', () => { sgDown = null; });
  form.addEventListener('pointerup', (e) => { const d = sgDown; sgDown = null; if (!d) return; const b = e.target.closest('#sugg [data-e=pick], #sugg [data-e=pickx]');
    if (b !== d.b || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return; sgDone = Date.now(); if (b.dataset.e === 'pickx') applyCross(($f('sugg')._cross || [])[+b.dataset.v]); else applyPick(b.dataset.v); });
  form.addEventListener('focusout', () => setTimeout(() => { const el = $f('sugg'); if (el && !el.contains(document.activeElement) && document.activeElement !== $f('f-what')) el.hidden = true; }, 150));
  form.addEventListener('submit', (e) => { e.preventDefault(); save(false); });
  // Escape closes an open Items / Paid for Others window first, not the whole entry
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !form.isConnected) return; const w = form.querySelector('.popwin'); if (!w) return; e.stopImmediatePropagation(); if (f.othOpen) { f.othOpen = false; renderCounts(); } else if (f.cbOpen) { f.cbOpen = false; if (!(cbAmount() > 0)) f.cb = { on: false, mode: f.cb.mode, v: '' }; renderCb(); } else if (f.shopOpen) { f.shopOpen = false; if (!(f.orig && num(f.orig.amt) > 0)) f.orig = null; renderShop(); } else { f.itemsOpen = false; renderItems(); } }, true);
  form.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-e]');
    if (!b) return;
    if (e.isTrusted && Date.now() - sgDone < 600 && b.dataset.e !== 'pick') return;   // the synthesized click after a touch pick lands on whatever moved up under the finger (a click the form makes itself, to switch type, still counts)
    const v = b.dataset.v;
    switch (b.dataset.e) {
      case 'internal': { const a = acctOf(f.acct), id = existing ? existing.id : '', ok = existing && (existing.internal || true);
        if (existing && !(await confirmDialog('Replace this entry with an Internal Transfer? The entry goes to the recycle bin once the transfer is saved.', 'Continue'))) break;
        const { openInternal } = await import('./internal.js'); s.close(); openInternal({ asset: a && a.id, platform: a ? (a.exchange || '') : '', replaceId: id, amount: existing ? existing.amount : '' }); break; }
      case 'kind':
        if (!f._auto) f.kindPicked = true;   // a type you chose yourself is never changed by the history guess
        { const was = f.debt; if (v === 'debt') { if (f.flow !== 'pay' && f.flow !== 'borrow') setFlow(f, 'pay'); f.kind = 'transfer'; } else if (v === 'lent') { if (!LENT_FLOWS.includes(f.flow)) setFlow(f, 'lend'); f.kind = 'transfer'; } else { f.flow = ''; f.kind = v; } f.debt = !!f.flow; if (was && !f.debt) { f.feeTouched = false; f.fee = ''; } } if (f.debt) { debtFix(f); f.feeTouched = true; f.fee = ''; f.convert = false; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; } if (v !== 'expense') { f.items = []; f.showItems = false; }
        f.qtab = ''; f.qtabManual = false;
        if (!f.catTouched || f.kind === 'transfer') { f.cat = ''; f.catTouched = false; }
        else { const c = catMap(get()).get(f.cat); if (c && !(c.kind === f.kind || c.kind === 'both')) { f.cat = ''; f.catTouched = false; } }
        arrange(); renderSmart(); renderSeg(); renderMerch(); renderBranch(); renderCb(); renderShop(); renderGoal(); renderFreq(); renderAccts(); renderFx(); refreshPred(); renderCats(); renderItems(); renderCounts(); renderSugg(); renderSafety(); break;
      case 'flow': { setFlow(f, v); debtFix(f); renderSmart(); f.feeTouched = true; f.fee = ''; f.convert = false; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; renderSeg(); renderFreq(); renderAccts(); renderFx(); renderSugg(); renderSafety(); break; }
      case 'addperson': addPerson(); break;
      case 'debtamt': { f.amount = String(+(+v).toFixed(6)); const fa = $f('f-amount'); fa.value = commasOn() ? withCommas(f.amount) : f.amount; fa.dispatchEvent(new Event('input', { bubbles: true })); break; }
      case 'merchpick': openMerchantPicker({ selected: f.merchant }, (v) => { if (v !== f.merchant) { f.branch = ''; f.branchTouched = false; f.branchSuggested = ''; } f.merchant = v; f.merchTouched = true; f.merchSuggested = false; renderMerch(); renderBranch(); autoBranch(); }); break;
      case 'swapacct': { const t = f.acct; f.acct = f.toAcct; f.toAcct = t; f.acctTouched = true; f.acctSuggested = false; f.feeTouched = false; f.fx = ''; f.fxMode = 'rate'; f.peso = ''; f.cRate = ''; renderAccts(); renderFx(); syncCross(); renderSugg(); break; }
      case 'smart': smartAct(v); break;
      case 'qtab': f.qtab = v; f.qtabManual = true; renderFreq(); break;
      case 'pick': if (Date.now() - sgDone > 700) applyPick(v); break;
      case 'pickx': if (Date.now() - sgDone > 700) applyCross(($f('sugg')._cross || [])[+v]); break;
      case 'acctpick': { const to = b.dataset.which === 'to', sel = $f(to ? 'f-to' : 'f-acct'), a = acctOf(f.acct);
        const coin = to ? moveCoin() : ''; openAccountPicker({ coin, more: coin ? otherPlats(coin) : [], spot: f.kind === 'transfer' && !f.debt, selected: sel.value, skip: to ? f.acct : (f.kind === 'transfer' ? f.toAcct : ''), cur: to ? '' : (a && a.cur) || '', only: f.debt ? (isPersonSide(to) ? FLOWS[f.flow].only : 'pay') : '', add: f.debt ? (isPersonSide(to) ? { label: f.flow === 'borrow' ? 'Add a new lender' : f.flow === 'pay' ? 'Add a new card or loan' : 'Add a new person', run: addPerson } : { label: 'Add a new account', run: addMine }) : null, title: f.debt ? (isPersonSide(to) ? FLOWS[f.flow].pLabel : FLOWS[f.flow].mLabel) : to ? 'To account' : f.kind === 'transfer' ? 'From account' : 'Account' }, (id) => { sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); }); break; }
      case 'curpick': openCurrencyPicker((c) => { const sel = $f('f-cur'); if (![...sel.options].some((o) => o.value === c)) sel.add(new Option(c, c)); sel.value = c; sel.dispatchEvent(new Event('change', { bubbles: true })); }, { title: 'Currency' }); break;
      case 'route': pickRoute(b.dataset.from, b.dataset.to); break;
      case 'calc': openCalc(); break;
      case 'postedon': f.postedOn = true; renderPosted(); break;
      case 'postedoff': f.postedOn = false; f.posted = ''; renderPosted(); break;
      case 'posted': openDatePicker(f.posted + ' 00:00:00', (val) => { const v = val.slice(0, 10), day = String(f.date).slice(0, 10); if (v <= day) { f.posted = addDay(day, 1); toast('The posted date must be after the entry date.'); } else f.posted = v; renderPosted(); }, { title: 'Posted Date', time: false }); break;
      case 'when': openDatePicker(f.date, (val) => { f.date = val; renderPosted(); renderWhen(); refreshPred(); renderSafety(); }, { title: 'When Was It?' }); break;
      case 'allamt': { const a0 = acctOf(f.acct); if (!a0) { toast('Choose the From account first.'); break; }
        let v = r9(balances(get()).get(f.acct) || 0); let fee = parseFloat(String(f.fee || '').replace(/,/g, '')) || 0;
        if (fee > 0 && f.feeSuggested && !f.feeTouched) { f.fee = ''; f.feeSuggested = false; f.feeTouched = true; fee = 0; const fe = $f('f-fee'); if (fe) fe.value = ''; toast('Moving the whole balance. The guessed fee was cleared. Type a fee if there is one.'); }
        if (f.feeBy !== 'to' && f.feeMode === 'pct' && num(f.feePct) > 0) v = r9(v / (1 + num(f.feePct) / 100));   // a percentage fee grows with the amount, so the amount is the balance divided by 1 + the percentage: nothing is left over
        else if (f.feeBy !== 'to' && fee > 0) v = r9(v - fee);   // a fee taken from the sender comes out of the same balance
        if (!(v > 0)) { toast('There is nothing to move from this account.'); break; }
        const am = $f('f-amount'); am.value = exactAmt(v); am.dispatchEvent(new Event('input', { bubbles: true })); break; }
      case 'more': form.classList.remove('lite'); $f('morerow').hidden = true; break;
      case 'amtclear': { f.amount = ''; const am = $f('f-amount'); am.value = ''; showCalcRes(); syncX(); heavy(); am.focus(); break; }
      case 'samediff': f.toAmount = f.amount; f.diffInit = false; renderConv(); break;
      case 'fxopen': { const a = acctOf(f.acct); if (!a) break; openConverter({ from: a.cur, to: HOME, amount: num(f.amount), rate: num(f.fx), applyLabel: 'Use this rate',
        onApply: ({ rate, a: fa, b: tb, billed }) => { if (billed && num(f.amount) > 0 && Math.abs(fa - num(f.amount)) < 1e-9) { f.fxMode = 'peso'; f.peso = String(Math.round(tb * 100) / 100); } else { f.fxMode = 'rate'; f.fx = prec(rate); } renderFx(); } }); break; }
      case 'fxopen2': { const a = acctOf(f.acct), b = acctOf(f.toAcct); if (!a || !b) break; openConverter({ from: a.cur, to: b.cur, amount: num(f.amount), rate: num(f.cRate) || crossRate(), applyLabel: 'Use this rate',
        onApply: ({ rate, a: fa, b: tb, billed }) => { f.cRate = prec(rate); const cr = $f('f-crate'); if (cr) cr.value = f.cRate; if (billed && num(f.amount) > 0 && Math.abs(fa - num(f.amount)) < 1e-9) { f.toAmount = String(Math.round(tb * 1e6) / 1e6); const ta = $f('f-toamt'); if (ta) ta.value = f.toAmount; syncCross('to'); } else syncCross('rate'); } }); break; }
      case 'livecross': { const r = crossRate(); if (r) { f.cRate = prec(r); const cr = $f('f-crate'); if (cr) cr.value = f.cRate; syncCross('rate'); } else toast('No live rate for this pair yet. Type one.'); break; }
      case 'feemode': f.feeMode = v; f.feeModeSet = true; f.feeTouched = true; f.feeSuggested = false; if (v === 'none') { f.fee = ''; f.feePct = ''; } else if (v === 'pct') { f.feePct = ''; f.fee = ''; } renderFee(); { const fe = $f('f-fee'); if (fe && v !== 'none') fe.focus(); } break;
      case 'feeby': f.feeBy = v; f.feeTouched = true; f.feeSuggested = false; renderFee(); break;
      case 'reimb': f.reimbOn = !f.reimbOn; if (f.reimbOn && !f.reimbCo) f.reimbCo = lastCompanyOf(get()); renderReimb(); break;
      case 'cat': pickCat(v); renderCats(); renderTrip(); renderSafety(); break;
      case 'tag': { const cur = parseTags(f.labels), i = cur.findIndex((x) => x.toLowerCase() === v.toLowerCase()); if (i >= 0) cur.splice(i, 1); else cur.push(v); f.labels = joinTags(cur); f.tagsTouched = true; renderTags(); break; }
      case 'shopcurpick': openCurrencyPicker((c) => { f.orig = Object.assign({}, f.orig, { cur: c }); renderShop(); if (f.showItems) renderItems(); }, { title: 'Shop Currency', fiatFirst: true }); break;
      case 'alltags': openTagBrowser(); break;
      case 'tagdone': f.tagsTouched = false; f.tagsFolded = true; renderTags(); toast(parseTags(f.labels).length ? 'Tags applied.' : 'No tag added.'); break;
      case 'tagedit': f.tagsFolded = false; renderTags(); break;
      case 'newtag': { promptDialog('New tag or event', '', { okLabel: 'Add', hint: 'For example: Okinawa trip, Birthday, Moving' }).then((n) => { if (n && n.trim()) { f.labels = joinTags([...parseTags(f.labels), n.trim()]); f.tagsTouched = true; f.tagsFolded = false; renderTags(); } }); break; }
      case 'trip': { const x = (f._trips || [])[+v]; if (x) pickTrip(x); break; }
      case 'eye': priv.set(!priv.on); applyHide(); b.textContent = (priv.on ? 'Show' : 'Hide') + ' amounts'; updateFxVal(); updateItemLeft(); window.dispatchEvent(new Event('sukli-render')); break;
      case 'newcat': openCategoryForm({ kind: f.kind, name: f.name.trim().replace(/\b\w/g, (m) => m.toUpperCase()).slice(0, 40), keywords: f.name.trim().toLowerCase(), onDone: (c) => { pickCat(c.id); refreshPred(); renderCats(); } }); break;
      case 'catgroup': { const g = v, list = get().categories.filter((c) => !c.deleted && c.group === g && (c.kind === f.kind || c.kind === 'both')).sort((a, b) => a.name.localeCompare(b.name));
        pickerList(list.map((c) => ({ value: c.id, label: c.name, group: '' })), { title: g, addLabel: `Add a new category in ${g}`, onAdd: () => openCategoryForm({ kind: f.kind, group: g, name: f.name.trim().replace(/\b\w/g, (x) => x.toUpperCase()).slice(0, 40), keywords: f.name.trim().toLowerCase(), onDone: (c) => { pickCat(c.id); refreshPred(); renderCats(); } }), onPick: (id) => { pickCat(id); renderCats(); renderTrip(); renderSafety(); } }); break; }
      case 'allcats': openCategoryPicker(f.kind, (id) => { pickCat(id); renderCats(); }); break;
      case 'adj-open': openAdj(); break;
      case 'items-shop': f.shopItems = !shopMode(); renderItems(); break;
      case 'items-on': f.showItems = true; f.itemsOpen = true; if (!f.items.length) f.items.push({ n: '', amt: '', q: 1, cat: '' }); renderItems(); break;
      case 'items-open': f.itemsOpen = true; renderItems(); break;
      case 'items-done': f.itemsOpen = false; renderItems(); break;
      case 'item-add': f.items.push({ n: '', amt: '', q: 1, cat: '' }); renderItems('.item:last-child'); break;
      case 'item-sug': { const s = ($f('itemsugg')._list || [])[+v]; if (!s) break; const blank = f.items.findIndex((x) => !x.n && !x.amt); const row = { n: s.n, amt: '', q: 1, cat: s.cat || '', catTouched: !!s.cat }; if (blank >= 0) f.items[blank] = row; else f.items.push(row); renderItems(); break; }
      case 'items-off': f.showItems = false; f.itemsOpen = false; f.items = []; renderItems(); break;
      case 'item-del': f.items.splice(+v, 1); if (!f.items.length) { f.showItems = false; f.itemsOpen = false; } renderItems(); break;   // removing the last row closes the section, back to the Split into items link
      case 'item-calc': { const it = f.items[+v], inp = form.querySelector(`.item[data-i="${v}"] .in-a`); if (!it || !inp) break; if (isExpr(it.amt) && num(it.amt) > 0) { it.amt = tidy(num(it.amt)); renderItems(); updateItemLeft(); } else { inp.inputMode = 'text'; inp.focus(); toast('Type a sum like 120+45, then tap = again.'); } break; }
      case 'item-disc': { const it = f.items[+v]; if (it) { it.disc = it.disc && it.disc.on ? { ...it.disc, on: false } : { on: true, mode: (it.disc && it.disc.mode) || 'amt', v: (it.disc && it.disc.v) || '' }; renderItems(); } break; }
      case 'item-tax': { const it = f.items[+v]; if (it) { it.tx = it.tx && it.tx.on ? { ...it.tx, on: false } : { on: true, v: (it.tx && it.tx.v) || (taxFirst8() ? P8 : P10) }; renderItems(); } break; }
      case 'item-tax-set': { const [i, m] = v.split(':'), it = f.items[+i]; if (it && it.tx) { it.tx.v = m; renderItems(); } break; }
      case 'disc-mode': { const [i, m] = v.split(':'), it = f.items[+i]; if (it && it.disc) { it.disc.mode = m; renderItems(); } break; }
      case 'wd-toggle': f.wd.on = !f.wd.on; renderItems(); break;
      case 'wd-mode': f.wd.mode = v; renderItems(); break;
      case 'tax-toggle': f.tax.on = !f.tax.on; if (f.tax.on && !f.tax.v && f.tax.mode === 'pct' && taxFirst8()) f.tax.v = P8; renderItems(); break;
      case 'tax-mode': f.tax.mode = v; renderItems(); break;
      case 'tax-set': f.tax.v = v; renderItems(); break;
      case 'item-q': { const [i, dq] = v.split(':').map(Number), it = f.items[i]; if (it) { it.q = Math.max(1, Math.min(99, (it.q > 0 ? it.q : 1) + dq)); renderItems(); } break; }
      case 'parts-use': { const pts = splitParts(f.name) || []; f.parts = pts; f.counts = countsFromParts(get(), pts); f.showCounts = true; f.countsOpen = true; renderCounts(); const open = f.counts.filter((c) => !c.g).length; toast(open ? `Pick a group for ${open} of them.` : 'Counted by group. Check it, then save.'); break; }
      case 'parts-off': f.partsOff = f.name; f.parts = []; renderCounts(); break;
      case 'oth-on': f.others = newOth(); f.othOpen = true; renderCounts(); break;
      case 'oth-open': f.othOpen = true; renderCounts(); break;
      case 'oth-done': f.othOpen = false; renderCounts(); break;
      case 'oth-calc': { const r = f.others.rows[+v], inp = form.querySelector(`.othrow[data-i="${v}"] .oth-n`); if (!r || !inp) break; if (isExpr(r.v) && num(r.v) > 0) { r.v = tidy(num(r.v)); renderCounts(); } else { inp.inputMode = 'text'; inp.focus(); toast('Type a sum like 120+45, then tap = again.'); } break; }
      case 'oth-off': f.others = { on: false, mode: 'equal', me: true, rows: [] }; f.othOpen = false; renderCounts(); break;
      case 'oth-mode': f.others.mode = v; renderCounts(); break;
      case 'oth-add': f.others.rows.push({ who: '', v: '' }); renderCounts(); break;
      case 'oth-del': f.others.rows.splice(+v, 1); renderCounts(); break;
      case 'cb-on': f.cb.on = true; f.cbOpen = true; renderCb(); break;
      case 'cb-open': f.cbOpen = true; renderCb(); break;
      case 'cb-done': f.cbOpen = false; if (!(cbAmount() > 0)) f.cb = { on: false, mode: f.cb.mode, v: '' }; renderCb(); break;
      case 'shop-on': { const c = shopCurs(); f.orig = { cur: c.includes('JPY') ? 'JPY' : (c[0] || 'JPY'), amt: 0 }; f.shopOpen = true; renderShop(); break; }
      case 'shop-open': f.shopOpen = true; renderShop(); break;
      case 'shop-done': f.shopOpen = false; if (!(f.orig && num(f.orig.amt) > 0)) f.orig = null; renderShop(); break;
      case 'shop-off': f.orig = null; f.shopOpen = false; renderShop(); break;
      case 'cb-off': f.cb = { on: false, mode: 'pct', v: '' }; f.cbOpen = false; renderCb(); break;
      case 'cb-mode': f.cb.mode = b.dataset.v; renderCb(); break;
      case 'cb-basis': case 'cb-status': case 'cb-day': case 'cb-expect': if (whenTap(f.cb, b, cbNow(), renderCb)) renderCb(); break;
      case 'branchpick': pickBranch(); break;
      case 'loc-get': getLoc(); break;
      case 'loc-map': (async () => { const p = await pickOnMap(f.loc ? { ...f.loc, place: f.place } : null); if (!p) return; f.loc = { la: p.la, lo: p.lo }; f.place = p.place || ''; if (f.place) saveAddress(f.loc, f.place, false); /* what was picked on the map wins over the address that was there before */ const L = f.locUi || (f.locUi = { perm: 'unknown', msg: '', edit: false }); L.msg = 'Place picked on the map (about 1 km).'; renderLoc(); if (!f.place) getAddr(true); })(); break;
      case 'loc-detail': f.locUi.detail = !f.locUi.detail; renderLoc(); break;
      case 'addr-get': getAddr(); break;
      case 'addr-edit': f.locUi.addrEdit = !f.locUi.addrEdit; renderLoc(); break;
      case 'loc-clear': f.loc = null; f.place = ''; f.locUi.msg = 'Location removed from this entry.'; renderLoc(); break;
      case 'loc-edit': f.locUi.edit = !f.locUi.edit; renderLoc(); break;
      case 'counts-off': f.showCounts = false; f.countsOpen = false; f.counts = []; renderCounts(); break;
      case 'counts-open': f.countsOpen = true; renderCounts(); break;
      case 'counts-done': f.countsOpen = false; renderCounts(); break;
      case 'counts-on': f.showCounts = true; f.countsOpen = true; if (!f.counts.length) f.counts.push({ g: '', n: '' }); renderCounts(); break;
      case 'count-add': f.counts.push({ g: '', n: '' }); renderCounts(); break;
      case 'count-del': f.counts.splice(+v, 1); if (!f.counts.length) { f.showCounts = false; f.countsOpen = false; } renderCounts(); break;
      case 'save': save(false); break;
      case 'save-again': save(true); break;
      case 'del': {
        const t = get().txs.find((x) => x.id === f.id);
        deleteWithMates([t.id]);      // a part of a shared bill takes the whole bill with it
        s.close();
        break;
      }
    }
  });

  // ---------- calculator (opens under the amount; the phone keyboard stays away) ----------
  function showCalcRes() {   // a sum typed straight into the amount shows its answer on one line
    const el = $f('calcres'), v = num(f.amount), expr = isExpr(f.amount);
    el.hidden = !(expr && f.amount);
    if (el.hidden) return;
    const a = acctOf(f.acct);
    el.textContent = v > 0 ? '= ' + fmt(v, a ? a.cur : HOME, { force: !priv.on }) : 'keep typing\u2026';
  }
  // the calculator has its own window; "Use this amount" puts the answer in the amount
  function openCalc() {
    const a = acctOf(f.acct);
    openCalculator({ value: f.amount, cur: a ? a.cur : HOME, onUse: (v) => {
      f.amount = v; const am = $f('f-amount'); am.value = commasOn() ? withCommas(v) : v; syncX(); showCalcRes(); updateFxVal(); heavy(); am.dispatchEvent(new Event('input', { bubbles: true })); } });
  }
  // the slow work (guesses, home value, fee, warnings) waits until you pause, so keys react at once and nothing moves while you tap
  let heavyT;
  function heavy() {
    clearTimeout(heavyT);
    heavyT = setTimeout(() => {
      updateItemLeft();
      if (f.name.trim()) refreshPred(); else renderSafety();
      if (f.kind === 'transfer') { if (!f.feeTouched) { suggestFee(); const fe = $f('f-fee'); if (fe) fe.value = f.fee; } if (f.convert) syncCross(f.crossTyped === 'to' ? 'to' : 'rate'); }   // a received amount you typed is never recalculated from the rounded rate
    }, 350);
  }
  function syncX() { const x = form.querySelector('.amtx'); if (x) x.style.visibility = f.amount ? 'visible' : 'hidden'; }

  function fail(msg) { const el = $f('err'); el.textContent = msg; el.hidden = false; el.scrollIntoView({ block: 'nearest' }); }

  // v16.22: lending to a person, or borrowing from a lender, in a currency they do not have yet: the amount stays in the currency you moved (nothing is converted)
  // and that currency is added for the person, after a warning. A currency they already have is simply used.
  function personCurFix() {
    if (existing || !f.debt || f.kind !== 'transfer' || (f.flow !== 'lend' && f.flow !== 'borrow')) return null;
    const to = FLOWS[f.flow].person === 'to', pk = to ? 'toAcct' : 'acct', pa = acctOf(f[pk]), ma = acctOf(to ? f.acct : f.toAcct);
    if (!pa || !ma || !personLike(pa) || pa.cur === ma.cur) return null;
    return { pa, ma, pk, sib: siblingsOf(get(), pa).find((b) => b.cur === ma.cur) };
  }
  let saved = false;
  function save(again) {
    const pf = personCurFix();
    if (pf) {
      const go = () => { f[pf.pk] = addCurrencyNow(pf.pa.id, pf.ma.cur) || f[pf.pk]; f.convert = false; f.sameDiff = false; save(again); };
      if (pf.sib && !pf.sib.archived) { f[pf.pk] = pf.sib.id; f.convert = false; f.sameDiff = false; }
      else { const nm = personName(pf.pa), had = siblingsOf(get(), pf.pa).map((b) => b.cur).join(', ');
        confirmDialog(pf.sib ? `${nm} has a hidden ${pf.ma.cur} account. Continuing shows it again and records this ${f.flow === 'lend' ? 'loan' : 'borrowing'} in ${pf.ma.cur}. Nothing is converted.` : `${nm} only has ${had} so far. Continuing adds ${pf.ma.cur} as a new currency for ${nm}, and this ${f.flow === 'lend' ? 'loan' : 'borrowing'} is recorded in ${pf.ma.cur}. Nothing is converted.`, `Add ${pf.ma.cur} and save`).then((ok) => { if (ok) go(); });
        return; }
    }
    const db2 = get();
    const a = acctOf(f.acct);
    const amount0 = qtyR(num(f.amount), (acctOf(f.acct) || {}).cur); let amount = amount0, extraAmt = 0;
    if (!(amount0 > 0)) return fail('Enter an amount greater than zero.');
    if (!a) return fail('Choose an account.');
    { const tb = f.kind === 'transfer' ? acctOf(f.toAcct) : null; if ((isEarnAcct(a) || isEarnAcct(tb)) && !(existing && (existing.internal || existing.earnDay || existing.auto || existing.earnAuto))) return fail(EARN_MSG); }
    if (f.flow === 'back' && !existing) {                           // paid back more than they owed: the extra is income (interest earned or other income), the rest lowers what they owe
      const b0 = acctOf(f.toAcct);
      if (b0 && a.cur === b0.cur) {
        const owedNow = owedToMe(a.id);
        if (owedNow <= 0.004) return fail('They do not owe you anything now. If this is new money, use Income.');
        if (amount0 > owedNow + 0.004) { if (!f.extraKind) { askExtra(amount0 - owedNow, a.cur, (k) => { f.extraKind = k; save(again); }); return; } extraAmt = +(amount0 - owedNow).toFixed(6); amount = +owedNow.toFixed(6); }
      }
    }
    // fx is kept with the entry as ledger value per unit, so later rate changes never alter this entry
    let fx = 1, hfxV = 0, fxmV = false;   // fxmV: the rate was typed and differs from the app's reference rate, so it belongs to this entry only
    if (a.cur === BASE) fx = 1;
    else if (a.cur === HOME) fx = homeRate(db2, f.date);
    else {
      const hr = homeRate(db2, f.date);
      let fh = num(f.fx);
      if (f.fxMode === 'peso' && num(f.peso) > 0) fh = num(f.peso) / amount;
      if (!(fh > 0) && !movesSame()) return fail(`Enter the exchange rate (how many ${HOME} one ${a.cur} is worth).`);
      { const ref = homeFx(db2, a.cur); fxmV = ref > 0 && fh > 0 && Math.abs(fh / ref - 1) > 0.005; }
      fx = fh * hr; hfxV = fh;      // hfxV: the home value of one unit that you saw and accepted; kept with the entry for good
    }
    let toAmount = null;
    if (f.kind === 'transfer') {
      const b = acctOf(f.toAcct);
      if (f.debt) {
        const fl = FLOWS[f.flow], pa = fl.person === 'to' ? b : a, ma = fl.person === 'to' ? a : b;
        if (!pa || (fl.only === 'debt' ? !isLiability(pa) : !isOwed(pa))) return fail(f.flow === 'pay' ? 'Choose the card or loan you are paying.' : fl.only === 'debt' ? 'Choose the card or loan you borrowed from.' : 'Choose the person (use “Add a new person” if they are not listed).');
        if (!isMine(ma)) return fail(f.flow === 'pay' ? 'Choose the account you pay from (not a card or loan).' : 'Choose one of your own accounts (not a card, loan or person).');
      }
      if (!b || b.id === a.id) return fail('Choose two different accounts.');
      toAmount = a.cur === b.cur ? (f.sameDiff && num(f.toAmount) > 0 ? qtyR(num(f.toAmount), a.cur) : amount) : !f.convert ? amount : qtyR(num(f.toAmount), b.cur);
      if (!(toAmount > 0)) return fail(`Enter how much arrived in ${b.name} (${b.cur}).`);
    }
    let fee = 0, feeCat = '', feeFx = null, feeCur = '';
    if (f.kind === 'transfer' && !f.debt && num(f.fee) > 0) {
      fee = r9(num(f.fee));
      if (!f.feeCat) return fail('Choose what kind of fee it is (transfer fee, bank service fee, network fee…).');
      const fa = f.feeBy === 'to' ? acctOf(f.toAcct) : a;
      feeCur = fa.cur;
      feeFx = fa.cur === BASE ? 1 : (fa.id === a.id ? fx : rateFor(db2, fa.cur)) || 1;
    }
    let cat = f.cat, flag = null, items;
    if (f.kind !== 'transfer') {
      if (!cat) {
        let c; commit((d) => { c = findOrAddCategory(d, 'Others', 'Uncategorized', f.kind); });
        cat = c.id; if (appMode(get()) !== 'simple') flag = 'review';
      } else if (appMode(get()) !== 'simple' && !f.catTouched && !existing && f.pred && f.pred.conf < 0.6 && f.name.trim() && modelFor(f.kind).total > 0) flag = 'review';
    } else cat = '';
    if (f.kind === 'expense') {
      items = f.items.filter((i) => i.n.trim() || num(i.amt)).map((i) => { const dsc = discOf(i), o = { n: i.n.trim(), amt: lineOf(i), cat: i.cat || '' }; if (i.q > 1 || dsc > 0) { o.q = i.q > 0 ? i.q : 1; o.u = num(i.amt) || 0; } if (dsc > 0) { o.dm = i.disc.mode; o.dv = num(i.disc.v) || 0; o.d = dsc; } if (i.tx && i.tx.on && num(i.tx.v) > 0) o.tp = num(i.tx.v); return o; });
      { const wd = wdOf(); if (items.length && wd > 0) items.push({ n: 'Discount', amt: -wd, cat: '', wd: true, dm: f.wd.mode, dv: num(f.wd.v) || 0 }); }
      { const tb = taxOf(), to = ownTaxSum(), tx = tb + to; if (items.length && tx > 0) items.push({ n: 'Tax', amt: Math.round(tx * 100) / 100, cat: '', tax: true, ...(tb > 0 ? { tm: f.tax.mode, tv: num(f.tax.v) || 0 } : {}), ...(to > 0 ? { pi: true } : {}) }); }
      if (shopMode() && items.length) {   // typed in shop money: each part becomes its share of what the card posted
        const sp = shopParts(amount), kept = f.items.filter((i) => i.n.trim() || num(i.amt)); let j = 0;
        if (sp.own) {
          items = items.filter((o) => !o.wd && !o.tax).map((o, ix) => { const it = kept[ix], sa = o.amt;   /* the Discount and Tax lines are rebuilt below from their shares */ const so = { u: num(it.amt) || 0, q: it.q > 0 ? it.q : 1, ...(discOf(it) > 0 ? { dm: it.disc.mode, dv: num(it.disc.v) || 0 } : {}), ...(it.tx && it.tx.on && num(it.tx.v) > 0 ? { tp: num(it.tx.v) } : {}) }; return { n: o.n, amt: sp.own[j++], cat: o.cat, sp: sa, so }; });
          items = [...items, ...(sp.hasWd ? [{ n: 'Discount', amt: sp.own[j++], cat: '', wd: true, dm: f.wd.mode, dv: num(f.wd.v) || 0, sp: -wdOf() }] : []), ...(sp.hasTx ? [{ n: 'Tax', amt: sp.own[j++], cat: '', tax: true, ...(taxOf() > 0 ? { tm: f.tax.mode, tv: num(f.tax.v) || 0 } : {}), ...(ownTaxSum() > 0 ? { pi: true } : {}), sp: Math.round((taxOf() + ownTaxSum()) * kOf()) / kOf() }] : [])];
        }
      }
      if (items.length && Math.abs(items.reduce((s2, i) => s2 + i.amt, 0) - amount) >= 0.01) flag = 'review';
    }
    let counts = [];
    if (f.kind === 'expense') { const cl = countLines(db2, f.counts); if (cl.error) return fail(cl.error); counts = cl.lines; }
    // a blank label is filled in: a transfer gets "from - to", other entries get the usual label for this category and amount, and go to Review
    let label = titleOn() ? titleCase(f.name.trim()) : f.name.trim(), autoName = false;
    if (f.kind === 'expense' && tripCat() && label && bareMode(label)) {      // only "bus" was typed: name the trip
      const mode = modeNow(); label = tripLabel(mode, f.from.trim(), f.to.trim()); autoName = true;
    } else if (!label && f.kind === 'expense' && tripCat() && !(f.from.trim() && f.to.trim())) { label = tripLabel(modeNow(), '', ''); autoName = true; }
    { const prev = f.id && db2.txs.find((x) => x.id === f.id); if (label && prev && prev.autoName && f.kind === 'expense' && f.showItems && f.name.trim() === prev.name && itemSummary(f.items)) label = ''; }   // a name the app made from the items follows the items when they change
    if (!label) {
      autoName = true;
      if (f.kind === 'expense' && f.showItems && itemSummary(f.items)) label = itemSummary(f.items);
      else if (f.kind === 'transfer' && f.debt) label = FLOWS[f.flow].auto(acctOf(FLOWS[f.flow].person === 'to' ? f.toAcct : f.acct));
      else if (f.kind === 'transfer') label = transferLabel(a, acctOf(f.toAcct));
      else if (f.kind === 'expense' && tripCat() && f.from.trim() && f.to.trim()) label = tripLabel(modeNow(), f.from.trim(), f.to.trim());
      else if (f.kind === 'expense' && tripCat() && (() => { const x = suggestTrips(db2, isTransportCat(db2.categories), { hour: hourOf(f.date), prevTo: prevTrip(), limit: 1 })[0]; if (x && x.p >= 0.4) { label = x.name; if (!f.from.trim() && !f.to.trim()) { f.from = x.from; f.to = x.to; } return true; } return false; })()) flag = 'review';
      else { label = guessLabel(db2, { kind: f.kind, cat, amount, acct: a.id, hour: hourOf(f.date) }).name; flag = 'review'; }
    }
    // a shop price added from the entry view stays with the entry; its posted rate follows the amount if that was edited
    let orig; if (f.orig && f.kind === 'expense' && f.orig.cur !== a.cur && f.orig.amt > 0) { const ph = a.cur === HOME ? amount : amount * (hfxV > 0 ? hfxV : homeFx(db2, a.cur)); if (ph > 0) orig = Object.assign({}, f.orig, { rate: ph / f.orig.amt, home: ph }, f.orig.mid > 0 ? {} : { mid: homeFx(db2, f.orig.cur) > 0 ? homeFx(db2, f.orig.cur) : undefined }, f.orig.at ? {} : { at: nowStamp() }); }
    const rec = { kind: f.kind, amount, cur: a.cur, fx, hfx: hfxV > 0 ? hfxV : undefined, fxm: fxmV || undefined, orig, date: f.date, name: label, autoName, cat, acct: a.id,
      toAcct: f.kind === 'transfer' ? f.toAcct : '', toAmount, fee, feeBy: fee ? f.feeBy : '', feeFx, feeCur, notes: f.notes.trim(), labels: joinTags(parseTags(f.labels)), items: items && items.length ? items : [], counts, flag,
      adj: f.kind !== 'transfer' && !(items && items.length) && f.adj && Math.abs(f.adj.total - amount) < 1e-9 ? f.adj : undefined,
      goalId: f.kind === 'transfer' && !f.debt && f.goalId ? f.goalId : '',
      posted: (f.kind !== 'transfer' && f.postedOn && a.type === 'card' && a.stmtDay > 0 && f.posted > String(f.date).slice(0, 10)) ? f.posted : '' };
    if (f.kind === 'expense' && counts.length && f.parts && f.parts.length && splitParts(f.name)) rec.parts = f.parts.map((x) => ({ n: x.n, k: x.k }));   // the things the total is made of, kept so item prices can be worked out later
    if (f.kind === 'expense' && f.reimbOn) { const co = f.reimbCo.trim() || lastCompanyOf(get()) || 'My Company', old = existing && existing.reimb; rec.reimb = old && old.co === co ? { ...old } : { co, st: 'pending' }; if (old && old.co !== co) rec.reimb = { ...old, co }; }
    if (f.debt && f.kind === 'transfer') rec[FLOWS[f.flow].flag] = true;
    if (f.loc) { rec.loc = f.loc; rec.place = f.place || null; } else if (existing && existing.loc) { rec.loc = null; rec.place = null; }
    { const mc = f.kind === 'expense' ? canonMerchant(db2, f.merchant) : ''; if (mc) { rec.merchant = mc; if (f.branch) rec.branch = f.branch; } }
    if (f.kind !== 'transfer' && cat && ((f.catTouched && f.guessed && f.guessed !== cat) || (existing && existing.cat && existing.cat !== cat) || (existing && existing.corrected))) rec.corrected = true;
    if (f.kind === 'expense' && tripCat() && f.from.trim() && f.to.trim()) { rec.from = f.from.trim(); rec.to = f.to.trim(); } else if (existing && (existing.from || existing.to)) { rec.from = ''; rec.to = ''; }
    // paid for others: your part is the expense, each person's part moves to "money owed to you"
    let oth = null;
    if (f.kind === 'expense' && f.others && f.others.on) {
      const P = othParts(); if (P.err) return fail(P.err);
      if (!P.list.length) return fail('Choose who you paid for, or tap "Not paid for others".');
      const list = []; for (const x of P.list) { const pp = acctOf(x.who); if (!pp || !isOwed(pp)) return fail('Choose who you paid for, or tap "Not paid for others".'); if (!(x.amt > 0)) return fail(`Type ${pp.name}'s part of the bill.`); list.push({ pp, theirs: x.amt, lid: uid() }); }
      const theirsAll = list.reduce((q, x) => q + x.theirs, 0); if (theirsAll > amount0 + 0.005) return fail('Their parts are more than the whole bill.');
      oth = { list, mine: P.mine, eid: uid(), gid: uid() };
      rec.amount = P.mine > 0 ? P.mine : amount0; rec.paidFor = { total: amount0, who: list.map((x) => x.pp.name).join(', '), me: P.mine > 0, mode: f.others.mode };
      rec.splitId = oth.gid;
      if (rec.counts && rec.counts.length) { rec.counts = []; delete rec.parts; }          // the groups were counted on the whole bill; they would not add up to your part
    }
    // cashback: its own income entry, linked to this expense and kept in step when the expense changes
    const cbAmt = f.kind === 'expense' && !f.debt && f.cb.on ? (() => { const v = num(f.cb.v) || 0, x = f.cb.mode === 'pct' ? rec.amount * v / 100 : v, dec = (CUR[a.cur] || { dec: 2 }).dec; return +Math.min(Math.max(x, 0), rec.amount).toFixed(dec); })() : 0;
    const cbId = existing && existing.cashback ? existing.cashback.id : uid();
    if (cbAmt > 0) rec.cashback = cbTerms({ ...f.cb, v: num(f.cb.v) || 0 }, cbId, rec.amount); else rec.cashback = null;   // the linked income is made and kept in step by syncCashback
    // money going between a bank and something you own is a buy or sell, from any screen: ask once
    const xfer = existing && existing.trade && existing.trade.xfer ? existing.trade : null;
    let sides = f.kind === 'transfer' && !f.debt && !(existing && (existing.keepPlain || (existing.trade && !xfer))) ? tradeSides(a, acctOf(f.toAcct)) : null;
    if (sides && sides.kind !== 'property' && !f.convert) sides = null;
    let ans = xfer ? (xfer.p2p ? 'yes' : xfer.part != null && xfer.part < 1 ? 'part' : 'trade') : f.tradeAns;
    if (sides && !ans && !needsAsk(sides)) ans = 'trade';
    if (sides && !ans) { if (!saved) askTrade(sides, priceNote(db2, sides, { qty: sides.side === 'buy' ? rec.toAmount : rec.amount, paid: sides.side === 'buy' ? rec.amount : rec.toAmount, fee: rec.fee > 0 ? rec.fee : 0, skip: existing ? existing.id : '' })).then((v) => { if (v) { f.tradeAns = v; save(again); f.tradeAns = ''; } }); return; }
    if (sides) asTrade(db2, rec, sides, ans, sides.kind !== 'property' ? 0 : existing ? balanceAround(db2, sides.hold.id, existing).before : balances(db2).get(sides.hold.id) || 0);
    let savedAs; const alertsBefore = budgetAlerts(get(), rec.date.slice(0, 7));
    if (saved) return;   // 16.100: a second tap on Save in the same moment (or a retry) must not write the entry again
    saved = true;
    commit((d) => {
      if (rec.reimb) rememberCompany(d, rec.reimb.co);
      if (fee) {
        if (f.feeCat.startsWith('__new:')) rec.feeCat = findOrAddCategory(d, 'Fees', f.feeCat.slice(6), 'expense').id;
        else rec.feeCat = f.feeCat;
      } else rec.feeCat = '';
      const addLents = (d) => {
        const hx = (c) => homeFx(d, c) || 1, hA = a.cur === HOME ? 1 : fx / (homeRate(d, rec.date) || 1), toAmt = (pp0, v) => (pp0.cur === a.cur ? v : +(v * hA / hx(pp0.cur)).toFixed(2));   // the bill's own (possibly hand-set) rate, not today's
        for (const x of oth.list) { const lent = stamp({ id: x.lid, kind: 'transfer', amount: x.theirs, cur: a.cur, fx, hfx: hfxV > 0 ? hfxV : undefined, fxm: fxmV || undefined, date: rec.date, name: `Paid for ${x.pp.name}${label ? ': ' + label : ''}`, autoName: false, cat: '', acct: a.id, toAcct: x.pp.id, toAmount: toAmt(x.pp, x.theirs), fee: 0, feeBy: '', notes: '', labels: '', items: [], counts: [], flag: null, lent: true, splitId: oth.gid, ...(rec.merchant ? { merchant: rec.merchant } : {}), ...(rec.branch ? { branch: rec.branch } : {}), createdAt: Date.now() }); d.txs.push(lent); if (!savedAs) savedAs = lent; }
      };
      if (existing) { const t = d.txs.find((x) => x.id === existing.id);
        // keep what it was before this change, so the Input history can put it back (the last 5 versions)
        const before = {}; for (const k of ['kind', 'date', 'name', 'amount', 'cur', 'fx', 'acct', 'toAcct', 'toAmount', 'cat', 'notes', 'fee', 'feeCat', 'feeBy']) if (t[k] !== undefined) before[k] = t[k];
        t.rev = [{ at: Date.now(), ...before }, ...(t.rev || [])].slice(0, 5);
        Object.assign(t, rec); if (xfer && !rec.trade) delete t.trade; if (!rec.reimb) delete t.reimb; for (const k of FLOW_FLAGS) if (!rec[k]) delete t[k]; if (!rec.merchant) delete t.merchant; if (!rec.branch) delete t.branch; if (!rec.cashback) delete t.cashback; if (!t.loc) delete t.loc; if (!t.place) delete t.place; stamp(t); savedAs = t; if (oth) { addLents(d); if (!(oth.mine > 0)) { softDelete(t); savedAs = null; } } }
      else if (oth) {
        if (oth.mine > 0) { savedAs = stamp({ id: oth.eid, ...rec, createdAt: Date.now() }); d.txs.push(savedAs); }
        addLents(d);
      }
      else { savedAs = stamp({ id: uid(), ...rec, createdAt: Date.now() }); d.txs.push(savedAs);
        if (extraAmt > 0) d.txs.push(stamp({ id: uid(), kind: 'income', date: rec.date, name: `${f.extraKind} from ${a.name}`, overpaid: true, amount: extraAmt, cur: a.cur, fx, cat: findOrAddCategory(d, 'Income', f.extraKind, 'income').id, acct: f.toAcct, toAcct: '', toAmount: null, fee: 0, notes: '', labels: '', items: [], flag: null, createdAt: Date.now() })); }
      if (savedAs) { const sa = d.txs.find((q) => q.id === savedAs.id) || savedAs, old = d.txs.find((q) => q.id === cbId);
        if (!rec.cashback) { delete sa.cashback; if (old && !old.deleted) softDelete(old); } }
      d.settings.lastAcct = a.id;
      if (rec.merchant && rec.branch && rec.loc) { const all = (d.settings.merchantInfo = d.settings.merchantInfo || {}), mi = (all[rec.merchant] = all[rec.merchant] || { branches: {} }); mi.branches = mi.branches || {}; const bi = (mi.branches[rec.branch] = mi.branches[rec.branch] || {}); if (!bi.loc) bi.loc = rec.loc; }   /* a new branch remembers where it is */
    });
    // say so when this entry pushed a budget past the warning line (once per budget per month)
    try { const fresh = newAlertsSince(alertsBefore, budgetAlerts(get(), rec.date.slice(0, 7))); if (fresh.length && rec.kind === 'expense') setTimeout(() => toast(fresh[0].text, { ms: 7000 }), 900); } catch { /* alerts are a bonus */ }
    if (!existing && savedAs && !f.loc) captureLoc(get(), savedAs.id, rec.date);
    s.close();
    toast(rec.flag === 'review' ? 'Saved. It is in Review so you can confirm the category later.' : 'Saved', { undo: () => undoLast() });
    if (again) openEntry({ preset: { acct: a.id } });
  }

  arrange(); renderSeg(); renderMerch(); renderFreq(); renderAccts(); renderFx(); renderItems(); renderCounts(); renderWhen(); renderBtns(); renderSafety();
  if (existing) { refreshPred(); f.cat = existing.cat || ''; renderCats(); } else renderCats();
  renderTrip(); renderTags(); renderBranch(); renderCb(); renderShop(); renderGoal(); fillAddr(); renderLoc(); if (f.loc && !f.place) getAddr(); permState().then((st) => { (f.locUi || (f.locUi = { msg: '', edit: false })).perm = st; renderLoc(); });
  updateFxVal();
}

export function openCategoryPicker(kind, onPick) {
  const db = get();
  const groups = new Map();
  for (const c of db.categories) {
    if (c.deleted || !(c.kind === kind || c.kind === 'both')) continue;
    if (!groups.has(c.group)) groups.set(c.group, []);
    groups.get(c.group).push(c);
  }
  const s = sheet(`<input type="search" id="catq" class="search" placeholder="Search categories" autofocus>
    <div id="catlist"></div>
    <div class="newcat">${button({ label: '+ New category', kind: 'ghost', cls: 'wide', id: 'newcat-btn' })}</div>`, { title: 'All Categories' });
  const list = s.el.querySelector('#catlist');
  const draw = (q = '') => {
    q = q.toLowerCase();
    list.innerHTML = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([g, cs]) => {
      const m = cs.filter((c) => !q || c.name.toLowerCase().includes(q) || g.toLowerCase().includes(q));
      return m.length ? `<div class="catgroup"><h3><i class="ghd"${bgStyle(groupColor(g))}>${groupLetter(g)}</i><span class="ghname">${esc(g)}</span>${button({ html: '+', kind: 'plain', cls: 'grpplus', attr: { 'data-newg': g }, aria: `New category in ${g}` })}</h3><div class="chips cattiles">${m.sort((a, b) => a.name.localeCompare(b.name)).map((c) => `${button({ html: `<i${bgStyle(groupColor(g))}>${catIcon(c)}</i><span>${esc(c.name)}</span>`, kind: 'chip', cls: 'cattile', attr: { 'data-id': c.id } })}`).join('')}</div></div>` : '';
    }).join('') || '<p class="muted">Nothing matches.</p>';
  };
  draw();
  s.el.querySelector('#catq').addEventListener('input', (e) => draw(e.target.value));
  const made = (c) => { onPick(c.id); s.close(); };
  list.addEventListener('click', (e) => {
    const p = e.target.closest('[data-newg]'); if (p) { openCategoryForm({ kind, group: p.dataset.newg, onDone: made }); return; }   // the + beside a group starts a category already inside that group
    const b = e.target.closest('[data-id]'); if (b) { onPick(b.dataset.id); s.close(); } });
  s.el.querySelector('#newcat-btn').onclick = () => openCategoryForm({ kind, onDone: (c) => { onPick(c.id); s.close(); } });
}

// create or edit a category. Keywords make it predictable straight away: any entry whose name contains one is guessed into it.
export function openCategoryForm({ id = null, kind = 'expense', group = '', name = '', keywords = '', onDone } = {}) {
  const db = get();
  const c = id ? db.categories.find((x) => x.id === id) : null;
  const groups = [...new Set([...db.categories.filter((x) => !x.deleted && (x.kind === kind || x.kind === 'both')).map((x) => x.group), ...suggestedGroups(kind)])].sort();   /* your groups plus suggested ones to start a new group with one tap */
  const isInc = (c ? c.kind : kind) === 'income';
  const s = sheet(`<form id="catform">
    ${textField({ label: 'Group (the bigger heading)', name: 'g', value: c ? c.group : group, placeholder: isInc ? 'e.g. Employer, Side income' : 'e.g. Food &amp; Drinks, Health', attr: { 'required': true } })}
    <div class="chips pickchips" id="gchips" aria-label="Existing groups"></div>
    ${textField({ label: 'Category (the detail)', name: 'n', value: c ? c.name : name, placeholder: isInc ? 'e.g. Bonus, Freelance, Refund' : 'e.g. Gym, Vet, Gifts', attr: { required: true, autofocus: id ? undefined : true } })}
    <div class="chips pickchips" id="nchips" aria-label="Existing categories in this group"></div>
    <div class="field"><span>Picture</span>${button({ label: ``, kind: 'plain', cls: 'acctbtn icopick', id: 'icopick' })}<input type="hidden" name="ico" value="${esc(c && c.icon ? c.icon : '')}"></div>
    ${textField({ label: 'Words that should land here (optional)', name: 'k', value: c ? c.keywords || '' : keywords, placeholder: isInc ? 'e.g. bonus, 13th month' : 'e.g. gym, fitness, anytime', attr: { 'autocapitalize': 'off' } })}
    ${id ? '<div class="chips pickchips" id="kchips" aria-label="Words from your entries"></div>' : ''}
    <p class="hint">Separate words with commas. Next time a name contains one of them, this category is guessed. It also learns from every entry you put here.${id ? ' Tap a suggested word to add it.' : ''}</p>
    ${c ? `<div class="btnrow left">${button({ label: 'Merge into another category', kind: 'link', size: 'sm', attr: { 'data-merge': true } })}</div>` : ''}
    <div class="btnrow">${c ? button({ label: 'Delete', kind: 'danger-ghost', attr: { 'data-del': true } }) : ''}${button({ html: `${c ? 'Save' : 'Add and use'}`, kind: 'primary', submit: true })}</div></form>`,
  { title: c ? 'Edit category' : (isInc ? 'New income category' : 'New category') });
  // pick an existing group or category with one tap, or just type a new one
  { const fm = s.el.querySelector('#catform'), gi = fm.g, ni = fm.n, ki = fm.k, cats = get().categories.filter((x) => !x.deleted && (x.kind === kind || x.kind === 'both' || (c && x.kind === c.kind)) && x.group !== 'Adjustments');
    const chip = (t, a, on) => button({ label: t, kind: 'chip', on, attr: a });
    const drawG = () => { const q = gi.value.trim().toLowerCase(), mine = new Set(db.categories.filter((x) => !x.deleted && (x.kind === kind || x.kind === 'both')).map((x) => x.group)), list = groups.filter((g) => !q || g.toLowerCase().includes(q));
      fm.querySelector('#gchips').innerHTML = list.length ? list.map((g) => button({ label: mine.has(g) ? g : `+ ${g}`, kind: 'chip', on: g.toLowerCase() === q, cls: mine.has(g) ? '' : 'more', attr: { 'data-g': g } })).join('') + (list.some((g) => !mine.has(g)) ? '<small class="muted">Dashed groups are suggestions. They are created only when you add the category.</small>' : '') : (q ? `<small class="muted">New group “${esc(gi.value.trim())}” will be created.</small>` : ''); };
    const drawN = () => { const g = gi.value.trim().toLowerCase(), q = ni.value.trim().toLowerCase(), list = cats.filter((x) => x.group.toLowerCase() === g && (!q || x.name.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name)); const exact = cats.some((x) => x.group.toLowerCase() === g && x.name.toLowerCase() === q);
      const have = new Set(cats.filter((x) => x.group.toLowerCase() === g).map((x) => x.name.toLowerCase())), sug = g ? suggestedCats(c ? c.kind : kind, gi.value).filter((n) => !have.has(n.toLowerCase()) && (!q || n.toLowerCase().includes(q))) : [];
      fm.querySelector('#nchips').innerHTML = (g ? list.map((x) => chip(x.name, { 'data-n': x.name }, x.name.toLowerCase() === q)).join('') : '') + sug.map((n) => button({ label: `+ ${n}`, kind: 'chip', cls: 'more', attr: { 'data-n': n } })).join('') + (sug.length ? '<small class="muted">Dashed names are suggestions. Tap one to fill the box.</small>' : '') + (q && g && !exact ? `<small class="muted">New category “${esc(ni.value.trim())}” will be created.</small>` : ''); };
    const STOP = new Set('the and for with from shop store mart payment pay paid new one two buy bought ' .split(' '));
    const drawK = () => { const box = fm.querySelector('#kchips'); if (!box) return; const have = new Set(ki.value.toLowerCase().split(/[,\n]/).map((w) => w.trim()).filter(Boolean)), cnt = new Map();
      for (const t of get().txs) { if (t.deleted || t.cat !== c.id || !t.name) continue; for (const w of new Set(String(t.name).toLowerCase().match(/[a-z\u00c0-\u024f\u3040-\u30ff\u4e00-\u9fff]{3,}/g) || [])) if (!STOP.has(w) && !have.has(w)) cnt.set(w, (cnt.get(w) || 0) + 1); }
      const top = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
      box.innerHTML = top.length ? top.map(([w, n]) => chip(`${w} (${n})`, { 'data-k': w }, false)).join('') : '<small class="muted">No new words found in the entries of this category.</small>'; };
    gi.addEventListener('input', () => { drawG(); drawN(); }); ni.addEventListener('input', drawN); ki.addEventListener('input', drawK);
    fm.addEventListener('click', (e) => { const b = e.target.closest('[data-g],[data-n],[data-k]'); if (!b) return;
      if (b.dataset.g != null) { gi.value = b.dataset.g; drawG(); drawN(); ni.focus(); }
      else if (b.dataset.n != null) { ni.value = b.dataset.n; drawN(); }
      else { ki.value = [ki.value.trim().replace(/,\s*$/, ''), b.dataset.k].filter(Boolean).join(', '); drawK(); } });
    const icoBtn = fm.querySelector('#icopick'), icoIn = fm.ico;
    const drawI = () => { const k = icoIn.value || guessIcon(ni.value || (c && c.name) || '', gi.value || (c && c.group) || ''); icoBtn.innerHTML = `<i class="icoprev"${bgStyle(groupColor(gi.value || (c && c.group) || 'x'))}>${iconSvg(k)}</i> <span>${esc(ICONS[k][0])}${icoIn.value ? '' : ' (automatic)'}</span> ▾`; };
    icoBtn.onclick = () => openIconLibrary(icoIn.value, (k) => { icoIn.value = k; drawI(); });
    gi.addEventListener('input', drawI); ni.addEventListener('input', drawI);
    { const mb = fm.querySelector('[data-merge]'); if (mb) mb.onclick = async () => { s.close(); (await import('./catorg.js')).openMergeCat(c.id, c.kind === 'income' ? 'income' : 'expense'); }; }
    drawG(); drawN(); drawK(); drawI(); }
  s.el.querySelector('#catform').onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const g = fd.get('g').trim(), n = fd.get('n').trim(), k = fd.get('k').trim();
    let out;
    // naming it like another category in the same group merges the two: entries, items and budgets move over
    const twin = c && get().categories.find((q) => !q.deleted && q.id !== c.id && q.group === g && q.name.toLowerCase() === n.toLowerCase() && (q.kind === c.kind || q.kind === 'both' || c.kind === 'both'));
    if (twin) {
      const used = get().txs.filter((t) => !t.deleted && (t.cat === c.id || (t.items || []).some((i) => i.cat === c.id))).length;
      confirmDialog(`“${twin.name}” already exists in ${g}. Move ${used} ${used === 1 ? 'entry' : 'entries'} from “${c.name}” into it and remove “${c.name}”?`, 'Merge').then((yes) => {
        if (!yes) return;
        commit((d) => { for (const t of d.txs) { let ch = false; if (t.cat === c.id) { t.cat = twin.id; ch = true; } for (const i of t.items || []) if (i.cat === c.id) { i.cat = twin.id; ch = true; } if (ch) stamp(t); }
          for (const b of d.budgets) if (!b.deleted && b.cat === c.id) { b.cat = twin.id; stamp(b); }
          const t2 = d.categories.find((q) => q.id === twin.id), x = d.categories.find((q) => q.id === c.id); if (k) { t2.keywords = [t2.keywords, k].filter(Boolean).join(', '); stamp(t2); } softDelete(x); });
        s.close(); toast(`Merged into “${twin.name}”.`); if (onDone) onDone(twin);
      });
      return;
    }
    commit((d) => {
      if (c) {
        const x = d.categories.find((q) => q.id === c.id);
        if (x.group !== g) { for (const b of d.budgets) if (!b.deleted && b.group === x.group && !d.categories.some((o) => o !== x && !o.deleted && o.group === x.group)) { b.group = g; stamp(b); } }
        Object.assign(x, { group: g, name: n, keywords: k }); if (fd.get('ico')) x.icon = fd.get('ico'); else delete x.icon; stamp(x); out = x;
      } else {
        out = findOrAddCategory(d, g, n, kind);
        if (k) { out.keywords = [out.keywords, k].filter(Boolean).join(', '); stamp(out); }
        if (fd.get('ico')) { out.icon = fd.get('ico'); stamp(out); }
      }
    });
    s.close(); if (onDone) onDone(out);
  };
  const del = s.el.querySelector('[data-del]');
  if (del) del.onclick = async () => {
    const used = get().txs.filter((t) => !t.deleted && (t.cat === c.id || (t.items || []).some((i) => i.cat === c.id))).length;
    if (used && !(await confirmDialog(`${used} ${used === 1 ? 'entry uses' : 'entries use'} “${c.name}”. They keep the name, but you will not be able to pick it for new entries. Delete it?`, 'Delete', true))) return;
    commit((d) => { const x = d.categories.find((q) => q.id === c.id); softDelete(x); });
    s.close(); toast('Category removed. Old entries keep their label.'); if (onDone) onDone(null);
  };
}

// the picture library: tap a picture to use it for this category; Automatic goes back to the guessed one
export function openIconLibrary(current, onPick, o = {}) {
  /* o.group: show the solid group pictures first; o.own: let the person use an image of their own; o.auto: label of the automatic button; o.hint */
  const cell = (k, svg, label) => `${button({ html: `<i>${svg}</i><span>${esc(label)}</span>`, kind: 'plain', cls: `icocell ${k === current ? 'on' : ''}`, aria: label, attr: { 'data-ico': k } })}`;
  const s = sheet(`<div class="icolib"><p class="hint">${esc(o.hint || 'Pick a picture for this category. It is used everywhere the category is shown.')}</p>
    ${button({ label: o.auto || 'Automatic (guess from the name)', kind: 'ghost', cls: 'wide', attr: { 'data-ico': '' } })}
    ${o.own ? button({ label: 'Use My Own Image…', kind: 'ghost', cls: 'wide', attr: { 'data-own': true } }) + '<p class="hint">Your image stays on this device. Sukli does not include company logos, because they are trademarks.</p>' : ''}
    ${o.group ? `<h3>Group Pictures</h3><div class="icogrid">${GKEYS.map((k) => cell(k, gsvg(k), GICONS[k][0])).join('')}</div><h3>More Pictures</h3>` : ''}
    ${iconGroupsFull().map(([t, ks]) => `<h3 class="icogrp">${esc(t)}</h3><div class="icogrid">${ks.map((k) => cell(k, iconSvg(k), ICONS[k][0])).join('')}</div>`).join('')}</div>`, { title: o.title || 'Category Pictures', wide: true });
  s.el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-own]')) { const v = await pickOwnImage(); if (v) { s.close(); onPick(v); } return; }
    const b = e.target.closest('[data-ico]'); if (!b) return; s.close(); onPick(b.dataset.ico);
  });
}

// ---------- add many at once ----------
export function openBulk() {
  const db = get();
  const s = sheet(`<form id="bulk"><p class="hint">One entry per line: a name, then the amount. Start a line with + for money received.
Example:<br><code>bus 30<br>mcdo 358.5<br>+ refund 1200</code>The app guesses categories and puts anything it is unsure about in Review.</p>
    ${selectField({ label: 'Account for all of them', id: 'b-acct', aria: null, optionsHtml: acctOptions(db.settings.lastAcct) })}
    ${textField({ label: 'Date', id: 'b-date', type: 'date', value: nowStamp().slice(0, 10) })}
    ${areaField({ label: 'Lines', id: 'b-text', rows: 8, placeholder: 'bus 30\npandesal 45', attr: { autofocus: true } })}
    <p class="err" id="b-err" hidden></p>
    <div class="btnrow">${button({ label: 'Add all', kind: 'primary', submit: true })}</div></form>`, { title: 'Add Many at Once' });
  s.el.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const db2 = get();
    const aid = s.el.querySelector('#b-acct').value, a = db2.accounts.find((x) => x.id === aid);
    const day = s.el.querySelector('#b-date').value || nowStamp().slice(0, 10);
    const lines = s.el.querySelector('#b-text').value.split('\n').map((l) => l.trim()).filter(Boolean);
    const out = [], bad = [];
    for (const l of lines) {
      const income = l.startsWith('+');
      const m = l.replace(/^\+\s*/, '').match(/^(.*?)[\s:]*[₱¥$]?\s*(-?[\d,]+(?:\.\d+)?)\s*$/);
      if (!m || !m[1].trim() || !(num(m[2]) > 0)) { bad.push(l); continue; }
      out.push({ name: m[1].trim(), amount: Math.abs(num(m[2])), kind: income ? 'income' : 'expense' });
    }
    const err = s.el.querySelector('#b-err');
    if (!out.length) { err.textContent = 'No valid lines found. Each line needs a name and an amount, like “bus 30”.'; err.hidden = false; return; }
    const fx = a.cur === BASE ? 1 : (rateFor(db2, a.cur) || 1);
    let flagged = 0;
    commit((d) => {
      out.forEach((o, i) => {
        const m = modelFor(o.kind);
        const p = predict(m, o.name, o.amount, { acct: aid, cur: a.cur, hour: 12 });
        const lk = lookup(m, o.name);
        let cat = p.cats[0] && p.cats[0].id, flag = null;
        if (!cat) { cat = findOrAddCategory(d, 'Others', 'Uncategorized', o.kind).id; flag = 'review'; }
        else if (p.conf < 0.6) flag = 'review';
        if (flag) flagged++;
        d.txs.push(stamp({ id: uid(), kind: o.kind, date: `${day} 12:${String(i % 60).padStart(2, '0')}:00`, name: o.name, amount: o.amount,
          cur: a.cur, fx, cat, acct: aid, notes: '', items: [], flag, pred: { cat, conf: p.conf } }));
      });
      d.settings.lastAcct = aid;
    });
    s.close();
    toast(`Added ${out.length} ${out.length === 1 ? 'entry' : 'entries'}${bad.length ? `, skipped ${bad.length} unreadable ${bad.length === 1 ? 'line' : 'lines'}` : ''}${flagged ? `. ${flagged} to confirm in Review.` : '.'}`);
  };
}
