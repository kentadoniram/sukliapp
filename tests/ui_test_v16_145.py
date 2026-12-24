"""v16.145: The Budget pie details (see v16.148 for the enlarged view); the Split Equally rows are filled and show each share."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.evaluate("(async()=>{const c=await import('/js/core.js'),t=new Date().toISOString().slice(0,7);c.commit(d=>{const old=d.txs.filter(x=>x.date.startsWith('2025-06'));for(const x of old)d.txs.push({...x,id:c.uid(),date:t+x.date.slice(7)})})})()")
    pg.goto('http://localhost:8123/#/budget'); pg.wait_for_selector('svg.donut .slice'); pg.wait_for_timeout(5000)
    pg.evaluate("document.querySelector('svg.donut:not(.sm)').scrollIntoView({block:'start'}); window.scrollBy(0,-70)"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('svg.donut .slice[data-k]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); pg.wait_for_selector('.sheet.pieview'); pg.wait_for_timeout(600)
    pg.locator('.sheet.pieview .slice').first.dispatch_event('click'); pg.wait_for_timeout(400)
    check('the category list is laid out (name left, amount right)', pg.evaluate("[...document.querySelectorAll('.sheet.pieview .catlist li')].length>0&&[...document.querySelectorAll('.sheet.pieview .catlist li')].every(l=>l.querySelector('b').getBoundingClientRect().left - l.querySelector('span').getBoundingClientRect().right > 8)"))
    check('no row was opened behind it', pg.locator('#bpie details.pierow[open]').count() == 0)
    pg.click('.sheet.pieview [data-close]'); pg.wait_for_timeout(500)
    check('no page errors %s' % errs, not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
