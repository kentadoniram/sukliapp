# v16.175: P2P buy/sell from a bank; platform and kind filters; hide interest in Investments; no rate or conversion for a same-asset transfer.
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 393, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block')
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const t=await import('/js/tokens.js'),c=await import('/js/core.js');
      for (const [e,cur] of [['Binance','USDT'],['Bitget','USDT'],['Bybit','USDT']]) t.ensureAsset(e,cur);
      c.commit(d=>{d.settings.rates={...(d.settings.rates||{}),USDT:58};d.accounts.find(a=>a.exchange==='Binance'&&a.cur==='USDT').open=100;
        const id=e=>d.accounts.find(a=>a.exchange===e&&a.cur==='USDT').id, now=c.nowStamp();
        d.txs.push(c.stamp({id:'x1',kind:'transfer',date:now,name:'to Bitget',amount:5,cur:'USDT',fx:58,acct:id('Binance'),toAcct:id('Bitget'),toAmount:5}));
        d.txs.push(c.stamp({id:'x2',kind:'transfer',date:now,name:'to Bybit',amount:5,cur:'USDT',fx:58,acct:id('Binance'),toAcct:id('Bybit'),toAmount:5}));
        d.txs.push(c.stamp({id:'x3',kind:'income',date:now,name:'Daily interest',amount:0.1,cur:'USDT',fx:58,acct:id('Binance'),auto:true,earnDay:true}));});
      location.hash='#/invest'; await new Promise(r=>setTimeout(r,900)); (await import('/js/invnav.js')).selectPlatform('Binance');})()""")
    pg.wait_for_timeout(1500)
    pg.click('[data-act=add]'); pg.wait_for_selector('.invopts')
    keys = pg.eval_on_selector_all('.invopts [data-k]', 'e=>e.map(x=>x.dataset.k)')
    check(f'P2P is offered and Futures is last {keys}', 'p2p' in keys and keys[-1] == 'futures')
    pg.click('.invopts [data-k=p2p]'); pg.wait_for_selector('#p2pf'); pg.wait_for_timeout(400)
    cur = pg.evaluate("async()=>{const c=await import('/js/core.js'),a=c.get().accounts,f=document.querySelector('#p2pf');const x=a.find(q=>q.id===f.elements.coin.value),y=a.find(q=>q.id===f.elements.bank.value);return [x.exchange,x.cur,y.cur,y.type]}")
    check(f'coin and bank prefilled {cur}', cur[:3] == ['Binance', 'USDT', 'PHP'])
    bank = pg.evaluate("document.querySelector('#p2pf').elements.bank.value"); coin = pg.evaluate("document.querySelector('#p2pf').elements.coin.value")
    bal = lambda i: pg.evaluate("async i=>(await import('/js/core.js')).balances((await import('/js/core.js')).get()).get(i)||0", i)
    b0, c0 = bal(bank), bal(coin)
    pg.fill('#p2pf [name=qty]', '10'); pg.fill('#p2pf [name=price]', '59.5')
    check('total worked out', pg.input_value('#p2pf [name=total]') == '595')
    pg.screenshot(path='/tmp/p2p.png')
    pg.click('[data-save]'); pg.wait_for_timeout(500)
    if pg.locator('.sheet .btn').filter(has_text='Record anyway').count(): pg.locator('.sheet .btn').filter(has_text='Record anyway').click()
    pg.wait_for_timeout(1200)
    check(f'bank goes down, coin goes up ({bal(bank)-b0}, {bal(coin)-c0})', abs(bal(bank) - b0 + 595) < 1e-6 and abs(bal(coin) - c0 - 10) < 1e-6)
    t = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.find(x=>x.trade&&x.trade.p2p)")
    check('saved as a P2P buy', t and t['trade']['side'] == 'buy' and t['kind'] == 'transfer')
    card = pg.locator('#plattx')
    check('green Buy tag on the row', card.locator('.pill.p2ptag.buy').count() == 1)
    card.locator('.txfdd summary').click(); pg.wait_for_timeout(300)
    tabs = card.locator('.txfdd').first.inner_text()
    check('P2P and Transfer filters', 'P2P' in tabs and 'Transfer' in tabs)
    opts = lambda: pg.eval_on_selector_all('#plattx [data-pf] option', 'e=>e.map(x=>x.textContent)')
    pick = lambda sel, v: pg.evaluate("([s,v])=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}", [sel, v])
    check(f'platform dropdown {opts()}', opts()[0] == 'All platforms' and any(o.startswith('Bitget') for o in opts()) and any(o.startswith('Bybit') for o in opts()) and not any(o.startswith('Binance') for o in opts()))
    pick('#plattx [data-pf]', 'Bitget'); pg.wait_for_timeout(600)
    r = pg.locator('#plattx .rows').inner_text()
    check('only Bitget entries', 'to Bitget' in r and 'to Bybit' not in r)
    pick('#plattx [data-pf]', ''); pg.wait_for_timeout(500)
    if not pg.locator('#plattx [data-txf=p2p]').is_visible(): pg.click('#plattx .txfdd summary')
    pg.locator('#plattx [data-txf=p2p]').check(); pg.wait_for_timeout(600)
    check('P2P filter', pg.locator('#plattx .rows .txrow').count() == 1)
    pg.locator('#plattx .txfdd [data-act=inv-txf]').click(); pg.wait_for_timeout(600)
    check('interest listed first', 'Daily interest' in pg.locator('#plattx').inner_text())
    pg.locator('#plattx [data-hideearn]').check(); pg.wait_for_timeout(700)
    check('interest hidden', 'Daily interest' not in pg.locator('#plattx').inner_text())
    pg.locator('#plattx').screenshot(path='/tmp/list.png')
    pg.locator('#plattx [data-hideearn]').uncheck(); pg.wait_for_timeout(700)
    check('interest back', 'Daily interest' in pg.locator('#plattx').inner_text())
    pg.locator('#plattx .txrow').filter(has_text='Buy 10 USDT').click(); pg.wait_for_selector('.tradefacts')
    head = pg.locator('.sheet').last.inner_text()
    check('P2P detail with price', 'P2P buy' in head and '59.5' in head)
    pg.locator('.sheet [data-edit]').click(); pg.wait_for_selector('#p2pf'); pg.wait_for_timeout(300)
    check('edit opens P2P form', pg.input_value('#p2pf [name=price]') == '59.5')
    pg.click('#p2pf [data-side=sell]'); pg.fill('#p2pf [name=price]', '60'); pg.click('[data-save]'); pg.wait_for_timeout(500)
    if pg.locator('.sheet .btn').filter(has_text='Record anyway').count(): pg.locator('.sheet .btn').filter(has_text='Record anyway').click()
    pg.wait_for_timeout(1200)
    check(f'changed to a sale ({bal(bank)-b0}, {bal(coin)-c0})', abs(bal(bank) - b0 - 600) < 1e-6 and abs(bal(coin) - c0 + 10) < 1e-6)
    check('red Sell tag', pg.locator('#plattx .pill.p2ptag.sell').count() == 1)
    # same asset, another platform: no conversion and no rate
    pg.click('[data-act=add]'); pg.wait_for_selector('.invopts'); pg.click('.invopts [data-k=transfer]'); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(800)
    sheet = pg.locator('.sheet').last.inner_text()
    check('no exchange rate or conversion for USDT to USDT', 'Exchange Rate' not in sheet and pg.locator('#f-conv').count() == 0 and pg.locator('#fxline').inner_text() == '')
    pg.screenshot(path='/tmp/xfer.png')
    n = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.length")
    pg.fill('#f-amount', '1'); pg.locator('.sheet button[type=submit], .sheet [data-e=save]').first.click(); pg.wait_for_timeout(900)
    check('transfer saves without a rate', pg.evaluate("async()=>(await import('/js/core.js')).get().txs.length") == n + 1)
    pg.wait_for_timeout(300)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'),x=await import('/js/xferview.js');x.openTransfers(c.thisMonth(),null,'inv')})()"); pg.wait_for_timeout(900)
    s = pg.locator('.sheet').last
    check('transfers list has a platform dropdown', s.locator('[data-pf]').count() == 1)
    pg.evaluate("()=>{const e=[...document.querySelectorAll('.sheet [data-pf]')].pop();e.value='Bybit';e.dispatchEvent(new Event('change',{bubbles:true}))}"); pg.wait_for_timeout(900)
    body = pg.locator('#xfbody').inner_text()
    check('transfers filtered by platform', 'to Bybit' in body and 'to Bitget' not in body)
    pg.screenshot(path='/tmp/xfers.png')
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
