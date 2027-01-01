// App shell: routing, tab bar, first-run screen, service worker, auto-backup hook.
import { addCfg, startKind, KIND_META } from './addset.js';
import { MIN_MS } from './time.js';
import { button } from './components.js';
import { applyTypes } from './accpage.js';
import { setNameRules } from './merchants.js';
import { initBackup } from './backup.js';
import './suggest.js';
import { memoRev, load, get, subscribe, commit, seedCategories, balances, reviewCount, latestMonth, thisMonth, monthOf, priv, undoLoad, appMode } from './core.js';
import { importBluecoins } from './importer.js';
import { scheduleSync, onStatus } from './drive.js';
import './feedback.js';
import './borrowing.js';
import { cloudSchedule, cloudInit, onCloudStatus, handleOAuthReturn } from './cloud.js';
import { invTabs, setSec, INV } from './invnav.js';
import { currentPlatform } from './invest.js';
import { home, ledger, review, accounts, reports, settings, bindLedger, bindSettings, openAccountSetup, ui, fillDeferred, tabIds, TAB_DEFS, setLookMode } from './screens.js';
import { openEntry } from './entry.js';
import { calendar, budget, cashflow, categories, outlook } from './views.js';
import { accountSettings } from './acctset.js';
import { ACT, ic, toast, $ } from './ui.js';
import { initIconStyle } from './icstyle.js';
import { initAppearance, applyHide, applyLook } from './appearance.js';
import { runEarn, earnDue, syncEarnRates } from './earn.js';
import { autoEnhance, enhanceAll } from './picker.js';
import { postInterest, postDebtInterest, hasDebtInt, interestDrift } from './finance.js';
import { hasRate } from './interest.js';
import { ratesInit } from './rates.js';
import { initGestures } from './gestures.js';
import { welcomeHtml } from './welcome.js';
import { bin, autoPurge } from './bin.js';
import { styleguide } from './styleguide.js';
import { modelguide } from './modelguide.js';
import { modelslab } from './modelslab.js';
import { itemprices } from './itemprices.js';
import { rateCompare, bindRateCompare } from './ratecompare.js';
import { analytics } from './analytics.js';
import { investments } from './invest.js';
import { debts } from './debts.js';
import { owed } from './owed.js';
import { reimburse } from './reimburse.js';
import { savings } from './savings.js';
import { spend } from './spendgroups.js';
import { trips } from './trips.js';
import './walletscan.js';
import './scan.js';
import './compare.js';
import './loans.js';
import './loanwizard.js';
import './trades.js';
import './futures.js';
import './fxreport.js';
import { summary } from './summaryview.js';
import { commitQuiet } from './core.js';
import { pendingConversions, addConversions } from './p2p.js';
// conversions saved as plain transfers (older entries, imports, restores) get their gain and loss details
const settleConversions = () => { if (pendingConversions(get()).length) { let n = 0; commitQuiet((d) => { n = addConversions(d); }); if (n) queue(); } };

// the same place in the other area: Home tab -> Investments section (the way back is the Home button of each section)
const HOME_TO_INV = { home: 'overview', calendar: 'calendar', accounts: 'accounts' }, INV_TO_HOME = { calendar: 'calendar', accounts: 'accounts' };
let areaSwitched = false, areaFrom = '';
document.addEventListener('click', (e) => {   // the Home / Investments switch keeps you on the same tab: Calendar to Calendar, Accounts to Accounts, Home to Overview
  const a = e.target.closest && e.target.closest('.areasw a, #tabs a[href="#/invest"]'); if (!a) return;
  const to = (a.getAttribute('href') || '').replace(/^#\/?/, ''), cur = location.hash.replace(/^#\/?/, '').split('?')[0];
  if (to === 'invest' && cur !== 'invest') { areaSwitched = true; areaFrom = cur || 'home'; }   // remembered here, so it also works right after the app was opened on that screen (no earlier route)
  if (to === 'home' && cur === 'invest' && INV_TO_HOME[INV.sec]) { e.preventDefault(); location.hash = '#/' + INV_TO_HOME[INV.sec]; }
}, true);
const routes = { home, summary, ledger, review, accounts, reports, settings, calendar, budget, cashflow, categories, accountset: accountSettings, outlook, bin, analytics, invest: investments, debts, owed, reimburse, savings, spend, trips, styleguide, modelguide, modelslab, itemprices, rates: () => { setTimeout(() => bindRateCompare(document), 30); return rateCompare(); } };
let lastRoute = null, pending = false, lastHtml = '', lastTabs = '';
// remember where you were on each screen so Back returns there instead of the top
const seen = new Map(), stack = []; let curKey = '', backTo = null;
window.addEventListener('scroll', () => { if (curKey) seen.set(curKey, window.scrollY); }, { passive: true });
window.addEventListener('hashchange', () => { const k = location.hash || '#/home'; if (k === stack[stack.length - 2]) { stack.pop(); backTo = seen.get(k) ?? 0; } else { if (stack[stack.length - 1] !== k) stack.push(k); backTo = null; } });

function firstRunOld() {
  return `<section class="welcome">
    <h1>Welcome to Sukli</h1>
    <p class="lede">Sukli helps you see where your money goes, so there are fewer surprises at the end of the month. You do not need to know anything about finance. Your data stays on this phone.</p>
    <ol class="steps3">
      <li><b>Say where your money is.</b><span>Your wallet, a bank account, or an e-wallet like GCash or PayPay. Each one is called an <em>account</em>. Type how much is in it today.</span></li>
      <li><b>Write down what you spend and earn.</b><span>Tap the round <b>+</b> button each time you pay for something or get paid. Each one is called an <em>entry</em>. It takes a few seconds.</span></li>
      <li><b>Look at Home.</b><span>You will see what came in, what went out, and which kind of spending is biggest.</span></li></ol>
    ${button({ label: 'Start: add my first account', kind: 'primary', cls: 'wide', act: 'start-empty' })}
    <p class="hint center">Takes about a minute. You can change everything later.</p>
    <div class="or"><span>already use another app?</span></div>
    <label class="btn ghost wide filebtn">I use Bluecoins: import my CSV file<input type="file" id="first-file" accept=".csv,text/csv" hidden></label>
    <p class="hint">Importing keeps your accounts, balances, categories and every entry, including transfers between currencies.</p></section>`;
}
function firstRun() { return welcomeHtml(firstRunOld()); }
ACT['start-empty'] = () => { commit((d) => seedCategories(d)); ACT['acct-new'](); };

function tabs(route) {
  const ids = appMode(get()) === 'simple' ? ['home', 'ledger'] : tabIds(get()), half = Math.ceil(ids.length / 2);
  const t = route === 'invest' ? invTabs(currentPlatform(get())) : ids.map((id) => [id, TAB_DEFS[id][0], TAB_DEFS[id][1]]); if (route !== 'invest') t.splice(half, 0, null);
  const n = reviewCount(get());
  return t.map((x) => x === null
    ? `${(() => { const db = get(), c = addCfg(db), k = route === 'invest' ? null : startKind(db), m = k && KIND_META[k], lab = c.fab === 'type' && m; return button({ html: lab ? `${ic('plus')}<small>${m.label}</small>` : `${ic('plus')}`, kind: 'plain', cls: `fab${route === 'invest' ? ' inv' : ''}${lab ? ` fabk ${m.cls}` : ''}`, act: 'add', aria: lab ? `Add an entry. It opens as ${m.label}` : 'Add an entry' }); })()}`
    : typeof x === 'string' ? x : `<a href="#/${x[0]}" class="${route === x[0] ? 'on' : ''}" ${route === x[0] ? 'aria-current="page"' : ''}>${ic(x[2])}<span>${x[1]}</span>${x[0] === 'home' && n ? `<em class="dot" aria-label="${n} to check"></em>` : ''}</a>`).join('');
}

// the model screens run real calculations on all your entries: draw a short "Calculating" card first so the tap answers at once, then the real page
const DEFER = new Set(['modelslab', 'modelguide']), warm = new Set();
const needWait = (route) => { const k = `${route}:${memoRev()}`; if (route !== lastRoute) warm.delete(k); return !warm.has(k); };   // arriving on the screen always shows the card first; later redraws of it (data unchanged) do not
const waitCard = (route) => { setTimeout(() => { warm.add(`${route}:${memoRev()}`); window.dispatchEvent(new Event('sukli-render')); }, 40); return '<section class="card"><p class="hint">Calculating on your own data…</p></section>'; };
function render() {
  applyTypes(get().settings);
  setNameRules(get().settings.nameRules);
  pending = false;
  applyHide();
  const db = get();
  document.body.classList.toggle('simple', appMode(db) === 'simple'); setLookMode(appMode(db) === 'simple');
  const route = (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
  const fn = routes[route] || home;
  const empty = !db.accounts.length && !db.txs.length;
  const key = location.hash || '#/home';
  if (!stack.length) stack.push(key);
  const y = key === curKey ? window.scrollY : 0;
  const ae = document.activeElement;
  if (route === lastRoute && route === 'settings' && ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && document.getElementById('view').contains(ae)) return;
  document.getElementById('view').dataset.screen = route;
  document.body.dataset.area = route === 'invest' ? 'invest' : 'main';   // Theme 1 tints the Investments area so you can tell it from Home
  // pressing the Home / Investments switch (or the Investments tab) from a Home tab lands on the matching section (Calendar to Calendar, Accounts to Accounts, Home to Overview); from anywhere else, Overview
  if (route === 'invest' && !INV.keep && (areaSwitched || (lastRoute && lastRoute !== 'invest'))) setSec((areaSwitched && HOME_TO_INV[areaFrom || lastRoute]) || 'overview');
  areaSwitched = false; areaFrom = '';
  if (route === 'invest') INV.keep = false;   // coming into Investments always lands on Overview
  // draw only what changed: when the new page is exactly the one already on screen, leave it alone (no repaint, no flash)
  const viewEl = document.getElementById('view'), tabsEl = document.getElementById('tabs'), raw = empty && route !== 'settings' ? firstRun() : DEFER.has(route) && needWait(route) ? waitCard(route) : fn(db), html = raw.replace(/\b(skg|sk-?g|spk)\d+\b/g, '$1#'), tabHtml = tabs(route), sameScreen = route === lastRoute && key === curKey;
  const redrawn = !(sameScreen && html === lastHtml && viewEl.childNodes.length); if (redrawn) { viewEl.innerHTML = raw; lastHtml = html; enhanceAll(viewEl); }
  // moving between tabs only changes which one is lit: move the highlight, keep the bar (no icon redraw, no flash)
  const tabKey = (h) => h.replace(/ class="on"/g, ' class=""').replace(/\s*aria-current="page"/g, '').replace(/\s+>/g, '>');
  if (tabHtml !== lastTabs || !tabsEl.childNodes.length) {
    if (lastTabs && tabsEl.childNodes.length && tabKey(tabHtml) === tabKey(lastTabs)) { tabsEl.querySelectorAll('a').forEach((a) => { const on = a.dataset.v ? a.dataset.v === INV.sec : a.getAttribute('href') === '#/' + route; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
    else tabsEl.innerHTML = tabHtml;
    lastTabs = tabHtml;
  }
  document.getElementById('tabs').hidden = empty && route !== 'settings';
  if (redrawn && route === 'ledger') bindLedger();
  if (redrawn && route === 'settings') bindSettings();
  const ff = document.getElementById('first-file');
  if (redrawn && ff) ff.onchange = async () => {
    const file = ff.files[0]; if (!file) return;
    try {
      let st; const text = await file.text();
      commit((d) => { seedCategories(d); st = importBluecoins(d, text); });
      showLatest();
      toast(`Imported ${st.added} entries and ${st.accounts} accounts.`, { ms: 7000 });
      openAccountSetup();
    } catch (e) { toast(e.message, { ms: 9000 }); }
  };
  const changed = route !== lastRoute || key !== curKey;
  if (changed && redrawn && lastRoute) { viewEl.classList.remove('vin'); void viewEl.offsetWidth; viewEl.classList.add('vin'); }   // a short fade so a new screen eases in
  const target = changed ? (backTo ?? 0) : y;
  curKey = key; backTo = null;
  if (changed) { lastRoute = route; document.title = 'Sukli'; }
  window.scrollTo(0, target);
  // cards drawn a moment later change the page height, so put the scroll position back once they are in
  if (redrawn && route === 'home' && !(empty)) fillDeferred(db, () => { if (curKey === key) window.scrollTo(0, target); });
}
// if this month has nothing yet (for example right after importing an older export), open the latest month with data
export function showLatest() {
  const db = get();
  if (!db.txs.some((t) => !t.deleted && monthOf(t.date) === thisMonth())) ui.month = latestMonth(db);
}
// post any interest days that have passed (no-op unless an account has a rate)
function runInterest() {
  let n = 0;
  commitQuiet((d) => { syncEarnRates(d); });
  if (earnDue(get())) commitQuiet((d) => { const m = runEarn(d); n += m.subs + m.hours + m.days; });
  if (!get().accounts.some((a) => !a.deleted && (hasRate(a) || hasDebtInt(a)))) return n;
  commitQuiet((d) => { const redo = interestDrift(d), m = postInterest(d, undefined, redo); n += m.length + (m.redone || 0) + postDebtInterest(d).length; });
  return n;
}
// an old entry was added, edited or deleted: work interest out again from that day now, not at the next minute or the next time the app opens
let settleT = 0;
const settleInterest = () => { clearTimeout(settleT); settleT = setTimeout(() => { try { if (runInterest()) queue(); } catch { /* the next run tries again */ } }, 400); };
const queue = () => { if (!pending) { pending = true; requestAnimationFrame(render); } };

(async function boot() {
  initAppearance(); initIconStyle(); autoEnhance();
  await load();
  const oauthMsg = await handleOAuthReturn();
  runInterest();
  settleConversions();
  const sweepNow = () => import('./cryptoloan.js').then((m) => { if (m.sweepLoans().length) queue(); }).catch(() => {});
  sweepNow(); setInterval(sweepNow, MIN_MS);
  import('./tokens.js').then((m) => { if (m.ensureUsdt()) queue(); }).catch(() => {});
  setTimeout(() => { import('./geo.js').then((m) => m.backfillAddresses(6)).then((n) => { if (n) queue(); }).catch(() => {}); }, 6000);
  initBackup();
  showLatest();
  subscribe(() => { queue(); scheduleSync(); cloudSchedule(); settleInterest(); settleConversions(); });
  window.addEventListener('hashchange', queue);
  // tapping the tab you are already on takes you back to the top of it
  document.getElementById('tabs').addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#/"]'); if (!a) return;
    const here = (location.hash || '#/home').split('?')[0], to = a.getAttribute('href').split('?')[0];
    if (here === to || (here === '#/' && to === '#/home')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
  window.addEventListener('sukli-render', queue);
  window.addEventListener('sukli-latest', () => { showLatest(); queue(); });
  onStatus((s) => { const el = document.getElementById('syncstatus'); if (el) el.textContent = s.text; });
  onCloudStatus((s) => { const el = document.getElementById('cloudstatus'); if (el) el.textContent = s.text; });
  // Android: the keyboard covers the bottom of the screen. Follow the visible area so a sheet and its Save button stay above the keyboard.
  if (window.visualViewport) {
    const vv = window.visualViewport, root = document.documentElement;
    const fit = () => { const kb = window.innerHeight - vv.height > 120; root.classList.toggle('kb', kb); root.style.setProperty('--vvh', vv.height + 'px'); root.style.setProperty('--vvt', vv.offsetTop + 'px'); };
    // iPhone: while a field on the page (Settings, filters) has the keyboard open, the bottom tabs would ride up the screen. Hide them until the keyboard is gone, then put the page back at its true position.
    const editable = (el) => !!(el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea,select'));
    let typingTimer = 0;
    const settle = () => { clearTimeout(typingTimer); typingTimer = setTimeout(() => { if (editable(document.activeElement)) return; root.classList.remove('typing'); try { window.scrollTo(window.scrollX, window.scrollY); } catch { /* old browser */ } fit(); const t = document.querySelector('.tabs'); if (t) { t.style.transform = 'translateZ(0)'; requestAnimationFrame(() => { t.style.transform = ''; }); } }, 200); };
    document.addEventListener('focusin', (e) => { if (editable(e.target) && !e.target.closest('.sheet')) { clearTimeout(typingTimer); root.classList.add('typing'); } });
    document.addEventListener('focusout', settle);
    vv.addEventListener('resize', () => { if (!root.classList.contains('typing') || !editable(document.activeElement)) settle(); });
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
    // bring a field into view only when it is really hidden (by the keyboard or the edge), and without animation: a smooth scroll while the iPhone keyboard opens leaves taps landing one row off
    document.addEventListener('focusin', (e) => { if (e.target && e.target.closest && e.target.closest('.sheet')) setTimeout(() => { try { const t = e.target, r = t.getBoundingClientRect(), sb = t.closest('.sheet-body'), sr = sb ? sb.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      const bottom = Math.min(vv.offsetTop + vv.height, sr.bottom) - 64, top = Math.max(sr.top, vv.offsetTop) + 4;
      if (r.top >= top && r.bottom <= bottom) return; t.scrollIntoView({ block: 'nearest', behavior: 'auto' }); } catch { /* old browser */ } }, 250); });
  }
  render();
  if (oauthMsg) toast(oauthMsg, { ms: 9000 });
  import('./glance.js').then((m) => m.glanceOnOpen()).catch(() => {});
  cloudInit();
  ratesInit(); initGestures(); autoPurge(); undoLoad();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && runInterest()) queue(); });
  setInterval(() => { try { if (document.visibilityState === 'visible' && earnDue(get()) && runInterest()) queue(); } catch { /* next minute */ } }, MIN_MS);
  setInterval(() => { try { if (document.visibilityState === 'visible' && new Date().getHours() === 23 && new Date().getMinutes() >= 55 && runInterest()) queue(); } catch { /* try again next minute */ } }, MIN_MS);
  window.sukli = { get, commit, openEntry, ui, balancesNow: () => balances(get()) };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
