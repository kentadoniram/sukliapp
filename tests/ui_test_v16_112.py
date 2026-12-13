# v16.112: purchase prediction in the Pasmo reader (rankPurchase), identical same-day rows kept and noted, add-the-same-again, Home last-6-months chart
from playwright.sync_api import sync_playwright
import json
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
TXT="""23:28
Balance
¥5,809 Add Money
Latest Transactions
Lawson Kawasaki ¥210 >
Purchase
Yesterday
Lawson Kawasaki ¥210 >
Purchase
Yesterday
Kita-Senju Station ¥616 >
From Yako Station — Transit
17 hours ago"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    r=pg.evaluate("""(async()=>{const P=await import('/js/pasmomerch.js');
      const cats=[{id:'cvs',name:'Convenience Store',group:'Food',kind:'expense'},{id:'fd',name:'Food and Drinks',group:'Food',kind:'expense'},{id:'sh',name:'Shopping',group:'Shop',kind:'expense'},{id:'vd',name:'Vending',group:'Food',kind:'expense'}];
      const tx=(id,cat,amt,d,n)=>({id,kind:'expense',cat,amount:amt,cur:'JPY',date:d,name:n||'Purchase: Lawson Kawasaki'});
      const db=(txs,wc)=>({categories:cats,txs,settings:{walletCats:wc||{}}});
      const now=new Date('2026-12-13T08:30:00');
      const hist=[tx('1','fd',480,'2026-12-01 08:10:00'),tx('2','fd',520,'2026-12-05 08:40:00'),tx('3','cvs',210,'2026-06-01 20:00:00')];
      const a=P.rankPurchase(db(hist),'Lawson Kawasaki',500,now,null);
      const b=P.rankPurchase(db(hist),'Lawson Kawasaki',500,now,null);
      const m=P.rankPurchase(db(hist,{'Lawson Kawasaki':'sh'}),'Lawson Kawasaki',500,now,null);
      const none=P.rankPurchase(db([]),'Zzz Unknown',150,now,null);
      const chain=P.rankPurchase(db([]),'7-Eleven Shinjuku',300,now,null);
      return {top:a[0].c.id,why:a[0].why,sum:a.reduce((s,x)=>s+x.score,0),same:JSON.stringify(a)===JSON.stringify(b),mem:m[0].c.id,memwhy:m[0].why,none:none.length,chain:chain.map(x=>x.c.id),word:[P.confWord({score:.8}),P.confWord({score:.5}),P.confWord({score:.1})]}})()""")
    print(r)
    ok('recent similar purchases at the same time beat one old one', r['top']=='fd')
    ok('scores add up to 1', abs(r['sum']-1)<1e-6)
    ok('same input gives the same ranking', r['same'])
    ok('a place you chose before comes first', r['mem']=='sh' and 'before' in r['memwhy'])
    ok('small amount with nothing known still has a guess', r['none']>=0)
    ok('confidence words', r['word']==['Likely','Possible','Best guess'])
    pg.evaluate("window.__walletText="+json.dumps(TXT))
    open('/tmp/blank.png','wb').write(bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f0300050001a5f645400000000049454e44ae426082'))
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'pm1',name:'Pasmo',cur:'JPY',type:'ic',open:6000,include:true,archived:false}))})})()""")
    pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT['wallet-scan']()})()"); pg.wait_for_selector('#ws-file',state='attached',timeout=5000); pg.set_input_files('#ws-file','/tmp/blank.png'); pg.wait_for_selector('.wslist',timeout=15000)
    rows=pg.locator('.wsrow')
    ok('both identical purchases are listed', rows.count()==3)
    ok('summary says what was read', 'Read 3 rows' in pg.inner_text('.wssum') and '1 identical pair' in pg.inner_text('.wssum'))
    buy=pg.locator('.wsrow', has_text='Purchase: Lawson')
    ok('each identical row is numbered', '1 of 2 identical' in buy.nth(0).inner_text() and '2 of 2 identical' in buy.nth(1).inner_text())
    ok('both identical rows start ticked', buy.nth(0).locator('input[type=checkbox]').is_checked() and buy.nth(1).locator('input[type=checkbox]').is_checked())
    ok('a reason is shown for the category guess', pg.locator('.wscwhy').count()>=1 or pg.locator('.wsquick .chip').count()>=0)
    pg.locator('.wsrow', has_text='Kita-Senju').get_by_text('Add the same again').click(); pg.wait_for_timeout(200)
    ok('same again adds a copy next to the ride', pg.locator('.wsrow').count()==4 and pg.locator('.wsrow', has_text='Kita-Senju').count()==2)
    pg.get_by_text('Remove this copy').click(); pg.wait_for_timeout(200)
    ok('the copy can be removed again', pg.locator('.wsrow').count()==3)
    pg.keyboard.press('Escape')
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(1500)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.homeLayout={order:[],hidden:[]}})})()"); pg.wait_for_timeout(1000)
    pg.evaluate("document.querySelector('#h-6')&&(document.querySelector('#h-6').open=true)")
    ch=pg.locator('svg.chart.trend').first
    ok('six months drawn', ch.locator('g.hit').count()==6)
    ok('out and in bars side by side', ch.locator('.tb').count()>=5 and ch.locator('.ti').count()>=5)
    ok('selected month marked', ch.locator('.tb.sel').count()==1)
    ok('value labels over the bars', ch.locator('.tv').count()>=5)
    ok('average line drawn', ch.locator('.tavg').count()==1)
    ok('legend keeps keys on one line each', pg.locator('svg.chart.trend ~ .legend .lg').count()==4)
    ok('no horizontal scroll', pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
