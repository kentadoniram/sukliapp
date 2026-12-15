# v16.118: one bank deposit that covers several purposes (debt repaid + a share of a shared bill + income), kept consistent with the statement
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
SCEN="""(async()=>{const c=await import('/js/core.js');let ids;
 c.commit(d=>{
  const bank=d.accounts.find(a=>!a.deleted&&!a.archived&&a.type==='bank'&&a.cur===c.HOME)||d.accounts.find(a=>!a.deleted&&a.type==='bank'); bank.name='BDO Savings';
  const ana={id:'ana1',name:'Ana',type:'owed',cur:bank.cur,open:0,include:false,updatedAt:1,createdAt:1}; d.accounts.push(ana);
  const base={cur:bank.cur,fx:1,fee:0,feeBy:'',notes:'',labels:'',items:[],counts:[],flag:null,updatedAt:1,createdAt:1,autoName:false};
  d.txs.push({id:'l1',kind:'transfer',amount:1000,toAmount:1000,name:'Lent to Ana',date:'2026-11-01 10:00:00',acct:bank.id,toAcct:'ana1',lent:true,cat:'',...base});
  d.txs.push({id:'sb1',kind:'transfer',amount:500,toAmount:500,name:'Paid for Ana: Dinner',date:'2026-11-20 20:00:00',acct:bank.id,toAcct:'ana1',lent:true,splitId:'sp1',cat:'',...base});
  d.txs.push({id:'sb0',kind:'expense',amount:500,name:'Dinner',date:'2026-11-20 20:00:00',acct:bank.id,cat:(d.categories.find(x=>x.kind==='expense')||{}).id,splitId:'sp1',paidFor:{total:1000,who:'Ana',me:true,mode:'amount'},...base});
  window.__b=bank.id; });
 return window.__b})()"""
BAL="(async()=>{const c=await import('/js/core.js');const b=c.balances(c.get());return [b.get('%s'),b.get('ana1')]})()"
def sel(pg,selector,val):
    pg.evaluate("([s,v])=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}",[selector,val])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    bank=pg.evaluate(SCEN); b0=pg.evaluate(BAL%bank); print(b0)
    ok('Ana owes 1,500 before', abs(b0[1]-1500)<0.01)
    pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_timeout(700)
    pg.click('.fab'); pg.wait_for_selector('#entry'); pg.click('#seg [data-e=kind][data-v=income]'); pg.wait_for_timeout(400)
    chip=pg.locator('#smarthint [data-v=mix]'); ok('Income form offers "Split it"', chip.count()==1)
    chip.click(); pg.wait_for_selector('#mx',timeout=5000); pg.wait_for_timeout(300)
    ok('two parts start ready', pg.locator('.mixpart').count()==2)
    sel(pg,'#mx [data-mx=acct]',bank)
    pg.fill('#mx [data-mx=total]','1500')
    ok('left shows the whole amount', '1,500' in pg.inner_text('#mxleft'))
    ks=pg.locator('.mixpart').evaluate_all("els=>els.map(e=>e.dataset.k)")
    sel(pg,f'.mixpart[data-k="{ks[0]}"] [data-mx=who]','ana1'); pg.wait_for_timeout(150)
    pg.fill(f'.mixpart[data-k="{ks[0]}"] [data-mx=amt]','1000'); pg.wait_for_timeout(100)
    ok('remaining is worked out (500 left)', '500' in pg.inner_text('#mxleft'))
    sel(pg,f'.mixpart[data-k="{ks[1]}"] [data-mx=who]','ana1'); pg.wait_for_timeout(150)
    pg.fill(f'.mixpart[data-k="{ks[1]}"] [data-mx=amt]','400'); pg.click('#mx [data-mx=save]'); pg.wait_for_timeout(200)
    ok('parts that do not add up are refused', pg.locator('#mx .warnline').count()==1 and pg.locator('#mx').count()==1)
    pg.fill(f'.mixpart[data-k="{ks[1]}"] [data-mx=amt]','500'); pg.wait_for_timeout(100)
    ok('all assigned message', 'is assigned' in pg.inner_text('#mxleft'))
    pg.click('#mx [data-mx=save]'); pg.wait_for_timeout(700)
    b1=pg.evaluate(BAL%bank); print(b1)
    ok('bank gained 1,500 once', abs((b1[0]-b0[0])-1500)<0.01)
    ok('Ana owes nothing now', abs(b1[1])<0.01)
    n=pg.evaluate("(async()=>{const c=await import('/js/core.js');const t=c.get().txs.filter(x=>!x.deleted&&x.mixId);return [t.length,t.reduce((q,x)=>q+x.amount,0),t.filter(x=>x.kind==='income').length,t.every(x=>x.mixId===t[0].mixId)]})()")
    ok('stored as 2 linked parts adding to 1,500, no income', n[0]==2 and abs(n[1]-1500)<0.01 and n[2]==0 and n[3])
    inc=pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.mixId&&x.kind==='income').length})()")
    # ledger shows one row
    pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_timeout(900)
    ok('ledger shows the deposit once with a split bar', pg.locator('[data-act=mix-toggle]').count()==1 and pg.locator('.row', has_text='Payment from Ana').count()==1)
    pg.click('[data-act=mix-toggle]'); pg.wait_for_timeout(400)
    ok('tapping the bar lists the parts', pg.locator('.splitkid').count()==2)
    # over-assign for a person is refused, edit reopens whole payment
    pg.locator('.splitkid').first.click(); pg.wait_for_selector('#mx'); pg.wait_for_timeout(300)
    ok('a part opens the whole payment', pg.locator('.mixpart').count()==2 and pg.input_value('#mx [data-mx=total]')=='1500')
    ks=pg.locator('.mixpart').evaluate_all("els=>els.map(e=>e.dataset.k)")
    sel(pg,f'.mixpart[data-k="{ks[1]}"] [data-mx=type]','income'); pg.wait_for_timeout(200)
    pg.click('#mx [data-mx=save]'); pg.wait_for_timeout(700)
    b2=pg.evaluate(BAL%bank); ok('edit: still one 1,500 deposit, Ana now owes 500 less', abs((b2[0]-b0[0])-1500)<0.01 and abs(b2[1]-500)<0.01 and pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.mixId).length})()")==2)
    # delete whole
    pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_timeout(700); (pg.click('[data-act=mix-toggle]') if not pg.locator('.splitkid').count() else None); pg.wait_for_timeout(300); pg.locator('.splitkid').first.click(); pg.wait_for_selector('#mx'); pg.click('#mx [data-mx=del-all]'); pg.wait_for_timeout(300)
    pg.click('[data-yes]'); pg.wait_for_timeout(600)
    b3=pg.evaluate(BAL%bank); ok('delete restores both balances', abs(b3[0]-b0[0])<0.01 and abs(b3[1]-1500)<0.01)
    ok('no horizontal scroll', pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    ok('no page errors', not errs); print(errs[:3])
    b.close()
print('fails',res.count(False)); raise SystemExit(1 if False in res else 0)
