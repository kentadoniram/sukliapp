// "Exchange Rate": one compact viewer (three-way summary) and one converter window, used by New entry, Transfer and Settings.
import { get, HOME, BASE, CUR, rateFor, liveRate, priv } from './core.js';
import { MIN_MS } from './time.js';
import { sheet, esc, toast } from './ui.js';
import { button, textField } from './components.js';
import { isCoin as hasCoin, coinIcon } from './curpicker.js';
import { fetchRates, ratesStatus } from './rates.js';

const num = (v) => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
const sym = (c) => (CUR[c] || { sym: c + ' ' }).sym;
const isCoin = (c) => ((CUR[c] || {}).dec || 2) > 2;
// ¥500.00 JPY: symbol, two decimals (coins keep more), then the code
export const moneyCode = (n, c) => {
  if (priv.on) return `${sym(c)}••••• ${c}`;
  const dec = isCoin(c) ? Math.min((CUR[c] || {}).dec || 6, 6) : 2;
  return `${sym(c)}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Math.min(2, dec), maximumFractionDigits: dec })} ${c}`;
};
export const rateTxt = (x) => !(x > 0) ? '—' : x >= 100 ? x.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(Number(x.toPrecision(3)));
const ledger = (db, c) => (c === BASE ? 1 : rateFor(db, c) || 0);
export const pairRate = (db, from, to) => { const a = ledger(db, from), b = ledger(db, to); return a > 0 && b > 0 ? a / b : 0; };
export const livePair = (db, from, to) => { const a = from === BASE ? 1 : liveRate(db, from), b = to === BASE ? 1 : liveRate(db, to); return a > 0 && b > 0 ? a / b : 0; };
const ago = (ts) => { const m = Math.round((Date.now() - ts) / MIN_MS); return m < 2 ? 'just now' : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

// where the rate for a pair comes from: live (fetched online), manual (typed by you), entry (last time you used it)
export function rateSource(db, from, to, rate) {
  const s = db.settings, manual = [from, to].some((c) => c !== BASE && s.rates && s.rates[c] > 0);
  const base = pairRate(db, from, to);
  if (rate > 0 && base > 0 && Math.abs(rate - base) / base > 1e-4) return { kind: 'manual', text: 'Manual rate (typed by you)' };
  if (manual) return { kind: 'manual', text: 'Manual rate (typed earlier in Settings)' };
  if (livePair(db, from, to) > 0 && s.live) return { kind: 'live', text: `Live rate · updated ${ago(s.live.ts)}` };
  return { kind: 'entry', text: 'From your latest entry (not live)' };
}

const sumLines = (from, to, amount, rate, always = false) => rate > 0
  ? `${amount > 0 || always ? `<li>${moneyCode(amount || 0, from)} = ${moneyCode((amount || 0) * rate, to)}</li>` : ''}<li>1 ${esc(from)} = ${rateTxt(rate)} ${esc(to)}</li><li>1 ${esc(to)} = ${rateTxt(1 / rate)} ${esc(from)}</li>`
  : `<li class="muted">No rate yet. Tap Exchange Rate to set one.</li>`;
// the compact viewer. `open` is the attribute that makes the text clickable (for example data-e="fxopen")
export function fxBlockHtml({ from, to, amount, rate, open, plain = false, always = false, db = get() }) {
  const src = rateSource(db, from, to, rate);
  return `<div class="fxblock"><div class="fxtop">${plain ? '<span class="fxlink plain">Exchange Rate</span>' : button({ label: 'Exchange Rate', kind: 'plain', cls: 'fxlink', attr: Object.fromEntries([...String(open || '').matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]])) })}<span class="fxsrc ${src.kind}" data-fxsrc>${esc(src.text)}</span></div><ul class="fxsum" data-fxsum aria-live="polite">${sumLines(from, to, amount, rate, always)}</ul></div>`;
}
// refresh an existing viewer without touching the layout
export function fxBlockUpdate(root, { from, to, amount, rate, always = true, db = get() }) {
  const ul = root && root.querySelector('[data-fxsum]'); if (!ul) return;
  const h = sumLines(from, to, amount, rate, always); if (ul.innerHTML !== h) ul.innerHTML = h;
  const s = root.querySelector('[data-fxsrc]'), src = rateSource(db, from, to, rate);
  if (s) { s.textContent = src.text; s.className = `fxsrc ${src.kind}`; }
}

// the converter window. onApply({rate, a, b, billed}) when the person taps the main button; onReset() goes back to the live rate.
// Both currencies sit on one row with a Reverse button between them; the rate is locked until Manual Set is tapped; the answer always comes back in the original direction.
const coinOrBlank = (c) => (hasCoin(c) ? coinIcon(c) : '');
export function openConverter({ from: from0, to: to0, amount = 0, rate = 0, title = 'Exchange Rate', applyLabel = 'Use this rate', onApply, onReset }) {
  const db0 = get(); let from = from0, to = to0, mode = 'amount';   /* the two currencies never change places. mode 'amount': you edit the amounts and the rate follows (rate box not editable). mode 'rate': you edit the rate and the amounts follow (amount boxes not editable) */
  let r = rate > 0 ? rate : pairRate(db0, from, to), a = amount > 0 ? amount : 1, b = r > 0 ? a * r : 0, billed = false, aKeep = a;   // aKeep: the amount before the other side was typed, for "this is on my bill"
  const nf = (x) => (x > 0 ? String(Number(x.toPrecision(10))) : '');
  const s = sheet(`<div class="fxconv">
    <p class="fxstat"><span class="fxsrc" id="cv-src"></span></p>
    <div class="btnrow fxbtns" role="group" aria-label="How to set the rate">${button({ label: 'Get Live Rate', kind: 'ghost', size: 'sm', id: 'cv-latest', pressed: false })}${button({ label: 'Set Amount', kind: 'ghost', size: 'sm', id: 'cv-manual', on: true, pressed: true })}${button({ label: 'Set Rate', kind: 'ghost', size: 'sm', id: 'cv-setrate', pressed: false })}</div>
    <p class="status" id="cv-msg" role="status"></p>
    <div class="fxpanel fxp-live" id="cv-p-live" hidden><ul class="fxbig" id="cv-sum" aria-live="polite"></ul></div>
    <div class="fxpanel fxp-amount" id="cv-p-amount"><div class="fxpair">${textField({ label: '', spanId: 'cv-la', id: 'cv-a', inputmode: 'decimal', value: String(nf(a)) })}
      ${button({ label: '⇄', kind: 'plain', cls: 'fxrev', id: 'cv-rev', aria: 'Swap the two amounts. The currencies stay where they are.', title: 'Swap the two amounts' })}
      ${textField({ label: '', spanId: 'cv-lb', id: 'cv-b', inputmode: 'decimal', value: String(nf(b)) })}</div>
      <ul class="fxbig" id="cv-sum2" aria-live="polite"></ul></div>
    <div class="fxpanel fxp-rate" id="cv-p-rate" hidden><div class="fxdir"><span class="fxdirlab" id="cv-dir"></span>${button({ label: '⇄ Swap Direction', kind: 'ghost', size: 'sm', id: 'cv-dirswap', aria: 'Swap the rate direction' })}</div>
      ${textField({ label: 'Exchange Rate', spanId: 'cv-rlab', id: 'cv-r', inputmode: 'decimal', value: String(nf(r)) })}
      <ul class="fxbig fxinv" id="cv-inv" aria-live="polite"></ul></div>
    <p class="hint" id="cv-bill" hidden></p>
    <div class="btnrow">${button({ label: 'Close', kind: 'ghost', attr: { 'data-close': true } })}${onReset ? '' + button({ label: 'Back to live', kind: 'ghost', id: 'cv-reset' }) + '' : ''}${onApply ? `${button({ label: applyLabel, kind: 'primary', id: 'cv-apply' })}` : ''}</div></div>`, { title });
  const q = (id) => s.el.querySelector('#' + id), A = q('cv-a'), B = q('cv-b'), R = q('cv-r');
  let rdir = 'fwd';   // fwd: PHP per 1 USDT (to/from); rev: USDT per 1 PHP (from/to)
  const setR = () => { R.value = nf(rdir === 'fwd' ? r : r > 0 ? 1 / r : 0); };
  const inv = () => { const [x, y] = rdir === 'fwd' ? [from, to] : [to, from], rr = rdir === 'fwd' ? r : r > 0 ? 1 / r : 0, ri = r > 0 ? (rdir === 'fwd' ? 1 / r : r) : 0; q('cv-dir').innerHTML = `You are setting <b>${esc(y)}/${esc(x)}</b> <span class="muted">(${esc(y)} for 1 ${esc(x)})</span>`; q('cv-rlab').textContent = `Exchange Rate (${y}/${x})`; q('cv-inv').innerHTML = r > 0 ? `<li class="on"><b>1 ${esc(x)} = ${rateTxt(rr)} ${esc(y)}</b><em>you set this</em></li><li><span>1 ${esc(y)} = ${rateTxt(ri)} ${esc(x)}</span><em>calculated</em></li>` : '<li class="muted">Type a rate.</li>'; };
  const labels = () => { q('cv-la').innerHTML = `${coinOrBlank(from)}${esc(from)} (${esc(sym(from).trim())})`; q('cv-lb').innerHTML = `${coinOrBlank(to)}${esc(to)} (${esc(sym(to).trim())})`; };
  const info = () => { const h = sumLines(from, to, a > 0 ? a : 1, r, true); q('cv-sum').innerHTML = h; q('cv-sum2').innerHTML = h; };
  const paint = () => { const db = get(), src = rateSource(db, from, to, r); const e = q('cv-src'); e.textContent = src.text; e.className = `fxsrc ${src.kind}`; info(); labels(); inv(); };
  const note = (t) => { q('cv-msg').textContent = t || ''; };
  const setMode = (m) => { mode = m; q('cv-p-live').hidden = m !== 'latest'; q('cv-p-amount').hidden = m !== 'amount'; q('cv-p-rate').hidden = m !== 'rate'; for (const [id, on] of [['cv-latest', m === 'latest'], ['cv-manual', m === 'amount'], ['cv-setrate', m === 'rate']]) { q(id).classList.toggle('on', on); q(id).setAttribute('aria-pressed', String(on)); } labels(); };
  const follow = () => { if (a > 0 && b > 0) { r = b / a; setR(); billed = true; } paint(); };   /* amount mode: the pair gives the rate, nothing is divided again */
  A.oninput = () => { if (mode !== 'amount') return; a = num(A.value); aKeep = a; follow(); };
  B.oninput = () => { if (mode !== 'amount') return; b = num(B.value); follow(); };
  R.oninput = () => { if (mode !== 'rate') return; const v = num(R.value); r = rdir === 'fwd' ? v : v > 0 ? 1 / v : 0; b = a * r; B.value = nf(b); billed = false; paint(); };
  s.el.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-close')) s.close();
    else if (t.id === 'cv-fromamts') { follow(); }
    else if (t.id === 'cv-manual') { setMode('amount'); note('Set Amount: type the two amounts and the rate follows.'); A.focus(); A.select(); }
    else if (t.id === 'cv-setrate') { setMode('rate'); note('Set Rate: type the rate and the amounts are worked out.'); R.focus(); R.select(); }
    else if (t.id === 'cv-dirswap') { rdir = rdir === 'fwd' ? 'rev' : 'fwd'; setR(); paint(); R.focus(); }
    else if (t.id === 'cv-rev') { /* only the two values trade places; EUR stays on the left and PHP on the right */ [a, b] = [b, a]; if (mode === 'amount') { if (a > 0 && b > 0) { r = b / a; setR(); } } else b = r > 0 ? a * r : b; aKeep = a; billed = false; A.value = nf(a); B.value = nf(b); q('cv-bill').hidden = true; note(''); paint(); }
    else if (t.id === 'cv-latest') {
      setMode('latest'); t.disabled = true; note('Getting the latest rate…');
      try { await fetchRates({ quiet: true }); const lp = livePair(get(), from, to);
        if (lp > 0) { r = lp; setR(); b = a * r; B.value = nf(b); billed = false; note('Live rate loaded.'); } else note('The service has no rate for this pair. Tap Set Rate and type one.');
      } catch { note(navigator.onLine === false ? 'You are offline. The rate shown is unchanged.' : 'Could not reach the rate service. The rate shown is unchanged.'); }
      t.disabled = false; paint();
    } else if (t.id === 'cv-apply') { if (!(r > 0)) { note('Enter a rate above zero.'); return; } const out = { rate: r, a, b, billed }; s.close(); onApply(out); }
    else if (t.id === 'cv-reset') { s.close(); onReset(); }
  });
  setMode('amount'); paint();
  return s;
}
