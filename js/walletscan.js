// Read a screenshot of a transit card in Apple Wallet (Pasmo, Suica...): there is no CSV to export, so the picture is read on the phone
// (nothing is uploaded), each ride becomes an entry with its two stations, and a "Purchase" row stays a purchase, not a ride.
import { button, textField, selectField } from './components.js';
import { DAY_MS, HOUR_MS } from './time.js';
import { lastCompany, rememberCompany } from './reimburse.js';
import { get, commit, stamp, uid, nowStamp, homeFx, balances } from './core.js';
import { esc, ACT, sheet, toast } from './ui.js';
import { transferLabel } from './label.js';
import { fmt } from './core.js';
import { parseWalletText, orderRows } from './walletparse.js';
import { prettyDate } from './datepicker.js';
import { isTransportCat, tripLabel } from './route.js';
import { loadSource, releaseSource } from './receiptimg.js';
import { engine, readCanvas, releaseEngine } from './scan.js';
import { stationKey } from './stations.js';
import { classifyDays } from './daytrip.js';
import { placesOf } from './loc.js';
import { parseTags, joinTags } from './tags.js';
import { PASMO_GROUPS, groupCats, guessGroup, guessMerchantBranch, rememberPlace, rankPurchase, confWord } from './pasmomerch.js';
import { canonMerchant } from './merchantpick.js';
import { openEntry, modelFor } from './entry.js';
// suggestions for the merchant and branch boxes: what you have recorded before (branches of the merchant typed in that row first)
const knownMerchants = (db) => { const c = new Map(); for (const t of db.txs) if (!t.deleted && t.merchant) c.set(t.merchant, (c.get(t.merchant) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).map((x) => x[0]); };
const branchesFor = (m) => { const c = new Map(); for (const t of get().txs) if (!t.deleted && t.branch && (!m || t.merchant === m)) c.set(t.branch, (c.get(t.branch) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 40); };

let cur = null, S = null, S0 = null;
const live = (l) => l.filter((x) => !x.deleted);
const p2 = (n) => String(n).padStart(2, '0');
const stampOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:00`;
const yen = (n) => fmt(n, 'JPY');
const cardAccts = (db) => live(db.accounts).filter((a) => !a.archived && a.cur === 'JPY').sort((x, y) => (isCard(y) ? 1 : 0) - (isCard(x) ? 1 : 0));
const isCard = (a) => a.type === 'ic' || /pasmo|suica|icoca|ic card|パスモ|スイカ/i.test(a.name);

// what a ride between two stations has cost you before (a suggestion only: JR fares follow the distance of the shortest route, other railways add their own, and fares change)
const pairKey = (a, b) => [stationKey(a) || String(a || '').trim().toLowerCase(), stationKey(b) || String(b || '').trim().toLowerCase()].sort().join('|');   /* Keikyū, Keikyu and Keikyuu are one station */
export function fareStats(db) {
  const m = new Map(), cut = new Date(Date.now() - 3 * 365 * DAY_MS).toISOString().slice(0, 10);
  for (const t of db.txs || []) {
    if (t.deleted || t.kind !== 'expense' || t.cur !== 'JPY' || !t.from || !t.to || !(t.amount > 0) || String(t.date).slice(0, 10) < cut) continue;
    const k = pairKey(t.from, t.to), o = m.get(k) || { n: 0, prices: new Map(), last: '' };
    o.n++; o.prices.set(t.amount, (o.prices.get(t.amount) || 0) + 1); if (String(t.date) > o.last) o.last = String(t.date); m.set(k, o);
  }
  return m;
}
// a short note for one ride row, or null when there is nothing to say
export function fareNote(stats, r) {
  const o = stats.get(pairKey(r.from, r.to)); if (!o) return null;
  const list = [...o.prices.entries()].sort((a, b) => b[1] - a[1]), usual = list[0][0], steady = list.length === 1;
  const old = o.last && Date.now() - new Date(o.last.slice(0, 10) + 'T12:00:00') > 365 * DAY_MS;
  if (r.amount === usual && steady) return null;
  const conf = steady ? (o.n >= 3 && !old ? 'always the same' : o.n === 1 ? 'only one earlier ride' : 'few or old rides') : `mixed: ${list.slice(0, 3).map(([v, c]) => yen(v) + ' x' + c).join(', ')}`;
  return { usual, text: `Usually ${yen(usual)} (${o.n} earlier ride${o.n === 1 ? '' : 's'}, ${conf}). ${r.amount === usual ? 'This one matches.' : `The picture says ${yen(r.amount)}. Worth a check.`}`, differs: r.amount !== usual };
}

// the card balance printed in the screenshot is the truth at that moment. What the card would show in Sukli after adding the ticked rows, at that moment:
// the difference is what the starting balance has to be changed by, so older rides are just history and the card ends at the wallet's figure.
function balanceGap(db) {
  if (!S || S.balance == null || !S.acct) return 0;
  const at = stampOf(S.ref || new Date()), now = (balances(db, at).get(S.acct)) || 0;
  const add = S.rows.filter((r) => r.on).reduce((q, r) => q + (r.kind === 'topup' ? r.amount : -r.amount), 0);
  const gap = Math.round((S.balance - (now + add)) * 100) / 100; return Math.abs(gap) >= 1 ? gap : 0;
}

// a dark screenshot (white text on black) is turned round to dark text on white, which the reader handles much better
async function readPicture(file, status) {
  status('Preparing the picture…');
  const src = await loadSource(file, { cap: 2600 }), c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); releaseSource(src);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data; let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 64) { sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; n++; }
  const dark = sum / n < 120;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, o = dark ? 255 - v : v; d[i] = d[i + 1] = d[i + 2] = o; }
  g.putImageData(im, 0, 0);
  const w = await engine(status), r = await readCanvas(w, c, status, 'Reading', 0.05, 0.95); c.width = 0; c.height = 0;
  const out = r.lines.map((l) => l.text).join('\n'); window.__lastWalletText = out; return out;
}

// rows that are already in the entries: same amount within about a day and a half, each entry used once
function markKnown(db, rows) {
  const used = new Set();
  for (const r of rows) {
    const hit = live(db.txs).find((t) => (r.kind === 'topup' ? t.kind === 'transfer' : t.kind === 'expense') && !used.has(t.id) && (r.kind === 'topup' ? (Math.abs((t.toAmount || t.amount) - r.amount) < 0.5) : (t.cur === 'JPY' && Math.abs(t.amount - r.amount) < 0.5)) && Math.abs(new Date(String(t.date).replace(' ', 'T')) - r.when) <= HOUR_MS * 36);
    r.known = !!hit; if (hit) used.add(hit.id);
  }
}
// a top-up is money moving from a bank, wallet or cash into the card: the account it came from last time is offered first
function topupSource(db, card) {
  const last = [...live(db.txs)].filter((t) => t.kind === 'transfer' && t.toAcct === card && t.acct !== card).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (last) return last.acct;
  const other = live(db.accounts).find((a) => !a.archived && a.id !== card && a.cur === 'JPY' && /bank|cash|wallet|ewallet|paypay/i.test(a.type + ' ' + a.name));
  return (other || live(db.accounts).find((a) => !a.archived && a.id !== card) || {}).id || '';
}
const expenseCats = (db) => live(db.categories).filter((c) => c.kind === 'expense' && !c.archived);
function catFor(db, r) {
  const cats = expenseCats(db), isT = isTransportCat(db.categories);
  if (r.kind === 'bus') return (cats.find((c) => /^bus$/i.test(c.name)) || cats.find((c) => /^train$/i.test(c.name)) || cats.find((c) => isT(c.id)) || cats[0] || {}).id || '';
  if (r.kind === 'transit') return (cats.find((c) => /^train$/i.test(c.name)) || cats.find((c) => isT(c.id)) || cats[0] || {}).id || '';
  const mem = (db.settings.walletCats || {})[r.place]; if (mem && cats.some((c) => c.id === mem)) return mem;
  const rk = r.rank || rankPurchase(db, r.place, r.amount, r.when, modelFor('expense')); if (rk[0]) return rk[0].c.id;
  return (cats.find((c) => /^(other|misc|shopping|uncategori)/i.test(c.name)) || cats[0] || {}).id || '';
}
// one purchase row: kind of purchase (groups), the quickest categories, every category, merchant and branch, and the option to split it into items
const catOpts = (cats, sel) => { const g = new Map(); for (const c of cats) { const k = c.group || 'Other'; if (!g.has(k)) g.set(k, []); g.get(k).push(c); } return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, l]) => `<optgroup label="${esc(k)}">${l.sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join(''); };
function buyBox(db, r, i, cats) {
  const ranked = (r.rank || []).map((x) => x.c), grpC = r.grp ? groupCats(db, r.grp) : [], quick = [...new Map((r.grpPicked ? [...grpC, ...ranked] : [...ranked, ...grpC]).map((c) => [c.id, c])).values()].slice(0, 8), top = (r.rank || [])[0];
  const chips = quick.length ? `<div class="chips wsquick" role="group" aria-label="Quick categories">${quick.map((c) => button({ label: c.name, kind: 'chip', on: c.id === r.cat, act: 'ws-cat', v: `${i}:${c.id}` })).join('')}</div>` : '';
  return `<div class="wsbuy"><div class="chips wsgroups" role="group" aria-label="Kind of purchase">${PASMO_GROUPS.map((g) => button({ label: g.label, kind: 'chip', on: r.grp === g.id, act: 'ws-grp', v: `${i}:${g.id}` })).join('')}</div>${chips}
    ${top && top.c.id === r.cat ? `<small class="muted wscwhy"><b>${confWord(top)}: ${esc(top.c.name)}</b> (${Math.round(top.score * 100)}%) · ${esc(top.why)}</small>` : ''}
    <select class="wscat" data-i="${i}" aria-label="Category for ${esc(r.place)}">${catOpts(cats, r.cat)}</select>
    <div class="mbpair wsmb">${textField({ label: 'Merchant', value: r.merchant || '', placeholder: 'e.g. 7-Eleven', attr: { 'data-i': i, 'data-k': 'merchant', class: 'wsmer', list: 'ws-mer' } })}${textField({ label: 'Branch', value: r.branch || '', placeholder: 'e.g. Shinjuku Nishiguchi', attr: { 'data-i': i, 'data-k': 'branch', class: 'wsmer', list: `ws-br-${i}` }, after: `<datalist id="ws-br-${i}">${branchesFor(r.merchant).map((m) => `<option value="${esc(m)}">`).join('')}</datalist>` })}</div>
    ${r.mwhy ? `<small class="muted wsmwhy">Suggested: ${esc(r.mwhy)}. Change it if it is wrong; Sukli remembers what you keep.</small>` : ''}
    <div class="btnrow tight">${button({ label: r.reimb ? 'Reimbursable: On' : 'Reimbursable', kind: 'toggle', size: 'sm', on: !!r.reimb, act: 'ws-reimb', v: i })}${button({ label: r.split ? 'Split into Items: On' : 'Split into Items', kind: 'toggle', size: 'sm', on: !!r.split, act: 'ws-split', v: i })}</div>${r.split ? '<small class="muted">After you add the entries, the items screen opens for this purchase (items, a discount or tax on the whole bill).</small>' : ''}</div>`;
}

// identical rows on one day (same kind, amount and place or stations): both are kept, and the screen says so. A picture can show only one of two real taps, so a row can be doubled by hand.
const sameKey = (r) => [r.kind, r.amount, r.from || '', r.to || '', r.place || '', dkey(r)].join('|');
function twinInfo(rows) { const n = new Map(); for (const r of rows) n.set(sameKey(r), (n.get(sameKey(r)) || 0) + 1); const seen = new Map(); return rows.map((r) => { const k = sameKey(r), c = n.get(k), at = (seen.get(k) || 0) + 1; seen.set(k, at); return { n: c, at }; }); }
function readSummary(rows) {
  const c = (k) => rows.filter((r) => r.kind === k).length, bits = [[c('transit') + c('bus'), 'ride'], [c('purchase'), 'purchase'], [c('topup'), 'top-up']].filter((x) => x[0]).map((x) => `${x[0]} ${x[1]}${x[0] > 1 ? 's' : ''}`), tw = twinInfo(rows).filter((t) => t.n > 1 && t.at === 1).length, kn = rows.filter((r) => r.known).length;
  return `Read ${rows.length} row${rows.length === 1 ? '' : 's'}: ${bits.join(', ')}${kn ? `. ${kn} already in your entries` : ''}${tw ? `. ${tw} identical pair${tw > 1 ? 's' : ''} found, every one is kept` : ''}.`;
}
const isRide = (r) => r.kind === 'transit' || r.kind === 'bus';       /* a train ride or a bus ride: both can be claimed back from an employer */
const dkey = (r) => stampOf(r.when).slice(0, 10);
const KIND = { daytrip: 'Day trip', maybe: 'Maybe a day trip', commute: 'Commute', regular: 'Regular rides' };
function dateHead(rows, i) {
  if (i > 0 && dkey(rows[i - 1]) === dkey(rows[i])) return '';
  const d = dkey(rows[i]), n = rows.filter((x) => dkey(x) === d).length;
  return `<li class="wsdate"><b>${esc(prettyDate(d, false))}</b><small class="muted">${n} row${n === 1 ? '' : 's'}, earliest first</small></li>`;
}
function dayHead(rows, i) {
  const r = rows[i]; if (r.kind !== 'transit' || !S.days || (i > 0 && rows[i - 1].kind === 'transit' && dkey(rows[i - 1]) === dkey(r))) return '';
  const d = dkey(r), v = S.days.get(d); if (!v || v.kind === 'regular') return '';
  const on = !!S.trip[d], q = v.km != null ? ` · about ${v.km} km from home` : '';
  return `<li class="wsday ${v.kind}"><b>${KIND[v.kind]}${esc(q)}</b><small class="muted">${esc(v.why)}</small>${v.kind === 'commute' ? '' : `${button({ html: `${on ? 'Tagged as Day Trip. Tap to undo' : 'Tag this day as a Day Trip'}`, kind: 'link', act: 'ws-day', attr: { 'data-d': d } })}`}</li>`;
}
function render() {
  if (!cur) return; const db = get(), body = cur.el;
  if (!S) return;
  const accts = cardAccts(db), rows = S.rows, cats = expenseCats(db);
  const shown = (r) => `${r.exactTime ? 'about ' + p2(r.when.getHours()) + ':' + p2(r.when.getMinutes()) + ' · ' : ''}${r.when.getMonth() + 1}/${r.when.getDate()}${r.exactTime ? '' : ' (time not shown)'}`;
  body.innerHTML = `<datalist id="ws-mer">${knownMerchants(db).slice(0, 60).map((m) => `<option value="${esc(m)}">`).join('')}</datalist><p class="hint">Read from your screenshot${S.balance != null ? `. Wallet balance: <b>${yen(S.balance)}</b>` : ''}. Rides become <b>Train</b> entries with both stations. A <b>Purchase</b> is not a ride: pick what it was for. A <b>top-up</b> is a transfer into the card from the account you choose. Entries you already have are left unticked.</p>
    ${(() => { const co = S.reimbCo != null ? S.reimbCo : lastCompany(db); return `<div class="reimbbox wsreimb">${button({ label: 'Reimbursable (all rides)', kind: 'toggle', on: !!S.rides, act: 'ws-rides' })}${rows.some((r) => r.reimb) ? `${textField({ label: 'Who pays you back?', id: 'ws-co', value: co, placeholder: 'e.g. My Company' })}` : ''}<small class="muted">Rides marked this way are kept in Reimbursement and are not counted as your spending. For a purchase (a meal, supplies) use its own switch.</small></div>`; })()}
    ${selectField({ label: 'Card account', id: 'ws-acct', aria: null, optionsHtml: accts.map((a) => `<option value="${a.id}" ${a.id === S.acct ? 'selected' : ''}>${esc(a.name)}</option>`).join('') })}
    <p class="hint wssum">${esc(readSummary(rows))} If the picture shows only one of two identical taps, use <b>Add the same again</b> on that row.</p>
    <ul class="wslist">${(() => { const tw = twinInfo(rows); S.tw = tw; return ''; })()}${rows.map((r, i) => `${dateHead(rows, i)}${dayHead(rows, i)}<li class="wsrow ${r.known ? 'known' : ''}"><label class="wsl"><input type="checkbox" data-i="${i}" ${r.on ? 'checked' : ''}>
      <span class="wst"><b>${r.kind === 'transit' ? (r.from ? `${esc(r.from)} to ${esc(r.to)}` : `Train ride to ${esc(r.to)}`) : r.kind === 'bus' ? `Bus: ${esc(r.place)}` : r.kind === 'topup' ? `Top-up of the card (a transfer, not spending)` : `Purchase: ${esc(r.place)}`}</b><small class="muted">${yen(r.amount)} · ${esc(shown(r))}${r.known ? ' · already in your entries' : ''}</small></span></label>
      ${(() => { const t = S.tw[i]; return `<div class="wstwin">${t.n > 1 ? `<small class="muted">${t.at} of ${t.n} identical on this day (same amount and ${r.kind === 'transit' ? 'stations' : 'place'}). All ${t.n} are kept.</small>` : ''}${button({ label: r.twin ? 'Remove this copy' : 'Add the same again', kind: 'link', act: r.twin ? 'ws-untwin' : 'ws-twin', v: i })}</div>`; })()}
      ${(() => { if (r.kind !== 'transit') return ''; const n = r.from ? fareNote(S.fares, r) : null; return n ? `<p class="hint wsfare">${esc(n.text)}${n.differs ? ` ${button({ html: `Use ${yen(n.usual)}`, kind: 'link', act: 'ws-fare', attr: { 'data-i': i, 'data-v': n.usual } })}` : ''}</p>` : ''; })()}
      ${isRide(r) ? `<div class="btnrow tight wsridebtn">${button({ label: r.reimb ? 'Reimbursable: On' : 'Reimbursable', kind: 'toggle', size: 'sm', on: !!r.reimb, act: 'ws-reimb', v: i })}</div>` : ''}
      ${r.kind === 'topup' ? `<select class="wssrc" data-i="${i}" aria-label="Where the money came from">${live(db.accounts).filter((a) => !a.archived && a.id !== S.acct).map((a) => `<option value="${a.id}" ${a.id === r.src ? 'selected' : ''}>From ${esc(a.name)}</option>`).join('')}</select>` : ''}
      ${r.kind === 'purchase' ? buyBox(db, r, i, cats) : ''}</li>`).join('')}</ul>
    ${S.skipped ? `<p class="hint">${S.skipped} row${S.skipped === 1 ? '' : 's'} at the edge of the screenshot could not be read fully and ${S.skipped === 1 ? 'was' : 'were'} skipped. Scroll the Wallet a little and take another screenshot to get them.</p>` : ''}
    ${(() => { const g = balanceGap(db); S.gap = g; if (!g) return S.balance != null ? `<p class="hint">The card balance in Sukli will match the wallet (${yen(S.balance)}).</p>` : ''; const a = accts.find((x) => x.id === S.acct), o = ((a && a.open) || 0) + g;
      return `<label class="check wsbal"><input type="checkbox" id="ws-bal" ${S.fixBal !== false ? 'checked' : ''}> <span>Set the starting balance of ${esc(a ? a.name : 'the card')} to <b>${yen(o)}</b> so it shows <b>${yen(S.balance)}</b> as in the wallet. Everything read here is then history; nothing double counts.</span></label>`; })()}
    <div class="btnrow wsstick">${button({ label: 'Another screenshot', kind: 'ghost', act: 'ws-again' })}${button({ html: `Add ${rows.filter((r) => r.on).length} ${rows.filter((r) => r.on).length === 1 ? 'entry' : 'entries'}`, kind: 'primary', act: 'ws-add' })}</div>`;
  const wco = body.querySelector('#ws-co'); if (wco) wco.oninput = (e) => { S.reimbCo = e.target.value; };
  body.querySelector('#ws-acct').onchange = (e) => { S.acct = e.target.value; render(); };
  const wb = body.querySelector('#ws-bal'); if (wb) wb.onchange = () => { S.fixBal = wb.checked; };
  body.querySelectorAll('.wsl input').forEach((x) => { x.onchange = () => { S.rows[+x.dataset.i].on = x.checked; render(); }; });
  body.querySelectorAll('.wssrc').forEach((x) => { x.onchange = () => { S.rows[+x.dataset.i].src = x.value; }; });
  body.querySelectorAll('.wscat').forEach((x) => { x.onchange = () => { const r = S.rows[+x.dataset.i]; r.cat = x.value; render(); }; });
  body.querySelectorAll('input.wsmer').forEach((x) => { x.oninput = () => { const r = S.rows[+x.dataset.i]; r[x.dataset.k] = x.value; r.mwhy = ''; }; });
}
function start() {
  S = null; const body = cur.el;
  body.innerHTML = `<p class="hint">Apple Wallet cannot export a transit card, so take a screenshot of the card's <b>Latest Transactions</b> and choose it here. For a longer history, scroll and take more screenshots, then choose them all together; rides that appear in two of them are counted once. It is read on your phone; nothing is uploaded. Dates come from "2 hours ago" and "Yesterday", so do this soon after the rides.</p>
    <label class="btn wide" for="ws-file">Choose the screenshot(s)</label><input id="ws-file" type="file" accept="image/*" multiple hidden><p class="hint" id="ws-stat" role="status"></p>`;
  const stat = (t) => { const e = cur && cur.el.querySelector('#ws-stat'); if (e) e.textContent = t; };
  body.querySelector('#ws-file').onchange = async (e) => {
    const files = [...(e.target.files || [])]; if (!files.length) return;
    try {
      const all = []; let skipped = 0, balance = null, clock = null;
      for (const [fi, f] of files.entries()) {
        const note = files.length > 1 ? (t) => stat(`Picture ${fi + 1} of ${files.length}: ${t}`) : stat;
        const text = typeof window !== 'undefined' && window.__walletText != null ? window.__walletText : await readPicture(f, note);
      // when it was taken: the file's own time if the phone gives one, else the clock printed at the top of the screenshot (today, or yesterday if that is still ahead), else now
      let ref = f.lastModified && Date.now() - f.lastModified < 6 * DAY_MS && f.lastModified <= Date.now() ? new Date(f.lastModified) : null;
      if (!ref) { const ck = parseWalletText(text).clock; ref = new Date(); if (ck) { ref.setHours(ck.h, ck.m, 0, 0); if (ref > new Date()) ref.setDate(ref.getDate() - 1); } }
        const one = parseWalletText(text, ref); skipped += one.skipped; if (balance == null && one.balance != null) balance = one.balance; all.push(...one.rows.map((r) => ({ ...r, pic: fi })));
      }
      // pictures that overlap show the same row twice ("17 hours ago" in one, "Yesterday" in the next): keep one, the one with a time
      const rows = [], taken = new Set();   /* each earlier row can be the twin of only one later row: two identical bus rides "12 hours ago" and "14 hours ago" stay two */
      for (const r of all) {
        const key = (x) => `${x.kind}|${x.amount}|${x.from || ''}|${x.to || ''}|${x.place || ''}`;
        const dup = rows.filter((x) => x.pic !== r.pic && !taken.has(x) && key(x) === key(r) && Math.abs(x.when - r.when) <= HOUR_MS * 36).sort((a, b) => Math.abs(a.when - r.when) - Math.abs(b.when - r.when))[0];
        if (!dup) rows.push(r); else { taken.add(dup); if (!dup.exactTime && r.exactTime) Object.assign(dup, r); }
      }
      const p = { rows: orderRows(rows), skipped, balance }, db = get();
      if (!p.rows.length) { stat('No rides found. Is it the Wallet card page showing the list of transactions?'); return; }
      markKnown(db, p.rows);
      const accts = cardAccts(db), acct = (accts.find(isCard) || accts[0] || {}).id || '';
      const src = topupSource(db, acct);
      { const hist = live(db.txs).filter((t) => t.kind === 'expense' && t.from && t.to).map((t) => ({ from: t.from, to: t.to, when: new Date(String(t.date).replace(' ', 'T')) })), pl = placesOf(db);
        S0 = { days: classifyDays(p.rows.filter((r) => r.kind === 'transit'), pl.home, hist), homeKnown: !!pl.home, trip: {} }; for (const [d, v] of S0.days) S0.trip[d] = v.kind === 'daytrip'; }
      const mdl = modelFor('expense'); for (const r of p.rows) { r.on = !r.known; if (r.kind === 'purchase') r.rank = rankPurchase(db, r.place, r.amount, r.when, mdl); r.cat = r.kind === 'topup' ? '' : catFor(db, r); r.src = src; if (r.kind === 'purchase') { r.grp = guessGroup(db, r.place); const g = r.grp && !(db.settings.walletCats || {})[r.place] ? groupCats(db, r.grp)[0] : null; if (g && !r.rank.length) r.cat = g.id; const mb = guessMerchantBranch(db, r.place); if (mb) { r.merchant = mb.merchant; r.branch = mb.branch; r.mwhy = mb.why; } } }
      S = { ...p, ...S0, fares: fareStats(db), acct, ref: new Date(Math.max(0, ...files.map((f) => (f.lastModified && Date.now() - f.lastModified < 6 * DAY_MS && f.lastModified <= Date.now()) ? f.lastModified : 0)) || Date.now()) };
      if (!acct) { stat('Add a card account in yen first (for example "Pasmo"), then try again.'); S = null; return; }
      render();
    } catch (err) { stat('Could not read that picture. ' + (err && err.message ? err.message : '')); }
    finally { releaseEngine(); }
  };
}
export function openWalletScan() { cur = sheet('', { title: 'Read a Pasmo or Suica Screenshot', wide: true, onClose: () => { cur = null; S = null; releaseEngine(); } }); start(); }
ACT['wallet-scan'] = () => setTimeout(openWalletScan, 90);
ACT['ws-fare'] = (el) => { if (!S) return; const r = S.rows[+el.dataset.i]; if (r) { r.amount = +el.dataset.v; render(); } };
ACT['ws-day'] = (el) => { if (!S) return; const d = el.dataset.d; S.trip[d] = !S.trip[d]; render(); };
ACT['ws-grp'] = (el) => { if (!S) return; const [i, g] = el.dataset.v.split(':'), r = S.rows[+i]; if (!r) return; r.grp = r.grp === g ? '' : g; r.grpPicked = !!r.grp; const list = r.grp ? groupCats(get(), r.grp) : []; if (list.length && !list.some((c) => c.id === r.cat)) r.cat = list[0].id; render(); };
ACT['ws-twin'] = (el) => { if (!S) return; const i = +el.dataset.v, r = S.rows[i]; if (!r) return; S.rows.splice(i + 1, 0, { ...r, twin: true, on: true, known: false, when: new Date(r.when) }); render(); };
ACT['ws-untwin'] = (el) => { if (!S) return; const i = +el.dataset.v; if (S.rows[i] && S.rows[i].twin) { S.rows.splice(i, 1); render(); } };
ACT['ws-cat'] = (el) => { if (!S) return; const k = el.dataset.v.indexOf(':'), r = S.rows[+el.dataset.v.slice(0, k)]; if (r) { r.cat = el.dataset.v.slice(k + 1); render(); } };
const ridesAll = () => { const t = S.rows.filter(isRide); return t.length > 0 && t.every((r) => r.reimb); };
ACT['ws-rides'] = () => { if (!S) return; const on = !ridesAll(); S.rows.forEach((r) => { if (isRide(r)) r.reimb = on; }); S.rides = on; if (on && S.reimbCo == null) S.reimbCo = lastCompany(get()); render(); };
ACT['ws-reimb'] = (el) => { if (!S) return; const r = S.rows[+el.dataset.v]; if (r) { r.reimb = !r.reimb; S.rides = ridesAll(); if (r.reimb && S.reimbCo == null) S.reimbCo = lastCompany(get()); render(); } };
ACT['ws-split'] = (el) => { if (!S) return; const r = S.rows[+el.dataset.v]; if (r) { r.split = !r.split; render(); } };
let PEND = [], LIST = [], PEND_GO = null;
ACT['ws-split-open'] = (el) => { const r = LIST[+el.dataset.v]; if (r && PEND_GO) setTimeout(() => PEND_GO(r), 90); };
ACT['ws-again'] = () => { if (cur) start(); };
ACT['ws-add'] = () => {
  if (!cur || !S) return; const acct = S.acct, rcoNow = ((S.reimbCo != null ? S.reimbCo : lastCompany(get())) || '').trim() || 'My Company', picked = S.rows.filter((r) => r.on), gap = S.fixBal !== false ? (S.gap || 0) : 0; if (!picked.length && !gap) { toast('Nothing ticked.'); return; }
  commit((d) => {
    if (gap) { const i = d.accounts.findIndex((x) => x.id === S.acct); if (i >= 0) d.accounts[i] = stamp({ ...d.accounts[i], open: Math.round((((d.accounts[i].open) || 0) + gap) * 100) / 100 }); }
    const rco = ((S.reimbCo != null ? S.reimbCo : lastCompany(d)) || '').trim() || 'My Company'; if (picked.some((r) => r.reimb)) rememberCompany(d, rco);
    const fx = homeFx(d, 'JPY') || 1; d.settings.walletCats = { ...(d.settings.walletCats || {}) };
    for (const r of picked) {
      const base = { id: uid(), kind: 'expense', amount: r.amount, cur: 'JPY', fx, date: stampOf(r.when), cat: r.cat, acct: S.acct, notes: 'From a Wallet screenshot', labels: '', items: [], counts: [] };
      if (r.kind === 'topup') { const a = d.accounts.find((x) => x.id === r.src), c = d.accounts.find((x) => x.id === S.acct); d.txs.push(stamp({ id: uid(), kind: 'transfer', amount: r.amount, cur: (a && a.cur) || 'JPY', fx, date: stampOf(r.when), name: transferLabel(a, c), autoName: true, cat: '', acct: r.src, toAcct: S.acct, toAmount: r.amount, fee: 0, feeBy: '', notes: 'From a Wallet screenshot', labels: '', items: [], counts: [] })); continue; }
      if (r.kind === 'transit') { const dk = dkey(r), v = S.days && S.days.get(dk), tag = S.trip && S.trip[dk]; d.txs.push(stamp({ ...base, ...(r.reimb ? { reimb: { co: rco, st: 'pending' } } : {}), name: r.from ? tripLabel('Train', r.from, r.to) : `Train to ${r.to}`, autoName: true, ...(r.from ? { from: r.from, to: r.to } : {}), ...(tag ? { labels: joinTags([...parseTags(base.labels), 'Day Trip']) } : {}), ...(tag && v && v.far ? { loc: { la: Math.round(v.far.la * 100) / 100, lo: Math.round(v.far.lo * 100) / 100 } } : {}) })); }
      else if (r.kind === 'bus') d.txs.push(stamp({ ...base, ...(r.reimb ? { reimb: { co: rco, st: 'pending' } } : {}), name: `Bus: ${r.place}`, autoName: true }));
      else if (r.split) { PEND.push(r); d.settings.walletCats[r.place] = r.cat; rememberPlace(d, r.place, r.merchant ? canonMerchant(d, r.merchant) : '', r.merchant ? String(r.branch || '').trim() : ''); }
      else { const mer = r.merchant ? canonMerchant(d, r.merchant) : '', br = mer ? String(r.branch || '').trim() : ''; r.newId = base.id; d.txs.push(stamp({ ...base, ...(r.reimb ? { reimb: { co: rco, st: 'pending' } } : {}), name: `Purchase: ${r.place}`, flag: 'review', ...(mer ? { merchant: mer } : {}), ...(br ? { branch: br } : {}) })); d.settings.walletCats[r.place] = r.cat; rememberPlace(d, r.place, mer, br); }
    }
  });
  { const n = picked.filter((r) => !r.split || r.kind !== 'purchase').length; toast(n ? `Added ${n} ${n === 1 ? 'entry' : 'entries'}.` : 'Opening the items screen.'); }; if (cur) cur.close();
  const toSplit = PEND.splice(0), rco = rcoNow;
  const go = (r) => openEntry({ showItems: true, preset: { kind: 'expense', amount: String(r.amount), name: `Purchase: ${r.place}`, acct, date: stampOf(r.when), cat: r.cat, catTouched: true, merchant: r.merchant || '', merchTouched: true, branch: r.merchant ? (r.branch || '') : '', branchTouched: true, notes: 'From a Wallet screenshot', ...(r.reimb ? { reimbOn: true, reimbCo: rco } : {}) } });
  PEND_GO = go;
  if (toSplit.length === 1) setTimeout(() => go(toSplit[0]), 250);
  else if (toSplit.length > 1) { LIST = toSplit; setTimeout(() => { sheet(`<p class="hint">Open each one to list its items, a discount or tax on the whole bill, or to mark it as paid for others. Nothing is saved until you save it there.</p><ul class="calfacts">${toSplit.map((r, i) => `<li><span>${esc(r.place)} · ${yen(r.amount)}</span>${button({ label: 'Split into Items', kind: 'secondary', size: 'sm', act: 'ws-split-open', v: i })}</li>`).join('')}</ul>`, { title: 'Purchases to Split' }); }, 250); }
};
