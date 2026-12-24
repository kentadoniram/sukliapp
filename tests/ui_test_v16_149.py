"""v16.149: only one Investments bottom tab is lit; the pie sits on the second card; Tickers and Prices says which prices need you."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
SEED = """(async()=>{const c=await import('/js/core.js');const day=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);c.commit(d=>{d.settings.tickers=d.settings.tickers||{};d.settings.rates={...(d.settings.rates||{}),USD:58,USDT:58,BTC:5000000,PEPE:0.0006};
for(const [k,q,age] of [['BTC',0.01,20],['PEPE',1000000,1],['USDT',50,null],['SOL',3,null]]){d.accounts.push(c.stamp({id:'q'+k,name:k,cur:k,type:'crypto',open:q,include:false,archived:false,exchange:'Bitget'}));
if(age!=null)d.settings.tickers[k]={ticker:k,name:k,quote:'USD',price:2,priceDate:day(age),history:[{date:day(40),price:1,quote:'USD',src:'manual',ts:1},{date:day(age),price:2,quote:'USD',src:'manual',ts:2}]}}})})()"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True, service_workers='block').new_page(); pg.set_default_timeout(9000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500); pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(600); pg.evaluate(SEED); pg.wait_for_timeout(5000)
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_selector('#tabs a'); pg.wait_for_timeout(900); pg.evaluate("document.querySelectorAll('#backupnudge').forEach(e=>e.remove())")
    lit = lambda: pg.evaluate("[...document.querySelectorAll('#tabs a.on')].map(a=>a.dataset.v)")
    check('Overview alone is lit', lit() == ['overview'])
    for v in ('calendar', 'accounts', 'platform', 'overview'):
        pg.locator(f'#tabs a[data-v={v}]').tap(); pg.wait_for_timeout(900)
        check(f'after tapping {v} only it is lit {lit()}', lit() == [v])
    check('the second card holds a pie of where the money is', pg.locator('.mktbar svg.donut[data-v=inv]').count() == 1 and pg.locator('.mktbar .pielegend button').count() >= 1)
    check('there is no separate Pie button', pg.locator('.piebtn, [data-act=inv-pie]').count() == 0)
    pg.locator('.mktbar svg.donut').tap(); pg.wait_for_timeout(700)
    check('tapping it opens the enlarged pie', pg.locator('.sheet.pieview svg.donut.lg').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    pg.evaluate("document.querySelectorAll('.collbody[hidden]').forEach(e=>e.hidden=false)"); pg.wait_for_timeout(300)
    card = pg.locator('.coll[data-sec=i-tick]')
    heads = card.locator('h3.subh').all_inner_texts()
    check(f'prices are split into what needs you and what does not {heads}', len(heads) == 2 and 'Needs a price' in heads[0] and 'Up to date' in heads[1])
    names = lambda i: card.locator('.needlist').nth(i).locator('.nmain b').all_inner_texts()
    check('an old price and a missing price need you', {'BTC', 'SOL'} <= set(names(0)))
    check('a fresh price and a stablecoin do not', {'PEPE', 'USDT'} <= set(names(1)))
    check('the heading has no stray markup', 'class' not in card.locator('h2').inner_text().lower())
    check('rows fit the screen', pg.evaluate("[...document.querySelectorAll('.coll[data-sec=i-tick] .needrow')].every(r=>{const b=r.getBoundingClientRect();return b.right<=innerWidth&&r.scrollWidth<=r.clientWidth+1})"))
    card.locator('[data-set]').first.click(); pg.wait_for_timeout(700)
    check('Update / Set price asks for the price', pg.locator('.sheet input[type=number]').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    card.locator('.pxrow').first.click(); pg.wait_for_timeout(700)
    check('tapping a row opens its history', pg.locator('.sheet h2').first.inner_text() == 'Price History')
    check(f'no page errors {errs}', not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
