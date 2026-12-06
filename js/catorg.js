// Tidying categories (v16.88): move several categories to another group, merge a whole group into another, merge one category into another.
// Entries, split items and budgets follow, so nothing is lost; the emptied group or category is removed.
import { get, commit, stamp, softDelete, groupColor } from './core.js';
import { sheet, esc, toast, confirmDialog } from './ui.js';
import { button, textField } from './components.js';
import { catIcon } from './caticons.js';
import { bgStyle } from './dyn.js';
import { suggestedGroups } from './catsuggest.js';

const inKind = (c, kind) => !c.deleted && c.group !== 'Adjustments' && (c.kind === kind || c.kind === 'both');
const groupsOf = (db, kind) => [...new Set(db.categories.filter((c) => inKind(c, kind)).map((c) => c.group))].sort((a, b) => a.localeCompare(b));
const usedBy = (db, id) => db.txs.filter((t) => !t.deleted && (t.cat === id || (t.items || []).some((i) => i.cat === id))).length;

// a group's budget and its "leave out of totals" mark follow its categories when the group empties
function followGroup(d, old, v) {
  if (d.categories.some((c) => !c.deleted && c.group === old)) return;
  const mine = d.budgets.find((b) => !b.deleted && b.group === old), tgt = d.budgets.find((b) => !b.deleted && b.group === v && b !== mine);
  if (mine) { if (tgt) { tgt.amount = (tgt.amount || 0) + (mine.amount || 0); stamp(tgt); mine.deleted = true; stamp(mine); } else { mine.group = v; stamp(mine); } }
  if (d.settings && d.settings.excludeGroups) d.settings.excludeGroups = [...new Set(d.settings.excludeGroups.map((x) => (x === old ? v : x)))];
  const gi = { ...((d.settings || {}).groupIcons || {}) }; if (gi[old] && !gi[v]) gi[v] = gi[old]; delete gi[old]; if (d.settings) d.settings.groupIcons = gi;
}
export function moveCategories(ids, group) {
  commit((d) => { const olds = new Set(); for (const c of d.categories) if (ids.includes(c.id) && c.group !== group) { olds.add(c.group); c.group = group; stamp(c); } for (const o of olds) followGroup(d, o, group); });
}
export function mergeGroup(old, v, kind) {
  commit((d) => { for (const c of d.categories) if (inKind(c, kind) && c.group === old) { c.group = v; stamp(c); } followGroup(d, old, v); });
}
export function mergeCategory(fromId, toId) {
  commit((d) => {
    for (const t of d.txs) { let ch = false; if (t.cat === fromId) { t.cat = toId; ch = true; } for (const i of t.items || []) if (i.cat === fromId) { i.cat = toId; ch = true; } if (ch) stamp(t); }
    for (const b of d.budgets) if (!b.deleted && b.cat === fromId) { b.cat = toId; stamp(b); }
    const from = d.categories.find((c) => c.id === fromId), to = d.categories.find((c) => c.id === toId);
    if (from && to) { const kw = [to.keywords, from.keywords].filter(Boolean).join(', '); if (kw) to.keywords = [...new Set(kw.split(/,\s*/))].join(', '); stamp(to); softDelete(from); }
  });
}

export function openMoveCats(group, kind) {
  const db = get(), list = db.categories.filter((c) => inKind(c, kind) && c.group === group).sort((a, b) => a.name.localeCompare(b.name)), picked = new Set(), groups = [...new Set([...groupsOf(db, kind), ...suggestedGroups(kind)])].filter((g) => g !== group).sort((a, b) => a.localeCompare(b));
  const s = sheet(`<form id="mv" novalidate><p class="hint">Tick the categories to move out of “${esc(group)}”, then choose the group they go to, or type a new group name.</p>
    <div class="mvlist">${list.map((c) => `<label class="check"><input type="checkbox" data-id="${c.id}"> <span class="sugg-ic">${catIcon(c)}</span> ${esc(c.name)} <small class="muted">${usedBy(db, c.id)}</small></label>`).join('')}</div>
    ${textField({ label: 'Move to group', name: 'to', placeholder: 'Type a group, or tap one below', attr: { required: true } })}
    <div class="chips pickchips" id="mvg">${groups.map((g) => button({ html: esc(g), kind: 'chip', attr: { 'data-g': g } })).join('')}</div>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Move', kind: 'primary', submit: true })}</div></form>`, { title: 'Move Categories' });
  const f = s.el.querySelector('#mv');
  f.addEventListener('change', (e) => { const i = e.target.closest('[data-id]'); if (!i) return; if (i.checked) picked.add(i.dataset.id); else picked.delete(i.dataset.id); });
  f.addEventListener('click', (e) => { const g = e.target.closest('[data-g]'); if (g) { f.to.value = g.dataset.g; } if (e.target.closest('[data-x]')) s.close(); });
  f.onsubmit = (e) => { e.preventDefault(); const to = f.to.value.trim(); if (!picked.size) { toast('Tick at least one category.'); return; } if (!to) { toast('Choose the group they go to.'); return; }
    moveCategories([...picked], to); s.close(); toast(`Moved ${picked.size} to “${to}”.`); };
}
export function openMergeGroup(group, kind) {
  const db = get(), others = groupsOf(db, kind).filter((g) => g !== group);
  if (!others.length) { toast('There is no other group to merge into.'); return; }
  const s = sheet(`<p class="hint">Everything in “${esc(group)}” moves into the group you pick, and “${esc(group)}” is removed. Entries and budgets follow.</p>
    <div class="mvlist">${others.map((g) => `${button({ html: `<i class="badge sm"${bgStyle(groupColor(g))}>${esc(g.slice(0, 1).toUpperCase())}</i> <span>${esc(g)}</span>`, kind: 'plain', cls: 'acctbtn', attr: { 'data-g': g } })}`).join('')}</div>`, { title: 'Merge Group Into…' });
  s.el.onclick = async (e) => { const b = e.target.closest('[data-g]'); if (!b) return; const to = b.dataset.g;
    if (!(await confirmDialog(`Merge “${group}” into “${to}”?`, 'Merge'))) return; mergeGroup(group, to, kind); s.close(); toast(`Merged into “${to}”.`); };
}
export function openMergeCat(id, kind) {
  const db = get(), me = db.categories.find((c) => c.id === id); if (!me) return;
  const by = new Map(); for (const c of db.categories) if (inKind(c, kind) && c.id !== id) { if (!by.has(c.group)) by.set(c.group, []); by.get(c.group).push(c); }
  const s = sheet(`<p class="hint">Move all entries of “${esc(me.name)}” into the category you pick, and remove “${esc(me.name)}”.</p>
    ${[...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([g, cs]) => `<h4 class="subh">${esc(g)}</h4><div class="chips cattiles">${cs.sort((a, b) => a.name.localeCompare(b.name)).map((c) => button({ html: `<i${bgStyle(groupColor(g))}>${catIcon(c)}</i><span>${esc(c.name)}</span><small>${usedBy(db, c.id)}</small>`, kind: 'chip', cls: 'cattile', attr: { 'data-id': c.id } })).join('')}</div>`).join('')}`, { title: 'Merge Into Another Category' });
  s.el.onclick = async (e) => { const b = e.target.closest('[data-id]'); if (!b) return; const to = db.categories.find((c) => c.id === b.dataset.id);
    if (!(await confirmDialog(`Move ${usedBy(db, id)} entries from “${me.name}” into “${to.name}” and remove “${me.name}”?`, 'Merge'))) return; mergeCategory(id, to.id); s.close(); toast(`Merged into “${to.name}”.`); };
}
