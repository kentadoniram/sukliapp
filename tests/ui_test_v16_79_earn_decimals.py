# v16.79 Earn sheet shows at most two decimals; older: Earn APR history: each rate with its date and time, hours use the rate of their own period, edits recalculate from that moment
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'),e=await import('/js/earn.js');const now=Date.now(),H=3600e3;window.__now=now;
      c.commit(d=>{
        const A=(id,w,open,extra)=>d.accounts.push(c.stamp({id,name:'Zeta '+w,wallet:w,cur:'USDT',type:'crypto',assetType:'crypto',exchange:'Zeta',open,include:false,archived:false,invtab:true,...extra}));
        A('sp','Spot',2000);A('er','Earn',0,{earn:{on:true,apy:17.52,apyHist:[{at:0,apy:8.76},{at:e.floorHour(now-30*H)+30*60000,apy:17.52}],payTo:'spot',lastHour:e.floorHour(now-100*H),trackFrom:now-100*H,lastSlot:now}});
        d.txs.push(c.stamp({id:'subA',kind:'transfer',date:c.nowStamp(new Date(now-72*H)),acct:'sp',toAcct:'er',cur:'USDT',amount:1000,fx:1,name:'Earn move'}));
        e.runEarn(d,now);});})()""")
    pg.evaluate("(async()=>{const m=await import('/js/earnui.js');m.openEarn('er')})()"); pg.wait_for_selector('#aprhist'); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelectorAll('[data-ew]').forEach(b=>b.click())"); pg.wait_for_timeout(300)
    import re; txt = pg.evaluate("document.querySelector('.sheet').innerText"); print(sorted(set(re.findall(r'[^\\s]*\\d\\.\\d{3,}[^\\s]*', txt)))[:20])
    vals = pg.evaluate("[...document.querySelectorAll('.sheet .calfacts b, .sheet .facts b')].map(x=>x.textContent)")
    long = [v for v in vals if __import__('re').search(r'\\.\\d{3,}', v)]
    ok('Earn sheet lists values (%d) none with more than 2 decimals %s' % (len(vals), long[:3]), len(vals) >= 5 and not long)
    f = pg.evaluate("(async()=>{const c=await import('/js/core.js');const x=0.123456;return [c.fmt(x,'USDT',{cut2:true}), x]})()")
    ok('display cuts to 2 decimals while the number itself is untouched %s' % f, f[0].endswith('0.12') and f[1] == 0.123456)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('ALL PASS' if all(res) else 'FAILED')
