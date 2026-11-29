# v16.58: one switch design (segmented control), trade platform bar above pay/swap/get, Fee switches, Transfer gap, Tax/Discount rows
from playwright.sync_api import sync_playwright
import re
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached')
    pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.click('[data-act=add]'); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(900)
    ok('Expense/Income/Transfer is a segmented control', pg.locator('.kindseg.segm .segi').count() == 3)
    y0 = pg.evaluate("document.querySelector('#seg').getBoundingClientRect().top")
    pg.click('.kindseg [data-v=transfer]'); pg.wait_for_timeout(500)
    y1 = pg.evaluate("document.querySelector('#seg').getBoundingClientRect().top")
    ok('no extra gap above the switch on Transfer', abs(y1 - y0) < 4)
    pg.click('.kindseg [data-v=expense]'); pg.wait_for_timeout(300)
    pg.click('text=Split into items'); pg.wait_for_timeout(600)
    pg.locator('.item button:has-text("Discount")').first.click(); pg.wait_for_timeout(200)
    pg.locator('.item button:has-text("Tax")').first.click(); pg.wait_for_timeout(200)
    ok('discount and tax rows have their own captions', [t.strip() for t in pg.locator('.item .iadjlab').all_inner_texts()] == ['Discount', 'Tax'])
    w = pg.evaluate("[...document.querySelectorAll('.item .iadj input, .item .iadj .t1seg')].map(e=>Math.round(e.getBoundingClientRect().width))")
    ok('inputs and switches have equal widths %s' % w, len(w) == 4 and max(w) - min(w) <= 2)
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(800)
    for side in ('buy', 'sell', 'convert'):
        pg.evaluate("import('/js/trades.js').then(m=>m.openTrade({side:'%s'}))" % side); pg.wait_for_timeout(800)
        yb = pg.evaluate("document.querySelector('#tr-platbar').getBoundingClientRect().top"); yp = pg.evaluate("document.querySelector('#tr-pair').getBoundingClientRect().top")
        ok(side + ': platform bar sits above pay/swap/get', yb < yp)
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("import('/js/trades.js').then(m=>m.openTrade({side:'buy'}))"); pg.wait_for_timeout(800)
    pg.click('[data-fm=fixed]'); pg.wait_for_timeout(300)
    ok('fee and fee responsibility are segmented controls', pg.locator('.t1seg [data-fm]').count() == 3 and pg.locator('.t1seg [data-resp]').count() == 3)
    ok('no plain .seg switch left in the DOM', pg.evaluate("document.querySelectorAll('.seg').length") == 0)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('fails', R.count(False)); raise SystemExit(1 if False in R else 0)
