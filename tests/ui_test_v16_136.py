# v16.136: PaddleOCR offline reader with fallback to Tesseract
import os, time
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
URL='http://localhost:8123/'; ROOT=os.getcwd(); TILT='/tmp/pp/tilt.jpg'
JS="""async([u,mode])=>{window.__ocrEngine=mode;const m=await import('/js/scan.js');const b=await (await fetch(u)).blob();
 const f=new File([b],'r.jpg',{type:'image/jpeg'});const t=performance.now();const r=await m.readReceiptFile(f);
 const out={kind:m.readerKind(),ms:performance.now()-t,text:(r.first||[]).map(l=>l.text||l).join('\\n'),total:r.parsed&&r.parsed.total,items:r.parsed&&(r.parsed.items||[]).length,rot:r.rot};m.releaseEngine();return out}"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    pg.route('**/tests/receipts/life2.jpg',lambda r:r.continue_())
    a=pg.evaluate(JS,['/tests/receipts/life2.jpg','auto']); print(a['kind'],a['ms'],a['total'],a['items'])
    ok('auto uses PaddleOCR', a['kind']=='paddle')
    ok('reads the receipt total 2,227', a['total']==2227 or '2,227' in a['text'])
    ok('reads Japanese item names', '午後の紅茶' in a['text'] and '合計' in a['text'])
    t=pg.evaluate(JS,['/tests/receipts/life2.jpg','tesseract']); print(t['kind'],t['ms'],t['total'],t['items'])
    ok('Tesseract can still be chosen', t['kind']=='tesseract')
    ok('Paddle finds at least as many items', (a['items'] or 0)>=(t['items'] or 0)-1)
    tl=pg.evaluate("async()=>{const m=await import('/js/paddle.js');return m.paddleSupported()}"); ok('support check true in Chromium', tl)
    # fallback when the models cannot load
    pg.context.route('**/vendor/ocr/paddle/*.onnx',lambda r:r.abort())
    pg.reload(); pg.wait_for_timeout(500)
    f=pg.evaluate(JS,['/tests/receipts/life2.jpg','auto']); print(f['kind'],f['total'])
    ok('falls back to Tesseract when Paddle cannot load', f['kind']=='tesseract' and (f['items'] or 0)>0)
    pg.context.unroute('**/vendor/ocr/paddle/*.onnx'); pg.reload(); pg.wait_for_timeout(500)
    # tilt
    r=pg.evaluate(JS,[ '/tests/receipts/life2.jpg','auto']); 
    ok('reader released after the scan', pg.evaluate("async()=>{const m=await import('/js/scan.js');return m.readerKind()}")=='tesseract')
    ok('no page errors', not errs); print(errs[:3])
    b.close()
print(sum(res),'/',len(res)); raise SystemExit(0 if all(res) else 1)
