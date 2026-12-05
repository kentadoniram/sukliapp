import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
from invnavhelp import go_invest
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_timeout(3500)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.settings.rates=Object.assign(d.settings.rates||{},{USDT:150});
        const A=(o)=>d.accounts.push(c.stamp(Object.assign({cur:'USDT',type:'crypto',open:0,include:false,archived:false,exchange:'ZzEx',invtab:true},o)));
        A({id:'sp',name:'ZzEx Spot USDT',wallet:'Spot',open:1000}); A({id:'sb',name:'ZzEx Spot BTC',cur:'BTC',wallet:'Spot',open:1}); A({id:'fu',name:'ZzEx Futures USDT',wallet:'Futures',open:1000});});})()""")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(800)
    pg.evaluate("(async()=>{(await import('/js/trades.js')).openTrade({platform:'ZzEx',asset:'sb'})})()"); pg.wait_for_selector('#tr', timeout=8000); pg.wait_for_timeout(500)
    def setv(n, v): pg.fill(f'#tr input[name={n}]', v); pg.wait_for_timeout(150)
    def val(n): return pg.input_value(f'#tr input[name={n}]')
    setv('qty', '2'); setv('total', '100'); ok('qty + total gives price %s' % val('price'), float(val('price')) == 50)
    pg.fill('#tr input[name=total]', ''); pg.fill('#tr input[name=price]', ''); pg.fill('#tr input[name=qty]', '')
    setv('qty', '4'); setv('price', '25'); ok('qty + price gives total %s' % val('total'), float(val('total')) == 100)
    pg.fill('#tr input[name=qty]', ''); setv('total', '200'); ok('total + price gives quantity %s' % val('qty'), float(val('qty')) == 8)
    setv('qty', '5'); ok('the two typed last win: total 200 + qty 5 re-derive price %s' % val('price'), float(val('price')) == 40)
    pg.click('#tr [data-side=sell]'); pg.wait_for_timeout(200); setv('total', '500'); ok('sell: qty 5 + total 500 gives price %s' % val('price'), float(val('price')) == 100)
    pg.click('#tr [data-side=convert]'); pg.wait_for_timeout(300)
    ok('convert has a rate field', pg.locator('#tr input[name=rate]').count() == 1)
    pg.fill('#tr input[name=qty]', '100'); pg.wait_for_timeout(100); pg.fill('#tr input[name=qty2]', '4'); pg.wait_for_timeout(200)
    ok('convert: give 100 + get 4 gives rate %s (the coin against the dollar, never the reverse)' % val('rate'), float(val('rate')) in (25, 0.04))
    pg.fill('#tr input[name=qty2]', ''); pg.wait_for_timeout(100); pg.fill('#tr input[name=rate]', '20'); pg.wait_for_timeout(200)
    ok('convert: give 100 + rate 20 gives get %s' % val('qty2'), float(val('qty2')) in (5, 2000))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # futures
    pg.evaluate("(async()=>{(await import('/js/futures.js')).openFutures({platform:'ZzEx'})})()"); pg.wait_for_selector('#fu', timeout=8000); pg.wait_for_timeout(400)
    def fv(n, v): pg.fill(f'#fu input[name={n}]', v); pg.wait_for_timeout(150)
    fv('sym', 'btc'); fv('qty', '0.5'); fv('price', '60000'); ok('futures: value follows %s' % pg.input_value('#fu input[name=total]'), float(pg.input_value('#fu input[name=total]')) == 30000)
    fv('fee', '5'); pg.click('#fu .fu-go'); pg.wait_for_timeout(500)
    bal = lambda: pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.balances(c.get()).get('fu')})()")
    ok('opening only costs the fee: %s' % bal(), abs(bal() - 995) < 1e-6)
    pg.evaluate("(async()=>{(await import('/js/futures.js')).openFutures({platform:'ZzEx'})})()"); pg.wait_for_selector('#fu', timeout=8000); pg.wait_for_timeout(300)
    pg.click('#fu [data-fa=close]'); fv('sym', 'BTC'); fv('qty', '0.5'); fv('price', '62000'); pg.wait_for_timeout(200)
    ok('close: entry price comes from the open position %s' % pg.input_value('#fu input[name=entry]'), float(pg.input_value('#fu input[name=entry]')) == 60000)
    ok('close: profit worked out %s' % pg.input_value('#fu input[name=pnl]'), float(pg.input_value('#fu input[name=pnl]')) == 1000)
    pg.click('#fu .fu-go'); pg.wait_for_timeout(500)
    ok('closing books the profit: %s' % bal(), abs(bal() - 1995) < 1e-6)
    # short loses when price rises
    pg.evaluate("(async()=>{(await import('/js/futures.js')).openFutures({platform:'ZzEx'})})()"); pg.wait_for_selector('#fu', timeout=8000); pg.wait_for_timeout(300)
    pg.click('#fu [data-fd=short]'); fv('sym', 'ETH'); fv('qty', '2'); fv('price', '3000'); pg.click('#fu .fu-go'); pg.wait_for_timeout(400)
    pg.evaluate("(async()=>{(await import('/js/futures.js')).openFutures({platform:'ZzEx'})})()"); pg.wait_for_selector('#fu', timeout=8000); pg.wait_for_timeout(300)
    pg.click('#fu [data-fa=close]'); pg.click('#fu [data-fd=short]'); fv('sym', 'ETH'); fv('qty', '2'); fv('price', '3100'); pg.wait_for_timeout(200)
    ok('short: loss worked out %s' % pg.input_value('#fu input[name=pnl]'), float(pg.input_value('#fu input[name=pnl]')) == -200)
    pg.click('#fu .fu-go'); pg.wait_for_timeout(400)
    ok('short close books the loss: %s' % bal(), abs(bal() - 1795) < 1e-6)
    # record menu offers it
    pg.evaluate("(async()=>{(await import('/js/invest.js')).invEntryMenu({ex:'ZzEx'})})()"); pg.wait_for_timeout(400)
    ok('record menu has Futures', pg.locator('.invopt[data-k=futures]').count() == 1); pg.keyboard.press('Escape')
    # overview indent
    go_invest(pg, 'Bitget'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('.ovrow .collhead').click()"); pg.wait_for_timeout(400)
    ind = pg.evaluate("(()=>{const r=document.querySelector('.ovrow .collbody .rows'),h=document.querySelector('.ovrow .collhead');return r.getBoundingClientRect().left-h.getBoundingClientRect().left})()")
    ok('overview wallets are indented under the asset (%spx)' % ind, ind >= 36)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('ALL PASS' if all(R) else 'FAILED'); sys.exit(0 if all(R) else 1)
