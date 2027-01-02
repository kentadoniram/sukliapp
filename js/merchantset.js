// Settings > Merchants: add a merchant before you use it, rename one (everywhere), merge two spellings, or remove one from your entries.
import { button, textField } from './components.js';
import { get, commit, stamp } from './core.js';
import { ACT, sheet, esc, ic, toast, confirmDialog, promptDialog } from './ui.js';
import { norm } from './merchants.js';
import { cachedAddress } from './geo.js';
import { merchPic, picHtml, guessMerchIcon, isImg } from './pictures.js';
import { groupColor } from './core.js';
// a saved point shows as its address when one is known; the numbers stay out of sight
const ptTxt = (p) => cachedAddress(get(), p) || 'saved (the address shows once an entry at this spot has looked it up)';
import { merchantList, canonMerchant } from './merchantpick.js';

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const redraw = () => window.dispatchEvent(new Event('sukli-render'));
const count = (db, name) => db.txs.filter((t) => !t.deleted && t.merchant && norm(t.merchant) === norm(name)).length;

// a grid of small tiles (two per row) with a search box, the busiest first; the rest opens with "Show all", so the page stays short
const SHOW = 8; let showAll = false;
const tile = (db, m) => button({ html: `<i class="badge sm"${bgStyle(groupColor(m.name))}>${merchPic(db, m.name)}</i><span class="rmain"><strong>${esc(m.name)}</strong><small>${m.n ? `${m.n} ${m.n === 1 ? 'entry' : 'entries'}` : 'Not used yet'}</small></span>`, kind: 'plain', cls: 'mertile', act: 'mer-edit', attr: { 'data-m': m.name, 'data-k': norm(m.name) } });
export function merchantsSection(db) {
  const list = merchantList(db), many = list.length > SHOW, shown = showAll ? list : list.slice(0, SHOW);
  return `<section id="merch-set"><h2>Merchants</h2>
    <p class="hint">Where you bought something (Shopee, Lazada, wet market, mall). The category still says what it was. Tap one to rename it or take it off your entries.</p>
    ${many ? `<div class="searchbar mersearch">${ic('search')}<input id="mersearch" type="search" placeholder="Find a merchant" aria-label="Find a merchant"></div>` : ''}
    ${list.length ? `<div class="mergrid" id="mergrid">${shown.map((m) => tile(db, m)).join('')}</div><p class="hint" id="mernone" hidden>No merchant matches.</p>` : '<p class="hint">No merchants yet. They appear here once you use the Merchant row on an expense.</p>'}
    <div class="btnrow left">${many ? button({ label: showAll ? 'Show fewer' : `Show all ${list.length}`, kind: 'ghost', act: 'mer-all', id: 'mer-all' }) : ''}${button({ label: 'Add a merchant', kind: 'ghost', act: 'mer-add' })}</div></section>`;
}
// redraws the tiles in place (the settings page only redraws when your data changes)
function fillGrid() {
  const g = document.getElementById('mergrid'), all = merchantList(get()); if (!g) return;
  g.innerHTML = (showAll ? all : all.slice(0, SHOW)).map((m) => tile(get(), m)).join('');
  const b = document.getElementById('mer-all'); if (b) b.textContent = showAll ? 'Show fewer' : `Show all ${all.length}`;
}
ACT['mer-all'] = () => { showAll = !showAll; const q = document.getElementById('mersearch'); if (q) q.value = ''; fillGrid(); const none = document.getElementById('mernone'); if (none) none.hidden = true; };
// typing in the box looks through every merchant, not only the ones shown
document.addEventListener('input', (e) => {
  if (!e.target || e.target.id !== 'mersearch') return;
  const q = norm(e.target.value), g = document.getElementById('mergrid'); if (!g) return;
  if (q && !showAll) { showAll = true; fillGrid(); }
  let n = 0; g.querySelectorAll('.mertile').forEach((t) => { const hit = !q || t.dataset.k.includes(q); t.hidden = !hit; if (hit) n++; });
  const none = document.getElementById('mernone'); if (none) none.hidden = n > 0;
});

ACT['mer-add'] = () => {
  const s = sheet(`<form novalidate>${textField({ label: 'Merchant name', name: 'm', placeholder: 'e.g. Shopee', attr: { 'autocapitalize': 'words', 'autofocus': true } })}
    <p class="hint">It will show in the Merchant list when you add an expense.</p><div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-no': true } })}${button({ label: 'Add', kind: 'primary', submit: true })}</div></form>`, { title: 'Add a Merchant' });
  s.el.querySelector('[data-no]').onclick = () => s.close();
  s.el.querySelector('form').onsubmit = (e) => {
    e.preventDefault(); const v = clean(e.target.m.value); if (!v) return; s.dispose();
    const name = canonMerchant(get(), v);
    if (merchantList(get()).some((m) => norm(m.name) === norm(name))) { toast('Already in your list.'); return; }
    commit((d) => { d.settings.merchants = [...(d.settings.merchants || []), name]; }); toast('Added.');
  };
};

// ---- branches: one merchant (Life, 7-Eleven) with many places (Tsukagoshi, Kawasaki Station); settings.merchantInfo[merchant] = { place, loc, branches: { name: { place, loc } } }
const infoOf = (db, m) => ((db.settings.merchantInfo || {})[m] || { branches: {} });
export function branchesOf(db, m) {
  const out = new Map(), info = infoOf(db, m).branches || {};
  for (const b of Object.keys(info)) out.set(b, { name: b, n: 0, sum: 0 });
  for (const t of db.txs) if (!t.deleted && t.merchant && t.branch && norm(t.merchant) === norm(m)) { const o = out.get(t.branch) || { name: t.branch, n: 0, sum: 0 }; o.n++; out.set(t.branch, o); }
  return [...out.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
// where a branch is: the place saved on the branch, else the middle of the entries that were saved there with a location
import { distKm as _dk } from './loc.js';
import { bgStyle } from './dyn.js';
export function branchLoc(db, m, b) {
  const sv = ((infoOf(db, m).branches || {})[b] || {}).loc; if (sv && sv.la != null) return sv;
  const pts = db.txs.filter((t) => !t.deleted && t.loc && t.branch === b && t.merchant && norm(t.merchant) === norm(m)).map((t) => t.loc); if (!pts.length) return null;
  return { la: pts.reduce((x, p) => x + +p.la, 0) / pts.length, lo: pts.reduce((x, p) => x + +p.lo, 0) / pts.length };
}
// the branch to suggest: the nearest one when the entry has a place (within 1.5 km), else the one used last, else the busiest
export function suggestBranch(db, m, loc) {
  const list = branchesOf(db, m); if (!list.length) return null;
  if (loc && loc.la != null) { let best = null; for (const b of list) { const p = branchLoc(db, m, b.name); if (!p) continue; const d = _dk(loc, p); if (d <= 1.5 && (!best || d < best.d)) best = { name: b.name, d }; } if (best) return { name: best.name, why: 'near here' }; }
  const last = db.txs.filter((t) => !t.deleted && t.branch && t.merchant && norm(t.merchant) === norm(m)).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (last) return { name: last.branch, why: 'used last time' };
  return { name: list[0].name, why: 'used most' };
}
export const branchFar = (db, m, b, loc) => { if (!b || !loc || loc.la == null) return 0; const p = branchLoc(db, m, b); if (!p) return 0; const d = _dk(loc, p); return d > 2 ? d : 0; };
const setInfo = (d, m, fn) => { const all = (d.settings.merchantInfo = d.settings.merchantInfo || {}); const o = (all[m] = all[m] || { branches: {} }); o.branches = o.branches || {}; fn(o); };
async function placeFields(cur) {
  return `${textField({ label: 'Place (Optional)', name: 'place', value: cur.place || '', placeholder: 'e.g. Tsukagoshi, Saiwai Ward, Kawasaki, Kanagawa' })}
    <div class="btnrow left">${button({ label: 'Use Where I Am Now', kind: 'ghost', size: 'sm', attr: { 'data-here': true } })}<small class="muted" data-pt>${cur.loc ? `Saved location: ${ptTxt(cur.loc)}` : 'No point saved.'}</small></div>`;
}
function openBranch(m, b) {
  const db = get(), cur = (infoOf(db, m).branches || {})[b] || {}, n = db.txs.filter((t) => !t.deleted && t.branch === b && t.merchant && norm(t.merchant) === norm(m)).length;
  let loc = cur.loc || null;
  placeFields({ place: cur.place, loc }).then((pf) => {
    const s = sheet(`<form novalidate>${textField({ label: 'Branch Name', name: 'b', value: b })}${pf}
      <p class="hint">${n} ${n === 1 ? 'entry' : 'entries'} at this branch of ${esc(m)}. Renaming changes them all.</p>
      <div class="btnrow">${button({ label: 'Remove Branch', kind: 'danger-ghost', attr: { 'data-rm': true } })}${button({ label: 'Save', kind: 'primary', submit: true })}</div></form>`, { title: `${m}: ${b}` });
    const q = s.el.querySelector('form');
    q.querySelector('[data-here]').onclick = async () => { const { hereWhy } = await import('./loc.js'); const r = await hereWhy(); if (r.p) { loc = r.p; q.querySelector('[data-pt]').textContent = `Saved location: ${ptTxt(r.p)}`; } else toast('Could not get your location. Type the place instead.'); };
    q.querySelector('[data-rm]').onclick = () => { s.dispose(); removeBranch(m, b); };
    q.onsubmit = (e) => { e.preventDefault(); const nb = clean(q.b.value); if (!nb) return; s.dispose();
      commit((d) => { for (const t of d.txs) if (!t.deleted && t.branch === b && t.merchant && norm(t.merchant) === norm(m)) { t.branch = nb; stamp(t); }
        setInfo(d, m, (o) => { delete o.branches[b]; o.branches[nb] = { place: clean(q.place.value), ...(loc ? { loc } : {}) }; }); }); toast('Saved.'); };
  });
}
// take a merchant out of your list (and off its entries, which stay); asks first and can be undone
export async function removeMerchant(name) {
  const db = get(), n = count(db, name);
  if (!(await confirmDialog(n ? `Take “${name}” off ${n} ${n === 1 ? 'entry' : 'entries'} and remove it from the list? The entries stay, only the merchant is cleared.` : `Delete “${name}” from your list?`, n ? 'Remove' : 'Delete', true))) return false;
  const ids = db.txs.filter((t) => !t.deleted && t.merchant && norm(t.merchant) === norm(name)).map((t) => t.id), keep = (db.settings.merchants || []).slice(), had = new Map(db.txs.filter((t) => ids.includes(t.id)).map((t) => [t.id, t.branch]));
  commit((d) => { for (const t of d.txs) if (ids.includes(t.id)) { delete t.merchant; delete t.branch; stamp(t); } d.settings.merchants = (d.settings.merchants || []).filter((x) => norm(x) !== norm(name)); });
  toast('Removed.', { ms: 6000, undo: () => commit((d) => { for (const t of d.txs) if (had.has(t.id)) { t.merchant = name; if (had.get(t.id)) t.branch = had.get(t.id); stamp(t); } d.settings.merchants = keep; }) });
  return true;
}
export async function removeBranch(m, b) {
  const db = get(), mine = (t) => !t.deleted && t.branch === b && t.merchant && norm(t.merchant) === norm(m), ids = db.txs.filter(mine).map((t) => t.id), n = ids.length, saved = (infoOf(db, m).branches || {})[b];
  if (!(await confirmDialog(n ? `Remove the branch “${b}” from ${n} ${n === 1 ? 'entry' : 'entries'}? The entries stay with ${m}.` : `Delete the branch “${b}”?`, n ? 'Remove' : 'Delete', true))) return false;
  commit((d) => { for (const t of d.txs) if (ids.includes(t.id)) { delete t.branch; stamp(t); } setInfo(d, m, (o) => { delete o.branches[b]; }); });
  toast('Branch removed.', { ms: 6000, undo: () => commit((d) => { for (const t of d.txs) if (ids.includes(t.id)) { t.branch = b; stamp(t); } if (saved) setInfo(d, m, (o) => { o.branches[b] = saved; }); }) });
  return true;
}
ACT['mer-branch'] = (el) => openBranch(el.dataset.m, el.dataset.b);
ACT['mer-edit'] = (el) => {
  const db = get(), name = el.dataset.m, n = count(db, name), info = infoOf(db, name), bl = branchesOf(db, name); let loc = info.loc || null;
  placeFields({ place: info.place, loc }).then((pf) => {
  const s = sheet(`<form novalidate>${textField({ label: 'Merchant Name', name: 'm', value: name, attr: { 'autocapitalize': 'words', 'autofocus': true } })}
    <div class="field"><span>Picture</span>${button({ html: `<i class="badge sm"${bgStyle(groupColor(name))}>${merchPic(db, name)}</i><span>${info.icon ? (isImg(info.icon) ? 'Your own image' : 'Chosen picture') : 'Automatic'} · tap to change</span>`, kind: 'plain', cls: 'picbtn', id: 'mer-pic', aria: 'Choose a picture for this merchant' })}</div>
    ${textField({ label: 'Branch (Optional)', name: 'br', placeholder: 'e.g. Tsukagoshi', attr: { 'autocapitalize': 'words' } })}
    <p class="hint">${n ? `Renaming changes it on ${n} ${n === 1 ? 'entry' : 'entries'}. If the new name is already in your list, the two are joined.` : 'Not used on any entry yet.'} For a name like “Life Tsukagoshi”, type <b>Life</b> as the merchant and <b>Tsukagoshi</b> as the branch: all ${n || ''} entries keep their link and get the branch.</p>
    ${pf}
    ${bl.length ? `<h3>Branches</h3><div class="rows plain">${bl.map((b) => `${button({ html: `<span class="rmain"><strong>${esc(b.name)}</strong><small>${b.n} ${b.n === 1 ? 'entry' : 'entries'}${((infoOf(db, name).branches || {})[b.name] || {}).place ? ' · ' + esc(infoOf(db, name).branches[b.name].place) : ''}</small></span>`, kind: 'plain', cls: 'row cur', act: 'mer-branch', attr: { 'data-m': name, 'data-b': b.name } })}`).join('')}</div>` : ''}
    <div class="btnrow left">${button({ label: 'Add a Branch', kind: 'ghost', size: 'sm', attr: { 'data-addbr': true } })}</div>
    <div class="btnrow">${button({ label: n ? 'Remove from entries' : 'Delete', kind: 'danger-ghost', attr: { 'data-rm': true } })}${button({ label: 'Save', kind: 'primary', submit: true })}</div></form>`, { title: name });
  const q = s.el.querySelector('form'); let ico = info.icon || '';
  q.querySelector('#mer-pic').onclick = async () => { const { openIconLibrary } = await import('./entry.js'); openIconLibrary(ico, (v) => { ico = v; q.querySelector('#mer-pic').innerHTML = `<i class="badge sm"${bgStyle(groupColor(name))}>${picHtml(ico, guessMerchIcon(q.m.value || name))}</i><span>${ico ? (isImg(ico) ? 'Your own image' : 'Chosen picture') : 'Automatic'} · tap to change</span>`; }, { own: true, title: 'Merchant Pictures', hint: 'Pick a picture for this merchant. It shows in the merchant list and pickers.', auto: 'Automatic (from the merchant name)' }); };
  q.querySelector('[data-here]').onclick = async () => { const { hereWhy } = await import('./loc.js'); const r = await hereWhy(); if (r.p) { loc = r.p; q.querySelector('[data-pt]').textContent = `Saved location: ${ptTxt(r.p)}`; } else toast('Could not get your location. Type the place instead.'); };
  q.querySelector('[data-addbr]').onclick = async () => { const v = clean((await promptDialog('New branch', '', { okLabel: 'Add', hint: `A place of ${name}, for example Kawasaki Station.` })) || ''); if (!v) return; s.dispose(); commit((d) => setInfo(d, name, (o) => { o.branches[v] = o.branches[v] || {}; })); toast('Branch added.'); };
  q.querySelector('[data-rm]').onclick = () => { s.dispose(); removeMerchant(name); };
  q.onsubmit = async (e) => {
    e.preventDefault(); const raw = clean(q.m.value), br = clean(q.br.value), place = clean(q.place.value);
    if (!raw) return;
    const other = merchantList(db).find((m) => norm(m.name) === norm(raw) && norm(m.name) !== norm(name));
    const to = other ? other.name : (norm(raw) === norm(name) ? raw : canonMerchant(db, raw));
    s.dispose();
    if (other && !(await confirmDialog(`“${other.name}” is already in your list. Join “${name}” into it?`, 'Join them'))) return;
    const ids = db.txs.filter((t) => !t.deleted && t.merchant && norm(t.merchant) === norm(name)).map((t) => t.id), keep = (db.settings.merchants || []).slice(), keepInfo = JSON.stringify(db.settings.merchantInfo || null);
    commit((d) => {
      for (const t of d.txs) if (ids.includes(t.id)) { t.merchant = to; if (br) t.branch = br; stamp(t); }
      const had = (d.settings.merchants || []).some((x) => norm(x) === norm(name)); let l = (d.settings.merchants || []).filter((x) => norm(x) !== norm(name));
      if (had && !l.some((x) => norm(x) === norm(to))) l.push(to); if (l.length) d.settings.merchants = l; else delete d.settings.merchants;
      // the place information moves with the name; a typed branch gets the place, otherwise the merchant does
      const all = (d.settings.merchantInfo = d.settings.merchantInfo || {}), old = all[name];
      if (to !== name && old) { const dst = (all[to] = all[to] || { branches: {} }); dst.branches = { ...(old.branches || {}), ...(dst.branches || {}) }; if (old.place && !dst.place) dst.place = old.place; if (old.loc && !dst.loc) dst.loc = old.loc; if (old.icon && !dst.icon) dst.icon = old.icon; delete all[name]; }
      setInfo(d, to, (o) => { if (ico) o.icon = ico; else if (name === to || !o.icon) delete o.icon; if (br) { o.branches[br] = { ...(o.branches[br] || {}), ...(place ? { place } : {}), ...(loc ? { loc } : {}) }; } else { if (place) o.place = place; if (loc) o.loc = loc; } });
    });
    toast(br ? `${to}, branch ${br}.` : `Saved ${to}.`, { ms: 6000, undo: () => commit((d) => { for (const t of d.txs) if (ids.includes(t.id)) { t.merchant = name; if (br) delete t.branch; stamp(t); } if (keep.length) d.settings.merchants = keep; else delete d.settings.merchants; d.settings.merchantInfo = JSON.parse(keepInfo); if (!d.settings.merchantInfo) delete d.settings.merchantInfo; }) });
  };
  });
};
export { redraw };
