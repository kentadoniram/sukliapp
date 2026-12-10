// Crypto Earn: automatic subscriptions and hourly earnings, always on UTC+8 (the exchange clock), never the phone's own timezone.
// A subscription at 15:09 starts earning at 16:00 and the first hourly payout is recorded at 17:00 (both rules can be changed per product).
// Hourly payouts are kept in a small log (settings.earnLog). After midnight UTC+8 each finished day becomes ONE entry, so Entries stays short.
import { VERSION } from './version.js';
import { r8 } from './basics.js';
import { HOUR_MS, HOURS_PER_YEAR } from './time.js';
import { get, balances, stamp, rateFor, findOrAddCategory, nowStamp, uid, walletOf } from './core.js';
// Earnings saved by an older version of the app are worked out again, once, after every update (so a fix to the sums shows up without editing an old entry)
export const engineStamp = () => `${VERSION.major}.${VERSION.change}`;
export const H = HOUR_MS, E8 = 8 * H, YEAR_H = HOURS_PER_YEAR;
const p2 = (n) => String(n).padStart(2, '0');
export const floorHour = (ms) => Math.floor(ms / H) * H, ceilHour = (ms) => Math.ceil(ms / H) * H;
// UTC+8 clock reading of an instant, using UTC getters only so the phone's timezone cannot leak in
export function e8(ms, off = 8) { const d = new Date(ms + off * H); return { day: `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`, hm: `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`, hh: d.getUTCHours() }; }
export const e8Label = (ms, off = 8) => { const x = e8(ms, off); return `${x.day} ${x.hm}`; };
export const e8Ms = (day, hm, off = 8) => { const [y, m, d] = day.split('-').map(Number), [h, mi] = hm.split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi) - off * H; };
const addDay = (day, n) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// entries keep the phone's local clock as text; this turns it back into the exact instant
export function localMs(s) { const m = String(s).match(/^(\d+)-(\d+)-(\d+)[ T](\d+):(\d+)(?::(\d+))?/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime() : 0; }
// each exchange keeps its own clock: settings.platformTz[platform] = hours from UTC; until chosen, Binance and Bybit are UTC+0 and the rest UTC+8
export const tzOf = (db, a) => { const ex = (a && a.exchange) || '', m = (db.settings && db.settings.platformTz) || {}, k = Object.keys(m).find((x) => x.toLowerCase() === ex.toLowerCase());
  if (k != null && Number.isFinite(+m[k])) return +m[k]; return /binance|bybit/i.test(ex) ? 0 : 8; };
export const tzName = (off) => `UTC${off < 0 ? '−' : '+'}${Math.abs(off)}`;
export const DEFAULT = { on: false, apy: 0, subOn: false, slots: ['03:00', '15:00'], subAmt: 'all', payTo: 'spot', from: '', startRule: 'nextHour', startLagH: 0, firstLagH: 1 };
export const cfgOf = (a) => ({ ...DEFAULT, ...(a && a.earn ? a.earn : {}) });
// APR history: c.apyHist = [{ at, apy }] (at = the instant in ms it took effect, 0 = from the start), oldest first. The hour that ends at T earns at the rate in force when that hour began.
export const apyHistOf = (c) => (Array.isArray(c.apyHist) ? c.apyHist.filter((x) => x && Number.isFinite(+x.at) && Number.isFinite(+x.apy)).map((x) => ({ at: +x.at, apy: +x.apy })).sort((p, q) => p.at - q.at) : []);
export function apyAt(c, T) { const h = apyHistOf(c); if (!h.length) return +c.apy || 0; let r = h[0].apy; for (const x of h) if (x.at <= T - H) r = x.apy; return r; }
// the first instant at which two histories give a different rate (null when they never differ)
export function apyChangeFrom(oldH, newH) {
  const o = { apyHist: oldH }, n = { apyHist: newH }, pts = [...new Set([...oldH, ...newH].map((x) => +x.at))].sort((p, q) => p - q);
  for (const t of pts) { const T = t + H; if (apyAt(o, T) !== apyAt(n, T)) return Math.max(0, t); }
  return null;
}
// ONE rate history for an Earn account: earn.apyHist (Subscription Settings > APR History). The older account fields (apy and rates, shown in Interest Details)
// are only a mirror of it, so every view shows the same rates. Rates typed on the account in the older place are adopted once, nothing is lost.
export function syncEarnRates(db, now = Date.now()) {
  let changed = 0;
  for (const a of db.accounts) {
    if (a.deleted || !a.exchange || a.type !== 'crypto' || walletOf(a) !== 'Earn') continue;
    const E0 = a.earn || {}, legacy = +a.apy > 0 || (a.rates || []).length > 0; if (!apyHistOf(E0).length && !(+E0.apy > 0) && !legacy) continue;
    const off = tzOf(db, a), E = a.earn = { ...E0 }; let h = apyHistOf(E); const before = JSON.stringify([E.apyHist, E.apy, a.apy, a.rates, E.ratesAdopted]);
    if (!h.length && +E.apy > 0) h = [{ at: 0, apy: +E.apy }];
    if (!E.ratesAdopted) {
      if (!h.length && +a.apy > 0) h = [{ at: 0, apy: +a.apy }];
      for (const r of [...(a.rates || [])].filter((x) => x && x.from && +x.rate >= 0).sort((p, q) => (p.from < q.from ? -1 : 1))) {
        const at = e8Ms(r.from, '00:00', off);
        if (!h.some((x) => x.at === at || (x.apy === +r.rate && Math.abs(x.at - at) < 24 * H))) h.push({ at, apy: +r.rate });
      }
      E.ratesAdopted = true;
    }
    h.sort((p, q) => p.at - q.at);
    if (h.length) {
      E.apyHist = h; const cur = h.filter((y) => y.at <= now).pop(); E.apy = cur ? cur.apy : h[0].apy;
      a.apy = h[0].apy; a.rates = h.slice(1).map((x) => ({ from: e8(x.at, off).day, rate: x.apy }));
    }
    if (JSON.stringify([E.apyHist, E.apy, a.apy, a.rates, E.ratesAdopted]) !== before) { stamp(a); changed++; }
  }
  return changed;
}
export const isEarnOn = (a) => !!(a && !a.deleted && a.earn && a.earn.on);
export const logOf = (db, id) => ((db.settings.earnLog = db.settings.earnLog || {})[id] = (db.settings.earnLog[id] || { hours: [], days: [] }));
// every amount that arrived in this account, with the three times that matter
// when earning starts for money that arrived at `sub`. 'nextHour': the next full hour on the clock (15:00 and 15:09 both start 16:00,
// because the hour in progress never counts). 'midnight': the exchange's next midnight in its timezone (some products start the next day).
export function earnStartOf(sub, c, off) {
  if (c.startRule === 'midnight') return e8Ms(addDay(e8(sub, off).day, 1), '00:00', off) + c.startLagH * H;
  return floorHour(sub) + H + c.startLagH * H;
}
// the account an automatic subscription moves from when none was chosen: the same coin in the Spot wallet of this platform (else any other wallet of it)
export function defaultFrom(db, a) {
  const l = db.accounts.filter((x) => !x.deleted && !x.archived && x.id !== a.id && x.cur === a.cur && (x.exchange || '') === (a.exchange || ''));
  return l.find((x) => (x.wallet || 'Spot') === 'Spot') || l[0] || null;
}
// the instant an automatic subscription was made; if the person later edited the entry's date or time, the edited time wins
const subAtOf = (t) => { const own = localMs(t.date); return t.earnSubAt && Math.abs(own - t.earnSubAt) <= 2000 ? t.earnSubAt : own; };
// money taken out of this Earn account (unsubscribing): from that instant it stops earning. An hour that is still running when you unsubscribe does not pay (mirror of subscribing).
export function redemptions(db, a) {
  const out = [];
  for (const t of db.txs) if (!t.deleted && t.kind === 'transfer' && t.acct === a.id && t.toAcct !== a.id) out.push({ id: t.id, amt: t.amount, at: subAtOf(t) });
  return out.sort((x, y) => x.at - y.at);
}
export function subscriptions(db, a) {
  const c = cfgOf(a), off = tzOf(db, a), out = [];
  for (const t of db.txs) {
    if (t.deleted || t.kind !== 'transfer' || t.toAcct !== a.id) continue;
    const sub = subAtOf(t), start = earnStartOf(sub, c, off), first = start + c.firstLagH * H;
    out.push({ id: t.id, amt: t.toAmount != null ? t.toAmount : t.amount, sub, start, first, auto: !!t.earnAuto });
  }
  if ((a.open || 0) > 0 && c.trackFrom) out.push({ id: 'open', amt: a.open, sub: 0, start: 0, first: 0, auto: false, open: true });
  return out.sort((x, y) => x.sub - y.sub);
}
// what earns in the hour that ends at T: only amounts whose first payout time has come, never more than the account holds
export function principalAt(db, a, T, subs = subscriptions(db, a), reds = redemptions(db, a)) {
  let p = 0; for (const s of subs) if (s.first <= T) p += s.amt;
  for (const r of reds) if (r.at < T) p -= r.amt;
  return Math.max(0, p);
}
// a short fingerprint of every subscribe and unsubscribe, to notice when one was edited, moved or deleted
const xfMap = (db, a) => { const m = {}; for (const s of subscriptions(db, a)) if (!s.open) m[s.id] = [s.sub, s.amt, 1]; for (const r of redemptions(db, a)) m[r.id] = [r.at, r.amt, 0]; return m; };
const sameXf = (p, q) => !!p && !!q && p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
// the earliest instant touched by an edit (the old time and the new time of anything that changed)
function xfChangedFrom(oldM, newM) { let from = null; const hit = (x) => { if (x != null && (from === null || x < from)) from = x; };
  for (const k of new Set([...Object.keys(oldM), ...Object.keys(newM)])) if (!sameXf(oldM[k], newM[k])) { if (oldM[k]) hit(oldM[k][0]); if (newM[k]) hit(newM[k][0]); }
  return from; }
export const earnEdited = (db) => db.accounts.some((a) => isEarnOn(a) && (a.earn.engV !== engineStamp() || (a.earn.paidTo != null && a.earn.paidTo !== cfgOf(a).payTo) || (a.earn.xf && xfChangedFrom(a.earn.xf, xfMap(db, a)) !== null) || (a.earn.ahPrev && apyChangeFrom(a.earn.ahPrev, apyHistOf(a.earn)) !== null)));
// Earn hours from `fromMs` on are worked out again from the subscriptions and unsubscriptions as they are now. Hours before it stay as they were.
function recalcHours(db, a, fromMs, now) {
  const c = cfgOf(a), log = logOf(db, a.id), E = a.earn, off = tzOf(db, a), start = floorHour(fromMs), upto = floorHour(now), dayFrom = e8(start, off).day;
  for (const d of log.days.slice()) if (d.hours.some((x) => x[0] >= start)) {   // a finished day that is touched: open its hours again and let its entry grow back
    for (const [h, amt] of d.hours) log.hours.push({ h, amt, prin: 0, z: d.z });
    log.days = log.days.filter((x) => x !== d);
    const tx = d.tx && db.txs.find((t) => t.id === d.tx); if (tx && !tx.deleted) tx.earnOpen = true;
  }
  log.hours = log.hours.filter((x) => x.h < start);
  const subs = subscriptions(db, a), reds = redemptions(db, a); let n = 0;
  for (let T = Math.max(start, E.trackFrom ? floorHour(E.trackFrom) + H : 0); T <= upto; T += H) {
    const prin = principalAt(db, a, T, subs, reds), amt = r8(prin * apyAt(c, T) / 100 / YEAR_H);
    if (amt > 0) { log.hours.push({ h: T, amt, prin, z: off }); n++; }
  }
  E.lastHour = Math.max(E.lastHour || 0, upto);
  return { dayFrom, n };
}
export function slotTimes(c, fromMs, toMs, off = 8) {
  const out = [], list = [...new Set(c.slots || [])].filter((s) => /^\d\d:\d\d$/.test(s)).sort();
  for (let d = addDay(e8(fromMs, off).day, -1); d <= e8(toMs, off).day; d = addDay(d, 1)) for (const s of list) { const ms = e8Ms(d, s, off); if (ms > fromMs && ms <= toMs) out.push(ms); }
  return out.sort((x, y) => x - y);
}
// where the interest is credited: the Spot account of the same coin on this platform (made when missing), or this Earn account itself when payTo is 'earn'
export function payDest(db, a, c = cfgOf(a)) {
  if (c.payTo === 'earn') return a;
  const low = (a.exchange || '').toLowerCase();
  let sp = db.accounts.find((x) => !x.deleted && x.id !== a.id && x.cur === a.cur && (x.exchange || '').toLowerCase() === low && (x.wallet || 'Spot') === 'Spot');
  if (!sp) { sp = stamp({ id: uid(), name: `${a.exchange || 'Spot'} ${a.cur}`, wallet: 'Spot', cur: a.cur, type: a.type, assetType: a.assetType, market: a.market, exchange: a.exchange, open: 0, include: false, archived: false, invtab: true }); db.accounts.push(sp); }
  return sp;
}
// the hours behind one day's Interest Earned entry: [[hourMs, amount]], oldest first, plus the clock it was kept on
export function dayHours(db, t) {
  const id = t.earnAcct, log = (db.settings.earnLog || {})[id] || { hours: [], days: [] }, d = log.days.find((x) => x.day === t.earnDay);
  if (d) return { hours: d.hours.slice().sort((p, q) => p[0] - q[0]), z: d.z, done: true };
  const hs = log.hours.filter((x) => e8(x.h - 1, x.z != null ? x.z : 0).day === t.earnDay).sort((p, q) => p.h - q.h);
  return { hours: hs.map((x) => [x.h, x.amt]), z: hs[0] && hs[0].z, done: false };
}
export function earnDue(db, now = Date.now()) {
  if (earnEdited(db)) return true;
  return db.accounts.some((a) => { if (!isEarnOn(a)) return false; const c = cfgOf(a);
    return c.lastHour == null || floorHour(now) > c.lastHour || (c.subOn && c.lastSlot != null && slotTimes(c, c.lastSlot, now, tzOf(db, a)).length > 0); });
}
// A day's Interest Earned entry keeps growing, so its date moves forward. If an automatic subscription already swept the interest-so-far from Spot,
// the entry must stay dated BEFORE that sweep (the sweep took part of it); otherwise Spot would show a negative balance in between.
// Only the date is held back: the amount keeps growing, the sweep stays its own internal transfer, and balances do not change.
function holdBeforeSweep(db, dest, a, t, firstMs, natural) {
  let first = null;
  for (const x of db.txs) if (!x.deleted && x.earnAuto && x.toAcct === a.id && x.acct === dest.id && x.earnSubAt >= firstMs && (first === null || x.earnSubAt < first)) first = x.earnSubAt;
  if (first === null) return natural;
  const lim = nowStamp(new Date(first - 1000));
  return lim < natural ? lim : natural;
}
export function runEarn(db, now = Date.now()) {
  const made = { subs: 0, hours: 0, days: 0 };
  for (const a of db.accounts) {
    if (!isEarnOn(a)) continue;
    const c = cfgOf(a), log = logOf(db, a.id), E = a.earn, off = tzOf(db, a);
    const esig = () => JSON.stringify({ ...E, lastSlot: 0 }), sig0 = esig(), m0 = made.subs + made.hours + made.days;   // lastSlot moves on every call; it alone is no reason to rewrite the account
    if (E.lastHour == null) { E.lastHour = floorHour(now); E.trackFrom = E.trackFrom || now; }
    if (E.lastSlot == null) E.lastSlot = now;
    // 1. automatic subscriptions at the chosen UTC+8 times (the real slot time is used, even if the app was closed then)
    if (c.subOn) {
      const src = db.accounts.find((x) => x.id === c.from && !x.deleted && x.cur === a.cur && x.id !== a.id) || defaultFrom(db, a);
      if (src) for (const ms of slotTimes(c, Math.max(E.lastSlot, now - 14 * 24 * H), now, off)) {
        const id = `earnsub-${a.id}-${ms}`; if (db.txs.some((t) => t.id === id)) continue;
        const bal = r8(balances(db).get(src.id) || 0), amt = bal;   // always everything that is available
        if (!(amt > 0)) continue;
        db.txs.push(stamp({ id, kind: 'transfer', date: nowStamp(new Date(ms)), acct: src.id, toAcct: a.id, cur: a.cur, amount: amt, fx: rateFor(db, a.cur) || 1, name: 'Auto subscribe to Earn', earnAuto: true, earnSubAt: ms })); made.subs++;
      }
    }
    E.lastSlot = now; E.paidTo = c.payTo;
    // 1b. a subscribe or unsubscribe was edited, moved or deleted: work the affected hours out again
    let redone = null; { const cur = xfMap(db, a); let f = E.xf ? xfChangedFrom(E.xf, cur) : null; E.xf = cur;
      const ah = apyHistOf(c); if (E.ahPrev) { const g = apyChangeFrom(E.ahPrev, ah); if (g !== null) f = f === null ? g : Math.min(f, g); } E.ahPrev = ah;
      if (E.engV !== engineStamp()) { f = 0; E.engV = engineStamp(); }   // first run on this version: everything from the start
      if (f !== null) redone = recalcHours(db, a, f, now); }
    // 2. hourly payouts, one per full hour that has passed
    const upto = floorHour(now), subs = subscriptions(db, a);
    for (let T = Math.max(E.lastHour + H, upto - 24 * 60 * H); T <= upto; T += H) {
      const prin = principalAt(db, a, T, subs), amt = r8(prin * apyAt(c, T) / 100 / YEAR_H);
      if (amt > 0 && !log.hours.some((x) => x.h === T)) { log.hours.push({ h: T, amt, prin, z: off }); made.hours++; }
    }
    E.lastHour = Math.max(E.lastHour, upto);
    // 3. one "Interest Earned" entry per day (the platform's clock), credited to Spot. Today's entry exists from the first payout and grows every hour
    //    (earnOpen: true, "still adding up"); at midnight it is closed. The hours behind it stay in the log and open when the entry is tapped.
    const dest = payDest(db, a, c), by = new Map();
    for (const x of log.hours) { const z = x.z != null ? x.z : off, d = e8(x.h - 1, z).day; x.z = z; if (!by.has(d)) by.set(d, []); by.get(d).push(x); }
    for (const [day, hs] of [...by].sort()) {
      const z = hs[0].z, finished = day < e8(now, z).day, amt = r8(hs.reduce((q, x) => q + x.amt, 0)), id = `earn-${a.id}-${day}`;
      let tx = db.txs.find((t) => t.id === id);
      if (tx && tx.deleted && tx.earnGone && amt > 0) { tx.deleted = false; delete tx.earnGone; tx.earnOpen = true; stamp(tx); }   // removed by an edit earlier and earning again now (a deleted entry the person removed stays removed)
      if (amt > 0 && !(tx && tx.deleted)) {
        const last = Math.max(...hs.map((x) => x.h));
        if (!tx) { const cat = findOrAddCategory(db, 'Earn', 'Crypto earned', 'income'); tx = stamp({ id, kind: 'income', date: finished ? `${day} 23:55:00` : nowStamp(new Date(last)), acct: dest.id, cur: a.cur, amount: amt, fx: rateFor(db, a.cur) || 1, cat: cat.id, name: 'Interest Earned', auto: true, earnDay: day, earnAcct: a.id, earnOpen: !finished }); db.txs.push(tx); made.days++; }
        else if (tx.earnOpen) { tx.amount = amt; tx.fx = rateFor(db, a.cur) || tx.fx || 1; tx.earnOpen = !finished; tx.earnAcct = a.id; tx.date = finished ? `${day} 23:55:00` : nowStamp(new Date(last)); stamp(tx); if (finished) made.days++; }
      }
      if (tx && !tx.deleted && amt > 0) { const nd = holdBeforeSweep(db, dest, a, tx, Math.min(...hs.map((x) => x.h)), tx.date); if (nd !== tx.date) { tx.date = nd; stamp(tx); } }
      if (finished) { log.days.push({ day, amt, tx: id, z, hours: hs.sort((p, q) => p.h - q.h).map((x) => [x.h, x.amt]) }); log.hours = log.hours.filter((x) => !hs.includes(x)); }
    }
    for (const t of db.txs) if (!t.deleted && t.earnAcct === a.id && t.earnDay && t.kind === 'income' && t.acct !== dest.id) { t.acct = dest.id; stamp(t); }   // the Pay Interest To setting was changed: past entries follow it
    for (const d of log.days) { const tx = d.tx && db.txs.find((t) => t.id === d.tx); if (!tx || tx.deleted || !d.hours.length) continue;   // days saved before this fix
      const nd = holdBeforeSweep(db, dest, a, tx, Math.min(...d.hours.map((x) => x[0])), tx.date); if (nd !== tx.date) { tx.date = nd; stamp(tx); } }
    if (redone) {   // a day that no longer has any hour should not keep an Interest Earned entry
      const have = new Set([...by.keys(), ...log.days.map((d) => d.day)]);
      for (const t of db.txs) if (!t.deleted && t.earnAcct === a.id && t.earnDay >= redone.dayFrom && !have.has(t.earnDay)) { t.deleted = true; t.earnGone = true; stamp(t); made.days++; }
    }
    log.days.sort((p, q) => (p.day < q.day ? 1 : -1));
    if (esig() !== sig0 || made.subs + made.hours + made.days !== m0) stamp(a);   // 16.100: only when something changed, so asking again a minute later does not make every device upload the account again
  }
  return made;
}
