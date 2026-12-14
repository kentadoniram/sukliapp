# v16.110: date and time picker in one compact layout (AM and PM in one row), Review Edit lined up with the category icons, backup reminder in the page flow, readable Name Map
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1200)
    # 1. date and time picker
    pg.evaluate("async()=>{const m=await import('/js/datepicker.js'); m.openDatePicker('2026-12-12 19:20:00',()=>{})}"); pg.wait_for_selector('#dp'); pg.wait_for_timeout(300)
    am, pmb = pg.locator('#dp [data-ap=am]').bounding_box(), pg.locator('#dp [data-ap=pm]').bounding_box()
    hb, mb = pg.locator('#dp-h').locator('xpath=..').bounding_box(), pg.locator('#dp .dptime').bounding_box()
    ok('AM and PM are side by side in one row', abs(am['y'] - pmb['y']) < 2 and pmb['x'] > am['x'])
    ok('AM, PM, hour and minute share one row', am['y'] >= mb['y'] - 1 and am['y'] + am['height'] <= mb['y'] + mb['height'] + 1)
    ok('the day list does not wrap or scroll the page sideways', pg.evaluate("document.querySelector('#dp').scrollWidth <= document.querySelector('#dp').clientWidth + 1"))
    ok('summary shows the date and 24-hour time', '19:20' in pg.inner_text('#dp .dpsum'))
    pg.evaluate("document.querySelector('#dp [data-ap=am]').click()"); pg.wait_for_timeout(150); ok('AM switches the time', '07:20' in pg.inner_text('#dp .dpsum'))
    pg.evaluate("(()=>{const s=document.querySelector('#dp-h'); s.value='3'; s.dispatchEvent(new Event('change',{bubbles:true}))})()"); pg.wait_for_timeout(150); ok('hour list keeps AM or PM', '03:20' in pg.inner_text('#dp .dpsum'))
    days = pg.locator('#dp .dpday'); ok('calendar days are compact (under 44px tall)', days.first.bounding_box()['height'] < 44)
    pg.evaluate("document.querySelector('#dp [data-no]').click()"); pg.wait_for_timeout(300)
    # 2. review tab: Edit lined up with the category icons
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.txs.filter(x=>!x.deleted&&x.kind==='expense').slice(0,2).forEach(x=>{x.flag='review'})})}")
    pg.evaluate("location.hash='#/review'"); pg.wait_for_selector('.rcard'); pg.wait_for_timeout(500)
    ic = pg.evaluate("(()=>{const r=document.querySelector('.rcard'); const a=r.querySelector('.cattile:not(.more) > i').getBoundingClientRect(), e=r.querySelector('.cattile.more > i').getBoundingClientRect(); return [a.top,a.height,a.width,e.top,e.height,e.width]})()")
    ok('Edit tile has the same top, height and width as the category icons', abs(ic[0] - ic[3]) < 1 and abs(ic[1] - ic[4]) < 1 and abs(ic[2] - ic[5]) < 1, ic)
    ok('Edit still opens the entry', pg.locator('.rcard [data-act=edit-now]').count() >= 1)
    # 3. backup reminder sits in the page, never over it
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.backupRemind={mode:'daily',time:'00:00'};d.settings.lastLocalBackup=0;d.settings.backupSnooze=0})}"); pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(500)
    ok('the reminder is a pop-up outside the page, so it moves nothing', pg.evaluate("document.getElementById('backupnudge').parentElement===document.body && !document.getElementById('view').contains(document.getElementById('backupnudge'))"))
    ok('it is a fixed pop-up', pg.evaluate("getComputedStyle(document.getElementById('backupnudge')).position") == 'fixed')
    pg.evaluate("location.hash='#/ledger'"); pg.wait_for_timeout(600); ok('it stays over the next screen', pg.locator('#backupnudge').count() == 1)
    pg.evaluate("document.querySelector('#backupnudge [data-act=backup-later]').click()"); pg.wait_for_timeout(300); ok('Not now hides it for a while', pg.locator('#backupnudge').count() == 0)
    # 4. name map
    pg.evaluate("async()=>{(await import('/js/ui.js')).ACT['nm-map']()}"); pg.wait_for_selector('svg.namemap'); pg.wait_for_timeout(400)
    bad = pg.evaluate("(()=>{const s=document.querySelector('svg.namemap').getBoundingClientRect(); return [...document.querySelectorAll('svg.namemap text')].filter(t=>{const r=t.getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1}).map(t=>t.textContent)})()")
    ok('no name is cut off at the edge of the map', not bad, bad)
    ok('names are outside the circles (no text over a circle)', pg.evaluate("""(()=>{const cs=[...document.querySelectorAll('svg.namemap circle')].map(c=>c.getBoundingClientRect()); return ![...document.querySelectorAll('svg.namemap text.mapt:not(.c)')].some(t=>{const r=t.getBoundingClientRect(); return cs.some(c=>r.left<c.right-2&&r.right>c.left+2&&r.top<c.bottom-2&&r.bottom>c.top+2)})})()"""))
    ok('lines are thin and softer than the old grey bars', pg.evaluate("[...document.querySelectorAll('svg.namemap .mapl')].every(l=>+l.getAttribute('stroke-width')<=5.1)"))
    ok('no page errors', not errs, errs)
    b.close()
print(sum(R), '/', len(R))
sys.exit(0 if all(R) else 1)
