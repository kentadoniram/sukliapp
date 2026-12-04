import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
# v16.76: interest follows its destination, is worked out again when an old entry changes, and Earn never subscribes by itself when Automatic Subscription is off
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
    pg.wait_for_timeout(900)
    info = lambda: pg.evaluate("(async()=>{const c=await import('/js/core.js');const l=c.get().txs.filter(t=>!t.deleted&&String(t.id).startsWith('int-er-'));return {n:l.length,sum:l.reduce((s,t)=>s+t.amount,0),accts:[...new Set(l.map(t=>t.acct))]}})()")
    a = info(); ok('interest is paid to Spot %s' % a, a['n'] > 5 and a['accts'] == ['sp'])
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const t=d.txs.find(x=>x.id==='d1');t.amount=300;t.toAmount=300;c.stamp(t)})})()"); pg.wait_for_timeout(1500)
    b2 = info(); ok('changing an old transfer works interest out again (%.4f -> %.4f)' % (a['sum'], b2['sum']), b2['sum'] > a['sum'] * 2.5 and b2['n'] == a['n'])
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const t=d.txs.find(x=>x.id==='d1');t.deleted=true;c.stamp(t)})})()"); pg.wait_for_timeout(1500)
    c3 = info(); ok('deleting it removes the interest it earned %s' % c3, c3['sum'] == 0 or c3['n'] == 0)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const t=d.txs.find(x=>x.id==='d1');t.deleted=false;c.stamp(t)})})()"); pg.wait_for_timeout(1500)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'),f=await import('/js/finance.js');c.commit(d=>{const a=d.accounts.find(x=>x.id==='er');a.interestTo='';c.stamp(a);f.postInterest(d,undefined,{er:f.interestChangeFrom({interestTo:'spot'},{interestTo:''})||'2000-01-01'})})})()"); pg.wait_for_timeout(800)
    d4 = info(); ok('destination changed to This account: past entries follow %s' % d4, d4['accts'] == ['er'])
    # Earn engine
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'),e=await import('/js/earn.js');const now=Date.now();
      c.commit(d=>{d.accounts.push(c.stamp({id:'sp2',name:'ZzEx2 Spot USDT',wallet:'Spot',cur:'USDT',type:'crypto',open:500,include:false,archived:false,exchange:'ZzEx2',invtab:true}),
        c.stamp({id:'ea',name:'ZzEx2 Earn USDT',wallet:'Earn',cur:'USDT',type:'crypto',open:100,include:false,archived:false,exchange:'ZzEx2',invtab:true,earn:{on:true,apy:12,apyHist:[{at:0,apy:12}],payTo:'spot',subOn:false,trackFrom:now-4*864e5,lastHour:now-4*864e5,lastSlot:now-4*864e5}}));
        e.runEarn(d,now);});})()""")
    ear = lambda: pg.evaluate("(async()=>{const c=await import('/js/core.js');const t=c.get().txs.filter(x=>!x.deleted&&x.earnAcct==='ea'&&x.kind==='income');return {n:t.length,accts:[...new Set(t.map(x=>x.acct))],auto:c.get().txs.filter(x=>x.earnAuto&&!x.deleted).length}})()")
    e1 = ear(); ok('Earn with Automatic Subscription off: interest in Spot, no automatic subscription %s' % e1, e1['n'] >= 3 and e1['accts'] == ['sp2'] and e1['auto'] == 0)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=d.accounts.find(x=>x.id==='ea');a.earn={...a.earn,payTo:'earn'};c.stamp(a)})})()"); pg.wait_for_timeout(1500)
    e2 = ear(); ok('Pay Interest To Earn moves past entries %s' % e2, e2['accts'] == ['ea'])
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=d.accounts.find(x=>x.id==='ea');a.earn={...a.earn,payTo:'spot'};c.stamp(a)})})()"); pg.wait_for_timeout(1500)
    e3 = ear(); ok('and back to Spot %s' % e3, e3['accts'] == ['sp2'] and e3['auto'] == 0)
    ok('no page errors %s' % errs, not errs); b.close()
raise SystemExit(0 if all(R) else 1)
