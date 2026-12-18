// Error log: what went wrong on this phone, kept only on this phone (never synced, never sent anywhere).
// Kinds: script (an uncaught error), click (a button's handler threw), dead (a tap, card tap or swipe did nothing), number (NaN or Infinity in a total, or shown on screen), slow (a tap took long to respond, or the screen froze), stuck (a transition or animation that never finished).
import { VERSION } from './version.js';
import { MIN_MS } from './time.js';

const KEY = 'sukli-errlog', MAX = 200;
export const KINDS = { script: 'Script error', click: 'Button error', dead: 'Nothing happened', number: 'Bad number', slow: 'Slow response', stuck: 'Stuck animation' };
let list = null, last = null;
const load = () => { if (list) return list; try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(list)) list = []; } catch { list = []; } return list; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked: the log is best effort */ } };

// "(js/invest.js:575)" from an error's stack, so a report names the file and line
export const where = (err) => { const m = String((err && err.stack) || '').match(/\/(js\/[\w.-]+\.js):(\d+)/); return m ? `${m[1]}:${m[2]}` : ''; };

// one line per distinct problem: a repeat only raises its count and time
export function logError(kind, msg, { at = '', info = '' } = {}) {
  msg = String(msg || '').slice(0, 300); if (!msg) return;
  const l = load(), view = String((typeof location !== 'undefined' && location.hash) || '#/').slice(0, 60), key = `${kind}|${msg}|${at}|${view}`;
  const hit = l.find((x) => x.k === key);
  if (hit) { hit.n++; hit.t = Date.now(); } else { l.unshift({ k: key, kind, msg, at, info: String(info).slice(0, 300), view, ver: `${VERSION.major}.${VERSION.change}`, t: Date.now(), n: 1 }); if (l.length > MAX) l.length = MAX; }
  last = Date.now(); save();
}
export const errEntries = () => load().slice();
export const errCount = () => load().length;
export const clearErrors = () => { list = []; save(); };
export const lastErrorAt = () => last;
export function errReport() {
  const head = `Sukli ${VERSION.major}.${VERSION.change}.${VERSION.base} · ${new Date().toISOString()} · ${(typeof navigator !== 'undefined' ? navigator.userAgent : 'node')}`;
  return [head, ...load().map((x) => `[${new Date(x.t).toISOString()}] ${KINDS[x.kind] || x.kind}${x.n > 1 ? ` ×${x.n}` : ''} · ${x.view} · ${x.msg}${x.at ? ` (${x.at})` : ''}${x.info ? ` · ${x.info}` : ''}`)].join('\n');
}

// ---- a number that is not a number: called from the money formatter ----
export const badNumber = (n, cur) => { if (typeof n === 'number' && !Number.isFinite(n)) logError('number', `${n} was shown as ${cur || 'an amount'}`, { at: where(new Error()) }); };

// ---- text on screen that gives a computation away: NaN, Infinity, undefined, [object Object] ----
const BAD = /\bNaN\b|\bInfinity\b|\bundefined\b|\[object Object\]/;
export function scanScreen(root = document.getElementById('view')) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.nodeValue; if (!BAD.test(t) || (n.parentElement && n.parentElement.closest('#errlog-set'))) continue;
    const i = t.search(BAD); logError('number', `"${t.slice(Math.max(0, i - 25), i + 30).replace(/\s+/g, ' ').trim()}" is on screen`);
  }
}
let scanTimer;
const BROWSER = typeof MutationObserver === 'function' && typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.addEventListener === 'function';   // the node tests import core.js, which imports this
if (BROWSER) window.addEventListener('sukli-render', () => { clearTimeout(scanTimer); scanTimer = setTimeout(() => scanScreen(), 700); });

// ---- a tap that did nothing: no page change, no window, no message, no change of any kind within a moment ----
export const noHandler = new Set();   // actions that were tapped while nothing was registered for them
let changes = 0;
// the tab bar's own style and the icon badges are repainted all the time, so they never count as a response
let watch = null, prevWatch = null;   // the tapped button (and the one tapped before it): the press-feedback class flicker is not a response
if (BROWSER) new MutationObserver((ms) => { for (const m of ms) if (!(m.type === 'attributes' && (((m.target === watch || m.target === prevWatch) && m.attributeName === 'class') || m.target.id === 'tabs' || (m.target.classList && m.target.classList.contains('badge'))))) changes++; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
const EXEMPT = 'a[download], a[href^="http"], a[target], label, input, select, textarea, [data-noresp], [disabled], [aria-disabled="true"]';
const name = (el) => { const t = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40); return `${el.tagName.toLowerCase()}${el.dataset && el.dataset.act ? `[data-act=${el.dataset.act}]` : ''}${t ? ` "${t}"` : ''}`; };
// the thing that was tapped: a button, or a card / row (anything the phone shows as tappable)
const tappable = (t) => {
  let el = t.closest && t.closest('button, [data-act], [role=button], a[href]');
  if (el) return el;
  for (let n = t, i = 0; n && n.nodeType === 1 && n !== document.body && i < 6; n = n.parentElement, i++) if (getComputedStyle(n).cursor === 'pointer') return n;
  return null;
};
const idle = (fn, ms) => setTimeout(fn, ms);
if (BROWSER) document.addEventListener('click', (e) => {
  const el = tappable(e.target); if (!el || el.matches(EXEMPT)) return;
  const before = changes, hash = location.hash, h = history.length, look = `${el.getAttribute('aria-pressed')}|${el.getAttribute('aria-expanded')}`; prevWatch = watch; watch = el;
  const t0 = performance.now();
  requestAnimationFrame(() => requestAnimationFrame(() => { const d = performance.now() - t0, b = d > 1500 ? 1500 : d > 800 ? 800 : d > 400 ? 400 : 0; if (b) logError('slow', `${name(el)} took over ${b} ms to respond`); }));
  idle(() => {
    if (changes !== before || look !== `${el.getAttribute('aria-pressed')}|${el.getAttribute('aria-expanded')}` || location.hash !== hash || history.length !== h || !el.isConnected || document.hidden) return;
    logError('dead', `${name(el)} did nothing when tapped`, { info: el.dataset && noHandler.has(el.dataset.act) ? 'no handler is registered for this action' : '' });
  }, 900);
}, true);

// ---- a swipe that did nothing (a sideways drag that is not just scrolling a list) ----
let sw = null;
const scrollsX = (n) => { for (; n && n.nodeType === 1; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; return false; };
if (BROWSER) {
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; sw = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: performance.now(), el: e.target } : null; }, { passive: true, capture: true });
  document.addEventListener('touchend', (e) => {
    const s = sw; sw = null; if (!s) return; const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || performance.now() - s.at > 900 || scrollsX(s.el)) return;
    const before = changes, hash = location.hash;
    idle(() => { if (changes === before && location.hash === hash && !document.hidden) logError('dead', `Swipe ${dx < 0 ? 'left' : 'right'} did nothing`, { info: name(s.el.closest ? (s.el.closest('button, [data-act], .card, section, #view') || s.el) : s.el) }); }, 900);
  }, { passive: true, capture: true });
}

// ---- a transition or animation that never finishes (a sheet stuck half open) ----
const live = new Map();
const track = (e) => { const el = e.target; if (!(el instanceof Element)) return; const id = `${e.type.startsWith('anim') ? 'animation' : 'transition'} ${e.propertyName || e.animationName || ''}`; let m = live.get(el); if (!m) live.set(el, m = new Map()); clearTimeout(m.get(id)); m.set(id, setTimeout(() => { m.delete(id); if (el.isConnected && getComputedStyle(el).animationIterationCount !== 'infinite') logError('stuck', `${name(el)}: ${id} did not finish`); }, 4000)); };
const done = (e) => { const m = live.get(e.target); if (!m) return; const id = `${e.type.startsWith('anim') ? 'animation' : 'transition'} ${e.propertyName || e.animationName || ''}`; clearTimeout(m.get(id)); m.delete(id); };
if (BROWSER) { for (const t of ['transitionstart', 'animationstart']) document.addEventListener(t, track, true); for (const t of ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']) document.addEventListener(t, done, true); }

// ---- the whole screen freezing ----
if (BROWSER) { try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { const d = e.duration, b = d > 1000 ? 1000 : d > 500 ? 500 : d > 250 ? 250 : 0; if (b) logError('slow', `The screen froze for over ${b} ms`, { info: (e.attribution && e.attribution[0] && e.attribution[0].containerType) || '' }); } }).observe({ type: 'longtask', buffered: false }); } catch { /* not supported on this browser */ } }

// ---- an old log is not worth keeping for ever ----
{ const l = load(), cut = Date.now() - 30 * 24 * 60 * MIN_MS; const keep = l.filter((x) => x.t > cut); if (keep.length !== l.length) { list = keep; save(); } }
