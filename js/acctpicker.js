// Searchable account list: type to find an account, or filter by currency. Works across all currencies,
// so picking an account also settles the currency if you had not chosen it yet.
import { acctPic } from './pictures.js';
import { platIcon } from './platicons.js';
import { assetIcon, curFilter } from './curpicker.js';
import { enhanceSelect } from './picker.js';
import { platformOf, isEarnAcct, isSpotAcct, get, groupColor, groupLetter, accLabel, accDot, balances, fmt, priv } from './core.js';
// investment accounts first when the transfer starts from an investment account or from the Investments tab; then banks, cash, e-wallets
const INV = (a) => !!a && (a.type === 'crypto' || a.type === 'invest' || !!a.invtab);
import { typeNames } from './accpage.js';
import { sheet, esc } from './ui.js';
import { button, selectField } from './components.js';
import { isLiability, isOwed } from './finance.js';

// one account row, the same in the entry account list and in the Buy/Sell/Convert tree
export const acctRow = (a, { selected = '', skip = '', bal = balances(get()) } = {}) =>
  `${button({ kind: 'plain', cls: 'row cur', disabled: a.id === skip, attr: { 'data-id': a.id, ...(a.id === skip ? { 'aria-disabled': 'true' } : {}) }, html: `<i class="badge sm ${platformOf(a) && !a.icon ? 'coinbadge' : ''}" style="background:${platformOf(a) && !a.icon && assetIcon(a, get().settings.tickers || {}).coin ? 'transparent' : groupColor(a.type)}">${platformOf(a) ? assetIcon(a, get().settings.tickers || {}).html : acctPic(a)}</i><span class="rmain"><strong>${esc(platformOf(a) ? accDot(a) : a.name)}${a.id === selected ? ' ✓' : ''}</strong><small>${a.id === skip ? 'Already chosen on the other side' : esc(typeNames[a.type] || a.type) + ' · ' + a.cur + (a.exchange ? ' · ' + esc(accLabel({ exchange: a.exchange, wallet: a.wallet, name: '' }).replace(/^ · /, '')) : '')}</small></span><span class="ramt"><b class="${(bal.get(a.id) || 0) < 0 ? 'neg' : ''}">${esc(fmt(bal.get(a.id) || 0, a.cur, { force: !priv.on }))}</b><small>balance</small></span>` })}`;
export function openAccountPicker({ selected = '', skip = '', cur = '', only = '', title = 'Account', add = null, spot = false }, onPick) {
  const db = get(), bal = balances(db);
  const list = db.accounts.filter((a) => !a.deleted && (!a.archived || a.id === selected) && (!isEarnAcct(a) || a.id === selected) && (!spot || a.id === selected || a.id === skip || isSpotAcct(a)) && (!only || (only === 'debt' ? isLiability(a) : only === 'owed' ? isOwed(a) : !isLiability(a) && !isOwed(a))));   // the account on the other side stays in the list (greyed), so it never looks missing
  const curs = [...new Set(list.map((a) => a.cur))];
  let chip = cur && curs.includes(cur) ? cur : '', plat = '';
  const plats = [...new Set(list.filter((a) => a.exchange).map((a) => a.exchange))].sort((x, y) => x.localeCompare(y)), others = list.some((a) => !a.exchange);
  const platSel = plats.length ? selectField({ id: 'platfilter', cls: 'curfilter', aria: 'Platform', optionsHtml: `<option value="">All platforms</option>${plats.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}${others ? '<option value="\u0001">Banks, cash and others</option>' : ''}` }) : '';
  const s = sheet(`<input type="search" id="acq" class="search" data-noclear="1" placeholder="Search account, type or currency" autocomplete="off" autofocus>
    ${platSel || curs.length > 1 ? `<div class="pickfilters">${platSel}${curs.length > 1 ? curFilter(curs, chip) : ''}</div>` : ''}
    ${add ? `${button({ label: `+ ${add.label}`, kind: 'ghost', cls: 'wide addnew', attr: { 'data-addnew': true } })}` : ''}<div id="aclist"></div>`, { title, cls: 'pickfix' });
  { const cf = s.el.querySelector('#curfilter'); if (cf) enhanceSelect(cf, { title: 'Currency' }); const pf = s.el.querySelector('#platfilter'); if (pf) enhanceSelect(pf, { title: 'Platform' }); }   // the app's own list, not the phone's
  const draw = () => {
    const q = s.el.querySelector('#acq').value.trim().toLowerCase();
    { const cf = s.el.querySelector('#curfilter'); if (cf) cf.value = q ? '' : chip; }
    const inPlat = (a) => !plat || (plat === '\u0001' ? !a.exchange : a.exchange === plat);
    const hit = list.filter((a) => inPlat(a) && (q ? `${a.name} ${accLabel(a)} ${typeNames[a.type] || a.type} ${a.cur} ${a.exchange || ''} ${a.wallet || ''}`.toLowerCase().includes(q) : !chip || a.cur === chip));
    const invFirst = INV(db.accounts.find((a) => a.id === selected)) || INV(db.accounts.find((a) => a.id === skip)) || /^#\/invest/.test(location.hash);
    const order = invFirst ? ['bank', 'cash', 'ewallet', 'ic', ...Object.keys(typeNames).filter((k) => !['bank', 'cash', 'ewallet', 'ic'].includes(k))] : Object.keys(typeNames), groups = new Map();
    const gk = (a) => (a.exchange ? `\u0001${a.exchange}` : a.type);   // by platform first (its assets listed together, whatever the wallet), the account type for the rest
    for (const a of hit) { const k = gk(a); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
    const html = [...groups.entries()].sort((x, y) => { const ix = (k) => (k.startsWith('\u0001') ? (invFirst ? -1 : 99) : order.indexOf(k)), mine = (k) => (k.startsWith('\u0001') && selected && db.accounts.some((a) => a.id === selected && `\u0001${a.exchange}` === k) ? 0 : 1); return ix(x[0]) - ix(y[0]) || mine(x[0]) - mine(y[0]) || x[0].localeCompare(y[0]); }).map(([t, as]) =>
      `<h3>${t.startsWith('\u0001') ? `${platIcon(t.slice(1), 'xs')}` : ''}${esc(t.startsWith('\u0001') ? t.slice(1) : (typeNames[t] || t))}</h3><div class="rows plain">${as.sort((x, y) => (y.id === selected) - (x.id === selected) || x.name.localeCompare(y.name)).map((a) =>
        acctRow(a, { selected, skip, bal })).join('')}</div>`).join('');
    s.el.querySelector('#aclist').innerHTML = html || '<p class="empty">No account matches. Try another name or currency.</p>';
  };
  s.el.querySelector('#acq').addEventListener('input', draw);
  s.el.addEventListener('change', (e) => { if (e.target.id === 'curfilter') { chip = e.target.value; draw(); } if (e.target.id === 'platfilter') { plat = e.target.value; draw(); } });
  s.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-addnew]')) { s.close(); add.run(); return; }
    const r = e.target.closest('[data-id]'); if (r) { s.close(); onPick(r.dataset.id); }
  });
  draw();
}
