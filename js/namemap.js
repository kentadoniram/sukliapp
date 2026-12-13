// Settings > Name Map. Shows how Sukli links the names you have used, so it can guess the category of a new entry,
// and lets you fix a wrong link on the spot (Same, Related, Different).
//   - four counts at the top, the one name in focus drawn with its closest links
//   - "Try a name": what category a new name would get, and why
//   - the links of the name in focus, each with its strength and a way to decide it
//   - groups of names that count as one thing, with a warning when a group mixes categories
import { get } from './core.js';
import { esc, ACT, sheet } from './ui.js';
import { button, statTiles, listRow, sectionBlock, textField } from './components.js';
import { buildGraph, clusters, neighbourhood, matches, explain, edgeText } from './simgraph.js';
import { similarPairs } from './merchants.js';
import { compareCard } from './compare.js';

const COL = { you: 'var(--ok)', chain: 'var(--accent)', text: 'var(--muted)', related: 'var(--warn)', reverse: 'var(--warn)' };
const short = (s, n = 16) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// the categories a set of names was filed under: [[name, count], ...] biggest first
function catMix(g, db, keys) {
  const cn = new Map((db.categories || []).map((c) => [c.id, c.name])), tot = new Map();
  for (const k of keys) for (const [id, n] of g.nodes.get(k).cats) { const nm = cn.get(id) || 'No category'; tot.set(nm, (tot.get(nm) || 0) + n); }
  const list = [...tot.entries()].sort((a, b) => b[1] - a[1]), sum = list.reduce((s, x) => s + x[1], 0);
  return { list, sum, mixed: list.length > 1 && list[0][1] / sum < 0.8 };
}

// The map: the name in focus in the middle, its closest links around it. Lines run from rim to rim (never through a name), thicker and
// stronger in colour the closer the link is. Names sit outside the circles, on the side away from the centre, so nothing is drawn over them.
function mapSvg(g, key) {
  const nb = neighbourhood(g, key), W = 420, H = 340, cx = W / 2, cy = H / 2, R = 94, mid = g.nodes.get(key), others = nb.keys.filter((k) => k !== key);
  const rad = (k) => (k === key ? 17 : 8 + Math.min(6, Math.sqrt(g.nodes.get(k).n) * 1.5)), pos = new Map([[key, [cx, cy, -90]]]);
  others.forEach((k, i) => { const deg = (i / Math.max(1, others.length)) * 360 - 90, a = (deg * Math.PI) / 180; pos.set(k, [cx + R * Math.cos(a), cy + R * Math.sin(a), deg]); });
  const showW = others.length <= 8;
  const lines = nb.edges.map((e) => {
    const [x1, y1] = pos.get(e.a), [x2, y2] = pos.get(e.b), len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len, r1 = rad(e.a) + 2, r2 = rad(e.b) + 2;
    const ax = x1 + ux * r1, ay = y1 + uy * r1, bx = x2 - ux * r2, by = y2 - uy * r2, t = e.a === key ? 0.55 : 0.5, lx = ax + (bx - ax) * t, ly = ay + (by - ay) * t;
    return `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" class="mapl ${e.type}" stroke-width="${(1.5 + e.w * 3.5).toFixed(1)}"/>${showW ? `<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" class="mapw">${Math.round(e.w * 100)}</text>` : ''}`;
  }).join('');
  const dots = nb.keys.map((k) => {
    const [x, y, deg] = pos.get(k), n = g.nodes.get(k), r = rad(k), diff = k !== key && n.cat && mid.cat && n.cat !== mid.cat, a = (deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
    const lx = k === key ? x : x + (r + 6) * c, ly = k === key ? y + r + 14 : y + (r + 6) * sn + (sn > 0.5 ? 9 : sn < -0.5 ? -4 : 3), an = k === key || Math.abs(c) <= 0.35 ? 'middle' : c > 0 ? 'start' : 'end';
    return `<g data-act="nm-focus" data-k="${esc(k)}" role="button" tabindex="0" aria-label="Show ${esc(n.name)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" class="mapc${k === key ? ' on' : ''}${diff ? ' diff' : ''}"/>
      <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${an}" class="mapt${k === key ? ' c' : ''}">${esc(short(n.name, k === key ? 22 : 13))}<tspan class="mapn"> ${n.n}×</tspan></text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="namemap" role="img" aria-label="Names connected to ${esc(mid.name)}">${lines}${dots}</svg>
    <p class="legend"><i class="k you"></i>you said same <i class="k chain"></i>same chain <i class="k text"></i>similar spelling <i class="k rel"></i>related</p>
    <p class="hint">Numbers on the lines are the link strength (%). A name with an amber ring is usually filed under a different category from the one in the middle. Tap any name to move the map.</p>`;
}

let api = null, cur = '';
export function mapSheet(key, q = '', note = '') {
  const db = get(), g = buildGraph(db), cl = clusters(g, 0.6);
  const hub = [...g.nodes.keys()].sort((x, y) => (g.adj.get(y).length - g.adj.get(x).length) || (g.nodes.get(y).n - g.nodes.get(x).n))[0];   // with no choice yet, start at the name with the most links
  const start = key && g.nodes.has(key) ? key : hub; cur = start || '';
  const put = (html) => { if (api && document.body.contains(api.root)) api.el.innerHTML = html; else api = sheet(html, { title: 'Name Map', onClose: () => { api = null; } }); };
  if (!start) { put('<p class="empty">No names yet. Add a few entries and Sukli will start linking the ones that look alike.</p>'); return; }
  const mid = g.nodes.get(start), hit = q ? matches(g, q, 4) : [];
  const mixed = cl.filter((c) => catMix(g, db, c).mixed).length, review = similarPairs(db).length;
  const tiles = statTiles([
    { label: 'Names', value: g.nodes.size, sub: 'in use' },
    { label: 'Groups', value: cl.length, sub: 'linked names' },
    { label: 'Mixed groups', value: mixed, sub: 'check these', tone: mixed ? 'warn' : '' },
    { label: 'To review', value: review, sub: 'similar pairs', tone: review ? 'warn' : '' },
  ]);
  const tryName = `${textField({ label: 'Try a name', id: 'nmq', value: q, placeholder: 'e.g. Mang Inasal Antipolo', hint: 'See which category Sukli would give a new name, and why.' })}
    ${q ? (hit.length ? `<div class="nmcard"><span>Would be filed as <b>${esc(hit[0].cat || 'no category yet')}</b> · ${Math.round(hit[0].score * 100)}% sure<br><small class="muted">${esc(explain(hit[0]))}</small></span>
        <div class="btnrow left">${button({ label: `Compare with ${short(hit[0].name, 24)}`, kind: 'ghost', size: 'sm', act: 'nm-cmp', attr: { 'data-a': q, 'data-b': hit[0].name } })}${button({ label: 'Show on map', kind: 'ghost', size: 'sm', act: 'nm-focus', attr: { 'data-k': hit[0].key } })}</div>
        ${hit.slice(1).map((m) => `<small class="muted">${esc(m.name)} ${Math.round(m.score * 100)}%${m.cat ? ` · ${esc(m.cat)}` : ''}</small>`).join('<br>')}</div>`
      : '<div class="nmcard"><span>Nothing similar yet, so it would stay without a category until you file it once.</span></div>') : ''}
    <div id="nmcmp"></div>`;
  const links = [...(g.adj.get(start) || [])].sort((a, b) => b.w - a.w).map((x) => {
    const n = g.nodes.get(x.to);
    return listRow({
      title: esc(n.name), aside: `<b>${Math.round(x.w * 100)}%</b>`,
      lines: [`${n.n}× · ${n.cat ? 'usually ' + esc(n.cat) : 'no category'} · ${esc(edgeText(x).replace(/^\d+% /, ''))}`, `<div class="track"><div class="fill" style="width:${Math.round(x.w * 100)}%;background:${COL[x.type]}"></div></div>`],
      actions: `${button({ label: 'Decide', kind: 'ghost', size: 'sm', act: 'nm-pick', attr: { 'data-a': mid.name, 'data-b': n.name } })}${button({ label: 'Centre', kind: 'ghost', size: 'sm', act: 'nm-focus', attr: { 'data-k': x.to } })}`,
    });
  }).join('');
  const mix = catMix(g, db, [start]);
  const groups = cl.slice(0, 10).map((c) => {
    const m = catMix(g, db, c), tot = c.reduce((s, k) => s + g.nodes.get(k).n, 0);
    return listRow({
      title: `${c.slice(0, 4).map((k) => esc(g.nodes.get(k).name)).join(' · ')}${c.length > 4 ? ` +${c.length - 4}` : ''}`,
      aside: m.mixed ? '<span class="pill warn">Mixed</span>' : '',
      lines: [`${c.length} names · ${tot} entries · ${m.list.slice(0, 3).map(([nm, n]) => `${esc(nm)} ${n}`).join(' · ')}`],
      tone: m.mixed ? 'bad' : '',
      actions: button({ label: 'Show on map', kind: 'ghost', size: 'sm', act: 'nm-focus', attr: { 'data-k': c[0] } }),
    });
  }).join('');
  put(`<p class="hint">Sukli links names that mean the same thing, so a new entry gets the category you usually use. Fix a wrong link here.</p>
    ${note ? `<p class="hint nmnote">✓ ${esc(note)}</p>` : ''}${tiles}${tryName}
    ${sectionBlock({ title: mid.name, aside: `<small class="muted">${mid.n} ${mid.n === 1 ? "entry" : "entries"}${mix.list[0] ? ` · usually ${esc(mix.list[0][0])}` : ''}</small>`, body: mapSvg(g, start) })}
    ${sectionBlock({ title: `Links of ${mid.name}`, body: `<div id="nmcmp2"></div>${links || '<p class="empty">No links yet. Nothing else looks like this name.</p>'}` })}
    ${cl.length ? sectionBlock({ title: 'Groups', aside: review ? button({ label: `Review ${review}`, kind: 'ghost', size: 'sm', act: 'nm-review' }) : '', body: groups }) : ''}`);
  const inp = document.getElementById('nmq');
  if (inp) { inp.addEventListener('change', () => mapSheet(start, inp.value.trim())); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); mapSheet(start, inp.value.trim()); } }); }
}

ACT['nm-map'] = () => mapSheet('', '');
ACT['nm-focus'] = (el) => mapSheet(el.dataset.k);
const show = (el, a, b, slot) => { const box = document.getElementById(slot); if (!box) return; box.innerHTML = compareCard(get(), a, b); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
ACT['nm-cmp'] = (el) => show(el, el.dataset.a, el.dataset.b, 'nmcmp');
ACT['nm-pick'] = (el) => show(el, el.dataset.a, el.dataset.b, 'nmcmp2');
// a decision made inside the map redraws it, so the groups and counts are right
window.addEventListener('nm-changed', (e) => { if (api && document.body.contains(api.root)) { mapSheet(cur, '', (e.detail && e.detail.note) || 'Saved.'); } });
