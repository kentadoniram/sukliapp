# v16.102: Home calendar -> Investments calendar (also right after opening on that screen), tighter folded sections,
# a date picker on Recent Transactions, and Investment entries on the calendar opens the same list with the account choice
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    # 1) Home calendar -> Investments lands on the Investments calendar, also when the app was opened right on the calendar (no earlier screen)
    for how in ('navigated', 'reopened'):
        if how == 'reopened': pg.evaluate("sessionStorage.clear(); localStorage.setItem('sukli-invsec','overview')"); pg.goto('http://localhost:8123/#/calendar'); pg.wait_for_timeout(1500)
        else: pg.evaluate("localStorage.setItem('sukli-invsec','overview'); location.hash='#/calendar'"); pg.wait_for_timeout(700)
        pg.locator('#tabs a[href="#/invest"]').click(); pg.wait_for_timeout(900)
        ok(f'Home calendar to Investments opens the Investments calendar ({how})', pg.evaluate("document.querySelector('#view').innerText.includes('Investment entries')"))
    # the Investment button on the Home calendar goes to the Investments calendar, not Overview
    pg.evaluate("localStorage.setItem('sukli-invsec','overview'); location.hash='#/calendar'"); pg.wait_for_timeout(700)
    pg.locator('[data-act=cal-inv]').first.click(); pg.wait_for_timeout(900)
    ok('the Investment button on the Home calendar opens the Investments calendar', pg.evaluate("document.querySelector('#view').innerText.includes('Investment entries')"))
    # 2) Investment entries opens the list: account choice, From / To, filter tabs, rows
    pg.locator('[data-act=inv-entries]').first.click(); pg.wait_for_timeout(600)
    ok('the entries tile opens a list with the account choice', pg.locator('[data-act=inv-cal-acct]').count() >= 1)
    ok('the list has From and To date buttons', pg.locator('.txdate').count() == 2)
    ok('the list has the same filter tabs as Recent Transactions', pg.locator('.txtab[data-act=inv-txf]').count() == 8)
    n1 = pg.locator('.invtx .row, .invtx > *').count(); ok('the list shows the month entries', n1 >= 1, n1)
    pg.locator('[data-act=inv-txd][data-w=clear]').first.click(); pg.wait_for_timeout(500)
    n2 = pg.locator('.invtx .row, .invtx > *').count(); ok('Clear shows every date (never fewer entries)', n2 >= n1, (n1, n2))
    pg.locator('.txdate').first.click(); pg.wait_for_timeout(500)
    ok('a date picker opens from From', pg.locator('#dp').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # 3) platform page: Recent Transactions has the date buttons too
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"); pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(600)
    pg.locator('#tabs a').nth(1).click(); pg.wait_for_timeout(1200)
    ok('the platform list has a date picker', pg.locator('#plattx .txdate').count() == 2)
    # 4) folded sections sit close: rows closer than 56 px apart
    pg.evaluate("document.querySelectorAll('.platcard .collhead').forEach(h=>{if(!h.closest('.coll').classList.contains('closed'))h.click()})"); pg.wait_for_timeout(400)
    ys = pg.evaluate("[...document.querySelectorAll('.platcard .pc-sec .collhead')].slice(0,2).map(e=>e.getBoundingClientRect().top)")
    ok('folded Performance and Profit and Loss are close together', len(ys) == 2 and ys[1] - ys[0] <= 58, ys)
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
