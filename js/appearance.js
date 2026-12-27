// Look and feel: accent colour, light/dark, text size, and how "hide amounts" hides (dots or blur).
// Per device (localStorage), applied before the first paint so nothing flashes.
import { priv } from './core.js';
import { ACCENTS, THEME_COLOR } from './palette.js';

const KEY = 'sukli-look';
export { ACCENTS };

export const SIZES = [['xs', 'Extra small', 0.8], ['s', 'Small', 0.9], ['m', 'Medium', 1], ['l', 'Large', 1.12], ['xl', 'Extra large', 1.25]];
let simpleNow = false;
// "Match the mode": calm teal in Simple, blue in Advanced (a colour you pick yourself always wins)
export const setLookMode = (simple) => { if (simple !== simpleNow) { simpleNow = simple; applyLook(); } };
const DEFAULT = { accent: 'auto', theme: 'auto', size: 's', pcase: 'upper', design: 'theme1', font: 'auto', bg: 'auto', card: 'auto', radius: 'auto', density: 'auto', btn: 'auto', nav: 'auto', bars: 'auto', lead: 'auto', dsel2: 'seg', logo: 'initials', icons: 'duotone' };
export const FONTS = [['auto', 'Automatic'], ['rounded', 'Rounded'], ['standard', 'Standard'], ['system', 'System'], ['serif', 'Serif'], ['humanist', 'Humanist'], ['mono', 'Mono']];
// Design Studio choices (Style Guide): each is one data attribute on <html>; 'auto' removes it so the app looks as it always did
export const STUDIO = { bg: ['warm', 'cool', 'black'], card: ['flat', 'outline', 'lifted', 'tinted'], radius: ['sharp', 'round'], density: ['compact', 'roomy'], btn: ['pill', 'square', 'soft'], nav: ['icons', 'pill'], bars: ['square', 'slim', 'accent'], lead: ['tight', 'airy'] };
export const DESIGNS = [['theme1', 'Theme 1'], ['legacy', 'Legacy Theme']];

const SIMPLE_TEXT = 1.18;
export function look() {
  try { return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) || '{}')) }; } catch { return { ...DEFAULT }; }
}
export function setLook(patch) {
  const v = { ...look(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* blocked */ }
  applyLook();
  return v;
}
export function applyLook() {
  const v = look(), root = document.documentElement;
  const dark = v.theme === 'dark' || (v.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (v.theme === 'auto') root.removeAttribute('data-theme'); else root.dataset.theme = v.theme;
  const key = v.accent === 'auto' ? (simpleNow ? 'teal' : 'blue') : v.accent, a = (ACCENTS[key] || ACCENTS.blue)[dark ? 'd' : 'l'];
  root.style.setProperty('--line', a[0]); root.style.setProperty('--tint', a[1]); root.style.setProperty('--line-ink', a[2]);
  root.dataset.design = v.design === 'legacy' ? 'legacy' : 'theme1';
  root.dataset.font = ['system', 'serif', 'humanist', 'mono'].includes(v.font) ? v.font : v.font === 'standard' || (v.font !== 'rounded' && v.design === 'legacy') ? 'standard' : 'rounded';
  for (const [k, ok] of Object.entries(STUDIO)) { if (ok.includes(v[k])) root.dataset[k === 'card' ? 'cardlook' : k] = v[k]; else delete root.dataset[k === 'card' ? 'cardlook' : k]; }   // Automatic: rounded in Theme 1, the old font in Legacy Theme
  root.dataset.icstyle = ['solid', 'duotone', 'gradient', 'sticker', 'clay', 'glass', 'ring'].includes(v.icons) ? v.icons : 'duotone';
  root.dataset.pcase = ['upper', 'title', 'lower'].includes(v.pcase) ? v.pcase : 'upper';
  const sz = SIZES.find((s) => s[0] === v.size) || SIZES[1];
  root.style.setProperty('--fs', String(+(sz[2] * (simpleNow ? SIMPLE_TEXT : 1)).toFixed(3)));   // Simple mode reads larger, on top of the chosen text size
  const mt = document.querySelector('meta[name="theme-color"]');
  if (mt) mt.setAttribute('content', dark ? THEME_COLOR.dark : v.design === 'legacy' ? THEME_COLOR.legacy : THEME_COLOR.light);
}
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (look().theme === 'auto') applyLook(); }); } catch { /* old browser */ }

// ---- hide amounts ----
// dots: fmt() prints ₱••••• ; blur: fmt() prints the real number between invisible markers and this file blurs what sits between them.
const B = '⁣';
export function applyHide() {
  document.body.classList.toggle('hide-amts', priv.on);
  document.body.classList.toggle('hide-blur', priv.on && priv.style === 'blur');
  if (priv.on && priv.style === 'blur') blurAll(document.body);
}
function blurAll(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.includes(B) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) {
    const p = n.parentNode; if (!p) continue;
    const tag = (p.nodeName || '').toLowerCase();
    if (tag === 'title') { p.remove(); continue; }          // native hover tooltips would show the real number
    if (tag === 'option' || tag === 'textarea') { n.nodeValue = n.nodeValue.split(B).join(''); continue; }
    if (p.namespaceURI === 'http://www.w3.org/2000/svg') { p.classList.add('blurred'); n.nodeValue = n.nodeValue.split(B).join(''); continue; }
    const parts = n.nodeValue.split(B), frag = document.createDocumentFragment();
    parts.forEach((t, i) => {
      if (!t) return;
      if (i % 2) { const s = document.createElement('span'); s.className = 'blurred'; s.textContent = t; frag.appendChild(s); } else frag.appendChild(document.createTextNode(t));
    });
    p.replaceChild(frag, n);
  }
}
let obs;
export function initAppearance() {
  applyLook();
  obs = new MutationObserver((muts) => {
    if (!(priv.on && priv.style === 'blur')) return;
    for (const m of muts) for (const n of m.addedNodes) { if (n.nodeType === 1) blurAll(n); else if (n.nodeType === 3 && n.nodeValue.includes(B)) n.parentNode && blurAll(n.parentNode); }
    for (const m of muts) if (m.type === 'characterData' && m.target.nodeValue.includes(B) && m.target.parentNode) blurAll(m.target.parentNode);
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  applyHide();
}
