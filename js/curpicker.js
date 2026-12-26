// Currency picker: favourites on top, search through every currency, pick one to add it to the quick list.
import { get, commit, allCurrencies, curName, ensureCurrency, CUR, CRYPTO, platformOf } from './core.js';
import { esc, sheet } from './ui.js';
import { picHtml, isImg } from './pictures.js';
import { COIN_COLORS, OWN_BADGE } from './palette.js';
import { bgStyle } from './dyn.js';
import { button, selectField } from './components.js';

// every fiat currency belongs to a country: search "japan" or "thailand" and flags make the list easy to scan
const REGION = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return { of: () => '' }; } })();
const ISO = (() => { try { return new Set(Intl.supportedValuesOf('currency')); } catch { return new Set(); } })();
const regionOf = (c) => { if (c === 'EUR') return 'EU'; if (!ISO.has(c) || c[0] === 'X') return ''; const r = c.slice(0, 2); return REGION.of(r) === r ? '' : r; };
export const flagOf = (c) => { const r = regionOf(c); return r ? String.fromCodePoint(...[...r].map((ch) => 127397 + ch.charCodeAt(0))) : ''; };
// coins get a small round badge in their own colour, so USDT, USDC, BTC… are easy to tell apart from money (fiat) at a glance
const COIN_LOGOS = new Set(('1inch aave ach ada akt algo ape apt ar arb astr ath atom audio avax axs bat bch bera blast blur bnb bsv btc cake cbbtc celo cfx chz comp cro crv dai dash doge dot dydx egld enj ens eos etc eth ethw eurc fdusd fet fil flow flr ftm fxs gala glmr gmx gno grt gt hbar hot ht icp imx inj iota jst jup kaia kas kava kcs knc ksm kuji ldo leo link lpt lrc ltc luna lunc mana matic mina mkr mnt move msol mx near neo ocean okt one op ordi paxg pendle pepe pi pol pyth pyusd qtum ray render rose rpl rune rvn s sand sats sei shib snx sol sonic ssv storj strk stx sui sun sushi tao tfuel theta tia ton trx tusd uni usdc usdd usde usdt vet waves wbt wbtc win wld xaut xdc xec xlm xmr xrp xtz yfi zec zen zil zk zrx').split(' '));   /* real logos in vendor/coins (open-licence web3icons pack) */
// exchange tokens and coins with no logo on file are still crypto, never fiat: Bitget Token (BGB), OKB, Mantle (MNT)…
const COIN_EXTRA = new Set('bgb okb mnt leo wbt bbsol rlusd hype sky ena ondo wld pengu bonk wif floki jto pyth jitosol msol'.split(' '));
// crypto when it is a known coin, a ticker saved as crypto, or any code that is not a real (ISO 4217) currency and is kept with coin decimals
export const isCoin = (c) => {
  const k = String(c || ''), lo = k.toLowerCase();
  if (COIN_LOGOS.has(lo) || COIN_EXTRA.has(lo) || CRYPTO.includes(k)) return true;
  if (ISO.has(k)) return false;   /* USD or JPY kept at an exchange is still money */
  const st = get().settings || {}, tk = (st.tickers || {})[k];
  if (tk && tk.assetType) return tk.assetType === 'crypto';
  if (((get().accounts) || []).some((a) => a.cur === k && a.type === 'crypto')) return true;
  return ((st.curDec || {})[k] || 0) > 2;
};
export const coinIcon = (c) => COIN_LOGOS.has(String(c || '').toLowerCase())
  ? `<img class="coin coinimg" src="vendor/coins/${esc(String(c).toLowerCase())}.svg" alt="${esc(c)}" title="${esc(c)}" width="24" height="24" loading="lazy" decoding="async">`
  : OWN_BADGE.has(String(c)) ? `<i class="coin tkr t1 own"${bgStyle(COIN_COLORS[c])} title="${esc(c)}" aria-hidden="true">${esc(c)}</i>`
  : /^USD|USD$/i.test(String(c || '')) ? `<i class="coin fiat usd usdlike f1" title="${esc(c)}" aria-hidden="true">$</i>`   /* a dollar-pegged coin with no logo on file: a neutral dollar badge, never a country flag */
  : (() => { const t = String(c || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || '?'; return `<i class="coin tkr t${t.length}" title="${esc(c)}" aria-hidden="true">${esc(t)}</i>`; })();   /* no logo on file: the ticker on a soft ring, in the app colour, never a made-up colour per coin */
// Money (fiat) gets a round badge with its own symbol, not a flag: Windows draws a flag emoji as two plain letters ("US" in a grey box), which is what the USD icon looked like
export const fiatIcon = (c) => { const k = String(c || '?').toUpperCase(), sym = ((CUR[k] || {}).sym || k).trim().slice(0, 3); return `<i class="coin fiat${k === 'USD' ? ' usd' : ''} f${sym.length}" title="${esc(c)}" aria-hidden="true">${esc(sym)}</i>`; };
export const curIcon = (c) => (isCoin(c) ? coinIcon(c) : fiatIcon(c));
const ALSO = { EUR: 'Europe Eurozone Germany France Italy Spain', USD: 'United States America USA', GBP: 'United Kingdom Britain England UK', USDT: 'tether dollar', USDC: 'circle dollar', CNY: 'China yuan renminbi', JPY: 'Japan yen' };
export const regionName = (c) => { const r = regionOf(c); if (!r) return ''; try { return REGION.of(r) || ''; } catch { return ''; } };
export const countryOf = (c) => { const r = regionOf(c); let n = ''; try { n = r ? REGION.of(r) || '' : ''; } catch { /* ignore */ } return ((ALSO[c] || '') + ' ' + n).trim(); };

// the one "which currency" dropdown for account lists: All, then Fiat and Crypto groups, so more currencies never widen the sheet
export function curFilter(curs, value = '') {
  const opt = (c) => `<option value="${esc(c)}"${c === value ? ' selected' : ''}>${esc(c)}${curName(c) && curName(c) !== c ? ` · ${esc(curName(c))}` : ''}</option>`;
  const grp = (label, list) => (list.length ? `<optgroup label="${label}">${list.slice().sort().map(opt).join('')}</optgroup>` : '');
  return selectField({ id: 'curfilter', cls: 'curfilter', aria: 'Currency', optionsHtml: `<option value=""${value ? '' : ' selected'}>All currencies</option>${grp('Fiat', curs.filter((c) => !isCoin(c)))}${grp('Crypto', curs.filter(isCoin))}` });
}

export const DEFAULT_FAVS = ['PHP', 'JPY', 'USD', 'USDT'];
export const favCurs = () => { const f = get().settings.favCurs; return Array.isArray(f) && f.length ? f : DEFAULT_FAVS; };
export function addFav(c) { commit((d) => { const f = [...(Array.isArray(d.settings.favCurs) && d.settings.favCurs.length ? d.settings.favCurs : DEFAULT_FAVS)]; if (!f.includes(c)) f.push(c); d.settings.favCurs = f; }); }

export function openCurrencyPicker(onPick, { title = 'Choose a currency', keep = true, fiatFirst = false } = {}) {
  const s = sheet(`<input type="search" id="curq" class="search" data-noclear="1" placeholder="Search currency or country: peso, Japan, THB, bitcoin…" autocomplete="off" autofocus><div id="curlist" class="curlist"></div>`, { title });
  const list = s.el.querySelector('#curlist');
  const row = (c) => `${button({ html: `<i class="badge sm coinbadge">${isCoin(c) ? coinIcon(c) : fiatIcon(c)}</i><span class="rmain"><strong>${c}</strong><small>${esc(curName(c))}${regionName(c) ? ' · ' + esc(regionName(c)) : ''}</small></span>`, kind: 'plain', cls: 'row cur', attr: { 'data-c': c } })}`;
  const draw = (q = '') => {
    q = q.trim().toLowerCase();
    const favs = favCurs();
    const match = (c) => !q || `${c} ${curName(c)} ${countryOf(c)}`.toLowerCase().includes(q);
    const byKind = (a, b) => (fiatFirst ? isCoin(a) - isCoin(b) : 0);   // fiatFirst: money currencies before coins, the order inside each kept
    const f = favs.filter(match).sort(byKind), rest = allCurrencies().filter((c) => !favs.includes(c) && match(c)).sort(byKind);
    const letters = [...new Set(rest.map((c) => c[0]))];
    const sect = (list) => (fiatFirst && !q ? [['Fiat currencies', list.filter((c) => !isCoin(c))], ['Crypto', list.filter(isCoin)]].filter(([, l]) => l.length).map(([h, l]) => `<h3>${h}</h3>${[...new Set(l.map((c) => c[0]))].map((L) => `<h4 class="letter">${L}</h4><div class="rows plain">${l.filter((c) => c[0] === L).map(row).join('')}</div>`).join('')}`).join('') : null);
    const others = q
      ? (rest.length ? `<h3>Matches</h3><div class="rows plain">${rest.map(row).join('')}</div>` : '')
      : sect(rest) || `<h3>Others</h3>${letters.map((L) => `<h4 class="letter">${L}</h4><div class="rows plain">${rest.filter((c) => c[0] === L).map(row).join('')}</div>`).join('')}`;
    list.innerHTML = (f.length ? `<h3>${q ? 'Quick list matches' : 'Quick list'}</h3><div class="rows plain">${f.map(row).join('')}</div>` : '') + others +
      (!f.length && !rest.length ? (/^[A-Za-z][A-Za-z0-9]{0,9}$/.test(q) ? `${button({ html: `<i class="badge sm">+</i><span class="rmain"><strong>Add ${esc(q.toUpperCase())}</strong><small>Use it as your own currency or coin</small></span>`, kind: 'plain', cls: 'row cur', attr: { 'data-new': q.toUpperCase() } })}<p class="hint">Not in the list. Add it as your own coin or currency.</p>` : '<p class="empty">Nothing matches. Try the currency name, its code or the country.</p>') : '');
  };
  draw();
  s.el.querySelector('#curq').addEventListener('input', (e) => draw(e.target.value));
  list.addEventListener('click', (e) => {
    const nb = e.target.closest('[data-new]');
    if (nb) { const code = nb.dataset.new; commit((d) => { ensureCurrency(d, code); }); if (keep) addFav(code); s.close(); onPick(code); return; }
    const b = e.target.closest('[data-c]'); if (!b) return;
    if (keep) addFav(b.dataset.c);
    s.close(); onPick(b.dataset.c);
  });
}

// The picture for one investment asset. Order: the picture you chose (never replaced) > the coin logo of its code > of its ticker >
// of a coin word in its name (an imported asset you renamed) > a neutral badge for dollar-pegged names > the flag/letter of the currency.
export function assetIcon(a, tickers = {}) {
  if (!a) return { html: '', coin: false };
  if (a.icon) return { html: picHtml(a.icon, 'wallet'), coin: isImg(a.icon), manual: true };
  const logo = (c) => COIN_LOGOS.has(String(c || '').toLowerCase());
  const tk = (tickers[a.cur] || {}).ticker;
  const ex = platformOf(a), words = String(a.name || '').toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w && w !== ex.toUpperCase());
  const hit = [a.cur, tk, ...words].find(logo);
  if (hit) return { html: coinIcon(hit), coin: true };
  if (CRYPTO.includes(a.cur) || tickers[a.cur] || (ex && !regionOf(a.cur)) || (ex && /^USD/.test(a.cur))) return { html: coinIcon(a.cur), coin: true };
  if (ex && words.some((w) => /^USD|USD$/.test(w))) return { html: coinIcon(words.find((w) => /^USD|USD$/.test(w))), coin: true };
  return isCoin(a.cur) ? { html: coinIcon(a.cur), coin: true } : { html: fiatIcon(a.cur), coin: true };
}
