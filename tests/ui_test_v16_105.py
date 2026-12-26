# v16.105: partial fills start from the last price + Fill the rest; Add Tag on a finished entry; items summary with quantities
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{
      d.accounts.push(c.stamp({id:'p-t',name:'USDT',cur:'USDT',type:'crypto',exchange:'PX',wallet:'Spot',open:20000,include:true,archived:false,invtab:true}));
      d.accounts.push(c.stamp({id:'p-c',name:'USDC',cur:'USDC',type:'crypto',exchange:'PX',wallet:'Spot',open:0,include:true,archived:false,invtab:true}));
      d.settings.tickers=d.settings.tickers||{};d.settings.tickers.USDT={ticker:'USDT',assetType:'crypto',quote:'USD',price:56};d.settings.tickers.USDC={ticker:'USDC',assetType:'crypto',quote:'USD',price:56};
      d.accounts.push(c.stamp({id:'p-php',name:'PH Card',cur:'PHP',type:'card',open:0,include:true,archived:false}));})}""")
    # 10,000 USDT sold for USDC. A stablecoin pair is quoted in USDT (v16.155): 0.8 USDT per USDC, so 10,000 USDT buys 12,500 USDC; the platform fills 5,000 first, then the rest
    pg.evaluate("async()=>{(await import('/js/trades.js')).openTrade({asset:'p-t',cashAcct:'p-c',side:'sell'})}"); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    pg.click('#tr-fillsw'); pg.fill('[data-osize]', '10000')
    ok('the limit price is labelled as USDT per USDC', 'usdt per usdc' in pg.inner_text('#l-limit').lower(), pg.inner_text('#l-limit'))
    r = pg.locator('.tr-fillrow').nth(0); pg.fill('[data-limit]', '0.8'); r.locator('[data-fill=q]').fill('5000'); pg.wait_for_timeout(200)
    ok('Fill the rest shows while 5,000 is still open', pg.locator('#tr-fillrest').is_visible())
    pg.click('#tr-fillrest'); pg.wait_for_timeout(250)
    r2 = pg.locator('.tr-fillrow').nth(1)
    ok('the new row has the remaining 5,000 and its amount at the same 0.8 price', r2.locator('[data-fill=q]').input_value() == '5000' and r2.locator('[data-fill=amt]').input_value() == '6250', [r2.locator('[data-fill=q]').input_value(), r2.locator('[data-fill=amt]').input_value()])
    ok('the order is complete and Fill the rest goes away', 'Filled' in pg.inner_text('#tr-fillsum') and pg.locator('#tr-fillrest').is_hidden(), pg.inner_text('#tr-fillsum'))
    pg.click('[data-addfill]'); pg.wait_for_timeout(200)
    ok('Add a fill needs no price: it uses the limit price', pg.locator('.tr-fillrow').nth(2).locator('[data-fill=amt]').input_value() == '' and pg.input_value('[data-limit]') == '0.8')
    pg.locator('.tr-fillrow').nth(2).locator('[data-rmfill]').click(); pg.wait_for_timeout(150)
    pg.click('.tr-go'); pg.wait_for_timeout(900)
    t = pg.evaluate("""async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.asset==='p-t').map(x=>({q:x.trade.qty,f:x.trade.fills.length,pa:x.trade.paidAmt}))}""")
    ok('ONE sell entry: 10,000 USDT in 2 fills for 12,500 USDC', len(t) == 1 and t[0]['q'] == 10000 and t[0]['f'] == 2 and abs(t[0]['pa'] - 12500) < 1e-6, t)
    # Add Tag on a finished entry
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.txs.push(c.stamp({id:'tg1',kind:'expense',name:'Lunch',amount:500,cur:'PHP',acct:'p-php',date:'2026-12-10',labels:'Okinawa trip',cat:null,items:[{n:'milk',q:2,amt:100},{n:'cup noodles',q:3,amt:400}]}))})}")
    pg.evaluate("async()=>{(await import('/js/entryview.js')).openEntryView('tg1')}"); pg.wait_for_selector('[data-ev=tag]'); pg.wait_for_timeout(300)
    ok('the entry view has a Tags button beside Delete and Edit', pg.locator('[data-ev=del]').count() == 1 and pg.locator('[data-ev=edit]').count() == 1 and pg.locator('[data-ev=tag]').inner_text().strip() == 'Tags')
    pg.click('[data-ev=tag]'); pg.wait_for_selector('#tg-q'); pg.wait_for_timeout(200)
    ok('existing tags show on the sheet', '#Okinawa trip' in pg.inner_text('#tg-on'), pg.inner_text('#tg-on'))
    pg.fill('#tg-q', 'Birthday'); pg.wait_for_timeout(150); pg.click('[data-new]'); pg.wait_for_timeout(250)
    lab = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.find(x=>x.id==='tg1').labels")
    ok('a new tag is saved at once and joined to the old one', lab == 'Okinawa trip, Birthday', lab)
    pg.click('#tg-on [data-t="Okinawa trip"]'); pg.wait_for_timeout(250)
    lab = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.find(x=>x.id==='tg1').labels")
    ok('tapping a tag in use removes it', lab == 'Birthday', lab)
    pg.click('#tg-done'); pg.wait_for_selector('[data-ev=tag]'); pg.wait_for_timeout(400)
    ok('closing returns to the entry, which now shows the tag', 'Birthday' in pg.inner_text('body') and pg.locator('[data-ev=tag]').inner_text().strip() == 'Tags')
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
