// What an entry usually comes with: the cashback, tax or discount that the same purchase had before ("red cake always gives ₱5 back").
// It reads your own saved entries; the form offers it as a one-tap suggestion and never applies it by itself.
import { canon } from './textnorm.js';

const RECENT = 8;
const rowOf = (t, flag) => (t.items || []).find((i) => i && i[flag]);
const cbKey = (t) => (t.cashback && t.cashback.v > 0 ? `${t.cashback.mode || 'fixed'}|${+t.cashback.v}` : '');
const taxKey = (t) => { const r = rowOf(t, 'tax'); return r && r.tm && r.tv > 0 ? `${r.tm}|${+r.tv}` : ''; };
const wdKey = (t) => { const r = rowOf(t, 'wd'); return r && r.dm && r.dv > 0 ? `${r.dm}|${+r.dv}` : ''; };

// the value that most of the recent entries with this name had (at least half of them); null when there is no habit
function usual(list, keyOf) {
  const count = new Map(); for (const t of list) { const k = keyOf(t); if (k) count.set(k, (count.get(k) || 0) + 1); }
  let best = null; for (const [k, n] of count) if (!best || n > best.n) best = { k, n };
  if (!best || best.n * 2 < list.length) return null;
  const [mode, v] = best.k.split('|'); return { mode, v: +v, n: best.n, of: list.length };
}
export function usualExtras(db, name) {
  const key = canon(name || ''); if (key.length < 2) return { cb: null, tax: null, wd: null, of: 0 };
  const list = (db.txs || []).filter((t) => !t.deleted && t.kind === 'expense' && !t.cashbackFor && canon(t.name || '') === key).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, RECENT);
  return { cb: usual(list, cbKey), tax: usual(list, taxKey), wd: usual(list, wdKey), of: list.length };
}
export const habitText = (what, x, money) => `Usually ${what === 'cb' ? 'cashback' : what === 'tax' ? 'tax' : 'discount'}: ${x.mode === 'pct' ? `${x.v}%` : money(x.v)} (${x.n} of ${x.of} time${x.of === 1 ? '' : 's'})`;
