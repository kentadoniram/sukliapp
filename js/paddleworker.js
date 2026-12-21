// PaddleOCR (PP-OCRv6) reading a photo inside the browser, in a worker so the screen stays alive. Nothing is uploaded.
// Steps: find the text lines (detector) -> read each one (recogniser, CTC) -> join boxes on the same row into lines.
import * as ort from '../vendor/ocr/paddle/ort.wasm.min.mjs';
const BASE = new URL('../vendor/ocr/paddle/', import.meta.url).href;
const DET_MAX = 1024, DET_THRESH = 0.3, BOX_THRESH = 0.6, UNCLIP = 1.5, REC_H = 48, REC_MAXW = 3200, BATCH = 6;
let det = null, rec = null, chars = null;

async function bytes(name) { const r = await fetch(BASE + name); if (!r.ok) throw new Error(`${name}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }
async function init() {
  if (det && rec && chars) return;
  ort.env.wasm.wasmPaths = BASE; ort.env.wasm.proxy = false;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const [d, r, c] = await Promise.all([bytes('PP-OCRv6_det_small.onnx'), bytes('PP-OCRv6_rec_small.onnx'), fetch(BASE + 'rec_chars.txt').then((x) => x.text())]);
  det = await ort.InferenceSession.create(d, opt); rec = await ort.InferenceSession.create(r, opt);
  chars = ['', ...c.split('\n'), ' '];   // index 0 is the CTC blank; the last class is the space
}

const canvasOf = (buf, w, h) => { const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf), w, h), 0, 0); return c; };
function scaled(src, sx, sy, sw, sh, dw, dh) {
  const c = new OffscreenCanvas(dw, dh), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.fillStyle = 'white'; g.fillRect(0, 0, dw, dh); g.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh); return g.getImageData(0, 0, dw, dh).data;
}

// ---- 1. where the text is ----
async function detect(src, w, h) {
  const k = Math.min(1, DET_MAX / Math.max(w, h)), nw = Math.max(32, Math.round(w * k / 32) * 32), nh = Math.max(32, Math.round(h * k / 32) * 32);
  const px = scaled(src, 0, 0, w, h, nw, nh), n = nw * nh, x = new Float32Array(3 * n);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];                 // the model was trained on BGR pictures
  for (let i = 0; i < n; i++) { x[i] = (px[i * 4 + 2] / 255 - mean[0]) / std[0]; x[n + i] = (px[i * 4 + 1] / 255 - mean[1]) / std[1]; x[2 * n + i] = (px[i * 4] / 255 - mean[2]) / std[2]; }
  const out = await det.run({ x: new ort.Tensor('float32', x, [1, 3, nh, nw]) }), p = out[Object.keys(out)[0]].data;
  const seen = new Uint8Array(n), stack = new Int32Array(n), boxes = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || p[s] <= DET_THRESH) continue;
    let top = 0, x0 = nw, x1 = 0, y0 = nh, y1 = 0, cnt = 0, sum = 0; stack[top++] = s; seen[s] = 1;
    while (top) {
      const i = stack[--top], cx = i % nw, cy = (i / nw) | 0; cnt++; sum += p[i];
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const ax = cx + dx, ay = cy + dy; if (ax < 0 || ay < 0 || ax >= nw || ay >= nh) continue;
        const j = ay * nw + ax; if (!seen[j] && p[j] > DET_THRESH) { seen[j] = 1; stack[top++] = j; }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (cnt < 10 || Math.min(bw, bh) < 3 || sum / cnt < BOX_THRESH) continue;
    const d = cnt * UNCLIP / (2 * (bw + bh)), fx = w / nw, fy = h / nh;          // the map shows a shrunk text area: grow it back
    const X0 = Math.max(0, Math.floor((x0 - d) * fx)), Y0 = Math.max(0, Math.floor((y0 - d) * fy)), X1 = Math.min(w, Math.ceil((x1 + 1 + d) * fx)), Y1 = Math.min(h, Math.ceil((y1 + 1 + d) * fy));
    if (X1 - X0 >= 4 && Y1 - Y0 >= 4) boxes.push({ x0: X0, y0: Y0, x1: X1, y1: Y1 });
  }
  return boxes;
}

// ---- 2. what it says ----
async function recognise(src, boxes) {
  const prep = boxes.map((b, i) => ({ i, b, rw: Math.min(REC_MAXW, Math.max(16, Math.ceil(REC_H * (b.x1 - b.x0) / (b.y1 - b.y0)))) })).sort((a, b) => a.rw - b.rw), res = new Array(boxes.length);
  for (let s = 0; s < prep.length; s += BATCH) {
    const grp = prep.slice(s, s + BATCH), W = grp[grp.length - 1].rw, plane = REC_H * W, t = new Float32Array(grp.length * 3 * plane);
    grp.forEach((g, k) => {
      const px = scaled(src, g.b.x0, g.b.y0, g.b.x1 - g.b.x0, g.b.y1 - g.b.y0, g.rw, REC_H), o = k * 3 * plane;
      for (let yy = 0; yy < REC_H; yy++) for (let xx = 0; xx < g.rw; xx++) { const q = (yy * g.rw + xx) * 4, d = yy * W + xx; t[o + d] = px[q + 2] / 127.5 - 1; t[o + plane + d] = px[q + 1] / 127.5 - 1; t[o + 2 * plane + d] = px[q] / 127.5 - 1; }
    });
    const out = await rec.run({ x: new ort.Tensor('float32', t, [grp.length, 3, REC_H, W]) }), o = out[Object.keys(out)[0]], [, T, C] = o.dims, a = o.data;
    grp.forEach((g, k) => {
      let prev = 0, text = '', conf = 0, n = 0;
      const used = Math.min(T, Math.ceil(T * g.rw / W) + 1);                         // only the part of the strip that holds this line, not the padding
      for (let ti = 0; ti < used; ti++) {
        let best = 0, bv = -Infinity, base = (k * T + ti) * C; for (let c = 0; c < C; c++) { const v = a[base + c]; if (v > bv) { bv = v; best = c; } }
        if (best !== 0 && best !== prev) { text += chars[best] || ''; conf += bv; n++; }
        prev = best;
      }
      res[g.i] = { text: text.replace(/([¥￥]\s?\d{1,3})[.．](\d{3})(?!\d)/g, '$1,$2'), conf: n ? conf / n : 0 };   /* a yen amount never has a decimal point: ¥2.227 is ¥2,227 */
    });
  }
  return res;
}

// ---- 3. boxes on one row become one line, with gaps kept as spaces (a price sits far from its name) ----
function toLines(boxes, texts) {
  const items = boxes.map((b, i) => ({ ...b, text: texts[i].text, conf: texts[i].conf })).filter((x) => x.text.trim()).sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)), rows = [];
  for (const it of items) {
    const r = rows.find((q) => { const ov = Math.min(q.y1, it.y1) - Math.max(q.y0, it.y0); return ov > 0.5 * Math.min(q.y1 - q.y0, it.y1 - it.y0); });
    if (r) { r.parts.push(it); r.y0 = Math.min(r.y0, it.y0); r.y1 = Math.max(r.y1, it.y1); } else rows.push({ y0: it.y0, y1: it.y1, parts: [it] });
  }
  return rows.sort((a, b) => a.y0 - b.y0).map((r) => {
    const ps = r.parts.sort((a, b) => a.x0 - b.x0), hh = Math.max(...ps.map((q) => q.y1 - q.y0)); let text = ps[0].text;
    for (let i = 1; i < ps.length; i++) { const gap = ps[i].x0 - ps[i - 1].x1; text += (gap <= 0.25 * hh ? '' : gap <= 0.6 * hh ? ' ' : ' '.repeat(Math.min(24, Math.max(2, Math.round(gap / (0.4 * hh)))))) + ps[i].text; }
    return { text, confidence: Math.round(100 * ps.reduce((s, q) => s + q.conf, 0) / ps.length), bbox: { x0: Math.min(...ps.map((q) => q.x0)), y0: r.y0, x1: Math.max(...ps.map((q) => q.x1)), y1: r.y1 } };
  });
}

async function read(buf, w, h) {
  const src = canvasOf(buf, w, h), boxes = await detect(src, w, h), texts = await recognise(src, boxes), lines = toLines(boxes, texts);
  return { lines, text: lines.map((l) => l.text).join('\n'), confidence: lines.length ? Math.round(lines.reduce((s, l) => s + l.confidence, 0) / lines.length) : 0 };
}

self.onmessage = async (e) => {
  const { id, type, buf, w, h } = e.data;
  try { if (type === 'init') { await init(); self.postMessage({ id, ok: true }); } else { await init(); self.postMessage({ id, ok: true, data: await read(buf, w, h) }); } }
  catch (err) { self.postMessage({ id, ok: false, error: String((err && err.message) || err) }); }
};
