// The five screens: Home, Ledger, Review, Accounts, Reports, and Settings.
import { cbInfo, cbIncomeOf } from './cashback.js';
import { cbStatusText } from './cashbackui.js';
import { itemSummary, itemCountText } from './itemsummary.js';
import { addCfg, startKind, KIND_META, START_CHOICES } from './addset.js';
import { sum } from './basics.js';
import { PIES } from './pieview.js';
import { button, textField, selectField, seg, areaSwitch, areaLabels, areaTitle, card as uiCard } from './components.js';
import { catIcon } from './caticons.js';
import { softDelete, appMode, reimbKeep, money } from './core.js';
import { safetyCfg, balanceTrail, netWorth, cashFlowSeries, netWorthSeries, inInvest } from './finance.js';
import {
  partsBetween, daysInMonth, get, commit, commitQuiet, stamp, uid, fmt, BASE, HOME, homeFx, homeRate, CUR, balances, sortedTxs, accountMap, catMap, monthStats, monthsPresent,
  compact, monthLabel, shiftMonth, thisMonth, dayLabel, rateFor, reviewCount, groupColor, groupLetter, adjustmentCategory, nowStamp,
  replaceAll, emptyDb, live, monthParts, priv, flush, factorFor,
} from './core.js';
import { pace, trend, totals, baselineMonths, groupTrend } from './insights.js';
import { worthInsights, noteShown, dismiss } from './worth.js';
import { cfg as glanceCfg, TOPICS as GLANCE_TOPICS, KIND_LABEL as GLANCE_KINDS, showGlance } from './glance.js';
import { bellBtn } from './notify.js';
import { importBluecoins, previewImport, exportCSV, SPENDABLE_TYPES } from './importer.js';
import { exportSukliCSV } from './sukliCsv.js';
import { predict } from './predict.js';
import { modelFor, openEntry, openBulk, openCategoryForm } from './entry.js';
import { syncNow, status as syncStatus } from './drive.js';
import { REMOVED_UI } from './features.js';
import { fxBlockHtml, openConverter, rateTxt } from './fxview.js';
import { tipBtn } from './interest.js';
import { parseTags, hasTag, tagCounts } from './tags.js';
import { feedbackCfg, testBuzz, iosVersion } from './feedback.js';
import './glossary.js';
import { helpBtn } from './tabhelp.js';
import { merchantsSection } from './merchantset.js';
import { picturesSection } from './picsettings.js';
import { undoSection } from './undoui.js';
import { errlogSection } from './errlogui.js';
import { locSection } from './loc.js';
import { splitGroups, splitExtra, openSplit, deleteWithMates, withMates } from './splitbill.js';
import { mixGroups } from './mixgroups.js';
import { mixExtra, openMixed } from './mixeddeposit.js';
import { openEntryView } from './entryview.js';
import { tradeLine } from './tradefacts.js';
import { latestTripCard, usualCard, awayCheck } from './trips.js';
import { unusualCard } from './unusual.js';
import { yearlyCard, yearlySection } from './yearly.js';
import { quickCard } from './quick.js';
import { openBulkEdit } from './bulkedit.js';
import { cloudSync, cloudStatus, signIn, signUp, signOut, signedIn, session, lastOk, SETUP_SQL, signInWithGoogle, configured } from './cloud.js';
import { applyHide, look, setLook, ACCENTS, SIZES, DESIGNS, FONTS, setLookMode } from './appearance.js';
export { setLookMode };
import { lossCard } from './loans.js';
import { reimbCard } from './reimburse.js';
import { typeNames, accounts, openAccount, reminderBanner, openInterestDetail } from './accpage.js';
import { goalBanner, savingsCard } from './savings.js';
import { outlookCard } from './views.js';
import { openCurrencyPicker } from './curpicker.js';
import { backupSection } from './backup.js';
import { saveBackupFile } from './backupfolder.js';
import { fetchRates, ratesStatus, RATE_CREDIT, hasLive } from './rates.js';
import { liveRate, curName, rateFor as rateFor2 } from './core.js';
export { accounts };
import { esc, ic, ACT, sheet, toast, confirmDialog, promptDialog, download, fileStamp } from './ui.js';
import { nameRules, similarPairs, learnSame, learnApart, learnRelated, forget } from './merchants.js';
import { compareCard } from './compare.js';
import { safeToSpend } from './safe.js';
import './inputlog.js';
import { budgetBanner } from './budgetsetup.js';
// the regular budget notice folds away like Quick Glance, so it can be hidden when it is not wanted; the bell still lists every open alert
const budgetBlock = (db) => { const b = budgetBanner(db); return b ? coll('h-budget', 'Budget alert', b, '', true) : ''; };
import { versionText } from './version.js';
import { monthSpendButton } from './monthspend.js';
import { rollingSummary, rollingAvg, dailySpend, dailyAverages, today as todayStr } from './rolling.js';
import './namemap.js';

import { bgStyle, leftStyle, pcStyle, selStyle } from './dyn.js';
export const ui = { month: thisMonth(), tag: '', q: '', filter: 'all', acct: '', from: '', to: '', cat: '', daysOff: new Set(), limit: 120, hideEarn: (() => { try { return localStorage.getItem('sukli-hideearn') === '1'; } catch { return false; } })(), hideMoves: (() => { try { return localStorage.getItem('sukli-hidemoves') === '1'; } catch { return false; } })(), selecting: false, sel: new Set(), by: 'group', collapsed: (() => { try { return JSON.parse(localStorage.getItem('sukli-coll') || '{}'); } catch { return {}; } })() };

// collapsible section: tap the heading to fold it away (remembered on this device)
export function coll(id, title, body, extra = '', lite = false) {   // lite: a plain collapsible heading inside a card, not a card of its own
  const closed = !!ui.collapsed[id];
  return `<section data-sec="${id}" class="coll ${lite ? 'collite' : 'ui-card'} ${closed ? 'closed' : ''}"><div class="collrow">${button({ html: `<h2>${title}</h2>${ic('down', 'chev')}`, kind: 'plain', cls: 'collhead', act: 'coll', attr: { 'data-id': id, 'aria-expanded': !closed } })}${extra}</div><div class="collbody" ${closed ? 'hidden' : ''}>${body}</div></section>`;
}
// opening or closing a card only flips that card in place; redrawing the whole screen made the pie charts beside it flicker
ACT.coll = (el) => {
  const id = el.dataset.id, closed = !ui.collapsed[id]; ui.collapsed[id] = closed;
  try { localStorage.setItem('sukli-coll', JSON.stringify(ui.collapsed)); } catch { /* blocked */ }
  const sec = el.closest('.coll'), body = sec && sec.querySelector(':scope > .collbody');
  if (!sec || !body) { window.dispatchEvent(new Event('sukli-render')); return; }
  sec.classList.toggle('closed', closed); el.setAttribute('aria-expanded', String(!closed)); body.hidden = closed;
};

export { money };
const showHome = () => get().settings.showHome !== false;
// small "≈ ₱…" line for money in another currency, using the rate stored on the entry
export const eq = (amount, cur, fx, date) => (showHome() && cur !== HOME && fx > 0 ? `≈ ${money(amount * fx / homeRate(get(), date || nowStamp()))}` : '');

// an app left open overnight (or over a month end) follows the calendar: the month on screen moves on if it was the current one
let seenMonth = thisMonth();
export function syncMonth() { const m = thisMonth(); if (m !== seenMonth) { if (ui.month === seenMonth) ui.month = m; seenMonth = m; } }
try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { const was = seenMonth; syncMonth(); if (was !== seenMonth) window.dispatchEvent(new Event('sukli-render')); } }); } catch { /* no document */ }
// Theme 1: the month is one rounded card with an arrow at the right; it opens a small year + month picker. Legacy Theme keeps the left / right buttons.
const MS = { year: 0, open: false }, MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The picker's open / closed state and its year live here, not in the page. A redraw of the screen (rates arriving, a sync, a heavy card finishing) used to rebuild the header and silently reset it; now every redraw reads this state, and the handlers only change it and then sync the DOM from it.
function monthPanel() {
  const yr = MS.year || +ui.month.slice(0, 4), now = thisMonth(), nowY = +now.slice(0, 4);
  return `<div class="msyear">${button({ html: `${ic('left')}`, kind: 'plain', cls: 'iconbtn', act: 'msyear', aria: 'Previous year', attr: { 'data-d': '-1' } })}<b>${yr}</b>${button({ html: `${ic('right')}`, kind: 'plain', cls: 'iconbtn', act: 'msyear', aria: 'Next year', attr: { 'data-d': '1', ...(yr >= nowY ? { disabled: '' } : {}) } })}</div>
    <div class="msgrid" role="group" aria-label="Month">${MONTHS.map((n, i) => { const m = `${yr}-${String(i + 1).padStart(2, '0')}`; return button({ label: n, kind: 'plain', cls: `msm ${m === ui.month ? 'on' : ''}`, act: 'mspick', pressed: m === ui.month, attr: { 'data-m': m, ...(m > now ? { disabled: '' } : {}) } }); }).join('')}</div>`;
}
// The picker is a panel in the normal page flow, right under the header (not a floating dropdown): nothing is positioned over other content, there is no "tap outside" detection to misfire on a phone, and the arrow that opened it closes it. State (open, year) lives here; every redraw reads it.
function msSync() {
  const b = document.querySelector('.mscard'), pn = document.getElementById('mspanel'); if (!b || !pn) return;
  b.setAttribute('aria-expanded', String(MS.open)); pn.hidden = !MS.open;
  if (!MS.open) return;
  const yr = MS.year || +ui.month.slice(0, 4), now = thisMonth(), nowY = +now.slice(0, 4), yb = pn.querySelector('.msyear b');
  if (!yb) { pn.innerHTML = monthPanel(); return; }
  yb.textContent = String(yr);
  const nx = pn.querySelector('.msyear [data-d="1"]'); if (nx) nx.disabled = yr >= nowY;
  pn.querySelectorAll('.msm').forEach((x, i) => { const m = `${yr}-${String(i + 1).padStart(2, '0')}`; x.dataset.m = m; x.disabled = m > now; x.classList.toggle('on', m === ui.month); x.setAttribute('aria-pressed', String(m === ui.month)); });
}
ACT.msel = () => { MS.open = !MS.open; if (MS.open) MS.year = 0; msSync(); };
ACT.msyear = (el) => { const yr = (MS.year || +ui.month.slice(0, 4)) + (+el.dataset.d); if (yr > +thisMonth().slice(0, 4)) return; MS.year = yr; msSync(); };
ACT.mspick = (el) => { if (el.dataset.m > thisMonth()) return; ui.month = el.dataset.m; ui.limit = 120; MS.year = 0; MS.open = false; window.dispatchEvent(new Event('sukli-render')); };
try { document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && MS.open) { MS.open = false; msSync(); } }); } catch { /* no document */ }
// the standard month selector (the card with the month name and the panel that opens under it), shared by the Calendar and the Investments calendar
export function monthSelect() {
  syncMonth();
  const label = esc(monthLabel(ui.month));
  return `<div class="monthsel">${button({ html: `<h1>${label.replace(/^([A-Za-z]{3})[a-z]*/, '$1')}</h1>${ic('down', 'chev')}`, kind: 'plain', cls: 'mscard', act: 'msel', aria: 'Choose month', attr: { 'aria-expanded': String(MS.open), 'aria-controls': 'mspanel' } })}<div class="mspanel" id="mspanel" role="group" aria-label="Choose month" ${MS.open ? '' : 'hidden'}>${MS.open ? monthPanel() : ''}</div></div>`;
}
export function monthNav(title, o = {}) {
  syncMonth();
  const isNow = ui.month === thisMonth(), label = esc(title || monthLabel(ui.month));
  if (look().design !== 'legacy') return `<header class="top t1top two"><div class="hl">${burger()}${o.label ? areaTitle('home') : ''}</div><div class="hact hhelp">${helpBtn()}</div>
    <div class="hrow"><div class="hact hbar">${o.bell && get() ? bellBtn(get()) : ''}${o.eye === false ? '' : eyeBtn()}<div class="monthsel">${button({ html: `<h1>${title ? label : label.replace(/^([A-Za-z]{3})[a-z]*/, '$1')}</h1>${ic('down', 'chev')}`, kind: 'plain', cls: 'mscard', act: 'msel', aria: 'Choose month', attr: { 'aria-expanded': String(MS.open), 'aria-controls': 'mspanel' } })}</div></div></div></header>
    <div class="mspanel" id="mspanel" role="group" aria-label="Choose month" ${MS.open ? '' : 'hidden'}>${MS.open ? monthPanel() : ''}</div>`;
  return `<header class="top"><div class="hl">${burger()}<div class="monthbox">${button({ html: `${ic('left')}`, kind: 'plain', cls: 'iconbtn', act: 'month', aria: 'Previous month', attr: { 'data-d': '-1' } })}
    <h1>${label}</h1>
    ${button({ kind: 'icon', icon: 'right', label: 'Next month', act: 'month', attr: { 'data-d': '1' }, disabled: !!isNow })}</div></div>
    <div class="hact">${o.bell && get() ? bellBtn(get()) : ''}${helpBtn()}${eyeBtn()}</div></header>`;
}
const burger = () => { const n = reviewCount(get()); return `${button({ html: `${ic('menu')}${n ? '<em class="dot" aria-label="items to check"></em>' : ''}`, kind: 'plain', cls: 'iconbtn burger', act: 'menu', aria: 'Open menu' })}`; };
export const hdr = (title, right = '', o = {}) => o.bar
  ? `<header class="top t1top two"><div class="hl">${burger()}${areaTitle('invest')}</div><div class="hact hhelp">${helpBtn()}</div><div class="hrow"><div class="hact hbar">${eyeBtn()}${right}</div></div></header>`
  : o.below
  ? `<header class="top"><div class="hl">${burger()}<h1>${esc(title)}</h1></div><div class="hact">${helpBtn()}${o.beside || ''}${eyeBtn()}</div></header><div class="btnrow actrow">${right}</div>`
  : `<header class="top"><div class="hl">${burger()}<h1>${esc(title)}</h1></div><div class="hact">${right}${helpBtn()}${eyeBtn()}</div></header>`;
// Theme 1: a left arrow replaces the burger on pages you open from somewhere else (Review, Outlook, Analytics); Legacy keeps the normal header
export const backHdr = (title, right = '') => look().design === 'legacy' ? hdr(title, right) : `<header class="top"><div class="hl">${button({ html: ic('left'), kind: 'plain', cls: 'iconbtn', act: 'nav-back', aria: 'Back' })}<h1>${esc(title)}</h1></div><div class="hact">${right}${helpBtn()}${eyeBtn()}</div></header>`;
const eyeBtn = () => `${button({ html: `${ic(priv.on ? 'eyeoff' : 'eye')}`, kind: 'plain', cls: 'iconbtn', act: 'eye', pressed: priv.on, aria: priv.on ? 'Show amounts' : 'Hide amounts' })}`;
ACT.eye = () => { priv.set(!priv.on); applyHide(); window.dispatchEvent(new Event('sukli-render')); };
ACT.month = (el) => {
  const next = shiftMonth(ui.month, +el.dataset.d);
  if (next > thisMonth()) return;
  ui.month = next; ui.limit = 120; window.dispatchEvent(new Event('sukli-render'));
};

export function strip(st) {
  const net = st.income - st.spent;
  return `<section class="strip" aria-label="Month totals">
    ${button({ kind: 'plain', act: 'flow', attr: { 'data-k': 'inflow' }, html: `<span>Cash inflow</span><b class="in">${fmt(st.income, HOME, { round: true })}</b>` })}
    ${button({ kind: 'plain', act: 'flow', attr: { 'data-k': 'outflow' }, html: `<span>Cash outflow</span><b>${fmt(st.spent, HOME, { round: true })}</b>` })}
    ${button({ kind: 'plain', act: 'flow', attr: { 'data-k': 'net' }, html: `<span>Net income</span><b class="${net < 0 ? 'neg' : ''}">${fmt(net, HOME, { round: true })}</b>` })}</section>`;
}

// MAIN HOME CARD (search "main-home-card" / mainHomeCard to find or change it).
// Theme 1 Home card: net income large on top; below it, Income (arrow down = money in) and Expense (arrow up = money out) side by side in one row, each with its amount underneath in the heading (H2) size.
// smooth line for the Home card: a spline through the points, a soft shadow, and a round marker on the last point. The line is stretched to the card; the marker is a separate round element so it never gets squashed.
let SKN = 0;
function spark(vals, label, tips, at) {
  const gid = `skg${++SKN}`;
  const W = 300, H = 64, pad = 8;
  if (!vals || vals.length < 2) return `<div class="sc-spark empty" role="img" aria-label="${esc(label)}: not enough days yet"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" class="sk-base"/></svg></div>`;
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || Math.max(1, Math.abs(hi) * .1);
  const pts = vals.map((v, i) => [i / (vals.length - 1) * W, pad + (1 - (v - lo) / span) * (H - 2 * pad)]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {   // Catmull-Rom to Bezier, y kept inside the box so the curve never overshoots
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, c = (v) => Math.max(pad / 2, Math.min(H - pad / 2, v));
    d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${c(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${c(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const end = pts[pts.length - 1], rest = at ?? pts.length - 1, mark = pts[rest], area = `${d}L${end[0].toFixed(1)},${H}L0,${H}Z`;
  // every point can be picked: its place on the line (in %) and the text for its tooltip
  const sel = JSON.stringify(pts.map((q, i) => [+(q[0] / W * 100).toFixed(2), +(q[1] / H * 100).toFixed(2), (tips && tips[i]) || '']));
  return `<div class="sc-spark" tabindex="0" role="slider" aria-label="${esc(label)}, drag to see each point" aria-valuemin="0" aria-valuemax="${pts.length - 1}" aria-valuenow="${rest}" aria-valuetext="${esc((tips && tips[rest]) || '')}" data-home="${rest}" data-pts='${esc(sel)}'><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="stop-gink" stop-opacity=".28"/><stop offset=".55" class="stop-gink" stop-opacity=".1"/><stop offset="1" class="stop-gink" stop-opacity="0"/></linearGradient></defs><path d="${area}" class="sk-area" fill="url(#${gid})"/><path d="${d}" class="sk-line"/></svg><i class="sk-dot"style="left:${(mark[0] / W * 100).toFixed(2)}%;top:${(mark[1] / H * 100).toFixed(2)}%"></i><span class="sk-tip" role="status" hidden></span></div>`;
}
const FACE = { worth: false };   // Net income is showing every time the app opens; the flip is remembered only until it is closed
export function mainHomeCard(st, db) {
  const net = st.income - st.spent, m = (v) => fmt(v, HOME, { round: true }), nw = db ? netWorth(db) : { net: 0, assets: 0, debts: 0 };
  const flow = db ? cashFlowSeries(db, ui.month) : [], worth = db ? netWorthSeries(db, ui.month) : [];
  const dlab = (ds) => new Date(ds.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const flowTips = flow.map((v, i) => `${dlab(`${ui.month}-${String(i + 1).padStart(2, '0')}`)} · ${m(v)}`), worthTips = worth.map((v, i) => `${dlab((worth.dates || [])[i] || `${ui.month}-01`)} · ${m(v)}`);
  const H = db ? benchHistory(db, ui.month) : { inc: [], exp: [], net: [] }, S = db ? benchStock(db) : { assets: [], liabs: [] };
  const arr = (up, cls) => `<i class="sc-arr ${cls}" aria-hidden="true">${diag(up)}</i>`;
  const sym = fmt(0, HOME, { round: true }).replace(/[\d.,\s\u2212-]/g, ''), mk = (v) => (priv.on || Math.abs(v) < 1e6 ? m(v) : `${v < 0 ? '\u2212' : ''}${sym}${(Math.abs(v) / 1e6).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}M`);   // a figure of a million or more is shortened in the small rows (₱1.15M) so its comparison fits beside it
  const vl = (v, tag) => `<span class="sc-vl"><b class="sc-val" title="${m(v)}">${mk(v)}</b>${tag ? '<i class="sc-sep" aria-hidden="true">·</i>' + tag : ''}</span>`;   // the figure and its comparison on one line: ₱12,345 · 5%
  const cell = (k, up, label, v, cls, tag) => button({ html: `<span class="sc-lab">${arr(up, cls)}${label}</span>${vl(v, tag)}`, kind: 'plain', cls: 'sc-row', act: 'flow', attr: { 'data-k': k } });
  const plain = (up, label, v, cls, tag) => `<div class="sc-row"><span class="sc-lab">${arr(up, cls)}${label}</span>${vl(v, tag)}</div>`;
  const w = FACE.worth;
  const swap = (to, label) => button({ html: `<span class="sc-swaplab">${to}</span><i aria-hidden="true">⇄</i>`, kind: 'plain', cls: 'sc-swap', act: 'sumflip', aria: label });
  // the whole card is the turning unit: each face carries its own gradient, corners and shadow, so the card flips like a credit card
  return `<section class="strip sumcard main-home-card ${w ? 'flipped' : ''}" data-id="main-home-card" aria-label="Month totals">
    <div class="sc-inner">
      <div class="sc-face sc-front" ${w ? 'inert aria-hidden="true"' : ''}>${button({ html: `<span>Net income</span><b class="${net < 0 ? 'neg' : ''}">${m(net)}</b>`, kind: 'plain', cls: 'sc-net', act: 'flow', attr: { 'data-k': 'net' } })}${bmChip(db ? benchList(H.net, net, false, 'Net income') : null, true)}
        ${spark(flow, 'Cash flow this month', flowTips)}<div class="sc-rows">${cell('inflow', false, 'Income', st.income, 'dn', bmChip(db ? benchList(H.inc, st.income, false, 'Income') : null))}${cell('outflow', true, 'Expenses', st.spent, 'up', bmChip(db ? benchList(H.exp, st.spent, true, 'Expenses') : null))}</div>${swap('Net worth', 'Show net worth')}</div>
      <div class="sc-face sc-back" ${w ? '' : 'inert aria-hidden="true"'}><div class="sc-net"><span>Net worth</span><b class="${nw.net < 0 ? 'neg' : ''}">${m(nw.net)}</b></div>${bmChip(db ? benchList(S.net, nw.net, false, 'Net worth') : null, true)}
        ${spark(worth, 'Net worth over the last six months', worthTips)}<div class="sc-rows">${plain(true, 'Assets', nw.assets, 'dn', bmChip(db ? benchList(S.assets, nw.assets, false, 'Assets') : null))}${plain(false, 'Liabilities', nw.debts, 'up', bmChip(db ? benchList(S.liabs, nw.debts, true, 'Liabilities') : null))}</div>${swap('Net income', 'Show net income')}</div>
    </div></section>`;
}
// ---- the card's graph is touchable (v16): point, hover or drag along the line; the dot follows and a small tag above it tells that day's figure ----
const SPK = { timer: 0 };
function spkShow(sp, i) {
  let pts; try { pts = sp._pts || (sp._pts = JSON.parse(sp.dataset.pts)); } catch { return; }
  const last = pts.length - 1, k = i == null ? +(sp.dataset.home ?? last) : Math.max(0, Math.min(last, i)), q = pts[k], dot = sp.querySelector('.sk-dot'), tip = sp.querySelector('.sk-tip'); if (!dot || !tip) return;
  dot.style.left = q[0] + '%'; dot.style.top = q[1] + '%'; dot.classList.toggle('held', i != null);
  sp.setAttribute('aria-valuenow', String(k)); sp.setAttribute('aria-valuetext', q[2]);
  if (i == null) { tip.hidden = true; sp.dataset.k = ''; return; }
  sp.dataset.k = String(k); tip.textContent = q[2]; tip.hidden = false;
  const w = sp.clientWidth, h = sp.clientHeight, x = q[0] / 100 * w, y = q[1] / 100 * h, tw = tip.offsetWidth, th = tip.offsetHeight, left = Math.max(0, Math.min(w - tw, x - tw / 2));
  tip.style.left = left + 'px'; tip.style.setProperty('--cx', Math.max(8, Math.min(tw - 8, x - left)) + 'px');
  const above = y - th - 10 >= -4;   // above the dot when there is room, otherwise just under it, always inside the graph box
  tip.classList.toggle('below', !above); tip.style.top = (above ? y - th - 10 : y + 12) + 'px';
}
const spkIndex = (sp, cx) => { let n; try { n = (sp._pts || (sp._pts = JSON.parse(sp.dataset.pts))).length; } catch { return 0; } const r = sp.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (cx - r.left) / (r.width || 1))) * (n - 1)); };
try {
  document.addEventListener('pointerdown', (e) => { const sp = e.target.closest && e.target.closest('.sc-spark'); if (!sp) return; clearTimeout(SPK.timer); try { sp.setPointerCapture(e.pointerId); } catch { /* fine */ } sp._drag = true; spkShow(sp, spkIndex(sp, e.clientX)); });
  document.addEventListener('pointermove', (e) => { const sp = e.target.closest && e.target.closest('.sc-spark'); if (!sp) return; if (e.pointerType === 'mouse' || sp._drag) spkShow(sp, spkIndex(sp, e.clientX)); });
  const end = (e) => { const sp = e.target.closest && e.target.closest('.sc-spark'); if (!sp) return; sp._drag = false; if (e.pointerType !== 'mouse') { clearTimeout(SPK.timer); SPK.timer = setTimeout(() => spkShow(sp, null), 2600); } };   // a finger lifts: the tag stays a moment, then the dot goes home
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('pointerout', (e) => { const sp = e.target.closest && e.target.closest('.sc-spark'); if (sp && e.pointerType === 'mouse' && !sp.contains(e.relatedTarget)) spkShow(sp, null); });
  document.addEventListener('keydown', (e) => { const sp = e.target.closest && e.target.closest('.sc-spark'); if (!sp) return; const cur = sp.dataset.k === '' || sp.dataset.k == null ? +sp.getAttribute('aria-valuenow') : +sp.dataset.k;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); spkShow(sp, cur + (e.key === 'ArrowRight' ? 1 : -1)); } else if (e.key === 'Escape' || e.key === 'Home' && false) spkShow(sp, null); });
  document.addEventListener('focusout', (e) => { const sp = e.target.closest && e.target.closest('.sc-spark'); if (sp) spkShow(sp, null); });
} catch { /* no document */ }
// flips the whole card in place (no redraw, so nothing jumps); the rotation is pure CSS
ACT.sumflip = (el) => {
  FACE.worth = !FACE.worth; const c = el.closest('.main-home-card'); if (!c) return;
  c.classList.toggle('flipped', FACE.worth);
  c.querySelector('.sc-front').toggleAttribute('inert', FACE.worth); c.querySelector('.sc-front').setAttribute('aria-hidden', String(FACE.worth));
  c.querySelector('.sc-back').toggleAttribute('inert', !FACE.worth); c.querySelector('.sc-back').setAttribute('aria-hidden', String(!FACE.worth));
};
// The Investments card: the same card as Home's (same markup, type, height, touchable graph), in its own indigo colours.
// rows = [[label, text]], chip = {up, txt, name} or null. series = [{d, v}] already in the Investments currency, tips = one text per point.
export function investCard({ label, value, eq, series, tips, chip, rows, id = 'inv-card', aria = 'Investments market value', act = 'inv-graph', graphAria = 'Open the graph of your market value over time', sparkLabel = 'Market value over time', cls = '', pc = '', kicker = '', eqAct = '', chipAct = '' }) {
  const vals = series.map((p) => p.v), head = `<span>${esc(label)}</span><b>${esc(value)}</b>`;
  return `<section class="strip sumcard main-home-card inv-card${cls ? ' ' + cls : ''}" data-id="${id}" aria-label="${esc(aria)}"${pc ? `${pcStyle(pc)}` : ''}><div class="sc-inner"><div class="sc-face sc-front">
    ${kicker ? `<div class="sc-kick">${kicker}</div>` : ''}${act ? button({ html: head, kind: 'plain', cls: 'sc-net', act, aria: graphAria }) : `<div class="sc-net static">${head}</div>`}${chip ? (() => { const cc = `bm-chip ${chip.flat ? 'flat' : chip.up ? 'good' : 'bad'}${chip.cls ? ' ' + chip.cls : ''}`, ci = `${chip.flat ? '' : diag(chip.up, 'bm-dg')}<b>${esc(chip.txt)}</b><span>${esc(chip.name)}</span>`; return chipAct ? button({ html: ci, kind: 'plain', cls: cc, act: chipAct, aria: `${chip.txt} ${chip.name}. Open the graph` }) : `<span class="${cc}">${ci}</span>`; })() : '<span class="bm-chip inv-nochip" aria-hidden="true"></span>'}
    ${spark(vals, sparkLabel, tips)}<div class="sc-rows">${rows.map(([l, v, tag, tone, go, goAttr]) => { const inner = `<span class="sc-lab">${esc(l)}${go ? '<i class="sc-go" aria-hidden="true">›</i>' : ''}</span><span class="sc-vl"><b class="sc-val${tone ? ' ' + tone : ''}">${esc(v)}</b>${tag ? `<i class="sc-sep" aria-hidden="true">·</i><span class="bm-mini share">${esc(tag)}</span>` : ''}</span>`; return go ? button({ html: inner, kind: 'plain', cls: 'sc-row sc-rowgo', act: go, attr: goAttr, aria: `${l}: ${v}. Open the breakdown` }) : `<div class="sc-row">${inner}</div>`; }).join('')}</div>
    ${eq ? (eqAct ? button({ html: esc(eq), kind: 'plain', cls: 'sc-swap sc-eq', act: eqAct, aria: `${eq}. Change the currency shown` }) : `<span class="sc-swap sc-eq">${esc(eq)}</span>`) : ''}</div></div></section>`;
}
export const summaryCard = mainHomeCard;

export function spendable(db) {
  const bal = balances(db);
  const by = new Map(); let total = 0, missing = [];
  for (const a of db.accounts) {
    if (a.deleted || a.archived || !a.include) continue;
    const v = bal.get(a.id) || 0;
    by.set(a.cur, (by.get(a.cur) || 0) + v);
  }
  for (const [cur, v] of by) { const r = homeFx(db, cur); if (r > 0) total += v * r; else if (Math.abs(v) > 0.005) missing.push(cur); }
  return { by, total, missing };
}

// fee entries that belong to a trade (older trades booked the fee as its own expense): child id -> parent trade
let _kidsKey = null, _kids = new Map(), _kidsOf = new Map();
export function tradeKids(db) {
  const key = db.txs.length + ':' + db.txs.reduce((m, t) => Math.max(m, t.updatedAt || 0), 0);
  if (key === _kidsKey) return { parentOf: _kids, kidsOf: _kidsOf };
  const by = new Map(db.txs.filter((t) => !t.deleted && t.trade).map((t) => [t.id, t])); _kids = new Map(); _kidsOf = new Map();
  for (const t of db.txs) if (!t.deleted && t.tradeOf && by.has(t.tradeOf)) { _kids.set(t.id, by.get(t.tradeOf)); if (!_kidsOf.has(t.tradeOf)) _kidsOf.set(t.tradeOf, []); _kidsOf.get(t.tradeOf).push(t); }
  _kidsKey = key; return { parentOf: _kids, kidsOf: _kidsOf };
}
// the small line under an entry: what it did to your records
const m2 = (n, cur = HOME) => fmt(n, cur, { dp2: true });   /* the Entries list shows asset changes with at most 2 decimals (display only) */
export function effectLine(t, accts) {
  const db = get(), { kidsOf, parentOf } = tradeKids(db);
  let feeTxt = '';
  if (t.kind === 'transfer' && t.fee > 0) feeTxt = ` · fee ${m2(t.fee, t.feeCur || t.cur)} recorded as an expense`;
  const kids = kidsOf.get(t.id) || []; for (const k of kids) feeTxt += ` · fee ${m2(k.amount, k.cur)} recorded as an expense`;
  if (t._eff) return t._eff;
  if (t._feeOf) return `Fee of “${esc(t._feeOf)}”, saved with it. Tap to open the whole entry`;
  if (parentOf.has(t.id)) return `Fee of “${esc(parentOf.get(t.id).name)}” recorded as an expense`;
  if (t.loanNet) return `Loan: borrowed ${m2(t.loanNet.principal, t.cur)}${t.loanNet.fees > 0 ? `, fees ${m2(t.loanNet.fees, t.cur)} deducted` : ''}, received ${m2(t.loanNet.net, t.cur)}`;
  if (t.trade) return `${tradeLine(db, t)}${feeTxt}`;
  if (t.debtPay) return `Debt payment: lowers what you owe, not counted as spending${feeTxt}`;
  if (t.debtBorrow) return 'Borrowed money: adds to what you owe, not counted as income';
  if (t.lent) return 'Money you lent: not counted as spending';
  if (t.lentBack) return 'Paid back to you: not counted as income';
  if (t.advance) return 'Advance paid for you: a temporary loan, not income';
  if (t.advSettle) return 'Advance settled: not counted as spending';
  if (t.kind === 'transfer' && t.internal) return 'Moved inside the platform, free, not counted as spending';
  if (t.kind === 'transfer') return `Moved between accounts, not counted as spending${feeTxt}`;
  if (t.earnDay) return t.earnOpen ? `⏳ Still adding up for ${t.earnDay} (platform clock): grows every hour. Tap for the hours` : `Earned hour by hour on ${t.earnDay} (platform clock). Tap for the hours`;
  if (t.earnAuto) return 'Automatic Earn subscription: moved between accounts, not counted as spending';
  if (t.invIncome) return 'Investment income recorded';
  if (t.autoDebt) return 'Interest on a debt, added automatically';
  if (t.auto && t.kind === 'income') return 'Interest posted automatically';
  if (t.cashbackOf) return 'Cashback from a purchase, counted as income';
  if (t.kind === 'expense' && t.cashback && typeof t.cashback === 'object') { const inc = cbIncomeOf(db, t), i = cbInfo(db, t, inc); if (inc || i.status !== 'credited') return `Expense recorded${shopBit(t)} · cashback ${m2(inc ? inc.amount : i.amount, t.cur)} ${cbStatusText(i)}`; }
  return t.kind === 'income' ? 'Income recorded' : `Expense recorded${shopBit(t)}`;
}
const shopBit = (t) => (t.kind === 'expense' && t.orig && t.orig.amt > 0 && t.orig.cur !== t.cur ? ` · shop price ${m2(t.orig.amt, t.orig.cur)}` : '');
// "balance after": what each affected account holds right after this entry, with an arrow and colour for up or down
function balLines(t, accts, trail) {
  if (!trail || t._feeOf) return '';
  const l = trail.get(t.id); if (!l) return '';
  return l.map((x) => { const a = accts.get(x.id), up = x.after > x.before + 0.00001, dn = x.after < x.before - 0.00001, cur = a ? a.cur : '';
    return `<small class="bal ${up ? 'up' : dn ? 'dn' : ''}"><i aria-hidden="true">${up ? '▲' : dn ? '▼' : '•'}</i><span class="sr">${up ? 'Up' : dn ? 'Down' : 'No change'}: </span><span class="bn">${esc(a ? a.name : '?')}</span> <span class="bv">${m2(x.before, cur)} → <b>${m2(x.after, cur)}</b></span></small>`; }).join('');
}
// an entry's tags as shown under it: the small #n pill beside the title and the "#trip #food" line (the same in the Entries list and in an account's history)
export function tagBits(t) {
  const tl = parseTags(t.labels); if (!tl.length) return { pill: '', line: '' };
  return { pill: `<em class="pill tagpill" title="${esc(tl.map((x) => '#' + x).join(' '))}" aria-label="${tl.length} tag${tl.length === 1 ? '' : 's'}: ${esc(tl.join(', '))}">#${tl.length > 1 ? tl.length : ''}</em>`, line: `<span class="rtags">${tl.map((x) => `#${esc(x)}`).join(' ')}</span>` };
}
// under an entry: what was bought, unless the title already says it
const itemLine = (t) => { const sm = itemSummary(t.items, { max: 2, limit: 36 }); return !sm || (t.autoName && t.name === itemSummary(t.items)) || t.name === itemSummary(t.items, { max: 2, limit: 36 }) ? itemCountText(t.items) : `${sm} (${itemCountText(t.items)})`; };
export function row(t, accts, cats, sel, trail) {
  const a = accts.get(t.acct), c = cats.get(t.cat), tr = t.kind === 'transfer';
  const group = tr ? 'Transfer' : (c ? c.group : 'Uncategorized');
  const title = t.name || (c ? c.name : 'Untitled');
  const sub0 = tr ? `${t.trade && t.trade.p2p ? 'P2P · ' : t.trade ? (t.trade.fills && t.trade.fills.length > 1 ? `Trade · ${t.trade.fills.length} fills · ` : 'Trade · ') : t.debtPay ? 'Pay debt · ' : t.debtBorrow ? 'Borrowed · ' : t.lent ? 'Lent · ' : t.lentBack ? 'Paid back · ' : t.advance ? 'Advance · ' : t.advSettle ? 'Advance settled · ' : 'Transfer · '}${esc(a ? a.name : '?')} → ${esc((accts.get(t.toAcct) || {}).name || '?')}`
    : `${esc(c ? c.name : 'No category')}${t.merchant ? ` · ${esc(t.merchant)}${t.branch ? ' ' + esc(t.branch) : ''}` : ''} · ${esc(a ? a.name : '')}${t.items && t.items.length ? ` · ${esc(itemLine(t))}` : ''}`;
  // the time of day leads the detail line, so a long line never cuts it off; 00:00 means no time was recorded
  const at = String(t.date).slice(11, 16), sub = t._sub || `${at && at !== '00:00' ? `<span class="rtime">${at} · </span>` : ''}${sub0}`;
  const tb = tagBits(t), tagPill = tb.pill, sub2 = tb.line ? `${sub} · ${tb.line}` : sub;
  const bb = tr ? accts.get(t.toAcct) : null, arr = tr && t.toAmount != null && bb && Math.abs(t.toAmount - t.amount) > 1e-9 && !t.trade ? `<small class="arrived">arrived ${fmt(t.toAmount, bb.cur, { cut2: true })}</small>` : '';
  const sold = t.trade && t.trade.prop && t.trade.side === 'sell';   // property: show the price received, not the value given up
  const signed = tr ? fmt(sold ? t.toAmount : t.amount, t.cur, { cut2: true }) : fmt(t.kind === 'income' ? t.amount : -t.amount, t.cur, { cut2: true });
  const base = !tr && eq(t.amount, t.cur, t.fx, t.date) ? `<small>${eq(t.amount, t.cur, t.fx, t.date)}</small>` : '';
  const on = sel && ui.sel.has(t.id);
  return `${button({ kind: 'plain', cls: `row txrow ${sel ? 'selrow' : ''} ${on ? 'picked' : ''}`, act: sel ? 'sel-toggle' : 'edit', attr: { 'data-id': t.id, ...(sel ? { role: 'checkbox', 'aria-checked': String(!!on) } : {}) }, html: `
    ${sel ? `<i class="selbox ${on ? 'on' : ''}">${on ? ic('check') : ''}</i>` : ''}
    <i class="badge"${bgStyle(tr ? 'var(--xfer)' : groupColor(group))}>${tr || !c ? groupLetter(group) : catIcon(c)}</i>
    <span class="rmain"><strong><span class="tt">${esc(title)}</span>${t.trade && t.trade.p2p ? `<em class="pill p2ptag ${t.trade.side}">${t.trade.side === 'buy' ? 'Buy' : 'Sell'}</em>` : ''}${t._tag || ''}${t.flag === 'review' ? '<em class="pill">Check</em>' : ''}${t.reimb ? `<em class="pill reimbpill ${t.reimb.st === 'paid' ? 'paid' : ''}">${t.reimb.st === 'paid' ? 'Reimbursed' : 'Reimbursable'}</em>` : ''}${tagPill}</strong><small>${sub2}</small><small class="eff">${effectLine(t, accts)}</small>${balLines(t, accts, trail)}</span>
    <span class="ramt ${t.kind}"><b>${t.kind === 'income' ? '+' : ''}${signed}</b>${base}${arr}</span>` })}`;
}
// a tapped entry opens to read only; Edit and Delete are separate buttons inside it
ACT['edit-now'] = (el) => { const t = get().txs.find((x) => x.id === el.dataset.id); if (t && mixGroups(get()).size && openMixed({ id: t.id })) return; if (t && t.splitId && openSplit(t.id)) return; openEntry({ id: el.dataset.id }); };
ACT.edit = (el) => { const t = get().txs.find((x) => x.id === el.dataset.id); if (t && t.auto && t.kind === 'income' && openInterestDetail(t)) return; if (!openEntryView(el.dataset.id)) ACT['edit-now'](el); };
ACT.add = async () => {
  // on the Investments tab the + button asks which account and what kind of entry
  if ((location.hash.replace(/^#\/?/, '').split('?')[0]) === 'invest') { const m = await import('./invest.js'); m.invEntryMenu(m.hereAccount()); return; }
  const db = get(), k = startKind(db);
  if (k) { openEntry(k === 'expense' ? {} : { preset: { kind: k } }); return; }
  // "Ask me every time": pick the type first, so the wrong window is never opened by accident
  const sh = sheet(`<p class="hint">What are you adding?</p><div class="askkind">${Object.entries(KIND_META).map(([v, m]) => button({ html: `<b>${m.label}</b><small>${m.hint}</small>`, kind: 'plain', cls: `askk ${m.cls}`, attr: { 'data-kind': v } })).join('')}</div>`, { title: 'Add an Entry' });
  sh.el.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { sh.close(); const v = b.dataset.kind; openEntry(v === 'expense' ? {} : { preset: { kind: v } }); }; });
};
ACT.bulk = () => openBulk();

// ---------------- Home ----------------
const R = (n) => fmt(n, HOME, { round: true });

const homeTitles = (h) => h.replace(/(<(?:button) class="collhead"[^>]*><h2>)([^<]*)(<\/h2>)/g, (m, a, t, c) => a + titleCase(t) + c).replace(/(<h3 class="subh">)([^<]*)/g, (m, a, t) => a + titleCase(t));
// the Home / Investments switch is for people who use Investments: they have an investment account, or the Investments tab is on their tab bar and they have started recording (a first-run Home stays short)
const showAreaSwitch = (db) => db.accounts.some((a) => !a.deleted && inInvest(a)) || (tabIds(db).includes('invest') && db.txs.some((t) => !t.deleted));
// Simple mode's whole Home: what was spent this month and the latest entries. Home card choices apply in Advanced.
// Simple Home: one spending card with shortcuts, the latest entries, the last 7 days as a line, and where this month's money went
let calmDay = 6;   // which of the 7 days is picked (6 = today)
const calmAct = (act, icon, label, attr) => button({ html: `${icon}<span>${label}</span>`, kind: 'plain', cls: 'calmact', act, attr });
ACT['calm-new'] = (el) => openEntry({ preset: { kind: el.dataset.k } });
ACT['calm-go'] = (el) => { location.hash = el.dataset.to; };
ACT['calm-day'] = (el) => { calmDay = +el.dataset.i; const sec = document.querySelector('.calmweek'); if (sec) sec.outerHTML = calmWeek(get()); };
// the same smooth, shaded line as the Advanced card, for the last 7 days; drag along it, or tap a day under it
function calmWeek(db) {
  const { dates, vals } = dailySpend(db, todayStr(), 7);
  const at = (d, o) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', o);
  const name = (d, i) => (i === 6 ? 'Today' : i === 5 ? 'Yesterday' : at(d, { weekday: 'long' }));
  const said = vals.map((v, i) => `${name(dates[i], i)}: ${priv.on ? 'hidden' : fmt(v, HOME)}`);
  return `<section class="calmweek" aria-label="Spending in the last 7 days"><div class="calmhead"><h3>${name(dates[calmDay], calmDay)}</h3><b>${money(vals[calmDay])}</b></div>
    ${spark(vals, 'Spending in the last 7 days', said, calmDay)}
    <div class="calmdays" role="group" aria-label="Choose a day">${dates.map((d, i) => button({ html: `<span>${at(d, { weekday: 'short' })}</span><small>${+d.slice(8)}</small>`, kind: 'plain', cls: i === calmDay ? 'on' : '', act: 'calm-day', pressed: i === calmDay, aria: said[i], attr: { 'data-i': i } })).join('')}</div></section>`;
}
function calmTop(db, spent) {
  const by = new Map();
  for (const q of partsBetween(db, `${ui.month}-01`, `${ui.month}-31`)) if (q.kind === 'expense') by.set(q.group, (by.get(q.group) || 0) + q.v);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4);
  return top.length && spent > 0 ? `<section aria-label="Top spending"><div class="calmhead"><h3>Top spending</h3></div><div class="calmcats">${top.map(([g, v]) => `<div class="calmcat"><span><i class="badge"${bgStyle(groupColor(g))}>${groupLetter(g)}</i>${esc(g)}</span><b>${Math.round(v / spent * 100)}%</b><small>${money(v)}</small></div>`).join('')}</div></section>` : '';
}
// how far into the month we are, for the month in progress only
function calmDays() {
  const day = +todayStr().slice(8), all = daysInMonth(ui.month), left = all - day;
  return `<div class="calmprog"><span>Day ${day} of ${all}</span><span>${left ? `${left} ${left === 1 ? 'day' : 'days'} left` : 'Last day'}</span><progress max="${all}" value="${day}" aria-label="Days of the month passed"></progress></div>`;
}
function calmHome(db) {
  const st = monthStats(db, ui.month), now = ui.month === thisMonth(), accts = accountMap(db), cats = catMap(db), recent = sortedTxs(db).filter((t) => t.date.startsWith(ui.month)).slice(0, 2);
  return `${monthNav(undefined, { bell: false, label: '', eye: false })}${reminderBanner(db)}
    <section class="calmcard" aria-label="This month"><div class="calmtop"><span>Spent this month</span>${eyeBtn()}</div><b class="calmamt">${money(st.spent)}</b><small>Income ${money(st.income)}</small>
      ${now ? calmDays() + calmWeek(db) : ''}
      <div class="calmacts">${calmAct('calm-new', ic('plus'), 'Expense', { 'data-k': 'expense' })}${calmAct('calm-new', diag(false), 'Income', { 'data-k': 'income' })}${calmAct('calm-go', ic('wallet'), 'Accounts', { 'data-to': '#/accounts' })}${calmAct('calm-go', ic('search'), 'Search', { 'data-to': '#/ledger' })}</div></section>
    ${recent.length ? `<div class="calmhead"><h3>Latest</h3><a href="#/ledger" class="calmall">View all</a></div><div class="rows calmrows">${recent.map((t) => row(t, accts, cats)).join('')}</div>`
    : '<p class="empty">Nothing spent yet. Tap Expense to write it down.</p>'}
    ${calmTop(db, st.spent)}`;
}
export function home(db) {
  if (appMode(db) === 'simple') return calmHome(db);
  const st = monthStats(db, ui.month);
  const lay = homeLayout(db);
  const off = lay.hidden;
  const mk = (id) => { const sec = HOME_SECTIONS.find((x) => x[0] === id); if (!sec) return ''; return sec[2] ? `<div class="defer" data-defer="${id}" aria-busy="true"></div>` : homeSection(id, { db }); };
  const body = lay.order.filter((id) => !off.includes(id)).map(mk).join(''), t1 = look().design !== 'legacy';
  const firstEntry = !db.txs.some((t) => !t.deleted) ? `<section class="nextstep"><b>Next step: write down your first spending.</b> ${tipBtn('firstentry')}</section>` : '';
  return `${monthNav(undefined, { bell: true, label: 'Home' })}
    ${firstEntry}${t1 ? mainHomeCard(st, db) : strip(st)}${homeTitles(weekBars(db) + body)}`;
}
// what was spent on each of the last 7 days: plain HTML (not SVG) so the day, the bar and the amount never overlap and the text stays readable.
// Horizontal or vertical is a device choice; the data and the numbers are the same in both.
const weekMode = () => { try { return localStorage.getItem('sukli-week') === 'h' ? 'h' : 'v'; } catch { return 'v'; } };
ACT['week-mode'] = (el) => {
  try { localStorage.setItem('sukli-week', el.dataset.v); } catch { /* blocked */ }
  const sec = document.querySelector('.week'); if (sec) sec.outerHTML = weekBars(get());
  if (el.closest('.seg')) { el.closest('.seg').querySelectorAll('button').forEach((b) => { const on = b.dataset.v === el.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }
};
// ---- The card's figures against your own history (v15.62, widened in v15.63): net income, income, expenses (earlier months), assets, liabilities (earlier month-ends) as average / median / best ----
const BENCH = [['avg', 'average'], ['median', 'median'], ['best', 'best month']];
const benchSel = () => { try { const v = localStorage.getItem('sukli-bench'); return BENCH.some((b) => b[0] === v) ? v : 'avg'; } catch { return 'avg'; } };
// diagonal arrows: up-right (above / money out / assets) and down-right (below / money in / liabilities)
const DG = { up: 'M7 17L17 7M9 7h8v8', down: 'M7 7l10 10M9 17h8V9' };
const diag = (up, cls = '') => `<svg class="dg ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${up ? DG.up : DG.down}"/></svg>`;
// one benchmark list for one figure. lowIsBest: expenses and liabilities, where a smaller number is the better result
function benchList(vals, v, lowIsBest, noun) {
  if (!vals || vals.length < 2) return null;
  const sorted = vals.slice().sort((x, y) => x - y), mid = sorted.length >> 1;
  const ref = { avg: vals.reduce((x, y) => x + y, 0) / vals.length, median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2, best: lowIsBest ? sorted[0] : sorted[sorted.length - 1] };
  return BENCH.map(([k, name]) => {
    const b = ref[k], d = v - b, pct = Math.abs(b) < 1 ? null : Math.abs(d / b) * 100, up = d >= 0, good = lowIsBest ? !up : up;
    const txt = priv.on ? '•••' : pct === null ? `${up ? '+' : '-'}${fmt(Math.abs(d), HOME, { round: true })}` : `${pct > 999 ? '>999' : Math.round(pct)}%`;   // hidden-amounts mode hides the size of the gap too; the arrow still says above or below
    return { k, up, good, txt, name, full: `${noun}: ${up ? 'above' : 'below'} your ${name} by ${txt}. ${good ? 'Better' : 'Worse'} than that benchmark.` };
  });
}
// earlier months: the month in progress is compared with earlier months over the same days only (1st to today's date), so a half month is not set against whole ones
function benchHistory(db, ym) {
  const first = db.txs.reduce((m, t) => (!t.deleted && t.date && t.date < m ? t.date : m), '9999').slice(0, 7), out = { inc: [], exp: [], net: [] };
  if (first === '9999') return out;
  const part = ym === thisMonth() ? String(new Date().getDate()).padStart(2, '0') : '';
  for (let k = shiftMonth(ym, -1); k >= first && out.net.length < 60; k = shiftMonth(k, -1)) {
    let inc = 0, exp = 0, n = 0;
    if (part) { const ps = partsBetween(db, `${k}-01`, `${k}-${part}`); n = ps.length; for (const q of ps) { if (q.kind === 'income') inc += q.v; else exp += q.v; } }
    else { const x = monthStats(db, k); n = x.count; inc = x.income; exp = x.spent; }
    if (n) { out.inc.push(inc); out.exp.push(exp); out.net.push(inc - exp); }
  }
  return out;
}
// assets and liabilities at the end of up to 12 earlier months (the card shows today's, so the months before this one)
function benchStock(db) {
  const out = { assets: [], liabs: [], net: [] }, first = db.txs.reduce((m, t) => (!t.deleted && t.date && t.date < m ? t.date : m), '9999').slice(0, 7), accts = live(db.accounts);
  if (first === '9999') return out;
  for (let k = shiftMonth(thisMonth(), -1), n = 0; k >= first && n < 12; k = shiftMonth(k, -1), n++) {
    const bal = balances(db, `${k}-${String(daysInMonth(k)).padStart(2, '0')} 23:59:59`); let as = 0, de = 0;
    for (const a of accts) { const base = (bal.get(a.id) || 0) * (homeFx(db, a.cur) || 0); if (base > 0) as += base; else if (base < 0) de += -base; }
    out.assets.push(as); out.liabs.push(de); out.net.push(as - de);
  }
  return out;
}
const bmInner = (x) => `${diag(x.up, 'bm-dg')}<b>${esc(x.txt)}</b>`;
const bmName = (x) => `<span>vs ${esc(x.name)}</span>`;
// the comparison on one figure: big = the pill under Net income (tap it to change the benchmark for the whole card), small = the tag under each figure
function bmChip(list, big) {
  if (!list) return '';
  const cur = Math.max(0, list.findIndex((x) => x.k === benchSel())), x = list[cur], data = { 'data-bm': '1', 'data-i': cur, 'data-list': JSON.stringify(list) };
  if (!big) return `<span class="bm-mini ${x.good ? 'good' : 'bad'}" data-bm="1" data-i="${cur}" data-list='${esc(JSON.stringify(list))}' title="${esc(x.full)}">${bmInner(x)}</span>`;
  return button({ html: `${bmInner(x)}${bmName(x)}`, kind: 'plain', cls: `bm-chip ${x.good ? 'good' : 'bad'}`, act: 'bench', aria: `${x.full} Tap to compare with ${list[(cur + 1) % list.length].name} instead.`, attr: data });
}
ACT.bench = (el) => {
  const card = el.closest('.main-home-card'); if (!card) return;
  let nextK; card.querySelectorAll('[data-bm]').forEach((c) => {
    let list; try { list = JSON.parse(c.dataset.list); } catch { return; }
    const i = (+c.dataset.i + 1) % list.length, x = list[i], nx = list[(i + 1) % list.length]; nextK = x.k; c.dataset.i = String(i);
    c.classList.toggle('good', x.good); c.classList.toggle('bad', !x.good);
    if (c.classList.contains('bm-chip')) { c.innerHTML = `${bmInner(x)}${bmName(x)}`; c.setAttribute('aria-label', `${x.full} Tap to compare with ${nx.name} instead.`); } else { c.innerHTML = bmInner(x); c.title = x.full; }
  });
  try { if (nextK) localStorage.setItem('sukli-bench', nextK); } catch { /* a convenience only */ }
};
// ---- Average per day: a second card tucked under Spent Each Day (v15.62) ----
const AVGS = [['d7', 'Last 7 Days', 'last 7 days'], ['d30', 'Last 30 Days', 'last 30 days'], ['all', 'Overall', 'since your first entry']];
const avgSel = () => { try { const v = localStorage.getItem('sukli-avg'); return AVGS.some((a) => a[0] === v) ? v : 'd7'; } catch { return 'd7'; } };
const AVG_SHORT = { d7: '7D', d30: '30D', all: 'All' };
function avgCard(db) {
  const av = dailyAverages(db, todayStr()); if (!av.days) return '';
  const vs = (k) => (k === 'all' || !av.all ? '' : (() => { const d = (av[k] - av.all) / av.all * 100; return Math.abs(d) < 1 ? 'About your overall average' : `${Math.round(Math.abs(d))}% ${d > 0 ? 'above' : 'below'} overall`; })());
  const data = {}; for (const [k, , per] of AVGS) { data[k] = { v: money(av[k]), sub: k === 'all' ? `per day, ${av.days} days (${per})` : `per day, ${per}`, vs: vs(k) }; }
  const sel = avgSel(), x = data[sel], idx = AVGS.findIndex((a) => a[0] === sel);
  // Theme 1's own switch (not the shared seg): a pill slides inside a rounded track; the label and the switch share one row
  const sw = t1seg({ options: AVGS.map(([v, l]) => ({ value: v, label: AVG_SHORT[v], aria: l })), value: sel, act: 'avgsel', aria: 'Average period' });
  return `<section class="avgcard ui-card" aria-label="Average spent per day" data-avg='${esc(JSON.stringify(data))}'>
    <div class="avghead"><h3 class="subh">Average Spent Per Day</h3>${sw}</div>
    <p class="avgval"><b>${x.v}</b> <small class="muted">${esc(x.sub)}</small><span class="avgvs muted">${esc(x.vs)}</span></p></section>${appMode(db) === 'simple' ? '' : `<nav class="t1chips" aria-label="More views"><a class="t1chip" href="#/outlook">${ic('spark')}<span>Outlook</span></a><a class="t1chip" href="#/analytics">${ic('chart')}<span>Analytics</span></a></nav>`}`;
}
ACT.avgsel = (el) => {
  const c = el.closest('.avgcard'); if (!c) return; let data; try { data = JSON.parse(c.dataset.avg); } catch { return; }
  const k = el.dataset.v, x = data[k]; if (!x) return;
  try { localStorage.setItem('sukli-avg', k); } catch { /* a convenience only */ }
  c.querySelector('.avgval b').textContent = x.v; c.querySelector('.avgval small').textContent = x.sub; c.querySelector('.avgvs').textContent = x.vs;
  const g = c.querySelector('.t1seg'); if (g) { const n = ['d7', 'd30', 'all'].indexOf(k); g.dataset.sel = String(n); g.style.setProperty('--sel', String(n)); }
  c.querySelectorAll('.t1s-slot').forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
};
function weekBars(db) {
  const { dates, vals } = dailySpend(db, todayStr(), 7), base = dayBaseline(db), cl = (i) => dayColor(vals[i], base), top = Math.max(...vals), total = vals.reduce((a, b) => a + b, 0), mode = weekMode();
  const day = (d, i) => (i === 6 ? 'Today' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }));
  const full = (d, i) => (i === 6 ? 'Today' : i === 5 ? 'Yesterday' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }));
  // a long amount is shortened (12.3k) so neighbouring labels never touch
  const amt = (v) => (v < 10 ? money(v) : compact(v));
  const av = dailyAverages(db, todayStr()), cell = (l, v, sub) => `<div class="wkacell"><small>${l}</small><b>${money(v)}</b>${sub ? `<small class="muted">${sub}</small>` : ''}</div>`;
  const avgs = av.days ? `<div class="wkavg" role="group" aria-label="Average spent per day">${cell('Last 7 days', av.d7, 'per day')}${cell('Last 30 days', av.d30, 'per day')}${cell('Overall', av.all, `per day · ${av.days} ${av.days === 1 ? 'day' : 'days'}`)}</div>` : '';
  let body;
  if (!total) body = '<p class="empty">Nothing yet.</p>';
  else if (mode === 'v') body = `<div class="wkv" role="img" aria-label="Spending for each of the last 7 days">${dates.map((d, i) => `<div class="wc ${i === 6 ? 'now' : ''}" data-tip="${esc(full(d, i) + ': ' + (vals[i] ? money(vals[i]) : 'nothing spent'))}"><span class="wa ${vals[i] ? '' : 'muted'}" ${cl(i) ? `style="color:${cl(i)}"` : ''}>${vals[i] ? esc(amt(vals[i])) : ''}</span><span class="wb"><i style="height:${vals[i] > 0 ? Math.max(3, Math.round(vals[i] / top * 100)) : 0}%${cl(i) ? (look().design === 'legacy' ? `;background:${cl(i)}` : `;--bc:${cl(i)}`) : ''}"></i></span><span class="wl">${esc(day(d, i))}</span></div>`).join('')}</div>`;
  else body = dates.map((d, i) => `<div class="wk ${i === 6 ? 'now' : ''}"><span class="wd">${esc(full(d, i))}</span><span class="wtrack"><i style="width:${vals[i] > 0 ? Math.max(2, Math.round(vals[i] / top * 100)) : 0}%${cl(i) ? `;background:${cl(i)}` : ''}"></i></span><b class="wv ${vals[i] ? '' : 'muted'}" ${cl(i) ? `style="color:${cl(i)}"` : ''}>${vals[i] ? esc(money(vals[i])) : '–'}</b></div>`).join('');
  return `<div class="cardstack"><section class="week ui-card" aria-label="Spending in the last 7 days"><div class="weekhead"><h3 class="subh">Spent Each Day, Last 7 Days <small class="muted">${total ? money(total) + ' in all' : ''}</small></h3></div>${body}${avgs}</section>${avgCard(db)}</div>`;
}
// the cards on Home, in the order you chose in Settings. [id, name, heavy: drawn a moment later so the numbers above appear at once]
export const HOME_SECTIONS = [
  ['spendable', 'Spendable now', false], ['alerts', 'Reminders and items to check', false], ['reimb', 'Waiting for reimbursement', false], ['savings', 'Savings', false], ['yearly', 'Coming up every year', false], ['quick', 'Quick question', false], ['insights', 'Worth knowing', true], ['unusual', 'Unusual spending', true], ['pace', 'Pace', false], ['projpie', 'Spending vs expected income', false],
  ['rolling', 'Daily average, rolling 7 days', false], ['usual', 'Your usual spending', false], ['outlook', 'Next month outlook', true], ['went', 'Where it went', false], ['came', 'Where it came from', false],
  ['loss', 'Money lost to fees and interest', false], ['six', 'Last 6 months', false], ['trip', 'Latest trip or event', true], ['latest', 'Latest entries', false],
];
// cards that analyse your spending (trends, pace, forecasts, fee losses): Simple mode keeps them off Home; Advanced shows them unless you turn them off
// Worth Knowing: a few findings, each with what was noticed, the evidence, why it matters and what could be done. Cards fold open.
const KIND = { fact: ['Counted', 'Counted straight from your entries.'], estimate: ['Estimate', 'Counted from your entries, then reasoned from. It can be off.'], projection: ['Projection', 'Looks forward and assumes things stay as they are. It can be wrong.'] };
function worthCard(db) {
  const r = worthInsights(db);
  if (!r.items.length) return r.enough || !db.txs.some((t) => !t.deleted) ? '' : coll('h-ins', 'Worth Knowing', `<p class="hint">Worth Knowing starts after about three whole months of entries (${r.months} so far). Until then it says nothing rather than guess.</p>`);
  const today = nowStamp().slice(0, 10), sigs = r.items.map((x) => x.sig);
  setTimeout(() => { try { commitQuiet((d) => { d.settings.worthLog = d.settings.worthLog || {}; noteShown(d.settings.worthLog, r.items, today); }); } catch { /* history is a convenience */ } }, 0);
  return coll('h-ins', 'Worth Knowing', `<ul class="ins worth">${r.items.map((x) => `<li class="${x.tone}"><details><summary><span class="wkbadge" title="${esc(KIND[x.kind][1])}">${KIND[x.kind][0]}</span><strong>${esc(x.title)}</strong></summary>
    <div class="wkbody"><h4>What the numbers show</h4><ul>${x.evidence.map((e) => `<li>${esc(e)}</li>`).join('')}</ul><h4>Why it matters</h4><p>${esc(x.matters)}</p>${x.action ? `<h4>What you could do</h4><p>${esc(x.action)}</p>` : ''}
    <div class="btnrow left">${button({ label: 'Got it, do not repeat this', kind: 'link', act: 'worth-dismiss', data: 'sig', v: x.sig })}</div></div></details></li>`).join('')}</ul>`);
}
ACT['worth-dismiss'] = (el) => { const sig = el.dataset.sig; commit((d) => { d.settings.worthLog = d.settings.worthLog || {}; dismiss(d.settings.worthLog, sig, nowStamp().slice(0, 10)); }); toast('Okay. Sukli will not repeat that one.'); };
export const SIMPLE_HIDDEN = ['insights', 'unusual', 'pace', 'projpie', 'rolling', 'usual', 'outlook', 'loss', 'six', 'trip'];
export function homeLayout(db) {
  const L = (db.settings && db.settings.homeLayout) || {}, ids = HOME_SECTIONS.map((x) => x[0]);
  const order = [...(L.order || []).filter((x) => ids.includes(x)), ...ids.filter((x) => !(L.order || []).includes(x))];
  return { order, hidden: (L.hidden || []).filter((x) => ids.includes(x)) };
}
// Home's heavier cards are drawn in the same frame as the page itself, so the screen appears once, complete, instead of cards popping in one after another
// the heavy cards are drawn one at a time after the screen has painted, so opening Home never freezes
export function fillDeferred(db, done) {
  const ctxOf = () => { const st = monthStats(db, ui.month); return { db, st, accts: accountMap(db), cats: catMap(db) }; };
  const els = [...document.querySelectorAll('[data-defer]')];
  let cx = null;
  const step = () => {
    const el = els.shift();
    if (!el) { setTimeout(() => { awayCheck().catch(() => {}); }, 50); return; }
    try { if (el.isConnected) { cx = cx || ctxOf(); el.outerHTML = homeTitles(homeSection(el.dataset.defer, cx)); } } catch (e) { el.remove(); }
    if (done) done();
    setTimeout(step, 0);
  };
  if (els.length) requestAnimationFrame(() => setTimeout(step, 0)); else step();
}
function homeSection(id, c) {
  const { db } = c;
  switch (id) {
    case 'reimb': return reimbCard(db);
    case 'savings': return savingsCard(db);
    case 'yearly': return yearlyCard(db);
    case 'quick': return quickCard(db);
    case 'spendable': { const sp = spendable(db), chips = [...sp.by.entries()].filter(([, v]) => Math.abs(v) >= 0.005).map(([cur, v]) => { const e = eq(v, cur, rateFor(db, cur)); return `<span>${money(v, cur)}${e ? `<small> ${e}</small>` : ''}</span>`; }).join('');
      const sf = appMode() === 'simple' ? null : safeToSpend(db), safeOn = sf && sf.committed > 0.5;
      const miss = sp.missing.length ? `<p class="hint">Not counted: ${sp.missing.join(', ')} (set a rate in Settings).</p>` : '';
      if (look().design !== 'legacy') return `<section class="t1-card spcard ${safeOn ? 'two' : ''}" aria-label="Spendable and safe to spend">
        <div class="sp-a"><span class="sp-k">Spendable Now</span><b>${money(sp.total)}</b><small>All the money in your accounts marked Spendable, before anything you owe.</small></div>
        ${safeOn ? button({ html: `<span class="sp-k">Safe to Spend</span><b>${money(sf.safe)}</b><small>What is left after ${money(sf.committed)} already owed (cards, loans and bills due soon). Tap for details.</small>`, kind: 'plain', cls: 'sp-b', act: 'safe-info' }) : ''}
        <div class="curs">${chips || '<span class="muted">No balances yet</span>'}</div>${miss}${appMode() === 'simple' ? '' : monthSpendButton()}</section>`;
      return `<section class="spendable"><div><span>Spendable now</span><b>${money(sp.total)}</b></div><div class="curs">${chips || '<span class="muted">No balances yet</span>'}</div>
      ${miss}${(() => { if (appMode() === 'simple') return ''; return safeOn ? `${button({ html: `<span>Safe to spend<small> after ${money(sf.committed)} already owed</small></span><b>${money(sf.safe)}</b>`, kind: 'plain', cls: 'safeto', act: 'safe-info' })}` : ''; })()}</section>`; }
    case 'alerts': { const n = reviewCount(db); return `${reminderBanner(db)}${goalBanner(db)}${budgetBlock(db)}${n ? `<a class="banner" href="#/review"><strong>${n} ${n === 1 ? 'entry needs' : 'entries need'} a quick check</strong><span>Confirm the guessed categories</span>${ic('right')}</a>` : ''}`; }
    case 'insights': return worthCard(db);
    case 'usual': return usualCard(db);
    case 'unusual': return unusualCard(db);
    case 'trip': return latestTripCard(db);
    case 'loss': return lossCard(db, ui.month, coll, (n) => money(n));
    case 'pace': return paceCard(db);
    case 'projpie': return projPie(db);
    case 'rolling': return rollingCard(db);
    case 'outlook': return outlookCard(db);
    case 'went': { const out = totals(db, ui.month), groups = [...out.by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), max = groups.length ? Math.max(groups[0][1], ...groups.map(([g]) => budgetOf(db, g))) : 1;
      return coll('h-out', 'Where It Went', groups.length ? wentToggle() + (wentMode() === 'pie' ? wentPie([...out.by.entries()].sort((a, b) => b[1] - a[1]), out.total) : groups.map(([g, v]) => gbar(db, g, v, max, 'expense', out.total)).join('') + '<p class="hint tap">Tap a group to see what is in it.</p>') : `<p class="empty">Nothing yet.</p>`); }
    case 'came': { const inc = totals(db, ui.month, 'income'), g = [...inc.by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return coll('h-in', 'Where It Came from', g.length ? g.map(([k, v]) => gbar(db, k, v, g[0][1], 'income', inc.total)).join('') : '<p class="empty">Nothing yet.</p>'); }
    case 'six': return coll('h-6', 'Last 6 Months', `${trendChart(trend(db, ui.month, 6), ui.month, 6)}<p class="legend"><span class="lg"><i class="k bar"></i>Cash outflow</span><span class="lg"><i class="k inc"></i>Cash inflow</span><span class="lg"><i class="k dash"></i>Average outflow</span><span class="lg muted">Tap a month</span></p>`);
    case 'latest': { const recent = sortedTxs(db).filter((t) => t.date.startsWith(ui.month)).slice(0, 6), accts = accountMap(db), cats = catMap(db);
      return coll('h-latest', 'Latest', `<div class="rows">${recent.length ? recent.map((t) => row(t, accts, cats)).join('') : '<p class="empty">No entries yet.</p>'}</div>`, '<a href="#/ledger" class="linkbtn">All entries</a>'); }
    default: return '';
  }
}
// the share written outside the pie with a short leader line to its slice (readable without telling colours apart);
// labels on the same side are pushed apart so they never overlap; tiny slices are left to the legend
export function pieLabels(shares, { cx = 70, cy = 70, r = 52, hw = 13, min = 0.012, gap = 13, top = -6, bottom = 146 } = {}, hits = []) {   /* hits[i]: attributes that make slice i's percentage tappable */
  // every slice of 1.2% or more gets its share. A small dot sits ON the slice's outer edge, a short line runs out from it, then a second
  // line reaches the label in a tidy column on that side. Labels on one side are spread so they never overlap, and the line follows them.
  let acc = 0; const L = [];
  shares.forEach((sh, si) => { const mid = acc + sh / 2; acc += sh; if (!(sh >= min)) return; const a = mid * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), sn = Math.sin(a), R0 = r + hw, R1 = R0 + 8;
    L.push({ si, sh, side: c >= 0 ? 1 : -1, a0: [cx + R0 * c, cy + R0 * sn], a1: [cx + R1 * c, cy + R1 * sn], y: cy + R1 * sn }); });
  for (const side of [1, -1]) {
    const g = L.filter((l) => l.side === side).sort((x, y) => x.y - y.y);
    for (let k = 0; k < g.length; k++) { g[k].y = Math.max(top + k * gap, k ? g[k - 1].y + gap : top, g[k].y); }
    for (let k = g.length - 1; k >= 0; k--) { const lim = k === g.length - 1 ? bottom : g[k + 1].y - gap; if (g[k].y > lim) g[k].y = lim; }
  }
  const colX = r + hw + 14;
  return L.map((l) => { const x = cx + l.side * colX, ex = cx + l.side * (r + hw + 8);
    return `<g class="pie-lab${hits[l.si] ? ' tap' : ''}" ${hits[l.si] || ''}>${hits[l.si] ? `<rect class="pie-hit" x="${(l.side > 0 ? x : x - 32).toFixed(1)}" y="${(l.y - 9).toFixed(1)}" width="32" height="18"/>` : ''}<polyline class="pie-lead" points="${l.a0[0].toFixed(1)},${l.a0[1].toFixed(1)} ${l.a1[0].toFixed(1)},${l.a1[1].toFixed(1)} ${(l.side > 0 ? Math.max(ex, l.a1[0]) : Math.min(ex, l.a1[0])).toFixed(1)},${l.y.toFixed(1)} ${x.toFixed(1)},${l.y.toFixed(1)}" fill="none"/><circle class="pie-dot" cx="${l.a0[0].toFixed(1)}" cy="${l.a0[1].toFixed(1)}" r="2"/><text class="slice-pct" x="${(x + l.side * 3).toFixed(1)}" y="${(l.y + 3.8).toFixed(1)}" text-anchor="${l.side > 0 ? 'start' : 'end'}">${l.sh < 0.01 ? '<1' : Math.round(l.sh * 100)}%</text></g>`; }).join('');
}
// Where it went: bars or a pie with the share on its right (a device choice)
const wentMode = () => { try { return localStorage.getItem('sukli-went') === 'pie' ? 'pie' : 'bars'; } catch { return 'bars'; } };
// switching Bars/Pie replaces only this card, not the whole screen, so nothing else on Home flashes
ACT['went-mode'] = (el) => {
  try { localStorage.setItem('sukli-went', el.dataset.v); } catch { /* blocked */ }
  const sec = el.closest('.coll');
  if (sec && sec.querySelector('.collhead[data-id="h-out"]')) { const y = window.scrollY; sec.outerHTML = homeSection('went', { db: get() }); window.scrollTo(0, y); return; }
  window.dispatchEvent(new Event('sukli-render'));
};
const wentToggle = () => `<div class="segm" role="group" aria-label="Show as">${[['bars', 'Bars'], ['pie', 'Pie']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${wentMode() === v ? 'on' : ''}`, act: 'went-mode', pressed: wentMode() === v, attr: { 'data-v': v } })}`).join('')}</div>`;
// what is inside one spending group this month: its categories, and the way to the entries
function groupInside(g) {
  const db = get(), cats = catMap(db), parts = monthParts(db, ui.month).filter((p) => p.kind === 'expense' && p.group === g);
  const by = [...parts.reduce((m, p) => m.set(p.cat || 'none', (m.get(p.cat || 'none') || 0) + p.v), new Map()).entries()].sort((a, b) => b[1] - a[1]), tot = sum(by.map(([, v]) => v));
  return `<ul class="calfacts">${by.map(([id, v]) => `<li><span>${esc((cats.get(id) || { name: 'No category' }).name)} <small class="muted">${tot ? Math.round((v / tot) * 100) : 0}%</small></span><b>${money(v)}</b></li>`).join('')}</ul>
    <div class="btnrow left">${button({ label: `See the ${parts.length} ${parts.length === 1 ? 'entry' : 'entries'}`, kind: 'ghost', size: 'sm', act: 'grp', attr: { 'data-g': g, 'data-k': 'expense' } })}</div>`;
}
// the pie slices of a month's groups: the biggest ones, then one "Everything else" that lists what it holds
function groupSlices(all, keep) {
  const rest = all.slice(keep), v = sum(rest.map(([, x]) => x));
  const slices = all.slice(0, keep).map(([g, x]) => ({ key: g, label: g, v: x, color: groupColor(g) }));
  if (v > 0) slices.push({ key: '_other', label: 'Everything else', v, color: groupColor('Others'), rest });
  return slices;
}
const sliceInside = (x) => (x.rest ? `<ul class="calfacts">${x.rest.map(([g, v]) => `<li>${button({ kind: 'plain', cls: 'rowbtn', act: 'grp', attr: { 'data-g': g, 'data-k': 'expense' }, html: `<span>${esc(g)}</span><b>${money(v)}</b>` })}</li>`).join('')}</ul>` : groupInside(x.key));
// the small pie on a Home card: the whole drawing is one button that opens the enlarged view
export function smallPie(id, label, slices, den, track, center, tip, fm = money) {
  const C = 2 * Math.PI * 52; let acc = 0;
  const arcs = slices.map((x) => { const len = den ? (x.v / den) * C : 0, d = Math.max(0, len - 1.5);
    const el = `<circle class="slice" data-tip="${esc(`${x.label}: ${fm(x.v)} (${tip(x.v)})`)}" cx="70" cy="70" r="52" fill="none" stroke="${x.color}" stroke-width="26" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 70 70)"></circle>`; acc += len; return el; }).join('');
  return `<svg class="donut sm" viewBox="-46 -16 232 172" role="button" tabindex="0" data-act="pie-open" data-v="${id}" aria-label="${esc(label)}">${track ? track(acc, C) : ''}${arcs}${pieLabels(slices.map((x) => (den ? x.v / den : 0)))}${center}</svg>`;
}
function wentPie(all, total) {
  const slices = groupSlices(all, 7), pct = (v) => (total ? Math.round((v / total) * 100) : 0);
  PIES.went = () => ({ title: 'Where It Went', slices, den: total, base: total, center: [compact(total, ''), 'Spent'], of: 'of everything spent', detail: sliceInside });
  return `<div class="wentpie">${smallPie('went', 'Where the money went. Enlarge the pie', slices, total, null, `<text x="70" y="68" text-anchor="middle" class="dl">Spent</text><text x="70" y="86" text-anchor="middle" class="dv">${esc(compact(total, ''))}</text>`, (v) => `${pct(v)}%`)}
    <ul class="pielegend">${slices.map((x) => `<li>${button({ kind: 'plain', act: 'pie-open', attr: { 'data-v': 'went', 'data-k': x.key }, html: `<i class="dot2"${bgStyle(x.color)}></i><span class="pl">${esc(x.label)}</span><b class="pp">${pct(x.v)}%</b><small>${money(x.v)}</small>` })}</li>`).join('')}</ul></div><p class="hint tap">Tap the pie to enlarge it and see each part.</p>`;
}

const esc0 = (t) => String(t);
// the rolling window ends today, or on the last day of the month you are looking at
const rollEndDate = (p) => (p.live ? todayStr() : `${ui.month}-${String(p.dim).padStart(2, '0')}`);
const rollEnd = (p) => rollingSummary(get(), rollEndDate(p));
// what was spent each day over the last 30 days; the 7 darker bars are the days inside today's average
function dailyBars(end) {
  const { dates, vals } = dailySpend(get(), end, 30), top = Math.max(1, ...vals) * 1.05, W = 320, H = 74, bw = (W - 8) / 30;
  const bars = vals.map((v, i) => { const h = Math.max(v > 0 ? 2 : 0, (v / top) * (H - 16)), last7 = i >= 23;
    return `<rect x="${(4 + i * bw + 1).toFixed(1)}" y="${(H - 12 - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${last7 ? 'var(--line)' : 'var(--bar)'}" opacity="${last7 ? 1 : 0.75}" data-tip="${esc(`${dayLabel(dates[i])}: ${v ? money(v) : 'nothing spent'}`)}"></rect>`; }).join('');
  const lbl = [0, 7, 14, 21, 29].map((i) => `<text x="${(4 + i * bw + bw / 2).toFixed(1)}" y="${H - 1}" font-size="9" fill="var(--ink2)" text-anchor="middle">${+dates[i].slice(8)}</text>`).join('');
  return `<h3 class="subh">What you spent each day <small class="muted">(last 30 days, darker = the 7 in the average)</small></h3><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending for each of the last 30 days">${bars}<line x1="4" x2="${W - 4}" y1="${H - 12}" y2="${H - 12}" stroke="var(--rule)"/>${lbl}</svg>`;
}
function rollingCard(db) {
  const p = pace(db, ui.month), r = rollEnd(p);
  if (!r.enough) return '';
  const W = 320, H = 110, n = r.series.length, top = Math.max(1, ...r.series.map((x) => x.avg)) * 1.08;
  const X = (i) => 4 + (i / Math.max(1, n - 1)) * (W - 8), Y = (v) => H - 14 - (v / top) * (H - 24);
  const path = r.series.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.avg).toFixed(1)}`).join('');
  const band = `<rect x="4" width="${W - 8}" y="${Y(r.high).toFixed(1)}" height="${Math.max(1, Y(r.low) - Y(r.high)).toFixed(1)}" fill="var(--line)" opacity=".10"/>`;
  const ticks = r.series.map((x, i) => (x.date.slice(8) === '01' && x.date.slice(5, 7) % 3 === 0 ? `<text x="${X(i).toFixed(1)}" y="${H - 2}" font-size="9" fill="var(--ink2)" text-anchor="middle">${monthLabel(x.date.slice(0, 7)).split(' ')[0].slice(0, 3)}</text>` : '')).join('');
  const pts = r.series.filter((_, i) => i % 3 === 0 || i === n - 1).map((x) => { const i = r.series.indexOf(x); return [+X(i).toFixed(1), +Y(x.avg).toFixed(1), x.date, `7 days to here: ${R(x.avg)} a day`]; });
  const tr = r.trend ? `${r.trend === 'rising' ? 'Rising' : r.trend === 'falling' ? 'Falling' : 'Steady'}: the last 3 months ${R(r.recent)} a day against ${R(r.before)} before (${r.trendPct > 0 ? '+' : '−'}${Math.round(Math.abs(r.trendPct) * 100)}%).` : '';
  const vs = r.typical > 0 ? Math.round(((r.now - r.typical) / r.typical) * 100) : 0;
  const mrows = r.months.slice().reverse().map((m) => `<div class="mrow"><span>${esc(monthLabel(m.ym))}</span><b>${R(m.avg)}</b></div>`).join('');
  return coll('h-roll', 'Daily Average, Rolling 7 Days', `<svg class="chart scrub" data-pts="${esc(JSON.stringify(pts))}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Rolling seven day average of daily spending over the last 12 months. Touch to read values.">${band}
      <line x1="4" x2="${W - 4}" y1="${Y(r.typical).toFixed(1)}" y2="${Y(r.typical).toFixed(1)}" stroke="var(--ink2)" stroke-dasharray="3 3"/>
      <path d="${path}" stroke="var(--line)" stroke-width="2" fill="none" stroke-linejoin="round"/>${ticks}</svg>
    <p class="legend"><i class="k lineb"></i>7-day average <i class="k dash"></i>typical (median) <i class="k bar"></i>usual range</p>
    ${dailyBars(rollEndDate(p))}
    <div class="facts"><div><span>Now (last 7 days)</span><b>${R(r.now)}</b>${r.typical ? `<small class="${vs > 10 ? 'neg' : vs < -10 ? 'in' : ''}">${vs >= 0 ? '+' : '−'}${Math.abs(vs)}% vs typical</small>` : ''}</div>
      <div><span>Typical day</span><b>${R(r.typical)}</b><small>usual ${R(r.low)} to ${R(r.high)}</small></div>
      <div><span>Busiest / quietest week</span><b>${R(r.hi.avg)}</b><small>to ${esc(r.hi.date)} · quietest ${R(r.lo.avg)}</small></div></div>
    ${tr ? `<p class="hint">${esc(tr)}</p>` : ''}
    <details class="mrows"><summary>Average per day, month by month</summary>${mrows}</details>
    <p class="hint">Each point is the spending of the 7 days up to that date (days with nothing count as 0) divided by 7. It moves forward one day at a time, so it does not depend on which weekday a week starts.</p>`);
}
function paceCard(db) {
  const p = pace(db, ui.month);
  if (!p.spent && !p.prev[p.prev.length - 1]) return '';
  const W = 320, H = 96, days = Math.max(p.cur.length, p.prev.length);
  const top = Math.max(1, ...p.cur.slice(0, p.day), ...p.prev);
  const X = (i) => 4 + (i / (days - 1)) * (W - 8), Y = (v) => H - 6 - (v / top) * (H - 14);
  const line = (a, n) => a.slice(0, n).map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const last = p.day - 1;
  const proj = p.live && p.day >= 3 && p.day < p.dim ? `<path d="M${X(last).toFixed(1)} ${Y(p.cur[last]).toFixed(1)}L${X(p.dim - 1).toFixed(1)} ${Y(Math.min(top, p.projected)).toFixed(1)}" stroke="var(--line)" stroke-width="1.6" stroke-dasharray="3 4" fill="none" opacity=".6"/>` : '';
  const cmp = p.usual > 0 ? `<div><span>Usual month</span><b>${R(p.usual)}</b></div>` : '';
  const pts = Array.from({ length: days }, (_, i) => {
    const thisV = i < p.day && i < p.cur.length ? p.cur[i] : null, prevV = i < p.prev.length ? p.prev[i] : null;
    const lab = `Day ${i + 1}`;
    const txt = [thisV != null ? `${esc0(monthLabel(ui.month).split(' ')[0])} ${R(thisV)}` : '', prevV != null ? `${esc0(monthLabel(p.prevYm).split(' ')[0])} ${R(prevV)}` : ''].filter(Boolean).join(' · ');
    return [+X(i).toFixed(1), +Y(thisV != null ? thisV : prevV || 0).toFixed(1), lab, txt];
  });
  return coll('h-pace', 'Pace', `<svg class="chart scrub" data-pts="${esc(JSON.stringify(pts))}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending so far this month compared with last month. Touch and drag to read each day.">
      <line x1="0" x2="${W}" y1="${H - 6}" y2="${H - 6}" stroke="var(--rule)"/>
      <path d="${line(p.prev, p.prev.length)}" stroke="var(--bar)" stroke-width="2" fill="none"/>
      ${proj}
      <path d="${line(p.cur, p.day)}" stroke="var(--line)" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${X(last).toFixed(1)}" cy="${Y(p.cur[last]).toFixed(1)}" r="3.5" fill="var(--line)"/></svg>
    <p class="hint pacecap"><b>Pace</b> is how fast you are spending. The line shows what you have spent so far this month, day by day, next to last month. If your line is above last month’s, you are spending faster than last month.</p>
    <p class="legend"><i class="k lineb"></i>${esc(monthLabel(ui.month).split(' ')[0])} <i class="k bar"></i>${esc(monthLabel(p.prevYm).split(' ')[0])}${p.live ? ' <i class="k dash"></i>at this pace' : ''}</p>
    <div class="facts">
      <div><span>Daily average, last 7 days</span><b>${R(rollEnd(p).now)}</b></div>
      <div><span>${p.live ? 'By month end' : 'Month total'}</span><b>${R(p.live ? p.projected : p.spent)}</b>${p.live && p.low != null ? `<small class="muted">usually ${R(p.low)} to ${R(p.high)}</small>` : ''}</div>
      ${cmp || `<div><span>Same day last month</span><b>${R(p.prevSame)}</b></div>`}
    </div>`);
}

export function trendChart(list, sel, n, click = true) {
  // a pair of bars per month (cash out, cash in), the amount over the out bar, a dashed line at the average, and the chosen month marked
  const W = 320, H = 150, base = H - 16, room = base - 18, bw = W / n, both = list.some((x) => x.spent > 0) && list.some((x) => x.income > 0);
  const top = Math.max(1, ...list.map((x) => Math.max(x.spent, x.income))), hOf = (v) => (v / top) * room;
  const shown = list.filter((x) => x.spent > 0), avg = shown.length ? sum(shown.map((x) => x.spent)) / shown.length : 0, tiny = n > 8;
  const bars = list.map((x, i) => {
    const lab = new Date(+x.m.slice(0, 4), +x.m.slice(5) - 1, 1).toLocaleDateString('en-US', { month: 'short' }), on = x.m === sel;
    const gap = bw * 0.14, inner = bw - gap * 2, each = both ? inner / 2 : inner, hs = hOf(x.spent), hi = hOf(x.income), x0 = i * bw + gap;
    const out = x.spent > 0 ? `<rect class="tb ${on ? 'sel' : ''}" x="${x0}" y="${base - hs}" width="${each - (both ? 1 : 0)}" height="${hs}" rx="3"/>` : '';
    const inn = x.income > 0 ? `<rect class="ti ${on ? 'sel' : ''}" x="${x0 + (both ? each : 0)}" y="${base - hi}" width="${each - (both ? 1 : 0)}" height="${hi}" rx="3"/>` : '';
    const top1 = Math.max(hs, hi), isIn = hi > hs, val = !tiny && top1 > 0 ? `<text class="tv ${isIn ? 'in' : ''} ${on ? 'sel' : ''}" x="${i * bw + bw / 2}" y="${base - top1 - 3}" text-anchor="middle">${esc(compact(isIn ? x.income : x.spent))}</text>` : '';
    return `<g data-tip="${esc(`${monthLabel(x.m)}: out ${money(x.spent)} · in ${money(x.income)}`)}" ${click ? `data-act="mon" data-m="${x.m}" role="button" tabindex="0" aria-label="${monthLabel(x.m)} details" class="hit"` : ''}><title>${esc(`${monthLabel(x.m)}: cash outflow ${money(x.spent)}, cash inflow ${money(x.income)}`)}</title>
      <rect class="th" x="${i * bw}" y="0" width="${bw}" height="${H}"/>${out}${inn}${val}
      <text x="${i * bw + bw / 2}" y="${H - 3}" text-anchor="middle" class="axis ${on ? 'sel' : ''}">${tiny ? lab.slice(0, 1) : lab}</text></g>`;
  }).join('');
  const avgLine = avg > 0 && shown.length > 1 ? `<line class="tavg" x1="0" x2="${W}" y1="${base - hOf(avg)}" y2="${base - hOf(avg)}"><title>Average cash outflow ${esc(money(avg))}</title></line>` : '';
  return `<svg class="chart trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spent and came in by month"><line class="tbase" x1="0" x2="${W}" y1="${base}" y2="${base}"/>${avgLine}${bars}</svg>`;
}

export const budgetOf = (db, g) => { const b = db.budgets.find((x) => !x.deleted && x.group === g); return b ? b.amount : 0; };
export function gbar(db, g, v, max, kind, total) {
  const b = kind === 'income' ? 0 : budgetOf(db, g), over = b && v > b;
  const inner = `<i class="badge sm"${bgStyle(groupColor(g))}>${groupLetter(g)}</i>
    <div class="gmid"><div class="gtop"><span>${esc(g)}${total > 0 ? ` <small class="pct">${Math.round(v / total * 100)}%</small>` : ''}</span><b>${money(v)}${b ? `<small> of ${money(b)}</small>` : ''}</b></div>
    <div class="track"><div class="fill" style="width:${Math.min(100, (v / max) * 100)}%;background:${kind === 'income' ? 'var(--in)' : groupColor(g)}"></div>${b ? `<u${leftStyle(Math.min(100, (b / max) * 100))}></u>` : ''}</div></div>${kind ? ic('right', 'chev') : ''}`;
  return kind
    ? `${button({ html: `${inner}`, kind: 'plain', cls: `gbar click ${over ? 'over' : ''}`, act: 'grp', aria: `${g} details`, attr: { 'data-g': g, 'data-k': kind } })}`
    : `<div class="gbar ${over ? 'over' : ''}">${inner}</div>`;
}

// what is inside one group this month: totals, comparison, history, categories and every entry
ACT.grp = (el) => openGroupDetail(el.dataset.g, el.dataset.k, el.dataset.m || ui.month);
export function openGroupDetail(g, kind, ym) {
  const db0 = get();
  const isOut = kind === 'expense';
  const s = sheet('<div id="gd"></div>', { title: g, wide: true });
  const root = s.el.querySelector('#gd');
  let pick = '';
  const draw = () => {
    const db = get(), cats = catMap(db);
    const parts = monthParts(db, ym).filter((p) => p.kind === kind && p.group === g);
    const total = sum(parts.map((p) => p.v));
    const all = totals(db, ym, kind).total;
    const tr = groupTrend(db, ym, g, kind, 6);
    const prev = tr[tr.length - 2].v;
    const bm = baselineMonths(db, ym, 3);
    const usual = bm.length ? sum(bm.map((m) => sum(monthParts(db, m).filter((p) => p.kind === kind && p.group === g).map((p) => p.v)))) / bm.length : 0;
    const delta = (a, b) => (b > 0 ? `<small class="${(a > b) === isOut ? 'neg' : 'in'}">${a >= b ? '+' : '−'}${Math.round(Math.abs(a - b) / b * 100)}%</small>` : '');
    const byCat = new Map();
    for (const p of parts) byCat.set(p.cat || 'none', (byCat.get(p.cat || 'none') || 0) + p.v);
    const catRows = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    const cmax = catRows.length ? catRows[0][1] : 1;
    const shown = (pick ? parts.filter((p) => (p.cat || 'none') === pick) : parts).slice().sort((a, b) => (a.t.date < b.t.date ? 1 : -1));
    const ctot = sum(shown.map((p) => p.v));
    const budget = isOut ? budgetOf(db, g) : 0;
    root.innerHTML = `
      <div class="gdhead"><b class="big">${money(total)}</b>
        <span class="muted">${all ? Math.round(total / all * 100) : 0}% of ${isOut ? 'everything spent' : 'everything that came in'} · ${parts.length} ${parts.length === 1 ? 'entry' : 'entries'}</span>
        ${budget ? `<span class="${total > budget ? 'neg' : 'muted'}">${total > budget ? 'Over' : 'Under'} the ${money(budget)} budget by ${money(Math.abs(budget - total))}</span>` : ''}</div>
      <div class="facts"><div><span>Last month</span><b>${money(prev)}</b>${delta(total, prev)}</div>
        <div><span>Usual (${bm.length || 0} mo avg)</span><b>${bm.length ? money(usual) : '—'}</b>${bm.length ? delta(total, usual) : ''}</div>
        <div><span>Biggest</span><b>${parts.length ? money(Math.max(...parts.map((p) => p.v))) : '—'}</b></div></div>
      ${trendChart(tr.map((x) => (isOut ? { m: x.m, spent: x.v, income: 0 } : { m: x.m, spent: 0, income: x.v })), ym, 6, false)}
      <h3>By Category</h3>
      <div class="catbars">${catRows.map(([id, v]) => { const c = cats.get(id); return `${button({ html: `<span>${esc(c ? c.name : 'No category')}</span><b>${money(v)}</b><div class="track"><div class="fill" style="width:${Math.max(3, v / cmax * 100)}%;background:${isOut ? groupColor(g) : 'var(--in)'}"></div></div>`, kind: 'plain', cls: `cbar ${pick === id ? 'on' : ''}`, attr: { 'data-cat': id } })}`; }).join('')}</div>
      <div class="h2row"><h3>${pick ? esc((cats.get(pick) || { name: 'No category' }).name) : 'All entries'} · ${money(ctot)}</h3>${pick ? button({ label: 'Show all', kind: 'link', attr: { 'data-clear': true } }) : ''}</div>
      <div class="rows plain">${shown.slice(0, 80).map((p) => {
        const t = p.t, c = cats.get(p.cat), a = db.accounts.find((x) => x.id === t.acct);
        const orig = !p.split && t.cur !== HOME ? money(t.amount, t.cur) : '';
        return `${button({ html: `<span class="pdate">${dayLabel(t.date).replace(/^\w+, /, '')}</span>
          <span class="rmain"><strong><span class="tt">${esc(p.label || t.name || (c ? c.name : ''))}</span></strong><small>${esc(c ? c.name : '')}${a ? ' · ' + esc(a.name) : ''}${p.split ? ' · receipt item' : ''}</small></span>
          <span class="ramt ${kind}"><b>${kind === 'income' ? '+' : ''}${money(p.v)}</b>${orig ? `<small>${orig}</small>` : ''}</span>`, kind: 'plain', cls: 'row prow', attr: { 'data-id': t.id } })}`;
      }).join('') || '<p class="empty">Nothing here.</p>'}</div>
      ${shown.length > 80 ? `<p class="hint">Showing the 80 newest of ${shown.length}. Use Entries and search for the rest.</p>` : ''}`;
  };
  root.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]');
    if (c) { pick = pick === c.dataset.cat ? '' : c.dataset.cat; draw(); return; }
    if (e.target.closest('[data-clear]')) { pick = ''; draw(); return; }
    const r = e.target.closest('[data-id]');
    if (r) { s.close(); openEntry({ id: r.dataset.id }); }
  });
  draw();
}

// ---------------- Ledger ----------------
function ledgerRows(db) {
  const accts = accountMap(db), cats = catMap(db);
  const q = ui.q.trim().toLowerCase();
  // interest and crypto earn that came to nothing (0, or too small to show) are not worth a row: they stay saved but are not listed
  const earnCat = new Set(db.categories.filter((c) => !c.deleted && c.group === 'Earn').map((c) => c.id));
  const earned = (t) => t.kind === 'income' && !!(t.earnDay || t.auto || t.invIncome || earnCat.has(t.cat));
  let list = sortedTxs(db).filter((t) => !(earned(t) && (ui.hideEarn || !/[1-9]/.test(fmt(t.amount, t.cur, { force: true })))));
  const ranged = !!(ui.from || ui.to);
  if (ranged) list = list.filter((t) => (!ui.from || t.date.slice(0, 10) >= ui.from) && (!ui.to || t.date.slice(0, 10) <= ui.to));
  if (ui.tag) list = list.filter((t) => hasTag(t, ui.tag));
  const feeSource = ui.filter === 'expense' ? list.filter((t) => t.kind === 'transfer' && t.fee > 0) : [];   // fees saved on transfers, trades and loans are expenses too
  if (ui.hideMoves && ui.filter !== 'transfer') list = list.filter((t) => t.kind !== 'transfer');   // asking for Transfer still shows them
  if (ui.filter === 'review') list = list.filter((t) => t.flag === 'review');
  else if (ui.filter !== 'all') list = list.filter((t) => t.kind === ui.filter);
  if (ui.acct) list = list.filter((t) => t.acct === ui.acct || t.toAcct === ui.acct);
  if (ui.cat) { const isG = ui.cat.startsWith('g:'), key = ui.cat.slice(2); list = list.filter((t) => { const c = cats.get(t.cat); return c && (isG ? c.group === key : c.id === key); }); }
  if (feeSource.length) {
    const fa = (t) => (t.feeBy === 'to' ? t.toAcct : t.acct);
    const fees = feeSource.filter((t) => !ui.acct || fa(t) === ui.acct).map((t) => ({ ...t, _feeOf: t.name || 'transfer', kind: 'expense', amount: t.fee, cur: t.feeCur || t.cur, fx: t.feeFx, name: `Fee · ${t.name || (t.trade ? 'trade' : 'transfer')}`, cat: t.feeCat, acct: fa(t), toAcct: undefined, fee: 0, items: [], trade: false, loanNet: undefined, flag: undefined }));
    list = [...list, ...fees].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }
  if (q) list = list.filter((t) => {
    const c = cats.get(t.cat), a = accts.get(t.acct);
    return [t.name, t.merchant, t.branch, t.notes, t.labels, c && c.name, c && c.group, a && a.name, (t.items || []).map((i) => i.n).join(' ')].join(' ').toLowerCase().includes(q);
  });
  // a fee that belongs to a trade is shown inside the trade's row, not as a separate entry (still searchable, and in the Expense filter)
  const kidMap = tradeKids(db).parentOf, hideKids = !q && ui.filter !== 'expense';
  const hiddenFees = hideKids ? list.filter((t) => kidMap.has(t.id) && list.some((p) => p.id === kidMap.get(t.id).id)) : [];
  if (hiddenFees.length) { const hs = new Set(hiddenFees.map((t) => t.id)); list = list.filter((t) => !hs.has(t.id)); }
  // a shared bill shows once: its other parts are tucked under it (not when searching a part's own name or filtering to transfers)
  const sg = splitGroups(db), sgHead = new Map(), sgHide = new Set();
  if (ui.filter !== 'transfer') for (const g of sg.values()) { if (!g.head || !list.some((t) => t.id === g.head.id)) continue; sgHead.set(g.head.id, g); for (const id of g.byId) if (id !== g.head.id) sgHide.add(id); }
  // a split payment (one deposit, several purposes) shows once too, as the bank shows it
  const mg = mixGroups(db), mgHead = new Map();
  if (ui.filter !== 'transfer' && ui.filter !== 'income') for (const g of mg.values()) { if (!list.some((t) => t.id === g.head.id)) continue; mgHead.set(g.head.id, g); for (const id of g.byId) if (id !== g.head.id) sgHide.add(id); }
  if (sgHide.size) list = list.filter((t) => !sgHide.has(t.id));
  { const ids = new Set(list.map((t) => t.id)), dayById = new Map(list.map((t) => [t.id, t.date.slice(0, 10)])), cbh = new Set(list.filter((t) => t.cashbackOf && ids.has(t.cashbackOf) && dayById.get(t.cashbackOf) === t.date.slice(0, 10)).map((t) => t.id)); if (cbh.size && !q) list = list.filter((t) => !cbh.has(t.id)); }
  const total = list.length, trail = balanceTrail(db);
  const sumHtml = filterSummary(db, list, hiddenFees, kidMap);
  // one continuous history, newest first, across months; always at least the last 30 days
  const from30 = (() => { const d = new Date(); d.setDate(d.getDate() - 29); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  list = list.slice(0, Math.max(ui.limit, list.filter((t) => t.date.slice(0, 10) >= from30).length));
  let html = '', day = '', dayTotal = 0, buf = '', byCur = new Map(), n = 0; const shown = []; ui.shown = shown;
  const flush = () => { if (buf) { const off = ui.daysOff.has(day), col = '', curs = [...byCur.entries()].sort((a, b) => (a[0] === HOME ? 1 : b[0] === HOME ? -1 : 0)), foreign = curs.some(([c]) => c !== HOME);
    const lines = curs.map(([c, v]) => `<span class="dline">${money(-v, c)}</span>`).join('');
    html += `<div class="day t1-card ${off ? 'off' : ''}">${button({ html: `<span class="dcaret">${off ? '▸' : '▾'}</span><span class="dlabel">${dayLabel(day)}${off ? ` <small class="muted">${n} ${n === 1 ? 'entry' : 'entries'}</small>` : ''}</span><span class="dtot" ${col ? `style="color:${col}"` : ''}>${dayTotal ? (foreign ? `${lines}<small class="dcur">${money(-dayTotal)}</small>` : `<span class="dline">${money(-dayTotal)}</span>`) : ''}</span>`, kind: 'plain', cls: 'dayhead', act: 'day-toggle', attr: { 'data-d': day, 'aria-expanded': !off } })}<div class="rows" ${off ? 'hidden' : ''}>${buf}</div></div>`; } buf = ''; dayTotal = 0; byCur = new Map(); n = 0; };
  for (const t of list) {
    const d = t.date.slice(0, 10);
    if (d !== day) { flush(); day = d; }
    { const g = sgHead.get(t.id), m = mgHead.get(t.id);
      if (m) { const syn = { ...t, name: m.name, amount: m.total, kind: 'income', acct: m.bank, toAcct: '', cat: '', lentBack: false, _eff: `Split payment: ${m.list.map((p) => `${p.kind === 'income' ? 'income' : p.kind === 'debt' ? 'debt repaid' : p.kind === 'advance' ? 'advance' : 'shared bill'} ${fmt(p.amt, m.cur)}`).join(', ')}`, _sub: `Split payment · ${esc((accts.get(m.bank) || {}).name || '')}` };
        buf += row(syn, accts, cats, ui.selecting, null) + mixExtra(m); }
      else if (g) { const syn = { ...t, name: g.name, amount: g.total, kind: 'expense', lent: false, paidFor: null, _eff: `Whole bill ${fmt(g.total, g.cur)}${t.paidFor ? `, your part ${fmt(t.amount, g.cur)}` : ', you paid for others'}: not all of it is your spending`, _sub: g.people.map((p) => esc(p.who)).join(', ') };
        buf += row(syn, accts, cats, ui.selecting, trail) + splitExtra(g); }
      else buf += row(t, accts, cats, ui.selecting, trail); }
    shown.push(t.id); n++;
    if (t.kind === 'expense') { dayTotal += t.amount * factorFor(db, t) * reimbKeep(t); byCur.set(t.cur, (byCur.get(t.cur) || 0) + t.amount); }
    for (const k of hiddenFees) if (kidMap.get(k.id).id === t.id) { dayTotal += k.amount * factorFor(db, k); byCur.set(k.cur, (byCur.get(k.cur) || 0) + k.amount); }
  }
  flush();
  if (!html) html = `<p class="empty">${q ? 'No entries match your search.' : ui.filter === 'review' ? 'Nothing to check.' : `No entries yet. ${tipBtn('emptyledger')}`}</p>`;
  if (total > list.length) html += `${button({ html: `Show more (${total - list.length} left)`, kind: 'ghost', cls: 'wide', act: 'more' })}`;
  return sumHtml + html;
}
// what a normal day costs: the median of your last 60 days that had spending (home currency)
function dayBaseline(db) {
  try { const v = dailySpend(db, todayStr(), 60).vals.filter((x) => x > 0).sort((a, b) => a - b); return v.length >= 5 ? v[v.length >> 1] : 0; } catch { return 0; }
}
// green when the day was cheaper than a normal day, through amber, to dark red when it was much dearer
function dayColor(v, base) {
  if (!v || !base) return '';
  const r = Math.min(2.2, Math.max(0.3, v / base)), x = r <= 1 ? (r - 0.3) / 0.7 * 0.5 : 0.5 + (r - 1) / 1.2 * 0.5;
  const hue = 135 - x * 135, light = 36 - Math.max(0, x - 0.5) * 12;
  return `hsl(${hue.toFixed(0)} 70% ${light.toFixed(0)}%)`;
}
// when a filter, a category or a date range is on, show what the selection adds up to
function filterSummary(db, list, hiddenFees, kidMap) {
  const on = ui.filter !== 'all' || ui.cat || ui.from || ui.to || ui.acct || ui.q.trim() || ui.tag;
  if (!on) return '';
  const acc = { expense: new Map(), income: new Map(), transfer: new Map() }, hm = { expense: 0, income: 0, transfer: 0 }, cnt = { expense: 0, income: 0, transfer: 0 };
  const add = (t) => { const k = acc[t.kind] ? t.kind : null; if (!k) return; cnt[k]++; acc[k].set(t.cur, (acc[k].get(t.cur) || 0) + t.amount); hm[k] += t.amount * factorFor(db, t); };
  const seen = new Set(list.map((t) => t.id));
  for (const t of list) add(t);
  for (const k of hiddenFees || []) if (!seen.has(k.id)) add(k);
  const cats = catMap(db);
  const catName = ui.cat ? (ui.cat.startsWith('g:') ? ui.cat.slice(2) : ((cats.get(ui.cat) || {}).name || '')) : '';
  const range = ui.from || ui.to ? `${ui.from || 'start'} to ${ui.to || 'today'}` : '';
  // which dates the totals cover: the chosen range, otherwise the month shown (a search looks at every date)
  const period = ui.from || ui.to ? `${ui.from ? fshort(ui.from) : 'the first entry'} to ${ui.to ? fshort(ui.to) : 'today'}` : 'all dates';
  const title = [ui.tag ? `#${ui.tag}` : '', catName, range, ui.filter !== 'all' ? (ui.filter === 'review' ? 'Check' : ui.filter[0].toUpperCase() + ui.filter.slice(1)) : ''].filter(Boolean).join(' · ') || 'This selection';
  const line = (label, k) => { if (!cnt[k]) return ''; const cur = [...acc[k].entries()].map(([c, v]) => money(v, c)).join(' · '); return `<div class="sumrow"><span>${label} <small class="muted">${cnt[k]} ${cnt[k] === 1 ? 'entry' : 'entries'}</small></span><b>${money(hm[k])}</b>${acc[k].size > 1 || ![...acc[k].keys()].every((c) => c === HOME) ? `<small class="muted">${cur}</small>` : ''}</div>`; };
  const inner = line('Total spent', 'expense') + line('Income received', 'income') + line('Moved between accounts', 'transfer');
  return `${uiCard({ kind: 'fsum', tag: 'div', attr: { 'id': 'lsum' }, body: `<b class="fsumtitle">${esc(title)}</b><small class="muted fsumrange">Dates covered: ${esc(period)}</small>${inner || '<span class="muted">Nothing matches.</span>'}` })}`;
}
ACT.more = () => { ui.limit += 150; const el = document.getElementById('ledger-list'); if (el) el.innerHTML = ledgerRows(get()); };

function catOptions(db) {
  const live = db.categories.filter((c) => !c.deleted), groups = [...new Set(live.map((c) => c.group))].sort();
  return `<option value="">All categories</option>` + groups.map((g) => `<optgroup label="${esc(g)}"><option value="g:${esc(g)}" ${ui.cat === 'g:' + g ? 'selected' : ''}>All of ${esc(g)}</option>${live.filter((c) => c.group === g).sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${c.id}" ${ui.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
}
const ledgerRefresh = () => { const l = document.getElementById('ledger-list'); if (l) l.innerHTML = ledgerRows(get()); };
ACT['day-toggle'] = (el) => { const d = el.dataset.d; if (ui.daysOff.has(d)) ui.daysOff.delete(d); else ui.daysOff.add(d); const box = el.closest('.day'); if (box) { const off = ui.daysOff.has(d); box.classList.toggle('off', off); el.setAttribute('aria-expanded', String(!off)); const r = box.querySelector('.rows'); if (r) r.hidden = off; el.querySelector('.dcaret').textContent = off ? '▸' : '▾'; } };
const fshort = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
ACT['f-pick'] = async (el) => { const k = el.dataset.k, { openDatePicker } = await import('./datepicker.js'); openDatePicker(ui[k] || todayStr(), (v) => { ui[k] = v.slice(0, 10); if (ui.from && ui.to && ui.from > ui.to) { if (k === 'from') ui.to = ui.from; else ui.from = ui.to; } ui.limit = 120; window.dispatchEvent(new Event('sukli-render')); }, { time: false, title: k === 'from' ? 'From which day?' : 'Up to which day?' }); };
ACT['f-range'] = (el) => { const v = el.dataset.v, t = todayStr(), d = new Date(); const sub = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  if (v === '7') { ui.from = sub(6); ui.to = t; } else if (v === '30') { ui.from = sub(29); ui.to = t; } else if (v === 'm') { ui.from = `${t.slice(0, 7)}-01`; ui.to = t; } else { ui.from = `${t.slice(0, 4)}-01-01`; ui.to = t; }
  ui.limit = 120; window.dispatchEvent(new Event('sukli-render')); };
ACT['tag-filter'] = (el) => { ui.tag = ui.tag === el.dataset.v ? '' : el.dataset.v; ui.limit = 120; window.dispatchEvent(new Event('sukli-render')); };
ACT['f-clear'] = () => { ui.tag = ''; ui.from = ui.to = ui.cat = ''; ui.filter = 'all'; ui.acct = ''; ui.q = ''; window.dispatchEvent(new Event('sukli-render')); };
// trips and events: one scrolling line of tags, tap one to see only those entries and their total
function tagBar(db) {
  const tags = tagCounts(db).slice(0, 14); if (ui.tag && !tags.some((x) => x.tag.toLowerCase() === ui.tag.toLowerCase())) tags.unshift({ tag: ui.tag });
  if (!tags.length) return '';
  return `<div class="tagbar" role="group" aria-label="Tags and events">${tags.map((x) => `${button({ label: `#${x.tag}`, kind: 'chip', cls: `${ui.tag && x.tag.toLowerCase() === ui.tag.toLowerCase() ? 'on' : ''}`, act: 'tag-filter', pressed: !!ui.tag && x.tag.toLowerCase() === ui.tag.toLowerCase(), attr: { 'data-v': x.tag } })}`).join('')}</div>`;
}
// the segmented control with any number of slots (the same .t1seg as the Average card): one pill slides under the chosen slot; none chosen = pill hidden
export function t1seg({ options, value, act, aria, wide = false }) {
  const idx = options.findIndex((o) => o.value === value);
  return `<div class="t1seg ${wide ? 'wide' : ''}" role="group" aria-label="${esc(aria)}" data-sel="${idx}"${selStyle(options.length, Math.max(0, idx))}>${options.map((o) => button({ html: esc(o.label), kind: 'plain', cls: `t1s-slot ${o.value === value ? 'on' : ''}`, act, pressed: o.value === value, aria: o.aria || '', attr: { 'data-v': o.value, ...(o.title ? { title: o.title } : {}) } })).join('')}</div>`;
}
// which quick range the chosen dates match (none when you picked your own dates)
const rangeKey = () => { const t = todayStr(), sub = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }; if (ui.to !== t) return ''; return ui.from === sub(6) ? '7' : ui.from === sub(29) ? '30' : ui.from === `${t.slice(0, 7)}-01` ? 'm' : ui.from === `${t.slice(0, 4)}-01-01` ? 'y' : ''; };
const reviewBtn = () => { const n = reviewCount(get()); return `<a class="iconbtn reviewbtn ${n ? 'ringing' : ''}" href="#/review" aria-label="${n ? `Review, ${n} to check` : 'Review, nothing to check'}">${ic('check')}${n ? `<i class="bdot" aria-hidden="true">${n > 99 ? '99+' : n}</i>` : ''}</a>`; };
export function ledger(db) {
  syncMonth();
  const f = [['all', 'All'], ['review', 'Check'], ['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']], t1 = look().design !== 'legacy';
  const head = t1 ? `<header class="top"><div class="hl">${burger()}<h1>Transactions</h1></div><div class="hact">${helpBtn()}${reviewBtn()}${eyeBtn()}</div></header>` : hdr('Transactions');
  const filt = t1 ? `<div class="filters t1f">${t1seg({ options: f.map(([v, l]) => ({ value: v, label: l, title: v === 'review' ? 'Entries with a guessed category or label that you have not confirmed yet' : '' })), value: ui.filter, act: 'filter', aria: 'Filter', wide: true })}</div>`
    : `<div class="filters" role="group" aria-label="Filter">${f.map(([v, l]) => button({ kind: 'chip', on: ui.filter === v, act: 'filter', v, title: v === 'review' ? 'Entries with a guessed category or label that you have not confirmed yet' : undefined, html: l })).join('')}</div>`;
  const RQ = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['m', 'This month'], ['y', 'This year']];
  const quick = appMode(db) === 'simple' ? '' : t1 ? `<div class="fquick t1q">${t1seg({ options: RQ.map(([v, l]) => ({ value: v, label: l })), value: rangeKey(), act: 'f-range', aria: 'Quick ranges', wide: true })}</div>`
    : `<div class="fquick" role="group" aria-label="Quick ranges">${RQ.map(([v, l]) => `${button({ html: `${l}`, kind: 'chip', act: 'f-range', attr: { 'data-v': v } })}`).join('')}</div>`;
  const on = activeFilters(db), open = !!ui.filtersOpen;
  // the less used filters stay folded away so the entries start near the top; whatever is narrowing the list is still named
  const calm = appMode(db) === 'simple';
  const panel = !open ? '' : `<div id="fpanel">${calm ? filt : ''}
    <div class="frow2">
      <div class="frange">${button({ html: `<small>From</small><b>${ui.from ? esc(fshort(ui.from)) : 'Any date'}</b>`, kind: 'plain', cls: `fdbtn ${ui.from ? 'set' : ''}`, act: 'f-pick', aria: 'From date', attr: { 'data-k': 'from' } })}<span class="fdash" aria-hidden="true">–</span>${button({ html: `<small>To</small><b>${ui.to ? esc(fshort(ui.to)) : 'Any date'}</b>`, kind: 'plain', cls: `fdbtn ${ui.to ? 'set' : ''}`, act: 'f-pick', aria: 'To date', attr: { 'data-k': 'to' } })}</div>
      ${quick}
    </div>
    <div class="frow3">
      <select id="acctfilter" aria-label="Account filter"><option value="">All accounts</option>${db.accounts.filter((a) => !a.deleted).sort((a, b) => a.name.localeCompare(b.name)).map((a) => `<option value="${a.id}" ${ui.acct === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
      <label class="fcat"><select id="lf-cat" aria-label="Category filter">${catOptions(db)}</select></label>
      ${button({ label: 'Clear all', kind: 'ghost', size: 'sm', act: 'f-clear' })}</div>
    <label class="check hideearn"><input type="checkbox" id="lf-earn" ${ui.hideEarn ? 'checked' : ''}> Hide interest and crypto earned</label>
    <label class="check hideearn"><input type="checkbox" id="lf-moves" ${ui.hideMoves ? 'checked' : ''}> Hide transfers</label>
    ${tagBar(db)}
    ${ui.selecting ? '' : `<div class="btnrow left selstart">${button({ html: `${ic('check')} Select entries`, kind: 'ghost', size: 'sm', act: 'sel-start' })}${button({ label: 'Input history', kind: 'ghost', size: 'sm', act: 'ih-open' })}</div>`}
  </div>`;
  return `${head}
    <div class="findrow"><div class="searchbar">${ic('search')}<input id="q" type="search" placeholder="${appMode(db) === 'simple' ? 'Search' : 'Search entries, items, notes'}" value="${esc(ui.q)}" aria-label="Search entries"></div>
      ${button({ html: `Filters${on.length ? ` <b>${on.length}</b>` : ''} ${ic('down', 'chev')}`, kind: 'ghost', size: 'sm', cls: open ? 'open' : '', act: 'f-toggle', pressed: open })}</div>
    ${calm ? '' : filt}
    ${panel}${!open && on.length ? `<div class="fon" role="group" aria-label="Active filters">${on.map(([k, label]) => button({ html: `${esc(label)} <span aria-hidden="true">×</span>`, kind: 'chip', on: true, act: 'f-drop', aria: `Remove filter: ${label}`, attr: { 'data-k': k } })).join('')}</div>` : ''}
    <p class="hint filterhint" id="filterhint">${filterHint()}</p>
    <div id="selbar-wrap">${selBar()}</div>
    <div id="ledger-list">${ledgerRows(db)}</div>`;
}
// one line under the filters saying what the chosen filter shows
const FILTER_HINTS = {
  review: 'Check means Sukli guessed something for you (the category or the label) and you have not confirmed it yet. Open an entry and save it to confirm, or use Review in the menu to go through them one by one. Nothing is wrong with the money itself.',
  expense: 'Money you spent. Fees from trades, transfers and loans are listed here too, each one pointing to its entry.',
  transfer: 'Money moved between your own accounts, including trades. Not counted as spending, and fees are not listed here (see Expense).',
  income: 'Money that came in.',
  all: '',
};
const filterHint = () => esc(FILTER_HINTS[ui.filter] || '');
// choose several entries and delete them together (they go to the recycle bin and can be undone)
function selBar() {
  if (!ui.selecting) return '';
  const n = ui.sel.size;
  return `<div class="selbar" role="toolbar" aria-label="Selected entries"><span><b>${n}</b> selected</span>${button({ html: `${n && n >= (ui.shown || []).length ? 'Clear' : 'Select all shown'}`, kind: 'ghost', size: 'sm', act: 'sel-all' })}${button({ html: `Edit (${n})`, kind: 'primary', size: 'sm', act: 'sel-edit', disabled: !n })}${button({ html: `${ic('trash')} Delete (${n})`, kind: 'danger', size: 'sm', act: 'sel-del', disabled: !n })}${button({ label: 'Done', kind: 'ghost', size: 'sm', act: 'sel-end' })}</div>`;
}
const selRefresh = () => { const l = document.getElementById('ledger-list'), w = document.getElementById('selbar-wrap'); if (!l) return window.dispatchEvent(new Event('sukli-render')); const y = window.scrollY; l.innerHTML = ledgerRows(get()); w.innerHTML = selBar(); window.scrollTo(0, y); };
ACT['sel-start'] = () => { ui.selecting = true; ui.sel = new Set(); ui.filtersOpen = false; window.dispatchEvent(new Event('sukli-render')); };
ACT['sel-end'] = () => { ui.selecting = false; ui.sel = new Set(); selRefresh(); };
ACT['f-toggle'] = () => { ui.filtersOpen = !ui.filtersOpen; window.dispatchEvent(new Event('sukli-render')); };
ACT['f-drop'] = (el) => {
  const k = el.dataset.k; ui.limit = 120;
  if (k === 'hideEarn' || k === 'hideMoves') { ui[k] = false; try { localStorage.setItem(`sukli-${k.toLowerCase()}`, '0'); } catch { /* blocked */ } }
  else if (k === 'date') ui.from = ui.to = ''; else if (k === 'filter') ui.filter = 'all'; else ui[k] = '';
  window.dispatchEvent(new Event('sukli-render'));
};
// [state key, words] for each folded-away filter that is narrowing the list
function activeFilters(db) {
  const on = [];
  if (ui.filter !== 'all' && appMode(db) === 'simple') on.push(['filter', ui.filter === 'review' ? 'Check' : KIND_META[ui.filter]?.label || ui.filter]);
  if (ui.from || ui.to) on.push(['date', `${ui.from ? fshort(ui.from) : 'Any date'} – ${ui.to ? fshort(ui.to) : 'Any date'}`]);
  if (ui.acct) on.push(['acct', accountMap(db).get(ui.acct)?.name || 'Account']);
  if (ui.cat) on.push(['cat', ui.cat.startsWith('g:') ? `All of ${ui.cat.slice(2)}` : catMap(db).get(ui.cat)?.name || 'Category']);
  if (ui.tag) on.push(['tag', `#${ui.tag}`]);
  if (ui.hideEarn) on.push(['hideEarn', 'Interest hidden']);
  if (ui.hideMoves) on.push(['hideMoves', 'Transfers hidden']);
  return on;
}
ACT['sel-toggle'] = (el) => { const id = el.dataset.id; if (ui.sel.has(id)) ui.sel.delete(id); else ui.sel.add(id); selRefresh(); };
ACT['sel-all'] = () => { const all = ui.shown || []; if (ui.sel.size >= all.length) ui.sel = new Set(); else ui.sel = new Set(all); selRefresh(); };
ACT['sel-edit'] = () => { const ids = [...withMates(get(), [...ui.sel])]; /* a shared bill is edited as a whole */ if (ids.length) openBulkEdit(ids, () => { ui.selecting = false; ui.sel = new Set(); }); };
ACT['sel-del'] = async () => {
  const ids = [...ui.sel]; if (!ids.length) return;
  if (!(await confirmDialog(`Delete ${ids.length} ${ids.length === 1 ? 'entry' : 'entries'}? They move to the recycle bin and can be restored.`, 'Delete', true))) return;
  const gone = deleteWithMates(ids, `${ids.length} moved to the recycle bin`);      // shared bills go as a whole
  ui.selecting = false; ui.sel = new Set();
};
ACT.filter = (el) => { ui.filter = el.dataset.v; const h = document.getElementById('filterhint'); if (h) h.textContent = FILTER_HINTS[ui.filter] || ''; ui.limit = 120; window.dispatchEvent(new Event('sukli-render')); };
export function bindLedger() {
  const q = document.getElementById('q');
  if (q) q.oninput = () => { ui.q = q.value; ui.limit = 120; document.getElementById('ledger-list').innerHTML = ledgerRows(get()); };
  const a = document.getElementById('acctfilter');
  if (a) a.onchange = () => { ui.acct = a.value; document.getElementById('ledger-list').innerHTML = ledgerRows(get()); };
  const h = document.getElementById('lf-earn');
  if (h) h.onchange = () => { ui.hideEarn = h.checked; try { localStorage.setItem('sukli-hideearn', h.checked ? '1' : '0'); } catch { /* blocked */ } ui.limit = 120; ledgerRefresh(); };
  const m = document.getElementById('lf-moves');
  if (m) m.onchange = () => { ui.hideMoves = m.checked; try { localStorage.setItem('sukli-hidemoves', m.checked ? '1' : '0'); } catch { /* blocked */ } ui.limit = 120; ledgerRefresh(); };
  for (const [id, k] of [['lf-cat', 'cat']]) { const e = document.getElementById(id); if (e) e.onchange = () => { ui[k] = e.value; ui.limit = 120; ledgerRefresh(); }; }
}

// ---------------- Review ----------------
ACT['nav-back'] = () => { if (history.length > 1) history.back(); else location.hash = '#/ledger'; };
export function review(db) {
  const accts = accountMap(db), cats = catMap(db);
  const list = sortedTxs(db).filter((t) => t.flag === 'review');
  const cards = list.map((t) => {
    const a = accts.get(t.acct);
    const p = predict(modelFor(t.kind === 'income' ? 'income' : 'expense'), t.name, t.amount, { acct: t.acct, cur: t.cur, hour: +t.date.slice(11, 13) });
    const opts = p.cats.slice(0, 3).filter((x, i) => cats.has(x.id) && (i === 0 || x.p >= 0.01));   // a 0% guess is noise
    return `<article class="rcard"><div class="rtop"><strong>${esc(t.name || 'Untitled')}</strong><b>${money(t.kind === 'income' ? t.amount : -t.amount, t.cur)}${eq(t.amount, t.cur, t.fx) ? `<small class="eqs"> ${eq(t.amount, t.cur, t.fx)}</small>` : ''}</b></div>
      <small>${dayLabel(t.date)} · ${esc(a ? a.name : '')}${t.autoName ? ' · label was left blank and guessed, tap Edit to rename' : ''}${t.items && t.items.length ? ' · items do not add up to the total' : ''}</small>
      <div class="chips">${opts.map((x) => { const c = cats.get(x.id); return `${button({ html: `<i${bgStyle(groupColor(c.group))}>${catIcon(c)}</i><span>${esc(c.name)}</span><small>${Math.round(x.p * 100)}%</small>`, kind: 'chip', cls: 'cat cattile', act: 'confirm', attr: { 'data-id': t.id, 'data-cat': x.id } })}`; }).join('')}
      ${button({ html: '<i class="ghosti"><svg class="cico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1L19 8l-3-3L5 16z"/></svg></i><span>Edit</span>', kind: 'chip', cls: 'more cattile', act: 'edit-now', attr: { 'data-id': t.id } })}</div></article>`;
  });
  const sure = list.filter((t) => { const p = predict(modelFor(t.kind === 'income' ? 'income' : 'expense'), t.name, t.amount, { acct: t.acct, cur: t.cur, hour: +t.date.slice(11, 13) }); return p.conf >= 0.8 && !(t.items && t.items.length); }).length;
  const rh = backHdr('Review');
  return `${rh}
    <p class="lede">${list.length ? 'Tap the right category to confirm each one. Your choice teaches the guesser.' : 'All caught up. Entries the app is unsure about will show up here.'}</p>
    ${sure ? `${button({ html: `Confirm the ${sure} I’m sure about (80%+)`, kind: 'primary', cls: 'wide', act: 'confirm-sure' })}` : ''}
    <div class="rcards">${cards.join('')}</div>`;
}
ACT.confirm = (el) => commit((d) => { const t = d.txs.find((x) => x.id === el.dataset.id); if (t.cat !== el.dataset.cat) t.corrected = true; t.cat = el.dataset.cat; t.flag = null; stamp(t); });
ACT['confirm-sure'] = () => {
  let n = 0;
  commit((d) => {
    for (const t of d.txs) {
      if (t.deleted || t.flag !== 'review' || (t.items && t.items.length)) continue;
      const p = predict(modelFor(t.kind === 'income' ? 'income' : 'expense'), t.name, t.amount, { acct: t.acct, cur: t.cur, hour: +t.date.slice(11, 13) });
      if (p.conf >= 0.8 && p.cats[0]) { t.cat = p.cats[0].id; t.flag = null; stamp(t); n++; }
    }
  });
  toast(`Confirmed ${n} ${n === 1 ? 'entry' : 'entries'}.`);
};

// ---------------- Accounts ----------------

// shown right after an import so people sort out which accounts are really spendable
export function openAccountSetup() {
  const db = get();
  const list = db.accounts.filter((a) => !a.deleted && a.guessed);
  if (!list.length) return;
  const bal = balances(db);
  const s = sheet(`<p class="hint">The app guessed what each account is from its name. Fix anything that’s wrong. Only accounts ticked here count toward “Spendable now”.</p>
    <form id="setup">${list.sort((a, b) => a.name.localeCompare(b.name)).map((a) => `<div class="setrow" data-id="${a.id}">
      <div><strong>${esc(a.name)}</strong><small>${money(bal.get(a.id) || 0, a.cur)}</small></div>
      <select aria-label="Type of ${esc(a.name)}">${Object.entries(typeNames).map(([v, l]) => `<option value="${v}" ${v === a.type ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" ${a.include ? 'checked' : ''}> Spendable</label></div>`).join('')}
    <div class="btnrow">${button({ label: 'Done', kind: 'primary', submit: true })}</div></form>`, { title: 'Sort Your Accounts', wide: true });
  s.el.querySelector('#setup').onsubmit = (e) => {
    e.preventDefault();
    commit((d) => {
      for (const r of s.el.querySelectorAll('.setrow')) {
        const a = d.accounts.find((x) => x.id === r.dataset.id);
        a.type = r.querySelector('select').value; a.include = r.querySelector('input').checked; a.guessed = false; stamp(a);
      }
    });
    s.close();
  };
}

// ---------------- Reports ----------------
const BYS = [['group', 'Group'], ['category', 'Category'], ['account', 'Account'], ['weekday', 'Weekday']];
ACT.by = (el) => { ui.by = el.dataset.v; window.dispatchEvent(new Event('sukli-render')); };

export function reports(db) {
  const st = monthStats(db, ui.month);
  const cats = catMap(db);
  const groups = [...st.byGroup.entries()].sort((a, b) => b[1] - a[1]);
  const max = groups.length ? Math.max(groups[0][1], ...groups.map(([g]) => budgetOf(db, g))) : 1;
  const chart = trendChart(trend(db, thisMonth(), 12), ui.month, 12);
  const parts = monthParts(db, ui.month).filter((p) => p.kind === 'expense');
  const total = st.spent;
  const flat = (rows) => { const m = rows.length ? Math.max(...rows.map((r) => r.v)) : 1; return rows.map((r) => `<div class="gbar"><i class="badge sm"${bgStyle(groupColor(r.color))}>${esc(r.letter || groupLetter(r.color))}</i>
    <div class="gmid"><div class="gtop"><span>${esc(r.name)} <small class="pct">${total ? Math.round(r.v / total * 100) : 0}%</small></span><b>${money(r.v)}</b></div>
    <div class="track"><div class="fill" style="width:${Math.max(2, r.v / m * 100)}%;background:${groupColor(r.color)}"></div></div></div></div>`).join('') || '<p class="empty">Nothing spent this month.</p>'; };
  let body;
  if (ui.by === 'category') {
    const rows = [...st.byCat.entries()].map(([id, v]) => { const c = cats.get(id); return { name: c ? c.name : 'No category', color: c ? c.group : 'Uncategorized', v }; }).sort((a, b) => b.v - a.v);
    body = flat(rows);
  } else if (ui.by === 'account') {
    const m = new Map(); const am = accountMap(db);
    for (const p of parts) m.set(p.t.acct, (m.get(p.t.acct) || 0) + p.v);
    body = flat([...m.entries()].map(([id, v]) => ({ name: (am.get(id) || { name: '?' }).name, color: (am.get(id) || { type: 'other' }).type, v })).sort((a, b) => b.v - a.v));
  } else if (ui.by === 'weekday') {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], sum2 = new Array(7).fill(0), seen = [new Set(), new Set(), new Set(), new Set(), new Set(), new Set(), new Set()];
    for (const p of parts) { const d = new Date(p.t.date.slice(0, 10) + 'T00:00:00').getDay(); sum2[d] += p.v; seen[d].add(p.t.date.slice(0, 10)); }
    body = flat(sum2.map((v, i) => ({ name: names[i], letter: names[i][0], color: names[i], v })).sort((a, b) => b.v - a.v)) + '<p class="hint">Totals for the month, busiest weekday first.</p>';
  } else {
    body = groups.map(([g, v]) => {
      const inner = [...st.byCat.entries()].filter(([id]) => (cats.get(id) || { group: 'Uncategorized' }).group === g).sort((a, b) => b[1] - a[1]);
      const b = budgetOf(db, g);
      return `<details class="gdet"><summary>${gbar(db, g, v, max, undefined, total)}</summary>
        <ul class="catlist">${inner.map(([id, x]) => `<li><span>${esc((cats.get(id) || { name: 'No category' }).name)} <small class="pct">${v ? Math.round(x / v * 100) : 0}%</small></span><b>${money(x)}</b></li>`).join('')}</ul>
        <div class="btnrow left">${button({ label: 'See entries', kind: 'ghost', size: 'sm', act: 'grp', attr: { 'data-g': g, 'data-k': 'expense' } })}${button({ html: `${b ? 'Change monthly budget' : 'Set a monthly budget'}`, kind: 'ghost', size: 'sm', act: 'budget', attr: { 'data-g': g } })}${b ? `${button({ label: 'Remove budget', kind: 'ghost', size: 'sm', act: 'budget-clear', attr: { 'data-g': g } })}` : ''}</div></details>`;
    }).join('') || '<p class="empty">Nothing spent this month.</p>';
  }
  const seg = `<div class="segm" role="group" aria-label="Group spending by">${BYS.map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${ui.by === v ? 'on' : ''}`, act: 'by', pressed: ui.by === v, attr: { 'data-v': v } })}`).join('')}</div>`;
  return `${monthNav()}${strip(st)}
    ${coll('r-12', 'Last 12 Months', `${chart}<p class="legend"><i class="k bar"></i>Cash outflow <i class="k inc"></i>Cash inflow · tap a month</p>`)}
    ${coll('r-by', 'Spending by', `${seg}${body}<p class="hint">Entries split into items are counted under each item’s own category.</p>`)}`;
}
ACT.budget = async (el) => {
  const g = el.dataset.g, cur = budgetOf(get(), g);
  const v = await promptDialog(`Monthly budget for ${g} (${HOME})`, cur || '', { type: 'number', hint: 'You will see a marker on the bar and it turns amber when you pass it.' });
  const n = parseFloat(v);
  if (!(n > 0)) return;
  commit((d) => { let b = d.budgets.find((x) => !x.deleted && x.group === g); if (b) { b.amount = n; stamp(b); } else d.budgets.push(stamp({ id: uid(), group: g, amount: n })); });
};
ACT['budget-clear'] = (el) => commit((d) => { const b = d.budgets.find((x) => !x.deleted && x.group === el.dataset.g); if (b) softDelete(b); });

// ---------------- Settings ----------------
const segBtns = (act, k, opts, cur) => `<div class="segm" role="group">${opts.map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${String(cur) === String(v) ? 'on' : ''}`, act: act, pressed: String(cur) === String(v), attr: { 'data-k': k, 'data-v': v } })}`).join('')}</div>`;
ACT['rates-now'] = async () => { try { await fetchRates(); } catch (e) { /* status already shown */ } };
ACT['rate-live'] = (el) => commit((d) => { if (d.settings.rates) delete d.settings.rates[el.dataset.c]; });   // removes an old Settings override only; saved entries keep their own rate
ACT['home-cur'] = () => openCurrencyPicker(async (c) => {
  const db = get(); if (c === HOME) return;
  if (!(await confirmDialog(`Show totals in ${c} (${curName(c)}) from now on? Budgets and limits you set will be converted at today’s rate. Nothing else is rewritten.`, 'Change'))) return;
  commit((d) => {
    const k = (rateFor(d, HOME) || 1) / (rateFor(d, c) || 1);
    for (const b of d.budgets) if (!b.deleted && b.amount > 0) { b.amount = Math.round(b.amount * k * 100) / 100; stamp(b); }
    if (d.settings.spendLimit > 0) d.settings.spendLimit = Math.round(d.settings.spendLimit * k);
    d.settings.home = c;
  });
  toast(`Totals are now shown in ${c}.`);
}, { title: 'Home Currency' });
ACT.look = (el) => { setLook({ [el.dataset.k]: el.dataset.v }); window.dispatchEvent(new Event('sukli-render')); };
ACT.coindec = (el) => { commit((d) => { d.settings.coinFull = el.dataset.v === 'full'; }); };
ACT.hidestyle = (el) => { priv.setStyle(el.dataset.v); applyHide(); window.dispatchEvent(new Event('sukli-render')); };
ACT.remind = (el) => { commit((d) => { d.settings.remindDays = +el.dataset.v; }); };
export function settings(db) {
  const s = db.settings;
  const groups = [...new Set(db.categories.filter((c) => !c.deleted && c.kind !== 'income').map((c) => c.group))].sort();
  const curs = [...new Set(db.accounts.filter((a) => !a.deleted).map((a) => a.cur))].filter((c) => c !== HOME);
  const lk = look();
  const cl = s.cloud || {};
  const me = signedIn() ? (session() || {}).user : null;
  return settingsGrouped(`${hdr('Settings')}
    <section><h2>Mode</h2><p class="hint">Simple shows just the basics. Advanced shows everything. Switching never deletes anything you entered.</p>
      <div class="segm" role="group" aria-label="Mode">${button({ label: 'Simple', kind: 'plain', cls: `${appMode(db) === 'simple' ? 'on' : ''}`, act: 'set-mode', pressed: appMode(db) === 'simple', attr: { 'data-v': 'simple' } })}${button({ label: 'Advanced', kind: 'plain', cls: `${appMode(db) === 'advanced' ? 'on' : ''}`, act: 'set-mode', pressed: appMode(db) === 'advanced', attr: { 'data-v': 'advanced' } })}</div></section>
    ${merchantsSection(db)}
    ${picturesSection()}
    ${undoSection()}
    ${locSection(db)}
    <section><h2>Accounts</h2>
      <p class="hint">Add, edit, hide and delete your accounts, assets and liabilities in one place. Give them tags and choose what counts as Spendable.</p>
      <div class="btnrow left"><a class="btn" href="#/accountset">Manage accounts</a></div></section>
    <section><h2>Categories</h2>
      <p class="hint">Add, rename and delete your expense and income categories, with keywords so the app guesses them.</p>
      <div class="btnrow left"><a class="btn" href="#/categories?k=expense">Expense categories</a><a class="btn ghost" href="#/categories?k=income">Income categories</a></div></section>
    ${(() => { const own = [...new Set([...Object.keys(db.settings.curDec || {}), ...db.accounts.filter((a) => !a.deleted && a.type === 'crypto').map((a) => a.cur)])]; return own.length ? `<section><h2>Coins and Tokens: Decimals</h2><p class="hint">How many decimals to show for coins and tokens (for example MNT as Mantle, or BBSOL).</p>${own.map((c) => selectField({ label: c, cls: 'inline', aria: null, attr: { 'data-curdec': c }, optionsHtml: [2, 4, 6, 8].map((n) => `<option ${CUR[c].dec === n ? 'selected' : ''}>${n}</option>`).join(''), after: '<span>decimals</span>' })).join('')}</section>` : ''; })()}
    ${(() => { const r = nameRules(), groups = new Map(); for (const [a, k] of Object.entries(r.same)) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
      return `<section id="nmatch"><h2>Name Matching</h2>${textField({ label: 'Home stop (optional)', id: 'homeplace', value: s.homePlace || '', placeholder: 'e.g. San Pedro', hint: 'The stop you leave in the morning and come back to in the evening. Left empty, Sukli works it out from your trips.' })}
      ${textField({ label: 'Workplace stop (optional)', id: 'workplace', value: s.workPlace || '', placeholder: 'e.g. Shinagawa', hint: 'Sukli remembers it: on weekday mornings it suggests home to work, and in the evening work to home.' })}<p class="hint">Teach Sukli which names mean the same thing (“starbucks antipolo” and “starbucks tagaytay”) and which do not (“tennis” the sport and “tennis socks”). It also asks when you type a new name that looks like an old one.</p>
      ${button({ label: 'Review similar names', kind: 'ghost', cls: 'wide', act: 'nm-review' })}
      ${button({ label: 'Name map (how names connect)', kind: 'ghost', cls: 'wide', act: 'nm-map' })}
      ${[...groups.entries()].map(([k, as]) => `<div class="nmgroup"><b>${esc(k)}</b><div>${as.filter((a) => a !== k).map((a) => `<span class="chip">${esc(a)} ${button({ label: '×', kind: 'plain', cls: 'x', act: 'nm-forget', aria: `Unlink ${a}`, attr: { 'data-kind': 'same', 'data-v': a } })}</span>`).join('') || '<small class="muted">only itself</small>'}</div></div>`).join('')}
      ${(r.related || []).length ? `<h3>Related (Same Family, Separate)</h3>${r.related.map((k) => `<div class="nmgroup"><span>${esc(k.replace('|', '  ~  '))} <small class="muted">${Math.round(((r.relw || {})[k] ?? 0.6) * 100)}% close</small></span>${button({ label: 'Undo', kind: 'ghost', size: 'sm', act: 'nm-forget', attr: { 'data-kind': 'related', 'data-v': k } })}</div>`).join('')}` : ''}
      ${r.apart.length ? `<h3>Kept Apart</h3>${r.apart.map((k) => `<div class="nmgroup"><span>${esc(k.replace('|', '  ≠  '))}</span>${button({ label: 'Undo', kind: 'ghost', size: 'sm', act: 'nm-forget', attr: { 'data-kind': 'apart', 'data-v': k } })}</div>`).join('')}` : ''}</section>`; })()}
    ${(() => { const st = db.settings, custom = st.customTypes || {}, n = (k) => db.accounts.filter((a) => !a.deleted && a.type === k).length;
      return `<section id="atypes"><h2>Account Types</h2><p class="hint">Rename any type, or add your own, for example "Money owed to me" or "Savings pot". Choose whether a new type is something you have or something you owe.</p>
      ${Object.entries(typeNames).map(([k, l]) => `<div class="field inline"><input data-atype-label="${esc(k)}" value="${esc(l)}" aria-label="Name of ${esc(l)}"><small class="muted">${n(k)} account${n(k) === 1 ? '' : 's'}${custom[k] ? (custom[k].liab ? ' · liability' : ' · asset') : ''}</small>${custom[k] ? `${button({ label: 'Delete', kind: 'ghost', size: 'sm', act: 'atype-del', attr: { 'data-k': k } })}` : ''}</div>`).join('')}
      <div class="field"><span>New account type</span><div class="atyperow"><input id="atype-new" placeholder="e.g. Savings pot" data-noclear="1" aria-label="New account type name"><select id="atype-kind" aria-label="Asset or liability"><option value="asset">Asset (I have)</option><option value="liab">Liability (I owe)</option></select>${button({ label: 'Add', kind: 'primary', size: 'sm', act: 'atype-add' })}</div></div></section>`; })()}
    ${arrangeSection(db)}
    ${addBtnSection(db)}
    <section><h2>Appearance</h2>
      <label class="check"><input type="checkbox" data-act="commas" ${localStorage.getItem('sukli.commas') === '0' ? '' : 'checked'}> Show thousands separators when typing (119,000)</label>
      <p class="hint">These are kept on this device only.</p>
      <div class="field"><span>“Spent each day” chart on Home</span><div class="segm" role="group" aria-label="Chart direction">${[['v', 'Vertical bars'], ['h', 'Horizontal bars']].map(([v, l]) => `${button({ html: `${l}`, kind: 'plain', cls: `${weekMode() === v ? 'on' : ''}`, act: 'week-mode', pressed: weekMode() === v, attr: { 'data-v': v } })}`).join('')}</div></div>
      <div class="field"><span>Tap feedback</span>${(() => { const c = feedbackCfg(); return `<label class="check"><input type="checkbox" data-fb="haptic" ${c.haptic ? 'checked' : ''}> Vibrate a little when I tap</label><label class="check"><input type="checkbox" data-fb="visual" ${c.visual ? 'checked' : ''}> Flash the button I tapped</label><label class="check"><input type="checkbox" data-fb="sound" ${c.sound ? 'checked' : ''}> Soft click sound</label><label class="check"><input type="checkbox" data-fb="overlay" ${c.overlay !== false ? 'checked' : ''}> Real switch on keys, Save and + (iPhone)</label>${button({ label: 'Test the buzz', kind: 'ghost', size: 'sm', act: 'fb-test' })}<label class="check realsw"><input type="checkbox" switch id="fb-realsw" aria-label="Real switch test"> <span>Tap this real switch. You should feel a small tick. If you do, your phone and its System Haptics are fine.</span></label>`; })()}
        <small class="hint">Some iPhones and browsers cannot vibrate, so the flash (and the click, if you turn it on) tells you the tap worked.</small></div>
      <div class="field"><span>Decimals shown for amounts</span>${segBtns('coindec', 'dec', [['2', '2 decimals'], ['full', 'Coins in full']], db.settings.coinFull ? 'full' : '2')}<small class="hint">Only changes how amounts look. Stored amounts and every calculation keep their full precision.</small></div>
      <div class="field"><span>When amounts are hidden (the eye button)</span>${segBtns('hidestyle', 'style', [['dot', 'Dots  ₱•••••'], ['blur', 'Blur']], priv.style)}</div>
      <div class="field"><span>Reminders: cards, loans, bills and money owed to you</span>${segBtns('remind', 'days', [[3, '3 days'], [5, '5 days'], [7, '7 days'], [10, '10 days']], db.settings.remindDays || 5)}
        <small class="hint">How early a reminder appears on Home and in the notification bell before a card, loan, bill or money owed to you is due. A web page cannot send alerts when it is closed, so for phone alerts use “Add reminders to my calendar” on the card’s account page.</small></div>
      <div class="field"><span>Design</span>${segBtns('look', 'design', DESIGNS, look().design === 'legacy' ? 'legacy' : 'theme1')}</div>
      <div class="field"><span>Light or dark</span>${segBtns('look', 'theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], look().theme || 'auto')}<small class="hint">Automatic follows your phone.</small></div>
      <div class="field"><span>Text size</span>${segBtns('look', 'size', SIZES.map(([v, l]) => [v, l]), look().size)}</div>
      <div class="field"><span>More looks</span>${button({ label: 'Open the Style Guide', kind: 'ghost', cls: 'wide', act: 'open-styleguide' })}<small class="hint">Colour palette, page background, fonts, line spacing, cards, corners, buttons, navigation, charts and platform logos are chosen there, with a picture of each option.</small></div></section>
    <section><h2>Currency</h2>
      <div class="field"><span>Home currency (totals are shown in this)</span>${button({ html: `${HOME} · ${esc(curName(HOME))}`, kind: 'ghost', cls: 'wide curbtn', act: 'home-cur' })}</div>
      <p class="hint">Changing it only changes how totals are shown. Your accounts and entries stay in their own currencies, and each entry keeps the rate it had.</p></section>
    <section><h2>Display</h2>
      <label class="check"><input type="checkbox" id="showhome" ${s.showHome === false ? '' : 'checked'}> Show the ${HOME} equivalent next to other currencies</label>
      <p class="hint">For example a ¥1,200 lunch shows a small “≈ ₱…” under it. The eye button at the top hides every amount on screen, handy in public. It is remembered on this device only.</p></section>
    ${REMOVED_UI ? `<section><h2>Cloud Sync</h2>
      <p class="hint">Keeps your phone and your Mac in step through your own free Supabase project. Only you can read your rows. <a href="#" data-act="cloud-setup" class="linkbtn">Set up Supabase (5 minutes)</a></p>
      ${configured() ? '<p class="hint">Project connected (from config.js).</p>' : `${textField({ label: 'Project URL', id: 'c-url', value: cl.url || '', placeholder: 'https://abcdxyz.supabase.co', inputmode: 'url', attr: { 'spellcheck': 'false' } })}
      ${textField({ label: 'Public (anon) key', id: 'c-key', value: cl.key || '', placeholder: 'eyJ…', attr: { 'spellcheck': 'false' } })}`}
      ${me ? `<p>Signed in as <b>${esc(me.email || '')}</b></p>
        <label class="check"><input type="checkbox" id="c-auto" ${cl.auto === false ? '' : 'checked'}> Sync automatically</label>
        <div class="btnrow left">${button({ label: 'Sync now', kind: 'primary', act: 'cloud-sync' })}${button({ label: 'Sign out', kind: 'ghost', act: 'cloud-signout' })}</div>`
      : `${button({ label: 'Continue with Google', kind: 'primary', cls: 'google wide', act: 'cloud-google' })}
        <p class="hint">Needs Google sign-in switched on in your Supabase project once. <a href="#" data-act="google-setup" class="linkbtn">How</a>. Or use email below.</p>
        ${textField({ label: 'Email', id: 'c-email', type: 'email', value: cl.email || '', attr: { 'autocomplete': 'username' } })}
        ${textField({ label: 'Password', id: 'c-pass', type: 'password', attr: { 'autocomplete': 'current-password' } })}
        <div class="btnrow left">${button({ label: 'Sign in', kind: 'primary', act: 'cloud-signin' })}${button({ label: 'Create account', kind: 'ghost', act: 'cloud-signup' })}</div>`}
      <p class="status" id="cloudstatus" role="status">${esc(cloudStatus.text || (me && lastOk() ? 'Last synced ' + new Date(lastOk()).toLocaleString() : ''))}</p></section>
` : ''}
    ${backupSection(db)}
    ${REMOVED_UI ? `<section><h2>Google Backup (Optional)</h2>
      <p class="hint">Backs up to a private, hidden folder in your own Google Drive and keeps both your phones in step. Nothing else in your Drive is touched. <a href="#" data-act="gsetup" class="linkbtn">How to get a client ID</a></p>
      ${textField({ label: 'Google client ID', id: 'clientid', value: s.driveClientId, placeholder: '1234-abc.apps.googleusercontent.com', attr: { 'spellcheck': 'false' } })}
      <label class="check"><input type="checkbox" id="autosync" ${s.autoSync ? 'checked' : ''}> Back up automatically after changes</label>
      <div class="btnrow left">${button({ label: 'Back up now', kind: 'primary', act: 'sync' })}</div>
      <p class="status" id="syncstatus" role="status">${esc(syncStatus.text || (s.lastSync ? 'Last backup ' + new Date(s.lastSync).toLocaleString() : 'Not backed up yet.'))}</p></section>` : ''}
    <section><h2>Your Data</h2>
      <div class="btnstack">
        <label class="btn ghost filebtn">Import CSV (Bluecoins or Sukli)<input type="file" id="file-bc" accept=".csv,text/csv" hidden></label>
        ${button({ label: 'Export Sukli CSV (all details)', kind: 'ghost', act: 'export-sukli' })}
        ${button({ label: 'Export Bluecoins CSV', kind: 'ghost', act: 'export-csv' })}
        ${button({ label: 'Save backup file (JSON)', kind: 'ghost', act: 'export-json' })}
        ${button({ label: 'Share backup (save to Google Drive or Files)', kind: 'ghost', act: 'export-share' })}
        <label class="btn ghost filebtn">Restore from backup (JSON)<input type="file" id="file-json" accept=".json,application/json" hidden></label></div>
      <p class="hint">The Sukli CSV keeps everything: posted dates, billing period, tags, fees, trips, items, statement and platform details. Only Sukli reads it back; use the Bluecoins CSV for Bluecoins. Importing the same file twice is safe: entries already here are skipped.</p></section>
    <section><h2>Left Out of Cash Outflow</h2>
      <p class="hint">Groups ticked here don’t count as spending in totals and charts (for example trading losses).</p>
      <div class="checks">${groups.map((g) => `<label class="check"><input type="checkbox" data-act="exclude" data-g="${esc(g)}" ${s.excludeGroups.includes(g) ? 'checked' : ''}> ${esc(g)}</label>`).join('')}</div></section>
    <section><h2>Spending Safety</h2>
      <p class="hint">While you add an expense, Sukli warns you when it gets close to your limit, spends more than comes in, loads up your credit cards, or leaves too little cash for upcoming card payments.</p>
      ${(() => { const c = safetyCfg(db); return `<label class="check"><input type="checkbox" id="ss-on" ${c.on ? 'checked' : ''}> Show warnings when I add an expense</label>
      ${selectField({ label: 'Compare spending and income over', id: 'ss-mode', aria: null, optionsHtml: `<option value="month" ${c.mode !== 'rolling' ? 'selected' : ''}>The calendar month</option><option value="rolling" ${c.mode === 'rolling' ? 'selected' : ''}>The last 30 days</option>` })}
      ${textField({ label: `My spending limit for that period (${HOME}, 0 = none)`, id: 'ss-limit', inputmode: 'decimal', value: String(c.limit || ''), placeholder: '0' })}
      ${textField({ label: 'Warn me at this % of the limit or budget', id: 'ss-warn', inputmode: 'numeric', value: c.warnPct })}
      ${textField({ label: 'Warn when card balances are more than this % of income', id: 'ss-card', inputmode: 'numeric', value: c.cardPct })}
      <div class="field"><span>Essentials (kept as cash for upcoming card payments)</span><div class="chips">${groups.map((g) => `<label class="chip ${((c.essentials || []).includes(g)) ? 'on' : ''}"><input type="checkbox" data-ess="${esc(g)}" ${((c.essentials || []).includes(g)) ? 'checked' : ''} hidden>${esc(g)}</label>`).join('')}</div><small class="hint">Leave all unselected to let Sukli guess (food, transport, rent, utilities, health).</small></div>`; })()}
    </section>
    <section><h2>Exchange Rates</h2>
      <label class="check"><input type="checkbox" id="liverates" ${s.liveRates === false ? '' : 'checked'}> Update rates automatically (free, about once a day)</label>
      <div class="btnrow left">${button({ label: 'Update now', kind: 'ghost', size: 'sm', act: 'rates-now' })}</div>
      <p class="status" id="ratesstatus" role="status">${esc(ratesStatus.text || (s.live ? 'Last updated ' + new Date(s.live.ts).toLocaleString() : 'Not updated yet.'))}</p>
      <p class="hint">These are today’s rates, used to suggest a rate for a new entry and to value your accounts today. <b>Each entry saves its own rate</b> (you can type one inside the entry with “Exchange Rate”), so nothing here changes an entry you already saved, and typed rates are never collected here. ${esc(RATE_CREDIT)}.</p>
      ${curs.map((c) => `<div class="ratebox">${fxBlockHtml({ from: c, to: HOME, amount: 0, rate: homeFx(db, c), plain: true, db })}</div>`).join('')}
      ${(() => { const old = Object.keys(s.rates || {}).filter((c) => s.rates[c] > 0); return old.length ? `<div class="oldrates"><h3>Rates Typed Here Before</h3><p class="hint">An older version let you type a rate here. These still replace the live rate for new entries and today’s balances. Removing one does not change any saved entry.</p>${old.map((c) => `<div class="oldrate"><span>1 ${esc(c)} = ${rateTxt(homeFx(db, c))} ${esc(HOME)}</span>${button({ label: 'Remove', kind: 'ghost', size: 'sm', act: 'rate-live', attr: { 'data-c': c } })}</div>`).join('')}</div>` : ''; })()}
    </section>
    <section><h2>Glossary</h2><p class="hint">What the words mean: accounts, cards (statement, billing period, posted date), interest, investments, and common words on Japanese receipts with kanji, romaji and English.</p><div class="btnrow left">${button({ label: 'Open the glossary', kind: 'ghost', act: 'glossary' })}</div></section>
    ${yearlySection(db)}
    <section><h2>Style Guide</h2><p class="hint">Every button, field and card the app is made of, on one page. Mostly useful for checking how a change looks.</p><div class="btnrow left">${button({ label: 'Open the Style Guide', kind: 'ghost', act: 'open-styleguide' })}</div></section>
    <section><h2>Model Computation Guide</h2><p class="hint">How every model in the app works (purpose, maths, data, limits, status), plus the numbers the forecasts are using right now.</p><div class="btnrow left">${button({ label: 'Open the Model Computation Guide', kind: 'ghost', act: 'open-modelguide' })}</div></section>
    <section><h2>Models Lab</h2><p class="hint">Runs regression, forecasting, clustering, anomaly detection and Monte Carlo models on your own data. Read only; nothing changes.</p><div class="btnrow left">${button({ label: 'Open the Models Lab', kind: 'ghost', act: 'open-modelslab' })}</div></section>
    ${errlogSection()}
    <section><h2>Put It on Your Phone</h2><p class="hint">iPhone: open this page in Safari, tap Share, then Add to Home Screen. Android: open the browser menu and choose Install app. It then works without a connection.</p></section>
    <section><h2>Erase</h2>${button({ label: 'Erase everything on this device', kind: 'danger-ghost', act: 'erase' })}
      <p class="hint">Backups in your Google Drive are not touched.</p></section>`);
}
export function bindSettings() {
  for (const [id, k] of [['c-url', 'url'], ['c-key', 'key'], ['c-email', 'email']]) {
    const el = document.getElementById(id);
    if (el) el.onchange = () => commitQuiet((d) => { d.settings.cloud = { ...(d.settings.cloud || {}), [k]: el.value.trim() }; });
  }
  const ssSave = () => commit((d) => {
    const g = (id) => document.getElementById(id);
    d.settings.safety = { on: g('ss-on').checked, mode: g('ss-mode').value, limit: Math.max(0, parseFloat(g('ss-limit').value) || 0), warnPct: Math.min(100, Math.max(1, parseInt(g('ss-warn').value, 10) || 80)),
      cardPct: Math.max(1, parseInt(g('ss-card').value, 10) || 50), essentials: [...document.querySelectorAll('[data-ess]')].filter((x) => x.checked).map((x) => x.dataset.ess) };
  });
  for (const id of ['ss-on', 'ss-mode', 'ss-limit', 'ss-warn', 'ss-card']) { const e = document.getElementById(id); if (e) e.onchange = ssSave; }
  document.querySelectorAll('[data-ess]').forEach((e) => { e.onchange = ssSave; });
  const lr = document.getElementById('liverates');
  if (lr) lr.onchange = () => commit((d) => { d.settings.liveRates = lr.checked; });
  const sh = document.getElementById('showhome');
  if (sh) sh.onchange = () => commit((d) => { d.settings.showHome = sh.checked; });
  const ca = document.getElementById('c-auto');
  if (ca) ca.onchange = () => commit((d) => { d.settings.cloud = { ...(d.settings.cloud || {}), auto: ca.checked }; });
  const hp = document.getElementById('homeplace');
  const wp = document.getElementById('workplace');
  if (wp) wp.onchange = () => commitQuiet((d) => { d.settings.workPlace = wp.value.trim(); });
  if (hp) hp.onchange = () => commitQuiet((d) => { d.settings.homePlace = hp.value.trim(); });
  const cid = document.getElementById('clientid');
  if (cid) cid.onchange = () => commitQuiet((d) => { d.settings.driveClientId = cid.value.trim(); });
  const as = document.getElementById('autosync');
  if (as) as.onchange = () => commit((d) => { d.settings.autoSync = as.checked; });
  const bc = document.getElementById('file-bc');
  if (bc) bc.onchange = async () => {
    const file = bc.files[0]; if (!file) return;
    try {
      const text = await file.text();
      const pv = previewImport(get(), text);
      const choice = await confirmImport(pv);
      if (!choice) { bc.value = ''; return; }
      let st;
      commit((d) => { st = importBluecoins(d, text, choice); });
      window.dispatchEvent(new Event('sukli-latest'));
      toast(`Imported ${st.added} entries, skipped ${st.skipped} already here. ${st.accounts} new accounts. Existing accounts were not changed.${st.trades ? ` ${st.trades} buy/sell/convert ${st.trades > 1 ? 'entries were' : 'entry was'} set up as trades again.` : ''}${st.openingFilled ? ` Filled ${st.openingFilled} empty opening balance${st.openingFilled > 1 ? 's' : ''}.` : ''}${st.noOpening ? ` ${st.noOpening} accounts have no opening balance in this file; set it in the account if their balance looks off.` : ''}`, { ms: 12000 });
      if (st.accounts) openAccountSetup();
    } catch (e) { toast(e.message, { ms: 9000 }); }
    bc.value = '';
  };
  const js = document.getElementById('file-json');
  if (js) js.onchange = async () => {
    const file = js.files[0]; if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      if (!obj || !obj.v || !Array.isArray(obj.txs)) throw new Error('That does not look like a backup from this app.');
      if (!(await confirmDialog('Replace everything on this device with the backup? Entries not in the backup will be lost.', 'Replace', true))) return;
      obj.settings = { ...emptyDb().settings, ...obj.settings, driveClientId: get().settings.driveClientId, cloud: get().settings.cloud };
      replaceAll(obj); toast('Backup restored.');
    } catch (e) { toast(e.message || 'Could not read that file.', { ms: 8000 }); }
    js.value = '';
  };
}
function readCloudFields() {
  const v = (id) => (document.getElementById(id) || { value: '' }).value.trim();
  commitQuiet((d) => { d.settings.cloud = { ...(d.settings.cloud || {}), url: v('c-url'), key: v('c-key'), email: v('c-email') }; });
  return { email: v('c-email'), pass: (document.getElementById('c-pass') || { value: '' }).value };
}
async function cloudAuth(fn) {
  const { email, pass } = readCloudFields();
  if (!email || !pass) { toast('Enter your email and a password (at least 6 characters).'); return; }
  try { await fn(email, pass); await cloudSync(); toast('Signed in and synced.'); } catch (e) { toast(e.message, { ms: 10000 }); }
  window.dispatchEvent(new Event('sukli-render'));
}
ACT['cloud-signin'] = () => cloudAuth(signIn);
ACT['cloud-signup'] = () => cloudAuth(signUp);
ACT['cloud-signout'] = () => { signOut(); window.dispatchEvent(new Event('sukli-render')); };
ACT['cloud-sync'] = async () => { try { await cloudSync(); toast('Synced.'); } catch (e) { toast(e.message, { ms: 10000 }); } };
ACT['cloud-setup'] = () => {
  const s2 = sheet(`<ol class="steps">
    <li>Go to <b>supabase.com</b>, sign up (free), and press <b>New project</b>. Pick a name, a database password (save it somewhere), and the region closest to you.</li>
    <li>When it finishes, open <b>SQL Editor</b>, paste the setup script below, and press <b>Run</b>.</li>
    <li>Open <b>Project Settings, API</b>. Copy the <b>Project URL</b> and the <b>anon public</b> key into the two boxes here.</li>
    <li>Optional: under <b>Authentication, Providers, Email</b>, turn off <b>Confirm email</b>, so you can sign in straight away.</li>
    <li>Enter your email and a password here and press <b>Create account</b>. Do the same sign-in on your phone.</li></ol>
    <pre class="sql" id="sqltext">${esc(SETUP_SQL)}</pre>
    <div class="btnrow left">${button({ label: 'Copy the script', kind: 'primary', id: 'copysql' })}</div>
    <p class="hint">The public key is safe to keep in the app: the database rule in the script is what keeps your rows private. Free projects pause after a week with no use, and you restore them with one click in the dashboard.</p>`, { title: 'Set Up Supabase', wide: true });
  s2.el.querySelector('#copysql').onclick = async () => { try { await navigator.clipboard.writeText(SETUP_SQL); toast('Copied.'); } catch { toast('Select the script and copy it by hand.'); } };
};
ACT.sync = async () => {
  const cid = document.getElementById('clientid');
  if (cid && cid.value.trim() !== get().settings.driveClientId) commitQuiet((d) => { d.settings.driveClientId = cid.value.trim(); });
  try { await syncNow({ interactive: true }); toast('Backed up to Google Drive.'); } catch (e) { toast(e.message, { ms: 9000 }); }
};
ACT['export-sukli'] = () => download(`sukli-full-${fileStamp()}.csv`, exportSukliCSV(get()));
ACT['export-csv'] = () => download(`sukli-${fileStamp()}.csv`, exportCSV(get()));
ACT['export-share'] = async () => {
  const name = `sukli-backup-${fileStamp()}.json`, json = JSON.stringify({ ...get(), settings: { ...get().settings, driveClientId: '' } });
  try { const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Sukli Backup' }); toast('Choose Google Drive or Files to keep it.'); return; } }
  catch (e) { if (e && e.name === 'AbortError') return; }
  download(name, json, 'application/json'); toast('Your phone cannot share files from here, so the backup was downloaded instead.', { ms: 6000 });
};
ACT['fb-test'] = () => {
  testBuzz(); const v = iosVersion();
  toast(v && (v.major > 26 || (v.major === 26 && v.minor >= 5))
    ? `This is iOS ${v.major}.${v.minor}. From iOS 26.5 Apple reportedly lets only a real tap on a switch tick, so a web page cannot trigger it. Try the real switch below; the flash still shows each tap.`
    : v ? `This is iOS ${v.major}.${v.minor}. If you felt nothing: Settings › Sounds & Haptics › System Haptics must be on, and Safari only ticks inside a tap. Try the real switch below.`
    : 'If you felt nothing: this browser may not support vibration. On iPhone, turn on Settings › Sounds & Haptics › System Haptics.', { ms: 11000 });
};
// saves into the remembered folder when there is one (see backupfolder.js); otherwise a save dialog that opens at the last place used, otherwise a plain download. Returns false when the person cancelled.
ACT['export-json'] = async () => {
  const name = `sukli-backup-${fileStamp()}.json`, json = JSON.stringify({ ...get(), settings: { ...get().settings, driveClientId: '' } });
  const r = await saveBackupFile(name, json);
  if (r.where === 'cancel') return false;
  if (r.where === 'folder') toast(`Backup saved to "${r.folder}".`);
  else if (r.where === 'picker') toast('Backup saved.');
  else download(name, json, 'application/json');
  return true;
};
ACT.exclude = (el) => commit((d) => {
  const set = new Set(d.settings.excludeGroups);
  el.checked ? set.add(el.dataset.g) : set.delete(el.dataset.g);
  d.settings.excludeGroups = [...set];
});
ACT.erase = async () => {
  if (!(await confirmDialog('Erase all entries, accounts and settings on this device? Download a backup first if you might want them back.', 'Erase everything', true))) return;
  const keep = get().settings.driveClientId, keepCloud = get().settings.cloud;
  const fresh = emptyDb(); fresh.settings.driveClientId = keep; fresh.settings.cloud = keepCloud;
  replaceAll(fresh); toast('Everything on this device was erased.');
};
ACT['cloud-google'] = async () => { try { readCloudFields(); await flush(); signInWithGoogle(); } catch (e) { toast(e.message, { ms: 8000 }); } };
ACT['google-setup'] = () => sheet(`<ol class="steps">
  <li>Open <b>console.cloud.google.com</b>, make (or reuse) a project, then <b>Google Auth Platform, Clients, Create client</b>. Type <b>Web application</b>.</li>
  <li><b>Authorised JavaScript origins</b>: your app address, for example <b>https://your-name.pages.dev</b> (no path at the end).</li>
  <li><b>Authorised redirect URIs</b>: the callback address Supabase shows on its Google page, like <b>https://abcdxyz.supabase.co/auth/v1/callback</b>.</li>
  <li>Copy the <b>Client ID</b> and <b>Client secret</b>. In Supabase open <b>Authentication, Sign In / Providers, Google</b>, turn it on and paste both.</li>
  <li>In Supabase open <b>Authentication, URL Configuration</b>. Set <b>Site URL</b> to your app address and add the same address under <b>Redirect URLs</b>.</li>
  <li>Back here press <b>Continue with Google</b>. Do the same on every device: no export or import.</li></ol>
  <p class="hint">Tip: put your Supabase URL and public key into <b>config.js</b> before you deploy, and no device needs anything pasted.</p>`, { title: 'Set Up Google Sign-In', wide: true });
ACT.gsetup = () => sheet(`<ol class="steps">
  <li>Open <b>console.cloud.google.com</b>, create a project (free, no card needed to my knowledge).</li>
  <li>Search “Google Drive API” and press <b>Enable</b>.</li>
  <li>Go to <b>APIs &amp; Services → OAuth consent screen</b>. Choose External, fill in an app name and your email, and under <b>Test users</b> add your own Google address.</li>
  <li>Go to <b>Credentials → Create credentials → OAuth client ID</b>, type <b>Web application</b>. Under <b>Authorised JavaScript origins</b> add the exact address where this app is hosted (for example <b>https://your-name.netlify.app</b>).</li>
  <li>Copy the client ID it shows and paste it here, then press <b>Back up now</b> and approve access.</li></ol>
  <p class="hint">The app asks only for its own hidden folder (drive.appdata). Google may ask you to sign in again from time to time; if auto-backup stops, tap Back up now.</p>`, { title: 'Get a Google Client ID' });

ACT.commas = (el) => { try { localStorage.setItem('sukli.commas', el.checked ? '1' : '0'); } catch { /* ignore */ } };
document.addEventListener('change', (e) => { const c = e.target.dataset && e.target.dataset.curdec; if (c) { const n = +e.target.value; commit((d) => { d.settings.curDec = { ...(d.settings.curDec || {}), [c]: n }; }); CUR[c].dec = n; } });

ACT['atype-add'] = () => {
  const name = (document.getElementById('atype-new').value || '').trim(), liab = document.getElementById('atype-kind').value === 'liab';
  if (!name) { toast('Type a name for the new account type.'); return; }
  if (Object.values(typeNames).some((l) => l.toLowerCase() === name.toLowerCase())) { toast('That name is already used.'); return; }
  const key = 'c_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) + '_' + Math.random().toString(36).slice(2, 5);
  commit((d) => { d.settings.customTypes = { ...(d.settings.customTypes || {}), [key]: { label: name, liab } }; });
  toast(`Added “${name}”. You can pick it when you add or edit an account.`, { ms: 5000 });
};
ACT['atype-del'] = async (el) => {
  const k = el.dataset.k, used = get().accounts.filter((a) => !a.deleted && a.type === k).length;
  if (used) { toast(`${used} account${used === 1 ? ' uses' : 's use'} this type. Change them to another type first.`, { ms: 5000 }); return; }
  if (!(await confirmDialog('Delete this account type?', 'Delete', true))) return;
  commit((d) => { const c = { ...(d.settings.customTypes || {}) }; delete c[k]; d.settings.customTypes = c; const l = { ...(d.settings.typeLabels || {}) }; delete l[k]; d.settings.typeLabels = l; });
};
document.addEventListener('change', (e) => {
  const k = e.target.dataset && e.target.dataset.atypeLabel; if (!k) return;
  const v = e.target.value.trim(); if (!v) { e.target.value = typeNames[k]; return; }
  commit((d) => { d.settings.typeLabels = { ...(d.settings.typeLabels || {}), [k]: v }; });
});

ACT['nm-forget'] = (el) => { commit((d) => forget(d, el.dataset.kind, el.dataset.v)); };
ACT['nm-review'] = () => {
  const db = get(), pairs = similarPairs(db);
  sheet(`<p class="hint">Names that start the same way. For each pair choose Same, Related or Different.</p>${pairs.length ? pairs.map((x) => compareCard(db, x.a, x.b)).join('') : '<p class="empty">Nothing to review. All similar names are decided.</p>'}`, { title: 'Review Similar Names' });
};

ACT['open-styleguide'] = () => { location.hash = '#/styleguide'; };
ACT['open-modelguide'] = () => { location.hash = '#/modelguide'; };
ACT['open-modelslab'] = () => { location.hash = '#/modelslab'; };

// Settings, grouped by what they are for. Advanced items sit in their own folded group.
const SET_GROUPS = [
  ['look', 'Look and Feel', 'Simple or Advanced, tabs, Home cards, colours, text size', ['Mode', 'Tabs and Home Cards', 'Add Button', 'Quick Glance', 'Investments', 'Appearance', 'Display']],
  ['money', 'Money and Alerts', 'Home currency, spending warnings', ['Currency', 'Spending Safety', 'Left Out of Cash Outflow', 'Compare Rates']],
  ['organise', 'Accounts and Names', 'How things are sorted and matched', ['Accounts', 'Categories', 'Merchants', 'Pictures', 'Account Types', 'Name Matching', 'Yearly Events']],
  ['data', 'Backup and Data', 'Undo, reminders, backups, export', ['Undo', 'Backup Reminder', 'Your Data', 'Google Backup (Optional)']],
  ['adv', 'Advanced', 'Most people never need these', ['Exchange Rates', 'Live exchange rates', 'Coins and Tokens: Decimals', 'Cloud Sync', 'Erase']],
  ['help', 'Help', 'Glossary, how every model works, install on your phone', ['Glossary', 'Model Computation Guide', 'Models Lab', 'Style Guide', 'Error Log', 'Put It on Your Phone']],
];
const SET_ICON = { look: 'eye', money: 'wallet', organise: 'tag', data: 'redo', adv: 'gear', help: 'list' };
const SET_OPEN = new Set(['look']);
const SUB_OPEN = new Set((() => { try { return JSON.parse(localStorage.getItem('sukli-ssub') || '[]'); } catch { return []; } })());
document.addEventListener('toggle', (e) => { const g = e.target.dataset && e.target.dataset.ssub; if (g) { if (e.target.open) SUB_OPEN.add(g); else SUB_OPEN.delete(g); try { localStorage.setItem('sukli-ssub', JSON.stringify([...SUB_OPEN])); } catch { /* optional */ } } }, true);
document.addEventListener('toggle', (e) => { const g = e.target.dataset && e.target.dataset.sgroup; if (g) { if (e.target.open) SET_OPEN.add(g); else SET_OPEN.delete(g); } }, true);
const titleCase = (t) => t.split(' ').map((w, i) => (i && ['and', 'or', 'of', 'the', 'to', 'on', 'in'].includes(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
// Find a setting: hides the groups and sections that do not contain the typed words, and opens the ones that do
document.addEventListener('input', (e) => {
  if (!e.target || e.target.id !== 'setfind') return;
  const q = e.target.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean), root = e.target.closest('main, .view, body') || document;
  let any = false;
  root.querySelectorAll('details.sgroup').forEach((g) => {
    const head = (g.querySelector('summary') || {}).textContent || '';
    let hit = 0;
    g.querySelectorAll(':scope > section').forEach((sec) => {
      const t = (sec.textContent + ' ' + head).toLowerCase(), ok = !words.length || words.every((w) => t.includes(w));
      sec.hidden = !ok; if (ok) hit++;
      if (words.length && ok) sec.querySelectorAll('details.ssub').forEach((d) => { d.open = true; });
    });
    g.hidden = !!words.length && !hit; if (words.length && hit) g.open = true;
    if (hit || !words.length) any = true;
  });
  const none = root.querySelector('#setfind-none'); if (none) none.hidden = any;
});
function settingsGrouped(html) {
  const i = html.indexOf('<section'); if (i < 0) return html;
  const head = html.slice(0, i), secs = [...html.slice(i).matchAll(/<section[\s\S]*?<\/section>/g)].map((m) => m[0]);
  const title = (x) => ((x.match(/<h2>([^<]*)<\/h2>/) || [])[1] || '').trim();
  const by = new Map(SET_GROUPS.map((g) => [g[0], []]));
  for (const sec of secs) {
    const t = title(sec), g = SET_GROUPS.find((x) => x[3].includes(t)) || SET_GROUPS.find((x) => x[0] === 'adv');
    let out = sec.replace(/<h2>([^<]*)<\/h2>/, (m, h) => '<h2>' + titleCase(h) + '</h2>');
    if (g[0] === 'look' && t !== 'Mode') out = out.replace(/^(<section[^>]*>)<h2>([^<]*)<\/h2>([\s\S]*)<\/section>$/, (m, open, h, rest) => `${open}<details class="ssub" data-ssub="${esc(h)}" ${SUB_OPEN.has(h) ? 'open' : ''}><summary><h2>${h}</h2></summary>${rest}</details></section>`);   // inside Look and Feel the long sections fold away
    if (['Name Matching', 'Coins and Tokens: Decimals', 'Cloud Sync'].includes(t)) out = out.replace('<section', '<section class="adv-only"').replace('class="adv-only" class="', 'class="adv-only ');
    by.get(g[0]).push(out);
  }
  const ver = `<p class="hint verline" id="appver">Sukli version ${versionText()}</p>`;
  const find = `<div class="setfind">${textField({ id: 'setfind', type: 'search', placeholder: 'Find a setting, e.g. currency, backup, colour', aria: 'Find a setting', cls: 'setfind-f' })}<p class="hint" id="setfind-none" hidden>No setting matches that. Try another word.</p></div>`;
  return head + find + SET_GROUPS.filter((g) => by.get(g[0]).length).map(([k, name, desc]) => `<details class="sgroup" data-sgroup="${k}" ${SET_OPEN.has(k) ? 'open' : ''}><summary><i class="sgico" aria-hidden="true">${ic(SET_ICON[k] || 'gear')}</i><span class="sgtx"><b>${name}</b><small>${desc}</small></span><em class="sgn">${by.get(k).length}</em></summary>${by.get(k).join('')}</details>`).join('') + ver;
}

// ---------------- Arrange tabs and Home cards (Settings) ----------------
export const TAB_DEFS = { home: ['Home', 'home'], ledger: ['Transactions', 'list'], calendar: ['Calendar', 'calendar'], accounts: ['Accounts', 'wallet'], budget: ['Budget', 'pie'], cashflow: ['Cash Flow', 'flow'], outlook: ['Outlook', 'spark'], summary: ['Summary', 'list'], analytics: ['Analytics', 'chart'], invest: ['Invest', 'spark'], debts: ['Debts', 'calc'], owed: ['Owed to You', 'wallet'], reimburse: ['Reimbursement', 'wallet'], savings: ['Savings', 'goal'] };
export const MAX_TABS = 5;
export const DEFAULT_TABS = ['home', 'ledger', 'invest', 'accounts'];
export function tabIds(db) {
  const t = ((db.settings && db.settings.tabs) || []).filter((x, i, a) => TAB_DEFS[x] && a.indexOf(x) === i).slice(0, MAX_TABS);
  return t.length ? t : DEFAULT_TABS;
}
function addBtnSection(db) { const c = addCfg(db), opt = (id, v, l, cur) => `<label class="check"><input type="radio" name="${id}" data-act="${id}" value="${v}" ${cur === v ? 'checked' : ''}> ${l}</label>`;
  return `<section id="addbtn"><h2>Add Button</h2>
    <p class="hint">Choose which window the + button opens, and how clearly it tells you which one you are in, so income is not entered as an expense by accident.</p>
    <h3>The + button opens</h3>${START_CHOICES.map(([v, l]) => opt('add-start', v, l, c.start)).join('')}
    <h3>The + button looks like</h3>${opt('add-fab', 'plain', 'A plain +', c.fab)}${opt('add-fab', 'type', 'A + with the type written under it, in that type\'s colour (Expense, Income or Transfer)', c.fab)}
    <h3>Inside the entry window</h3>
    <label class="check"><input type="checkbox" data-act="add-banner" ${c.banner ? 'checked' : ''}> Colour the Expense, Income and Transfer labels in the entry window: red, green and blue</label>
    <label class="check"><input type="checkbox" data-act="add-savelabel" ${c.confirmSave ? 'checked' : ''}> Name the type on the Save button (Save expense, Save income...)</label>
  </section>
  ${glanceSection(db)}
  <section id="ratecmp"><h2>Compare Rates</h2>
    <p class="hint">Savings and earning options side by side (government savings, time deposits, crypto earn), each with its source and the date it was read.</p>
    <div class="btnrow left">${button({ label: 'Open Compare Rates', kind: 'ghost', act: 'open-rates' })}</div>
  </section>
  <section id="itempr"><h2>Item Prices</h2>
    <p class="hint">What one of each item costs, shop by shop, from the items on your entries.</p>
    <div class="btnrow left">${button({ label: 'Open Item Prices', kind: 'ghost', act: 'open-itemprices' })}</div>
  </section>
  <section id="invset"><h2>Investments</h2>
    <p class="hint">Which tab each platform opens on when you come to Investments. Platforms with only one wallet have no tabs.</p>
    ${[['overview', 'Overview (all wallets of the platform added together)'], ['spot', 'Spot'], ['last', 'The tab I used last']].map(([v, l]) => opt('inv-open', v, l, (db.settings || {}).invOpen || 'overview')).join('')}
  </section>`; }
function glanceSection(db) { const c = glanceCfg(db), opt = (id, v, l, cur) => `<label class="check"><input type="radio" name="${id}" data-act="${id}" value="${v}" ${cur === v ? 'checked' : ''}> ${l}</label>`;
  return `<section id="glance"><h2>Quick Glance</h2>
    <p class="hint">A short card when you open the app: one thing worth knowing, like your daily average, a card bill coming up, a budget running low or a balance that looks wrong. It saves you from digging through screens.</p>
    <label class="check"><input type="checkbox" data-act="glance-on" ${c.on ? 'checked' : ''}> Show a Quick Glance when I open the app</label>
    <h3>How often</h3>${opt('glance-freq', 'daily', 'The first time I open the app each day', c.freq)}${opt('glance-freq', 'open', 'Every time I open the app', c.freq)}
    <h3>What it may talk about</h3>${Object.entries(GLANCE_TOPICS).map(([k, l]) => `<label class="check"><input type="checkbox" data-act="glance-topic" data-k="${k}" ${c.topics[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}
    <label class="check"><input type="checkbox" data-act="glance-charts" ${c.charts ? 'checked' : ''}> Include small charts</label>
    ${Object.keys(c.mute).length ? `<p class="hint">Stopped: ${Object.keys(c.mute).map((k) => esc(GLANCE_KINDS[k] || k)).join(', ')}.</p><div class="btnrow left">${button({ label: 'Allow them again', kind: 'ghost', act: 'glance-unmute' })}</div>` : ''}
    <div class="btnrow left">${button({ label: 'Show me one now', kind: 'ghost', act: 'glance-now' })}</div>
  </section>`; }
const gset = (fn) => commit((d) => { d.settings.glance = { ...glanceCfg(d), ...(d.settings.glance || {}) }; fn(d.settings.glance); });
ACT['glance-on'] = (el) => gset((g) => { g.on = !!el.checked; });
ACT['glance-freq'] = (el) => gset((g) => { g.freq = el.value; });
ACT['glance-topic'] = (el) => gset((g) => { g.topics = { ...(g.topics || {}), [el.dataset.k]: !!el.checked }; });
ACT['glance-charts'] = (el) => gset((g) => { g.charts = !!el.checked; });
ACT['glance-unmute'] = () => gset((g) => { g.mute = {}; });
ACT.glancebell = () => { if (!showGlance({ reopen: true })) toast('Nothing to show yet. Add a few more entries and check back.'); };
ACT['glance-now'] = () => { if (!showGlance({ force: true })) toast('Nothing to show right now. Turn on more topics, or add a few more entries.'); };
ACT['open-itemprices'] = () => { location.hash = '#/itemprices'; };
ACT['open-rates'] = () => { location.hash = '#/rates'; };
ACT['add-start'] = (el) => commit((d) => { d.settings.addStart = el.value; });
ACT['add-fab'] = (el) => commit((d) => { d.settings.addFab = el.value; });
ACT['add-banner'] = (el) => commit((d) => { d.settings.addBanner = !!el.checked; });
ACT['add-savelabel'] = (el) => commit((d) => { d.settings.addSaveLabel = !!el.checked; });
ACT['inv-open'] = (el) => commit((d) => { d.settings.invOpen = el.value; });
function arrangeSection(db) {
  const tb = tabIds(db), more = Object.keys(TAB_DEFS).filter((x) => !tb.includes(x)), lay = homeLayout(db);
  const mv = (kind, id, i, n) => `<span class="mv">${button({ label: '↑', kind: 'ghost', size: 'sm', act: 'arr-up', aria: 'Move up', attr: { 'data-kind': kind, 'data-id': id }, disabled: i === 0 })}${button({ label: '↓', kind: 'ghost', size: 'sm', act: 'arr-down', aria: 'Move down', attr: { 'data-kind': kind, 'data-id': id }, disabled: i === n - 1 })}</span>`;
  return `<section id="arrange"><h2>Tabs and Home Cards</h2>
    <p class="hint">The bottom bar holds up to 5 tabs, with the + button always in the middle. Anything not in the bar is still reachable from Home and the menus.</p>
    <h3>Bottom Tabs (${tb.length}/${MAX_TABS})</h3>
    ${tb.map((id, i) => `<div class="arow"><span>${ic(TAB_DEFS[id][1])} ${TAB_DEFS[id][0]}</span>${mv('tab', id, i, tb.length)}${button({ label: 'Remove', kind: 'ghost', size: 'sm', act: 'arr-tab-off', attr: { 'data-id': id }, disabled: tb.length <= 2 })}</div>`).join('')}
    ${more.length ? `<p class="hint">Add to the bar${tb.length >= MAX_TABS ? ' (remove one first)' : ''}:</p><div class="btnrow left">${more.map((id) => button({ label: `+ ${TAB_DEFS[id][0]}`, kind: 'ghost', size: 'sm', act: 'arr-tab-on', attr: { 'data-id': id }, disabled: tb.length >= MAX_TABS })).join('')}</div>` : ''}
    <label class="check menudup"><input type="checkbox" data-act="menu-dup" ${((db.settings || {}).menuDupes) ? 'checked' : ''}> Also show Home, Entries, Calendar and Accounts in the burger menu <small class="muted">(they are already in the bottom bar, so they are left out by default)</small></label>
    <h3>Home Cards, Top to Bottom</h3>
    ${lay.order.map((id, i) => { const nm = (HOME_SECTIONS.find((x) => x[0] === id) || [])[1], off = lay.hidden.includes(id);
      return `<div class="arow ${off ? 'off' : ''}"><label class="check"><input type="checkbox" data-act="arr-show" data-id="${id}" ${off ? '' : 'checked'}> ${esc(nm)}${SIMPLE_HIDDEN.includes(id) ? ' <small class="muted">(not shown in Simple mode)</small>' : ''}</label>${mv('home', id, i, lay.order.length)}</div>`; }).join('')}
    ${button({ label: 'Put tabs and cards back to normal', kind: 'ghost', cls: 'wide', act: 'arr-reset' })}</section>`;
}
const moveIn = (arr, id, dir) => { const i = arr.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= arr.length) return arr; const a = [...arr]; [a[i], a[j]] = [a[j], a[i]]; return a; };
ACT['arr-up'] = (el) => arrMove(el, -1);
ACT['arr-down'] = (el) => arrMove(el, 1);
function arrMove(el, dir) {
  const db = get(), id = el.dataset.id;
  commit((d) => { d.settings = d.settings || {};
    if (el.dataset.kind === 'tab') d.settings.tabs = moveIn(tabIds(d), id, dir);
    else d.settings.homeLayout = { ...homeLayout(d), order: moveIn(homeLayout(d).order, id, dir) }; });
}
ACT['arr-tab-off'] = (el) => commit((d) => { d.settings.tabs = tabIds(d).filter((x) => x !== el.dataset.id); });
ACT['arr-tab-on'] = (el) => commit((d) => { const t = tabIds(d); if (t.length < MAX_TABS) d.settings.tabs = [...t, el.dataset.id]; });
ACT['arr-show'] = (el) => commit((d) => { const L = homeLayout(d), id = el.dataset.id; d.settings.homeLayout = { order: L.order, hidden: el.checked ? L.hidden.filter((x) => x !== id) : [...L.hidden, id] }; });
ACT['menu-dup'] = (el) => commit((d) => { d.settings.menuDupes = !!el.checked; });
ACT['arr-reset'] = () => commit((d) => { delete d.settings.tabs; delete d.settings.homeLayout; });

// ---------------- Spending against the income you expect this month ----------------
// expected income = what you set yourself, else the middle value of the last 3 months that had income; never less than what already came in
export function projIncome(db, ym) {
  const got = totals(db, ym, 'income').total, own = +((db.settings || {}).projIncome) || 0;
  if (own > 0) return { v: Math.max(own, got), got, own: true };
  const prev = [1, 2, 3, 4, 5, 6].map((i) => totals(db, shiftMonth(ym, -i), 'income').total).filter((x) => x > 0).slice(0, 3).sort((a, b) => a - b);
  const typ = prev.length ? prev[Math.floor(prev.length / 2)] : 0;
  return { v: Math.max(typ, got), got, own: false, typ };
}
function projPie(db) {
  const ym = ui.month, out = totals(db, ym), pi = projIncome(db, ym), inc = pi.v, spent = out.total;
  if (!(inc > 0)) return coll('h-proj', 'Spending vs Expected Income', `<p class="empty">No income yet.</p>${button({ label: 'Set my expected monthly income', kind: 'ghost', act: 'proj-set' })}`);
  const slices = groupSlices([...out.by.entries()].sort((a, b) => b[1] - a[1]), 6);
  const left = inc - spent, over = left < 0, den = Math.max(inc, spent);
  const whole = over || !(left > 0) ? slices : [...slices, { key: '_left', label: 'Left', v: left, color: 'var(--rule)', free: true }];
  PIES.proj = () => ({ title: 'Spending vs Expected Income', slices: whole, den, base: inc, center: [`${Math.round((spent / inc) * 100)}%`, 'of income'], of: 'of expected income',
    detail: (x) => (x.free ? `<p class="hint">Of the ${money(inc)} you expect this month, ${money(spent)} is spent, so this much is still free.</p>` : sliceInside(x)) });
  const track = over ? null : (acc, C) => `<circle cx="70" cy="70" r="52" fill="none" stroke="var(--rule)" stroke-width="26" stroke-dasharray="${Math.max(0, (left / den) * C - 1.2).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 70 70)"></circle>`;
  const pct = Math.round((spent / inc) * 100);
  return coll('h-proj', 'Spending vs Expected Income', `<div class="wentpie figs">${smallPie('proj', `${pct}% of expected income spent. Enlarge the pie`, slices, den, track, `<text x="70" y="68" text-anchor="middle" class="dv">${pct}%</text><text x="70" y="85" text-anchor="middle" class="dl">${over ? 'over income' : 'spent'}</text>`, (v) => `${Math.round((v / inc) * 100)}% of expected income`)}
    <ul class="pielegend"><li><div class="pj"><span>Expected income</span><b>${money(inc)}</b></div></li><li><div class="pj"><span>Came in so far</span><b>${money(pi.got)}</b></div></li><li><div class="pj"><span>Spent</span><b>${money(spent)}</b></div></li><li><div class="pj ${over ? 'bad' : ''}"><span>${over ? 'Over by' : 'Left'}</span><b>${money(Math.abs(left))}</b></div></li></ul></div>
    <p class="hint">${pi.own ? 'Using the income you set.' : pi.typ ? `Expected income is your usual month (middle of your last ${Math.min(3, [1, 2, 3, 4, 5, 6].filter((i) => totals(db, shiftMonth(ym, -i), 'income').total > 0).length)} months with income)${pi.got > pi.typ ? ', raised to what already came in' : ''}.` : 'No earlier months to go on, so this is what came in so far.'} Tap the pie to enlarge it. ${button({ label: 'Set my own', kind: 'link', act: 'proj-set' })}</p>`);
}
ACT['proj-set'] = async () => {
  const cur = (get().settings || {}).projIncome || '';
  const v = await promptDialog('Expected income per month (leave empty to use your usual)', String(cur));
  if (v == null) return; const n = parseFloat(String(v).replace(/,/g, ''));
  commit((d) => { if (n > 0) d.settings.projIncome = n; else delete d.settings.projIncome; });
};

// Shows what an import will add. Existing accounts keep their type; only new ones are listed so each can be checked first.
export function confirmImport(pv) {
  return new Promise((res) => {
    if (!pv.fresh.length) return res({});
    const tn = typeNames;
    const opt = (v) => Object.entries(tn).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const rows = pv.fresh.map((f, i) => `<div class="card my-3"><b>${esc(f.name)}</b> <small class="muted">${esc(f.cur)}</small>
      ${f.like.length ? `<p class="warn my-2">⚠ Looks like your existing account <b>${esc(f.like[0].name)}</b> (${esc(tn[f.like[0].type] || f.like[0].type)}). Use that one so it stays as it is?</p>
        <label class="row"><input type="radio" name="m${i}" value="use" checked> Use existing "${esc(f.like[0].name)}" (type not changed)</label>
        <label class="row"><input type="radio" name="m${i}" value="new"> Create a new account</label>` : ''}
      <label>Type <select data-t="${i}">${opt(f.type)}</select></label></div>`).join('');
    const sh = sheet(`<p>${pv.fresh.length} new account${pv.fresh.length > 1 ? 's' : ''} would be added. Your ${pv.existing} existing accounts are not changed or re-classified.</p>${rows}
      <div class="btnrow">${button({ label: 'Import', kind: 'primary', attr: { 'data-go': true } })}${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-no': true } })}</div>`, { title: 'Check Before Importing', onClose: () => res(null) });
    sh.el.querySelector('[data-no]').onclick = () => { sh.close(); };
    sh.el.querySelector('[data-go]').onclick = () => {
      const types = {}, into = {};
      pv.fresh.forEach((f, i) => {
        types[f.key] = sh.el.querySelector(`[data-t="${i}"]`).value;
        const r = sh.el.querySelector(`input[name=m${i}]:checked`);
        if (f.like.length && r && r.value === 'use') into[f.key] = f.like[0].name + '|' + f.cur;
      });
      sh.silent = true; sh.dispose(); res({ types, into });
    };
  });
}

ACT['set-mode'] = (el) => {
  const v = el.dataset.v === 'simple' ? 'simple' : 'advanced', done = () => { commit((d) => { d.settings.mode = v; }); };
  if (appMode(get()) === v) return;
  let slow = false; try { slow = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* old browser */ }
  if (slow) { done(); toast(v === 'simple' ? 'Simple mode.' : 'Advanced mode. Everything is shown.'); return; }
  // a short curtain slides across, the page changes behind it, then it slides away
  const adv = v === 'advanced', c = document.createElement('div'); c.className = `modeswitch ${adv ? 'adv' : 'smp'}`; c.setAttribute('role', 'status');
  const word = adv ? 'Advanced mode' : 'Simple mode', letters = [...word].map((ch, i) => `<i style="--d:${(0.3 + i * 0.045).toFixed(3)}s">${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`).join('');
  c.innerHTML = `<div class="ms-bg" aria-hidden="true">${'<u></u>'.repeat(adv ? 6 : 7)}<s></s></div><div class="ms-in"><b aria-label="${word}">${letters}</b><span>${adv ? 'Everything is shown: interest, loans, investments, tools.' : 'Just the basics. Nothing you entered is removed.'}</span></div>`;
  document.body.appendChild(c); requestAnimationFrame(() => c.classList.add('in'));
  setTimeout(done, 340); setTimeout(() => c.classList.add('out'), 1300); setTimeout(() => c.remove(), 1800);
};
