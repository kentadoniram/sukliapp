import './nodeenv.mjs';
import { parseWalletText, parseWhen } from '../js/walletparse.js';
let fails = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails++; };
const OCR = `23:28 am ua > &
Balance
¥809 Add Money
Tap and Go with 4
Express Mode
Hold iPhone near a reader to
ride without double-clicking.
Latest Transactions
Kawasaki Station ¥528 >
From Kita-Senju Station — Tran...
2 hours ago
Kita-Senju Station ¥1,393 >
From Tobu-nikko Station — Tr...
3 hours ago
Tobu-nikko Station ¥1,393 >
From Kita-Senju Station — Tr...
15 hours ago
Kita-Senju Station ¥616 >
From Yako Station — Transit
17 hours ago
Kawasaki, Kanagawa ¥494 >
Purchase
Yesterday
(ea) Kawasaki Station ¥341 >`;
const now = new Date(2026, 10, 1, 23, 29);
const r = parseWalletText(OCR, now);
ok('balance 809', r.balance === 809); ok('clock 23:28', r.clock && r.clock.h === 23 && r.clock.m === 28);
ok('5 full rows, cut-off row skipped', r.rows.length === 5 && r.skipped === 1);
const [a, b, c, d, e] = r.rows;
ok('first ride Kita-Senju to Kawasaki 528', a.kind === 'transit' && a.from === 'Kita-Senju' && a.to === 'Kawasaki' && a.amount === 528);
ok('second ride Tobu-nikko to Kita-Senju 1393', b.from === 'Tobu-Nikko' && b.to === 'Kita-Senju' && b.amount === 1393);
ok('return ride the other way', c.from === 'Kita-Senju' && c.to === 'Tobu-Nikko');
ok('short From line without ellipsis', d.from === 'Yakō' && d.to === 'Kita-Senju' && d.amount === 616);
ok('purchase is not a ride', e.kind === 'purchase' && e.place === 'Kawasaki, Kanagawa' && e.amount === 494);
ok('2 hours ago at 21:29', a.when.getHours() === 21 && a.when.getMinutes() === 29 && a.exactTime);
ok('yesterday is 31 Oct, time unknown', e.when.getDate() === 31 && !e.exactTime);
ok('days ago', parseWhen('3 days ago', now).at.getDate() === 29);
ok('printed date', parseWhen('Oct 28', now).at.getMonth() === 9);
ok('top-up recognised', parseWalletText('Latest Transactions\nAdd Money ¥3,000\nTop-up\n2 days ago', now).rows[0].kind === 'topup');
ok('rubbish gives no rows', parseWalletText('hello\nworld', now).rows.length === 0);
ok('backslash read for the yen sign', parseWalletText('Latest Transactions\nKawasaki Station           \\528 >\nFrom Kita-Senju Station - Tran...\n2 hours ago', now).rows[0].amount === 528);
const LONG = `Kawasaki, Kanagawa ¥494 >
Purchase
Saturday
Kawasaki Station ¥341 >
From Shibuya Station — Transit
Saturday
iy Shibuya, Tokyo +¥5,000 >
\\ ©) Credit
Saturday
Shibuya Station ¥341 >
From Kawasaki Station — Transit
Friday
Keikyu Kawasaki Station ¥416 >
From Nihombashi Station -— Tra...
Thursday
Nihombashi Station ¥178 >
From Minami-sunamachi Statio...
Thursday`;
const mon = new Date(2026, 10, 2, 7, 12);
const L = parseWalletText(LONG, mon);
ok('weekday rows all read: %d' .replace('%d', L.rows.length), L.rows.length === 6);
ok('Saturday on a Monday is 31 Oct', L.rows[0].when.getDate() === 31);
ok('Friday is 30 Oct, Thursday 29 Oct', L.rows[3].when.getDate() === 30 && L.rows[4].when.getDate() === 29);
ok('Credit row is a top-up of 5,000', L.rows[2].kind === 'topup' && L.rows[2].amount === 5000);
ok('long station names kept', L.rows[4].from === 'Nihombashi' && L.rows[4].to === 'Keikyū Kawasaki');
ok('truncated From name kept as read', L.rows[5].from.startsWith('Minami-sunamachi'));
// 13.55: marks lost or misread by the reader are repaired from the station list
const P2 = parseWalletText;
const t2 = (s) => P2(`Latest Transactions\nKawasaki Station ¥300 >\nFrom ${s} Station — Transit\n2 hours ago`, new Date('2026-11-07T12:00:00')).rows[0].from;
ok('Keikyu without mark repaired', t2('Keikyu Kawasaki') === 'Keikyū Kawasaki');
ok('Keikyuu double vowel repaired', t2('Keikyuu Kawasaki') === 'Keikyū Kawasaki');
ok('Keikyi (mark misread) repaired', t2('Keikyi Kawasaki') === 'Keikyū Kawasaki');
ok('Yakou repaired', t2('Yakou') === 'Yakō');
ok('unknown station kept, marks dropped', t2('Zzūzz Foo') === 'Zzuzz Foo');
console.log('fails', fails); process.exit(fails ? 1 : 0);

// v15.34: the balance "¥5,468" must never be read as 5 (a "." or ", " or space as the thousands mark)
{ const { parseWalletText } = await import('../js/walletparse.js');
  for (const b of ['¥5,468', '¥5.468', '¥5, 468', '¥5 468', '\\5,468']) {
    const r = parseWalletText(`Balance\n${b}\nLatest Transactions\nKawasaki Station ¥257\nPurchase\n2 hours ago`);
    if (r.balance !== 5468) { console.log('FAIL balance', b, r.balance); process.exitCode = 1; } else console.log('PASS balance', b);
  } }
// v16.82: Wallet screenshots with bus rides, "Transit" rows without a "From", "No Charge" card reads, a credit, and the … character
{ const { parseWalletText } = await import('../js/walletparse.js');
  const t = `22:19 LTE
Balance
¥2,589 Add Money
Latest Transactions
Kawasaki Station ¥2,736 >
From Jōgasaki-Kaigan Statio…
1 hour ago
Ito, Shizuoka No Charge >
Card Read
3 hours ago
Jōgasaki-Kaigan Station ¥185 >
From Izu-Kōgen Station – Tran…
5 hours ago
Ito, Shizuoka ¥490 >
Bus
7 hours ago
Izu-Kōgen Station ¥1,760 >
Transit
9 hours ago
Izu-Kōgen Station No Charge >
From Fuji Station – Transit
9 hours ago
Yakō Station +¥10,000 >
Credit
17 hours ago
Kawasaki Station ¥209 >
From Ōimachi Station – Transit
Yesterday`;
  const r = parseWalletText(t, new Date(2026, 11, 5, 22, 19)), k = r.rows.map((x) => x.kind).join(',');
  const c = (n, v) => { console.log((v ? 'PASS ' : 'FAIL ') + n); if (!v) process.exitCode = 1; };
  c('balance 2589', r.balance === 2589); c('rows: transit, transit, bus, transit, topup, transit', k === 'transit,transit,bus,transit,topup,transit');
  c('bus has place and fare', r.rows[2].place === 'Ito, Shizuoka' && r.rows[2].amount === 490);
  c('Transit-only row has no from', r.rows[3].from === '' && /Kogen|Kōgen/.test(r.rows[3].to) && r.rows[3].amount === 1760);
  c('ellipsis row keeps its from', /Jogasaki|Jōgasaki/.test(r.rows[0].from) && r.rows[0].to === 'Kawasaki');
  c('credit is a top-up of 10000', r.rows[4].amount === 10000); c('No Charge rows are not counted as skipped', r.skipped === 0); }
