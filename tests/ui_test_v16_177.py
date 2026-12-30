# v16.177: every swap button is as tall as the boxes beside it (or, between stacked boxes, as wide and as tall as them).
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for w in (393, 320):
        pg = b.new_page(viewport={'width': w, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block')
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
        pg.evaluate("""(async()=>{const t=await import('/js/tokens.js');for(const e of ['Binance','Bitget']){t.ensureAsset(e,'USDT');t.ensureAsset(e,'BTC')}
          location.hash='#/invest';await new Promise(r=>setTimeout(r,900));(await import('/js/invnav.js')).selectPlatform('Binance');})()""")
        pg.wait_for_timeout(4500)
        for k, btn, box in (('transfer', '.swapbtn', '.acctbtn'), ('p2p', '.swapbtn', '.acctbtn'), ('internal', '#it-rev', '.pkbtn'), ('trade', '#tr-swap-p', '.tr-tile, .pkbtn')):
            pg.evaluate("document.getElementById('backupnudge')?.remove()"); pg.click('[data-act=add]'); pg.click(f'.invopts [data-k={k}]'); pg.wait_for_timeout(1200)
            sheet = pg.locator('.sheet').last
            if k == 'trade': sheet.locator('[data-side=convert]').first.click(); pg.wait_for_timeout(700)
            r = sheet.locator(btn).first.bounding_box()
            boxes = [x.bounding_box() for x in (sheet.locator('#tp-from') if k == 'trade' else sheet).locator(box).all() if x.is_visible()]
            q = boxes[0]
            same = abs(r['height'] - q['height']) <= 1 and (abs(r['width'] - q['width']) <= 2 if k == 'trade' else abs(r['y'] - q['y']) <= 1)
            check(f'{w} {k}: swap {round(r["width"])}x{round(r["height"])} matches box {round(q["width"])}x{round(q["height"])}', same)
            sheet.locator('[aria-label=Close]').first.click(); pg.wait_for_timeout(600)
        pg.close()
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
