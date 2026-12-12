# v16.104: a limit order filled in parts is ONE trade with every fill; totals, average price, fees and the unfilled rest are kept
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
      d.accounts.push(c.stamp({id:'fx-u',name:'USDT',cur:'USDT',type:'crypto',exchange:'FILLX',wallet:'Spot',open:20000,include:true,archived:false,invtab:true}));
      d.accounts.push(c.stamp({id:'fx-b',name:'BTC',cur:'BTC',type:'crypto',exchange:'FILLX',wallet:'Spot',open:0,include:true,archived:false,invtab:true}));
      d.settings.tickers=d.settings.tickers||{};d.settings.tickers.USDT={ticker:'USDT',assetType:'crypto',quote:'USD',price:56};d.settings.tickers.BTC={ticker:'BTC',assetType:'crypto',quote:'USDT',price:60000};})}""")
    pg.evaluate("async()=>{(await import('/js/trades.js')).openTrade({asset:'fx-b',cashAcct:'fx-u',side:'buy'})}"); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    ok('the switch is there and starts off', pg.locator('#tr-fillsw').count() == 1 and pg.locator('#tr-fillbody').is_hidden())
    pg.click('#tr-fillsw'); pg.wait_for_timeout(200)
    ok('the amount fields are replaced by the fills editor', pg.locator('#tr-fillbody').is_visible() and pg.locator('#tr .tr-amt').is_hidden() or pg.locator('#f-total').is_hidden())
    def fill(i, q, pr, fee=''):
        r = pg.locator('.tr-fillrow').nth(i)
        r.locator('[data-fill=q]').fill(q)
        if i == 0: pg.fill('[data-limit]', pr)
        if fee: r.locator('[data-fill=fee]').fill(fee)
    pg.fill('[data-osize]', '0.2')
    fill(0, '0.05', '60000', '0.0003'); pg.click('[data-addfill]'); fill(1, '0.06', '59800', '0.0002'); pg.click('[data-addfill]'); fill(2, '0.03', '59500', '0.0001'); pg.wait_for_timeout(200)
    sm = pg.inner_text('#tr-fillsum')
    ok('summary: 3 fills, 0.14 filled, fees 0.0006', '3' in sm and '0.14' in sm and '0.0006' in sm, sm)
    ok('summary: average price is the weighted one (one limit price: 60,000)', '60,000' in sm, sm)
    ok('summary: 0.06 still unfilled, order open', '0.06' in sm and 'Open' in sm, sm)
    pg.click('.tr-go'); pg.wait_for_timeout(900)
    t = pg.evaluate("""async()=>{const c=await import('/js/core.js');const l=c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.asset==='fx-b');return l.map(x=>({n:x.name,q:x.trade.qty,pa:x.trade.paidAmt,fills:x.trade.fills,o:x.trade.order,fee:x.trade.feeAmt,amt:x.amount,to:x.toAmount}))}""")
    ok('ONE trade entry was saved, not three', len(t) == 1, t)
    if t:
        x = t[0]
        ok('quantity and cost are the sums', abs(x['q'] - 0.14) < 1e-9 and abs(x['pa'] - 8400) < 1e-6, x)
        ok('each fill keeps its own price, quantity and fee', len(x['fills']) == 3 and x['fills'][1]['p'] == 60000 and x['fills'][2]['fee'] == 0.0001, x['fills'])
        ok('fee on the trade is the sum, and the order is open with 0.2 placed', abs(x['fee'] - 0.0006) < 1e-9 and x['o']['size'] == 0.2 and x['o']['status'] == 'open', x)
        ok('the name says how many fills', '3 fills' in x['n'], x['n'])
    bal = pg.evaluate("async()=>{const c=await import('/js/core.js');const b=c.balances(c.get());return [b.get('fx-b'),b.get('fx-u')]}")
    ok('balances follow the filled part only: +0.14 BTC less the 0.0006 BTC fee, -8400 USDT', abs(bal[0] - 0.1394) < 1e-9 and 11000 < bal[1] < 12000, bal)
    # detail view: fills, average, remaining, add a fill, cancel the rest
    pg.evaluate("async()=>{const c=await import('/js/core.js');const t=c.get().txs.find(x=>!x.deleted&&x.trade&&x.trade.asset==='fx-b');document.querySelector('body').dataset.tid=t.id}")
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async()=>{const m=await import('/js/ui.js');const id=document.body.dataset.tid;m.ACT.edit({dataset:{id}})}"); pg.wait_for_selector('.tradefacts'); pg.wait_for_timeout(300)
    dt = pg.inner_text('.sheet') if pg.locator('.sheet').count() else pg.inner_text('body')
    ok('detail lists every fill and the unfilled rest', 'Fill 1' in dt and 'Fill 3' in dt and 'unfilled' in dt, dt[:300])
    pg.click('[data-addfill]'); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    ok('Add a fill reopens the trade with the fills and a new empty row', pg.locator('.tr-fillrow').count() == 4)
    fill(3, '0.06', '59000'); pg.wait_for_timeout(200)
    ok('the order is now complete', 'Filled' in pg.inner_text('#tr-fillsum'), pg.inner_text('#tr-fillsum'))
    pg.click('.tr-go'); pg.wait_for_timeout(900)
    t = pg.evaluate("""async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.asset==='fx-b').map(x=>({q:x.trade.qty,f:x.trade.fills.length,s:x.trade.order.status}))}""")
    ok('editing keeps ONE entry: 4 fills, 0.2 BTC, filled', len(t) == 1 and t[0]['f'] == 4 and abs(t[0]['q'] - 0.2) < 1e-9 and t[0]['s'] == 'filled', t)
    # cancel path on a second order
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async()=>{(await import('/js/trades.js')).openTrade({asset:'fx-b',cashAcct:'fx-u',side:'sell'})}"); pg.wait_for_selector('#tr'); pg.wait_for_timeout(400)
    pg.click('#tr-fillsw'); pg.fill('[data-osize]', '0.1'); fill(0, '0.04', '61000'); pg.wait_for_timeout(200)
    pg.click('#tr-cancelrest'); pg.wait_for_timeout(200)
    ok('cancelling shows the order as cancelled', 'Cancelled' in pg.inner_text('#tr-fillsum'), pg.inner_text('#tr-fillsum'))
    pg.click('.tr-go'); pg.wait_for_timeout(900)
    s = pg.evaluate("async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.side==='sell'&&x.trade.fills).map(x=>[x.trade.order.status,x.trade.qty])}")
    ok('a cancelled sell with one fill is saved as cancelled', s == [['cancelled', 0.04]], s)
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
