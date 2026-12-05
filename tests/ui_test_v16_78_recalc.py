import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
# v16.78: interest follows its destination, is worked out again when an old entry changes, and Earn never subscribes by itself when Automatic Subscription is off
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'),f=await import('/js/finance.js');const day=n=>{const d=new Date(Date.now()-n*864e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
      c.commit(d=>{d.settings.rates=Object.assign(d.settings.rates||{},{USDT:150});
        const A=(o)=>d.accounts.push(c.stamp(Object.assign({cur:'USDT',type:'crypto',open:0,include:false,archived:false,exchange:'ZzEx',invtab:true},o)));
        A({id:'sp',name:'ZzEx Spot USDT',wallet:'Spot',open:1000});
        A({id:'er',name:'ZzEx Earn USDT',wallet:'Earn',apy:10,interestFrom:day(20),interestTo:'spot'});
        d.txs.push(c.stamp({id:'d1',kind:'transfer',amount:100,cur:'USDT',fx:150,date:day(15)+' 10:00:00',name:'Sub',acct:'sp',toAcct:'er',toAmount:100}));
        f.postInterest(d);});})()""")
    info = lambda: pg.evaluate("(async()=>{const c=await import('/js/core.js');const l=c.get().txs.filter(t=>!t.deleted&&String(t.id).startsWith('int-er-'));return {n:l.length,sum:l.reduce((s,t)=>s+t.amount,0)}})()")
    a = info(); ok('interest exists %s' % a, a['n'] > 5)
    # pretend an older version worked these out wrongly: wrong amounts, old engine stamp
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.txs.filter(t=>String(t.id).startsWith('int-er-')).forEach(t=>{t.amount=t.amount*7;c.stamp(t)});const x=d.accounts.find(a=>a.id==='er');x.intEngV='15.0';c.stamp(x)})})()"); pg.wait_for_timeout(1800)
    b2 = info(); ok('first run on a new version works old interest out again (%.4f -> %.4f)' % (a['sum'] * 7, b2['sum']), abs(b2['sum'] - a['sum']) < a['sum'] * 0.05)
    st = pg.evaluate("(async()=>{const c=await import('/js/core.js'),e=await import('/js/earn.js');return c.get().accounts.find(a=>a.id==='er').intEngV===e.engineStamp()})()")
    ok('and it is stamped so it is not repeated', st)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('ALL PASS' if all(R) else 'FAILED'); sys.exit(0 if all(R) else 1)
