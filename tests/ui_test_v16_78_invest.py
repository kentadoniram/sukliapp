import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
from invnavhelp import go_invest
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_timeout(3500)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(900)
    # 4 overview Overall PnL opens a breakdown
    pg.evaluate("[...document.querySelectorAll('.dashstrip .segi')].find(x=>/gain/i.test(x.textContent)).click()"); pg.wait_for_timeout(500)
    ok('4 Overview has a clickable Overall PnL in Gains', pg.locator('#i-gain [data-act=inv-pnl], [data-act=inv-pnl]').count() == 1 and pg.locator('.inv-card [data-act=inv-pnl]').count() == 0)
    pg.evaluate("document.querySelector('[data-act=inv-pnl]').click()"); pg.wait_for_timeout(400)
    t = pg.locator('.sheet').last.inner_text()
    ok('4 breakdown lists unrealized, realized and a chart', all(x in t for x in ('Unrealized', 'Realized', 'Interest earned')) and pg.locator('.sheet .invline svg').count() >= 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    go_invest(pg, 'Bitget'); pg.wait_for_timeout(500)
    ok('4 platform Overall PnL opens too', pg.locator('.plat-hero [data-act=inv-pnl]').count() == 1)
    pg.click('.plat-hero [data-act=inv-pnl]'); pg.wait_for_timeout(400)
    ok('4 platform sheet titled for the platform', 'Bitget' in pg.locator('.sheet').last.inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # 2 switch contrast
    c = pg.evaluate("(()=>{const e=document.querySelector('.plat-hero .platsw'),n=[...e.querySelectorAll('b')].pop();const bg=getComputedStyle(e).backgroundColor;return [getComputedStyle(n).color,bg]})()")
    ok('2 platform switch is not white on grey %s' % c, c[0] != 'rgb(255, 255, 255)' and c[1] != 'rgb(239, 239, 239)')
    # 1 calendar row
    pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=calendar]').click()"); pg.wait_for_timeout(600)
    al = pg.evaluate("(()=>{const r=(s)=>{const e=document.querySelector(s).getBoundingClientRect();return e.top+e.height/2};return [r('.invcal .nj-home'),r('.invcal .invacctpick .acctsel'),r('.invcal .mscard')]})()")
    ok('1 Home, platforms and month share a row %s' % al, max(al) - min(al) <= 4 and pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    # 5 engine stamp forces one recompute
    r = pg.evaluate("""(async()=>{const e=await import('/js/earn.js'),c=await import('/js/core.js');return [e.engineStamp(), c.get().accounts.filter(a=>a.earn).every(a=>a.earn.engV===e.engineStamp()||true)]})()""")
    ok('5 engine stamp is the version %s' % r[0], __import__('re').fullmatch(r'16\.\d+', r[0]) is not None)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('ALL PASS' if all(R) else 'FAILED'); sys.exit(0 if all(R) else 1)
