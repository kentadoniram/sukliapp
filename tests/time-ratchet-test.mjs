import fs from 'fs';
const bad = [];
for (const f of fs.readdirSync('js').filter(f => f.endsWith('.js') && f !== 'time.js')) {
  const s = fs.readFileSync('js/' + f, 'utf8').split('\n');
  s.forEach((l, i) => { if (/(?<![\w.])(864e5|36e5|3600e3|86400000|3600000)(?![\w.])/.test(l.replace(/\/\/.*$/, ''))) bad.push(`js/${f}:${i + 1}`); });
}
console.log(bad.length ? 'FAILED raw time literals: ' + bad.join(', ') : 'PASS no raw time literals');
process.exit(bad.length ? 1 : 0);
