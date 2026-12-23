// New entry: suggestions that ignore the Income / Expense / Transfer tab you are on. Typing "bdo" while on Income can offer the
// Transfer you usually make from BDO to GCash. Matches names (case-insensitive, from the start of a word first) and account names,
// then ranks by how often and how recently you made that entry. Only repeated entries (twice or more) are offered, so one-offs stay quiet until their whole name is typed.
import { canon } from './textnorm.js';
import { DAY_MS } from './time.js';

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
const KIND = { expense: 'Expense', income: 'Income', transfer: 'Transfer' };

export function crossSuggest(db, text, curKind, limit = 3, now = Date.now()) {
  const q = canon(text);
  if (q.length < 2) return [];
  const am = new Map(db.accounts.filter((a) => !a.deleted).map((a) => [a.id, a])), an = (id) => canon((am.get(id) || {}).name || '');
  const groups = new Map();
  for (const t of db.txs) {
    if (t.deleted || t.auto || t.reval || t.kind === curKind || !KIND[t.kind] || t.flow || t.debt || !t.name) continue;
    const key = t.kind + '|' + (t.kind === 'transfer' ? t.acct + '>' + t.toAcct + '|' : '') + canon(t.name);
    const g = groups.get(key) || { kind: t.kind, name: t.name.trim(), n: 0, last: '', acct: new Map(), to: new Map(), cat: new Map(), amts: [] };
    g.n++; g.last = t.date > g.last ? t.date : g.last; g.name = t.name.trim();
    g.acct.set(t.acct, (g.acct.get(t.acct) || 0) + 1); if (t.toAcct) g.to.set(t.toAcct, (g.to.get(t.toAcct) || 0) + 1);
    if (t.cat) g.cat.set(t.cat, (g.cat.get(t.cat) || 0) + 1); g.amts.push(+t.amount || 0);
    groups.set(key, g);
  }
  const out = [];
  for (const g of groups.values()) {
    const k = canon(g.name);
    if (g.n < 2 && k !== q) continue;   // a one-off is offered only when you type its whole name
    const i = k.indexOf(q), from = top(g.acct), to = top(g.to);
    const nameHit = i === 0 ? 1000 : i > 0 && k[i - 1] === ' ' ? 600 : i > 0 && q.length >= 3 ? 150 : 0;
    const acctHit = an(from).includes(q) || an(to).includes(q) ? 450 : 0;   // "bdo" also finds transfers from or to your BDO account
    if (!nameHit && !acctHit) continue;
    const t = Date.parse(String(g.last).replace(' ', 'T')), days = isFinite(t) ? Math.max(0, (now - t) / DAY_MS) : 365;
    out.push({ kind: g.kind, kindName: KIND[g.kind], name: g.name, n: g.n, acct: from, toAcct: to, cat: top(g.cat), amount: median(g.amts), last: g.last,
      score: Math.max(nameHit, acctHit) + 250 * Math.exp(-days / 30) + 60 * Math.log2(1 + g.n) });
  }
  out.sort((a, b) => b.score - a.score);
  const first = [...new Set(out.map((x) => x.kind))].map((k) => out.find((x) => x.kind === k));   // the best of each other type first, so a transfer is not buried under expenses
  return first.concat(out.filter((x) => !first.includes(x))).slice(0, limit);
}
