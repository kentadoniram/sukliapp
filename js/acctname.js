// accountNamed(db, text): the account whose name the user typed as the entry name ("BDO", "to GCash"), else null.
import { norm } from './merchants.js';
const LEAD = /^(?:transfer(?: money)? (?:to|from)|top ?up|cash ?in|cash ?out|send to|to|from)\s+/;
export function accountNamed(db, text) {
  const t = norm(text).replace(LEAD, '');
  if (t.length < 2) return null;
  const live = (db.accounts || []).filter((a) => !a.deleted && !a.archived);
  return live.find((a) => norm(a.name) === t) || null;
}
