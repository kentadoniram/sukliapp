// Reading and writing CSV in the same column layout as a Bluecoins export.
import { isSukliCsv, importSukliCSV } from './sukliCsv.js';
import { ensureCurrency, uid, stamp, findOrAddCategory, accountMap, catMap, balances, BASE, accLabel, platformOf, homeRate } from './core.js';
import { addMissingUsdt } from './tokens.js';

export function parseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}

// Which wallet of a platform a Bluecoins account name points to. Anything that does not clearly say which one it is becomes Other
// (never Spot by guess), so the imported record keeps its data and can be sorted out later.
export function guessWallet(name) {
  const n = String(name || '').toLowerCase();
  if (/\bearn\b|\bstaking\b|\bsavings\b/.test(n)) return 'Earn';
  if (/\bmargin\b/.test(n)) return 'Margin';
  if (/\bfutures?\b|\bperp/.test(n)) return 'Futures';
  if (/\boptions?\b/.test(n)) return 'Options';
  if (/\bfunding\b/.test(n)) return 'Funding';
  if (/\betf\b/.test(n)) return 'ETF';
  if (/\btradfi\b/.test(n)) return 'TradFi';
  if (/\bspot\b/.test(n)) return 'Spot';
  return 'Other';
}
export function guessAccountType(name) {
  const n = name.toLowerCase();
  if (/loan|receivable|reimburse/.test(n)) return 'loan';
  if (/bybit|bitget|okx|binance|kucoin|mexc|gate\.io|\bmnt\b|phantom|bgb|bbsol|rlusd|coins\.ph pro/.test(n)) return 'crypto';
  if (/credit card|visa|cash advance|mastercard|amex|maya credit|lazada pay|\bcredit\b/.test(n)) return 'card';
  if (/suica|pasmo|icoca|ic card|パスモ|スイカ/.test(n)) return 'ic';
  if (/gcash|maya|shopee ?pay|coins\.ph|paypay|paypal/.test(n)) return 'ewallet';
  if (/wallet|cash|currency/.test(n)) return 'cash';
  if (/bdo|cimb|maribank|bank|bpi|landbank|seabank|gotyme|mp2/.test(n)) return 'bank';
  return 'other';
}
export const SPENDABLE_TYPES = new Set(['cash', 'bank', 'ewallet', 'ic', 'card']);

// Bluecoins has renamed columns between versions, so columns are matched by meaning, not by exact title.
const ALIASES = {
  Type: ['type', 'transactiontype', 'kind'],
  Date: ['date', 'datetime', 'transactiondate', 'time'],
  Name: ['name', 'itemorpayee', 'payee', 'item', 'title', 'description', 'merchant'],
  Amount: ['amount', 'transactionamount', 'value'],
  Currency: ['currency', 'currencycode', 'cur'],
  'Exchange Rate': ['exchangerate', 'rate', 'fxrate'],
  'Category Group': ['categorygroup', 'categorytype', 'parentcategory', 'group', 'categorygroupname', 'parent', 'maincategory', 'categoryparent'],
  Category: ['category', 'childcategory', 'categoryname', 'subcategory'],
  Account: ['account', 'accountname', 'wallet'],
  Notes: ['notes', 'note', 'memo', 'remarks'],
  Labels: ['labels', 'label', 'tags', 'tag'],
};
const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function normDate(v) {
  const t = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(t)) return t.replace('T', ' ').padEnd(19, ':00').slice(0, 19);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t + ' 12:00:00';
  let m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);   // day/month or month/day: day first only if it cannot be a month
  if (m) {
    let [, x, y, yr, h = '12', mi = '00', se = '00', ap] = m; x = +x; y = +y; h = +h;
    const [mo, d] = x > 12 ? [y, x] : [x, y];
    if (ap) { if (/pm/i.test(ap) && h < 12) h += 12; if (/am/i.test(ap) && h === 12) h = 0; }
    const p = (n) => String(n).padStart(2, '0');
    return `${yr}-${p(mo)}-${p(d)} ${p(h)}:${mi}:${se}`;
  }
  const dt = new Date(t);
  if (!isNaN(dt)) { const p = (n) => String(n).padStart(2, '0'); return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())} ${p(dt.getHours())}:${p(dt.getMinutes())}:${p(dt.getSeconds())}`; }
  return t;
}
const num = (v) => parseFloat(String(v ?? '').replace(/[,\s]/g, '').replace(/[₱¥$€]/g, ''));

const CUR_DEFAULT = () => BASE;
function typeName(v) {
  const t = squash(v);
  if (t === 'expense' || t === 'expenses' || t === 'debit' || t === 'spent') return 'Expense';
  if (t === 'income' || t === 'credit' || t === 'earned') return 'Income';
  if (t === 'transfer' || t === 'transfers' || t === 'transferin' || t === 'transferout') return 'Transfer';
  if (t === 'startingbalance' || t === 'openingbalance' || t === 'initialbalance') return 'Starting Balance';
  return String(v || '').trim();
}
export function importBluecoins(db, text, opts = {}) {
  if (isSukliCsv(text)) return importSukliCSV(db, text);          // Sukli's own CSV (Settings, Export Sukli CSV)
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const count = (ch) => (firstLine.match(new RegExp(ch === '\t' ? '\t' : '\\' + ch, 'g')) || []).length;
  const delim = count(';') > count(',') && count(';') > 0 ? ';' : (count('\t') > count(',') ? '\t' : ',');
  const rows = parseCSV(delim === ',' ? text : text.split(/\r?\n/).map((l) => { const out = []; let f = '', q = false; for (const c of l) { if (c === '"') q = !q; else if (c === delim && !q) { out.push(f); f = ''; } else f += c; } out.push(f); return out.map((x) => '"' + x.replace(/"/g, '""') + '"').join(','); }).join('\n'));
  const rawHead = (rows.shift() || []).map((s) => s.trim());
  const used = new Set(), ix = {};
  for (const [canon, names] of Object.entries(ALIASES)) {
    const exact = rawHead.findIndex((h, i) => !used.has(i) && h === canon);
    const i = exact >= 0 ? exact : rawHead.findIndex((h, j) => !used.has(j) && names.includes(squash(h)));
    if (i >= 0) { ix[canon] = i; used.add(i); }
  }
  if (ix['Category Group'] != null) db.settings.csvGroupTitle = rawHead[ix['Category Group']];   // the export reuses the column title your file used, so Bluecoins accepts it back
  const need = ['Type', 'Date', 'Amount', 'Account'];
  const missing = need.filter((n) => ix[n] == null);
  if (missing.length) throw new Error(`This file is missing: ${missing.join(', ')}. Columns found: ${rawHead.join(', ') || '(none)'}. Export transactions as CSV from Bluecoins and try again.`);
  const base = (CUR_DEFAULT());
  const col = (r, n) => {
    if (ix[n] == null) return n === 'Currency' ? base : '';
    const v = (r[ix[n]] ?? '').trim();
    if (n === 'Date') return normDate(v);
    if (n === 'Currency') return (v || base).toUpperCase();
    if (n === 'Type') return typeName(v);
    return v;
  };

  for (const r of rows) ensureCurrency(db, col(r, 'Currency'));   // coins Bluecoins could not hold keep their decimals
  // account names that appear in more than one currency get the currency in their label
  const curs = new Map();
  for (const a of db.accounts) { if (!curs.has(a.baseName || a.name)) curs.set(a.baseName || a.name, new Set()); curs.get(a.baseName || a.name).add(a.cur); }
  for (const r of rows) {
    const nm = col(r, 'Account'), cu = col(r, 'Currency');
    if (!nm) continue;
    if (!curs.has(nm)) curs.set(nm, new Set());
    curs.get(nm).add(cu);
  }
  const label = (nm, cu) => (curs.get(nm).size > 1 ? `${nm} (${cu})` : nm);

  const stats = { added: 0, skipped: 0, accounts: 0, categories: 0, noOpening: 0, openingFilled: 0, trades: 0 }, txStart = db.txs.length;
  const catsBefore = db.categories.length;
  const newAcct = new Set();
  const accts = new Map(db.accounts.filter((a) => !a.deleted).map((a) => [a.name + '|' + a.cur, a]));
  const ensureAcct = (nm, cu) => {
    const lab = label(nm, cu);
    let a = accts.get(lab + '|' + cu) || accts.get(nm + '|' + cu);
    if (!a && opts.into && opts.into[lab + '|' + cu]) a = accts.get(opts.into[lab + '|' + cu]);   // the user chose an existing account for this name
    if (!a) {
      const type = (opts.types && opts.types[lab + '|' + cu]) || guessAccountType(nm);
      a = stamp({ id: uid(), name: lab, baseName: nm, cur: cu, type, open: 0, include: SPENDABLE_TYPES.has(type), archived: false, guessed: true });
      if (type === 'crypto') { const ex = platformOf(a); a.wallet = guessWallet(nm); a.invtab = true; if (ex) a.exchange = ex; }   // an investment account: its wallet is read from the name, otherwise Other
      db.accounts.push(a);
      accts.set(lab + '|' + cu, a);
      newAcct.add(a.id);
      stats.accounts++;
    }
    return a;
  };

  const seen = new Map();
  const have = new Set(db.txs.filter((t) => t.src).map((t) => t.src));
  const claim = (key) => {
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    const k = key + '#' + n;
    if (have.has(k)) return null;
    have.add(k);
    return k;
  };
  const fxOf = (r, cu) => {
    const rate = num(col(r, 'Exchange Rate'));
    // Bluecoins stores units of this currency per 1 unit of the home currency
    return rate > 0 ? 1 / rate : (cu === BASE ? 1 : 0);
  };

  const transfers = new Map(), seenAcct = new Set(), hasOpen = new Set();
  for (const r of rows) {
    const type = col(r, 'Type'), cu = col(r, 'Currency'), nm = col(r, 'Account');
    const amt = num(col(r, 'Amount'));
    if (!type || !nm || !isFinite(amt)) continue;
    const a = ensureAcct(nm, cu); seenAcct.add(a.id);
    if (type === 'Starting Balance') {
      hasOpen.add(a.id);
      if (!newAcct.has(a.id) && !a.openDate && !a.openRow) {   // an account already here: only blanks are filled, a value you have is never replaced
        if (Math.abs((a.open || 0) - amt) < 0.005) { a.openDate = col(r, 'Date').slice(0, 10); stamp(a); }
        else if (!(a.open || 0)) { a.open = amt; a.openDate = col(r, 'Date').slice(0, 10); stamp(a); stats.openingFilled++; }
      }   // only the date of an opening balance already here is filled in; nothing is overwritten
      if (newAcct.has(a.id)) { a.open = (a.open || 0) + amt; a.openDate = col(r, 'Date').slice(0, 10); a.openRow = { date: col(r, 'Date'), name: col(r, 'Name'), group: col(r, 'Category Group'), cat: col(r, 'Category'), notes: col(r, 'Notes'), fx: fxOf(r, cu) }; }   // kept so the export can write the row back as it came
      continue;
    }
    if (type === 'Transfer') {
      const key = col(r, 'Date') + '|' + col(r, 'Name');
      if (!transfers.has(key)) transfers.set(key, []);
      transfers.get(key).push({ r, a, amt, cu });
      continue;
    }
    if (type !== 'Expense' && type !== 'Income') continue;
    const kind = type.toLowerCase();
    const src = claim([type, col(r, 'Date'), col(r, 'Name'), amt, a.name].join('|'));
    if (!src) { stats.skipped++; continue; }
    const grp = col(r, 'Category Group') || (ix['Category Group'] == null && col(r, 'Category') ? col(r, 'Category') : 'Others');
    const cat = findOrAddCategory(db, grp, col(r, 'Category') || 'Uncategorized', kind);
    db.txs.push(stamp({
      id: uid(), kind, date: col(r, 'Date'), name: col(r, 'Name'), amount: Math.abs(amt), cur: cu,
      fx: fxOf(r, cu), cat: cat.id, acct: a.id, notes: col(r, 'Notes'), labels: col(r, 'Labels'), src,
    }));
    stats.added++;
  }

  // Bluecoins keeps no "trade" mark, so a re-import brings buys, sells and converts back as plain transfers and the gain/loss figures are lost.
  // A transfer is rebuilt as a trade only when it clearly touches a holding (crypto platform / investment account) AND the units differ
  // or the name starts with Buy / Sell / Convert. Moving the same coin between two of your wallets stays a plain transfer.
  const isHold = (a) => a.type === 'crypto' || !!a.invtab || !!a.exchange;
  const homeOf = (r, cu, amt) => { const v = Math.abs(amt) * (cu === BASE ? 1 : fxOf(r, cu)); return v > 0 && isFinite(v) ? v : 0; };
  const rebuildTrade = (tx, o, i) => {
    if (tx.trade || tx.debtPay || tx.debtBorrow || tx.lent || tx.lentBack || tx.advance || tx.advSettle) return;
    const ho = isHold(o.a), hi = isHold(i.a); if (!ho && !hi) return;
    const named = /^\s*(buy|sell|convert)\b/i.test(tx.name || '');
    if (o.cu === i.cu && !named) return;
    let x;
    if (!ho && hi) { const v = homeOf(o.r, o.cu, o.amt) || homeOf(i.r, i.cu, i.amt); if (!v) return; x = { side: 'buy', asset: i.a.id, qty: Math.abs(i.amt), valueHome: v }; }
    else if (ho && !hi) { const v = homeOf(i.r, i.cu, i.amt) || homeOf(o.r, o.cu, o.amt); if (!v) return; x = { side: 'sell', asset: o.a.id, qty: Math.abs(o.amt), valueHome: v }; }
    else { const v = homeOf(i.r, i.cu, i.amt) || homeOf(o.r, o.cu, o.amt); if (!v) return; x = { side: 'convert', asset: o.a.id, qty: Math.abs(o.amt), asset2: i.a.id, qty2: Math.abs(i.amt), valueHome: v }; }
    // the fee the export wrote as its own expense (same time, on one of the two accounts) is tied to the trade
    const fee = db.txs.slice(txStart).find((f) => f.kind === 'expense' && !f.tradeOf && f.date === tx.date && (f.acct === o.a.id || f.acct === i.a.id) && (f.notes === 'Transfer fee' || /^trading fee/i.test(f.name || '')));
    if (fee) { fee.tradeOf = tx.id; x.feeHome = Math.abs(fee.amount) * (fee.cur === BASE ? 1 : (fee.fx > 0 ? fee.fx : 0)); }
    // values are saved in HOME (what Buy / Sell records), not in the base currency, so gains stay right when HOME is not PHP
    { const hk = homeRate(db, tx.date) || 1; if (hk !== 1) { x.valueHome /= hk; if (x.feeHome) x.feeHome /= hk; } }
    tx.trade = x; stats.trades++;
  };

  for (const [key, list] of transfers) {
    const outs = list.filter((x) => x.amt < 0), ins = list.filter((x) => x.amt >= 0);
    while (outs.length && ins.length) {
      const o = outs.shift(), i = ins.shift(), i_ = i;
      const src = claim(['T', key, o.amt, o.a.name, i.a.name].join('|'));
      if (!src) { stats.skipped++; continue; }
      const made = stamp({
        id: uid(), kind: 'transfer', date: col(o.r, 'Date'), name: col(o.r, 'Name'),
        amount: Math.abs(o.amt), cur: o.cu, fx: fxOf(o.r, o.cu), acct: o.a.id,
        autoRoute: /^(.+?)\s*(→|->|\sto\s)\s*(.+)$/i.test(col(o.r, 'Name')) && col(o.r, 'Name').toLowerCase().includes(o.a.name.toLowerCase()) && col(o.r, 'Name').toLowerCase().includes(i.a.name.toLowerCase()) || undefined, toAcct: i.a.id, toAmount: i.amt, toFx: fxOf(i.r, i.cu), notes: col(o.r, 'Notes'), labels: col(o.r, 'Labels'), src,
      });
      db.txs.push(made);
      if (opts.trades !== false && (db.settings || {}).rebuildTrades !== false) rebuildTrade(made, o, i_);
      stats.added++;
    }
    // a lone half of a transfer is kept as plain income/expense so balances still add up
    for (const x of [...outs, ...ins]) {
      const kind = x.amt < 0 ? 'expense' : 'income';
      const src = claim(['T1', key, x.amt, x.a.name].join('|'));
      if (!src) { stats.skipped++; continue; }
      const cat = findOrAddCategory(db, 'Adjustments', 'Balance correction', 'both');
      db.txs.push(stamp({
        id: uid(), kind, date: col(x.r, 'Date'), name: col(x.r, 'Name'), amount: Math.abs(x.amt), cur: x.cu,
        fx: fxOf(x.r, x.cu), cat: cat.id, acct: x.a.id, notes: 'Unpaired transfer from import', src,
      }));
      stats.added++;
    }
  }
  // a bank/cash/wallet that ends up well below zero is more likely a loan or money owed than spendable money
  const bal = balances(db);
  for (const a of db.accounts) {
    if (newAcct.has(a.id) && ['bank', 'cash', 'ewallet'].includes(a.type) && (bal.get(a.id) || 0) < -500) { a.type = 'loan'; a.include = false; }
  }
  stats.usdtAdded = addMissingUsdt(db);
  stats.categories = db.categories.length - catsBefore;
  stats.noOpening = [...seenAcct].filter((id) => !hasOpen.has(id) && !((db.accounts.find((x) => x.id === id) || {}).open)).length;   // accounts in this file with no opening balance anywhere
  return stats;
}

const q = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';

export function exportCSV(db) {
  const accts = accountMap(db), cats = catMap(db);
  // an account Bluecoins had in two currencies was split into "Name (CUR)" on import; give it its original name back
  // two accounts with the same name and currency (USDT in Spot and USDT in Earn) would merge in Bluecoins, so those leave with their platform and wallet in the name
  const seen = new Map(); for (const x of db.accounts) if (!x.deleted) seen.set(`${x.name}|${x.cur}`, (seen.get(`${x.name}|${x.cur}`) || 0) + 1);
  const an = (x) => (x ? (seen.get(`${x.name}|${x.cur}`) > 1 ? accLabel({ ...x, wallet: x.wallet || (x.exchange ? 'Spot' : '') }).replace(/ \((Spot)\)$/, '') : x.baseName && x.name === `${x.baseName} (${x.cur})` ? x.baseName : x.name) : '');
  const head = ['Type', 'Date', 'Set Time', 'Name', 'Amount', 'Currency', 'Exchange Rate', db.settings.csvGroupTitle || 'Category Group', 'Category', 'Account', 'Notes', 'Grouping', 'Labels', 'Status'];
  const out = [head.map(q).join(',')];
  const amtStr = (n) => { const s = String(+n.toFixed(10)), d = (s.split('.')[1] || '').length; return d <= 2 ? n.toFixed(2) : s; };   // keep coin precision
  const line = (type, t, amt, cur, fx, group, cat, acct, notes) =>
    out.push([type, t.date, t.date.slice(11, 16), t.name, amtStr(amt), cur, fx > 0 ? (1 / fx).toString() : '1.0',
      group, cat, acct, notes, '', t.labels || '', 'None'].map(q).join(','));
  for (const a of db.accounts) {
    if (a.deleted || !a.open) continue;
    const o = a.openRow;
    if (o) line('Starting Balance', { date: o.date, name: o.name, labels: '' }, a.open, a.cur, o.fx || 0, o.group, o.cat, an(a), o.notes || '');
    else line('Starting Balance', { date: a.openDate ? a.openDate + ' 12:00:00' : '2000-01-01 00:00:00', name: '', labels: '' }, a.open, a.cur, 0, '', '', an(a), '');
  }
  for (const t of db.txs.filter((x) => !x.deleted).sort((x, y) => (x.date < y.date ? 1 : -1))) {
    const a = accts.get(t.acct);
    const itemNote = t.items && t.items.length
      ? [t.notes, 'Items: ' + t.items.map((i) => `${i.n} ${i.amt}`).join('; ')].filter(Boolean).join(' | ')
      : (t.notes || '');
    if (t.kind === 'transfer') {
      const b = accts.get(t.toAcct);
      line('Transfer', t, -t.amount, t.cur, t.fx, 'Transfer', 'Transfer', an(a), itemNote);
      line('Transfer', t, t.toAmount ?? t.amount, b ? b.cur : t.cur, t.toFx != null ? t.toFx : t.fx, 'Transfer', 'Transfer', an(b), itemNote);
      if (t.fee > 0) {                 // the fee leaves as its own expense row, on the account that paid it
        const fc = cats.get(t.feeCat), pa = t.feeBy === 'to' ? b : a;
        line('Expense', t, -t.fee, pa ? pa.cur : t.cur, t.feeFx || t.fx, fc ? fc.group : '', fc ? fc.name : '', an(pa), 'Transfer fee');
      }
    } else {
      const c = cats.get(t.cat);
      line(t.kind === 'income' ? 'Income' : 'Expense', t, t.kind === 'income' ? t.amount : -t.amount, t.cur, t.fx,
        c ? c.group : '', c ? c.name : '', an(a), itemNote);
    }
  }
  return '﻿' + out.join('\r\n');
}

// What would importing this file change? Nothing is written: it runs on a copy.
// Existing accounts are never touched (matched by name and currency). New accounts get a guessed type the user can correct,
// and a new name that looks like an existing account is flagged so it can be merged instead of duplicated.
export function previewImport(db, text) {
  const copy = JSON.parse(JSON.stringify(db));
  const before = new Set(copy.accounts.map((a) => a.id));
  const st = importBluecoins(copy, text);
  const sq = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const old = db.accounts.filter((a) => !a.deleted);
  const fresh = copy.accounts.filter((a) => !before.has(a.id)).map((a) => {
    const k = sq(a.baseName || a.name);
    const like = old.filter((o) => o.cur === a.cur && o.name !== a.name && k.length >= 4 && (sq(o.baseName || o.name) === k || sq(o.name).includes(k) || k.includes(sq(o.name)) && sq(o.name).length >= 4));
    return { key: a.name + '|' + a.cur, name: a.name, cur: a.cur, type: a.type, like: like.map((o) => ({ name: o.name, type: o.type })) };
  });
  return { stats: st, fresh, existing: old.length };
}
