# v16.160: Transactions filters fold behind one button so the entries start near the top
import sys
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 750}, device_scale_factor=2, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("location.hash='#/ledger'"); pg.wait_for_selector('#q'); pg.wait_for_timeout(3500)
    top = lambda: pg.evaluate("document.querySelector('#ledger-list').getBoundingClientRect().top")
    ok('filters are folded away', pg.locator('#fpanel').count() == 0 and pg.locator('[data-act=f-toggle]').is_visible())
    ok('entries start in the top half', top() < 375, top())
    pg.screenshot(path='/tmp/claude-0/l_closed.png')
    pg.click('[data-act=f-toggle]'); pg.wait_for_timeout(400)
    ok('opening shows them all', all(pg.locator(s).count() for s in ['.fdbtn', '#acctfilter', '#lf-cat', '#lf-moves', '[data-act=sel-start]', '[data-act=ih-open]']))
    pg.screenshot(path='/tmp/claude-0/l_open.png')
    pg.check('#lf-moves'); pg.eval_on_selector('#lf-cat', "e=>{e.selectedIndex=1;e.dispatchEvent(new Event('change'))}"); pg.wait_for_timeout(300)
    pg.click('[data-act=f-toggle]'); pg.wait_for_timeout(400)
    ok('what narrows the list is named', pg.locator('.fon .chip').count() == 2, pg.locator('.fon').all_inner_texts())
    pg.screenshot(path='/tmp/claude-0/l_chips.png')
    pg.click('.fon [data-k=hideMoves]'); pg.wait_for_timeout(300); pg.click('.fon [data-k=cat]'); pg.wait_for_timeout(300)
    ok('a chip removes its filter', pg.locator('.fon').count() == 0 and pg.evaluate("localStorage.getItem('sukli-hidemoves')") == '0')
    pg.click('[data-act=f-toggle]'); pg.click('[data-act=sel-start]'); pg.wait_for_timeout(400)
    ok('selecting closes the panel and shows its bar', pg.locator('#fpanel').count() == 0 and pg.locator('.selbar').is_visible())
    pg.click('[data-act=sel-end]'); pg.wait_for_timeout(300)
    ok('no sideways scroll', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
