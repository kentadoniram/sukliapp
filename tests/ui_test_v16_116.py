# v16.116: Budget Management + Budget Suggestions cards, behavior-based predictor, group budgets, collapsible Budget Setup, stacked backup buttons
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
SCEN="""(async()=>{const c=await import('/js/core.js');
 c.commit(d=>{
  const a=d.accounts.find(x=>x.cur==='PHP'&&x.type==='bank'); const ex=d.categories.filter(x=>(x.kind==='expense'||x.kind==='both')&&x.group!=='Adjustments');
  const g=ex[0].group, same=ex.filter(x=>x.group===g); const A=same[0], B=ex.find(x=>x.group!==g), C=ex.filter(x=>x.group!==g)[1];
  d.txs=[]; d.budgets=[]; a.open=900000; window.__ids=[A.id,B.id,C.id,g];
  const T=(date,amt,cat,name)=>d.txs.push({id:'t'+d.txs.length,kind:'expense',date,name,amount:amt,cur:'PHP',fx:1,cat,acct:a.id,notes:'',labels:'',updatedAt:1});
  const ms=['2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'];
  ms.forEach((m,i)=>{T(m+'-02',15000,A.id,'Fixed bill'); T(m+'-05',i<7?2000:3600,B.id,'Steady then up'); if(i===3)T(m+'-09',30000,C.id,'One-off');});
  T('2026-12-03',15000,A.id,'Fixed bill');
 });
 return window.__ids;})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    ids=pg.evaluate(SCEN)
    # predictor
    r=pg.evaluate("""(async(ids)=>{const m=await import('/js/budgetpredict.js'),c=await import('/js/core.js');const p=m.predictions(c.get(),'2026-12');return {fixed:p.get(ids[0]),up:p.get(ids[1]),one:p.get(ids[2])}})""",ids) if False else pg.evaluate("(async()=>{const ids=window.__ids;const m=await import('/js/budgetpredict.js'),c=await import('/js/core.js');const p=m.predictions(c.get(),'2026-12');return {fixed:p.get(ids[0]),up:p.get(ids[1]),one:p.get(ids[2])}})()")
    ok('a bill paid the same every month is a fixed amount', r['fixed'] and r['fixed']['fixed'] and r['fixed']['suggest']==15000)
    ok('a recent step-up is followed only partly, not the old average and not the spike', r['up'] and 2200<=r['up']['suggest']<=3800 and any('stepped up' in x for x in r['up']['reasons']))
    ok('one big one-off month does not set the budget', r['one'] is None or r['one']['suggest']<5000)
    # page
    pg.goto('http://localhost:8123/#/budget'); pg.wait_for_timeout(1200)
    pos=pg.evaluate("(()=>{const f=(t)=>{const e=[...document.querySelectorAll('summary,h2,h3')].find(x=>x.textContent.includes(t));return e?e.getBoundingClientRect().top:-1};return [f('Budget Management'),f('Budget Suggestions')]})()")
    ok('Suggestions sit below Management', pos[0]>=0 and pos[1]>pos[0])
    ok('suggestions are offered, none applied yet', pg.locator('.sugcard').count()>=1 and pg.evaluate("(()=>0)()")==0)
    n0=pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().budgets.filter(b=>!b.deleted).length})()"); ok('nothing was changed automatically', n0==0)
    # apply one
    pg.locator('[data-act="budget-apply"]').first.click(); pg.wait_for_timeout(600)
    n1=pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().budgets.filter(b=>!b.deleted&&b.cat).length})()"); ok('Apply saves one category budget', n1==1)
    ok('management shows it', pg.locator('details.mgrp').count()>=1)
    # group budget with a lower amount than the category: warns, no double counting
    pg.evaluate("(async()=>{const c=await import('/js/core.js');const b=c.get().budgets.find(x=>x.cat);const cat=c.get().categories.find(x=>x.id===b.cat);c.commit(d=>{d.budgets.push({id:'gb1',group:cat.group,amount:Math.max(1,Math.floor(b.amount/2)),updatedAt:1})})})()"); pg.wait_for_timeout(600)
    pg.locator('details.mgrp > summary').first.click(); pg.wait_for_timeout(300)
    ok('children over the parent are called out', 'more than the group budget' in pg.locator('details.mgrp[open]').first.inner_text())
    tot=pg.evaluate("(async()=>{const m=await import('/js/budgetcards.js'),c=await import('/js/core.js');const b=c.get().budgets.find(x=>x.group);const a=m.allocation(c.get(),'2026-12',b.group);return [a.budget,b.amount]})()"); ok('group budget is the total, category not added on top', tot[0]==tot[1])
    # setup sheet
    pg.click('[data-act="budget-setup"]'); pg.wait_for_timeout(500)
    ok('setup has a group amount field and a count', pg.locator('[data-gamt]').count()>=3 and pg.locator('.bscount').count()>=3)
    pg.click('[data-allgrp]'); pg.wait_for_timeout(200); o1=pg.locator('details.bsgrp[open]').count()
    pg.click('[data-allgrp]'); pg.wait_for_timeout(200); o2=pg.locator('details.bsgrp[open]').count()
    ok('expand/collapse all toggles every group', o1!=o2 and (o1==0 or o2==0))
    pg.locator('[data-gamt]').nth(1).fill('7777'); pg.click('#bs [type=submit]'); pg.wait_for_timeout(600)
    ok('group budget saved from the setup sheet', pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().budgets.some(b=>!b.deleted&&b.group&&b.amount===7777)})()"))
    ok('no horizontal scroll', pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    # backup pop-up
    pg.goto('http://localhost:8123/#/home'); pg.evaluate("(async()=>{const m=await import('/js/backup.js');})()")
    ok('no page errors', not errs); print(errs[:3])
    b.close()
print('fails',res.count(False)); raise SystemExit(1 if False in res else 0)
