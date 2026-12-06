// The calculator (v16.88): its own window, opened from the calculator button next to an amount, so it is used for working things out
// and nothing else (no Save buttons around it). "Use this amount" hands the answer back; closing the window changes nothing.
import { sheet, esc, toast } from './ui.js';
import { button } from './components.js';
import { evalExpr, isExpr, tidy } from './calc.js';
import { fmt, HOME, priv } from './core.js';

const KEYS = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '='];
const num = (s) => { const v = evalExpr(String(s || '')); return Number.isFinite(v) ? v : 0; };

export function openCalculator({ value = '', cur = HOME, title = 'Calculator', onUse } = {}) {
  let expr = String(value || '').replace(/,/g, '');
  const s = sheet(`<div class="calcwin"><div id="cw-disp" class="calcdisp" aria-live="polite"></div><div id="cw-keys" class="keypad">${KEYS.map((k) => button({ html: k, kind: 'plain', cls: `${/[÷×−+=]/.test(k) ? 'op' : ''} ${k === '=' ? 'eq' : ''}`, attr: { 'data-v': k, 'aria-label': ({ '⌫': 'Delete', C: 'Clear', '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '+': 'Plus', '=': 'Equals' })[k] || k } })).join('')}</div>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ label: 'Use this amount', kind: 'primary', attr: { 'data-use': true } })}</div></div>`, { title });
  const disp = s.el.querySelector('#cw-disp');
  const draw = () => {
    const ex = isExpr(expr), v = num(expr), work = esc(expr.replace(/\s+/g, '').replace(/([+×÷−*/])/g, ' $1 ').replace(/\s+/g, ' ').trim());
    const res = v > 0 || (!ex && expr) ? (ex ? '= ' : '') + fmt(v, cur, { force: !priv.on }) : expr ? 'keep typing…' : ' ';
    disp.innerHTML = `<span class="calcexpr">${work || '0'}</span><b class="calcval${v > 0 ? '' : ' wait'}">${res}</b>`;
    const e = disp.firstElementChild; e.scrollTop = e.scrollHeight;
  };
  const press = (k) => {
    if (k === 'C') expr = '';
    else if (k === '⌫') expr = expr.slice(0, -1);
    else if (k === '=') { const v = num(expr); if (v > 0) expr = tidy(v); }
    else expr += k;
    draw();
  };
  const use = () => { const v = num(expr); if (!(v > 0)) { toast('Work out an amount first.'); return; } s.close(); if (onUse) onUse(tidy(v)); };
  s.el.addEventListener('click', (e) => { const k = e.target.closest('[data-v]'); if (k) press(k.dataset.v); else if (e.target.closest('[data-use]')) use(); else if (e.target.closest('[data-x]')) s.close(); });
  s.root.addEventListener('keydown', (e) => {   // a real keyboard works too
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const map = { '*': '×', '/': '÷', '-': '−', x: '×', X: '×' };
    if (/^[0-9().+]$/.test(e.key) || map[e.key]) { press(map[e.key] || e.key); e.preventDefault(); }
    else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter') { e.preventDefault(); const eq = isExpr(expr); if (eq) press('='); else use(); }
  });
  draw();
  const first = s.el.querySelector('[data-v="7"]'); if (first) first.focus();
  return s;
}
