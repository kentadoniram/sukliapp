# v16.186: Summary Report filters are small boxes in two fixed columns (lists float over the page); merchants and
# branches can be cleared or deleted right from the entry form's pickers.
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

BOXES = "[...document.querySelectorAll('.srgrid > *')].map(e=>{const r=(e.querySelector('summary')||e).getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.height)]})"

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 393, 'height': 760}, has_touch=True, is_mobile=True, service_workers='block')
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.settings.mode='advanced';d.settings.merchants=['Zz Mart','Zz Shop'];d.settings.merchantInfo={'Zz Mart':{branches:{'Zz North':{},'Zz South':{}}}};
        const a=d.accounts.find(a=>!a.deleted);d.txs.push(c.stamp({id:'m1',kind:'expense',date:c.today()+' 09:00:00',name:'zz one',amount:5,cur:a.cur,fx:1,acct:a.id,cat:'',merchant:'Zz Mart',branch:'Zz North',tags:['zztag']}));});})()""")
    pg.wait_for_timeout(1200)
    pg.goto('http://localhost:8123/#/summary'); pg.wait_for_selector('.srgrid')
    pg.wait_for_timeout(5000)
    before = pg.evaluate(BOXES)
    xs = sorted({x[0] for x in before})
    check(f'two columns {xs}', len(xs) == 2 and all(x[2] <= 393 for x in before))
    height = pg.evaluate("document.querySelector('[data-sec=sr-filter]').getBoundingClientRect().height")
    check(f'filter card is small {height}', height < 470)
    pg.screenshot(path='/tmp/sum186.png')
    pg.click('[data-srdd=acct] summary'); pg.wait_for_timeout(300)
    check('opening a list moves nothing', pg.evaluate(BOXES) == before)
    pg.screenshot(path='/tmp/sum186b.png')
    pg.locator('[data-sr=acct]').first.check(); pg.wait_for_timeout(700)
    check('a tick keeps the list open, boxes still', pg.locator('[data-srdd=acct][open]').count() == 1 and pg.evaluate(BOXES) == before)
    pg.click('[data-srdd=cur] summary', position={'x': 5, 'y': 5}) if False else pg.mouse.click(200, 20); pg.wait_for_timeout(300)
    check('a tap outside closes it', pg.locator('details.srcell[open]').count() == 0)
    pg.click('[data-srdd=type] summary'); pg.locator('[data-sr=type][value=expense]').check(); pg.wait_for_timeout(700)
    check('type is picked and closes', 'Expense' in pg.inner_text('[data-srdd=type] summary') and pg.locator('details.srcell[open]').count() == 0)
    pg.click('[data-act=sr-clear]'); pg.wait_for_timeout(500)

    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(600)
    pg.click('.fab'); pg.wait_for_selector('#merchrow [data-e=merchpick]')
    pg.click('#merchrow [data-e=merchpick]'); pg.wait_for_selector('#mlist')
    check('none can be picked', pg.locator('#mlist [data-m=""]').count() == 1 and pg.locator('#mlist [data-del="Zz Shop"]').count() == 1)
    pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/mer186.png')
    pg.click('#mlist [data-del="Zz Shop"]'); pg.wait_for_selector('[data-yes]'); pg.click('[data-yes]'); pg.wait_for_timeout(700)
    check('an unused merchant is deleted', pg.locator('#mlist [data-m="Zz Shop"]').count() == 0 and pg.locator('#mlist [data-m="Zz Mart"]').count() == 1)
    pg.click('#mlist [data-m="Zz Mart"]'); pg.wait_for_timeout(500)
    pg.click('[data-e=branchpick]'); pg.wait_for_selector('#blist')
    pg.click('#blist [data-del="Zz South"]'); pg.wait_for_selector('[data-yes]'); pg.click('[data-yes]'); pg.wait_for_timeout(700)
    check('a branch is deleted', pg.locator('#blist [data-b="Zz South"]').count() == 0 and pg.locator('#blist [data-b="Zz North"]').count() == 1)
    pg.click('#blist [data-b=""]'); pg.wait_for_timeout(400)
    check('no branch', 'Which branch?' in pg.inner_text('#branchcell'))
    pg.click('#merchrow [data-e=merchpick]'); pg.wait_for_selector('#mlist')
    pg.click('#mlist [data-del="Zz Mart"]'); pg.wait_for_selector('[data-yes]'); pg.click('[data-yes]'); pg.wait_for_timeout(700)
    t = pg.evaluate("(async()=>{const c=await import('/js/core.js');const d=c.get();return [d.txs.find(t=>t.id==='m1'),d.settings.merchants||[]]})()")
    check('a used merchant comes off its entries, which stay', t[0] and not t[0].get('merchant') and not t[0].get('deleted') and 'Zz Mart' not in t[1])
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS')
