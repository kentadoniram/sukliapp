"""v16.144: larger Expense/Income/Transfer, smaller Debt/Lent, category groups in one row, no quick-pick instruction line."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True).new_page()
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(600)
    h = lambda q: pg.evaluate("q=>Math.round(document.querySelector(q).getBoundingClientRect().height)", q)
    main, loan = h('#seg .kindseg button'), h('#seg .segloan button')
    check(f'type buttons are bigger than Debt and Lent ({main} vs {loan})', main >= 52 and loan <= 40)
    check('the quick-pick instruction is gone', 'Tap one to fill in' not in pg.inner_text('#freq'))
    pg.click('#f-what'); pg.keyboard.type('zzqx'); pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(700)
    tops = pg.evaluate("[...new Set([...document.querySelectorAll('.grptiles .cattile')].map(e=>Math.round(e.getBoundingClientRect().top)))]")
    check('category groups sit in one row %s' % tops, len(tops) == 1)
    cut = pg.evaluate("[...document.querySelectorAll('.grptiles .cattile > span')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)")
    check('no group name is cut off %s' % cut, not cut)
    check('the page does not scroll sideways', pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
