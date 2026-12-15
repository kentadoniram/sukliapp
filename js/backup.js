// Local backup reminder. A web page cannot save files by itself, so Sukli reminds you at the time you choose
// (when the app is open) and one tap downloads the backup. Turning the app into an Android app later can make this automatic.
import { button, textField, selectField } from './components.js';
import { DAY_MS, HOUR_MS } from './time.js';
import { get, commitQuiet } from './core.js';
import { ACT, esc } from './ui.js';
import { folderName, folderSupported, loadFolder } from './backupfolder.js';

const DEF = { mode: 'daily', time: '20:00' };
export const backupCfg = (db) => ({ ...DEF, ...(db.settings.backupRemind || {}) });

// due = past the chosen time with no backup since. The popup also waits out "Not now" (snooze); the Notifications list does not, so a dismissed reminder is still there.
export function backupDue(db, now = new Date(), ignoreSnooze = false) {
  const c = backupCfg(db);
  if (c.mode === 'off') return false;
  const [h, m] = String(c.time).split(':').map(Number);
  const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 0, m || 0);
  if (now < slot) return false;
  if (!ignoreSnooze && now.getTime() < (db.settings.backupSnooze || 0)) return false;
  const last = db.settings.lastLocalBackup || 0;
  if (last >= slot.getTime()) return false;
  return c.mode === 'daily' || now.getTime() - last > 7 * DAY_MS;
}

// The reminder is a pop-up over the page (not a bar in it), so it never pushes cards or buttons down. "Not now" or a tap outside snoozes it and it waits in Notifications.
let bn = null;
const later = () => { commitQuiet((d) => { d.settings.backupSnooze = Date.now() + 3 * HOUR_MS; }); nudge(); window.dispatchEvent(new Event('sukli-render')); };
function nudge() {
  if (bn) { bn.remove(); bn = null; }
  if (!backupDue(get())) return;
  bn = document.createElement('div');
  bn.id = 'backupnudge'; bn.className = 'scrim nudgebg';
  bn.innerHTML = `<div class="sheet nudge" role="alertdialog" aria-modal="true" aria-label="Time to back up">
    <i class="nudgeic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></i>
    <strong>Time to back up</strong><small>Save a copy of your data so nothing is lost.</small>
    <div class="btnrow">${button({ label: 'Download', kind: 'primary', act: 'export-json' })}${button({ label: 'Not now', kind: 'ghost', act: 'backup-later' })}</div>
    <small class="muted">Not now keeps it in Notifications.</small></div>`;
  bn.addEventListener('click', (e) => { if (e.target === bn) later(); });
  document.body.appendChild(bn);
}
export function initBackup() {
  loadFolder().then((h) => { if (h) window.dispatchEvent(new Event('sukli-render')); });   // the remembered folder (backupfolder.js)
  const orig = ACT['export-json'];
  ACT['export-json'] = (...a) => { if (orig) orig(...a); commitQuiet((d) => { d.settings.lastLocalBackup = Date.now(); }); nudge(); window.dispatchEvent(new Event('sukli-render')); };
  ACT['backup-later'] = later;
  document.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.bk; if (!k) return;
    commitQuiet((d) => { d.settings.backupRemind = { ...(d.settings.backupRemind || {}), [k]: e.target.value }; d.settings.backupSnooze = 0; });
    nudge();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) nudge(); });
  setInterval(nudge, 10 * 60 * 1000);   // also at the chosen time if the app stays open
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
