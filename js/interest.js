import { button, textField, selectField } from './components.js';
import { compound, periodRate, pmt } from './interestmath.js';
import { DAYS_PER_YEAR, MONTHS_PER_YEAR } from './time.js';
export { compound, periodRate, dailyRate, pmt, monthlyFromYearly } from './interestmath.js';
// Interest helpers shared by savings, debts and the loan planner: the maths, the tap-to-open explanations and a small calculator.
// The maths itself lives in interestmath.js (pure, shared with the loan and crypto-loan code); this file adds the words and the small calculator.
export const PER_YEAR = { daily: DAYS_PER_YEAR, monthly: MONTHS_PER_YEAR, quarterly: 4, yearly: 1 };
export const COMP_LABEL = { daily: 'Daily', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
const n = (c) => PER_YEAR[c] || DAYS_PER_YEAR;
// effective yearly rate (%) from a nominal rate (%) that is compounded `comp`
export const earFromNominal = (r, comp) => compound(r, n(comp), n(comp)) * 100;
export const nominalFromEar = (e, comp) => n(comp) * periodRate(e, n(comp)) * 100;
// interest earned or charged on principal P over `months`, nominal rate r (%), compounded `comp`
export const compInterest = (P, r, comp, months) => P * compound(r, n(comp), n(comp) * months / MONTHS_PER_YEAR);
export const nominalFromInterest = (P, I, comp, months) => (P > 0 && months > 0 && I >= 0 ? n(comp) * ((1 + I / P) ** (12 / (months * n(comp))) - 1) * 100 : NaN);
// add-on: a flat % a year on the original amount for the whole term, paid back in equal monthly installments
export const addonInterest = (P, a, months) => P * a / 100 * months / 12;
// the real (effective) yearly rate of an add-on loan: the monthly rate that makes the installments fit, as a nominal yearly % (monthly compounding)
export function addonToNominal(P, a, months) {
  const m = Math.round(months); if (!(P > 0 && a >= 0 && m >= 1)) return NaN;
  const pay = (P + addonInterest(P, a, m)) / m; let lo = 0, hi = 1;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (pmt(P, mid, m) < pay) lo = mid; else hi = mid; }
  return (lo + hi) / 2 * 12 * 100;
}
export const round = (v, d = 4) => (Number.isFinite(v) ? +v.toFixed(d) : '');

// the rate that applies on a day: the account's starting rate, then each change from its date on
export function rateAt(a, d) {
  let r = +a.apy || 0;
  for (const c of [...(a.rates || [])].filter((x) => x && x.from && +x.rate >= 0).sort((p, q) => (p.from < q.from ? -1 : 1))) if (c.from <= d) r = +c.rate;
  return r;
}
// promotional rates apply to money deposited in a window, until the promo ends
export const activePromos = (a, d) => (a.promos || []).filter((p) => p && +p.rate > 0 && p.depFrom && p.depTo && d >= p.depFrom && (!p.until || d <= p.until));
export const hasRate = (a) => (+a.apy || 0) > 0 || (a.rates || []).some((r) => +r.rate > 0) || (a.promos || []).some((p) => +p.rate > 0);
export const isPeriodEnd = (d, comp) => {
  const [y, m, day] = d.split('-').map(Number), last = new Date(y, m, 0).getDate();
  if (comp === 'monthly') return day === last;
  if (comp === 'quarterly') return day === last && m % 3 === 0;
  if (comp === 'yearly') return day === last && m === 12;
  return true;
};

// ---- the "?" buttons: tap to open a short explanation, tap again to close ----
export const TIPS = {
  openbal: ['Opening balance', 'The amount the account held on the Opening Date. Bank, cash or e-wallet: your balance on that day (if you start today, your balance now). Credit card or loan: what you owe on that day, as a positive number. It is not the credit limit or the available credit.'],
  p2p: ['P2P', 'Peer to peer: you trade with another person. The exchange holds the coin until payment is made, and the money goes straight between your bank or e-wallet and theirs, at a price you agree on. A regular conversion is with the exchange or app itself, at its price: spot or instant convert, or buying with a bank card. Both are recorded as a buy or sell and both count towards gain or loss.'],
  opendate: ['Opening date', 'The day the balance above counts from. Entries dated earlier are kept as history but do not change the balance. Starting fresh? Use today. Want older entries to count? Use an earlier date and enter the balance you had then.'],
  ticker: ['Ticker', 'The short trading symbol of the asset, for example BTC, ETH, SOL, USDT, or NVDA for NVIDIA. It is the name the exchange shows next to the coin.'],
  assetname: ['Name', 'The full or your own name of the asset, for example Bitcoin or NVIDIA. Optional: it only makes the list easier to read.'],
  paidtotal: ['What you paid', 'The total you paid, in your home currency, for the amount you hold now. With it, Sukli can show profit or loss, and a sale at a loss is counted as a realized loss.'],
  livepriceid: ['Live price ID', 'The name CoinGecko uses for this coin, for example bitcoin or usd-coin. Sukli uses it to look up the live price. It is suggested from the ticker; check it only if the price looks wrong.'],
  pricecur: ['Price currency', 'The currency used to set the asset’s market value, for example USD, USDT or PHP. The money the price of one unit is quoted in. NVIDIA is quoted in USD, Toyota in JPY, BNB in USDT. Sukli uses that currency’s exchange rate to show the value in your own currency. It is not a new account, just the unit of the price.'],
  principal: ['Principal', 'The starting amount that interest is worked out on: what you put in, or what you borrowed or still owe.'],
  rate: ['Yearly rate', 'The percentage per year printed by your bank or lender, before the effect of compounding. Also called the nominal rate.'],
  compounding: ['Compounding', 'How often interest is added to the balance so that it earns interest too. Daily adds it every day, monthly at each month end, quarterly every 3 months. More often means slightly more over a year.'],
  effective: ['Effective rate', 'What you really earn or pay over a full year once compounding is counted (also called EAR or APY). It is a bit higher than the yearly rate when interest compounds more than once a year.'],
  addon: ['Add-on interest', 'A flat percentage charged on the original amount for the whole term, even though you pay the loan back little by little. It looks cheaper than it is: the effective rate is usually about double.'],
  term: ['Term', 'How many months the money is saved or borrowed for.'],
  interest: ['Interest amount', 'The total interest over the term, in money.'],
  tax: ['Tax on interest', 'Some banks keep a part of the interest for tax before they credit it. Only the rest reaches your balance.'],
  start: ['Interest starts on', 'The date interest begins. For a debt this is the deadline: if the amount is still owed on that day, interest starts to be charged from then.'],
  ratechange: ['Rate changes', 'When your bank changes the rate (for example 5% today and 2% from next week), add the date and the new rate here. Interest before that date keeps the old rate.'],
  promo: ['Promotional rate', 'A special rate for money deposited during a set period. Money put in between the two deposit dates earns the promo rate until the promo ends. Other money earns the normal rate. If the bank locks the money (a term deposit), say for how many days after each deposit, or until which date: the promo rate then runs for that time, and Sukli warns when you take out locked money.'],
  firstentry: ['Your first entry', 'Tap the round + button below. Type what it was (for example “lunch”), how much, and pick the account you paid from. Sukli learns your usual choices as you go.'],
  emptyledger: ['Entries', 'Entries are the things you spend or earn. Tap the round + button to add one. Use the month arrows or Clear all if you expect to see entries from another time.'],
  tags: ['Tag or event', 'A tag groups entries from any category, for example a trip. Tag your dining out, hotel and train entries #Okinawa trip, then tap that tag in Entries to see the whole trip’s total. Pick one you used before or add a new one.'],
  debt: ['Interest on a debt', 'When this is on, Sukli adds an interest charge to what you owe once the deadline is reached and the amount is still unpaid. Each charge also counts as a financial loss.'],
};
export const tipBtn = (k) => (TIPS[k] ? `${button({ html: '', kind: 'plain', cls: 'tipbtn', aria: `What is ${TIPS[k][0]}?`, attr: { 'data-tip': k, 'aria-expanded': 'false' } })}` : '');
/* open or close the help note of one chevron. It floats over the form and moves nothing; the chevron or a tap outside closes it */
function closeTip(b) { b.setAttribute('aria-expanded', 'false'); if (b._tip) b._tip.remove(); b._tip = null; }
const closeTips = () => document.querySelectorAll('.tipbtn[aria-expanded=true]').forEach(closeTip);
function placeTip(b) {
  const d = b._tip; if (!d) return;
  if (!d.isConnected || !b.isConnected) { closeTip(b); return; }
  const r = b.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, w = d.offsetWidth, h = d.offsetHeight;
  const under = r.bottom + 6 + h <= vh - 8 || r.top < h + 14;
  d.style.left = `${Math.max(8, Math.min(r.right - w, vw - w - 8))}px`;
  d.style.top = `${under ? r.bottom + 6 : r.top - h - 6}px`;
}
function toggleTip(b) {
  const on = b.getAttribute('aria-expanded') === 'true';
  closeTips();
  if (on) return;
  const t = TIPS[b.dataset.tip], d = document.createElement('div'); d.className = 'tipbox float'; d.setAttribute('role', 'note'); d.innerHTML = '<b></b><span></span>'; d.firstChild.textContent = t[0]; d.lastChild.textContent = ' ' + t[1];
  document.body.appendChild(d); b._tip = d; b.setAttribute('aria-expanded', 'true'); placeTip(b);
}
const moveTips = (e) => { if (e && e.target instanceof Element && e.target.classList.contains('tipbox')) return; document.querySelectorAll('.tipbtn[aria-expanded=true]').forEach(placeTip); };
/* touch: act on lift-off, like the suggestion rows: the installed phone app can swallow the click that follows a tap */
let tipDone = 0, tipDown = null;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { const b = e.pointerType !== 'mouse' && e.target.closest && e.target.closest('.tipbtn'); tipDown = b ? { b, x: e.clientX, y: e.clientY } : null; }, true);
  document.addEventListener('pointercancel', () => { tipDown = null; }, true);
  document.addEventListener('scroll', moveTips, true); window.addEventListener('resize', moveTips);
  document.addEventListener('pointerup', (e) => { const d = tipDown; tipDown = null; if (!d) return; const b = e.target.closest && e.target.closest('.tipbtn'); if (b !== d.b || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return; tipDone = Date.now(); toggleTip(b); }, true);
  document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.tipbtn');
    if (!b) {   /* a tap outside closes it (not the stray click a phone sends right after opening) */
      if (!(e.target.closest && e.target.closest('.tipbox')) && Date.now() - tipDone > 700) closeTips();
      return;
    }
    if (Date.now() - tipDone < 700) { e.preventDefault(); e.stopPropagation(); return; }   /* the tap was already handled on lift-off */
    e.preventDefault(); e.stopPropagation(); toggleTip(b);
  }, true);
  window.addEventListener('hashchange', closeTips); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTips(); });
}

// ---- small calculator: fill in any box and the others follow; missing pieces are named ----
export function calcHtml(comp = 'monthly') {
  const f = (id, label, tip, ph, mode = 'decimal') => textField({ label, tip: tipBtn(tip), inputmode: mode, placeholder: ph, attr: { 'data-ic': id } });
  return `<details class="icalc"><summary>Interest calculator</summary>
    <p class="hint">Fill in any box and the others are worked out. Boxes that cannot be worked out yet are named below.</p>
    ${f('P', 'Principal', 'principal', 'e.g. 100000')}
    <div class="two">${f('nom', 'Yearly rate %', 'rate', 'e.g. 6')}${f('ear', 'Effective rate %', 'effective', 'worked out')}</div>
    ${selectField({ label: 'Compounding', tip: tipBtn('compounding'), aria: null, attr: { 'data-ic': 'comp' }, optionsHtml: Object.entries(COMP_LABEL).map(([v, l]) => `<option value="${v}" ${v === comp ? 'selected' : ''}>${l}</option>`).join('') })}
    <div class="two">${f('add', 'Add-on rate % a year', 'addon', 'flat rate')}${f('term', 'Term (months)', 'term', 'e.g. 12')}</div>
    ${f('int', 'Interest for the whole term', 'interest', 'worked out')}
    <p class="hint icnote" data-ic-note aria-live="polite"></p>
    ${button({ label: 'Use the yearly rate in this form', kind: 'link', attr: { 'data-ic-use': true } })}</details>`;
}
export function bindCalc(root, { onUse } = {}) {
  const box = root.querySelector('.icalc'); if (!box) return;
  const el = (k) => box.querySelector(`[data-ic="${k}"]`), v = (k) => { const x = parseFloat(String(el(k).value).replace(/,/g, '')); return Number.isFinite(x) ? x : NaN; };
  const set = (k, val) => { el(k).value = val === '' || !Number.isFinite(+val) ? '' : String(round(+val, k === 'int' || k === 'P' ? 2 : 4)); };
  let last = 'nom';
  const run = (from) => {
    if (from && ['nom', 'ear', 'add', 'int'].includes(from)) last = from;
    const P = v('P'), t = v('term'), comp = el('comp').value, miss = [];
    if (last === 'nom' && Number.isFinite(v('nom'))) set('ear', earFromNominal(v('nom'), comp));
    else if (last === 'ear' && Number.isFinite(v('ear'))) set('nom', nominalFromEar(v('ear'), comp));
    else if (last === 'add' && Number.isFinite(v('add'))) {
      if (P > 0 && t >= 1) { const nm = addonToNominal(P, v('add'), t); set('nom', nm); set('ear', earFromNominal(nm, 'monthly')); set('int', addonInterest(P, v('add'), t)); } else { if (!(P > 0)) miss.push('Principal'); if (!(t >= 1)) miss.push('Term (months)'); }
    } else if (last === 'int' && Number.isFinite(v('int'))) {
      if (P > 0 && t > 0) { const nm = nominalFromInterest(P, v('int'), comp, t); set('nom', nm); set('ear', earFromNominal(nm, comp)); set('add', v('int') / P / (t / 12) * 100); } else { if (!(P > 0)) miss.push('Principal'); if (!(t > 0)) miss.push('Term (months)'); }
    }
    if (last !== 'int' && last !== 'add') {
      const nm = v('nom'); if (Number.isFinite(nm)) { if (P > 0 && t > 0) { const i = compInterest(P, nm, comp, t); set('int', i); set('add', i / P / (t / 12) * 100); } else { if (!(P > 0)) miss.push('Principal'); if (!(t > 0)) miss.push('Term (months)'); } }
    }
    const none = ['nom', 'ear', 'add', 'int'].every((k) => !Number.isFinite(v(k)));
    box.querySelector('[data-ic-note]').textContent = none ? 'Start with a rate, an add-on rate or an interest amount.' : miss.length ? `To work out the rest, also fill in: ${[...new Set(miss)].join(' and ')}.` : '';
  };
  box.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.ic; if (k) run(k); });
  box.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.ic === 'comp') run(); });
  box.querySelector('[data-ic-use]').onclick = () => { const nm = v('nom'); if (Number.isFinite(nm) && onUse) onUse(nm, el('comp').value); else box.querySelector('[data-ic-note]').textContent = 'Fill in a yearly rate first.'; };
}
