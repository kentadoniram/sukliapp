// Settings > Help > Error Log: the list kept by errlog.js, with copy and clear.
import { errEntries, clearErrors, errReport, KINDS } from './errlog.js';
import { MIN_MS } from './time.js';
import { ACT, toast, esc } from './ui.js';
import { button } from './components.js';

const ago = (t) => { const m = Math.round((Date.now() - t) / MIN_MS); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export function errlogSection() {
  const l = errEntries().sort((a, b) => b.t - a.t), by = Object.keys(KINDS).map((k) => [k, l.filter((x) => x.kind === k).length]).filter((x) => x[1]);
  return `<section id="errlog-set"><h2>Error Log</h2><p class="hint">Kept only on this phone for 30 days. It records script errors, buttons that failed or did nothing when tapped, and numbers that could not be calculated. Copy it and send it when something does not work.</p>
    ${l.length ? `<p class="hint"><b>${l.length} problem${l.length === 1 ? '' : 's'}:</b> ${by.map(([k, n]) => `${esc(KINDS[k])} ${n}`).join(' · ')}. Newest first; the copied report also lists your device and how much data you have.</p>
    <div class="elog">${l.slice(0, 30).map((x) => `<div class="elog-row"><b>${esc(KINDS[x.kind] || x.kind)}${x.n > 1 ? ` ×${x.n}` : ''}</b><span>${esc(x.msg)}${x.max ? ` · worst ${Math.round(x.max)} ms` : ''}</span><small>${esc(x.view)} · v${esc(x.ver)}${x.at ? ` · ${esc(x.at)}` : ''}${x.info ? ` · ${esc(x.info)}` : ''} · ${esc(ago(x.t))}</small>${x.doing ? `<small>Right before: ${esc(x.doing)}</small>` : ''}</div>`).join('')}</div>` : '<p class="hint">Nothing logged. All good.</p>'}
    <div class="btnrow left">${button({ label: 'Copy log', kind: 'ghost', act: 'errlog-copy', disabled: !l.length })}${button({ label: 'Clear', kind: 'ghost', act: 'errlog-clear', disabled: !l.length })}</div></section>`;
}
ACT['errlog-copy'] = async () => { const t = errReport(); try { await navigator.clipboard.writeText(t); toast('Error log copied.'); } catch { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast('Error log copied.'); } catch { toast('Could not copy.'); } a.remove(); } };
ACT['errlog-clear'] = () => { clearErrors(); toast('Error log cleared.'); window.dispatchEvent(new Event('sukli-render')); };
