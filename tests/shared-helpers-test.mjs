// Ratchet: the small helpers live in one place. A second copy of num, sum, r2, r8, clamp, money or addDays in js/ fails this test.
// The few that stay local do something different on purpose, and are listed here with the reason.
import fs from 'fs';
import { num, numNaN, parseNum, sum, r2, r8, clamp } from '../js/basics.js';
import { addDays } from '../js/time.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const ALLOWED = {
  num: ['basics.js', 'calcwin.js', 'earnui.js', 'entry.js', 'importer.js'],   // calc: evaluates a sum like 120+45*2; earnui: formats; entry: expression; importer: strips currency symbols
  sum: ['basics.js', 'borrowing.js'],   // borrowing: sums one field of rows
  money: ['core.js', 'invest.js', 'investdetail.js'],   // convert by the Investments currency / the detail view
  addDays: ['time.js', 'quick.js'],   // wrapper that starts from today
  r8: ['basics.js', 'internal.js'],   // alias of r9
  r2: ['basics.js'], clamp: ['basics.js'],
};
const files = fs.readdirSync('js').filter((f) => f.endsWith('.js'));
for (const [name, allow] of Object.entries(ALLOWED)) {
  const re = new RegExp(`^(export )?const ${name} = `, 'm');
  const hit = files.filter((f) => re.test(fs.readFileSync('js/' + f, 'utf8')) && !allow.includes(f));
  ok(!hit.length, `${name} is defined again in ${hit.join(', ')}`);
}
ok(num('1,250.50') === 1250.5 && num('') === 0 && num(null) === 0 && num('abc') === 0 && num(undefined) === 0, 'num');
ok(Number.isNaN(numNaN('x')) && numNaN('3') === 3 && parseNum('q', -1) === -1, 'numNaN / parseNum');
ok(sum([1, 2, 3.5]) === 6.5 && sum([]) === 0, 'sum');
ok(r2(1.005 + 1e-9) === 1.01 && r2(-2.456) === -2.46 && r8(0.123456789) === 0.12345679, 'r2 / r8');
ok(clamp(5) === 1 && clamp(-1) === 0 && clamp(15, 0, 10) === 10 && clamp(0.4) === 0.4, 'clamp');
ok(addDays('2026-12-07', 1) === '2026-12-08' && addDays('2026-12-31', 1) === '2027-01-01' && addDays('2026-03-01', -1) === '2026-02-28' && addDays('2028-02-28', 1) === '2028-02-29' && addDays('2026-03-08', 1) === '2026-03-09', 'addDays');
console.log(bad ? 'FAILED ' + bad : 'PASS shared helpers');
process.exit(bad ? 1 : 0);
