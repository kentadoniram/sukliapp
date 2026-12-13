// Local backup reminder. A web page cannot save files by itself, so Sukli reminds you at the time you choose
// (when the app is open) and one tap downloads the backup. Turning the app into an Android app later can make this automatic.
import { button, textField, selectField } from './components.js';
import { DAY_MS, HOUR_MS } from './time.js';
import { get, commitQuiet } from './core.js';
import { ACT, esc } from './ui.js';
import { folderName, folderSupported, loadFolder } from './backupfolder.js';

const DEF = { mode: 'daily', time: '20:00' };
export const backupCfg = (db) => ({ ...DEF, ...(db.settings.backupRemind || {}) });

export function backupDue(db, now = new Date()) {
  const c = backupCfg(db);
  if (c.mode === 'off') return false;
  const [h, m] = String(c.time).split(':').map(Number);
  const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 0, m || 0);
  if (now < slot) return false;
  if (now.getTime() < (db.settings.backupSnooze || 0)) return false;
  const last = db.settings.lastLocalBackup || 0;
  if (last >= slot.getTime()) return false;
  return c.mode === 'daily' || now.getTime() - last > 7 * DAY_MS;
}

// The reminder is the first thing on the page, not a bar floating over it, so it never covers a button. It scrolls away with the page.
let bn = null;
const place = () => { const v = document.getElementById('view'); if (bn && v && v.firstElementChild !== bn) v.prepend(bn); };
function nudge() {
  if (bn) { bn.remove(); bn = null; }
  if (!backupDue(get())) return;
  bn = document.createElement('div');
  bn.id = 'backupnudge'; bn.className = 'nudge'; bn.setAttribute('role', 'status');
  bn.innerHTML = `<i class="nudgeic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></i>
    <span><strong>Time to back up</strong><small>Save a copy of your data.</small></span>
    ${button({ label: 'Download', kind: 'primary', size: 'sm', act: 'export-json' })}${button({ html: '✕', kind: 'plain', cls: 'iconbtn nudgex', act: 'backup-later', aria: 'Remind me later', title: 'Remind me later' })}`;
  place();
}
export function initBackup() {
  loadFolder().then((h) => { if (h) window.dispatchEvent(new Event('sukli-render')); });   // the remembered folder (backupfolder.js)
  const orig = ACT['export-json'];
  ACT['export-json'] = (...a) => { if (orig) orig(...a); commitQuiet((d) => { d.settings.lastLocalBackup = Date.now(); }); nudge(); };
  ACT['backup-later'] = () => { commitQuiet((d) => { d.settings.backupSnooze = Date.now() + 3 * HOUR_MS; }); nudge(); };
  document.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.bk; if (!k) return;
    commitQuiet((d) => { d.settings.backupRemind = { ...(d.settings.backupRemind || {}), [k]: e.target.value }; d.settings.backupSnooze = 0; });
    nudge();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) nudge(); });
  setInterval(nudge, 10 * 60 * 1000);   // also at the chosen time if the app stays open
  const v = document.getElementById('view'); if (v) new MutationObserver(place).observe(v, { childList: true });   // a redraw of the page puts it back on top
  nudge();
}
export const backupSection = (db) => {
  const c = backupCfg(db), last = db.settings.lastLocalBackup;
  return `<section><h2>Backup Reminder</h2><p class="hint">${last ? 'Last download: ' + esc(new Date(last).toLocaleString()) + '. ' : 'No backup downloaded yet. '}A reminder appears when the app is open after the time you choose.</p>
    <div class="bkrow">${selectField({ label: 'Remind me', cls: 'inline', aria: null, attr: { 'data-bk': 'mode' }, optionsHtml: [['daily', 'Every day'], ['weekly', 'Every week'], ['off', 'Never']].map(([v, l]) => `<option value="${v}" ${c.mode === v ? 'selected' : ''}>${l}</option>`).join('') })}
    ${textField({ label: 'At', type: 'time', value: c.time, cls: 'inline', attr: { 'data-bk': 'time', 'data-noclear': '1' } })}</div>
    <div id="bkfolder" class="bkrow"><p class="hint">${folderName() ? `Backups are saved to the folder <b>${esc(folderName())}</b>.` : folderSupported() ? 'No backup folder chosen. Choose one (for example a Google Drive folder) and every backup goes straight into it.' : 'This browser cannot remember a folder. Use Save backup file or Share.'}</p>
      ${folderSupported() ? button({ label: folderName() ? 'Change folder' : 'Choose backup folder', kind: 'ghost', act: 'backup-folder' }) : ''}${folderName() ? button({ label: 'Forget folder', kind: 'ghost', act: 'backup-folder-forget' }) : ''}</div></section>`;
};
