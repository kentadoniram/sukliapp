// Spot profit or loss for a whole period, typed once (v16.87), for people who trade too often to enter every buy and sell.
// It is one ordinary income or expense on the Spot account (the stable coin you trade with), so the balance follows the exchange.
import { get, commit, uid, stamp, nowStamp, rateFor, walletOf, balances, findOrAddCategory, fmt } from './core.js';
import { inInvest, isLiability } from './finance.js';
import { STABLES } from './tradecalc.js';
import { button, textField, selectField } from './components.js';
import { sheet, esc, toast, ic } from './ui.js';
import { exchangeOf } from './invest.js';
import { enhanceSelect } from './picker.js';
import { openDatePicker, prettyDate } from './datepicker.js';

const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const r6 = (n) => Math.round(n * 1e6) / 1e6;

export function openSpotPnl(pre = {}) {
  const db = get(), pool = db.accounts.filter((a) => !a.deleted && !a.archived && inInvest(a) && !isLiability(a) && exchangeOf(a) && walletOf(a) === 'Spot');
  if (!pool.length) { toast('Add a Spot account on a platform first (for example USDT on Binance).'); return; }
  const plats = [...new Set(pool.map((a) => exchangeOf(a)))].sort((x, y) => x.localeCompare(y)), plat0 = pre.platform && plats.includes(pre.platform) ? pre.platform : plats[0];
  let side = 'gain', when = nowStamp();
  const of = (p) => pool.filter((a) => exchangeOf(a) === p).sort((x, y) => (x.cur === 'USDT' ? 0 : 1) - (y.cur === 'USDT' ? 0 : 1));
  const opt = (p) => of(p).map((a) => `<option value="${a.id}">${esc(a.cur)} · balance ${esc(fmt(balances(db).get(a.id) || 0, a.cur))}</option>`).join('');
  const s = sheet(`<form id="sp" novalidate class="spot2">
    <p class="hint">Record a period's result instead of every trade. Use it only for trades you do not enter one by one, or they count twice.</p>
    <div class="two">${selectField({ label: 'Platform', name: 'plat', aria: null, optionsHtml: plats.map((p) => `<option value="${esc(p)}" ${p === plat0 ? 'selected' : ''}>${esc(p)}</option>`).join('') })}
    ${selectField({ label: 'Spot account', name: 'acct', aria: null, optionsHtml: opt(plat0) })}</div>
    ${textField({ label: 'Asset traded (optional)', name: 'asset', placeholder: 'e.g. BTC', attr: { autocapitalize: 'characters' } })}
    <div class="chips pickchips" id="sp-coins"></div>
    <div class="segm" role="group" aria-label="Result">${[['gain', 'Profit'], ['loss', 'Loss']].map(([v, l]) => button({ html: l, kind: 'plain', cls: v === side ? 'on' : '', attr: { 'data-sr': v } })).join('')}</div>
    <div class="two">${textField({ label: 'Amount', spanId: 'sp-l', name: 'amt', inputmode: 'decimal', placeholder: 'e.g. 250' })}${textField({ label: 'Fees paid (optional)', spanId: 'sp-f', name: 'fee', inputmode: 'decimal', placeholder: '0' })}</div>
    <div class="two">${textField({ label: 'Period (optional)', name: 'period', placeholder: 'e.g. November 2026' })}
    <div class="field"><span>When</span>${button({ label: '', kind: 'plain', cls: 'whenbtn', id: 'sp-when', aria: 'When was it?' })}</div></div>
    <div id="sp-sum" class="hint" aria-live="polite"></div>
    <div id="sp-by" class="hint"></div>
    <div class="btnrow">${button({ label: 'Cancel', kind: 'ghost', attr: { 'data-x': true } })}${button({ html: 'Record', kind: 'primary', cls: 'sp-go', submit: true })}</div></form>`, { title: 'Spot Profit / Loss' });
  const f = s.el.querySelector('#sp'), $ = (q) => s.el.querySelector(q), acct = () => db.accounts.find((a) => a.id === f.acct.value);
  enhanceSelect(f.plat, { title: 'Platform' }); enhanceSelect(f.acct, { title: 'Spot account' });
  const showWhen = () => { const pd = prettyDate(when), [d, t] = pd.split(' · '); $('#sp-when').innerHTML = `<span class="w2"><b>${esc(d.replace(new RegExp(',? ' + new Date().getFullYear() + '$'), ''))}</b>${t ? `<small>${esc(t)}</small>` : ''}</span>${ic('calendar')}`; }; showWhen();
  $('#sp-when').onclick = () => openDatePicker(when, (v) => { when = v; showWhen(); }, { title: 'When Was It?' });
  { const x = s.el.querySelector('[data-x]'); if (x) x.onclick = () => s.close(); }
  // coins held on the platform, and what each coin has earned or lost so far from the entries made here
  const coinsOn = (p) => [...new Set(db.accounts.filter((a) => !a.deleted && !a.archived && inInvest(a) && exchangeOf(a) === p && !STABLES.includes(a.cur)).map((a) => a.cur))].sort();
  const totals = (p) => { const m = new Map(); for (const t of db.txs) { if (t.deleted || !t.spot) continue; const a = db.accounts.find((x) => x.id === t.acct); if (!a || exchangeOf(a) !== p) continue; const k = t.spot.asset || 'Not specified', r = m.get(k) || { v: 0, n: 0, cur: a.cur }; r.v += t.kind === 'income' ? t.amount : -t.amount; r.n += 1; m.set(k, r); } return m; };
  const chips = () => { const cs = coinsOn(f.plat.value); $('#sp-coins').innerHTML = cs.map((c) => button({ html: esc(c), kind: 'chip', attr: { 'data-c': c } })).join(''); const m = totals(f.plat.value), want = f.asset.value.trim().toUpperCase();
    const rows = [...m.entries()].filter(([k]) => !want || k === want); $('#sp-by').innerHTML = rows.length ? `<b>${want ? esc(want) + ' so far' : 'So far on this platform'}</b>: ${rows.map(([k, r]) => `${want ? '' : esc(k) + ' '}<b class="${r.v >= 0 ? 'cg' : 'cr'}">${r.v >= 0 ? '+' : '\u2212'}${esc(fmt(Math.abs(r.v), r.cur))}</b> (${r.n})`).join(' · ')}` : ''; };
  f.addEventListener('click', (e) => { const c = e.target.closest('[data-c]'); if (c) { f.asset.value = f.asset.value.trim().toUpperCase() === c.dataset.c ? '' : c.dataset.c; chips(); } });
  const sync = () => {
    chips();
    const a = acct(), cur = a ? a.cur : '', amt = Math.max(0, num(f.amt.value)), fee = Math.max(0, num(f.fee.value)), net = (side === 'gain' ? 1 : -1) * amt - fee;
    $('#sp-l').textContent = `${side === 'gain' ? 'Profit' : 'Loss'} (${cur || 'coin'}, before fees)`; $('#sp-f').textContent = `Fees paid (${cur || 'coin'}, optional)`;
    f.querySelectorAll('[data-sr]').forEach((b) => b.classList.toggle('on', b.dataset.sr === side));
    $('#sp-sum').textContent = amt > 0 ? `${net >= 0 ? 'Added to' : 'Taken from'} ${a ? a.name : 'the account'}: ${fmt(Math.abs(net), cur)}${fee > 0 ? ' after fees' : ''}. It is saved as ${net >= 0 ? 'income' : 'an expense'}.` : '';
  };
  f.querySelectorAll('[data-sr]').forEach((b) => { b.onclick = () => { side = b.dataset.sr; sync(); }; });
  f.plat.addEventListener('change', () => { f.acct.innerHTML = opt(f.plat.value); if (f.acct._pk && f.acct._pk.refresh) f.acct._pk.refresh(); sync(); });
  f.acct.addEventListener('change', sync); f.addEventListener('input', sync); sync();
  f.onsubmit = (e) => {
    e.preventDefault();
    const a = acct(), amt = num(f.amt.value), fee = Math.max(0, num(f.fee.value)), net = (side === 'gain' ? 1 : -1) * amt - fee, period = f.period.value.trim(), asset = f.asset.value.trim().toUpperCase();
    if (!a || !(amt > 0)) { toast('Enter the amount.'); return; }
    if (!net) { toast('Profit and fees cancel out: nothing to record.'); return; }
    commit((d) => {
      const cat = findOrAddCategory(d, 'Trading', net > 0 ? 'Spot profit and loss' : 'Spot loss', net > 0 ? 'income' : 'expense');
      d.txs.push(stamp({ id: uid(), kind: net > 0 ? 'income' : 'expense', date: when, name: `Spot ${net > 0 ? 'profit' : 'loss'}${asset ? ' · ' + asset : ''}${period ? ' · ' + period : ''}`, cat: cat.id, acct: a.id, cur: a.cur, fx: rateFor(d, a.cur) || 1, amount: Math.abs(r6(net)),
        notes: `Spot result entered for a period${asset ? ' (' + asset + ')' : ''}: ${side === 'gain' ? 'profit' : 'loss'} ${r6(amt)}${fee > 0 ? `, fees ${r6(fee)}` : ''}`, spot: { pnl: r6((side === 'gain' ? 1 : -1) * amt), fee, period, asset } }));
    });
    s.close(); toast(`Spot ${net > 0 ? 'profit' : 'loss'} recorded.`);
  };
}
