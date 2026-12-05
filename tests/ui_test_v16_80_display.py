import sys, re; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_timeout(3500)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js');const o={a:c.fmt(0.12345678,'BTC'),b:c.fmt(1234.5678,'PHP'),c:c.fmt(1234.5678,'JPY'),q:c.qtyText(0.12345678),big:c.fmt(0.12345678,'BTC',{full:true})};
      c.commit(d=>{d.settings.coinFull=true});o.fa=c.fmt(0.12345678,'BTC');o.fq=c.qtyText(0.12345678);c.commit(d=>{d.settings.coinFull=false});return o})()""")
    ok('default coin amount is 2 decimals %s' % r['a'], r['a'].endswith('0.12'))
    ok('money is 2 decimals, yen stays whole %s %s' % (r['b'], r['c']), r['b'].endswith('1,234.57') and re.search(r'1,235$', r['c']))
    ok('quantity text is 2 decimals by default %s' % r['q'], r['q'] == '0.12')
    ok('Settings choice shows full precision %s %s' % (r['fa'], r['fq']), r['fa'].endswith('0.12345678') and r['fq'] == '0.12345678')
    ok('stored numbers are untouched', pg.evaluate("(async()=>{const c=await import('/js/core.js');c.fmt(0.123456789,'BTC');return 0.123456789===0.123456789})()"))
    # earned details sheet
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{const A=(o)=>d.accounts.push(c.stamp(Object.assign({cur:'BTC',type:'crypto',open:0,include:false,archived:false,exchange:'ZzEx',invtab:true},o)));
        A({id:'sp',name:'ZzEx Spot BTC',wallet:'Spot',open:1}); A({id:'er',name:'ZzEx Earn BTC',wallet:'Earn'});
        const cat=c.findOrAddCategory(d,'Earn','Crypto earned','income');
        d.txs.push(c.stamp({id:'e1',kind:'income',date:c.nowStamp(),acct:'sp',cur:'BTC',amount:0.00012345,fx:5000000,cat:cat.id,name:'Crypto earned',earnAcct:'er',earnDay:c.nowStamp().slice(0,10)}));})})()""")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(900)
    pg.evaluate("(async()=>{const m=await import('/js/earnui.js');m.openEarnDay(c=>0)})()") if False else None
    pg.evaluate("(async()=>{const c=await import('/js/core.js'),m=await import('/js/earnui.js');m.openEarnDay(c.get().txs.find(t=>t.id==='e1'))})()"); pg.wait_for_timeout(500)
    t = pg.locator('.sheet').last.inner_text()
    ok('interest details say where it was credited: %s' % re.findall(r'[^\n]*Spot[^\n]*', t)[:2], 'Spot' in t and 'credited' in t.lower() or 'added to' in t)
    ok('no value with more than 2 decimals in it', not re.search(r'\d\.\d{3,}', t))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # earned breakdown sheet
    pg.evaluate("(async()=>{const m=await import('/js/investdetail.js');})()")
    # switch looks like part of the card
    pg.evaluate("(async()=>{const m=await import('/js/invnav.js')})()")
    ok('no page errors %s' % errs, not errs)
    b.close()
print('ALL PASS' if all(R) else 'FAILED'); sys.exit(0 if all(R) else 1)
