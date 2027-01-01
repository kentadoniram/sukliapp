import { statCard, priceStats } from './statviews.js';
// Investments tab: crypto grouped by exchange (every coin is its own balance with its own market value), plus investments and
// other financial products such as MP2. First rough version: valuation and structure; buy/sell comes next.
import './realizedpnl.js';
import { hiddenInvLink } from './platform.js';
import { DAY_MS } from './time.js';
import { look } from './appearance.js';
import { platIcon } from './platicons.js';
import { inMarketTab, marketBar } from './market.js';
import { isCoin, coinIcon, flagOf, assetIcon } from './curpicker.js';
import { enhanceSelect, pickAll, pickerList } from './picker.js';
import { tipBtn } from './interest.js';
import { PIES } from './pieview.js';
import { DETAIL, selectBtn, rowBtn } from './investdetail.js';
import { oddsBlock } from './probview.js';
import { addDays } from './rolling.js';
import { INV_RANGES } from './config.js';
import { priceDay, platformDay, zoneFor, zoneLabel } from './timezone.js';
import { openDateOf, groupColor, compact, qtyText, WALLETS, WALLET_INFO, walletOf, accLabel, get, commit, uid, stamp, balances, homeFx, fmt, HOME, CUR, CRYPTO, curName, rateFor, nowStamp, today, findOrAddCategory, factorFor, allCurrencies, ensureCurrency } from './core.js';
import { ACT, sheet, ic, esc, toast, promptDialog, confirmDialog } from './ui.js';
import { hdr, backHdr, coll, ui, smallPie, investCard, t1seg } from './screens.js';
import { openAccountDetail, openAccount } from './accpage.js';
import { tradeBook, STABLES } from './tradecalc.js';
import { pendingReview } from './tradereview.js';
import { tokenPerformance, earnedUnits, openCost, earnedPred } from './tokenperf.js';
import { apyAt } from './earn.js';
import { PLAT_COLORS, PIE_COLORS } from './palette.js';
import { loanChip } from './cryptoloanui.js';
import { button, tabs, segChoice, textField, selectField, areaSwitch } from './components.js';
import { ensureUsdt, TRADING_WALLETS } from './tokens.js';
import { INV, platformChoices, invTabs, CATS, categoryCards, levelTwo, platformCard, productCard, txList, invCalendar } from './invnav.js';
import { lineChart } from './analytics.js';

const live = (l) => l.filter((x) => !x.deleted);
// The Investments tab can show its values in its own currency (Settings: invCur), apart from the home currency used elsewhere.
let invC = HOME, invK = 1, BRK = null;
const f2 = (n, cur, o = {}) => fmt(n, cur, { ...o, dp2: true });   // Investments cards: money always shows exactly 2 decimals
const money = (n) => f2(n * invK, invC);
// what each platform holds in total (shown in the platform switch): { platform -> { total (text, in the Investments currency), n (assets) } }
export function platformSummary(db) {
  setInvCur(db); const bal = balances(db), out = new Map();
  for (const a of db.accounts) { if (a.deleted || a.archived || !inInvest(a) || a.invHidden || !a.exchange) continue; const k = platOf(a), r = out.get(k) || { v: 0, n: 0 }; r.v += val(db, a, bal.get(a.id) || 0); r.n++; out.set(k, r); }
  return new Map([...out].map(([k, r]) => [k, { total: money(r.v), n: r.n }]));
}
function setInvCur(db) { const c = (db.settings && db.settings.invCur) || HOME, r = c === HOME ? 1 : homeFx(db, c); if (c !== HOME && r > 0) { invC = c; invK = 1 / r; } else { invC = HOME; invK = 1; } }
import { inInvest } from './finance.js';
import { bgStyle, pcStyle, wStyle } from './dyn.js';
export { inInvest };
const val = (db, a, v) => v * (homeFx(db, a.cur) || 0);
const priced = (db, a) => a.cur === HOME || (homeFx(db, a.cur) || 0) > 0;
const EXCH = /bybit|bitget|okx|binance|kucoin|mexc|gate\.io|coins\.ph|phantom|metamask|ledger|trust wallet/i;
const rawEx = (a) => a.exchange || (a.noEx ? '' : ((a.name || '').match(EXCH) || [''])[0] ? ((a.name || '').match(EXCH)[0].replace(/^./, (c) => c.toUpperCase())) : '');   // noEx: the user chose None, so the name is not used to guess a platform
const sqp = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// One spelling per platform: "binance", "Binance " and "BINANCE" are the same place. The known name wins, then the most used spelling.
let _canonFor = null, _canon = new Map();
function canonMap() {
  const db = get(), mine = (db.settings && db.settings.platforms) || [], key = db.accounts.length + ':' + db.accounts.map((a) => a.exchange || '').join('|') + '#' + mine.join('|'); if (_canonFor === db.accounts && _canonN === key) return _canon;
  const m = new Map(), cnt = new Map();
  for (const p of PLATFORMS) m.set(sqp(p), p);
  for (const p of mine) m.set(sqp(p), p);
  for (const a of db.accounts) { if (a.deleted) continue; const r = rawEx(a).trim(); if (!r) continue; const k = sqp(r); if (!cnt.has(k)) cnt.set(k, new Map()); cnt.get(k).set(r, (cnt.get(k).get(r) || 0) + 1); }
  for (const [k, spell] of cnt) if (!m.has(k)) m.set(k, [...spell.entries()].sort((x, y) => y[1] - x[1] || (x[0] === x[0].toLowerCase()) - (y[0] === y[0].toLowerCase()))[0][0]);
  _canonFor = db.accounts; _canonN = key; _canon = m; return m;
}
let _canonN = '';
export const exchangeOf = (a) => { const r = rawEx(a).trim(); return r ? canonMap().get(sqp(r)) || r : ''; };
// the existing spelling of a typed platform, or '' when it is new
export const canonPlatform = (typed) => { const t = String(typed || '').trim(); return t ? canonMap().get(sqp(t)) || t : ''; };
// a typed name that is not known but is one slip away from a known one (Binace -> Binance)
export function nearPlatform(typed) {
  const t = sqp(typed); if (t.length < 4 || canonMap().has(t)) return '';
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  for (const [k, v] of canonMap()) if (k !== t && (lev(k, t) <= 1 || (k.length >= 4 && (k.startsWith(t) || t.startsWith(k))))) return v;
  return '';
}
// every platform the user has (used first) plus the popular ones, for pick lists
export function platformNames() {
  const db = get(), used = new Map(); for (const a of db.accounts) { if (a.deleted) continue; const e = exchangeOf(a); if (e) used.set(e, (used.get(e) || 0) + 1); }
  for (const p of (db.settings.platforms || [])) { const e = canonPlatform(p); if (e && !used.has(e)) used.set(e, 0); }
  const u = [...used.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map((x) => x[0]);
  return { used: u, popular: PLATFORMS.filter((p) => !u.includes(p)) };
}
export const ASSET_TYPES = { crypto: 'Cryptocurrency', stock: 'Stocks', etf: 'ETFs', fund: 'Funds', bond: 'Bonds', other: 'Other investments' };
const MARKETS = ['NASDAQ', 'NYSE', 'TSE (Tokyo)', 'KRX (Korea)', 'PSE (Philippines)', 'HKEX', 'Other'];
const PLATFORMS = ['Binance', 'Bybit', 'Bitget', 'OKX', 'Coins.ph', 'Moomoo', 'Interactive Brokers', 'SBI Securities', 'Rakuten Securities', 'Webull', 'COL Financial', 'Kiwoom', 'Toss Securities'];
const assetTypeOf = (a) => a.assetType || (a.type === 'crypto' ? 'crypto' : '');
const isAsset = (a) => !!assetTypeOf(a);
// which of the four Investments categories an account belongs to (crypto / stock market / government bonds / other)
export const catOf = (a) => { const t = assetTypeOf(a); return t === 'crypto' ? 'crypto' : ['stock', 'etf', 'fund'].includes(t) ? 'stock' : t === 'other' ? 'other' : 'gov'; };
export const platOf = (a) => exchangeOf(a) || 'Wallets and other';
// the platform shown in the second section: the one you opened last, otherwise the one holding the most
export function currentPlatform(db) {
  const b = balances(db), tot = new Map();
  for (const a of live(db.accounts).filter(inInvest).filter((x) => !x.invHidden && catOf(x) === 'crypto')) tot.set(platOf(a), (tot.get(platOf(a)) || 0) + val(db, a, b.get(a.id) || 0));
  for (const p of (db.settings.platforms || [])) { const e = canonPlatform(p); if (e && !tot.has(e)) tot.set(e, 0); }
  if (INV.plat && tot.has(INV.plat)) return INV.plat;
  return [...tot.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || '';
}
const gmode = () => { try { const v = localStorage.getItem('sukli-invgroup'); return v === 'type' || v === 'risk' ? v : 'platform'; } catch { return 'platform'; } };
// "By group": how risky or steady a holding is. Automatic by default; the user can set a group (or make a new one) for any ticker.
export const RISK_GROUPS = ['Stablecoins', 'Major coins', 'High-volatility coins', 'Stocks and ETFs', 'Funds and bonds', 'Other'];
const STABLE = [...STABLES, 'EUR'], MAJOR = ['BTC', 'ETH', 'BNB', 'XRP', 'SOL'];
export const riskOf = (db, a) => { const tk = (db.settings.tickers || {})[a.cur] || {}; if (tk.riskGroup) return tk.riskGroup; const t = assetTypeOf(a) || tk.assetType || '';
  if (STABLE.includes(a.cur)) return 'Stablecoins'; if (t === 'stock' || t === 'etf') return 'Stocks and ETFs'; if (t === 'fund' || t === 'bond') return 'Funds and bonds';
  if (t === 'crypto' || a.type === 'crypto') return MAJOR.includes(a.cur) ? 'Major coins' : 'High-volatility coins'; return 'Other'; };
// the dashboard cards (Performance, Per-Token Performance, Fees and Losses, Prediction, Realized Gains) share one card; a switch for each shows or hides it, and each is also collapsible
let PANELS = [], PICKED = {}, PANELS_LAST = [];
const EMPTY = { 'i-perf': 'Nothing with a known price and cost yet. Buy or add an asset and its gain or loss shows here.', 'i-tok': 'No tokens with a balance yet.', 'i-fees': 'No trading fees or losses recorded yet.', 'i-pred': 'No predictions yet.', 'i-gain': 'No sales or interest recorded yet.' };
const DASH = { 'i-perf': 'Performance', 'i-tok': 'Per-Token Performance', 'i-fees': 'Fees and Losses', 'i-pred': 'Prediction', 'i-gain': 'Realized Gains' };
const panel = (id, title, body) => { PANELS.push({ id, title, body }); return ''; };
// which dashboard sections are shown: a list of ids, kept on this device (first time: only Performance)
const dsec = () => { try { const v = JSON.parse(localStorage.getItem('sukli-dpanels') || 'null'); return Array.isArray(v) ? v : null; } catch { return null; } };
const dshown = (list) => { const v = dsec(); return v ? v.filter((id) => list.some((x) => x.id === id)) : [(list.find((x) => x.id === 'i-perf') || list[0]).id]; };
ACT['inv-dsw'] = (el) => { const id = el.dataset.v, cur = dshown(PANELS_LAST), next = [id]; /* one section at a time */ try { localStorage.setItem('sukli-dpanels', JSON.stringify(next)); } catch { /* blocked */ } window.dispatchEvent(new Event('sukli-render')); };
const DSTYLES = [['seg', 'Segmented'], ['tabs', 'Underline tabs'], ['chips', 'Pill chips'], ['drop', 'Dropdown'], ['tiles', 'Icon tiles']];
const DICON = { 'i-perf': '📈', 'i-tok': '🪙', 'i-fees': '🧾', 'i-pred': '🔮', 'i-gain': '💰' };
export { DSTYLES };
// v16.49: the choice is stored as dsel2 so an older saved choice (a list box) no longer applies; the plain segmented control is the default again
const dstyle = () => { const v = look().dsel2; return DSTYLES.some((d) => d[0] === v) ? v : 'seg'; };   // chosen in Style Guide
document.addEventListener('change', (e) => { const el = e.target.closest && e.target.closest('select[data-dsel]'); if (el) ACT['inv-dsw']({ dataset: { v: el.value } }); });
function dashTabs() {
  const list = Object.keys(DASH).map((id) => PANELS.find((x) => x.id === id) || { id, title: DASH[id], body: `<p class="hint">${EMPTY[id]}</p>` }); const any = PANELS.length > 0; PANELS = [];
  if (!any) return '';
  PANELS_LAST = list; const shown = dshown(list);
  const SHORT0 = { 'i-perf': 'Performance', 'i-tok': 'Per-Token', 'i-fees': 'Fees', 'i-pred': 'Prediction', 'i-gain': 'Gains' };
  const stripOld = `<div class="segm dsegm" role="group" aria-label="Choose a section">${list.map((x) => segChoice({ label: SHORT0[x.id], aria: DASH[x.id], on: shown.includes(x.id), act: 'inv-dsw', v: x.id })).join('')}</div>`, chosen = list.filter((x) => shown.includes(x.id));
  const SHORT = { 'i-perf': 'Performance', 'i-tok': 'Per-Token', 'i-fees': 'Fees', 'i-pred': 'Prediction', 'i-gain': 'Gains' };
  const sty = dstyle(), pick = (x) => ({ value: x.id, label: SHORT[x.id], aria: DASH[x.id], on: shown[0] === x.id });
  const alt = sty === 'tabs' ? `<div class="dsel dsel-tabs" role="tablist" aria-label="Choose a section">${list.map((x) => button({ label: SHORT[x.id], kind: 'plain', cls: `dsel-i${shown[0] === x.id ? ' on' : ''}`, act: 'inv-dsw', attr: { 'data-v': x.id, role: 'tab', 'aria-selected': String(shown[0] === x.id), 'aria-label': DASH[x.id] } })).join('')}</div>`
    : sty === 'chips' ? `<div class="dsel dsel-chips" role="group" aria-label="Choose a section">${list.map((x) => button({ label: SHORT[x.id], kind: 'plain', cls: `dsel-i${shown[0] === x.id ? ' on' : ''}`, act: 'inv-dsw', attr: { 'data-v': x.id, 'aria-pressed': String(shown[0] === x.id), 'aria-label': DASH[x.id] } })).join('')}</div>`
    : sty === 'drop' ? `<label class="dsel dsel-drop"><span>Showing</span><select data-dsel aria-label="Choose a section">${list.map((x) => `<option value="${x.id}" ${shown[0] === x.id ? 'selected' : ''}>${esc(DASH[x.id])}</option>`).join('')}</select></label>`
    : sty === 'tiles' ? `<div class="dsel dsel-tiles" role="group" aria-label="Choose a section">${list.map((x) => button({ html: `<span class="dt-ic" aria-hidden="true">${DICON[x.id]}</span><span>${esc(SHORT[x.id])}</span>`, kind: 'plain', cls: `dsel-i${shown[0] === x.id ? ' on' : ''}`, act: 'inv-dsw', attr: { 'data-v': x.id, 'aria-pressed': String(shown[0] === x.id), 'aria-label': DASH[x.id] } })).join('')}</div>` : '';
  const strip = alt || stripOld;
  // Theme 1: no card around the tabs and no card inside them; the chosen section's title becomes a plain heading line and its content runs down the page
  if (look().design === 'theme1') return `<div class="dashcard flat">${coll('d-card', 'Investment Performance', `<div class="dashstrip">${strip}</div>${chosen.map((x) => `<div class="dashbody dashcardsec" data-dsec="${x.id}">${coll('d-' + x.id, x.title, x.body)}</div>`).join('') || '<p class="hint">Choose a section to see it.</p>'}`)}</div>`;   // the whole card opens and closes here too
  const inner = `${strip}
    ${chosen.map((x) => `<div class="dashbody" data-sec="${x.id}">${coll('d-' + x.id, x.title, x.body)}</div>`).join('') || '<p class="hint">Choose a section to see it.</p>'}`;
  return `<div class="dashcard">${coll('d-card', 'Investment Performance', inner)}</div>`;   // the whole card opens and closes
}
// an account type (Spot, Margin, Futures, Options, Earn...) can be switched off per platform in Edit Platform; its accounts then stay out of the Investments tab
export const typeHidden = (db, a) => { const ex = exchangeOf(a); if (!ex) return false; const m = ((db.settings || {}).invHiddenTypes || {})[ex]; return !!m && m.includes(walletOf(a)); };
const OV = '__overview';
const PNL = {};   // the figures behind each Overall PnL row, refreshed on every draw
let freshVisit = true;   // true until the Investments page has drawn once after you arrive
window.addEventListener('hashchange', () => { if (!/^#\/invest/.test(location.hash)) freshVisit = true; });
const wtabs = () => { try { return JSON.parse(localStorage.getItem('sukli-wtab') || '{}'); } catch { return {}; } };
const wsw = () => { try { return JSON.parse(localStorage.getItem('sukli-wsw') || '{}'); } catch { return {}; } };
ACT['inv-wsw'] = (el) => { const ex = el.dataset.ex, w = el.dataset.w, all = wsw(), cur = (window.__wsOn && window.__wsOn[ex]) || all[ex] || [], next = [w];   // one account type at a time
  try { localStorage.setItem('sukli-wsw', JSON.stringify({ ...all, [ex]: next })); } catch { /* blocked */ } window.dispatchEvent(new Event('sukli-render')); };
ACT['inv-group'] = (el) => { try { localStorage.setItem('sukli-invgroup', el.dataset.v); } catch { /* blocked */ } window.dispatchEvent(new Event('sukli-render')); };
const COINS = ['USDT', 'USDC', 'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'TON', 'ADA'];

// the same amount in the other currency (USD, or the home currency when the tab already shows USD)
function altOf(db, n) { const other = invC === 'USD' ? HOME : 'USD', r = other === HOME ? 1 : homeFx(db, other); return r > 0 && other !== invC ? `${f2(n / r, other)}` : ''; }
const emptyOn = () => { try { return localStorage.getItem('sukli-invempty') === '1'; } catch { return false; } };
ACT['inv-empty'] = () => { try { localStorage.setItem('sukli-invempty', emptyOn() ? '0' : '1'); } catch { /* blocked */ } window.dispatchEvent(new Event('sukli-render')); };
// a second line with the same value in USD (or in the home currency when the tab already shows USD)
function eqLine(db, total) {
  const other = invC === 'USD' ? HOME : 'USD', r = other === HOME ? 1 : homeFx(db, other); if (!(r > 0) || other === invC) return '';
  return `<small class="muted">≈ ${f2(total / r, other)} ${esc(other)}</small>`;
}
ACT['inv-cur'] = () => {
  const db = get(), cur = (db.settings && db.settings.invCur) || HOME, ok = (c) => c === HOME || homeFx(db, c) > 0, common = [...new Set([HOME, 'USD', 'USDT', 'JPY', 'KRW', 'PHP', 'EUR', 'HKD'])].filter(ok);
  const opt = (c) => ({ value: c, label: `${c} · ${curName(c)}${c === HOME ? ' (home currency)' : ''}`, group: '' });
  pickerList([...common.map((c) => ({ ...opt(c), group: 'Common' })), ...allCurrencies().filter((c) => ok(c) && !common.includes(c)).map((c) => ({ ...opt(c), group: 'All with a known rate' }))], { value: cur, title: 'Show Investments In',
    onPick: (v) => commit((d) => { d.settings.invCur = v === HOME ? '' : v; }) });
};

// ---------- market value over time (recorded values only) ----------
const platColor = (n) => { let h = 0; for (const c of String(n).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PLAT_COLORS[h % PLAT_COLORS.length]; };
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// the price of a coin in the home currency on a given day: the last price recorded on or before that day (quote currencies at today's rate)
function pxMaker(db, hist) {
  const now = new Map();
  return (a, day) => {
    if (a.cur === HOME) return 1; const h = hist.get(a.cur) || [];
    if (!h.length) return homeFx(db, a.cur) || 0;
    let p = h[0]; for (const q of h) { if (q.date <= day) p = q; else break; }
    const qf = (!p.quote || p.quote === HOME) ? 1 : (now.has(p.quote) ? now.get(p.quote) : (now.set(p.quote, homeFx(db, p.quote) || 0), now.get(p.quote)));
    return p.price * qf; };
}
// Daily PnL of some investment accounts: what the market did to the units you held when the day began.
// units at the end of yesterday x (latest price - price at the end of yesterday). Days follow the platform's own clock (its time zone).
// A coin with no recorded price from before today has no starting point, so it adds nothing and is counted in `missing`.
export function dailyPnl(db, accts, platform) {
  const tickers = db.settings.tickers || {}, hist = new Map();
  for (const a of accts) hist.set(a.cur, ((tickers[a.cur] || {}).history || []).filter((p) => p && p.price > 0 && p.date).slice().sort((x, y) => (x.date + (x.ts || 0) < y.date + (y.ts || 0) ? -1 : 1)));
  const day = platform ? platformDay(db, platform) : localDay(), prev = platform ? platformDay(db, platform, Date.now() - DAY_MS) : localDay(new Date(Date.now() - DAY_MS));
  const b0 = balances(db, prev + ' 23:59:59'), px = pxMaker(db, hist);
  let pnl = 0, base = 0, missing = 0;
  for (const a of accts) {
    const q = b0.get(a.id) || 0; if (Math.abs(q) < 1e-12 || a.cur === HOME) continue;
    const h = hist.get(a.cur) || [], hasBefore = h.some((p) => p.date <= prev);
    if (!hasBefore) { missing++; continue; }
    const p0 = px(a, prev), p1 = px(a, day); pnl += q * (p1 - p0); base += q * p0;
  }
  return { pnl, base, pct: base > 0 ? pnl / base * 100 : null, missing, day };
}
// One point per day on which something was recorded: an entry in an investment account, or a price (live, set by you, or from a trade).
// Value = what you held at the end of that day x the last price recorded on or before that day, in your home currency
// (quote currencies are converted at today's rate, the rate history is not kept). Nothing is estimated between the points.
export function valueSeries(db, only) {
  const items = live(db.accounts).filter(inInvest).filter((a) => !only || only(a)), tickers = db.settings.tickers || {}, ids = new Set(items.map((a) => a.id)), days = new Set([localDay()]);
  for (const t of db.txs) if (!t.deleted && (ids.has(t.acct) || ids.has(t.toAcct))) days.add(String(t.date).slice(0, 10));
  const hist = new Map();
  for (const a of items) { const h = ((tickers[a.cur] || {}).history || []).filter((p) => p && p.price > 0 && p.date).slice().sort((x, y) => (x.date + (x.ts || 0) < y.date + (y.ts || 0) ? -1 : 1)); hist.set(a.cur, h); for (const p of h) days.add(p.date); }
  let list = [...days].filter((d) => d <= localDay()).sort();
  if (list.length > 160) { const step = Math.ceil(list.length / 160); list = list.filter((d, i) => i % step === 0 || i === list.length - 1); }
  const pxAt = pxMaker(db, hist);
  const out = [];
  for (const d of list) { const b = balances(db, d + ' 23:59:59'); let v = 0, any = false; for (const a of items) { const q = b.get(a.id) || 0; if (Math.abs(q) > 1e-12) { any = true; v += q * pxAt(a, d); } } if (any || out.length) out.push({ d, v }); }
  while (out.length && out[0].v === 0) out.shift();
  return out;
}
function miniSvg(pts) {
  if (pts.length < 2) return '';
  const W = 160, H = 64, lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)), X = (i) => 2 + (i / (pts.length - 1)) * (W - 4), Y = (v) => (hi === lo ? H / 2 : H - 4 - ((v - lo) / (hi - lo)) * (H - 8));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${line}L${X(pts.length - 1).toFixed(1)} ${H}L${X(0).toFixed(1)} ${H}Z" fill="var(--iv-rec)" opacity=".14"/><path d="${line}" fill="none" stroke="var(--iv-rec)" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
const RANGES = INV_RANGES;
ACT['inv-graph'] = () => {
  const db = get(); setInvCur(db); const all = valueSeries(db);
  const W = 320, H = 190, PL = 8, PR = 8, PT = 14, PB = 22;
  const s = sheet(`<div id="ivg"></div>`, { title: `Market value in ${invC}`, wide: true });
  let range = 'All', cur = null;
  const pick = () => { const r = RANGES.find((x) => x[0] === range), days = r ? r[1] : 0; if (!days) return all; const cut = localDay(new Date(Date.now() - days * DAY_MS)); const sub = all.filter((p) => p.d >= cut); return sub.length >= 2 ? sub : all.slice(-2); };
  const draw = () => {
    const pts = pick(), box = s.el.querySelector('#ivg');
    if (all.length < 2) { box.innerHTML = `<p class="hint">Not enough history yet. A point is recorded each day something changes: you trade or record activity, you set a price, or live prices load. Come back after a few days and the line will fill in.</p><div class="btnrow">${button({ label: 'Close', kind: 'primary', attr: { 'data-x': true } })}</div>`; box.querySelector('[data-x]').onclick = () => s.close(); return; }
    const vals = pts.map((p) => p.v * invK), lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1, y0 = lo - pad, y1 = hi + pad;
    const t0 = Date.parse(pts[0].d), t1 = Date.parse(pts[pts.length - 1].d) || t0 + 1, X = (d) => PL + ((Date.parse(d) - t0) / ((t1 - t0) || 1)) * (W - PL - PR), Y = (v) => PT + (1 - (v - y0) / (y1 - y0)) * (H - PT - PB);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p.v * invK).toFixed(1)}`).join(''), area = `${line}L${X(pts[pts.length - 1].d).toFixed(1)} ${H - PB}L${X(pts[0].d).toFixed(1)} ${H - PB}Z`;
    const first = pts[0], last = pts[pts.length - 1], ch = (last.v - first.v) * invK, pc = first.v ? (last.v - first.v) / Math.abs(first.v) * 100 : 0;
    const gridY = [0, 0.5, 1].map((f) => { const v = y0 + (y1 - y0) * f; return `<line x1="${PL}" x2="${W - PR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--rule)" stroke-width="1"/><text x="${PL + 2}" y="${(Y(v) - 3).toFixed(1)}" class="ivax">${esc(f2(v, invC))}</text>`; }).join('');
    cur = pts[pts.length - 1];
    box.innerHTML = `<div class="ivseg segm" role="group" aria-label="Range">${RANGES.map(([l]) => segChoice({ label: l, on: l === range, attr: { 'data-rg': l } })).join('')}</div>
      <div class="ivread"><b id="ivv">${esc(f2(last.v * invK, invC))}</b> <small id="ivd" class="muted">${esc(last.d)}</small><br><small id="ivc" class="${ch >= 0 ? 'cg' : 'cr'}">${ch >= 0 ? '+' : '−'}${esc(f2(Math.abs(ch), invC))} (${pc >= 0 ? '+' : '−'}${Math.abs(pc).toFixed(2)}%) since ${esc(first.d)}</small></div>
      <svg id="ivsvg" class="ivchart panY" viewBox="0 0 ${W} ${H}" role="img" aria-label="Market value over time">${gridY}<path d="${area}" fill="var(--iv-rec)" opacity=".12"/><path d="${line}" fill="none" stroke="var(--iv-rec)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts.length <= 60 ? pts.map((p) => `<circle cx="${X(p.d).toFixed(1)}" cy="${Y(p.v * invK).toFixed(1)}" r="2.6" fill="var(--sheet)" stroke="var(--iv-rec)" stroke-width="1.6"/>`).join('') : ''}
        <g id="ivx" hidden><line id="ivxl" y1="${PT}" y2="${H - PB}" stroke="var(--ink2)" stroke-dasharray="3 3"/><circle id="ivxc" r="4.5" fill="var(--iv-rec)" stroke="var(--sheet)" stroke-width="2"/></g>
        <text x="${PL}" y="${H - 6}" class="ivax">${esc(first.d)}</text><text x="${W - PR}" y="${H - 6}" text-anchor="end" class="ivax">${esc(last.d)}</text></svg>
      <small class="muted">Touch or drag the graph to read a day. Each point is a day something was recorded (an entry, or a price you set, traded at or that loaded live): what you held that day times the last price recorded by then. Nothing is estimated between points. Prices in other currencies use today’s exchange rate.</small>
      <ul class="calfacts"><li><span>Highest</span><b>${esc(f2(Math.max(...vals), invC))}</b></li><li><span>Lowest</span><b>${esc(f2(Math.min(...vals), invC))}</b></li><li><span>Points</span><b>${pts.length}</b></li></ul>
      <div class="btnrow">${button({ label: 'Close', kind: 'primary', attr: { 'data-x': true } })}</div>`;
    box.querySelectorAll('[data-rg]').forEach((b) => { b.onclick = () => { range = b.dataset.rg; draw(); }; });
    box.querySelector('[data-x]').onclick = () => s.close();
    const svg = box.querySelector('#ivsvg'), g = box.querySelector('#ivx'), xl = box.querySelector('#ivxl'), xc = box.querySelector('#ivxc');
    const at = (ev) => { const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W; let best = pts[0], bd = 1e9; for (const p of pts) { const d = Math.abs(X(p.d) - px); if (d < bd) { bd = d; best = p; } }
      g.removeAttribute('hidden'); xl.setAttribute('x1', X(best.d)); xl.setAttribute('x2', X(best.d)); xc.setAttribute('cx', X(best.d)); xc.setAttribute('cy', Y(best.v * invK));
      box.querySelector('#ivv').textContent = f2(best.v * invK, invC); box.querySelector('#ivd').textContent = best.d;
      const c2 = (best.v - first.v) * invK, p2 = first.v ? (best.v - first.v) / Math.abs(first.v) * 100 : 0, el = box.querySelector('#ivc'); el.className = c2 >= 0 ? 'cg' : 'cr'; el.textContent = `${c2 >= 0 ? '+' : '−'}${f2(Math.abs(c2), invC)} (${p2 >= 0 ? '+' : '−'}${Math.abs(p2).toFixed(2)}%) since ${first.d}`; };
    svg.addEventListener('pointerdown', at); svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) at(e); });
  };
  draw();
};

// ---------- pie: where your money is (the same donut and legend as the Home pie) ----------
function distribution(db, mode) {
  const bal = balances(db), items = live(db.accounts).filter(inInvest), groups = new Map(); let negSum = 0;
  for (const a of items) {
    const v = val(db, a, bal.get(a.id) || 0); if (v < -0.005) negSum += v; if (!(v > 0.005)) continue;
    const k = !isAsset(a) ? 'Other products' : mode === 'type' ? (ASSET_TYPES[assetTypeOf(a)] || 'Other investments') : mode === 'risk' ? riskOf(db, a) : (exchangeOf(a) || 'Wallets and other');
    if (!groups.has(k)) groups.set(k, { name: k, v: 0, list: [] }); const g = groups.get(k); g.v += v; g.list.push({ a, v });
  }
  const out = [...groups.values()].sort((x, y) => y.v - x.v); out.neg = negSum; return out;
}
// the enlarged "where your money is" pie: grouped by platform, asset type or group
const invPie = (mode) => ({ title: 'Where Your Money Is', mode, modes: [['platform', 'By platform'], ['type', 'By asset type'], ['risk', 'By group']], build: (md) => {
  const db = get(), all = distribution(db, md), total = all.reduce((t, x) => t + x.v, 0), top = all.slice(0, 8), rest = all.slice(8);
  const slices = top.map((x, i) => ({ key: x.name, label: x.name, v: x.v, list: x.list, color: md === 'platform' ? platColor(x.name) : PIE_COLORS[i % PIE_COLORS.length] }));
  if (rest.length) slices.push({ key: '_other', label: 'Everything else', v: rest.reduce((t, x) => t + x.v, 0), list: rest.flatMap((x) => x.list), color: PIE_COLORS[8] });
  const pct = (v) => `${total ? (v / total * 100).toFixed(2) : '0.00'}%`;
  const name = (a) => (a.cur === HOME || a.cur === 'USD' ? a.name : ((db.settings.tickers || {})[a.cur] || {}).ticker || a.cur);
  return { slices, den: total, pct, money, center: [compact(total * invK, invC), 'Total'], k: invK, cur: invC,
    owed: all.neg < -0.005 ? -all.neg : 0, note: [md === 'risk' ? 'By group sorts holdings by how steady they are: stablecoins (steady value), major coins, high-volatility coins, then shares and funds.' : '', all.neg < -0.005 ? `Negative balances (${money(-all.neg)} owed) are not in the pie, so its total is higher than Market value.` : ''].filter(Boolean).join(' '),
    detail: (g) => `<ul class="calfacts">${[...g.list].sort((a, b) => b.v - a.v).map((x) => `<li><span>${esc(name(x.a))}</span><b>${money(x.v)} <small class="muted">${pct(x.v)}</small></b></li>`).join('')}</ul>` };
} });
// the second card of Investments: a pie of where the money is, shown right on the page
function whereCard(db) {
  const view = invPie('platform').build('platform'), { slices, den } = view; if (!slices.length) return '';
  PIES.inv = () => invPie('platform');
  const pct = (v) => { const p = den ? (v / den) * 100 : 0; return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`; }, shown = slices.slice(0, 4), more = slices.length - shown.length;
  return `<div class="wentpie">${smallPie('inv', 'Where your money is. Enlarge the pie', slices, den, null, `<text x="70" y="68" text-anchor="middle" class="dl">Total</text><text x="70" y="86" text-anchor="middle" class="dv">${esc(view.center[0])}</text>`, pct, money)}
    <ul class="pielegend">${shown.map((x) => `<li>${button({ kind: 'plain', act: 'pie-open', attr: { 'data-v': 'inv', 'data-k': x.key }, html: `<i class="dot2"${bgStyle(x.color)}></i><span class="pl">${esc(x.label)}</span><b class="pp">${pct(x.v)}</b><small>${money(x.v)}</small>` })}</li>`).join('')}</ul></div>
    <p class="hint tap">Tap the pie to see what is in each part${more > 0 ? `, including ${more} more` : ''}.${view.owed ? ` ${money(view.owed)} you owe is not counted here.` : ''}</p>`;
}
ACT['inv-brk'] = (el) => {
  const db = get(); setInvCur(db); if (!BRK) return;
  const k = el.dataset.k === 'other' ? 'other' : 'crypto', list = BRK[k], bal = BRK.bal, tk = db.settings.tickers || {};
  const rows = list.map((a) => ({ a, n: bal.get(a.id) || 0, v: val(db, a, bal.get(a.id) || 0), ok: priced(db, a) })).filter((x) => Math.abs(x.n) > 1e-12).sort((x, y) => y.v - x.v);
  const total = rows.reduce((t, x) => t + x.v, 0), pct = (v) => (total > 0 ? `${(v / total * 100).toFixed(1)}%` : '');
  const nm = (a) => (a.cur === HOME || a.cur === 'USD' ? a.name : (tk[a.cur] || {}).ticker || a.cur);
  const body = rows.length ? `<ul class="calfacts">${rows.map((x) => `<li><span>${esc(nm(x.a))} <small class="muted">${esc(exchangeOf(x.a) || '')}</small></span><b>${x.ok ? money(x.v) : 'No price yet'} <small class="muted">${x.ok ? pct(x.v) : ''}</small></b></li>`).join('')}</ul>` : '<p class="empty">Nothing here yet.</p>';
  const s = sheet(`<p class="hint">${rows.length} holding${rows.length === 1 ? '' : 's'} · ${money(total)} in ${esc(invC)}</p>${body}<div class="btnrow">${button({ label: 'Close', kind: 'primary', attr: { 'data-x': true } })}</div>`, { title: k === 'other' ? 'Other holdings' : 'Crypto holdings', wide: true });
  s.el.querySelector('[data-x]').onclick = () => s.close();
};
export function investments(db) {
  PANELS = []; PICKED = {};
  setInvCur(db);
  const bal = balances(db), items = live(db.accounts).filter(inInvest).filter((a) => !a.invHidden && !typeHidden(db, a)).filter((a) => inMarketTab(db, a)), book = tradeBook(db.txs, db.accounts);
  const cryptoAll = items.filter(isAsset), other = items.filter((a) => !isAsset(a)), mode = 'platform', tickers = db.settings.tickers || {};
  // assets with nothing in them are hidden (they come back as soon as they hold something, or with the "Show empty" link)
  const keepEmpty = (a) => a.cur === 'USDT' && a.exchange && TRADING_WALLETS.includes(walletOf(a));   // USDT is always listed in a trading wallet
  const showEmpty = emptyOn(), crypto = cryptoAll.filter((a) => showEmpty || keepEmpty(a) || Math.abs(bal.get(a.id) || 0) > 1e-12), hiddenN = cryptoAll.length - crypto.length;
  const total = items.reduce((s, a) => s + val(db, a, bal.get(a.id) || 0), 0), unpriced = items.filter((a) => !priced(db, a) && (bal.get(a.id) || 0) !== 0);
  const byEx = new Map(); for (const a of cryptoAll) { if (!showEmpty && !keepEmpty(a) && Math.abs(bal.get(a.id) || 0) <= 1e-12 && mode === 'platform') { const k0 = exchangeOf(a) || 'Wallets and other'; if (!byEx.has(k0)) byEx.set(k0, []); continue; } if (!crypto.includes(a)) continue; const k = mode === 'type' ? (ASSET_TYPES[assetTypeOf(a)] || 'Other investments') : mode === 'risk' ? riskOf(db, a) : (exchangeOf(a) || 'Wallets and other'); if (!byEx.has(k)) byEx.set(k, []); byEx.get(k).push(a); }
  if (mode === 'platform') for (const p of (db.settings.platforms || [])) { const e = canonPlatform(p); if (e && !byEx.has(e)) byEx.set(e, []); }
  const exSum = (l) => l.reduce((s, a) => s + val(db, a, bal.get(a.id) || 0), 0);
  // How many decimals to show for an amount of a coin: enough that the last digit is worth no more than 0.01 USDT, never fewer than 2, never more than 8.
  // A coin worth 0.5 USDT shows 2 decimals; BTC at ~170,000 USDT shows 8. A coin with no price keeps its own usual decimals.
  const usdtPx = (cur) => { const u = homeFx(db, 'USDT') || homeFx(db, 'USD'), c = homeFx(db, cur); return u > 0 && c > 0 ? c / u : 0; };
  const qtyDec = (cur) => { const px = usdtPx(cur); return px > 0 ? Math.max(2, Math.min(8, Math.ceil(Math.log10(100 * px) - 1e-9))) : Math.max(2, Math.min(8, (CUR[cur] || { dec: 2 }).dec)); };
  const qty = (n, cur) => `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: qtyDec(cur) })} ${cur}`;
  const paidTxt = (a) => { const p = book.pos.get(a.id); if (!p || !(p.qty > 0)) return ''; const e = Object.entries(p.paid || {}).filter(([, v]) => v > 0); return e.length ? ` · paid ${e.map(([c, v]) => qty(v, c)).join(' + ')}` : ''; };
  const basis = (a) => { const p = book.pos.get(a.id), px = homeFx(db, a.cur) || 0; if (!p || !(p.qty > 0) || !(p.cost > 0) || !px) return ''; const un = p.qty * px - p.cost; return ` · cost ${money(p.cost)} · <span class="${un >= 0 ? 'cg' : 'cr'}">${un >= 0 ? '+' : '−'}${money(Math.abs(un))} (${(un / p.cost * 100).toFixed(2)}%)</span>`; };
  const yr = String(new Date().getFullYear()), thisYear = book.realized.filter((x) => x.date.startsWith(yr)).reduce((q, x) => q + x.gain, 0), nm = (id) => (db.accounts.find((a) => a.id === id) || { name: '?' }).name;
  // Unrealized profit (still held, on paper), Realized profit (locked in by selling) and Earned (interest paid by Earn products). Earned counts as realized income.
  // Earned = interest paid by Earn products (earnDay) plus income you recorded on an asset (dividends, staking, interest: invIncome).
  // Valued in HOME at the rate saved with the entry (factorFor), the same way the earned chip and Token performance do. (Before v16.7 this multiplied by the raw rate, which is in PHP, so with another home currency the figure was wrong.)
  // v16.47: one rule for "earned", shared by the totals and the per-platform chips. Before, the totals counted only Earn-product days and recorded asset income,
  // while the chips also counted the daily automatic interest and Interest / Crypto earned entries on investment accounts, so the totals stayed still when those arrived.
  const isEarned = earnedPred(db), earnCats = new Set(db.categories.filter((c) => !c.deleted && c.group === 'Earn').map((c) => c.id));
  const earnedTx = db.txs.filter(isEarned), eVal = (t) => (t.amount || 0) * factorFor(db, t), earnAcctOf = (t) => t.earnAcct || (t.invIncome && t.invIncome.asset) || t.acct;
  const earned = earnedTx.reduce((q, t) => q + eVal(t), 0), earnedYr = earnedTx.filter((t) => String(t.date).startsWith(yr)).reduce((q, t) => q + eVal(t), 0);
  const got = earnedUnits(db), accIn = items.filter(isAsset);
  const unreal = accIn.reduce((q, a) => { const px = homeFx(db, a.cur) || 0, o = openCost(a, bal.get(a.id) || 0, book.pos.get(a.id), got); return o.cost > 0 && px ? q + o.qty * px - o.cost : q; }, 0);
  const sg = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`, cl = (v) => (v >= 0 ? 'cg' : 'cr'), tradeTotal = unreal + book.total;
  const recent = [...book.realized.map((x) => ({ date: x.date, label: nm(x.acct), v: x.gain, kind: 'gain' })), ...earnedTx.map((t) => ({ date: t.date, label: `${nm(earnAcctOf(t))} · ${t.invIncome ? String(t.invIncome.type || 'income').toLowerCase() : 'interest'}${t.earnOpen ? ' (still adding up)' : ''}`, v: eVal(t), kind: 'earn' }))].sort((x, y) => (x.date < y.date ? 1 : -1));
  DETAIL.yr = yr; DETAIL.money = money; DETAIL.home = (n) => (invC === HOME ? '' : f2(n, HOME)); DETAIL.homeCur = HOME; DETAIL.recent = recent.slice(0, 1500); DETAIL.earned = earnedTx.map((t) => ({ date: t.date, amt: t.amount || 0, cur: t.cur, acct: nm(earnAcctOf(t)), kind: t.invIncome ? String(t.invIncome.type || 'income') : t.earnDay ? 'Earn interest' : t.auto ? 'Automatic interest' : 'Interest', v: eVal(t) }));
  // v16.52: trading profit and loss and interest earned are two separate blocks with their own totals, so the two are never mixed
  const gains = book.realized.length || earnedTx.length || unreal ? panel('i-gain', `Gains <small class="muted gsum">trading ${sg(tradeTotal)} · interest ${sg(earned)}</small>`,
    `<div class="gblk"><h3 class="gh">Trading Profit and Loss <b class="${cl(tradeTotal)}">${sg(tradeTotal)}</b></h3>
      <ul class="calfacts"><li><span>Unrealized Profit <small class="muted">on paper, still held</small></span><b class="${cl(unreal)}">${sg(unreal)}</b></li><li><span>Realized Profit <small class="muted">locked in by selling</small></span><b class="${cl(book.total)}">${sg(book.total)}</b></li><li><span>Realized, this year</span><b class="${cl(thisYear)}">${sg(thisYear)}</b></li><li>${rowBtn('inv-pnl', '<b>Overall PnL</b> <small class="muted">open for the graph</small>', `<b class="${cl(tradeTotal)}">${sg(tradeTotal)}</b>`, '')}</li></ul>
      ${book.realized.length ? selectBtn('inv-sales', 'Recent sales', 'day · month · year') : ''}
      ${book.realized.length ? button({ label: 'Record profit and loss as income or expense', kind: 'ghost', act: 'pnl-open' }) : ''}
      <p class="hint">Buying and selling only, after fees (average-cost method). Units you held before using Sukli have no known cost and are left out. Interest is not in this figure.</p></div>
    <div class="gblk"><h3 class="gh">Interest Earned <b class="${cl(earned)}">${sg(earned)}</b></h3>
      <ul class="calfacts"><li>${rowBtn('inv-earned', 'Earned, this year', `<b class="${cl(earnedYr)}">${sg(earnedYr)}</b>`, 'yr')}</li><li>${rowBtn('inv-earned', 'Earned, all time', `<b class="${cl(earned)}">${sg(earned)}</b>`, 'all')}</li></ul>
      ${earnedTx.length ? selectBtn('inv-recent', 'Recent earnings', 'day · month · year') : ''}</div>`, '') : '';
  // inside a platform: its wallets (Spot, Futures, Margin, Earn…), each with its own assets, when there is more than one wallet or a wallet other than Spot
  // what a wallet has earned so far (interest, staking, dividends), counted in your home currency
  const earnedTxt = (l) => { const ids = new Set(l.map((a) => a.id)); let e = 0; for (const t of db.txs) if (ids.has(t.acct) && isEarned(t)) e += t.amount * factorFor(db, t); return e > 0 ? ` · earned ${money(e)}` : ''; };
  // Overview of one platform: each coin once, its wallets (Spot, Earn, Futures...) added together; open a coin to see the wallets
  // price of one unit in the Investments currency; it is why the units and the value differ (14,334.91 USDC is worth 14,340.74 because 1 USDC = 1.0004)
  const unitPx = (a) => `@ ${px(homeFx(db, a.cur) || 0)}`;
  const platOverview = (list, ex) => { const by = new Map(); for (const a of list) { if (!by.has(a.cur)) by.set(a.cur, []); by.get(a.cur).push(a); }
    const rows = [...by.entries()].map(([cur, l]) => ({ cur, l, q: l.reduce((t, a) => t + (bal.get(a.id) || 0), 0), v: exSum(l) })).sort((x, y) => y.v - x.v), tot = exSum(list);
    return `<div class="wblock" data-w="Overview"><p class="hint wtsum"><b>Overview</b> ${money(tot)} · every wallet on ${esc(ex)} added together</p><div class="ovlist">${rows.map((r) => { const a0 = r.l[0], ic = assetIcon(a0, tickers), nm = (tickers[r.cur] && tickers[r.cur].ticker) || r.cur, key = `ov-${ex}-${r.cur}`; if (ui.collapsed[key] === undefined) ui.collapsed[key] = true;
      const parts = r.l.slice().sort((x, y) => val(db, y, bal.get(y.id) || 0) - val(db, x, bal.get(x.id) || 0)).map((a) => button({ html: `<span class="rmain"><strong>${esc(walletOf(a) || 'Other')}</strong><small>${qty(bal.get(a.id) || 0, a.cur)}</small></span><span class="ramt"><b>${priced(db, a) ? money(val(db, a, bal.get(a.id) || 0)) : '<small class="muted">no price</small>'}</b></span>`, kind: 'plain', cls: 'row acct hold ovpart', act: 'acct', attr: { 'data-id': a.id } })).join('');
      return `<div class="ovrow">${coll(key, `<i class="badge sm ${ic.coin ? 'coinbadge' : ''}"${bgStyle(ic.coin ? 'transparent' : ic.manual ? groupColor(a0.type) : 'var(--xfer)')}>${ic.html}</i> <span class="ovname"><b>${esc(nm)}</b> <small class="muted">${qty(r.q, r.cur)}${priced(db, a0) && a0.cur !== HOME ? ` · ${unitPx(a0)}` : ''}</small></span> <span class="gsum2"><b>${priced(db, a0) ? money(r.v) : '<small class="muted">no price</small>'}</b>${tot > 0 && priced(db, a0) ? ` <small class="muted">${Math.round((r.v / tot) * 100)}%</small>` : ''}</span>`, `<div class="rows plain">${parts}</div>`)}</div>`; }).join('')}</div></div>`; };
  const walletBlocks = (list, t) => { const srt = (l) => l.slice().sort((a, b) => val(db, b, bal.get(b.id) || 0) - val(db, a, bal.get(a.id) || 0));
    const ws = new Map(); for (const a of list) { const w = a.exchange ? walletOf(a) : ''; if (!ws.has(w)) ws.set(w, []); ws.get(w).push(a); }
    if (mode !== 'platform' || (ws.size === 1 && (ws.has('Spot') || ws.has('')))) return `<div class="rows plain">${srt(list).map((a) => holding(a, t)).join('')}</div>`;
    // one segment for each account type (Spot, Margin, Futures, Earn…): only one is selected at a time, and it shows its own assets below
    const order = [...ws.entries()].sort((x, y) => (WALLETS.indexOf(x[0]) + 1 || 99) - (WALLETS.indexOf(y[0]) + 1 || 99) || x[0].localeCompare(y[0])), ex = exchangeOf(list[0]) || '';
    const opening = ((db.settings || {}).invOpen || 'overview'), fresh = freshVisit && opening !== 'last';   // each visit starts on the tab chosen in Settings; after that your taps stick
    const saved = !fresh && Array.isArray(wsw()[ex]) ? wsw()[ex].filter((w) => ws.has(w) || w === OV) : [], old = fresh ? '' : wtabs()[ex];
    const on = saved.length ? [saved[0]] : [opening === 'overview' ? OV : old && ws.has(old) ? old : ws.has('Spot') ? 'Spot' : order[0][0]]; PICKED[ex] = on; (window.__wsOn = window.__wsOn || {})[ex] = on;
    const block = ([w]) => { if (!on.includes(w)) return ''; if (w === OV) return platOverview(list, ex); const l = ws.get(w), nm = w || 'Other';
      return `<div class="wblock" data-w="${esc(nm)}"><p class="hint wtsum"><b>${esc(nm)}</b> ${money(exSum(l))}${earnedTxt(l)}${w === 'Earn' ? ' · Earn only collects interest. Coins move in and out with Internal Transfer.' : ''}</p>
        <div class="rows plain">${srt(l).map((a) => holding(a, t)).join('')}</div></div>`; };
    return `<div class="segm wsw" role="group" aria-label="Account types to show">${[[OV], ...order].map(([w]) => segChoice({ label: w === OV ? 'Overview' : w || 'Other', on: on.includes(w), act: 'inv-wsw', cls: `w-${(w || 'other').toLowerCase().replace(/[^a-z0-9]/g, '')}`, attr: { 'data-ex': ex, 'data-w': w } })).join('')}</div>${[[OV], ...order].map(block).join('')}`; };
  // one holding = two rows. Row 1: name (left) and how much you hold (right). Row 2: profit or loss (left) and the value (right), with the home-currency value in brackets.
  const holding = (a, tot) => { const b = bal.get(a.id) || 0, v = val(db, a, b), ok = priced(db, a), p = book.pos.get(a.id), pxh = homeFx(db, a.cur) || 0;
    const ic = assetIcon(a, tickers), nm = a.cur === 'USD' || a.cur === HOME ? esc(a.name) : esc((tickers[a.cur] && tickers[a.cur].ticker) || a.cur);
    // coins earned in an Earn wallet have no purchase cost, so the row shows the rate they are earning now instead of "No cost"
    const apr = a.exchange && walletOf(a) === 'Earn' ? apyAt(a.earn || {}, Date.now()) || +a.apy || 0 : 0;
    let pnl = apr > 0 ? `<span class="aprtag" title="Current APR of this Earn asset">${+apr.toFixed(2)}% APR</span>` : (a.exchange && walletOf(a) === 'Earn' ? '<span class="muted" title="Set the APR in Subscription Settings">APR not set</span>' : '<span class="muted" title="No purchase cost is recorded for this asset">No cost</span>');
    if (p && p.qty > 0 && p.cost > 0 && pxh) { const un = p.qty * pxh - p.cost, pc = un / p.cost * 100; pnl = `<span class="${un >= 0 ? 'cg' : 'cr'}">${un >= 0 ? '+' : '−'}${money(Math.abs(un))} (${un >= 0 ? '+' : '−'}${Math.abs(pc).toFixed(2)}%)</span>`; }
    const home = invC !== HOME ? ` <small class="hhome">(${esc(f2(v, HOME))})</small>` : '';
    return button({ html: `<i class="badge sm ${ic.coin ? 'coinbadge' : ''}"${bgStyle(ic.coin ? 'transparent' : ic.manual ? groupColor(a.type) : 'var(--xfer)')}>${ic.html}</i>
      <span class="hl1"><strong>${nm}</strong>${ok && a.cur !== HOME ? ` <small class="muted unitpx">${esc(unitPx(a))}</small>` : ''}</span><span class="hr1">${esc(qty(b, a.cur))}</span>
      <span class="hl2">${pnl}</span><span class="hr2">${ok ? `<b>${money(v)}</b>${home}` : '<small class="muted">no price</small>'}</span>`, kind: 'plain', cls: 'row acct hold hold2', act: 'acct', attr: { 'data-id': a.id } }); };
  const platActs = (ex) => `<div class="btnrow left oneline">${(() => { const B = (label, act, aria, o = {}) => button({ label, kind: o.kind || 'ghost', size: 'sm', act, data: 'ex', v: ex, aria, cls: o.cls || '' }), on = PICKED[ex] || [], earnOnly = on.length === 1 && on[0] === 'Earn';
        return earnOnly ? B('Transfer In/Out', 'inv-internal', `Transfer in or out of Earn on ${ex}`, { kind: 'primary' }) : B('Record', 'inv-add', `Record activity on ${ex}`, { kind: 'primary', cls: 'iv-rec' }) + B('Internal', 'inv-internal', `Internal transfer between wallets on ${ex}`); })()}</div>`;
  const exHtml = [...byEx.entries()].sort((x, y) => mode === 'risk' ? (((RISK_GROUPS.indexOf(x[0]) + 1) || 99) - ((RISK_GROUPS.indexOf(y[0]) + 1) || 99)) || x[0].localeCompare(y[0]) : exSum(y[1]) - exSum(x[1])).map(([ex, list]) => {
    const t = exSum(list); return `<div class="ivplat"${pcStyle(platColor(ex))}>` + coll('ix-' + ex, `<span class="exname" ${ex === 'Wallets and other' ? '' : `data-act="plat-open" data-ex="${esc(ex)}" role="button" title="Settings for the whole exchange"`}>${platIcon(ex, 'xs')}${esc(ex)}</span> <span class="gsum2"><b>${money(t)}</b>${altOf(db, t) ? ` <small class="muted">≈ ${altOf(db, t)}</small>` : ''}</span>`,
      `${mode === 'platform' && ex !== 'Wallets and other' ? `<div class="platbar">${button({ label: 'Platform Settings', kind: 'link', act: 'plat-open', data: 'ex', v: ex, aria: `Settings for the platform ${ex}` })}</div>` : ''}${list.length ? walletBlocks(list, t) : `<p class="hint">${cryptoAll.some((a) => (exchangeOf(a) || 'Wallets and other') === ex) ? 'Nothing with a balance here. Empty assets are hidden.' : 'No assets here yet.'}</p>`}
       ${mode === 'platform' && ex !== 'Wallets and other' ? platActs(ex) : ''}`, '') + '</div>'; }).join('');
  // one header card for all the crypto platforms, so the other investments (bonds, government savings, funds) are not buried below a long list of exchanges
  if (crypto.length && ui.collapsed['i-crypto'] === undefined) ui.collapsed['i-crypto'] = byEx.size >= 3;
  const cryptoCard = crypto.length ? `<div class="ivgroup">${coll('i-crypto', `Crypto <small class="muted gsum">${money(exSum(crypto))} · ${byEx.size} ${byEx.size === 1 ? 'place' : 'places'}</small>`, exHtml)}</div>` : exHtml;
  const otherHtml = other.length ? coll('i-other', `Bonds, Savings, and Other Investments <small class="muted gsum">${money(exSum(other))}</small>`, `<div class="rows plain">${other.sort((a, b) => val(db, b, bal.get(b.id) || 0) - val(db, a, bal.get(a.id) || 0)).map((a) => { const b = bal.get(a.id) || 0;
    return `${button({ html: `<i class="badge sm bg-line">${esc((a.name || '?').slice(0, 1))}</i><span class="rmain"><strong>${esc(a.name)}</strong><small>${esc(a.exchange || (a.type === 'invest' ? 'Investment' : 'Other product'))} · ${f2(b, a.cur)}</small></span><span class="ramt"><b>${priced(db, a) ? money(val(db, a, b)) : '<small class="muted">no rate</small>'}</b></span>`, kind: 'plain', cls: 'row acct', act: 'acct', attr: { 'data-id': a.id } })}`; }).join('')}</div>`, '') : '';
  // ---------- the four sections: Overview, the chosen platform, Calendar, Accounts ----------
  const cryptoAcc = items.filter((a) => catOf(a) === 'crypto'), catItems = { stock: [], gov: [], other: [] };
  // profit and loss of any set of accounts: the figures, plus the running total over time, kept for the "Overall PnL" card
  const pnlOf = (accs) => {
    const ids = new Set(accs.map((a) => a.id)), opens = accs.map((a) => ({ a, o: openCost(a, bal.get(a.id) || 0, book.pos.get(a.id), got) })), cost = opens.reduce((q, x) => q + x.o.cost, 0);
    const unrealP = opens.reduce((q, { a, o }) => { const px = homeFx(db, a.cur) || 0; return o.cost > 0 && px ? q + o.qty * px - o.cost : q; }, 0);
    const realP = book.realized.filter((x) => ids.has(x.acct)), realAll = realP.reduce((q, x) => q + x.gain, 0), yrNow = String(new Date().getFullYear()), realYr = realP.filter((x) => x.date.startsWith(yrNow)).reduce((q, x) => q + x.gain, 0);
    const earnAll = earnedTx.filter((t) => ids.has(earnAcctOf(t))).reduce((q, t) => q + eVal(t), 0), pnl = unrealP + realAll, pct = cost > 0 ? unrealP / cost * 100 : null;
    let run = 0; const curve = [...realP].sort((x, y) => String(x.date).localeCompare(String(y.date))).map((x) => ({ l: String(x.date).slice(0, 10), v: (run += x.gain) * invK }));
    curve.push({ l: localDay(new Date()), v: pnl * invK });
    return { cost, unrealP, realAll, realYr, earnAll, pnl, pct, curve };
  };
  for (const a of items) if (catOf(a) !== 'crypto') catItems[catOf(a)].push(a);
  const platMap = new Map();
  for (const a of cryptoAcc) { const k = platOf(a); if (!platMap.has(k)) platMap.set(k, []); if (showEmpty || keepEmpty(a) || Math.abs(bal.get(a.id) || 0) > 1e-12) platMap.get(k).push(a); }
  for (const p of (db.settings.platforms || [])) { const e = canonPlatform(p); if (e && !platMap.has(e)) platMap.set(e, []); }
  const sel = currentPlatform(db), invIds = new Set(live(db.accounts).filter(inInvest).map((a) => a.id));
  const platPage = () => {
    if (!sel) return '<p class="empty">No platform yet. Open Accounts, or give an account an exchange or platform in its settings.</p>';
    const list = platMap.get(sel) || [], accs = cryptoAcc.filter((a) => platOf(a) === sel), ids = new Set(accs.map((a) => a.id)), tot = exSum(list);
    const P = pnlOf(accs), { cost, unrealP, realAll, realYr, earnAll, pnl, pct } = P;
    const sgn = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`;
    PNL.plat = { title: `Overall PnL · ${sel}`, P, money };
    const RG = INV_RANGES, full = valueSeries(db, (a) => ids.has(a.id)), days = (RG.find((r) => r[0] === INV.rg) || RG[3])[1], cut = days ? localDay(new Date(Date.now() - days * DAY_MS)) : '', sub = days ? full.filter((p) => p.d >= cut) : full, ser = (sub.length >= 2 ? sub : full.slice(-2)).map((p) => ({ l: p.d, v: p.v * invK }));
    const graph = full.length >= 2 ? `<div class="segm invrg" role="group" aria-label="Range">${RG.map(([l]) => button({ html: l, kind: 'plain', cls: l === INV.rg ? 'on' : '', pressed: l === INV.rg, act: 'inv-range', attr: { 'data-v': l } })).join('')}</div><div class="invline">${lineChart(ser, `${sel} value over time`, (n) => f2(n, invC), 320, false, 92)}</div>
      <p class="hint invspan">${esc(ser[0].l)} to ${esc(ser[ser.length - 1].l)}</p>` : '<p class="hint">Not enough history yet. A point is saved each day something is recorded on this platform or a price changes.</p>';
    const B = (label, act, aria, o = {}) => button({ label, kind: o.kind || 'ghost', size: 'sm', act, data: 'ex', v: sel, aria, cls: o.cls || '' });
    const coins = new Set(list.filter((a) => Math.abs(bal.get(a.id) || 0) > 1e-12).map((a) => a.cur)), wl = new Set(list.map((a) => walletOf(a) || 'Other'));
    const txN = db.txs.filter((t) => !t.deleted && (ids.has(t.acct) || ids.has(t.toAcct))).length;
    // Theme 1 shows a platform as ONE card (total, performance, profit and loss, metrics); Legacy keeps its separate cards
    const one = look().design !== 'legacy', secO = (c) => (one ? `<div class="pc-sec${c ? ' ' + c : ''}">` : `<section class="ui-card invcard${c ? ' ' + c : ''}">`), secC = one ? '</div>' : '</section>';
    // the main card follows the Home card; its big change is the DAILY PnL (what the market did today), kept apart from the overall trading PnL
    const dp = dailyPnl(db, accs, sel), dtone = dp.pnl > 0 ? 'good' : dp.pnl < 0 ? 'bad' : '', dsgn = dp.base > 0 || dp.pnl ? sgn(dp.pnl) : money(0), dpct = dp.pct == null ? '' : `${dp.pct >= 0 ? '+' : '−'}${Math.abs(dp.pct).toFixed(Math.abs(dp.pct) < 10 && dp.pct !== 0 ? 2 : 1)}%`;
    const sSeries = full.map((p) => ({ d: p.d, v: p.v * invK })), dl = (ds) => new Date(ds.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const hero = one
      ? investCard({ label: 'Total asset value', value: money(tot), eq: altOf(db, tot) ? `≈ ${altOf(db, tot)}` : '', series: sSeries, tips: sSeries.map((p) => `${dl(p.d)} · ${money(p.v)}`), id: 'plat-card', aria: `${sel} total asset value and daily PnL`, act: '', cls: 'plat-hero', pc: platColor(sel), sparkLabel: `${sel} value over time`, kicker: `${platformChoices(db).length > 1 ? button({ html: `${platIcon(sel, 'xs')}<b>${esc(sel)}</b><span class="pkcar" aria-hidden="true">▾</span>`, kind: 'plain', cls: 'platsw', act: 'inv-platpick', aria: `Switch platform, now ${sel}`, title: 'Switch platform' }) : `${platIcon(sel, 'xs')}<b>${esc(sel)}</b>`}`,
          chip: dp.base > 0 ? { up: dp.pnl >= 0, txt: `${dsgn}${dpct ? ` · ${dpct}` : ''}`, name: 'Daily PnL', cls: 'dpnl' } : { up: true, flat: true, txt: '—', name: 'Daily PnL · no earlier price', cls: 'dpnl' },
          rows: [['Daily PnL', dp.base > 0 ? `${dsgn}${dpct ? ` · ${dpct}` : ''}` : '—', '', dtone], ['Overall PnL', sgn(pnl), pct === null ? '' : `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(2)}% open`, cl(pnl) === 'cg' ? 'good' : 'bad', 'inv-pnl']] })
      : `<section class="nwcard one plat-hero"${pcStyle(platColor(sel))}><div class="nwmain nwsplit"><div class="nwl"><div class="phead">${platformChoices(db).length > 1 ? button({ html: `${platIcon(sel, 'xs')}<b>${esc(sel)}</b><span class="pkcar" aria-hidden="true">▾</span>`, kind: 'plain', cls: 'platsw', act: 'inv-platpick', aria: `Switch platform, now ${sel}`, title: 'Switch platform' }) : `${platIcon(sel, 'xs')}<b>${esc(sel)}</b>`}</div><span>Total asset value</span><b>${money(tot)}</b>${eqLine(db, tot)}
          <small class="dpnl-l ${dp.pnl >= 0 ? 'cg' : 'cr'}"><em>Daily PnL</em> ${dp.base > 0 ? `${dsgn}${dpct ? ` · ${dpct}` : ''}` : 'no earlier price yet'}</small>
          <small class="opnl-l ${cl(pnl)}"><em>Overall PnL</em> ${sgn(pnl)}${pct === null ? '' : ` · ${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(2)}% open`}</small></div><span class="ivgraph"><span class="ivmini">${miniSvg(sSeries)}</span></span></div></section>`;
    const top = `<div class="btnrow left oneline invact ">${button({ html: '<span aria-hidden="true">‹</span><span>Home</span>', kind: 'plain', cls: 'navjump nj-home iv-home', act: 'go-home', aria: 'Back to Home' })} ${sel !== 'Wallets and other' ? ` ${loanChip(db, sel)}` : ''} ${button({ label: 'Add asset', kind: 'ghost', size: 'sm', act: 'inv-new', cls: 'iv-add', attr: { 'data-ex': sel || '' } })} ${button({ label: 'Recent transactions', kind: 'ghost', size: 'sm', act: 'plat-tx', cls: 'iv-tx', aria: `Open recent transactions on ${sel}` })}</div>`;
    return `<div class="platpage">${top}${hero}<section class="ui-card invcard platmain${one ? ' platcard' : ''}"${pcStyle(platColor(sel))}>
        ${secO('perf')}${coll('pl-perf', 'Performance', graph, '', true)}${secC}
        ${secO('')}${coll('pl-pnl', 'Profit and Loss', `<ul class="calfacts">
        <li><span>Unrealized <small class="muted">still held</small></span><b class="${cl(unrealP)}">${sgn(unrealP)}</b></li>
        <li><span>Realized <small class="muted">sold</small></span><b class="${cl(realAll)}">${sgn(realAll)}</b></li>
        <li><span>Realized this year</span><b class="${cl(realYr)}">${sgn(realYr)}</b></li>
        <li><span><b>Trading profit and loss</b></span><b class="${cl(pnl)}">${sgn(pnl)}</b></li></ul>
        <h3 class="subh">Interest and income <small class="muted">not part of profit and loss</small></h3><ul class="calfacts"><li><span>Earned <small class="muted">interest, staking</small></span><b class="${cl(earnAll)}">${sgn(earnAll)}</b></li></ul>
        <p class="hint">Average-cost method, after fees. Units held before using Sukli have no known cost and are left out.</p>`, '', true)}${secC}
        ${secO('')}<h2 class="invh">Other Metrics</h2><ul class="calfacts">
        <li><span>Cost of what you still hold</span><b>${cost > 0 ? money(cost) : '—'}</b></li>
        <li><span>Assets held</span><b>${coins.size}</b></li><li><span>Wallets</span><b>${wl.size}</b></li><li><span>Transactions</span><b>${txN}</b></li></ul>${secC}</section>
      <section class="ui-card invcard ivplat"${pcStyle(platColor(sel))}><div class="holdhead"><h2 class="invh">Holdings</h2>${sel !== 'Wallets and other' ? button({ label: 'Platform Settings', kind: 'link', size: 'sm', cls: 'holdset', act: 'plat-open', data: 'ex', v: sel, aria: `Settings for the platform ${sel}` }) : ''}</div>${list.length ? walletBlocks(list, tot) : '<p class="hint">Nothing in this platform yet.</p>'}${(() => { const n = cryptoAll.filter((a) => platOf(a) === sel).length - list.length; return n > 0 || showEmpty ? `<p class="hint">${showEmpty ? 'Showing empty assets.' : `${n} empty asset${n === 1 ? '' : 's'} hidden.`} ${button({ label: showEmpty ? 'Hide them' : 'Show them', kind: 'link', act: 'inv-empty' })}</p>` : ''; })()}
        ${sel !== 'Wallets and other' ? platActs(sel) : ''}</section>
      ${returnStats(db, list)}
      <section class="ui-card invcard" id="plattx"><h2 class="invh">Transactions on ${esc(sel)}</h2>${txList(db, ids, sel)}</section></div>`;
  };
  const cats = CATS.map(([id, title, subt]) => { const l = id === 'crypto' ? [...platMap.values()].flat() : catItems[id], count = id === 'crypto' ? platMap.size : l.length; return { id, title, sub: subt, count, total: money(exSum(l)), one: id === 'crypto' ? 'platform' : 'product', many: id === 'crypto' ? 'platforms' : 'products' }; });
  // v16.23: every category is a collapsible card with its own gradient; its platforms are plain rows that open the platform's tab (nothing expands inside a platform)
  const accountsPage = () => {
    const earnedSummary = `<section class="t1-card ui-card invsum earnsum" aria-label="Earned so far">${button({ html: `<span>Earned so far</span><b class="${earned > 0 ? 'in' : ''}">${money(earned)}</b>`, kind: 'plain', act: 'inv-earned', aria: 'Earned so far, all time. Open the details', attr: { 'data-r': 'all' } })}${button({ html: `<span>Earned in ${esc(yr)}</span><b class="${earnedYr > 0 ? 'in' : ''}">${money(earnedYr)}</b>`, kind: 'plain', act: 'inv-earned', aria: 'Earned this year. Open the details', attr: { 'data-r': 'yr' } })}</section>`;
    const conv = (l) => (invC !== HOME ? `<small class="muted gsum">≈ ${f2(exSum(l), HOME)}</small>` : '');
    const out = CATS.map(([id, title]) => {
      const l = id === 'crypto' ? [...platMap.values()].flat() : catItems[id];
      const m = new Map();
      if (id === 'crypto') for (const [n, x] of platMap.entries()) m.set(n, x);
      else for (const a of l) { const k = platOf(a); if (!m.has(k)) m.set(k, []); m.get(k).push(a); }
      const plats = [...m.entries()].sort((x, y) => exSum(y[1]) - exSum(x[1]));
      const body = plats.length
        ? `<div class="invgrp">${plats.map(([n, x]) => button({ html: `<span class="pname">${platIcon(n, 'xs') || '<i class="pbfb" aria-hidden="true"></i>'}<span class="pcol"><strong>${esc(n)}</strong><small>${(() => { const nm = x.slice().sort((p, q) => exSum([q]) - exSum([p])).map((a) => esc(id === 'crypto' ? a.cur : a.name || a.cur)).filter((v, i, l) => l.indexOf(v) === i); return nm.slice(0, 4).join(', ') + (nm.length > 4 ? ` +${nm.length - 4}` : ''); })()}</small></span></span><span class="ramt"><b>${money(exSum(x))}</b>${conv(x) ? `<small>${conv(x).replace(/<[^>]+>/g, '')}</small>` : ''}</span>${ic('right', 'chev')}`, kind: 'plain', cls: 'row invplatrow', act: 'inv-plat', attr: { 'data-ex': n }, aria: `Open ${n}` })).join('')}</div>`
        : '<p class="empty invemp">Nothing here yet.</p>';
      return coll(`ia-${id}`, `${esc(title)} <small class="muted gsum">${money(exSum(l))}</small> <small class="muted">${plats.length} ${plats.length === 1 ? 'platform' : 'platforms'}</small>`, body);
    });
    return `<div class="btnrow left oneline invact">${button({ html: '<span aria-hidden="true">‹</span><span>Home</span>', kind: 'plain', cls: 'navjump nj-home iv-home', act: 'go-home-acc', aria: 'Back to Home, Accounts' })} ${button({ label: 'Add investment', kind: 'primary', size: 'sm', act: 'inv-new', cls: 'iv-add' })}</div>${earnedSummary}<div class="invacc">${out.join('')}</div>`;
  };
  // the page title in a platform view names what is shown there (the product category), not the generic area name
  const platCatLabel = () => { const l = platMap.get(INV.plat) || []; return { crypto: 'Crypto Exchange', stock: 'Stock Market', gov: 'Government Bonds', other: 'Other Investments' }[l.length ? catOf(l[0]) : 'crypto']; };
  const invHomeCard = () => {
    const raw = valueSeries(db), last = raw.length ? raw[raw.length - 1].v : 0, sc = last > 0 && total > 0 ? total / last : 1, series = raw.map((p) => ({ d: p.d, v: p.v * sc }));
    const dlab = (ds) => new Date(ds.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), tips = series.map((p) => `${dlab(p.d)} · ${money(p.v)}`);
    let chip = null;
    if (series.length > 1) { const cut = new Date(); cut.setDate(cut.getDate() - 30); const key = localDay(cut), ref = [...series].reverse().find((p) => p.d <= key) || series[0], ch = ref.v > 0 ? (series[series.length - 1].v - ref.v) / ref.v : null; if (ch != null && isFinite(ch)) chip = { up: ch >= 0, txt: `${Math.abs(ch * 100).toFixed(ch !== 0 && Math.abs(ch) < 0.1 ? 1 : 0)}%`, name: ref === series[0] && ref.d > key ? `since ${dlab(ref.d)}` : 'vs 30 days ago' }; }
    const OP = pnlOf(cryptoAcc); PNL.home = { title: 'Overall PnL', P: OP, money };
    BRK = { crypto, other, bal };
    const cryptoV = exSum(crypto), otherV = exSum(other), pct = (v) => (total > 0 ? `${Math.round((v / total) * 100)}%` : '');
    return investCard({ label: `Market value in ${invC}`, value: money(total), eq: altOf(db, total) ? `≈ ${altOf(db, total)}` : '', series, tips, chip, rows: [[`Crypto · ${crypto.length} asset${crypto.length === 1 ? '' : 's'}`, fmt(cryptoV * invK, invC, { round: true }), pct(cryptoV), '', 'inv-brk', { 'data-k': 'crypto' }], [`Other · ${other.length}`, fmt(otherV * invK, invC, { round: true }), pct(otherV), '', 'inv-brk', { 'data-k': 'other' }]], eqAct: 'inv-cur', chipAct: 'inv-graph' }) + `<p class="hint inv-upd" title="Live crypto prices, and the latest price you set or traded">${updatedLine(db)}</p>`;
  };
  const overviewHtml = `<div class="btnrow left oneline invact">${button({ html: '<span aria-hidden="true">‹</span><span>Home</span>', kind: 'plain', cls: 'navjump nj-home iv-home', act: 'go-home', aria: 'Back to Home' })} ${button({ label: 'Add asset', kind: 'ghost', size: 'sm', act: 'inv-new', cls: 'iv-add' })} ${button({ label: 'Buying Check', kind: 'ghost', size: 'sm', act: 'buy-check' })} ${button({ label: 'Currency Exchange', kind: 'ghost', size: 'sm', act: 'fx-report' })}${pendingReview(db).length ? ` ${button({ label: `Review trades (${pendingReview(db).length})`, kind: 'ghost', size: 'sm', act: 'trade-review' })}` : ''} </div>
    ${look().design === 'legacy' ? `<section class="nwcard one"><div class="nwmain nwsplit"><div class="nwl"><span>Market value in ${esc(invC)}</span><b>${money(total)}</b>${eqLine(db, total)}<small>${crypto.length} asset${crypto.length === 1 ? '' : 's'} in ${platMap.size} place${platMap.size === 1 ? '' : 's'} · ${other.length} other</small></div>${button({ html: `<span id="ivmini" class="ivmini"></span>`, kind: 'plain', cls: 'ivgraph', act: 'inv-graph', aria: 'Open the graph of your market value over time' })}<small class="updated">${updatedLine(db)}</small></div></section>` : invHomeCard()}
    ${marketBar(db, whereCard(db))}${hiddenInvLink(db)}
    ${(() => { const odd = items.map((x) => x.cur).filter((c, i, l) => l.indexOf(c) === i && tickers[c] && oddPrices(tickers[c].history || []).size); return odd.length ? `<p class="hint warnline">A saved price looks wrong for ${odd.map((c) => `${button({ label: tickers[c].ticker || c, kind: 'link', act: 'inv-ticker', data: 'sym', v: c })}`).join(', ')}. Open it and delete the price marked “looks off”; the value and the graph then use the price before it.</p>` : ''; })()}
    ${unpriced.length ? `<p class="hint">No price yet for ${unpriced.map((a) => esc(a.cur)).join(', ')}, so ${unpriced.length === 1 ? 'it is' : 'they are'} left out of the total. Prices load when you are online, or set one in Settings, Exchange rates.</p>` : ''}
    ${performanceCard(db, bal, book, items)}${tokenCard(db, book, items)}${feesCard(db, book)}${predictCard(db)}${gains}${dashTabs()}${incomeCard(db)}${tickerCard(db, tickers)}
    ${items.length ? '' : '<p class="empty">Nothing here yet. Add an exchange coin, an investment, or any account marked “Show in Investments” (for example MP2).</p>'}
    <p class="hint">Each coin or share is its own balance at its platform (for example USDT, BNB and NVDA). Open Accounts to browse by category and platform. ${button({ label: 'Words explained', kind: 'link', act: 'glossary' })}</p>`;
  const secBody = INV.sec === 'platform' ? platPage() : INV.sec === 'calendar' ? invCalendar(db, invIds, money) : INV.sec === 'accounts' ? accountsPage() : overviewHtml;
  freshVisit = false;
  setTimeout(() => { if (ensureUsdt()) window.dispatchEvent(new Event('sukli-render')); }, 30);
  setTimeout(() => { const el = document.getElementById('ivmini'); if (el) el.innerHTML = miniSvg(valueSeries(get())); }, 40);
  const enter = INV.fresh; INV.fresh = false;
  return `<div class="invpage sec-${INV.sec}${enter ? ' enter' : ''}">${(INV.sec === 'platform' ? backHdr : hdr)(INV.sec === 'platform' ? platCatLabel() : 'Investments', `${INV.sec === 'platform' || INV.sec === 'overview' ? button({ html: '<span class="pxl">Update price</span><span class="pxi" aria-hidden="true">↻</span>', kind: 'ghost', size: 'sm', act: 'rates-now', cls: 'iv-px', aria: 'Update live prices now', title: 'Update price' }) : ''}${button({ label: `${invC} ▾`, kind: 'ghost', size: 'sm', cls: 'curchip', act: 'inv-cur', aria: `Show Investments in ${invC}. Tap to change.`, title: 'Currency shown in Investments' })}`, { bar: look().design !== 'legacy' && INV.sec !== 'platform' })}${secBody}</div>`;
}

// manual tickers: any coin, token, stock or fund, on any platform or market (Tokyo, Korea, NASDAQ...), kept apart from real currencies
// each coin or share you hold: what one costs, what yours are worth, and whether the price needs you
function tickerCard(db, tickers) {
  const STABLE = new Set(STABLES);
  const unit = (q) => (q.v < 0.01 ? `${q.v.toPrecision(3)} ${q.quote}` : fmt(q.v, q.quote));   // a tiny coin price keeps its digits
  const onDay = (d) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const bal = balances(db), held = new Map(), live = db.settings.live;
  for (const a of db.accounts) {
    if (a.deleted || a.archived || !inInvest(a) || !isAsset(a) || a.cur === HOME || a.cur === 'USD' || !(tickers[a.cur] || CRYPTO.includes(a.cur))) continue;
    const x = held.get(a.cur) || { a, qty: 0 }; x.qty += bal.get(a.id) || 0; held.set(a.cur, x);
  }
  const rows = [...held].filter(([, x]) => Math.abs(x.qty) > 1e-12).map(([k, x]) => {
    const tk = tickers[k] || {}, now = priceNow(db, x.a), h = tk.history || [], prev = h.length > 1 ? h[h.length - 2] : null, last = h[h.length - 1];
    const auto = !!((tk.live || tk.cgId) && live && live.ts);
    const age = tk.priceDate ? Math.max(0, Math.round((Date.now() - new Date(tk.priceDate + 'T12:00:00').getTime()) / DAY_MS)) : null;
    const need = !now || (!auto && !STABLE.has(k) && (age == null || age > 7));
    const move = prev && prev.price > 0 && (prev.quote || tk.quote) === (last.quote || tk.quote) ? (last.price / prev.price - 1) * 100 : null;
    return { k, a: x.a, tk, now, need, move, prev, auto, age, worth: val(db, x.a, x.qty), qty: x.qty };
  }).sort((p, q) => q.worth - p.worth);
  if (!rows.length) return '';
  const when = (r) => (r.auto ? 'Updates by itself' : !r.now ? 'No price yet' : r.age == null ? 'Your price' : r.age === 0 ? 'Your price, set today' : `Your price, ${r.age} day${r.age === 1 ? '' : 's'} old`);
  const row = (r) => { const ic2 = assetIcon(r.a, tickers), name = r.tk.ticker || r.k;
    return `<li class="needrow">${button({ kind: 'plain', cls: 'pxrow', act: 'inv-quote', attr: { 'data-sym': r.k }, aria: `${name}: price history and settings`, html: `<span class="pxic">${ic2.html}</span><span class="nmain"><b>${esc(name)}</b>${r.tk.name || r.tk.market ? `<small class="muted">${esc([r.tk.name, r.tk.market].filter(Boolean).join(' · '))}</small>` : ''}<small class="${r.need ? 'stale' : 'muted'}">${esc(when(r))}</small>${r.move != null && Math.abs(r.move) >= 0.005 ? `<small class="${r.move >= 0 ? 'cg' : 'cr'}">${r.move >= 0 ? '▲' : '▼'} ${Math.abs(r.move).toFixed(2)}% since ${esc(onDay(r.prev.date))}</small>` : ''}</span><span class="pxval"><b class="nval">${r.now ? money(r.worth) : '—'}</b><small class="muted">${r.now ? `1 = ${unit(r.now)}` : 'not in your total'}</small></span>` })}${r.need ? button({ label: r.now ? 'Update' : 'Set price', kind: 'ghost', size: 'sm', act: 'inv-quote', attr: { 'data-sym': r.k, 'data-set': '1' }, aria: `${r.now ? 'Update' : 'Set'} the price of ${name}` }) : ''}</li>`; };
  const group = (title, list, note) => (list.length ? `<h3 class="subh">${title} <span class="pillcount">${list.length}</span></h3><p class="hint">${note}</p><ul class="needlist">${list.slice(0, 5).map(row).join('')}</ul>${list.length > 5 ? `<details class="needmore"><summary>Show ${list.length - 5} more</summary><ul class="needlist">${list.slice(5).map(row).join('')}</ul></details>` : ''}` : '');
  const need = rows.filter((r) => r.need), fine = rows.filter((r) => !r.need);
  return coll('i-tick', 'Tickers and Prices', `${group('Needs a price from you', need, 'Missing or over a week old, so your total may be off. Tap the button and type today\'s price.')}
    ${group('Up to date', fine, 'Nothing to do here. Tap one to see how its price moved.')}`, '');
}
ACT['inv-quote'] = (el) => {
  const sym = el.dataset.sym, a = get().accounts.find((x) => !x.deleted && x.cur === sym); if (!a) return;
  if (!(get().settings.tickers || {})[sym]) commit((d) => { ensureTicker(d, a); });
  ACT[el.dataset.set ? 'inv-price' : 'inv-ticker']({ dataset: { sym } });
};
ACT['inv-price'] = async (el) => {
  const k = el.dataset.sym, t = (get().settings.tickers || {})[k]; if (!t) return;
  const v = await promptDialog(`Price of 1 ${t.ticker || k} in ${t.quote || 'USDT'}`, t.price > 0 ? String(t.price) : '', { type: 'number' });
  if (v == null) return; const n = parseFloat(v); if (!(n > 0)) return;
  commit((d) => { d.settings.tickers[k].price = n; const ac = d.accounts.find((x) => !x.deleted && x.cur === k); d.settings.tickers[k].priceDate = priceDay(d, d.settings.tickers[k], ac); pushHistory(d.settings.tickers[k], n, d.settings.tickers[k].quote, 'manual', ac); });
};
// every currency and coin for the Price currency list: the usual ones first, then what you already use, then the rest
function quoteOptions(sel) {
  const db = get(), used = new Set([...db.accounts.filter((a) => !a.deleted).map((a) => a.cur), ...Object.values(db.settings.tickers || {}).map((t) => t && t.quote).filter(Boolean)]);
  const common = [...new Set(['USD', 'USDT', 'JPY', 'KRW', 'PHP', 'EUR', 'HKD', HOME])], mine = [...used].filter((c) => !common.includes(c) && !(db.settings.tickers || {})[c]).sort();
  const rest = allCurrencies().filter((c) => !common.includes(c) && !mine.includes(c));
  const o = (c) => `<option value="${esc(c)}" ${c === sel ? 'selected' : ''}>${esc(c)} · ${esc(curName(c))}</option>`;
  const all = new Set([...common, ...mine, ...rest]); const extra = all.has(sel) ? '' : o(sel);
  return `${extra}<optgroup label="Common">${common.map(o).join('')}</optgroup>${mine.length ? `<optgroup label="Already in your accounts">${mine.map(o).join('')}</optgroup>` : ''}<optgroup label="All currencies and coins">${rest.map(o).join('')}</optgroup>`;
}
// a platform or broker can be added on its own, before any asset exists; returns its name (or '' when cancelled)
export async function addPlatform() {
  const raw = (await promptDialog('New platform or broker', '', { okLabel: 'Add', hint: 'For example: Binance, Moomoo, SBI Securities, a bank, or your own wallet name.' }))?.trim();
  if (!raw) return '';
  let nm = canonPlatform(raw); const nr = nearPlatform(nm);
  if (nr && await confirmDialog(`Did you mean ${nr}? You typed ${nm}.`, `Yes, ${nr}`, false, `No, keep ${nm}`)) nm = nr;
  const have = platformNames().used.some((u) => u.toLowerCase() === nm.toLowerCase()) || (get().settings.platforms || []).some((u) => u.toLowerCase() === nm.toLowerCase());
  if (!have) commit((d) => { d.settings.platforms = [...(d.settings.platforms || []), nm]; });
  toast(have ? `${nm} is already in your list.` : `${nm} added. Now add its assets.`);
  return nm;
}
ACT['inv-newplat'] = () => addPlatform();
ACT['inv-platdel'] = async (el) => { const ex = el.dataset.ex; if (!(await confirmDialog(`Remove ${ex} from your platforms? It has no assets.`, 'Remove', true))) return;
  commit((d) => { d.settings.platforms = (d.settings.platforms || []).filter((p) => canonPlatform(p).toLowerCase() !== ex.toLowerCase()); }); };
// the lists in this form (platform chips, currencies) are helpers: odd saved data in one of them must never stop the form from opening
const safe = (fn, fallback = '') => { try { return fn(); } catch (e) { return fallback; } };
/* a ticker as stored: full-width letters from a Japanese keyboard become normal ones, */
const tickerOf = (v) => String(v || '').normalize('NFKC').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
export function addAsset(pre = {}) {
  const typeOpts = Object.entries(ASSET_TYPES).map(([k, l]) => `<option value="${k}" ${(pre.type || 'crypto') === k ? 'selected' : ''}>${l}</option>`).join('');
  const s = sheet(`<form id="ic">
    <h4 class="subh">Where</h4>
    ${selectField({ label: 'Asset type', name: 'type', aria: null, optionsHtml: typeOpts })}
    ${textField({ label: 'Platform or broker', name: 'ex', value: pre.platform || '', placeholder: 'Pick one below or type your own', attr: { 'required': true } })}
    ${safe(platformChips)}
    ${selectField({ label: 'Trading Account Inside the Platform', lid: 'walf', hidden: true, name: 'wallet', aria: null, optionsHtml: [...new Set([...WALLETS, ...Object.values(get().settings.acctTypes || {}).flat(), ...get().accounts.map((x) => x && x.wallet).filter(Boolean)])].map((w) => `<option ${(pre.wallet || 'Spot') === w ? 'selected' : ''}>${esc(w)}</option>`).join(''), after: '<small class="muted" id="wal-h"></small>' })}
    <p class="hint" id="allacc">Added to every trading account of this platform, each with its own balance. What you hold now goes into Spot.</p>
    <h4 class="subh">Asset</h4>
    <div id="tkchips"></div>
    <div class="two">${textField({ label: 'Ticker', tip: tipBtn('ticker'), name: 'coin', value: pre.coin || '', placeholder: 'BNB, NVDA, 7203', attr: { required: true, autocapitalize: 'characters' } })}
      ${textField({ label: 'Name (Optional)', tip: tipBtn('assetname'), name: 'name', value: pre.name || '', placeholder: 'NVIDIA, Toyota, Samsung…' })}</div>
    <p class="hint" id="tk-note" hidden></p>
    ${selectField({ label: 'Market (for shares and ETFs)', lid: 'mk', name: 'market', aria: null, optionsHtml: `<option value="">None</option>${MARKETS.map((m) => `<option>${m}</option>`).join('')}` })}
    <h4 class="subh">Price</h4>
    <div class="two">${selectField({ label: 'Price Currency', tip: tipBtn('pricecur'), name: 'quote', aria: null, optionsHtml: safe(() => quoteOptions(pre.quote || 'USDT'), '<option>USDT</option><option>USD</option><option>JPY</option>') })}
      ${textField({ label: 'Price (Optional)', name: 'price', inputmode: 'decimal', placeholder: 'e.g. 740' })}</div>
    ${textField({ label: 'Live Price ID (CoinGecko, Optional)', lid: 'cgf', tip: tipBtn('livepriceid'), name: 'cg', placeholder: 'e.g. bitget-token', attr: { autocapitalize: 'off' }, after: '<small class="muted" id="cg-h">Looks the price up online on its own. Suggested from the ticker. Leave empty to set prices yourself.</small>' })}
    <h4 class="subh">What you hold</h4>
    <div class="two">${textField({ label: 'Amount You Hold Now', name: 'amt', inputmode: 'decimal', placeholder: '0' })}
      ${textField({ label: `Total Paid (${HOME})`, tip: tipBtn('paidtotal'), name: 'paid', inputmode: 'decimal', placeholder: 'Optional' })}</div>
    ${textField({ label: 'Decimals (Optional)', name: 'dec', inputmode: 'numeric', placeholder: 'auto' })}
    <p class="hint">It gets its own balance, apart from your cash. Without a price, its value shows once you trade it or set a price later.</p>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Add asset', kind: 'primary', submit: true })}</div></form>`, { title: 'Add an Asset' });
  pickAll(s.el, { quote: { title: 'Price Currency', addLabel: 'Add a new currency or coin', onAdd: async () => { const raw = (await promptDialog('New currency or coin code', '', { okLabel: 'Add', hint: 'Letters and numbers, for example THB, SGD, or a token such as ARB.' })) || ''; const c = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); if (!c) return; const sel = s.el.querySelector('select[name=quote]'); commit((d) => { ensureCurrency(d, c); const sg = suggestCg(c); if (sg) { d.settings.tickers = d.settings.tickers || {}; const o = d.settings.tickers[c] || {}; if (!o.cgId) d.settings.tickers[c] = { ...o, ticker: o.ticker || c, cgId: sg }; } }); if (![...sel.options].some((o) => o.value === c)) sel.add(new Option(`${c} · ${curName(c)}`, c)); sel.value = c; sel.dispatchEvent(new Event('change', { bubbles: true })); } }, wallet: { title: 'Trading Account', addLabel: 'Add a new trading account', onAdd: async () => { const nm = (await promptDialog('New trading account', '', { okLabel: 'Add', hint: 'For example: Launchpool, Savings, Copy trading' }))?.trim(); if (!nm) return; const sel = s.el.querySelector('select[name=wallet]'); if (![...sel.options].some((o) => o.value.toLowerCase() === nm.toLowerCase())) sel.add(new Option(nm, nm)); sel.value = [...sel.options].find((o) => o.value.toLowerCase() === nm.toLowerCase()).value; sel.dispatchEvent(new Event('change', { bubbles: true })); } } });
  const f = s.el.querySelector('#ic'), sync = () => { s.el.querySelector('#mk').hidden = f.type.value === 'crypto'; s.el.querySelector('#cgf').hidden = f.type.value !== 'crypto'; }; s.el.querySelectorAll('[data-plat]').forEach((b) => { b.onclick = () => { f.ex.value = b.dataset.plat; }; }); const np = s.el.querySelector('[data-newplat]'); if (np) np.onclick = async () => { const nm = await addPlatform(); if (nm) { f.ex.value = nm; const c = document.createElement('button'); c.type = 'button'; c.className = 'chip plat'; c.dataset.plat = nm; c.innerHTML = `<b>${esc(nm)}</b>`; c.onclick = () => { f.ex.value = nm; }; np.parentNode.appendChild(c); } }; f.type.onchange = sync; sync();
  s.el.querySelector('[data-x]').onclick = () => s.close();
  { // trading account explanation, coins already on this platform (one tap), shared details of a coin Sukli already knows, Live Price ID suggestion
    const symOf = () => tickerOf(f.coin.value), db0 = () => get();
    const wal = () => { const h = s.el.querySelector('#wal-h'); if (h) h.textContent = WALLET_INFO[f.wallet.value] || 'One coin can sit in several trading accounts, each with its own balance.'; };
    const chips = () => { const el = s.el.querySelector('#tkchips'), p = f.ex.value.trim().toLowerCase(); if (!el) return; const have = [...new Set(db0().accounts.filter((a) => !a.deleted && p && (a.exchange || '').toLowerCase() === p && a.type !== 'card').map((a) => a.cur))].slice(0, 12);
      el.innerHTML = have.length ? `<p class="hint">Already on ${esc(f.ex.value.trim())}: tap a coin to add it to <b>${esc(f.wallet.value)}</b> too. It keeps its own balance there and shares its price.</p><div class="chips">${have.map((c) => `${button({ label: c, kind: 'chip', attr: { 'data-tk': c } })}`).join('')}</div>` : ''; };
    const known = () => { const sym = symOf(), tk = (db0().settings.tickers || {})[sym], note = s.el.querySelector('#tk-note'), cgh = s.el.querySelector('#cg-h');
      if (tk) { if (!f.name.value.trim() && tk.name) f.name.value = tk.name; if (tk.assetType && f.type.value !== tk.assetType && [...f.type.options].some((o) => o.value === tk.assetType)) { f.type.value = tk.assetType; f.type.dispatchEvent(new Event('change', { bubbles: true })); }
        if (tk.quote && [...f.quote.options].some((o) => o.value === tk.quote)) f.quote.value = tk.quote; if (tk.market) f.market.value = tk.market; if (tk.cgId && !f.cg.value.trim()) f.cg.value = tk.cgId; }
      const where = db0().accounts.filter((a) => !a.deleted && a.cur === sym && a.type !== 'card').map((a) => `${a.exchange || 'No platform'}${a.wallet && a.wallet !== 'Spot' ? ' ' + a.wallet : ''}`);
      if (note) { note.hidden = !where.length; note.textContent = where.length ? `${sym} is already set up (${[...new Set(where)].slice(0, 4).join(', ')}). Its name, price currency and live price ID are shared, so nothing is entered twice. This adds a separate ${sym} balance in the trading account you chose.` : ''; }
      const sg = suggestCg(sym); if (sg && (!f.cg.value.trim() || f.cg.dataset.auto === '1')) { f.cg.value = sg; f.cg.dataset.auto = '1'; if (cgh) cgh.textContent = `Suggested from the ticker: ${sg}. Change it only if the price looks wrong.`; }
      else if (!sg && f.cg.dataset.auto === '1') { f.cg.value = ''; f.cg.dataset.auto = ''; if (cgh) cgh.textContent = 'Looks the price up online on its own. Leave empty to set prices yourself.'; } };
    f.coin.addEventListener('input', (ev) => { if (ev.isComposing) return; const p = f.coin.selectionStart; f.coin.value = f.coin.value.toUpperCase(); try { f.coin.setSelectionRange(p, p); } catch (e) { /* not all fields allow it */ } known(); }); f.cg.addEventListener('input', () => { f.cg.dataset.auto = ''; });
    f.wallet.addEventListener('change', () => { wal(); chips(); }); f.ex.addEventListener('input', chips); s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-tk]'); if (b) { f.coin.value = b.dataset.tk; known(); } if (e.target.closest('[data-plat]')) setTimeout(chips, 0); });
    wal(); chips();
  }
  f.onsubmit = async (e) => { e.preventDefault(); const exn0 = String(f.ex.value).normalize('NFKC').trim(), raw = String(f.coin.value).normalize('NFKC').trim().toUpperCase(), type = f.type.value, market = type === 'crypto' ? '' : f.market.value;
    let sym = raw.replace(/[^A-Z0-9]/g, ''); if (/^\d/.test(sym)) sym = ((String(market || '').match(/^[A-Z]+/) || ['X'])[0].slice(0, 3)) + sym; sym = sym.slice(0, 10);
    const amt = parseFloat(String(f.amt.value).replace(/,/g, '')) || 0, paid = parseFloat(String(f.paid.value).replace(/,/g, '')) || 0, price = parseFloat(f.price.value) || 0, quote = f.quote.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'USD', dec = Math.min(12, Math.max(0, parseInt(f.dec.value, 10) || (type === 'crypto' ? 6 : 4)));
    let exn = canonPlatform(exn0);
    if (!exn) { toast('Enter the platform or broker.'); f.ex.focus(); return; }
    if (!sym) { toast(raw ? 'The ticker needs letters or numbers from A to Z, for example BNB or 7203.' : 'Enter the ticker.'); f.coin.focus(); return; }
    const nr = nearPlatform(exn); if (nr && !(await confirmDialog(`Did you mean ${nr}? You typed ${exn}.`, `Yes, ${nr}`, false, `No, keep ${exn}`))) { /* keep what was typed */ } else if (nr) exn = nr;
    const wal = f.wallet.value || 'Spot';
    const have0 = get().accounts.find((a) => !a.deleted && a.cur === sym && (a.exchange || '').toLowerCase() === exn.toLowerCase() && (a.wallet || 'Spot').toLowerCase() === wal.toLowerCase());
    const nid = have0 ? have0.id : uid();
    commit((d) => {
      d.settings.tickers = d.settings.tickers || {}; const old = d.settings.tickers[sym] || {};
      d.settings.tickers[sym] = { ...old, ticker: raw, name: f.name.value.trim() || old.name || '', assetType: type, market: market || old.market || '', quote: price > 0 || !old.quote ? quote : old.quote, ...(f.cg.value.trim() || KNOWN_CG[sym] ? { cgId: f.cg.value.trim().toLowerCase() || KNOWN_CG[sym] } : {}), ...(price > 0 ? { price, priceDate: today() } : {}) };
      if (price > 0) pushHistory(d.settings.tickers[sym], price, quote, 'manual', d.accounts.find((x) => !x.deleted && x.cur === sym));
      if (!CRYPTO.includes(sym)) { d.settings.curDec = d.settings.curDec || {}; if (!d.settings.curDec[sym]) { d.settings.curDec[sym] = dec; CUR[sym].dec = dec; } }
      if (!have0) d.accounts.push(stamp({ id: nid, name: `${exn}${wal === 'Spot' ? '' : ' ' + wal} ${raw}`, wallet: wal, cur: sym, type: type === 'crypto' ? 'crypto' : 'invest', assetType: type, market, exchange: exn, open: amt, ...(paid > 0 && amt > 0 ? { costHome: paid } : {}), include: false, archived: false, invtab: true }));
      if (type === 'crypto') { d.settings.platAssets = d.settings.platAssets || {}; const k = Object.keys(d.settings.platAssets).find((x) => x.toLowerCase() === exn.toLowerCase()) || exn; d.settings.platAssets[k] = [...new Set([...(d.settings.platAssets[k] || []), sym])]; } });
    if (type === 'crypto') ensureUsdt();   // also makes the empty lines of this asset in every other trading account
    s.close(); toast(type === 'crypto' ? `${raw} added to every trading account of ${exn}.` : `${raw} added to ${exn}.`); if (pre.onDone) pre.onDone(nid); if (navigator.onLine) import('./rates.js').then((m) => m.fetchRates({ quiet: true })).catch(() => {}); };
}
// rename a platform on every account that uses it (also in the account names that start with it); naming it like another platform merges the two
export async function renamePlatform(old) {
  if (!old) return;
  const v = (await promptDialog('Rename platform', old, { okLabel: 'Rename', hint: 'Every account on this platform is renamed with it. If you type the name of another platform you have, the two become one.' }))?.trim();
  if (!v || v === old) return;
  const same = v.toLowerCase() === old.toLowerCase(), merge = !same && platformNames().used.some((u) => u.toLowerCase() === v.toLowerCase()), target = merge ? canonPlatform(v) : v, name = target;
  if (merge && !(await confirmDialog(`${target} already exists. Move everything from ${old} into ${target}?`, 'Move them'))) return;
  let n = 0; const low = old.toLowerCase();
  commit((d) => { for (const a of d.accounts) { if (a.deleted || (exchangeOf(a) || '').toLowerCase() !== low) continue; const pre = a.name.toLowerCase().startsWith(low) ? a.name.slice(old.length) : null;
    a.exchange = name; if (pre !== null) a.name = name + pre; stamp(a); n++; }
    if (d.settings.lastPlat && d.settings.lastPlat.toLowerCase() === low) d.settings.lastPlat = name;
    if (d.settings.platforms) { const l2 = d.settings.platforms.filter((p) => p.toLowerCase() !== low && p.toLowerCase() !== name.toLowerCase()); d.settings.platforms = d.settings.platforms.some((p) => p.toLowerCase() === low || p.toLowerCase() === name.toLowerCase()) ? [...l2, name] : l2; } });
  toast(`${n} ${n === 1 ? 'account' : 'accounts'} moved to ${name}.`);
}
ACT['inv-rename'] = (el) => renamePlatform(el.dataset.ex);
ACT['inv-internal'] = async (el) => (await import('./internal.js')).openInternal({ platform: el.dataset.ex || '' });
ACT['inv-coin'] = (el) => addAsset({ platform: el.dataset.ex || '' });
ACT['inv-new'] = (el) => {
  const ex = (el && el.dataset && el.dataset.ex) || '';   // opened from a platform page: its name goes into the new asset
  const s = sheet(`<div class="btnrow col">${button({ label: 'Add an asset: crypto, stock, ETF, bond…', kind: 'primary', cls: 'wide', attr: { 'data-k': 'coin' } })}${button({ label: 'Add a platform or broker (no asset yet)', kind: 'ghost', cls: 'wide', attr: { 'data-k': 'plat' } })}${button({ label: 'Add MP2 or another product (an account)', kind: 'ghost', cls: 'wide', attr: { 'data-k': 'acct' } })}</div>
    <p class="hint">Assets have a ticker and a platform. MP2 and similar are plain accounts shown in Investments.</p>`, { title: 'Add to Investments' });
  s.el.querySelector('[data-k=coin]').onclick = () => { addAsset({ platform: ex }); s.close(); };   // the new form opens first and the menu goes after it, so no history step is ever in flight while a form is being opened   // let the closing sheet finish its history step first, so the new one is not closed with it
  s.el.querySelector('[data-k=plat]').onclick = () => { addPlatform(); s.close(); };
  s.el.querySelector('[data-k=acct]').onclick = () => { s.close(); openAccount(null, { type: 'invest', invtab: true }); };
};

// ---------- prices, history, performance, income, predictions ----------
export const KNOWN_CG = { U: 'united-stables', BTC: 'bitcoin', ETH: 'ethereum', BNB: 'binancecoin', SOL: 'solana', XRP: 'ripple', DOGE: 'dogecoin', TON: 'the-open-network', TRX: 'tron', ADA: 'cardano', LTC: 'litecoin', MATIC: 'matic-network', USDT: 'tether', USDC: 'usd-coin', DAI: 'dai', FDUSD: 'first-digital-usd', BGB: 'bitget-token', MNT: 'mantle', OKB: 'okb', KCS: 'kucoin-shares', HYPE: 'hyperliquid', SUI: 'sui', AVAX: 'avalanche-2', DOT: 'polkadot', LINK: 'chainlink', NEAR: 'near', ARB: 'arbitrum', OP: 'optimism', SHIB: 'shiba-inu', UNI: 'uniswap', ATOM: 'cosmos', XLM: 'stellar', ETC: 'ethereum-classic', BCH: 'bitcoin-cash', FIL: 'filecoin', APT: 'aptos', PEPE: 'pepe', TIA: 'celestia', INJ: 'injective-protocol', SEI: 'sei-network', WLD: 'worldcoin-wld', XMR: 'monero', ALGO: 'algorand', VET: 'vechain', ICP: 'internet-computer', AAVE: 'aave', MKR: 'maker', GRT: 'the-graph', RENDER: 'render-token', WBTC: 'wrapped-bitcoin', STETH: 'staked-ether', PAXG: 'pax-gold' };
// the CoinGecko id for a ticker, when it is one Sukli knows (suggestion only; the person can change it)
export const suggestCg = (sym) => KNOWN_CG[String(sym || '').toUpperCase().replace(/[^A-Z0-9]/g, '')] || '';
// day: a manual update is stamped with the day on the asset's market or its platform's clock (timezone.js); the automatic feed is a UTC day
export function pushHistory(tk, price, quote, src, acct, ms = Date.now()) {
  if (!tk || !(price > 0)) return; const h = tk.history = tk.history || [], last = h[h.length - 1], day = src === 'live' ? priceDay(null, null, null, ms) : priceDay(get(), tk, acct, ms);
  // every manual update or trade is its own record (never overwritten); the automatic daily price keeps one record per day, the last one of the day
  if (src === 'live' && last && last.date === day && last.src === 'live') { last.price = price; last.quote = quote; last.ts = Date.now(); } else h.push({ date: day, ts: Date.now(), price, quote, src });
  if (h.length > 400) h.splice(0, h.length - 400);
}
// the currency a new price is quoted in: USDT for coins, the dollar for shares and funds
const defaultQuote = (a) => (['stock', 'etf', 'fund', 'bond'].includes(assetTypeOf(a)) || a.cur === 'USDT' ? 'USD' : 'USDT');
const ensureTicker = (d, a) => { d.settings.tickers = d.settings.tickers || {}; return d.settings.tickers[a.cur] || (d.settings.tickers[a.cur] = { ticker: a.cur, name: '', assetType: assetTypeOf(a) || 'other', quote: defaultQuote(a) }); };
const fmtDay = (ts) => new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function updatedLine(db) {
  const l = db.settings.live, tk = Object.values(db.settings.tickers || {}).filter((t) => t.price > 0 && !t.live && t.priceDate).map((t) => t.priceDate).sort().pop();
  return `${l && l.ts ? `Live prices updated ${esc(fmtDay(l.ts))}` : 'Live prices not loaded yet (they load when you are online)'}${tk ? ` · set/traded price: ${esc(tk)}` : ''}`;
}
const priceNow = (db, a) => { const tk = (db.settings.tickers || {})[a.cur] || {}, q = tk.quote || 'USD', hq = homeFx(db, q) || 0, hv = homeFx(db, a.cur) || 0; return hq > 0 && hv > 0 ? { v: hv / hq, quote: q } : null; };
const priceStamp = (db, a) => { const tk = (db.settings.tickers || {})[a.cur] || {}, l = db.settings.live; if ((tk.live || tk.cgId) && l && l.ts) return `live, ${fmtDay(l.ts)}`; return tk.priceDate ? `set ${tk.priceDate}` : 'no update yet'; };
function platformChips() {
  const db = get(), cnt = new Map(); for (const a of db.accounts) { const ex = exchangeOf(a); if (!a.deleted && ex && (isAsset(a) || a.invtab)) cnt.set(ex, (cnt.get(ex) || 0) + 1); }
  const used = [...cnt.entries()].sort((x, y) => y[1] - x[1]).map((x) => x[0]), pop = PLATFORMS.filter((p) => !used.some((u) => u.toLowerCase() === p.toLowerCase()));
  const chip = (p) => `${button({ html: `<b>${esc(p)}</b>`, kind: 'chip', cls: 'plat', attr: { 'data-plat': p } })}`;
  return `<div class="platlist"><div class="chips">${button({ html: `<b>+ New platform</b>`, kind: 'chip', cls: 'plat newplat', attr: { 'data-newplat': '1' } })}</div>${used.length ? `<small class="muted">You used</small><div class="chips">${used.map(chip).join('')}</div>` : ''}<details class="needmore"><summary>More platforms</summary><div class="chips">${pop.map(chip).join('')}</div></details></div>`;
}
// what each asset is worth now against what you paid (live where a price is known, otherwise your last price)
// trading fees and realized losses live here, in Investments only (Entries just shows each fee inside its trade)
function feesCard(db, book) {
  const trades = db.txs.filter((t) => !t.deleted && t.trade), ids = new Set(trades.map((t) => t.id));
  const parts = []; // {date, name, v}
  for (const t of trades) if (t.fee > 0) parts.push({ date: t.date, name: t.name, v: t.fee * factorFor(db, t, t.feeCur || t.cur, t.feeFx || t.fx) });
  for (const t of db.txs) if (!t.deleted && t.tradeOf && ids.has(t.tradeOf)) parts.push({ date: t.date, name: (trades.find((x) => x.id === t.tradeOf) || {}).name || t.name, v: t.amount * factorFor(db, t) });
  DETAIL.fees = parts.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const fees = parts.reduce((x, p) => x + p.v, 0), losses = book.realized.filter((r) => r.gain < 0).reduce((x, r) => x + r.gain, 0);
  if (!parts.length && !losses) return '';
  const yr = String(new Date().getFullYear()); DETAIL.yr = yr; DETAIL.money = money; DETAIL.home = (n) => (invC === HOME ? '' : f2(n, HOME)); DETAIL.homeCur = HOME; const thisYr = parts.filter((p) => p.date.startsWith(yr)).reduce((x, p) => x + p.v, 0);
  return panel('i-fees', `Fees and Losses <small class="muted gsum">${money(fees + Math.abs(losses))}</small>`,
    `<ul class="calfacts"><li><span>Trading fees, all time</span><b class="cr">${money(fees)}</b></li><li><span>Trading fees, this year</span><b>${money(thisYr)}</b></li><li><span>Realized losses on sales</span><b class="cr">${money(Math.abs(losses))}</b></li></ul>
    ${selectBtn('inv-fees', 'Latest Fees', `${parts.length} records`)}
    <p class="hint">Each fee is saved with its trade and also counted as an expense. They appear here, not as losses in Entries.</p>`, '');
}
// Performance > assets with no known cost: a short list, biggest first, one clear action per line (v16.21)
function needCost(db, unk, nm) {
  if (!unk.length) return '';
  const tick = db.settings.tickers || {}, list = unk.slice().sort((x, y) => y.v - x.v);
  const row = (r) => { const ic = assetIcon(r.a, tick);
    return `<li class="needrow"><i class="badge sm ${ic.coin ? 'coinbadge' : ''}"${bgStyle(ic.coin ? 'transparent' : 'var(--xfer)')}>${ic.html}</i><span class="nmain"><b>${esc(nm(r.a))}</b><small class="muted">${esc(r.a.exchange || 'No platform')}${r.a.wallet ? ' · ' + esc(r.a.wallet) : ''}</small></span><span class="nval">${r.v > 0 ? money(r.v) : '<small class="muted">no value</small>'}</span>${button({ label: 'I paid…', kind: 'ghost', size: 'sm', act: 'inv-cost', data: 'id', v: r.a.id, aria: `Tell Sukli what you paid for ${nm(r.a)} on ${r.a.exchange || 'no platform'}` })}</li>`; };
  const first = list.slice(0, 4), rest = list.slice(4);
  return `<div class="needcost"><h3 class="subh">Add what you paid <span class="pillcount">${unk.length}</span></h3>
    <p class="hint">Without your cost Sukli cannot show profit or loss for these. The biggest are first.</p>
    <ul class="needlist">${first.map(row).join('')}</ul>${rest.length ? `<details class="needmore"><summary>Show ${rest.length} more</summary><ul class="needlist">${rest.map(row).join('')}</ul></details>` : ''}</div>`;
}
// Performance > where today's price comes from: live coins in one line, the rest listed with how old your price is and a button to update it
function priceSources(db, rows, nm) {
  const tick = db.settings.tickers || {}, live = db.settings.live, seen = new Set(), liveC = [], own = [];
  for (const r of rows) { const k = r.a.cur; if (seen.has(k)) continue; seen.add(k); const tk = tick[k] || {};
    if ((tk.live || tk.cgId) && live && live.ts) liveC.push(nm(r.a));
    else { const age = tk.priceDate ? Math.max(0, Math.round((Date.now() - new Date(tk.priceDate + 'T12:00:00').getTime()) / DAY_MS)) : null; own.push({ k, name: nm(r.a), age, date: tk.priceDate || '' }); } }
  if (!liveC.length && !own.length) return '';
  own.sort((x, y) => (y.age == null ? 1e9 : y.age) - (x.age == null ? 1e9 : x.age));
  return `<div class="pricesrc"><h3 class="subh">Where today's value comes from</h3>
    ${liveC.length ? `<p class="srcline"><i class="srcdot live" aria-hidden="true"></i><span><b>Live price</b> · ${esc(liveC.slice(0, 8).join(', '))}${liveC.length > 8 ? ` and ${liveC.length - 8} more` : ''}<small class="muted"> · updated ${esc(fmtDay(live.ts))}</small></span></p>` : ''}
    ${own.length ? `<p class="srcline"><i class="srcdot own" aria-hidden="true"></i><span><b>Your own price</b> · the last price you set or traded at. Update it to refresh the value.</span></p>
    <ul class="needlist">${own.map((o) => `<li class="needrow"><span class="nmain"><b>${esc(o.name)}</b><small class="${o.age != null && o.age > 7 ? 'stale' : 'muted'}">${o.age == null ? 'no price set yet' : o.age === 0 ? 'set today' : `set ${o.age} day${o.age === 1 ? '' : 's'} ago`}${o.date ? ' · ' + esc(o.date) : ''}</small></span>${button({ label: 'Update price', kind: 'ghost', size: 'sm', act: 'inv-ticker', attr: { 'data-sym': o.k }, aria: `Update the price of ${o.name}` })}</li>`).join('')}</ul>` : ''}</div>`;
}
function performanceCard(db, bal, book, items) {
  const got = earnedUnits(db);
  // v is what the units with a known cost are worth now (units held before Sukli and interest units have no cost, so they are not compared with it)
  // land, houses and vehicles count here too once what they cost is known, whether or not they are shown in Investments
  const held = [...items.filter((a) => isAsset(a) && a.type !== 'asset'), ...db.accounts.filter((a) => !a.deleted && !a.archived && a.type === 'asset')];
  const rows = held.map((a) => { const p = book.pos.get(a.id), q = bal.get(a.id) || 0, o = openCost(a, q, p, got), px = homeFx(db, a.cur) || 0; return { a, q, v: a.type === 'asset' && a.lossPct > 0 ? resale(db, a, q) : o.cost > 0 ? o.qty * px : val(db, a, q), cost: o.cost, own: !(p && p.qty > 0 && p.cost > 0) }; })
    .filter((r) => r.q > 0 && priced(db, r.a) && (r.a.type === 'asset' ? r.cost > 0 : ![...STABLES, HOME].includes(r.a.cur)));   // cash-like balances have no gain to show
  if (!rows.length) return '';
  const known = rows.filter((r) => r.cost > 0), unk = rows.filter((r) => !(r.cost > 0)), tc = known.reduce((x, r) => x + r.cost, 0), tv = known.reduce((x, r) => x + r.v, 0), mx = Math.max(1, ...known.map((r) => Math.max(r.cost, r.v)));
  const nm = (a) => (a.type === 'asset' ? a.name : ((db.settings.tickers || {})[a.cur] || {}).ticker || a.cur);
  const sgn = (x) => (x >= 0 ? '+' : '−'), pct = (r) => (r.v - r.cost) / r.cost * 100, mp = Math.max(1, ...known.map((r) => Math.abs(pct(r))));
  const sum = tc > 0 ? `<div class="perfsum"><div><small>Paid</small><b>${money(tc)}</b></div><div><small>Worth now</small><b>${money(tv)}</b></div><div class="${tv >= tc ? 'cg' : 'cr'}"><small>${tv >= tc ? 'Gain' : 'Loss'}</small><b>${sgn(tv - tc)}${money(Math.abs(tv - tc))}</b><small>${sgn(tv - tc)}${Math.abs((tv - tc) / tc * 100).toFixed(2)}%</small></div></div>` : '';
  // one row per asset: what it is worth now, what you paid and the gain; the bar is the size of the gain or loss against the biggest one
  const bar = (r) => `<div class="perf"><div class="perfhead"><b>${esc(nm(r.a))}</b><small>${esc(r.a.exchange || '')}</small><span>${money(r.v)}</span></div>
    <div class="perfhead"><small>Paid ${money(r.cost)}${r.own ? ` (your figure) ${button({ label: 'Change', kind: 'link', act: 'inv-cost', data: 'id', v: r.a.id })} ${button({ label: 'Remove', kind: 'link', cls: 'rmx', act: 'inv-cost-clear', data: 'id', v: r.a.id })}` : ''}</small><span class="${r.v >= r.cost ? 'cg' : 'cr'}">${sgn(r.v - r.cost)}${money(Math.abs(r.v - r.cost))} · ${sgn(r.v - r.cost)}${Math.abs(pct(r)).toFixed(2)}%</span></div>
    <i class="pb ${r.v >= r.cost ? 'up' : 'down'}"${wStyle(Math.max(2, Math.abs(pct(r)) / mp * 100).toFixed(2))}></i></div>`;
  return panel('i-perf', `Performance <small class="muted gsum">${tc > 0 ? `${tv >= tc ? '+' : '−'}${money(Math.abs(tv - tc))} (${((tv - tc) / tc * 100).toFixed(2)}%)` : ''}</small>`,
    `${sum}${known.length > 1 ? '<p class="hint">The bar shows how big each gain or loss is next to the biggest one.</p>' : ''}${known.sort((x, y) => y.v - x.v).map(bar).join('') || '<p class="hint">Buy through Buy / sell, or tell Sukli what you paid, to compare.</p>'}
    ${needCost(db, unk, nm)}${priceSources(db, rows.filter((r) => r.a.type !== 'asset'), nm)}`, '');
}
// Per-token performance: one line per coin or stock across every platform; tap for the full breakdown
const tokName = (db, cur) => ((db.settings.tickers || {})[cur] || {}).ticker || cur;
// a price per unit in the Investments reporting currency (Settings: invCur), never a fixed one
const px = (v) => { const x = v * invK; return `${invC} ${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(x) < 1 ? 6 : 2 })}`; };
const sgn = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`, tcl = (v) => (v >= 0 ? 'cg' : 'cr');
function tokenCard(db, book, items) {
  const rows = tokenPerformance(db, book, items.filter(isAsset), HOME).filter((r) => !(r.cashLike && !r.earned && !r.income && !r.realized));
  if (!rows.length) return '';
  const tot = rows.reduce((q, r) => q + r.gain, 0);
  return panel('i-tok', `Per-Token Performance <small class="muted gsum">${sgn(tot)}</small>`, `<div class="rows plain tokrows">${rows.map((r) => `${button({ html: `<span class="rmain"><strong>${esc(tokName(db, r.cur))}</strong><small>${r.value > 0 ? `Value now ${money(r.value)}` : 'Sold out'}</small>${r.platforms.length ? `<small class="tokpl">On ${esc(r.platforms.join(', '))}</small>` : ''}${r.avgCost != null ? `<small class="tokavg">Avg cost ${px(r.avgCost)} · Breakeven ${px(r.breakeven)}</small>` : ''}</span><span class="ramt ${tcl(r.gain)}"><b>${sgn(r.gain)}</b><small>${r.pct == null ? 'cost not known' : `${r.pct >= 0 ? '+' : '−'}${Math.abs(r.pct).toFixed(2)}%`}</small></span>`, kind: 'plain', cls: 'row tokrow', act: 'tok-open', attr: { 'data-cur': r.cur } })}`).join('')}</div>
    <p class="hint">Profit and loss = profit on paper + profit from selling, after fees. Interest and other income are shown separately in the detail and are not part of it. Only units bought through Buy / sell, or a cost you typed, have a known cost.</p>`, '');
}
// price statistics for each coin or stock held on a platform (cash-like money has no price return)
function returnStats(db, list) {
  const curs = [...new Set(list.map((a) => a.cur))].filter((c) => c !== HOME && !STABLES.includes(c) && (((db.settings.tickers || {})[c] || {}).history || []).length > 1);
  return curs.length ? statCard('pl-stats', 'Price Statistics', curs.map((c) => statCard(`pl-stats-${c}`, esc(tokName(db, c)), priceStats(db, c), true)).join('')) : '';
}
const tokList = (r) => {
  // a row: the label on the left (a small second line may explain it) and the value on the right, never broken in the middle of a number
  const line = (k, v, c = '', note = '', sub = '') => `<li><span class="kl">${k}${note ? `<small>${note}</small>` : ''}</span><b class="kv ${c}">${v}${sub ? `<small>${sub}</small>` : ''}</b></li>`;
  const fpct = `${(r.feeRate * 100).toFixed(r.feeRate * 100 < 1 ? 2 : 1)}%`;   // the fee rate you really paid on this coin (fees / value traded), else the default
  // v16.49: each connected group sits in its own bordered box with a small title, so they are easy to tell apart
  const grp = (t, rows) => `<div class="tokgrp"><h4 class="tokgh">${t}</h4><ul class="calfacts tokfacts">${rows.join('')}</ul></div>`;
  return `<div class="tokgroups">${grp('Holdings and cost', [line('Current Holdings', money(r.value), '', '', r.qty > 0 ? `${qtyText(r.qty)}} ${esc(r.cur)}` : ''),
    line('Current Cost', r.cost > 0 ? money(r.cost) : 'not known', '', 'what you paid for what you hold'),
    line('Average Cost', r.avgCost != null ? px(r.avgCost) : 'not known', '', 'per unit'),
    line(`Breakeven Price (at ${fpct} Fee)`, r.breakeven != null ? px(r.breakeven) : 'not known', '', 'per unit, after a selling fee')])}
    ${grp('Trading profit and loss', [line('Profit on paper (unrealized)', r.cost > 0 ? sgn(r.unreal) : 'not known', r.cost > 0 ? tcl(r.unreal) : ''),
    line('Profit from selling (realized)', sgn(r.realized), tcl(r.realized)),
    line('<b>Trading profit and loss</b>', sgn(r.gain), tcl(r.gain), '', r.pct == null ? '' : `${r.pct >= 0 ? '+' : '−'}${Math.abs(r.pct).toFixed(2)}%`)])}
    ${grp('Interest and income', [line('Earned (Earn interest)', sgn(r.earned), tcl(r.earned), 'not in profit and loss'),
    line('Other income (staking, airdrops…)', sgn(r.income), tcl(r.income), 'not in profit and loss'),
    line('Profit and loss plus interest and income', sgn(r.total), tcl(r.total))])}
    ${grp('Activity', [line('Trading fees paid', money(r.fees)), line('Buys and sells', String(r.trades)), r.first ? line('First trade', esc(r.first.slice(0, 10))) : ''])}</div>`;
};
// the explanation of average cost, breakeven and percent lives in the Glossary (glossary.js), not on this screen
ACT['tok-open'] = (el) => {
  const db = get(); setInvCur(db); const book = tradeBook(db.txs, db.accounts), r = tokenPerformance(db, book, live(db.accounts).filter(inInvest).filter(isAsset), HOME).find((x) => x.cur === el.dataset.cur); if (!r) return;
  sheet(`<p class="hint">Overall: every platform and wallet that holds ${esc(tokName(db, r.cur))}${r.platforms.length ? ` (${esc(r.platforms.join(', '))})` : ''}.</p>${tokList(r)}${statCard('tok-stats', 'Price Statistics', priceStats(db, r.cur), true)}<div class="btnrow tight">${button({ label: 'What do these words mean?', kind: 'link', act: 'glossary', data: 'q', v: 'Breakeven' })}</div>`, { title: `${tokName(db, r.cur)} Performance` });
};
// The same figures for ONE account only (for example Bitget > Spot > USDT), shown inside that asset's details. Nothing from other platforms is mixed in.
export function assetPerfHtml(db, a) {
  if (a && a.type === 'asset') return propertyPerfHtml(db, a);
  if (!a || !inInvest(a) || !isAsset(a) || a.cur === HOME) return '';
  setInvCur(db);
  const r = tokenPerformance(db, tradeBook(db.txs, db.accounts), [a], HOME)[0]; if (!r) return '';
  const where = a.exchange ? `${a.exchange}${walletOf(a) ? ' ' + walletOf(a) : ''}` : a.name;
  return `<section class="assetperf">${coll(`ap-${a.cur}-${where}`, `${esc(tokName(db, a.cur))} Performance on ${esc(where)}`, `${tokList(r)}
    <div class="btnrow tight">${button({ label: 'What do these words mean?', kind: 'link', act: 'glossary', data: 'q', v: 'Breakeven' })}${button({ label: `Overall ${tokName(db, a.cur)} performance (all platforms)`, kind: 'link', act: 'tok-open', data: 'cur', v: a.cur })}</div>`, '', true)}</section>
    ${statCard(`ps-${a.cur}-${where}`, 'Price Statistics', priceStats(db, a.cur))}`;
}

// things that wear out (a car, a phone) lose a share of their value every year since they were bought; land and houses have no rate and keep the value you set
function resale(db, a, bal) {
  const bought = db.txs.filter((t) => !t.deleted && (t.toAcct === a.id || (t.trade && t.trade.asset === a.id && t.trade.side === 'buy'))).map((t) => t.date).sort()[0];
  const since = bought || openDateOf(a);
  const years = since ? Math.max(0, (Date.now() - new Date(since.slice(0, 10)).getTime()) / (365.25 * 86400000)) : 0;
  return bal * (homeFx(db, a.cur) || 0) * Math.pow(1 - Math.min(100, a.lossPct) / 100, years);
}

// land, a house, a vehicle: what it cost with fees and taxes, what it is worth now, and what selling it gained
function propertyPerfHtml(db, a) {
  const book = tradeBook(db.txs, db.accounts), bal = balances(db).get(a.id) || 0, o = openCost(a, bal, book.pos.get(a.id), null), sold = book.realized.filter((r) => r.acct === a.id), fx = homeFx(db, a.cur) || 0;
  if (!(o.cost > 0) && !sold.length) return '';
  const li = (k, v, cls = '') => `<li><span>${k}</span><b class="${cls}">${v}</b></li>`, pl = (g, c) => `${g >= 0 ? '+' : '−'}${esc(f2(Math.abs(g), HOME))}${c > 0 ? ` (${(g / c * 100).toFixed(2)}%)` : ''}`;
  const falls = a.lossPct > 0, now = falls ? resale(db, a, bal) : bal * fx, gain = now - o.cost, got = sold.reduce((q, r) => q + r.gain, 0), gotCost = sold.reduce((q, r) => q + r.cost, 0);
  return `<section class="assetperf"><h3 class="subh">Gain and ROI</h3><ul class="calfacts">${o.cost > 0 ? li('Cost with fees and taxes', esc(f2(o.cost, HOME))) + li(falls ? `Estimated resale value (−${a.lossPct}% a year)` : 'Worth now', esc(f2(now, HOME))) + li(gain >= 0 ? 'Gain' : 'Loss', pl(gain, o.cost), gain >= 0 ? 'cg' : 'cr') : ''}${sold.length ? li('From selling', pl(got, gotCost), got >= 0 ? 'cg' : 'cr') : ''}</ul></section>`;
}

ACT['inv-cost'] = async (el) => {
  const a = get().accounts.find((x) => x.id === el.dataset.id); if (!a) return;
  const v = await promptDialog(`In total, how much did you pay for ${a.cur}? (in ${HOME})`, a.costHome ? String(a.costHome) : '', { type: 'number', hint: a.costHome ? 'Leave it empty to remove your figure.' : '' });
  if (v == null) return; const n = parseFloat(v); if (!(n > 0)) { if (a.costHome && String(v).trim() === '') ACT['inv-cost-clear'](el); return; } commit((d) => { const x = d.accounts.find((q) => q.id === a.id); x.costHome = n; stamp(x); });
};
ACT['inv-cost-clear'] = async (el) => {
  const a = get().accounts.find((x) => x.id === el.dataset.id); if (!a || !a.costHome) return;
  if (!(await confirmDialog(`Remove the figure you entered for ${a.cur} (${f2(a.costHome, HOME)})? Performance will show it as having no known cost until you enter one or buy through Buy / sell.`, 'Remove', true))) return;
  commit((d) => { const x = d.accounts.find((q) => q.id === a.id); if (x) { delete x.costHome; stamp(x); } }); toast('Removed.');
};
// income from investments: staking, airdrops, dividends, yield: any date, any amount
const INCOME_TYPES = ['Staking reward', 'Airdrop', 'Dividend', 'Interest or yield', 'Other distribution'];
// income kinds, grouped so a long list is easy to scan: crypto rewards, dividends and interest, the user's own kinds, then the normal income categories by their group
const KIND_GROUPS = [['Crypto rewards', ['Staking reward', 'Airdrop']], ['Dividends and interest', ['Dividend', 'Interest or yield']], ['Other investment income', ['Other distribution']]];
function kindOptions(db, incCats, pick = '') {
  const mine = db.settings.incomeKinds || [], o = (v, l) => `<option value="${esc(v)}" ${v === pick ? 'selected' : ''}>${esc(l)}</option>`;
  const inv = KIND_GROUPS.map(([g, l]) => `<optgroup label="${g}">${l.map((t) => o('inv:' + t, t)).join('')}</optgroup>`).join('');
  const own = mine.length ? `<optgroup label="Your own kinds">${mine.map((t) => o('inv:' + t, t)).join('')}</optgroup>` : '';
  const by = new Map(); for (const c of incCats) { const g = c.group || 'Other'; if (!by.has(g)) by.set(g, []); by.get(g).push(c); }
  return inv + own + [...by.entries()].map(([g, l]) => `<optgroup label="Income: ${esc(g)}">${l.map((c) => o('cat:' + c.id, c.name)).join('')}</optgroup>`).join('');
}
function incomeCard(db) {
  const list = db.txs.filter((t) => !t.deleted && t.invIncome); if (!list.length) return '';
  const v = (t) => t.amount * factorFor(db, t), yr = String(new Date().getFullYear()), by = new Map();
  for (const t of list) by.set(t.invIncome.type, (by.get(t.invIncome.type) || 0) + v(t));
  const nm = (id) => { const a = db.accounts.find((x) => x.id === id); return a ? ((db.settings.tickers || {})[a.cur] || {}).ticker || a.cur : '?'; };
  return coll('i-inc', `Investment Income <small class="muted gsum">${money(list.reduce((q, t) => q + v(t), 0))}</small>`,
    `<ul class="calfacts"><li><span>This year</span><b class="cg">${money(list.filter((t) => t.date.startsWith(yr)).reduce((q, t) => q + v(t), 0))}</b></li>${[...by.entries()].map(([k, x]) => `<li><span>${esc(k)}</span><b>${money(x)}</b></li>`).join('')}</ul>
    <h3 class="subh">Latest</h3><ul class="calfacts">${list.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6).map((t) => `<li><span>${esc(t.date.slice(0, 10))} · ${esc(t.invIncome.type)} · ${esc(nm(t.invIncome.asset))}</span><b>${f2(t.amount, t.cur)}</b></li>`).join('')}</ul>`, '' + button({ label: '+ Income', kind: 'ghost', size: 'sm', act: 'inv-income' }) + '');
}
export function openIncome(pre = {}) {
  const db = get(), hold = db.accounts.filter((a) => !a.deleted && !a.archived && inInvest(a)), cash = db.accounts.filter((a) => !a.deleted && !a.archived && !isLiabilityType(a));
  if (!hold.length) { toast('Add an asset or an investment first.'); return; }
  const nm = (a) => esc(accLabel(a));
  const incCats = (db.categories || []).filter((c) => !c.deleted && (c.kind === 'income' || c.kind === 'both') && c.name);
  const s = sheet(`<form id="ii">${selectField({ label: 'Income from', name: 'asset', aria: null, optionsHtml: hold.map((a) => `<option value="${a.id}" ${a.id === pre.asset ? 'selected' : ''}>${nm(a)}</option>`).join('') })}
    ${selectField({ label: 'Kind', name: 'type', aria: null, optionsHtml: kindOptions(db, incCats) })}
    <div class="two">${textField({ label: 'Amount received', spanId: 'ii-l', name: 'amt', inputmode: 'decimal', attr: { required: true } })}${textField({ label: 'Date', name: 'date', type: 'date', value: today() })}</div>
    ${selectField({ label: 'Received as', name: 'as', aria: null, optionsHtml: `<option value="asset">More of the asset itself (units)</option>${cash.length ? '<option value="cash">Cash into an account</option>' : ''}` })}
    ${selectField({ label: 'Paid into', lid: 'ii-c', hidden: true, name: 'cash', aria: null, optionsHtml: '' })}
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Save', kind: 'primary', submit: true })}</div></form>`, { title: 'Investment Income' });
  const f = s.el.querySelector('#ii');
  // "Cash into an account": accounts on the same platform as the asset first, then the others; an account can be added from the list
  const fillCash = () => { const a = db.accounts.find((x) => x.id === f.asset.value), p = a ? exchangeOf(a) : '', on = cash.filter((x) => p && exchangeOf(x) === p), off = cash.filter((x) => !(p && exchangeOf(x) === p)), o = (l) => l.map((x) => `<option value="${x.id}">${esc(x.name)} · ${esc(x.cur)}</option>`).join('');
    f.cash.innerHTML = (on.length ? `<optgroup label="On ${esc(p)}">${o(on)}</optgroup>` : '') + (off.length ? `<optgroup label="${on.length ? 'Other platforms and accounts' : 'Accounts'}">${o(off)}</optgroup>` : ''); };
  fillCash();
  enhanceSelect(f.asset, { title: 'Income From' }); enhanceSelect(f.type, { title: 'Kind', addLabel: 'Add a new kind', onAdd: async () => { const k = (await promptDialog('New kind of income', '', { okLabel: 'Add', hint: 'For example: Lending interest, Referral bonus, Cashback reward' }))?.trim(); if (!k) return; const known = [...INCOME_TYPES, ...(get().settings.incomeKinds || [])].find((x) => x.toLowerCase() === k.toLowerCase()); const name = known || k; if (!known) commit((d) => { d.settings.incomeKinds = [...(d.settings.incomeKinds || []), k]; }); f.type.innerHTML = kindOptions(get(), incCats, 'inv:' + name); f.type.value = 'inv:' + name; } }); enhanceSelect(f.as); enhanceSelect(f.cash, { title: 'Paid Into', onAdd: () => { const a = db.accounts.find((x) => x.id === f.asset.value); s.close(); openAccount(null, { exchange: a ? exchangeOf(a) : '' }); }, addLabel: 'Add a new account or platform' });
  // the date starts as today on the clock of the platform the money lands on, until the person picks another day
  let dateTouched = false; f.date.addEventListener('input', () => { dateTouched = true; });
  const dayFromPlatform = () => { if (dateTouched) return; const a = db.accounts.find((x) => x.id === f.asset.value), dest = f.as.value === 'cash' ? db.accounts.find((x) => x.id === f.cash.value) : a; if (dest) f.date.value = platformDay(db, dest.exchange); };
  f.asset.addEventListener('change', () => { fillCash(); dayFromPlatform(); }); f.as.addEventListener('change', dayFromPlatform); f.cash.addEventListener('change', dayFromPlatform); dayFromPlatform();
  f.as.onchange = () => { s.el.querySelector('#ii-c').hidden = f.as.value !== 'cash'; };
  s.el.querySelector('[data-x]').onclick = () => s.close();
  f.onsubmit = (e) => { e.preventDefault(); const amt = parseFloat(String(f.amt.value).replace(/,/g, '')) || 0; if (!(amt > 0)) return;
    const a = db.accounts.find((x) => x.id === f.asset.value), dest = f.as.value === 'cash' ? db.accounts.find((x) => x.id === f.cash.value) : a, isInv = f.type.value.startsWith('inv:'), type = isInv ? f.type.value.slice(4) : ((db.categories.find((c) => 'cat:' + c.id === f.type.value) || {}).name || 'Income');
    if (!dest) { toast('Choose where it was paid into.'); return; }
    commit((d) => { const cat = isInv ? findOrAddCategory(d, 'Earn', type, 'income') : d.categories.find((c) => 'cat:' + c.id === f.type.value);
      d.txs.push(stamp({ id: uid(), kind: 'income', amount: amt, cur: dest.cur, fx: rateFor(d, dest.cur) || 1, date: `${f.date.value || platformDay(d, dest.exchange)} 12:00:00`, name: `${type}: ${((d.settings.tickers || {})[a.cur] || {}).ticker || a.cur}`, cat: cat.id, acct: dest.id, ...(isInv ? { invIncome: { asset: a.id, type } } : { notes: `From ${((d.settings.tickers || {})[a.cur] || {}).ticker || a.cur}` }) })); });
    s.close(); toast(`${type} saved.`); };
}
const isLiabilityType = (a) => a.type === 'card' || a.type === 'loan';
ACT['inv-income'] = () => openIncome();
// predictions: your own estimates, kept apart from the actual price
const allPreds = (db) => Object.entries(db.settings.tickers || {}).flatMap(([k, t]) => (t.predictions || []).map((p) => ({ ...p, sym: k, t })));
function predictCard(db) {
  const list = allPreds(db).sort((a, b) => (a.by < b.by ? -1 : 1)), held = db.accounts.some((a) => !a.deleted && inInvest(a) && isAsset(a));
  if (!held) return '';
  const actual = (sym) => { const a = db.accounts.find((x) => !x.deleted && x.cur === sym); return a ? priceNow(db, a) : null; };
  const bal0 = balances(db), hold = new Map();
  for (const a of db.accounts) { if (a.deleted || !inInvest(a) || !isAsset(a) || a.cur === HOME) continue; const q = bal0.get(a.id) || 0, hv = homeFx(db, a.cur) || 0; if (!(q > 0) || !(hv > 0)) continue;
    const h = hold.get(a.cur) || { cur: a.cur, name: ((db.settings.tickers || {})[a.cur] || {}).ticker || a.cur, value: 0, hist: ((db.settings.tickers || {})[a.cur] || {}).history || [] }; h.value += q * hv; hold.set(a.cur, h); }
  return panel('i-pred', 'Predictions <small class="muted gsum">outcomes and your estimates</small>', `${oddsBlock([...hold.values()])}<h3 class="subh">My Predictions <small class="muted gsum">your estimates</small></h3>${list.length ? list.map((p) => { const act = actual(p.sym), gap = act && act.quote === p.quote ? (p.price - act.v) / act.v * 100 : null, a = db.accounts.find((x) => !x.deleted && x.cur === p.sym);
      return `<div class="pred"><div class="predtop"><b>${esc(p.t.ticker || p.sym)}</b>${button({ label: 'Remove', kind: 'link', act: 'inv-pdel', data: 'sym', v: p.sym, attr: { 'data-id': p.id } })}</div>
        <div><span class="estbadge">Your estimate</span> ${fmt(p.price, p.quote)} by ${esc(p.by)}${p.note ? ` <small class="muted">· ${esc(p.note)}</small>` : ''}</div>
        <div>${act ? `<span class="actbadge">Actual</span> ${fmt(act.v, act.quote)} <small class="muted">· ${a ? esc(priceStamp(db, a)) : ''}</small>${gap != null ? ` · <b class="${gap >= 0 ? 'cg' : 'cr'}">${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}% to reach it</b>` : ''}` : '<span class="actbadge">Actual</span> <small class="muted">no price yet</small>'}</div></div>`; }).join('') : '<p class="hint">Write down where you think an asset will be, and by when. Your estimate is always shown apart from the real price.</p>'}` + `<div class="btnrow">${button({ label: '+ Add', kind: 'ghost', size: 'sm', act: 'inv-predict' })}</div>`);
}
function openPredict(pre = {}) {
  const db = get(), hold = db.accounts.filter((a) => !a.deleted && inInvest(a) && isAsset(a)), seen = new Set(), uniq = hold.filter((a) => (seen.has(a.cur) ? false : seen.add(a.cur)));
  if (!uniq.length) { toast('Add an asset first.'); return; }
  const s = sheet(`<form id="ip">${selectField({ label: 'Asset', name: 'asset', aria: null, optionsHtml: uniq.map((a) => `<option value="${esc(a.cur)}" ${a.cur === pre.sym ? 'selected' : ''}>${esc(((db.settings.tickers || {})[a.cur] || {}).ticker || a.cur)} ${esc(curName(a.cur) || '')}</option>`).join('') })}
    <div class="two">${textField({ label: 'Your estimate (price per unit)', name: 'price', inputmode: 'decimal', attr: { 'required': true } })}${textField({ label: 'Currency', name: 'quote', value: 'USD', attr: { 'style': 'text-transform:uppercase' } })}</div>
    ${textField({ label: 'By when', name: 'by', type: 'date', value: addDays(today(), 90) })}
    ${textField({ label: 'Why (optional)', name: 'note' })}
    <p class="hint">This is your own guess. It is never used as the price of the asset.</p>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Save estimate', kind: 'primary', submit: true })}</div></form>`, { title: 'Add a Prediction' });
  pickAll(s.el);
  const f = s.el.querySelector('#ip'); s.el.querySelector('[data-x]').onclick = () => s.close();
  const pq = () => { const t = (db.settings.tickers || {})[f.asset.value]; if (t && t.quote) f.quote.value = t.quote; }; f.asset.onchange = pq; pq();
  f.onsubmit = (e) => { e.preventDefault(); const p = parseFloat(String(f.price.value).replace(/,/g, '')) || 0; if (!(p > 0)) return; const a = uniq.find((x) => x.cur === f.asset.value);
    commit((d) => { const tk = ensureTicker(d, a); (tk.predictions = tk.predictions || []).push({ id: uid(), price: p, quote: f.quote.value.trim().toUpperCase() || 'USD', by: f.by.value, note: f.note.value.trim(), made: today() }); });
    s.close(); toast('Estimate saved.'); };
}
ACT['inv-predict'] = (el) => openPredict({ sym: el && el.dataset ? el.dataset.sym : undefined });
ACT['inv-pdel'] = (el) => commit((d) => { const t = (d.settings.tickers || {})[el.dataset.sym]; if (t) t.predictions = (t.predictions || []).filter((p) => p.id !== el.dataset.id); });
// change how a ticker is shown (its label and its full name) everywhere; the coin or share itself and every entry stay the same
export function renameTicker(sym) {
  const tk = (get().settings.tickers || {})[sym]; if (!tk) return;
  const s = sheet(`<form id="tkrn">${textField({ label: 'Shown as (short label)', name: 't', value: tk.ticker || sym, attr: { 'maxlength': '12', 'required': true, 'autocapitalize': 'characters' } })}
    ${textField({ label: 'Full name (optional)', name: 'n', value: tk.name || '', placeholder: 'NVIDIA, Toyota, Bitget Token…', attr: { 'maxlength': '40' } })}
    <p class="hint">Only the way it is written changes. Balances, trades and prices stay as they are. Account names that use the old label are updated.</p>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Save', kind: 'primary', submit: true })}</div></form>`, { title: `Rename ${tk.ticker || sym}` });
  s.el.querySelector('[data-x]').onclick = () => s.close();
  s.el.querySelector('#tkrn').onsubmit = (e) => { e.preventDefault(); const f = e.target, t = f.t.value.trim().toUpperCase(), n = f.n.value.trim(), old = tk.ticker || sym; if (!t) return; let k = 0;
    commit((d) => { const x = d.settings.tickers[sym]; if (!x) return; x.ticker = t; x.name = n;
      for (const a of d.accounts) { if (a.deleted || a.cur !== sym) continue; const pre = a.exchange ? `${a.exchange} ${old}` : old; if (t !== old && a.name === pre) { a.name = a.exchange ? `${a.exchange} ${t}` : t; stamp(a); k++; } } });
    s.close(); toast(`Renamed to ${t}${k ? `, ${k} ${k === 1 ? 'account name' : 'account names'} updated` : ''}.`); };
}
// a ticker's price history: how it moved from one update to the next
ACT['inv-ticker'] = (el) => {
  const db = get(), sym = el.dataset.sym, tk = (db.settings.tickers || {})[sym]; if (!tk) return;
  const h = [...(tk.history || [])], a = db.accounts.find((x) => !x.deleted && x.cur === sym), now = a ? priceNow(db, a) : null;
  const W = 300, H = 70, xs = h.map((p) => p.price), lo = Math.min(...xs), hi = Math.max(...xs), X = (i) => (h.length > 1 ? 6 + (i / (h.length - 1)) * (W - 12) : W / 2), Y = (v) => (hi === lo ? H / 2 : H - 8 - ((v - lo) / (hi - lo)) * (H - 16));
  const spark = h.length > 1 ? `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Price history"><path d="${h.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.price).toFixed(1)}`).join('')}" fill="none" stroke="var(--line)" stroke-width="2"/>${h.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.price).toFixed(1)}" r="3" fill="${p.src === 'live' ? 'var(--line)' : 'var(--xfer)'}"/>`).join('')}</svg>` : '';
  const s = sheet(`<p><b>${esc(tk.ticker || sym)}</b> <span class="muted">${esc(tk.name || '')}${tk.market ? ' · ' + esc(tk.market) : ''}</span></p>
    <ul class="calfacts"><li><span>Price now</span><b>${now ? fmt(now.v, now.quote) : 'no price'}</b></li><li><span>Last update</span><b>${a ? esc(priceStamp(db, a)) : ''}</b></li></ul>
    ${spark}<small class="muted">Blue dots: live prices. Purple dots: prices you set or traded at.</small>
    <ul class="calfacts">${h.length ? h.map((p, k) => ({ p, k })).reverse().slice(0, 30).map(({ p, k }, i, arr) => { const prev = arr[i + 1] && arr[i + 1].p, ch = prev ? (p.price - prev.price) / prev.price * 100 : null, odd = oddPrices(h).has(k); return `<li class="${odd ? 'oddp' : ''}"><span>${esc(p.date)}${p.ts && p.src !== 'live' ? ' ' + esc(new Date(p.ts).toTimeString().slice(0, 5)) : ''} <small class="muted">${p.src === 'live' ? 'daily close' : p.src === 'trade' ? 'trade' : 'you set'}${odd ? ' · <b class="cr">looks off</b>' : ''}</small></span><b>${fmt(p.price, p.quote || tk.quote)}${ch != null ? ` <small class="${ch >= 0 ? 'cg' : 'cr'}">${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}%</small>` : ''} ${button({ label: 'Delete', kind: 'link', cls: 'rmx', aria: 'Delete this price', attr: { 'data-hdel': k } })}</b></li>`; }).join('') : '<li><span>No history yet</span><b></b></li>'}</ul>
    ${selectField({ label: 'Group', name: 'rg', aria: null, optionsHtml: [...new Set([...RISK_GROUPS, ...Object.values(db.settings.tickers || {}).map((t) => t.riskGroup).filter(Boolean)])].map((g) => `<option ${g === (a ? riskOf(db, a) : tk.riskGroup) ? 'selected' : ''}>${esc(g)}</option>`).join('') })}
    <div class="btnrow">${button({ label: 'Set price', kind: 'ghost', attr: { 'data-pr': true } })}${button({ label: 'Rename', kind: 'ghost', attr: { 'data-rn': true } })}${button({ label: 'Add prediction', kind: 'ghost', attr: { 'data-pd': true } })}${button({ label: 'Close', kind: 'primary', attr: { 'data-x': true } })}</div>`, { title: 'Price History' });
  const setGroup = (g) => commit((d) => { const t = (d.settings.tickers || {})[sym]; if (t) t.riskGroup = g; });
  pickAll(s.el, { rg: { title: 'Group', addLabel: 'Add a new group', onAdd: async () => { const g = (await promptDialog('New group', '', { okLabel: 'Add', hint: 'For example: Long-term, Speculative, Retirement' }))?.trim(); if (!g) return; const sel = s.el.querySelector('select[name=rg]'); if (![...sel.options].some((o) => o.value === g)) sel.add(new Option(g, g)); sel.value = g; setGroup(g); } } });
  s.el.querySelector('select[name=rg]').addEventListener('change', (e) => setGroup(e.target.value));
  s.el.querySelector('[data-x]').onclick = () => s.close();
  s.el.querySelector('[data-rn]').onclick = () => { s.close(); renameTicker(sym); };
  s.el.querySelector('[data-pr]').onclick = () => { s.close(); if (!tk.price && !tk.cgId) { /* ensure the ticker exists for hand pricing */ } ACT['inv-price']({ dataset: { sym } }); };
  s.el.querySelector('[data-pd]').onclick = () => { s.close(); openPredict({ sym }); };
  s.el.querySelectorAll('[data-hdel]').forEach((b) => { b.onclick = async () => {
    const k = +b.dataset.hdel, p = h[k]; if (!p) return;
    if (!(await confirmDialog(`Delete the price ${fmt(p.price, p.quote || tk.quote)} from ${p.date}? ${p.src === 'trade' ? 'It came from a trade; the trade itself is not changed. ' : ''}Values and the graph go back to the price before it.`, 'Delete', true))) return;
    commit((d) => { const t = (d.settings.tickers || {})[sym]; if (!t || !t.history) return; const i = t.history.findIndex((x) => x.ts === p.ts && x.price === p.price && x.date === p.date); if (i < 0) return; t.history.splice(i, 1);
      const last = t.history[t.history.length - 1]; if (!t.cgId) { if (last) { t.price = last.price; t.quote = last.quote || t.quote; t.priceDate = last.date; } else { t.price = 0; t.priceDate = ''; } } });
    toast('Price deleted.'); s.close(); ACT['inv-ticker']({ dataset: { sym } }); }; });
};
// prices far away from the ones around them (a typing slip such as an extra zero): indexes in the history array
function oddPrices(h) {
  const out = new Set(); if (h.length < 3) return out;
  h.forEach((p, i) => { const near = h.slice(Math.max(0, i - 3), i + 4).filter((_, j) => j + Math.max(0, i - 3) !== i).map((x) => x.price).sort((a, b) => a - b), med = near[Math.floor(near.length / 2)]; if (med > 0 && (p.price > med * 4 || p.price < med / 4)) out.add(i); });
  return out;
}

// One entry menu for investments, same order everywhere: Trade, Transfer, Expense, Income.
// From a platform or an asset the platform is already chosen; fees of trades are booked as expenses on their own.
// on a platform's page the + button is already about that platform
export const hereAccount = () => (INV.sec === 'platform' && currentPlatform(get()) ? { ex: currentPlatform(get()) } : {});
export function invEntryMenu({ id = '', ex = '' } = {}) {
  const db = get(), a0 = db.accounts.find((x) => x.id === id), plat0 = ex || (a0 ? exchangeOf(a0) : '');
  const items = live(db.accounts).filter((x) => !x.archived && inInvest(x));
  // the middle + button arrives here without an account: the first thing offered is which account the entry is for
  const opts = items.map((x) => `<option value="${x.id}" ${a0 && a0.id === x.id ? 'selected' : ''}>${esc(accLabel(x))}</option>`).join('');
  const s = sheet(`${a0 || plat0 ? '' : `${selectField({ label: 'Which account is it for?', name: 'acc', aria: null, optionsHtml: `<option value="">Not sure yet, choose later</option>${opts}` })}`}
    <div class="invopts">${[['trade', 'Trade', 'Buy, sell or convert; the fee is saved with it'], ['p2p', 'P2P', 'Buy a coin with your bank or e-wallet, or sell it back, at the price you agreed'], ['spotpnl', 'Spot Profit / Loss', 'Trade a lot? Type your profit or loss for a period instead of every trade'], ['internal', 'Internal Transfer', 'Between wallets of the same platform (Spot, Earn, Futures, Margin). Free, no fee'], ['transfer', 'Transfer/Move', 'Between different platforms or accounts (Binance to Bybit, bank to exchange)'], ['expense', 'Expense', 'Buy goods, cashback, other costs'], ['income', 'Income', 'Yield, dividend, reward, or other income'], ['futures', 'Futures', 'Open or close a long or short; profit or loss is booked when you close']].map(([k, l, h]) => `${button({ html: `<b>${l}</b><small>${h}</small>`, kind: 'plain', cls: `invopt ${k === 'trade' ? 'main' : ''}`, attr: { 'data-k': k } })}`).join('')}</div>`, { title: plat0 ? `Record activity on ${plat0}` : 'What do you want to record?' });
  pickAll(s.el, { acc: { title: 'Account', addLabel: 'Add a new asset', onAdd: () => { addAsset({ onDone: (nid) => invEntryMenu({ id: nid }) }); s.close(); } } });
  s.el.querySelectorAll('[data-k]').forEach((b) => { b.onclick = async () => { const k = b.dataset.k, sel = s.el.querySelector('select[name=acc]'), pick = sel ? sel.value : '';
    const a = a0 || db.accounts.find((x) => x.id === pick), plat = plat0 || (a ? exchangeOf(a) : '');
    const onPlat = db.accounts.filter((x) => !x.deleted && !x.archived && inInvest(x) && plat && exchangeOf(x) === plat), first = a || onPlat.find((x) => x.cur === 'USDT' && walletOf(x) === 'Spot') || onPlat.find((x) => x.cur === 'USDT') || onPlat[0]; s.close();   // USDT first on that platform
    if (k === 'trade') return (await import('./trades.js')).openTrade({ asset: first && first.id, platform: plat || undefined });
    if (k === 'p2p') return (await import('./p2p.js')).openP2P({ asset: a ? a.id : '', platform: plat || undefined });
    if (k === 'futures') return (await import('./futures.js')).openFutures({ platform: plat || undefined });
    if (k === 'spotpnl') return (await import('./spotpnl.js')).openSpotPnl({ platform: plat || undefined });
    if (k === 'income') return openIncome({ asset: first && first.id });
    if (k === 'internal') return (await import('./internal.js')).openInternal({ asset: first && first.id, platform: plat || undefined });
    const { openEntry } = await import('./entry.js'); openEntry({ preset: k === 'transfer' ? { kind: 'transfer', acct: first ? first.id : '' } : { kind: 'expense', acct: first ? first.id : '' } }); }; });
}
ACT['plat-tx'] = () => {   // the Recent Transactions card, opened right where you are
  const db = get(), sel = currentPlatform(db), ids = new Set(live(db.accounts).filter((a) => inInvest(a) && platOf(a) === sel).map((a) => a.id));
  sheet(`<section class="invcard" data-key="${esc(sel)}">${txList(db, ids, sel)}</section>`, { title: `Recent transactions · ${sel}`, wide: true });
};
ACT['go-home'] = () => { location.hash = '#/home'; };
ACT['go-home-cal'] = () => { location.hash = '#/calendar'; };
ACT['go-home-acc'] = () => { location.hash = '#/accounts'; };
ACT['inv-add'] = (el) => invEntryMenu({ id: el && el.dataset ? el.dataset.id : '', ex: el && el.dataset ? el.dataset.ex : '' });

ACT['inv-pnl'] = () => {
  const c = INV.sec === 'platform' ? PNL.plat : PNL.home; if (!c) return;
  const { P, money } = c, sgn = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`, tone = (v) => (v > 0 ? 'cg' : v < 0 ? 'cr' : '');
  const chart = P.curve.length >= 2 ? `<div class="invline">${lineChart(P.curve, 'Profit and loss over time', (n) => f2(n, invC), 320, false, 120)}</div><p class="hint invspan">${esc(P.curve[0].l)} to ${esc(P.curve[P.curve.length - 1].l)}. Sales add their profit on the day they happen; the last point also counts today's gain on what you still hold.</p>` : '<p class="hint">Nothing sold yet, so there is no history to draw. Today the whole figure is the gain on what you still hold.</p>';
  sheet(`<section class="invcard"><b class="pnlbig ${tone(P.pnl)}">${sgn(P.pnl)}</b>${chart}<ul class="calfacts">
    <li><span>Unrealized <small class="muted">still held</small></span><b class="${tone(P.unrealP)}">${sgn(P.unrealP)}</b></li>
    <li><span>Realized <small class="muted">sold</small></span><b class="${tone(P.realAll)}">${sgn(P.realAll)}</b></li>
    <li><span>Realized this year</span><b class="${tone(P.realYr)}">${sgn(P.realYr)}</b></li>
    <li><span>Cost of what you still hold</span><b>${P.cost > 0 ? money(P.cost) : '—'}</b></li>
    <li><span>Interest earned <small class="muted">not in PnL</small></span><b class="${tone(P.earnAll)}">${sgn(P.earnAll)}</b></li></ul></section>`, { title: c.title, wide: true });
};
