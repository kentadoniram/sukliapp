// Core data layer: one JSON database kept in IndexedDB, plus the money maths.
// Every record has an id and updatedAt so two phones can merge their copies.

import { iconSvg, ICONS } from './caticons.js';
import { DAY_MS } from './time.js';
import { badNumber, setErrContext } from './errlog.js';
import { BADGE_COLORS } from './palette.js';
import { GICONS, gsvg, guessGroupG } from './pictures.js';

const DB_NAME = 'sukli';
const STORE = 'kv';
const KEY = 'db';

export const uid = () =>
  (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// BASE is the "ledger" currency: every entry's fx is stored as ledger-per-unit, so history never changes.
// HOME is the currency the person wants to see totals in (Settings). It may differ from BASE.
export const BASE = 'PHP';
export let HOME = 'PHP';
// v16.24: lastTxRate walks every entry; the answer is kept until the data is next changed (every change path calls syncHome)
const lastRateMemo = new Map();
export function syncHome() { lastRateMemo.clear(); HOME = (state && state.settings && state.settings.home) || BASE; return HOME; }

const CUR0 = {
  PHP: { sym: '₱', dec: 2 }, JPY: { sym: '¥', dec: 0 }, USD: { sym: '$', dec: 2 }, USDT: { sym: '₮', dec: 2 },
  BTC: { sym: '₿', dec: 6 }, EUR: { sym: '€', dec: 2 },
};
export const CRYPTO = ['USDT', 'USDC', 'DAI', 'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'TON', 'TRX', 'ADA', 'LTC', 'MATIC', 'FDUSD', 'U'];
function deriveCur(k) {
  if (CRYPTO.includes(k)) return { sym: k + ' ', dec: ['BTC', 'ETH'].includes(k) ? 6 : 2 };
  try {
    const nf = new Intl.NumberFormat('en-US', { style: 'currency', currency: k, currencyDisplay: 'narrowSymbol' });
    const part = nf.formatToParts(0).find((x) => x.type === 'currency');
    const sym = part && part.value !== k ? part.value : k + ' ';
    return { sym, dec: nf.resolvedOptions().maximumFractionDigits };
  } catch { return { sym: k + ' ', dec: 2 }; }
}
// reading any code (CUR.THB) works for every currency; Object.keys lists only those already read
export const CUR = new Proxy({ ...CUR0 }, {
  get(t, k) { if (typeof k === 'string' && !(k in t) && /^[A-Z][A-Z0-9]{0,9}$/.test(k)) t[k] = deriveCur(k); return t[k]; },
});
// coins and tokens (BBSOL, MNT as Mantle...) need more decimals than a fiat currency
export function applyCurDec(settings) { for (const [c, d] of Object.entries((settings && settings.curDec) || {})) CUR[c].dec = d; }
let ISO_SET;
export function ensureCurrency(db, code) {
  code = String(code || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]{0,9}$/.test(code)) return false;
  if (!ISO_SET) { try { ISO_SET = new Set(Intl.supportedValuesOf('currency')); } catch { ISO_SET = new Set(); } }
  db.settings.curDec = db.settings.curDec || {};
  if (ISO_SET.has(code) || db.settings.curDec[code] || CUR[code].dec > 2) return false;
  db.settings.curDec[code] = 8; CUR[code].dec = 8; return true;
}
let allCache;
export function allCurrencies() {
  if (allCache) return allCache;
  let fiat = [];
  try { fiat = Intl.supportedValuesOf('currency'); } catch { fiat = ['AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'EUR', 'GBP', 'HKD', 'IDR', 'INR', 'JPY', 'KRW', 'MYR', 'NZD', 'PHP', 'SGD', 'THB', 'TWD', 'USD', 'VND']; }
  allCache = [...new Set([...fiat, ...CRYPTO])].sort();
  return allCache;
}
export function curName(c) {
  const tk = state && state.settings && state.settings.tickers && state.settings.tickers[c]; if (tk && tk.name) return tk.name;
  const crypto = { USDT: 'Tether', USDC: 'USD Coin', DAI: 'Dai', BTC: 'Bitcoin', ETH: 'Ethereum', BNB: 'BNB', SOL: 'Solana', XRP: 'XRP', DOGE: 'Dogecoin', TON: 'Toncoin', TRX: 'TRON', ADA: 'Cardano', LTC: 'Litecoin', MATIC: 'Polygon', FDUSD: 'First Digital USD', U: 'United Stables' };
  if (crypto[c]) return crypto[c];
  try { return new Intl.DisplayNames(['en'], { type: 'currency' }).of(c) || c; } catch { return c; }
}

// "hide amounts" (the eye button): per device, kept in localStorage, never synced
export const priv = {
  on: (() => { try { return localStorage.getItem('sukli-hide') === '1'; } catch { return false; } })(),
  style: (() => { try { return localStorage.getItem('sukli-hidestyle') === 'blur' ? 'blur' : 'dot'; } catch { return 'dot'; } })(),
  setStyle(v) { this.style = v === 'blur' ? 'blur' : 'dot'; try { localStorage.setItem('sukli-hidestyle', this.style); } catch { /* blocked */ } },
  set(v) { this.on = !!v; try { localStorage.setItem('sukli-hide', this.on ? '1' : '0'); } catch { /* blocked */ } },
};

// a balance as the text to type into an amount box: no float noise, no trailing zeros (0.12345678, 1500)
// Amounts are kept as exact decimals at the asset's own unit size (raw units = amount x 10^decimals, like lamports for SOL, 6 for USDC/USDT, 8 for BTC).
// JavaScript numbers carry about 15 digits, so every amount and every balance is rounded to at most 9 decimals: no float dust is left behind, and "All" empties an account exactly.
export const UNIT_DEC = { BTC: 8, LTC: 8, SOL: 9, USDT: 6, USDC: 6, FDUSD: 6, DAI: 9, U: 6, ETH: 9, BNB: 9, XRP: 6, TRX: 6, TON: 9, DOGE: 8, ADA: 6, MATIC: 9 };
export const unitDec = (cur) => (UNIT_DEC[cur] != null ? UNIT_DEC[cur] : CRYPTO.includes(cur) ? 9 : 6);
export const r9 = (x) => { const v = Number((+x || 0).toFixed(9)); return Object.is(v, -0) ? 0 : v; };
export const toRaw = (x, cur) => Math.round(r9(x) * Math.pow(10, unitDec(cur)));            // integer raw units
export const fromRaw = (n, cur) => r9(n / Math.pow(10, unitDec(cur)));
export const qtyR = (x) => r9(x);   // saved amounts keep all 9 decimals whatever the coin, so "All" can never leave dust behind (older balances may have more digits than the coin's own unit)
export const exactAmt = (n) => { const t = Math.abs(n) < 5e-10 ? '0' : (+n).toFixed(9); return t.includes('.') ? t.replace(/\.?0+$/, '') : t; };
// A very small amount, compactly: 0.000001 is written 0.0₄1, meaning "0.0, then 4 more zeros, then the digits" (display only).
const SUB = '₀₁₂₃₄₅₆₇₈₉', subNum = (n) => String(n).split('').map((d) => SUB[+d]).join('');
export function tinyText(abs, sig = 4) {
  if (!(abs > 0) || abs >= 0.01) return null;
  const [m, e] = abs.toExponential(sig - 1).split('e'), digits = m.replace('.', '').replace(/0+$/, '') || '0', zeros = -(+e) - 1;
  return zeros >= 4 ? `0.0${subNum(zeros - 1)}${digits}` : `0.${'0'.repeat(zeros)}${digits}`;
}
export function fmt(n, cur = BASE, opts = {}) {
  badNumber(n, cur);
  const c = CUR[cur] || { sym: cur + ' ', dec: 2 };
  const hide = priv.on && !opts.force;
  if (hide && priv.style !== 'blur') return c.sym + '•••••';
  if (hide) return '\u2063' + fmt(n, cur, { ...opts, force: true }) + '\u2063';
  const full = !!opts.full || !!(state && state.settings && state.settings.coinFull);   // Settings can show coins in full precision; the default is 2 decimals everywhere
  const dec = opts.round ? 0 : opts.dp2 ? 2 : full ? c.dec : Math.min(c.dec, 2);      // display only: stored numbers and calculations keep their full precision
  let abs = Math.abs(n || 0);
  if (!full && !opts.round && CRYPTO.includes(cur) && abs > 0 && abs < 0.01) return (n < 0 ? '−' : opts.sign ? '+' : '') + c.sym + tinyText(abs);   // coins: a tiny amount is written compactly, not as 0.00
  if (opts.cut2 && dec >= 2) abs = Math.trunc(abs * 100 + 1e-7) / 100;   // list view only: show at most 2 decimals (cut, not rounded); stored value is untouched
  const s = abs.toLocaleString('en-US', { minimumFractionDigits: Math.min(dec, 2), maximumFractionDigits: full && !opts.cut2 && !opts.dp2 && CRYPTO.includes(cur) ? Math.max(dec, unitDec(cur)) : dec });   // coins keep up to 8 decimals, no trailing zeros past 2
  const sign = n < 0 && abs >= Math.pow(10, -dec) / 2 ? '−' : (opts.sign && n > 0 ? '+' : '');
  return sign + c.sym + s;
}

// a coin quantity as text: 2 decimals by default, up to 8 when Settings asks for full precision (display only)
export const qtyText = (n) => (state && state.settings && state.settings.coinFull ? null : tinyText(Math.abs(+n || 0)) && ((+n < 0 ? '−' : '') + tinyText(Math.abs(+n)))) || (+n || 0).toLocaleString('en-US', { maximumFractionDigits: state && state.settings && state.settings.coinFull ? 8 : 2 });

// short money for tight places (calendar cells): 1.2k, 85k, 1.3M
export function compact(n, cur = BASE) {
  const c = CUR[cur] || { sym: '' };
  if (priv.on && priv.style !== 'blur') return '•••';
  if (priv.on && !compact.inner) { compact.inner = true; const r = compact(n, cur); compact.inner = false; return '\u2063' + r + '\u2063'; }
  const a = Math.abs(n || 0);
  const t = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e4 ? Math.round(a / 1e3) + 'k' : a >= 1e3 ? (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(a));
  return c.sym + t;
}

// ---------- palette for category badges (white text on each) ----------
const BADGE = BADGE_COLORS;
export function groupColor(g) {
  let h = 0;
  for (const ch of String(g)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BADGE[h % BADGE.length];
}
// the picture for a category group (Food & Drinks, Travel...): the one you chose, else a default. Non-category names (account kinds) still get their first letter.
export function groupIconKey(g) { const m = (((get() || {}).settings || {}).groupIcons) || {}; return m[g] && (GICONS[m[g]] || ICONS[m[g]]) ? m[g] : guessGroupG(g); }
const gpic = (k) => (GICONS[k] ? gsvg(k) : iconSvg(k));
export function groupLetter(g) {
  if (g === 'Transfer') return '⇄';
  if (g === 'Adjustments') return '±';
  { const db = get() || {}, cust = ((db.settings || {}).groupIcons || {})[g]; if (cust || (db.categories || []).some((c) => !c.deleted && c.group === g)) return gpic(groupIconKey(g)); }
  const m = String(g).match(/[A-Za-z0-9]/);
  return m ? m[0].toUpperCase() : '·';
}

// ---------- dates ----------
export const p2 = (n) => String(n).padStart(2, '0');
export function nowStamp(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}
// shared date helpers: every module uses these, so "today" is always the person's local day (never the UTC day)
export const today = () => nowStamp().slice(0, 10);
export const lastDay = (y, m) => new Date(y, m, 0).getDate();
export const toLocalInput = (s) => String(s).slice(0, 16).replace(' ', 'T');
export const fromLocalInput = (v) => (v.length === 16 ? v + ':00' : v).replace('T', ' ');
export const monthOf = (s) => String(s).slice(0, 7);
export const thisMonth = () => nowStamp().slice(0, 7);
export function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
}
const monthLabels = new Map();   // formatting a date is slow and Home asks for the same month many times
export function monthLabel(ym) {
  let v = monthLabels.get(ym);
  if (v === undefined) {
    const [y, m] = ym.split('-').map(Number);
    v = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    monthLabels.set(ym, v);
  }
  return v;
}
export function dayLabel(s) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}

// ---------- store ----------
let state = null;
let rev = 0;   // bumped on every change, so work that only depends on the data can be reused until the next change
const memo = new Map();
export const memoRev = () => rev;
const subs = new Set();
let saveTimer = null;

export function emptyDb() {
  return {
    v: 1,
    settings: {
      base: BASE, deviceId: uid(), driveClientId: '', autoSync: false, lastSync: 0,
      showHome: true, remindDays: 3, home: BASE, liveRates: true, live: null, rates: {}, binDays: 30, excludeGroups: ['Capital Loss/Distribution', 'Crypto Buy'], lastAcct: '',
      cloud: { url: '', key: '', email: '', auto: true },
    },
    accounts: [], categories: [], txs: [], budgets: [], goals: [],
  };
}

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function readRaw(key = KEY) {
  try {
    const db = await idb();
    return await new Promise((res, rej) => {
      const q = db.transaction(STORE).objectStore(STORE).get(key);
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  } catch (e) {
    if (key !== KEY) return null;
    try { return JSON.parse(localStorage.getItem('sukli-db') || 'null'); } catch { return null; }
  }
}
async function writeRaw(obj, key = KEY) {
  try {
    const db = await idb();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(obj, key);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) {
    if (key === KEY) try { localStorage.setItem('sukli-db', JSON.stringify(obj)); } catch { /* storage full or blocked */ }
  }
}

export async function load() {
  const raw = await readRaw();
  state = raw && raw.v ? raw : emptyDb(); try { upgradeCashback(state); } catch { /* old data */ } rev++; memo.clear();
  try { fixRouteNames(state); } catch { /* old data without accounts */ }
  state.settings = { ...emptyDb().settings, ...state.settings };
  if (!Array.isArray(state.goals)) state.goals = [];
  applyCurDec(state.settings);
  try { syncLoans(state); } catch { /* old data */ }
  syncHome();
  return state;
}
export const get = () => state;
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }

// ---- platform > wallet > asset scope (used by the Budget and Analytics filters) ----
// keys: '' = everything, 'p:Binance' = a platform, 'w:Binance|Earn' = one wallet, 'a:<id>' (or a bare id) = one asset/account
export function scopeIds(db, key) {
  if (!key) return null;
  const live = db.accounts.filter((a) => !a.deleted), [k, v] = key.includes(':') ? [key[0], key.slice(2)] : ['a', key];
  if (k === 'p') return new Set(live.filter((a) => (a.exchange || '') === v).map((a) => a.id));
  if (k === 'w') { const [ex, w] = v.split('|'); return new Set(live.filter((a) => (a.exchange || '') === ex && walletOf(a) === w).map((a) => a.id)); }
  return new Set([v]);
}
// the choices as <optgroup>s: each platform with its wallets and assets, then the other accounts
export function scopeOptionsHtml(db, cur, esc) {
  const live = db.accounts.filter((a) => !a.deleted && !a.archived), on = (k) => (cur === k || cur === k.replace(/^a:/, '') ? 'selected' : '');
  const byEx = new Map(); for (const a of live) if (a.exchange) { if (!byEx.has(a.exchange)) byEx.set(a.exchange, []); byEx.get(a.exchange).push(a); }
  const nb = '\u00a0\u00a0';
  let h = `<option value="">All accounts</option>`;
  for (const [ex, list] of [...byEx.entries()].sort((x, y) => x[0].localeCompare(y[0]))) {
    const ws = [...new Set(list.map(walletOf))];
    h += `<optgroup label="${esc(ex)}"><option value="p:${esc(ex)}" ${on('p:' + ex)}>All of ${esc(ex)}</option>` + ws.map((w) => `<option value="w:${esc(ex)}|${esc(w)}" ${on('w:' + ex + '|' + w)}>${nb}${esc(w)} wallet (all assets)</option>` + list.filter((a) => walletOf(a) === w).map((a) => `<option value="a:${a.id}" ${on('a:' + a.id)}>${nb}${nb}${esc(a.cur)} · ${esc(a.name)}</option>`).join('')).join('') + '</optgroup>';
  }
  const rest = live.filter((a) => !a.exchange).sort((x, y) => x.name.localeCompare(y.name));
  if (rest.length) h += `<optgroup label="Other accounts">${rest.map((a) => `<option value="a:${a.id}" ${on('a:' + a.id)}>${esc(a.name)}</option>`).join('')}</optgroup>`;
  return h;
}
// a transfer labelled "A to B" or "A → B" keeps following the account names: rename "SMBC" and its entries say the new name
export function fixRouteNames(d) {
  if (!d || !d.accounts || !d.txs) return;
  const nm = new Map(d.accounts.filter((a) => !a.deleted).map((a) => [a.id, a.name.trim()])), live = new Set([...nm.values()].map((x) => x.toLowerCase()));
  for (const t of d.txs) {
    if (t.deleted || t.kind !== 'transfer' || t.trade || t.debtPay || t.debtBorrow || t.lent || t.lentBack || t.advance || t.advSettle || !t.name) continue;
    const m = /^(.+?)\s*(→|->|\sto\s)\s*(.+)$/i.exec(t.name.trim()); if (!m) continue;
    const fn = nm.get(t.acct), tn = nm.get(t.toAcct); if (!fn || !tn) continue;
    const l = m[1].trim().toLowerCase(), r = m[3].trim().toLowerCase(), lOk = l === fn.toLowerCase(), rOk = r === tn.toLowerCase();
    if (lOk && rOk) continue;
    const lStale = !live.has(l), rStale = !live.has(r);
    if (t.autoRoute ? (lStale || rStale || !lOk || !rOk) : ((lOk && rStale) || (rOk && lStale))) {
      const sep = m[2].trim() === 'to' ? ' to ' : ` ${m[2].trim()} `; t.name = `${fn}${sep}${tn}`; t.autoRoute = true; stamp(t); }
  }
}
// ---- general undo (this session only, last 25 changes, never for imports/restores/sync) ----
// Before each commit the data (entries, accounts, categories, budgets, merchant list, custom account types) is kept as text; if the commit changed any of it, that
// text becomes one undo step. Quick commits within 0.8 s are one step. Undoing puts the old records back with a new "updated" time so sync carries the change,
// and entries that were added are moved to the Recycle bin instead of being erased.
const UNDO_MAX = 25, UNDO_BYTES = 30e6, undoStack = [], redoStack = []; let undoAt = 0;
const undoPartsOf = (d) => JSON.stringify({ txs: d.txs, accounts: d.accounts, categories: d.categories, budgets: d.budgets, goals: d.goals || [], merchants: d.settings.merchants || null, merchantInfo: d.settings.merchantInfo || null, customTypes: d.settings.customTypes || null, typeLabels: d.settings.typeLabels || null });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function undoLabel(t0, nTx) {
  const touched = state.txs.filter((t) => t.updatedAt >= t0), added = state.txs.length - nTx, dels = touched.filter((t) => t.deleted).length;
  if (added > 0) return `Added ${plural(added, 'entry', 'entries')}`;
  if (touched.length && dels === touched.length) return `Deleted ${plural(dels, 'entry', 'entries')}`;
  if (touched.length) return `Edited ${plural(touched.length, 'entry', 'entries')}`;
  const ac = state.accounts.filter((a) => a.updatedAt >= t0).length; if (ac) return `Changed ${plural(ac, 'account', 'accounts')}`;
  const ca = state.categories.filter((c) => c.updatedAt >= t0).length; if (ca) return `Changed ${plural(ca, 'category', 'categories')}`;
  return 'Changed your data';
}
// what a step changed, in plain lines (kept with the step so the history can say what an undo would take back)
function describeChange(beforeJson, d) {
  let b; try { b = JSON.parse(beforeJson); } catch { return []; }
  const out = [], cm = new Map(d.categories.map((c) => [c.id, c.name])), am = new Map(d.accounts.map((a) => [a.id, a.name]));
  const show = (t) => { const nm = t.name || cm.get(t.cat) || t.kind || 'entry', a = (t.amount != null) ? ` ${fmt(t.amount, t.cur || HOME)}` : ''; return `${nm}${a} · ${String(t.date || '').slice(0, 10)}`; };
  const was = new Map((b.txs || []).map((t) => [t.id, t]));
  for (const t of d.txs) {
    const o = was.get(t.id);
    if (!o) { if (!t.deleted) out.push(`Added entry: ${show(t)}`); continue; }
    if (JSON.stringify(o) === JSON.stringify(t)) continue;
    if (t.deleted && !o.deleted) { out.push(`Deleted entry: ${show(o)}`); continue; }
    if (!t.deleted && o.deleted) { out.push(`Restored entry: ${show(t)}`); continue; }
    const ch = [];
    if (o.amount !== t.amount) ch.push(`amount ${fmt(o.amount, o.cur || HOME)} to ${fmt(t.amount, t.cur || HOME)}`);
    if (String(o.date).slice(0, 16) !== String(t.date).slice(0, 16)) ch.push(`date ${String(o.date).slice(0, 10)} to ${String(t.date).slice(0, 10)}`);
    if (o.name !== t.name) ch.push(`name "${o.name || ''}" to "${t.name || ''}"`);
    if (o.cat !== t.cat) ch.push(`category ${cm.get(o.cat) || '?'} to ${cm.get(t.cat) || '?'}`);
    if (o.acct !== t.acct) ch.push(`account ${am.get(o.acct) || '?'} to ${am.get(t.acct) || '?'}`);
    out.push(`Edited entry: ${show(o)}${ch.length ? ' (' + ch.slice(0, 3).join(', ') + ')' : ''}`);
  }
  for (const [k, word, nameOf] of [['accounts', 'account', (r) => r.name], ['categories', 'category', (r) => r.name]]) {
    const w = new Map((b[k] || []).map((r) => [r.id, r]));
    for (const r of d[k]) { const o = w.get(r.id); if (!o) { if (!r.deleted) out.push(`Added ${word}: ${nameOf(r)}`); } else if (JSON.stringify(o) !== JSON.stringify(r)) out.push(r.deleted && !o.deleted ? `Deleted ${word}: ${nameOf(o)}` : `Changed ${word}: ${nameOf(r)}`); }
  }
  if (JSON.stringify(b.budgets || []) !== JSON.stringify(d.budgets || [])) out.push('Changed budgets');
  if (JSON.stringify(b.goals || []) !== JSON.stringify(d.goals || [])) out.push('Changed savings goals');
  if (JSON.stringify(b.merchants || null) !== JSON.stringify(d.settings.merchants || null)) out.push('Changed the merchant list');
  return out.length > 8 ? [...out.slice(0, 7), `and ${out.length - 7} more`] : out;
}
function trimUndo() { let bytes = undoStack.reduce((q, s) => q + s.snap.length, 0); while (undoStack.length > UNDO_MAX || (undoStack.length > 1 && bytes > UNDO_BYTES)) bytes -= undoStack.shift().snap.length; }
export const undoInfo = () => ({ undo: undoStack.length ? { label: undoStack[undoStack.length - 1].label, at: undoStack[undoStack.length - 1].at, count: undoStack.length } : null, redo: redoStack.length ? { label: redoStack[redoStack.length - 1].label } : null });
// ---- undo history kept across restarts (IndexedDB key 'undo'). Only trusted when the data is exactly as it was when it was saved; capped at 16 MB (oldest steps drop first). ----
const UNDO_KEEP_BYTES = 16e6; let undoSaveTimer = 0;
const sigOf = (d) => { let h = 5381; const add = (str) => { for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; };
  for (const k of ['txs', 'accounts', 'categories']) for (const r of d[k]) if (!r.deleted) add(r.id + '@' + r.updatedAt + ';'); add(JSON.stringify(d.budgets || []).length + '|' + JSON.stringify(d.settings.merchants || null) + JSON.stringify(d.settings.customTypes || null) + JSON.stringify(d.settings.typeLabels || null)); return h; };
function saveUndoNow() {
  clearTimeout(undoSaveTimer); if (!state) return;
  const cap = (list) => { const out = []; let bytes = 0; for (let i = list.length - 1; i >= 0; i--) { bytes += list[i].snap.length; if (out.length && bytes > UNDO_KEEP_BYTES) break; out.unshift(list[i]); } return out; };
  writeRaw({ sig: sigOf(state), undo: cap(undoStack), redo: cap(redoStack) }, 'undo');
}
const saveUndoSoon = () => { clearTimeout(undoSaveTimer); undoSaveTimer = setTimeout(saveUndoNow, 1200); };
export async function undoLoad() {
  undoStack.length = 0; redoStack.length = 0;
  try { const o = await readRaw('undo'); if (o && state && !undoStack.length && o.sig === sigOf(state)) { undoStack.push(...(o.undo || [])); redoStack.push(...(o.redo || [])); trimUndo(); } } catch { /* no history */ }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveUndoNow(); });
}
export const undoClear = () => { undoStack.length = 0; redoStack.length = 0; saveUndoNow(); };
// the list shown on the history page: newest first
export const undoWipe = () => { undoClear(); subs.forEach((f) => f(state)); };
export const undoHistory = () => ({ undo: undoStack.map((x, i) => ({ i, label: x.label, detail: x.detail || [], at: x.at, kb: Math.round(x.snap.length / 1024) })).reverse(), redo: redoStack.map((x, i) => ({ i, label: x.label, at: x.at })).reverse() });
export function undoSteps(n) { let last = null; for (let i = 0; i < n; i++) { const l = undoLast(); if (!l) break; last = l; } return last; }
function applyParts(json) {
  const t = JSON.parse(json), now = Date.now(); rev++; memo.clear();
  for (const k of ['txs', 'accounts', 'categories']) {
    const cur = state[k], want = new Map((t[k] || []).map((r) => [r.id, r])), have = new Set(cur.map((r) => r.id));
    for (let i = 0; i < cur.length; i++) {
      const r = cur[i], w = want.get(r.id);
      if (!w) { if (!r.deleted) { r.deleted = true; r.deletedAt = now; r.updatedAt = now; } }
      else if (JSON.stringify(w) !== JSON.stringify(r)) cur[i] = { ...w, updatedAt: now };
    }
    for (const [id, w] of want) if (!have.has(id)) cur.push({ ...w, updatedAt: now });
  }
  state.budgets = t.budgets || []; state.goals = t.goals || [];
  for (const k of ['merchants', 'customTypes', 'typeLabels']) { if (t[k] == null) delete state.settings[k]; else state.settings[k] = t[k]; }
  syncLoans(state); fixRouteNames(state); syncHome(); clearTimeout(saveTimer); saveTimer = setTimeout(() => writeRaw(state), 150); subs.forEach((f) => f(state));
}
export function undoLast() { const s = undoStack.pop(); if (!s) return null; undoAt = 0; redoStack.push({ label: s.label, at: Date.now(), snap: undoPartsOf(state), detail: s.detail }); applyParts(s.snap); saveUndoSoon(); return s.label; }
export function redoLast() { const s = redoStack.pop(); if (!s) return null; undoAt = 0; undoStack.push({ label: s.label, at: Date.now(), snap: undoPartsOf(state), detail: s.detail }); applyParts(s.snap); saveUndoSoon(); return s.label; }
export function commit(mutator) {
  const track = !!state && (!undoStack.length || Date.now() - undoAt > 800); let before = null; const t0 = Date.now(), nTx = state ? state.txs.length : 0;
  if (track) before = undoPartsOf(state);
  mutator(state); syncCashback(state); syncLoans(state); rev++; memo.clear(); fixRouteNames(state);
  syncHome();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeRaw(state), 150);
  if (before !== null && undoPartsOf(state) !== before) { undoStack.push({ label: undoLabel(t0, nTx), at: t0, snap: before, detail: describeChange(before, state) }); undoAt = Date.now(); redoStack.length = 0; trimUndo(); saveUndoSoon(); }
  subs.forEach((f) => f(state));
}
// saves without redrawing: for text boxes, where a redraw would steal focus from the next box
export function commitQuiet(mutator) {
  mutator(state); syncCashback(state); syncLoans(state); rev++; memo.clear(); fixRouteNames(state);
  syncHome();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeRaw(state), 150);
}
export async function flush() { clearTimeout(saveTimer); await writeRaw(state); }

export function replaceAll(next) {
  state = next; upgradeCashback(state); syncCashback(state); syncLoans(state); rev++; memo.clear();
  state.settings = { ...emptyDb().settings, ...state.settings };
  applyCurDec(state.settings);
  syncHome();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeRaw(state), 150);
  subs.forEach((f) => f(state));
}

export const stamp = (rec) => { rec.updatedAt = Date.now(); return rec; };
export const live = (arr) => arr.filter((x) => !x.deleted);
// Investments are Platform (Binance, Bybit, KuCoin…) > wallet inside it (Spot, Funding, Futures, Margin, Earn) > asset (BTC, USDT, SOL).
// One account is one asset in one wallet of one platform. accLabel always says where it is, whatever the account was named.
export const WALLETS = ['Spot', 'Margin', 'Futures', 'Options', 'Earn', 'Loan', 'Funding', 'ETF', 'TradFi', 'Other'];
// what each trading account inside a platform is for (a platform such as Binance, Bitget or Bybit has several; the same coin can sit in more than one)
export const WALLET_INFO = {
  Spot: 'Spot: buy and sell coins directly, with your own money and no borrowing.',
  Margin: 'Margin: another trading account. Sukli tracks it like Spot (buys, sells, fees). Borrowing, leverage and funding fees are not tracked: use Adjust Balance to match the exchange.',
  Futures: 'Futures: another trading account. Sukli tracks it like Spot (buys, sells, fees). Funding fees and leverage are not tracked: use Adjust Balance to match the exchange.',
  Earn: 'Earn: a separate product where coins are put aside to earn interest or yield.',
  Funding: 'Funding: where coins wait before you move them to Spot, Margin or Futures, or send them out.',
  Options: 'Options: trade option contracts (the right to buy or sell at a set price). Risky.',
  ETF: 'ETF: exchange-traded fund products offered by the platform.',
  TradFi: 'TradFi: traditional-finance products such as stocks, indices, gold and forex contracts.',
  Loan: 'Loan: coins locked as collateral for a Crypto Loan. They return to Spot when the loan is repaid.',
  Other: 'Other: any other account or product on the platform.',
};
export const walletOf = (a) => (a && a.exchange ? a.wallet || 'Spot' : '');
// Trade and Transfer/Move only offer Spot wallets (and ordinary accounts): coins cannot be moved between platforms from Futures, Options, Margin and the like (v16.103)
export const isSpotAcct = (a) => !!a && (!a.exchange || walletOf(a) === 'Spot');
// Earn is a passive product: it only receives coins by Internal Transfer and pays Interest. No trading, no hand-made entries.
export const isEarnAcct = (a) => !!(a && a.exchange && walletOf(a) === 'Earn');
export const EARN_BLOCK = 'An account cannot be changed to Earn. To put coins in Earn, use Internal Transfer from Spot, Margin or Other into an Earn account.';
export const EARN_MSG = 'Earn only collects interest. Move coins in or out with Internal Transfer (Spot to Earn, Earn to Spot).';
// the platform an investment account sits on: the one you set, or (for imported accounts) the one named in its name, like "Bitget USD"
const PLAT_NAMES = { bybit: 'Bybit', bitget: 'Bitget', okx: 'OKX', binance: 'Binance', kucoin: 'KuCoin', mexc: 'MEXC', 'gate.io': 'Gate.io', 'coins.ph': 'Coins.ph', phantom: 'Phantom', metamask: 'MetaMask', ledger: 'Ledger', 'trust wallet': 'Trust Wallet' };
export function platformOf(a) {
  if (!a) return '';
  if (a.exchange) return a.exchange;
  if (!(a.type === 'crypto' || a.type === 'invest' || a.invtab)) return '';
  const m = String(a.name || '').match(/bybit|bitget|okx|binance|kucoin|mexc|gate\.io|coins\.ph|phantom|metamask|ledger|trust wallet/i);
  return m ? PLAT_NAMES[m[0].toLowerCase()] || m[0] : '';
}
// "Platform (Where) Asset", for example Bitget (Spot) USDT. Accounts outside an exchange keep their own name.
export function assetName(a) {
  if (!a) return '';
  const tk = (((((get() || {}).settings) || {}).tickers || {})[a.cur] || {}).ticker;
  let n = String(a.name || '');
  for (const w of [platformOf(a), a.wallet, 'Spot']) if (w) n = n.replace(new RegExp('\\b' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'ig'), ' ');
  n = n.replace(/[·()\-–—]+/g, ' ').replace(/\s+/g, ' ').trim();
  return n || tk || a.cur || '';
}
export function accLabel(a) {
  if (!a) return '';
  const ex = platformOf(a);
  if (ex) return `${ex} (${a.wallet || 'Spot'}) ${assetName(a)}`;
  return a.name || '';
}
// an investment account as Platform.Asset (Bitget.BTC); any other account by its own name
export function accDot(a) { if (!a) return ''; const ex = platformOf(a); return ex ? `${ex}.${assetName(a)}` : a.name || ''; }
// reused until the data changes (the key also checks the sizes, in case something edits the data directly)
const cached = (db, name, make) => {
  if (db !== state) return make();
  const k = `${rev}:${db.accounts.length}:${db.txs.length}`, h = memo.get(name);
  if (h && h.k === k) return h.v;
  const v = make(); memo.set(name, { k, v }); return v;
};
export const accountMap = (db) => new Map(cached(db, 'acctmap', () => new Map(db.accounts.map((a) => [a.id, a]))));
export const catMap = (db) => new Map(db.categories.map((c) => [c.id, c]));

// ---------- maths ----------
// a transfer may carry a fee, paid from the sender's side (extra on top) or taken out of what the receiver gets
export const feeOf = (t) => (t.kind === 'transfer' && t.fee > 0 ? t.fee : 0);
// how a transaction changes one account (own currency)
export function deltaFor(t, id) {
  if (t.memo) return 0;   // a report-only entry (realized trading profit or loss): it counts in income and expenses, never in a balance
  if (t.kind === 'income') return t.acct === id ? t.amount : 0;
  if (t.kind === 'expense') return t.acct === id ? -t.amount : 0;
  let d = 0;
  if (t.acct === id) d -= t.amount + (t.feeBy === 'to' ? 0 : feeOf(t));
  if (t.toAcct === id) d += (t.toAmount != null ? t.toAmount : t.amount) - (t.feeBy === 'to' ? feeOf(t) : 0);
  return d;
}
// the day an account's opening balance counts from: set by the user, or read from the Starting Balance row of an imported file
export const openDateOf = (a) => a.openDate || (a.openRow && a.openRow.date ? a.openRow.date.slice(0, 10) : '');
// the date an opening balance really counts from: if the account already has an entry before its stated opening date (a conflict), it moves back to the first entry's day
export function openDates(db) {
  const first = new Map();
  for (const t of db.txs) { if (t.deleted) continue; const d = (t.date || '').slice(0, 10); if (!d) continue; if (t.acct && (!first.has(t.acct) || d < first.get(t.acct))) first.set(t.acct, d); if (t.kind === 'transfer' && t.toAcct && (!first.has(t.toAcct) || d < first.get(t.toAcct))) first.set(t.toAcct, d); }
  const out = new Map();
  for (const a of db.accounts) { const od = openDateOf(a), f = first.get(a.id); out.set(a.id, od && f && f < od ? f : od); }
  return out;
}
export function balances(db, asOf) {
  if (asOf) return balancesAt(db, asOf);
  return new Map(cached(db, 'bal', () => balancesAt(db)));
}
function balancesAt(db, asOf) {
  const b = new Map();
  const ods = openDates(db);
  for (const a of db.accounts) if (!a.deleted) { const od = ods.get(a.id) || ''; b.set(a.id, !asOf || !od || od + ' 00:00:00' <= asOf ? a.open || 0 : 0); }
  const add = (id, v) => { if (b.has(id)) b.set(id, r9(b.get(id) + v)); };
  for (const t of db.txs) {
    if (t.deleted || (asOf && t.date > asOf)) continue;
    if (t.memo) continue;
    if (t.kind === 'income') add(t.acct, t.amount);
    else if (t.kind === 'expense') add(t.acct, -t.amount);
    else if (t.kind === 'transfer') { add(t.acct, deltaFor(t, t.acct)); add(t.toAcct, deltaFor(t, t.toAcct)); }
  }
  return b;
}

// what an account held just before and just after one entry, as the books stand now. Entries on the same date count in the order they were made.
// Worked out fresh every time it is asked, so a later change to any entry or to the opening balance shows up at once.
export function balanceAround(db, id, t) {
  const upto = balances(db, t.date).get(id) || 0, key = (x) => [x.date, x.updatedAt || 0, String(x.id)];
  const later = (x) => { const a = key(x), b = key(t); return a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])); };
  let after = upto; for (const x of db.txs) if (!x.deleted && x.id !== t.id && x.date === t.date && later(x)) after -= deltaFor(x, id);
  after = r9(after); return { before: r9(after - deltaFor(t, id)), after };
}
export function sortedTxs(db) {
  return live(db.txs).slice().sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : (b.updatedAt || 0) - (a.updatedAt || 0));
}

// ledger value of 1 unit of `cur`: your manual rate, else the live rate, else the one used on the newest entry
export function rateFor(db, cur) {
  if (cur === BASE) return 1;
  if (db.settings.rates && db.settings.rates[cur] > 0) return db.settings.rates[cur];
  const tk = db.settings.tickers && db.settings.tickers[cur];            // a stock or token you added yourself, priced by hand or by its last trade
  if (tk && tk.price > 0 && tk.quote && tk.quote !== cur && !(tk.cgId && liveRate(db, cur) > 0)) { const q = rateFor(db, tk.quote); if (q > 0) return tk.price * q; }
  const lv = liveRate(db, cur);
  if (lv > 0) return lv;
  return lastTxRate(db, cur);
}
export function liveRate(db, cur) {
  // a code you gave your own decimals (MNT as Mantle, BBSOL) is a token, not the bank currency of the same name
  const tk0 = db.settings.tickers && db.settings.tickers[cur];
  if (db.settings.curDec && db.settings.curDec[cur] && !CRYPTO.includes(cur) && !(tk0 && tk0.cgId)) return 0;
  const l = db.settings.live;
  if (!l || !l.usd) return 0;
  const a = l.usd[BASE], b = l.usd[cur];
  return a > 0 && b > 0 ? a / b : 0;
}
export function lastTxRate(db, cur) {
  if (db === state && lastRateMemo.has(cur)) return lastRateMemo.get(cur);
  const v = lastTxRateRaw(db, cur); if (db === state) lastRateMemo.set(cur, v); return v;
}
// The reference rate of last resort (no live rate, no price you set): what your own recent entries in that currency used. It is only a reference for showing approximate
// equivalents, so one entry with an unusual rate must not move it: an entry whose rate you typed yourself (fxm) is skipped, and when the newest few entries disagree with
// their own middle value by more than 10 % the middle value is used. Each entry keeps its own rate either way.
function lastTxRateRaw(db, cur) {
  const use = [];
  for (const t of db.txs) { if (t.deleted || t.cur !== cur || !(t.fx > 0) || t.fxm) continue; use.push(t); }
  if (!use.length) return 0;
  use.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : (y.updatedAt || 0) - (x.updatedAt || 0)));
  const newest = use[0].fx, recent = use.slice(0, 9).map((t) => t.fx).sort((x, y) => x - y);
  if (recent.length < 5) return newest;
  const mid = recent[recent.length >> 1];
  return Math.abs(newest / mid - 1) > 0.1 ? mid : newest;
}
// the value of 1 HOME unit in ledger terms on a given day, taken from your own entries in that currency
// (so the rate you really used then is kept); falls back to today's rate
let hcache = { key: '', arr: [] };
export function homeRate(db, date) {
  if (HOME === BASE) return 1;
  const key = db.txs.length + ':' + HOME + ':' + db.txs.reduce((m, t) => (t.updatedAt > m ? t.updatedAt : m), 0);
  if (hcache.key !== key) {
    hcache = { key, arr: db.txs.filter((t) => !t.deleted && t.cur === HOME && t.fx > 0).map((t) => [t.date.slice(0, 10), t.fx]).sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
  }
  const arr = hcache.arr, d = (date || '').slice(0, 10);
  if (!arr.length || !d) return rateFor(db, HOME) || 1;
  let lo = 0, hi = arr.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m][0] < d) lo = m + 1; else hi = m; }
  const c = [arr[lo], arr[lo - 1]].filter(Boolean).sort((x, y) => Math.abs(new Date(x[0]) - new Date(d)) - Math.abs(new Date(y[0]) - new Date(d)))[0];
  return c[1];
}
// value of one unit of `t.cur` in HOME terms, using the rate that was used when the entry was made
export function factorFor(db, t, cur = t.cur, fx = t.fx) {
  if (cur === HOME) return 1;
  return (fx > 0 ? fx : (rateFor(db, cur) || 1)) / homeRate(db, t.date);
}
// what one unit of this entry's currency was worth in HOME when the entry was made: the rate saved with the entry (hfx), never today's.
// Older entries without hfx use the rate they were saved with (fx) against the home rate of their own date.
export const homePer = (db, t) => (t.cur === HOME ? 1 : t.hfx > 0 ? t.hfx : factorFor(db, t));
// what one unit of an account currency is worth in HOME today
export const homeFx = (db, cur) => (cur === HOME ? 1 : (rateFor(db, cur) || 0) / (rateFor(db, HOME) || 1));

const itemsMatch = (t) =>
  t.items && t.items.length && Math.abs(t.items.reduce((s, i) => s + (+i.amt || 0), 0) - t.amount) < 0.01;

export const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

// every money movement of a month in base currency, split by item when a receipt was itemised
export function monthParts(db, ym) { return cached(db, `monthparts:${ym}:${SCOPE ? [...SCOPE].join(',') : ''}`, () => partsOf(db, (t) => t.date.startsWith(ym))).slice(); }   // the same month is asked for by many cards: work it out once per change of data
// the same, for any date range (YYYY-MM-DD, inclusive)
export function partsBetween(db, from, to) { return partsOf(db, (t) => { const d = t.date.slice(0, 10); return d >= from && d <= to; }); }
export const memoized = cached;   // for other modules: the same reuse-until-the-data-changes cache
// while a scope is set (Budget filter), every report only counts entries from those accounts
let SCOPE = null;
export function withScope(ids, fn) { const prev = SCOPE; SCOPE = ids; try { return fn(); } finally { SCOPE = prev; } }
// an expense the company will pay back (reimbursable): while it waits it is NOT your spending; once paid, only the part the company did not pay counts
export { reimbKeep };
import { reimbKeep } from './reimbkeep.js';
import { syncCashback, upgradeCashback } from './cashback.js';
import { syncLoans } from './loansync.js';
export function partsOf(db, inRange) {
  const ex = new Set(db.settings.excludeGroups || []);
  const cats = catMap(db), out = [];
  const amap = accountMap(db);
  for (const t of db.txs) {
    if (t.deleted || t.reval || !inRange(t)) continue;
    if (SCOPE && !SCOPE.has(t.kind === 'transfer' && t.feeBy === 'to' ? t.toAcct : t.acct)) continue;
    if (t.kind === 'transfer') {          // only its fee counts as spending
      if (feeOf(t) && t.feeCat) {
        const c = cats.get(t.feeCat), g = c ? c.group : 'Uncategorized';
        if (!ex.has(g)) {
          const feeCur = t.feeCur || (t.feeBy === 'to' ? (amap.get(t.toAcct) || {}).cur : t.cur) || t.cur;
          out.push({ t, kind: 'expense', cat: t.feeCat, group: g, v: feeOf(t) * factorFor(db, t, feeCur, t.feeFx || t.fx), label: (t.name || 'Transfer') + ' fee', split: false, fee: true, acct: t.feeBy === 'to' ? t.toAcct : t.acct });
        }
      }
      continue;
    }
    if (t.kind === 'income' && t.reimbBack) continue;   // money the company paid back is not income
    const keep = reimbKeep(t); if (t.kind === 'expense' && keep <= 0) continue;
    const f = factorFor(db, t) * keep, split = itemsMatch(t);
    const parts = split ? t.items.map((i) => ({ cat: i.cat || t.cat, v: i.amt * f, label: i.n || t.name }))
      : [{ cat: t.cat, v: t.amount * f, label: t.name }];
    for (const p of parts) {
      const c = cats.get(p.cat), g = c ? c.group : 'Uncategorized';
      if (ex.has(g)) continue;
      out.push({ t, kind: t.kind, cat: p.cat, group: g, v: p.v, label: p.label || t.name || (c ? c.name : ''), split, acct: t.acct });
    }
  }
  return out;
}

// per day of a month: outflow, inflow (both honour "left out" groups) and transfers, all in base currency
export function dayTotals(db, ym) {
  const days = new Map();
  const d = (n) => { if (!days.has(n)) days.set(n, { out: 0, inc: 0, tr: 0, n: 0 }); return days.get(n); };
  for (const p of monthParts(db, ym)) { const x = d(+p.t.date.slice(8, 10)); if (p.kind === 'income') x.inc += p.v; else x.out += p.v; }
  for (const t of db.txs) {
    if (t.deleted || !t.date.startsWith(ym)) continue;
    const x = d(+t.date.slice(8, 10)); x.n++;
    if (t.kind === 'transfer') x.tr += t.amount * factorFor(db, t);
  }
  return days;
}

export function monthStats(db, ym) {
  const out = { income: 0, spent: 0, byGroup: new Map(), byCat: new Map(), count: 0 };
  const seen = new Set();
  for (const p of monthParts(db, ym)) {
    seen.add(p.t.id);
    if (p.kind === 'income') out.income += p.v;
    else {
      out.spent += p.v;
      out.byGroup.set(p.group, (out.byGroup.get(p.group) || 0) + p.v);
      const k = p.cat || 'none';
      out.byCat.set(k, (out.byCat.get(k) || 0) + p.v);
    }
  }
  out.count = seen.size;
  return out;
}

export function monthsPresent(db) {
  const s = new Set(live(db.txs).map((t) => monthOf(t.date)));
  s.add(thisMonth());
  return [...s].sort();
}

export function latestMonth(db) {
  let m = '';
  for (const t of db.txs) if (!t.deleted && t.date > m) m = t.date;
  return m ? m.slice(0, 7) : thisMonth();
}

export function freqNames(db, days = 90, n = 8, kind = 'expense') {
  const cutoff = nowStamp(new Date(Date.now() - days * DAY_MS));
  const m = new Map();
  for (const t of db.txs) {
    if (t.deleted || t.auto || t.reval || t.kind !== kind || t.date < cutoff || !t.name) continue;
    const k = t.name.trim();
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((e) => e[0]);
}

export function reviewCount(db) {
  return db.txs.reduce((n, t) => n + (!t.deleted && t.flag === 'review' ? 1 : 0), 0);
}

// ---------- categories ----------
export function findOrAddCategory(db, group, name, kind) {
  let c = db.categories.find((x) => !x.deleted && x.group === group && x.name === name && (x.kind === kind || x.kind === 'both'));
  if (!c) {
    c = stamp({ id: uid(), group, name, kind });
    db.categories.push(c);
  }
  return c;
}

export const DEFAULT_CATS = {
  expense: {
    'Food & Drinks': ['Groceries', 'Dining out', 'Coffee', 'Snacks', 'Breakfast'],
    Transportation: ['Bus', 'Train', 'IC card top-up', 'Taxi', 'Fuel'],
    Household: ['Supplies', 'Laundry', 'Rent'],
    Utilities: ['Electricity', 'Water', 'Internet', 'Phone'],
    Personal: ['Clothing', 'Toiletries', 'Haircut', 'Health'],
    Entertainment: ['Subscriptions', 'Hobbies', 'Going out'],
    Travel: ['Trips', 'Hiking'],
    'Family Support': ['Allowance'],
    Others: ['Uncategorized'],
  },
  income: { Employer: ['Salary'], Earn: ['Interest', 'Crypto earned'], Others: ['Other income'] },
};

export function seedCategories(db) {
  for (const kind of ['expense', 'income']) {
    for (const [g, names] of Object.entries(DEFAULT_CATS[kind])) {
      for (const n of names) findOrAddCategory(db, g, n, kind);
    }
  }
}

export function adjustmentCategory(db) {
  let c = db.categories.find((x) => !x.deleted && x.group === 'Adjustments');
  if (!c) { c = stamp({ id: uid(), group: 'Adjustments', name: 'Balance correction', kind: 'both' }); db.categories.push(c); }
  return c;
}

// ---------- merging two copies (used by Google Drive sync) ----------
export function mergeDbs(a, b) {
  const out = { ...a, settings: { ...a.settings } };
  for (const k of ['accounts', 'categories', 'txs', 'budgets', 'goals']) {
    const m = new Map();
    for (const r of [...(a[k] || []), ...(b[k] || [])]) {
      const prev = m.get(r.id);
      if (!prev || (r.updatedAt || 0) > (prev.updatedAt || 0)) m.set(r.id, r);
    }
    out[k] = [...m.values()];
  }
  return out;
}

// ---------- recycle bin helpers ----------
export function softDelete(rec, at = Date.now()) { rec.deleted = true; rec.deletedAt = at; rec.updatedAt = Date.now(); return rec; }
export function restoreRec(rec) { rec.deleted = false; delete rec.deletedAt; rec.updatedAt = Date.now(); return rec; }
// permanent delete keeps a small tombstone so a synced copy on another device cannot bring it back
export function purgeRec(rec) { for (const k of Object.keys(rec)) if (!['id', 'updatedAt'].includes(k)) delete rec[k]; rec.deleted = true; rec.purged = true; rec.updatedAt = Date.now(); }
export function binItems(db) {
  const out = [];
  for (const [coll, kind] of [['txs', 'tx'], ['accounts', 'account'], ['categories', 'category'], ['budgets', 'budget'], ['goals', 'goal']]) {
    for (const r of (db[coll] || [])) if (r.deleted && !r.purged) out.push({ coll, kind, r, at: r.deletedAt || r.updatedAt || 0 });
  }
  return out.sort((a, b) => b.at - a.at);
}
export function purgeExpired(db) {
  const days = db.settings.binDays;
  if (!(days > 0)) return 0;
  const cut = Date.now() - days * DAY_MS; let n = 0;
  for (const it of binItems(db)) if (it.at < cut) { purgeRec(it.r); n++; }
  return n;
}

// Simple or Advanced. Nothing is ever deleted when it changes. No value saved (older data, imports, restores) means Advanced, so nobody loses anything they use.
export const appMode = (db) => ((db || get()).settings && (db || get()).settings.mode === 'simple' ? 'simple' : 'advanced');

// Money in the home currency, for display. `money` shows the cents the setting asks for; `moneyR` rounds to whole units for overview cards.
// The second argument must be a currency code (a number, such as the index passed by .map(money), is ignored).
export const money = (n, cur) => fmt(n, typeof cur === 'string' ? cur : HOME);
export const moneyR = (n, cur) => fmt(n, typeof cur === 'string' ? cur : HOME, { round: true });
setErrContext(() => { const db = get(); return `${db.txs.length} entries · ${db.accounts.length} accounts · ${Math.round(JSON.stringify(db).length / 1024)} KB`; });
