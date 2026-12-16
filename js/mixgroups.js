// One bank deposit that holds several purposes (a debt repaid, a share of a shared bill, some plain income) is kept as linked entries that share a mixId.
// Every part is an ordinary entry, so balances, "Owed to You" and the reports already do the right thing, and the parts always add up to the one real deposit.
// The Transactions list shows the deposit once, the way the bank statement does.
export const MIX_LABEL = { debt: 'Debt repaid', share: 'Share of a shared bill', advance: 'Advance (temporary loan)', income: 'Other income' };
export function mixGroups(db) {
  const g = new Map();
  for (const t of db.txs) {
    if (t.deleted || !t.mixId) continue;
    if (!g.has(t.mixId)) g.set(t.mixId, { id: t.mixId, parts: [] });
    g.get(t.mixId).parts.push(t);
  }
  const acc = new Map(db.accounts.map((a) => [a.id, a]));
  for (const x of g.values()) {
    x.parts.sort((a, b) => (a.mixKind === 'income') - (b.mixKind === 'income') || (a.createdAt || 0) - (b.createdAt || 0));
    x.head = x.parts.find((t) => t.mixKind === 'income') || x.parts[0];   // the row that stands for the deposit in lists
    x.byId = new Set(x.parts.map((t) => t.id));
    x.bank = x.head.kind === 'transfer' ? x.head.toAcct : x.head.acct;
    x.cur = x.head.cur; x.date = x.head.date;
    x.total = Math.round(x.parts.reduce((s, t) => s + t.amount, 0) * 100) / 100;
    x.name = x.head.mixName || 'Payment received';
    x.list = x.parts.map((t) => ({ id: t.id, kind: t.mixKind || 'debt', amt: t.amount, who: t.kind === 'transfer' ? (acc.get(t.acct) || {}).name || '?' : '' }));
  }
  return g;
}
export const mixOf = (db, id) => { for (const x of mixGroups(db).values()) if (x.byId.has(id)) return x; return null; };
