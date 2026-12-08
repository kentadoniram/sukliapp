# v16.95: amount + currency on one row; Update price matches the currency chip; no Record activity on a platform; Investment calendar Home goes to the Home calendar; one divider under the Performance chart
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874},service_workers='block'); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached'); pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    for w in (402,360):   # at 320 px the currency may drop below so the amount keeps room (ui_test_v16_68)
        pg.set_viewport_size({'width':w,'height':874})
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"); pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({})}"); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(400)
        a=pg.locator('#f-amount').bounding_box(); c=pg.locator('#curwrap .curbtn').bounding_box()
        ok('amount and currency share one row at %dpx'%w, a and c and abs((a['y']+a['height']/2)-(c['y']+c['height']/2))<6 and c['x']>a['x'], (a,c))
    pg.set_viewport_size({'width':402,'height':874})
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(1000)
    def hs(): return pg.evaluate("[...document.querySelectorAll('.invpage .hact .iv-px, .invpage .hact .curchip')].map(e=>Math.round(e.getBoundingClientRect().height)+'x'+e.className.split(' ').includes('iv-px'))")
    h=hs(); ok('Overview: Update price and currency chip are the same height', len(h)==2 and h[0].split('x')[0]==h[1].split('x')[0], h)
    pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=platform]').click()"); pg.wait_for_timeout(900)
    h=hs(); ok('Platforms: Update price and currency chip are the same height', len(h)==2 and h[0].split('x')[0]==h[1].split('x')[0], h)
    ok('Platforms: no Record activity button', 'Record activity' not in pg.inner_text('.invpage') and pg.locator('.invact [data-act=inv-add]').count()==0)
    ok('Platforms: Performance section has no divider of its own under the chart', pg.evaluate("getComputedStyle(document.querySelector('.platcard .pc-sec.perf')).borderBottomWidth")=='0px')
    pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=calendar]').click()"); pg.wait_for_timeout(900)
    pg.click('.invcal .iv-home'); pg.wait_for_timeout(700)
    ok('Investment calendar Home button opens the Home calendar', pg.evaluate("location.hash")=='#/calendar', pg.evaluate("location.hash"))
    ok('no page errors', not errs, errs)
    b.close()
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
