# v16.128: Entry details show every input; the usual cashback / tax / discount is offered; Quick Glance charts say what they show
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    # history: red cake always gave 5 pesos back; a shop trip always had 12% tax and a 10% discount
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');const a=c.get().accounts.find(x=>!x.deleted&&x.type==='bank'&&x.cur===c.HOME)||c.get().accounts.find(x=>!x.deleted&&x.type==='bank');
      c.commit(d=>{for(let i=1;i<=3;i++){const day=new Date(Date.now()-i*864e5*3).toISOString().slice(0,10)+'T10:00';
        d.txs.push({id:'rc'+i,kind:'expense',name:'Red cake',amount:95,cur:a.cur,fx:1,acct:a.id,date:day,cat:'',cashback:{mode:'fixed',v:5,id:'cb'+i},updatedAt:1,createdAt:1});
        d.txs.push({id:'mk'+i,kind:'expense',name:'Corner Mart',amount:200,cur:a.cur,fx:1,acct:a.id,date:day,cat:'',items:[{n:'Rice',amt:200,q:1,cat:''},{n:'Discount',amt:-20,wd:true,dm:'pct',dv:10,cat:''},{n:'Tax',amt:21.6,tax:true,tm:'pct',tv:12,cat:''}],updatedAt:1,createdAt:1});}})})()""")
    pg.wait_for_timeout(500)
    # the usual extras
    r=pg.evaluate("import('/js/extrahints.js').then(m=>import('/js/core.js').then(c=>m.usualExtras(c.get(),'red cake')))")
    ok('red cake: cashback 5 fixed, 3 of 3', r['cb'] and r['cb']['mode']=='fixed' and r['cb']['v']==5 and r['cb']['n']==3 and r['cb']['of']==3)
    r2=pg.evaluate("import('/js/extrahints.js').then(m=>import('/js/core.js').then(c=>m.usualExtras(c.get(),'Corner Mart')))")
    ok('corner mart: 12% tax and 10% discount', r2['tax'] and r2['tax']['v']==12 and r2['wd'] and r2['wd']['v']==10 and not r2['cb'])
    r3=pg.evaluate("import('/js/extrahints.js').then(m=>import('/js/core.js').then(c=>m.usualExtras(c.get(),'Something new')))")
    ok('an unknown name has no habit', not r3['cb'] and not r3['tax'] and not r3['wd'])
    # in the form
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(800)
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(300)
    pg.fill('#f-what','Red cake'); pg.wait_for_timeout(500)
    chip=pg.locator('#smarthint [data-v=x-cb]')
    ok('the form offers the usual cashback', chip.count()==1 and '3 of 3' in chip.inner_text() and '5' in chip.inner_text())
    pg.fill('#f-amount','95'); pg.evaluate("document.querySelector('#smarthint [data-v=x-cb]').click()"); pg.wait_for_timeout(400)
    ok('one tap adds it to the entry', 'Cashback' in pg.inner_text('#cbrow') and '5.00' in pg.inner_text('#cbrow'))
    ok('...and the hint is gone', pg.locator('#smarthint [data-v=x-cb]').count()==0)
    pg.fill('#f-what','Totally different'); pg.wait_for_timeout(400)
    ok('another name has no suggestion', pg.locator('#smarthint [data-v^=x-]').count()==0)
    pg.evaluate("document.querySelectorAll('.sheet,.scrim').forEach(e=>e.remove())"); pg.wait_for_timeout(500)
    # the saved entry shows everything
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');const a=c.get().accounts.find(x=>!x.deleted&&x.type==='bank'&&x.cur===c.HOME)||c.get().accounts.find(x=>!x.deleted&&x.type==='bank');
      c.commit(d=>{d.txs.push({id:'full1',kind:'expense',name:'Corner Mart haul',amount:300,cur:a.cur,fx:1,acct:a.id,date:c.nowStamp().slice(0,10)+'T12:00',cat:'',cashback:{mode:'pct',v:2,id:'cbx'},
        items:[{n:'Rice',amt:250,q:2,u:125,cat:'',dm:'pct',dv:10,d:25},{n:'Discount',amt:-20,wd:true,dm:'pct',dv:10,cat:''},{n:'Tax',amt:21.6,tax:true,tm:'pct',tv:12,cat:''}],updatedAt:1,createdAt:Date.now()})})})()""")
    pg.evaluate("import('/js/entryview.js').then(m=>m.openEntryView('full1'))"); pg.wait_for_selector('details.itemdet'); pg.wait_for_timeout(300)
    t=pg.inner_text('.sheet')
    ok('Cashback shows its amount and basis', 'Cashback' in t and '6.00' in t and '2% of' in t)
    pg.evaluate("document.querySelector('details.itemdet summary').click()"); pg.wait_for_timeout(300)
    t=pg.inner_text('details.itemdet')
    ok('the item shows its own discount', 'discount 10%' in t)
    ok('the tax row shows its rate', 'Tax' in t and '12%' in t)
    ok('the discount row shows its rate', 'Discount' in t and t.count('10%')>=2)
    ok('the entry shows when it was added', 'Added' in pg.inner_text('.sheet'))
    pg.evaluate("document.querySelectorAll('.sheet [data-x]').forEach(b=>b.click())"); pg.wait_for_timeout(300)
    # the charts
    h=pg.evaluate("""import('/js/glancecharts.js').then(m=>({a:m.barsChart([1,2,3],{from:'A',to:'B',key:['Today','₱3'],ref:2,refLabel:'Average',label:'bars'}),b:m.paceChart([1,2,3],[1,2,3,4,5],5,{nowLabel:'₱3',usualLabel:'₱3',label:'pace'}),c:m.compareChart([{name:'Usual',v:2},{name:'Now',v:3,hi:true}],{label:'cmp'}),d:m.progressChart(86,{left:'₱43',right:'of ₱50',label:'prog'})}))""")
    ok('bars: legend, labels and average line', 'gc-legend' in h['a'] and 'gc-axis' in h['a'] and 'gc-ref' in h['a'] and 'Average' in h['a'])
    ok('pace: legend, area and today dot', 'This month' in h['b'] and 'gc-area' in h['b'] and 'gc-dot' in h['b'] and 'Day 3' in h['b'])
    ok('compare: names beside the bars', 'Usual' in h['c'] and 'gc-val' in h['c'])
    ok('progress: percentage and amounts', '86%' in h['d'] and 'of ₱50' in h['d'] and 'warn' in h['d'])
    ok('no script errors', not errs)
    b.close()
print('RESULT',sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
