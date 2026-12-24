/* The one enlarged pie. Every pie in the app opens here: the chart stays in its own area, and the chosen portion's details sit below it (phone) or beside it (wide screens). */
import { button } from './components.js';
import { ACT, sheet, esc } from './ui.js';
import { bgStyle } from './dyn.js';
import { pieLabels } from './screens.js';
import { money, compact } from './core.js';

/* each page puts a builder here for the pie it has drawn: () => config for openPie */
export const PIES = {};
ACT['pie-open'] = (el) => { const build = PIES[el.dataset.v]; if (build) openPie(build(), el.dataset.k); };
document.addEventListener('keydown', (e) => {
  if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches || !e.target.matches('svg[data-act="pie-open"]')) return;
  e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});

const R = 52, C = 2 * Math.PI * R, WIDTH = 26, PICKED = 34;

/* cfg: { title, modes, mode, build(mode) } or the view itself:
   { slices: [{ key, label, v, color }], den (the full circle), base (what 100% means), center: [value, caption], detail(slice) → html, note, pct(v) → text } */
export function openPie(cfg, pick = '') {
  let mode = cfg.mode, sel = pick || '';
  const s = sheet('', { title: cfg.title, wide: true, cls: 'pieview' });
  const draw = () => {
    const view = cfg.build ? cfg.build(mode) : cfg, { slices, den, center } = view;
    const fm = view.money || money;
    const pct = view.pct || ((v) => `${view.base ? Math.round((v / view.base) * 100) : 0}%`);
    let acc = 0;
    const arcs = slices.map((x) => { const len = den ? (x.v / den) * C : 0, d = Math.max(0, len - 1.2);
      const el = `<circle class="slice" data-pk="${esc(x.key)}" cx="70" cy="70" r="${R}" fill="none" stroke="${x.color}" stroke-width="${WIDTH}" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 70 70)"></circle>`; acc += len; return el; }).join('');
    const labels = pieLabels(slices.map((x) => (den ? x.v / den : 0)), { hw: PICKED / 2 }, slices.map((x) => `data-pk="${esc(x.key)}"`));
    const modes = cfg.modes ? `<div class="segm" role="group" aria-label="Group by">${cfg.modes.map(([v, l]) => button({ label: l, kind: 'plain', cls: mode === v ? 'on' : '', pressed: mode === v, attr: { 'data-md': v } })).join('')}</div>` : '';
    s.el.innerHTML = slices.length ? `${modes}<div class="pvbox">
      <svg class="donut lg" viewBox="-46 -16 232 172" role="img" aria-label="${esc(cfg.title)}">${arcs}${labels}<text x="70" y="68" text-anchor="middle" class="dl"></text><text x="70" y="86" text-anchor="middle" class="dv"></text></svg>
      <div class="pvside"><div class="pvdetail" aria-live="polite"></div>
        <ul class="pielegend big">${slices.map((x) => `<li>${button({ kind: 'plain', attr: { 'data-pk': x.key }, html: `<i class="dot2"${bgStyle(x.color)}></i><span class="pl">${esc(x.label)}</span><b class="pp">${pct(x.v)}</b><small>${fm(x.v)}</small>` })}</li>`).join('')}</ul>
        ${view.note ? `<p class="hint">${esc(view.note)}</p>` : ''}</div></div>` : `${modes}<p class="empty">Nothing to show yet.</p>`;
    s.el.querySelectorAll('[data-md]').forEach((b) => { b.onclick = () => { mode = b.dataset.md; sel = ''; draw(); }; });
    if (!slices.length) return;
    const mark = () => {
      const cur = slices.find((x) => x.key === sel);
      s.el.querySelectorAll('.slice').forEach((c) => { const on = !!cur && c.dataset.pk === sel; c.classList.toggle('picked', on); c.classList.toggle('dim', !!cur && !on); c.setAttribute('stroke-width', on ? PICKED : WIDTH); });
      s.el.querySelectorAll('.pielegend button').forEach((b) => { const on = b.dataset.pk === sel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      s.el.querySelector('svg .dv').textContent = cur ? compact(cur.v * (view.k || 1), view.cur || '') : center[0];
      s.el.querySelector('svg .dl').textContent = cur ? pct(cur.v) : center[1];
      s.el.querySelector('.pvdetail').innerHTML = cur
        ? `<h3 class="pvhead"><i class="dot2"${bgStyle(cur.color)}></i><span>${esc(cur.label)}</span></h3><p class="pvsum"><b class="big">${fm(cur.v)}</b> <span class="muted">${pct(cur.v)}${view.of ? ` ${esc(view.of)}` : ''}</span></p>${view.detail(cur)}`
        : '<p class="hint tap">Tap a slice, a percentage or a name to see what is inside it.</p>';
    };
    s.el.querySelectorAll('[data-pk]').forEach((b) => { b.addEventListener('click', () => { sel = sel === b.dataset.pk ? '' : b.dataset.pk; mark(); if (sel) s.el.querySelector('.pvside').scrollTop = 0; }); });
    mark();
  };
  s.el.addEventListener('click', (e) => { const act = e.target.closest('[data-act]'); if (act && act.dataset.act !== 'grp') s.close(); });   // an action that changes the page: this view goes first
  draw();
}
