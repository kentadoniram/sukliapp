// Remember where the backup goes. Chrome and Edge (desktop, and Android where supported) let a page keep a folder handle; it is stored here in the
// browser (its own small IndexedDB, never inside the backup file) and the next backup is written straight into that folder, for example a Google Drive folder.
// Without folder support (iPhone Safari, Firefox) the Share and Download buttons still work as before; those browsers cannot remember a folder.
import { ACT, toast } from './ui.js';

const DB = 'sukli-handles', STORE = 'h', KEY = 'backup-folder', PICKER_ID = 'sukli-backup';
export const folderSupported = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
const saveSupported = () => typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function' && !navigator.webdriver;   // automated browsers cannot answer a native dialog
let cached = null;                       // the folder handle, once loaded
export const folderName = () => (cached ? cached.name : '');

const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idb = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction(STORE, mode), q = fn(tx.objectStore(STORE)); tx.oncomplete = () => { db.close(); res(q && q.result); }; tx.onerror = () => { db.close(); rej(tx.error); }; }); };
export async function loadFolder() { try { cached = (await idb('readonly', (s) => s.get(KEY))) || null; } catch { cached = null; } return cached; }
const keep = async (h) => { cached = h; try { await idb('readwrite', (s) => (h ? s.put(h, KEY) : s.delete(KEY))); } catch { /* the folder is a convenience; saving still works without it */ } window.dispatchEvent(new Event('sukli-render')); };

async function writeInto(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true }), w = await fh.createWritable();
  await w.write(new Blob([text], { type: 'application/json' })); await w.close();
}
// where a backup file goes: 'folder' (the remembered folder), 'picker' (a save dialog that opens at the last place used), or null so the caller downloads it
// Must be called from a tap, because the browser asks for permission to the folder again after it has been closed for a while.
export async function saveBackupFile(name, text) {
  if (cached) {
    try {
      let p = await cached.queryPermission({ mode: 'readwrite' });
      if (p !== 'granted') p = await cached.requestPermission({ mode: 'readwrite' });
      if (p === 'granted') { await writeInto(cached, name, text); return { where: 'folder', folder: cached.name }; }
    } catch (e) { if (e && e.name === 'AbortError') return { where: 'cancel' }; /* folder moved or removed: fall through to the dialog */ }
  }
  if (saveSupported()) {
    try {
      const fh = await window.showSaveFilePicker({ id: PICKER_ID, startIn: 'documents', suggestedName: name, types: [{ description: 'Sukli backup', accept: { 'application/json': ['.json'] } }] });
      const w = await fh.createWritable(); await w.write(new Blob([text], { type: 'application/json' })); await w.close();
      return { where: 'picker', folder: '' };
    } catch (e) { if (e && e.name === 'AbortError') return { where: 'cancel' }; }
  }
  return { where: null };
}
ACT['backup-folder'] = async () => {
  if (!folderSupported()) { toast('This browser cannot remember a folder. Use Share backup, or open Sukli in Chrome or Edge.', { ms: 7000 }); return; }
  try { const h = await window.showDirectoryPicker({ id: PICKER_ID, mode: 'readwrite', startIn: 'documents' }); await keep(h); toast(`Backups will be saved to "${h.name}".`); }
  catch (e) { if (!e || e.name !== 'AbortError') toast('Could not use that folder. Pick another one.'); }
};
ACT['backup-folder-forget'] = async () => { await keep(null); toast('Backup folder forgotten. The next backup will ask where to save.'); };
