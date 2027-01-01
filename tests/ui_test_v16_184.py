# v16.184: no "just a transfer" for conversions; past ones get gain and loss by themselves; coin to coin counts; the
# Currency Exchange report shows weighted average rates by year; things that wear out show an estimated resale value.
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
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.settings.mode='advanced';d.settings.rates={...(d.settings.rates||{}),ZZC:70,ZZD:1000,ZZY:0.4};
        const mk=(id,name,type,cur,x={})=>d.accounts.push(c.stamp({id,name,type,cur,open:0,include:false,...x}));
        mk('bk','Zz Bank','bank','PHP',{open:900000,include:true}); mk('ca','Zz Wallet C','crypto','ZZC'); mk('da','Zz Wallet D','crypto','ZZD'); mk('car','Zz Car','asset','PHP',{lossPct:20});
        const tr=(id,date,x)=>d.txs.push(c.stamp({id,kind:'transfer',date,name:id,fx:1,cur:'PHP',...x}));
        tr('old1','2025-03-01 10:00:00',{amount:600,acct:'bk',toAcct:'ca',toAmount:10,notP2p:true});
        tr('old2','2026-03-01 10:00:00',{amount:1950,acct:'bk',toAcct:'ca',toAmount:30});
        tr('old3','2026-05-01 10:00:00',{amount:5,cur:'ZZC',fx:70,acct:'ca',toAcct:'da',toAmount:0.35});
        tr('old4','2026-06-01 10:00:00',{amount:10,cur:'ZZC',fx:70,acct:'ca',toAcct:'bk',toAmount:700});
        tr('car1','2025-01-01 10:00:00',{amount:500000,acct:'bk',toAcct:'car',toAmount:500000});});})()""")
    pg.wait_for_timeout(1500)
    tx = lambda i: pg.evaluate("async i=>(await import('/js/core.js')).get().txs.find(t=>t.id===i)", i)
    check('past conversions got their details', all((tx(i).get('trade') or {}).get('side') == s for i, s in [('old1', 'buy'), ('old2', 'buy'), ('old3', 'convert'), ('old4', 'sell'), ('car1', 'buy')]))
    check('amounts and names stay', tx('old4')['name'] == 'old4' and tx('old4')['amount'] == 10 and tx('old4')['toAmount'] == 700)
    g = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/tradecalc.js');return Object.fromEntries(m.tradeBook(c.get().txs,c.get().accounts).realized.map(r=>[r.id,Math.round(r.gain*100)/100]))}")
    check(f'gain on the coin to coin and on the sale {g}', abs(g['old4'] - (700 - 637.5)) < 0.01 and abs(g['old3'] - (350 - 318.75)) < 0.01)
    html = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/fxreport.js');const d=document.createElement('div');d.innerHTML=m.fxReportHtml(c.get());return d.textContent}")
    i = html.find('Average price of 1 ZZC in PHP'); part = html[i:i+200]
    check(f'weighted average and years: {part}', 'All years' in part and '₱63.75' in part and '₱60' in part and '₱65' in part and 'Sold ₱70' in part)
    pg.evaluate("(async()=>{location.hash='#/invest';await new Promise(r=>setTimeout(r,600));(await import('/js/invnav.js')).setSec('overview');window.dispatchEvent(new Event('sukli-render'))})()"); pg.wait_for_timeout(1500)
    pg.locator('[data-act=fx-report]').first.click(); pg.wait_for_timeout(700)
    check('the report opens from Investments', 'Currency Exchange' in pg.locator('.sheet').last.inner_text())
    pg.screenshot(path='/tmp/fx184.png')
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    perf = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/invest.js');const d=document.createElement('div');d.innerHTML=m.assetPerfHtml(c.get(),c.get().accounts.find(a=>a.id==='car'));return d.textContent}")
    check(f'estimated resale value: {perf}', 'Estimated resale value' in perf and 'Loss' in perf)
    # coin to coin from the transfer form records itself, with no question and no on/off box
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry({preset:{kind:'transfer',acct:'ca',toAcct:'da'}}))"); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    pg.fill('#f-amount', '4'); pg.fill('#f-toamt', '0.4'); pg.wait_for_timeout(400)
    check('no transfer on/off box, and the gain is shown', pg.locator('#f-conv').count() == 0 and 'Estimated gain' in pg.locator('#f-gain').inner_text())
    pg.locator('[data-e=save]').first.click(); pg.wait_for_timeout(1000)
    t = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.slice(-1)[0]")
    check('saved as a conversion', pg.locator('[data-ans]').count() == 0 and (t.get('trade') or {}).get('side') == 'convert')
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
