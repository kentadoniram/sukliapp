# v16.111: Investments header: title, eye, Update price and currency in ONE row on phones
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for w, h in ((360, 780), (375, 812), (393, 852), (430, 932)):
        pg = b.new_page(viewport={'width': w, 'height': h}, service_workers='block'); pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
        pg.evaluate("location.hash='#/invest'"); pg.wait_for_selector('.invpage .iv-px'); pg.wait_for_timeout(500)
        tops = pg.evaluate("[...document.querySelectorAll('.invpage .t1top .hl, .invpage .t1top .hbar > *')].filter(e=>e.getBoundingClientRect().width>0).map(e=>Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height/2))")
        ok('%dpx: title, eye, Update price and currency share one row %s' % (w, tops), max(tops) - min(tops) <= 6, tops)
        ok('%dpx: nothing runs off the screen' % w, pg.evaluate("document.documentElement.scrollWidth") <= w)
        ok('%dpx: Update price is still named for screen readers' % w, 'Update live prices' in pg.get_attribute('.invpage .iv-px', 'aria-label'))
        ok('%dpx: header is a single row tall' % w, pg.evaluate("document.querySelector('.invpage .t1top').getBoundingClientRect().height") <= 72)
        pg.close()
    ok('no page errors', not errs, errs)
    b.close()
print(sum(R), '/', len(R))
sys.exit(0 if all(R) else 1)
