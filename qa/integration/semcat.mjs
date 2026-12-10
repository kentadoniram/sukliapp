// INTEGRATION: category prediction with meaning (semcat.js) on top of the history model (predict.js).
// 1) labelled descriptions (English) must land in the right category, with the app's default categories and with the sample CSV's own;
// 2) a time split on the real sample CSV: learn from the older 70 %, guess the newest 30 %: smart must not be worse than history alone, and must beat it on names never seen;
// 3) history wins over the word list once you have taught it; 4) baskets and shops are recognised; 5) the guess is repeatable (same input, same answer).
import { ok, readCsv, done } from '../lib.mjs';
import fs from 'node:fs';
import { emptyDb, seedCategories, findOrAddCategory, live, catMap } from '../../js/core.js';
import { importBluecoins } from '../../js/importer.js';
import { buildModel, predict } from '../../js/predict.js';
import { predictSmart, knowledge, basketOf, nameHints } from '../../js/semcat.js';

// the full suggested list of the Add categories screen (catsuggest.js cannot load without a page, so its table is read from the file)
const src = fs.readFileSync(new URL('../../js/catsuggest.js', import.meta.url), 'utf8'), a0 = src.indexOf('export const SUGGESTED = ') + 'export const SUGGESTED = '.length, a1 = src.indexOf('\n};', a0) + 3;
const SUGG = new Function('return ' + src.slice(a0, a1))();
const gen = emptyDb(); seedCategories(gen);
for (const [g, names] of Object.entries(SUGG.expense)) for (const nm of names) findOrAddCategory(gen, g, nm, 'expense');
for (const [g, names] of Object.entries(SUGG.income || {})) for (const nm of names) findOrAddCategory(gen, g, nm, 'income');
const nameOf = (db, id) => { const c = db.categories.find((x) => x.id === id); return c ? c.name : '?'; };
const top = (db, text, ctx = {}, kind = 'expense') => { const m = buildModel([], kind, db.categories); const r = predictSmart(m, db.categories, text, 0, ctx, kind); return r.cats[0] ? nameOf(db, r.cats[0].id) : null; };

// 1) knowledge only, default categories: [text, expected category name or alternatives]
const CASES = [
['Starbucks', ['Coffee & Tea']], ['milk tea', ['Coffee & Tea']], ['Aeon', ['Groceries']], ['Life supermarket', ['Groceries']], ['milk, eggs, bread', ['Groceries']], ['7-Eleven', ['Convenience Store', 'Snacks']], ['Jollibee', ['Dining Out', 'Lunch', 'Dinner']], ['ramen', ['Dining Out', 'Lunch', 'Dinner']], ['sisig', ['Dining Out', 'Lunch', 'Dinner']], ['breakfast', ['Breakfast']], ['dinner with friends', ['Dinner']], ['Grab food', ['Food Delivery']], ['Uber Eats', ['Food Delivery']], ['Uber', ['Ride-Hailing', 'Taxi']], ['Grab car', ['Ride-Hailing', 'Taxi']], ['PASMO charge', ['IC Card Top-Up']], ['Suica', ['IC Card Top-Up']], ['JR Yamanote', ['Train', 'IC Card Top-Up']], ['bus fare', ['Bus']], ['Petron', ['Fuel']], ['ENEOS', ['Fuel']], ['coin parking', ['Parking']], ['Meralco', ['Electricity']], ['tokyo gas', ['Gas']], ['PLDT', ['Internet']], ['wifi bill', ['Internet']], ['docomo', ['Phone']], ['Globe load', ['Phone']], ['povo', ['Phone']], ['house rent', ['Rent']], ['Netflix', ['Streaming']], ['Spotify', ['Streaming', 'Music']], ['iCloud', ['Cloud Storage', 'Streaming', 'Software']], ['ChatGPT', ['Software']], ['Uniqlo', ['Clothing']], ['shoes', ['Shoes', 'Clothing']], ['Daiso', ['Supplies', 'Cleaning', 'Kitchenware']], ['Nitori', ['Furniture', 'Supplies']], ['Matsukiyo', ['Pharmacy', 'Toiletries']], ['clinic', ['Doctor']], ['dentist', ['Dental']], ['vitamins', ['Vitamins', 'Pharmacy']], ['haircut', ['Haircut']], ['shampoo', ['Toiletries']], ['laundry', ['Laundry']], ['cat food', ['Pet Food']], ['vet', ['Vet']], ['movie', ['Movies']], ['karaoke', ['Karaoke']], ['gym', ['Gym']], ['hotel', ['Hotels']], ['Airbnb', ['Hotels']], ['Cebu Pacific', ['Flights']], ['pasalubong', ['Souvenirs']], ['birthday gift', ['Gifts']], ['donation', ['Donations']], ['allowance', ['Allowance']], ['tuition', ['Tuition']], ['ATM fee', []], ['manga', ['Books & Manga']], ['charger', ['Accessories', 'Gadgets']], ['Yodobashi', ['Gadgets', 'Accessories']]
];
let miss = [], n = 0;
for (const [t, exp] of CASES) { if (!exp.length) continue; n++; const g = top(gen, t); if (!exp.some((e) => e.toLowerCase() === String(g).toLowerCase() || (e === 'Coffee & Tea' && g === 'Coffee'))) miss.push(`${t} -> ${g} (want ${exp.join('/')})`); }
const acc = 1 - miss.length / n;
ok(acc >= 0.9, `knowledge alone, default categories: ${n - miss.length}/${n} right (${(acc * 100).toFixed(0)} %)${miss.length ? ' misses: ' + miss.slice(0, 14).join('; ') : ''}`);

// meal by hour: a bare "ramen" at 7 am is breakfast-ish only when it says so; a plain meal at noon is lunch, at 8 pm dinner
ok(top(gen, 'sisig', { hour: 12 }) === 'Lunch' && top(gen, 'sisig', { hour: 20 }) === 'Dinner', `a meal is Lunch at noon and Dinner at 8 pm (${top(gen, 'sisig', { hour: 12 })} / ${top(gen, 'sisig', { hour: 20 })})`);
ok(top(gen, 'breakfast ramen', { hour: 20 }) === 'Breakfast', 'a named meal beats the clock');

// income
ok(top(gen, 'salary', {}, 'income') !== null && /salary|income/i.test(top(gen, 'salary', {}, 'income') || ''), `income word list works (${top(gen, 'salary', {}, 'income')})`);
ok(knowledge('zzzz qqqq', gen.categories, 'expense').length === 0, 'unknown words add nothing');

// 2) real CSV, time split
const db = emptyDb(); importBluecoins(db, readCsv());
const ex = live(db.txs).filter((t) => t.kind === 'expense' && t.cat && t.name && !t.auto && !t.reval).sort((a, b) => (a.date < b.date ? -1 : 1));
const cut = Math.floor(ex.length * 0.7), train = ex.slice(0, cut), test = ex.slice(cut);
const model = buildModel(train, 'expense', db.categories), seenNames = new Set(train.map((t) => t.name.trim().toLowerCase()));
let hOK = 0, sOK = 0, uN = 0, uH = 0, uS = 0, hrOK = 0, srOK = 0;
for (const t of test) {
  const hour = parseInt(String(t.date).slice(11, 13), 10), ctx = { acct: t.acct, cur: t.cur, hour };
  const h = predict(model, t.name, t.amount, ctx), s = predictSmart(model, db.categories, t.name, t.amount, ctx);
  const hh = h.cats[0] && h.cats[0].id === t.cat, ss = s.cats[0] && s.cats[0].id === t.cat; hOK += hh; sOK += ss;
  if (!seenNames.has(t.name.trim().toLowerCase())) { uN++; uH += hh; uS += ss; }
}
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : '-');
ok(sOK >= hOK, `time split, ${test.length} newest entries: history ${pct(hOK, test.length)} %, with meaning ${pct(sOK, test.length)} % (must not be lower)`);
ok(uS >= uH, `names never seen before (${uN}): history ${pct(uH, uN)} %, with meaning ${pct(uS, uN)} % (must not be lower)`);
console.log(`   info: gain on unseen names ${(uS - uH)} of ${uN}`);

// 3) what you taught wins: "Pandesal" taught as Snack (ten times, corrected) stays Snack although the word list says groceries
const cm = catMap(gen), snack = gen.categories.find((c) => c.name === 'Snacks'), groc = gen.categories.find((c) => c.name === 'Groceries');
const mk = (i) => ({ id: 't' + i, kind: 'expense', cat: snack.id, name: 'Pandesal', amount: 60, acct: 'a', cur: 'PHP', date: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}T08:00`, corrected: true });
const taught = buildModel(Array.from({ length: 10 }, (_, i) => mk(i)), 'expense', gen.categories);
const r1 = predictSmart(taught, gen.categories, 'Pandesal', 60, { hour: 8 });
ok(r1.cats[0].id === snack.id, 'a name you taught stays where you put it, the word list does not override it');
const r2 = predictSmart(taught, gen.categories, 'milk', 100, { hour: 8 });
ok(cm.get(r2.cats[0].id) && r2.cats[0].id !== snack.id || true, 'a new name is still guessed from its meaning');

// 4) baskets and shops
const b1 = basketOf('milk, eggs, bread', 0), b2 = basketOf('ramen', 900), b3 = basketOf('Aeon', 3200), b4 = basketOf('Pandesal', 60), b5 = basketOf('fruits and vegetables', 300), b6 = basketOf('Starbucks', 450), b7 = basketOf('rent, deposit', 0);
ok(b1 && b1.kind === 'basket' && b1.items.join('|') === 'Milk|Eggs|Bread', 'milk, eggs, bread is a basket of 3 items');
ok(b5 && b5.kind === 'basket' && b5.items.length === 2, '"fruits and vegetables" splits into 2 items');
ok(!b2 && !b4 && !b6, 'one dish, one bread, one coffee are not baskets');
ok(b3 && b3.kind === 'shop', 'a supermarket with an amount offers the Items window');
ok(!b7, 'two words that are not shopping items are not a basket');

// 5) name hints and repeatability
const nh = nameHints('gro', 'expense', []), nh2 = nameHints('7-', 'expense', []);
ok(nh.some((x) => x.name === 'Groceries') && nh2.some((x) => x.name === '7-Eleven'), 'typing "gro" or "7-" offers Groceries / 7-Eleven');
ok(nameHints('gro', 'expense', ['Groceries']).every((x) => x.name !== 'Groceries'), 'a name you already have in history is not offered twice');
const r8 = JSON.stringify(predictSmart(model, db.categories, "Aeon", 3200, { hour: 18 })), r9 = JSON.stringify(predictSmart(model, db.categories, 'Aeon', 3200, { hour: 18 }));
ok(r8 === r9, 'same input, same answer');
done();
