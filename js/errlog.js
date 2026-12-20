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

// ---- a short trail of what the person just did, so a freeze or a failure can be tied to a tap or a screen ----
const trail = [];   // newest last: { t, what }
export const note = (what) => { trail.push({ t: Date.now(), what }); if (trail.length > 8) trail.shift(); };
function trailText() {
  const now = Date.now(), r = trail.slice(-4).filter((x) => now - x.t < 3000).map((x) => `${x.what} ${((now - x.t) / 1000).toFixed(1)}s ago`);
  return r.join(' → ');
}
let ctxFn = null; export const setErrContext = (fn) => { ctxFn = fn; };   // core.js tells us how much data this phone holds (it cannot be imported from here)
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('hashchange', () => note(`opened ${location.hash || '#/'}`));
  window.addEventListener('sukli-render', () => note('redrew the screen'));
}

// one line per distinct problem: a repeat only raises its count and time
export function logError(kind, msg, { at = '', info = '', ms = 0 } = {}) {
  msg = String(msg || '').slice(0, 300); if (!msg) return;
  const l = load(), view = String((typeof location !== 'undefined' && location.hash) || '#/').slice(0, 60), key = `${kind}|${msg}|${at}|${view}`;
  const hit = l.find((x) => x.k === key);
  const doing = trailText();   // what the person did just before: a tap, a screen opening, a redraw
  if (hit) { hit.n++; hit.t = Date.now(); if (ms) { hit.max = Math.max(hit.max || 0, ms); hit.sum = (hit.sum || 0) + ms; } if (info) hit.info = String(info).slice(0, 300); if (doing) hit.doing = doing; }
  else { l.unshift({ k: key, kind, msg, at, info: String(info).slice(0, 300), view, ver: `${VERSION.major}.${VERSION.change}`, t: Date.now(), t0: Date.now(), n: 1, ...(ms ? { max: ms, sum: ms } : {}), ...(doing ? { doing } : {}) }); if (l.length > MAX) l.length = MAX; }
  last = Date.now(); save();
}
export const errEntries = () => load().slice();
export const errCount = () => load().length;
export const clearErrors = () => { list = []; save(); };
export const lastErrorAt = () => last;
const pad = (n) => String(n).padStart(2, '0');
const clock = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const gist = (ua) => { const a = /Android ([\d.]+)/.exec(ua), i = /OS ([\d_]+) like Mac/.exec(ua), c = /(?:Chrome|CriOS)\/(\d+)/.exec(ua), f = /Version\/([\d.]+).*Safari/.exec(ua); return [a ? `Android ${a[1]}` : i ? `iOS ${i[1].replace(/_/g, '.')}` : 'device', c ? `Chrome ${c[1]}` : f ? `Safari ${f[1]}` : '', /Mobile/.test(ua) ? 'mobile' : ''].filter(Boolean).join(' · '); };
export const deviceFacts = () => {
  if (typeof navigator === 'undefined' || typeof window === 'undefined' || !window.screen) return [];
  const n = navigator, c = n.connection || {}, mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };
  return [`Device: ${gist(n.userAgent)}${n.hardwareConcurrency ? ` · ${n.hardwareConcurrency} cores` : ''}${n.deviceMemory ? ` · ${n.deviceMemory} GB memory` : ''}`,
    `Screen: ${window.screen.width}x${window.screen.height} at ${window.devicePixelRatio || 1}x · ${mq('(prefers-color-scheme: dark)') ? 'dark' : 'light'} theme · ${mq('(display-mode: standalone)') || n.standalone ? 'installed app' : 'browser tab'}`,
    `Network: ${n.onLine === false ? 'offline' : 'online'}${c.effectiveType ? ` · ${c.effectiveType}` : ''}${c.saveData ? ' · data saver' : ''} · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`];
};
export function errReport() {
  const l = load().slice().sort((a, b) => b.t - a.t), by = Object.keys(KINDS).map((k) => [k, l.filter((x) => x.kind === k).reduce((n, x) => n + x.n, 0)]).filter((x) => x[1]);
  let ctx = ''; try { ctx = ctxFn ? ctxFn() : ''; } catch { /* best effort */ }
  const head = [`Sukli ${VERSION.major}.${VERSION.change}.${VERSION.base} · report made ${new Date().toISOString()}`, ...deviceFacts(), ctx ? `Data: ${ctx}` : '', `Log: ${l.length} problem${l.length === 1 ? '' : 's'} (${by.map(([k, n]) => `${KINDS[k]} ${n}`).join(', ') || 'none'})${l.length ? ` · ${day(l[l.length - 1].t0 || l[l.length - 1].t)} to ${day(l[0].t)}` : ''}`].filter(Boolean);
  let d = '';
  const rows = l.map((x) => { const dd = day(x.t), lead = dd !== d ? `${(d = dd)} ` : ''; return `${lead}${clock(x.t)} ${KINDS[x.kind] || x.kind}${x.n > 1 ? ` ×${x.n}` : ''}${x.max ? ` (worst ${Math.round(x.max)} ms${x.n > 1 ? `, avg ${Math.round(x.sum / x.n)} ms` : ''})` : ''} · ${x.view} · ${x.msg}${x.at ? ` (${x.at})` : ''}${x.info ? ` · ${x.info}` : ''}${x.doing ? `\n    right before: ${x.doing}` : ''}`; });
  return [...head, '', ...rows].join('\n');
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
  note(`tapped ${name(el)}`);
  if (/^#\/(styleguide|modelguide)/.test(location.hash)) return;   // those pages show samples of components: a sample is not meant to respond
  const before = changes, hash = location.hash, h = history.length, look = `${el.getAttribute('aria-pressed')}|${el.getAttribute('aria-expanded')}`; prevWatch = watch; watch = el;
  const t0 = performance.now();
  requestAnimationFrame(() => requestAnimationFrame(() => { const d = performance.now() - t0; if (d > 400) logError('slow', `${name(el)} was slow to respond`, { ms: d }); }));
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
if (BROWSER) { try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { const d = e.duration; if (d > 250) logError('slow', 'The screen froze', { ms: d, info: `${Math.round(d)} ms${(e.attribution && e.attribution[0] && e.attribution[0].containerType && e.attribution[0].containerType !== 'window') ? ` in ${e.attribution[0].containerType}` : ''}` }); } }).observe({ type: 'longtask', buffered: false }); } catch { /* not supported on this browser */ } }

// ---- an old log is not worth keeping for ever ----
{ const l = load(), cut = Date.now() - 30 * 24 * 60 * MIN_MS; const keep = l.filter((x) => x.t > cut); if (keep.length !== l.length) { list = keep; save(); } }
