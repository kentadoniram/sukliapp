# v16.86: tags in account rows, per-entry rate (fxm) never moves the reference rate, hand-typed futures loss, realized P/L as report-only entries, calculator display
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    # 2: a typed rate on one entry does not move the reference rate
    r=pg.evaluate("""(async()=>{const c=await import('/js/core.js');const db=c.get();
      const mk=(fx,fxm,d)=>({id:'x'+d,kind:'expense',date:'2026-12-0'+d+' 10:00:00',cur:'USDT',fx,hfx:fx,fxm,amount:1,acct:db.accounts[0].id,updatedAt:d});
      const base=[1,2,3,4,5].map(i=>mk(65,undefined,i)); const d0={...db,txs:[...base]};
      const before=c.lastTxRate?c.lastTxRate(d0,'USDT'):0;
      const d1={...db,txs:[...base,mk(45,true,6)]}; const after=c.lastTxRate(d1,'USDT');
      const d2={...db,txs:[...base,mk(45,undefined,6)]}; const plain=c.lastTxRate(d2,'USDT');
      return [before,after,plain]})()""")
    ok('manual-rate entry (fxm) leaves the reference rate alone %s'%r, r[0]==r[1]==65 and r[2]>0, r)
    # 5: memo entry changes no balance
    r=pg.evaluate("""(async()=>{const c=await import('/js/core.js');const db=c.get();const a=db.accounts.find(x=>!x.deleted);
      const t={id:'m1',kind:'expense',date:'2026-12-05 10:00:00',cur:c.HOME,fx:1,amount:500,acct:a.id,memo:true,pnlOf:'zz'};
      const b0=c.balances(db).get(a.id), b1=c.balances({...db,txs:[...db.txs,t]}).get(a.id);
      return [b0,b1,c.deltaFor(t,a.id)]})()""")
    ok('a report-only entry never moves a balance %s'%r, r[0]==r[1] and r[2]==0, r)
    # calculator display wraps a long sum and shows the answer
    pg.evaluate("(async()=>{const m=await import('/js/ui.js'); (m.ACT.add||m.ACT.new||(()=>{}))()})()"); pg.wait_for_timeout(600)
    if pg.query_selector('#f-amount'):
        pg.click('.calcbtn'); pg.wait_for_timeout(200)
        for k in '12+34×5−6÷2': pg.click('.keypad [data-v="%s"]'%k)
        t=pg.inner_text('.calcdisp'); ok('calculator shows the working and the answer %r'%t, '12 + 34 × 5 − 6 ÷ 2' in t and '=' in t, t)
    else: ok('entry sheet opened', False)
    ok('no page errors %s'%errs, not errs)
print('fails',res.count(False))
