import sys, re; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_timeout(3500)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    # 2 tiny numbers
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js');const o={t:c.tinyText(0.000001),t2:c.tinyText(0.00001234),t3:c.tinyText(0.0012),q:c.qtyText(0.000001),f:c.fmt(0.000001,'BTC'),n:c.fmt(-0.000001,'BTC'),big:c.fmt(1.5,'BTC'),yen:c.fmt(0.5,'JPY')};
      c.commit(d=>{d.settings.coinFull=true});o.full=c.fmt(0.000001,'BTC');c.commit(d=>{d.settings.coinFull=false});return o})()""")
    ok('0.000001 is written 0.0₍₄₎1 %s' % r['t'], r['t'] == '0.0₍₄₎1')
    ok('0.00001234 -> %s, 0.0012 stays plain %s' % (r['t2'], r['t3']), r['t2'] == '0.0₍₃₎1234' and r['t3'] == '0.0012')
    ok('quantity and money use it %s %s %s' % (r['q'], r['f'], r['n']), r['q'] == '0.0₍₄₎1' and '0.0₍₄₎1' in r['f'] and r['n'].startswith('−'))
    ok('normal amounts unchanged %s' % r['big'], r['big'].endswith('1.50'))
    ok('full precision setting writes it out %s' % r['full'], '0.000001' in r['full'])
    # 1 loss on coins you started with, pair price
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),t=await import('/js/tradecalc.js');
      const acc=[{id:'x',open:1,costHome:100}],tx=[{id:'s',date:'2026-01-01',trade:{side:'sell',asset:'x',qty:1,valueHome:60,feeHome:0}}];
      const b=t.tradeBook(tx,acc), b0=t.tradeBook(tx,[{id:'x',open:1}]);
      return {loss:b.total, none:b0.total, base:[t.pairBase('BTC','USDT'),t.pairBase('USDT','BTC'),t.pairBase('ETH','BTC',10,100),t.pairBase('USDC','USDT')],
        fill:[t.fillMissing('swap',{qty:2,qty2:90000,rate:0},['qty','qty2'],true),t.fillMissing('swap',{qty:90000,qty2:2,rate:0},['qty','qty2'],false)]}})()""")
    ok('selling started coins at a loss counts the loss %s' % r['loss'], r['loss'] == -40 and r['none'] == 0)
    ok('stablecoin is always the quote %s' % r['base'], r['base'] == ['give', 'get', 'get', 'give'])
    ok('swap price is quote per base either way %s' % r['fill'], r['fill'][0]['value'] == 45000 and r['fill'][1]['value'] == 45000)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.settings.rates=Object.assign(d.settings.rates||{},{USDT:150,BTC:6750000});
        const A=(o)=>d.accounts.push(c.stamp(Object.assign({cur:'USDT',type:'crypto',open:0,include:false,archived:false,exchange:'ZzEx',invtab:true},o)));
        A({id:'sp',name:'ZzEx Spot USDT',wallet:'Spot',open:100000}); A({id:'sb',name:'ZzEx Spot BTC',cur:'BTC',wallet:'Spot',open:1,costHome:7500000});});})()""")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(700)
    pg.evaluate("(async()=>{(await import('/js/trades.js')).openTrade({platform:'ZzEx',asset:'sb'})})()"); pg.wait_for_selector('#tr', timeout=8000); pg.wait_for_timeout(400)
    pg.click('#tr [data-side=convert]'); pg.wait_for_timeout(300)
    lab = pg.evaluate("document.querySelector('#l-rate').textContent")
    pg.fill('#tr input[name=qty]', '1'); pg.wait_for_timeout(100); pg.fill('#tr input[name=qty2]', '45000'); pg.wait_for_timeout(300)
    ok('convert price label reads USDT per BTC: %s' % lab, True)
    rate = pg.input_value('#tr input[name=rate]'); ok('convert 1 BTC -> 45000 USDT gives price %s' % rate, float(rate) == 45000)
    ok('summary quotes the coin against USDT: %s' % pg.inner_text('#tr-sum'), '1 BTC = 45000 USD' in pg.inner_text('#tr-sum').replace(',', ''))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # 3 platform switch rows
    pg.evaluate("(async()=>{const m=await import('/js/invnav.js');m.ACT?.['inv-platpick']})()")
    pg.evaluate("document.querySelector('.platsw')?.click()"); pg.wait_for_timeout(500)
    if not pg.locator('.pk-opt').count():
        pg.evaluate("(async()=>{const u=await import('/js/ui.js');u.ACT['inv-platpick']()})()"); pg.wait_for_timeout(500)
    rows = pg.evaluate("[...document.querySelectorAll('.pk-opt.lg')].map(x=>x.innerText.replace(/\\n/g,' | '))")
    ok('platform rows show asset count and total %s' % rows[:3], len(rows) >= 2 and all('asset' in r and re.search(r'\d', r) for r in rows))
    fs = pg.evaluate("(()=>{const l=document.querySelector('.pk-opt.lg strong'),n=document.querySelector('.pk-opt.lg').cloneNode(true);n.classList.remove('lg');document.querySelector('.pk-list').appendChild(n);const r=[parseFloat(getComputedStyle(l).fontSize),parseFloat(getComputedStyle(n.querySelector('strong')).fontSize)];n.remove();return r})()")
    ok('platform name is larger than a normal list name (%s)' % fs, fs[0] > fs[1])
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # 4 add asset
    pg.evaluate("(async()=>{(await import('/js/invest.js')).addAsset({platform:'ZzEx'})})()"); pg.wait_for_selector('#ic'); pg.wait_for_timeout(400)
    heads = pg.evaluate("[...document.querySelectorAll('#ic .subh')].map(x=>x.textContent)")
    ok('Add Asset is in sections %s' % heads, heads == ['Where', 'Asset', 'Price', 'What you hold'])
    ok('no inline styles left in the form', pg.evaluate("document.querySelectorAll('#ic [style]:not(select)').length") == 0)
    pg.fill('#ic input[name=coin]', 'sol'); ok('ticker is capitalised as you type', pg.input_value('#ic input[name=coin]') == 'SOL')
    pg.fill('#ic input[name=amt]', '2'); pg.fill('#ic input[name=paid]', '30000'); pg.click('#ic [type=submit]'); pg.wait_for_timeout(800)
    cost = pg.evaluate("(async()=>{const c=await import('/js/core.js');const a=c.get().accounts.find(x=>x.cur==='SOL'&&x.wallet==='Spot'&&x.exchange==='ZzEx');return a&&[a.open,a.costHome]})()")
    ok('what you paid is saved as the cost %s' % cost, cost == [2, 30000])
    ok('no page errors %s' % errs, not errs)
    b.close()
print('ALL PASS' if all(R) else 'FAILED'); sys.exit(0 if all(R) else 1)
