// Searchable account list: type to find an account, or filter by currency. Works across all currencies,
// so picking an account also settles the currency if you had not chosen it yet.
import { acctPic } from './pictures.js';
import { platIcon } from './platicons.js';
import { assetIcon, curFilter, isCoin } from './curpicker.js';
import { enhanceSelect } from './picker.js';
import { platformOf, isEarnAcct, isSpotAcct, get, groupColor, groupLetter, accLabel, accDot, assetName, balances, fmt, priv } from './core.js';
// investment accounts first when the transfer starts from an investment account or from the Investments tab; then banks, cash, e-wallets
const INV = (a) => !!a && (a.type === 'crypto' || a.type === 'invest' || !!a.invtab);
import { typeNames } from './accpage.js';
import { sheet, esc } from './ui.js';
import { button, selectField } from './components.js';
import { isLiability, isOwed } from './finance.js';

// the filter over the account list: what kind of place the money is in (an exchange account holding coins is Crypto)
const KINDS = [['crypto', 'Crypto'], ['bank', 'Banks'], ['ewallet', 'E-wallets'], ['card', 'Credit cards'], ['cash', 'Cash'], ['invest', 'Investments'], ['other', 'Loans and others']];
const kindOf = (a) => (a.type === 'ic' ? 'ewallet' : a.type === 'asset' ? 'invest' : KINDS.some(([k]) => k === a.type) ? a.type : 'other');
// what the account holds right now, shown under its name in a From / To box
export const balLine = (a, bal = balances(get())) => { if (!a) return ''; const v = bal.get(a.id) || 0; return `<small class="acctbal ${v < 0 ? 'neg' : ''}">${a.exchange && a.wallet ? `${esc(a.wallet)} · ` : ''}Balance ${esc(fmt(v, a.cur, { force: !priv.on }))}</small>`; };
// one account row, the same in the entry account list and in the Buy/Sell/Convert tree
export const acctRow = (a, { selected = '', skip = '', bal = balances(get()), bare = false } = {}) =>
  `${button({ kind: 'plain', cls: 'row cur', disabled: a.id === skip, attr: { 'data-id': a.id, ...(a.id === skip ? { 'aria-disabled': 'true' } : {}) }, html: `<i class="badge sm ${platformOf(a) && !a.icon ? 'coinbadge' : ''}" style="background:${platformOf(a) && !a.icon && assetIcon(a, get().settings.tickers || {}).coin ? 'transparent' : groupColor(a.type)}">${platformOf(a) ? assetIcon(a, get().settings.tickers || {}).html : acctPic(a)}</i><span class="rmain"><strong>${esc(platformOf(a) ? (bare ? assetName(a) : accDot(a)) : a.name)}${a.id === selected ? ' ✓' : ''}</strong><small>${a.id === skip ? 'Already chosen on the other side' : esc(typeNames[a.type] || a.type) + ' · ' + a.cur + (bare ? ' · ' + esc(a.wallet || 'Spot') : a.exchange ? ' · ' + esc(accLabel({ exchange: a.exchange, wallet: a.wallet, name: '' }).replace(/^ · /, '')) : '')}</small></span><span class="ramt"><b class="${(bal.get(a.id) || 0) < 0 ? 'neg' : ''}">${esc(fmt(bal.get(a.id) || 0, a.cur, { force: !priv.on }))}</b><small>balance</small></span>` })}`;
export function openAccountPicker({ selected = '', skip = '', cur = '', only = '', title = 'Account', add = null, spot = false, coin = '', more = [], keep = null }, onPick) {
  const db = get(), bal = balances(db);
  const list = db.accounts.filter((a) => !a.deleted && (!a.archived || a.id === selected) && (!isEarnAcct(a) || a.id === selected) && (!spot || a.id === selected || a.id === skip || isSpotAcct(a)) && (!coin || a.id === skip || a.cur === coin || !isCoin(a.cur)) && (!keep || keep(a)) && (!only || (only === 'debt' ? isLiability(a) : only === 'owed' ? isOwed(a) : !isLiability(a) && !isOwed(a))));   // the account on the other side stays in the list (greyed), so it never looks missing
  const curs = [...new Set(list.map((a) => a.cur))];
  let chip = cur && curs.includes(cur) ? cur : '', kind = '';
  const kinds = KINDS.filter(([k]) => list.some((a) => kindOf(a) === k));
  const kindSel = kinds.length > 1 ? selectField({ id: 'kindfilter', cls: 'curfilter', aria: 'Category', optionsHtml: `<option value="">All categories</option>${kinds.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}` }) : '';
  const s = sheet(`<input type="search" id="acq" class="search" data-noclear="1" placeholder="Search account, type or currency" autocomplete="off" autofocus>
    ${kindSel || curs.length > 1 ? `<div class="pickfilters">${kindSel}${curs.length > 1 ? curFilter(curs, chip) : ''}</div>` : ''}
    ${add ? `${button({ label: `+ ${add.label}`, kind: 'ghost', cls: 'wide addnew', attr: { 'data-addnew': true } })}` : ''}<div id="aclist"></div>`, { title, cls: 'pickfix' });
  { const cf = s.el.querySelector('#curfilter'); if (cf) enhanceSelect(cf, { title: 'Currency' }); const kf = s.el.querySelector('#kindfilter'); if (kf) enhanceSelect(kf, { title: 'Category' }); }   // the app's own list, not the phone's
  const draw = () => {
    const q = s.el.querySelector('#acq').value.trim().toLowerCase();
    { const cf = s.el.querySelector('#curfilter'); if (cf) cf.value = q ? '' : chip; }
    const inKind = (a) => !kind || kindOf(a) === kind;
    const hit = list.filter((a) => inKind(a) && (q ? `${a.name} ${accLabel(a)} ${typeNames[a.type] || a.type} ${a.cur} ${a.exchange || ''} ${a.wallet || ''}`.toLowerCase().includes(q) : !chip || a.cur === chip));
    const invFirst = INV(db.accounts.find((a) => a.id === selected)) || INV(db.accounts.find((a) => a.id === skip)) || /^#\/invest/.test(location.hash);
    const order = invFirst ? ['bank', 'cash', 'ewallet', 'ic', ...Object.keys(typeNames).filter((k) => !['bank', 'cash', 'ewallet', 'ic'].includes(k))] : Object.keys(typeNames), groups = new Map();
    const gk = (a) => (a.exchange ? `\u0001${a.exchange}` : a.type);   // by platform first (its assets listed together, whatever the wallet), the account type for the rest
    for (const a of hit) { const k = gk(a); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
    const html = [...groups.entries()].sort((x, y) => { const ix = (k) => (k.startsWith('\u0001') ? (invFirst ? -1 : 99) : order.indexOf(k)), mine = (k) => (k.startsWith('\u0001') && selected && db.accounts.some((a) => a.id === selected && `\u0001${a.exchange}` === k) ? 0 : 1); return ix(x[0]) - ix(y[0]) || mine(x[0]) - mine(y[0]) || x[0].localeCompare(y[0]); }).map(([t, as]) =>
      `<h3>${t.startsWith('\u0001') ? `${platIcon(t.slice(1), 'xs')}` : ''}${esc(t.startsWith('\u0001') ? t.slice(1) : (typeNames[t] || t))}</h3><div class="rows plain">${as.sort((x, y) => (y.id === selected) - (x.id === selected) || x.name.localeCompare(y.name)).map((a) =>
        acctRow(a, { selected, skip, bal, bare: t.startsWith('\u0001') })).join('')}</div>`).join('');
    // platforms that do not hold this coin yet: picking one makes the line for it
    const rest = more.filter((m) => !q || `${m.label} ${coin}`.toLowerCase().includes(q));
    const moreHtml = rest.length ? `<h3>Other Platforms</h3><div class="rows plain">${rest.map((m) => button({ kind: 'plain', cls: 'row cur', attr: { 'data-more': String(more.indexOf(m)) }, html: `${platIcon(m.label, 'xs')}<span class="rmain"><strong>${esc(m.label)}</strong><small>No ${esc(coin)} here yet. It is added when you choose it.</small></span>` })).join('')}</div>` : '';
    s.el.querySelector('#aclist').innerHTML = html + moreHtml || '<p class="empty">No account matches. Try another name or currency.</p>';
  };
  s.el.querySelector('#acq').addEventListener('input', draw);
  s.el.addEventListener('change', (e) => { if (e.target.id === 'curfilter') { chip = e.target.value; draw(); } if (e.target.id === 'kindfilter') { kind = e.target.value; draw(); } });
  s.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-addnew]')) { s.close(); add.run(); return; }
    const m = e.target.closest('[data-more]'); if (m) { s.close(); more[+m.dataset.more].run(); return; }
    const r = e.target.closest('[data-id]'); if (r) { s.close(); onPick(r.dataset.id); }
  });
  draw();
}
