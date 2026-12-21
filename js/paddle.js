// The PaddleOCR reader, shaped like the Tesseract worker (recognize(canvas) -> { data }) so the scanner can use either.
export const paddleSupported = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof WebAssembly === 'object' && typeof createImageBitmap === 'function';

export async function paddleEngine(onStatus = () => {}) {
  const w = new Worker(new URL('./paddleworker.js', import.meta.url), { type: 'module' }); let seq = 0; const wait = new Map();
  const fail = (msg) => { for (const [, p] of wait) p.rej(new Error(msg)); wait.clear(); };
  w.onmessage = (e) => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.ok ? p.res(e.data.data) : p.rej(new Error(e.data.error)); };
  w.onerror = (e) => fail(e.message || 'the reader stopped');
  const call = (msg, tr = []) => new Promise((res, rej) => { const id = ++seq; wait.set(id, { res, rej }); w.postMessage({ id, ...msg }, tr); });
  onStatus('Loading the reader…');
  try { await call({ type: 'init' }); } catch (err) { w.terminate(); throw err; }
  return {
    kind: 'paddle',
    async recognize(canvas) {
      const g = canvas.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, canvas.width, canvas.height);
      return { data: await call({ type: 'read', buf: im.data.buffer, w: canvas.width, h: canvas.height }, [im.data.buffer]) };
    },
    async setParameters() { /* Tesseract only */ },
    async terminate() { w.terminate(); fail('the reader was closed'); },
  };
}
