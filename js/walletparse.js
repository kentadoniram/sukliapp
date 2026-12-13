// Reads the text of a Wallet screenshot of a transit card (Pasmo, Suica...): "Latest Transactions".
// Pure text in, rows out. Each row: the station you tapped OUT at (big line), "From <station> - Transit" (where you tapped in),
// or "Purchase" (a shop or machine: not a ride), and how long ago it was ("2 hours ago", "Yesterday").
// The screenshot has no exact times, so a time is estimated from "N hours ago" and a date from "Yesterday" or a printed date.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const plain = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[|_]+/g, ' ').replace(/\s+/g, ' ').trim();
const Y = '[¥￥\\\\]';                                                // the reader often turns the yen sign into a backslash
/* "¥5,468" may be read as "¥5.468", "¥5, 468" or "¥5 468": a . or , (or space) followed by exactly 3 digits is a thousands mark, never a decimal */
const yen = (s) => { const m = String(s).match(new RegExp(Y + '\\s?(\\d{1,3}(?:[,.\\s]\\s?\\d{3}(?!\\d))+|\\d[\\d,\\.]*)')); if (!m) return null; const t = m[1], g = /^\d{1,3}(?:[,.\s]\s?\d{3})+$/.test(t); return Math.round(parseFloat(g ? t.replace(/[,.\s]/g, '') : t.replace(/,/g, ''))); };
import { findStation } from './stations.js';
import { DAY_MS, HOUR_MS, MIN_MS } from './time.js';
const station = (s) => { const r = rawStation(s), k = findStation(r); return k ? k.name : plain(r); };   /* known station: its own spelling; unknown: marks dropped so names match older entries */
const rawStation = (s) => String(s || '').normalize('NFC').replace(/[|_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\s+stat(i(on?)?)?(?:\.{1,3}|…)?\s*$/i, '').replace(/[>›»\s]+$/, '').trim();

// "2 hours ago", "17 hours ago", "Yesterday", "3 days ago", "Oct 28", "Oct 28, 2026", "Just now"
export function parseWhen(text, now = new Date()) {
  const t = plain(text).toLowerCase(); if (!t) return null;
  let m = t.match(/(\d+)\s*(min|minute|hour|hr|day)s?\b.*\bago/);
  if (m) { const n = +m[1], ms = /day/.test(m[2]) ? DAY_MS : /hour|hr/.test(m[2]) ? HOUR_MS : MIN_MS; return { at: new Date(now.getTime() - n * ms), exactTime: !/day/.test(m[2]) }; }
  if (/^(just now|now|a moment ago)$/.test(t)) return { at: new Date(now), exactTime: true };
  if (/^(an?|one)\s+hour ago$/.test(t)) return { at: new Date(now.getTime() - HOUR_MS), exactTime: true };
  if (/^today/.test(t)) { const d = new Date(now); d.setHours(12, 0, 0, 0); return { at: d, exactTime: false }; }
  // older rows show the weekday ("Saturday"): the most recent such day before the screenshot
  m = t.match(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*$/);
  if (m) { const want = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1]), d = new Date(now); d.setHours(12, 0, 0, 0); let back = (now.getDay() - want + 7) % 7; if (back === 0) back = 7; d.setDate(d.getDate() - back); return { at: d, exactTime: false }; }
  if (/^yesterday/.test(t)) { const d = new Date(now); d.setDate(d.getDate() - 1); d.setHours(12, 0, 0, 0); return { at: d, exactTime: false }; }
  m = t.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/);
  if (m && MONTHS.includes(m[1])) { const d = new Date(m[3] ? +m[3] : now.getFullYear(), MONTHS.indexOf(m[1]), +m[2], 12, 0, 0); if (!m[3] && d > now) d.setFullYear(d.getFullYear() - 1); return { at: d, exactTime: false }; }
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return { at: new Date(y, +m[1] - 1, +m[2], 12, 0, 0), exactTime: false }; }
  return null;
}

// text: the lines read from the screenshot, one per line. now: when the screenshot was taken (default now).
export function parseWalletText(text, now = new Date()) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const out = { balance: null, rows: [], skipped: 0, clock: null };
  const cm = lines.slice(0, 4).join(' ').match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (cm) { out.clock = { h: +cm[1], m: +cm[2] }; }
  const bi = lines.findIndex((l) => /^balance\b/i.test(plain(l)));
  if (bi >= 0) for (const l of lines.slice(bi, bi + 3)) { const v = yen(l); if (v != null) { out.balance = v; break; } }
  const start = lines.findIndex((l) => /latest transactions?/i.test(l)); let i = start >= 0 ? start + 1 : 0;
  const isAmt = (l) => new RegExp(Y + '\\s?\\d').test(l) && (start >= 0 || !/add money|balance/i.test(l));
  for (; i < lines.length; i++) {
    if (!isAmt(lines[i])) continue;
    const amount = yen(lines[i]), title = lines[i].replace(new RegExp(Y + '\\s?[\\d,\\.]+.*$'), '').replace(/^[^A-Za-z぀-ヿ一-鿿]+/, '').replace(/[\s+]+$/, '').replace(/(?:\s+[^\sA-Za-z0-9぀-ヿ一-鿿,]|\s+[a-z])$/, '').trim();   /* marks the overlay buttons leave: "x", "+" */
    const sub = lines[i + 1] || '', when = lines[i + 2] || '';
    if (amount == null || !title) continue;
    const fm = plain(sub).match(/^from\s+(.+?)\s*(?:[-–—]+\s*(?:tran\w*|tr\W*)?)?(?:\.{1,3}|…)?\s*$/i), pu = /^(purchase|payment|charge)/i.test(plain(sub)), tu = /^(add money|top.?up|credit|added)/i.test(plain(sub)) || /\+\s?[¥￥\\]/.test(lines[i]) || /^(add money|top.?up)/i.test(plain(title));
    const w = parseWhen(when, now), bus = /^bus\b/i.test(plain(sub)), tonly = /^transit\b/i.test(plain(sub));   /* a bus ride has no stations; a Transit row without "From" is the exit tap */
    if (!w || (!fm && !pu && !tu && !bus && !tonly)) { out.skipped++; continue; }           // a row cut off at the bottom of the screenshot, or something unknown
    const row = { amount, when: w.at, exactTime: w.exactTime, ago: plain(when) };
    if (tu) Object.assign(row, { kind: 'topup', place: plain(title).replace(/^(?:[A-Za-z]{1,2}\s+)+(?=[A-Z][a-z]{2,})/, '') });
    else if (bus) Object.assign(row, { kind: 'bus', place: plain(title) });
    else if (tonly) Object.assign(row, { kind: 'transit', to: station(title), from: '' });
    else if (pu) Object.assign(row, { kind: 'purchase', place: plain(title) });
    else Object.assign(row, { kind: 'transit', to: station(title), from: station(fm[1].replace(/\s*[-–—]+\s*tr.*$/i, '')) });
    out.rows.push(row); i += 2;
  }
  return out;
}

// Put rows in a believable order. A wallet picture lists newest first, but "Yesterday" and "Saturday" carry no clock time, so rows would tie or swap.
// 1) inside one picture a row can never be newer than the one above it: it is moved one minute older than that row when the times disagree.
// 2) days run newest first (as the wallet shows them), and inside a day the events run oldest first, so a trip reads as it happened.
// Ties keep the order of the screenshot (picture, then position). Each row gets seq (its place on the screen).
export function orderRows(rows) {
  const by = new Map(); for (const r of rows) { if (!by.has(r.pic || 0)) by.set(r.pic || 0, []); by.get(r.pic || 0).push(r); }
  for (const list of by.values()) list.forEach((r, i) => { r.seq = (r.pic || 0) * 1000 + i; if (i && r.when >= list[i - 1].when) { r.when = new Date(list[i - 1].when.getTime() - 60000); r.moved = true; } });
  const day = (r) => `${r.when.getFullYear()}-${String(r.when.getMonth() + 1).padStart(2, '0')}-${String(r.when.getDate()).padStart(2, '0')}`;
  return [...rows].sort((a, b) => (day(a) < day(b) ? 1 : day(a) > day(b) ? -1 : a.when - b.when || b.seq - a.seq));
}
