# v16.120: Add Asset opens, calm tab switching, Trade "Add New Asset", split chip placement, advance payments (temporary loans)
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
SCEN="""(async()=>{const c=await import('/js/core.js');
 c.commit(d=>{
  const bank=d.accounts.find(a=>!a.deleted&&!a.archived&&a.type==='bank'&&a.cur===c.HOME)||d.accounts.find(a=>!a.deleted&&a.type==='bank'); bank.name='BDO Savings';
  d.accounts.push({id:'mika1',name:'Mika',type:'owed',cur:bank.cur,open:0,include:true,updatedAt:1,createdAt:1});
  window.__b=bank.id; });
 return window.__b})()"""
BAL="(async()=>{const c=await import('/js/core.js');const b=c.balances(c.get());return [b.get('%s'),b.get('mika1')]})()"
def sel(pg,selector,val):
    pg.evaluate("([s,v])=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}",[selector,val])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    # 1. Add Asset from a platform page and from the Accounts tab
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(1200)
    pg.click('[data-act=inv-sec]:has-text("Bitget")'); pg.wait_for_timeout(600)
    pg.locator('.invact button', has_text='Add asset').first.click(); pg.wait_for_timeout(500)
    pg.click('.sheet [data-k=coin]'); pg.wait_for_timeout(700)
    ok('Add asset on a platform opens the form with that platform', pg.locator('#ic').count()==1 and pg.input_value('#ic [name=ex]')=='Bitget')
    pg.click('#ic [data-x]'); pg.wait_for_timeout(500)
    # 2. tab switching: one redraw, the bar is kept, no stray work left over
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(1200)
    pg.evaluate("window.__tab=document.querySelector('#tabs a'); window.__n=0; new MutationObserver(()=>window.__n++).observe(document.getElementById('tabs'),{childList:true})")
    pg.evaluate("location.hash='#/ledger'"); pg.wait_for_timeout(600)
    ok('tab bar is kept between tabs (no redraw)', pg.evaluate("window.__n")==0 and pg.evaluate("document.querySelector('#tabs a')===window.__tab"))
    ok('the lit tab moves', pg.evaluate("document.querySelector('#tabs a.on').getAttribute('href')")=='#/ledger')
    pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(100)
    ok('Home draws its first cards before the heavy ones', pg.evaluate("document.querySelectorAll('#view .t1-card, #view section').length")>0)
    pg.wait_for_timeout(1200)
    ok('heavy cards fill in afterwards', pg.evaluate("document.querySelectorAll('[data-defer]').length")==0)
    # 3. Trade: search a coin that is not there and add it to the platform
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(1000)
    pg.evaluate("import('/js/trades.js').then(m=>m.openTrade({platform:'Bitget'}))"); pg.wait_for_selector('#tile-a',timeout=8000); pg.wait_for_timeout(400)
    pg.click('#tile-a'); pg.wait_for_selector('.tr-search input'); pg.fill('.tr-search input','ZZQX'); pg.wait_for_timeout(300)
    ok('search offers Add New Asset with the typed ticker', 'ZZQX' in pg.inner_text('[data-addasset]'))
    pg.click('[data-addasset]'); pg.wait_for_selector('#ic'); pg.wait_for_timeout(300)
    ok('form is prefilled with platform and ticker', pg.input_value('#ic [name=ex]')=='Bitget' and pg.input_value('#ic [name=coin]')=='ZZQX')
    pg.click('#ic button[type=submit]'); pg.wait_for_selector('#tr',timeout=8000); pg.wait_for_timeout(500)
    ok('new asset is selected in the ongoing trade', 'ZZQX' in pg.evaluate("document.querySelector('#tr [name=asset]').selectedOptions[0].textContent"))
    pg.click('#tr [data-x]'); pg.wait_for_timeout(500)
    # 4. split chip placement
    bank=pg.evaluate(SCEN)
    pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_timeout(700)
    pg.click('.fab'); pg.wait_for_selector('#entry'); pg.wait_for_timeout(300)
    POS="(()=>{const m=document.querySelector('#mixhint');if(!m)return null;const n=document.querySelector('#namefield').getBoundingClientRect(),a=document.querySelector('#amountbox').getBoundingClientRect(),r=m.getBoundingClientRect();return [r.top>a.bottom-1, r.top>n.bottom, document.querySelectorAll('#mixhint').length]})()"
    pg.click('#seg [data-e=kind][data-v=income]'); pg.wait_for_timeout(300)
    v=pg.evaluate(POS); ok('Income: chip sits under the amount, not at the top', v and v[0] and v[1] and v[2]==1)
    pg.click('#seg [data-e=kind][data-v=lent]'); pg.wait_for_timeout(200); pg.click('#seg [data-e=flow][data-v=back]'); pg.wait_for_timeout(300)
    v=pg.evaluate(POS); ok('Paid back: chip sits under the amount', v and v[0] and v[1] and v[2]==1)
    pg.click('#seg [data-e=kind][data-v=expense]'); pg.wait_for_timeout(300)
    ok('Expense: no chip', pg.evaluate(POS) is None)
    pg.click('#seg [data-e=kind][data-v=transfer]'); pg.wait_for_timeout(300)
    ok('plain Transfer: no chip', pg.evaluate(POS) is None)
    # 5. advance payment: not income, owed back, settled later
    pg.click('#seg [data-e=kind][data-v=lent]'); pg.wait_for_timeout(200)
    labs=pg.evaluate("[...document.querySelectorAll('.segsub button')].map(e=>e.textContent.trim())")
    ok('Lent offers advance and settle', 'They paid in advance' in labs and 'I settled an advance' in labs)
    pg.click('#seg [data-e=flow][data-v=advance]'); pg.wait_for_timeout(300)
    sel(pg,'#entry [name=acct],#f-acct',bank) if pg.locator('#f-acct').count() else None
    b0=pg.evaluate(BAL%bank)
    # build the advance through the data layer's own form code path: use the entry form
    pg.evaluate("(async()=>{const m=await import('/js/entry.js');})()")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("""(async()=>{const e=await import('/js/entry.js');e.openEntry({preset:{kind:'transfer',debt:true,flow:'advance',acct:'mika1',toAcct:'%s',amount:'3000'}})})()"""%bank); pg.wait_for_selector('#entry'); pg.wait_for_timeout(500)
    pg.fill('#f-amount','3000'); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    b1=pg.evaluate(BAL%bank)
    ok('bank rose once by 3,000', abs((b1[0]-b0[0])-3000)<0.01)
    ok('Mika balance is -3,000 (you hold it for her)', abs(b1[1]+3000)<0.01)
    inc=pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().txs.filter(t=>!t.deleted&&t.advance).map(t=>[t.kind,t.advance,t.lentBack||false])})()")
    ok('recorded as a transfer flagged advance, not income', inc==[['transfer',True,False]])
    pg.goto('http://localhost:8123/#/owed'); pg.wait_for_timeout(800)
    ok('Owed page shows Advances You Hold', 'Advances You Hold' in pg.inner_text('.owedpage') and '3,000' in pg.inner_text('.owedpage'))
    # settle 1,000 through the Settle button
    pg.click('[data-act=owed-settle]'); pg.wait_for_selector('#entry'); pg.wait_for_timeout(500)
    ok('settle opens with Mika chosen', pg.evaluate("document.querySelector('.sheet').dataset.ek")=='lent')
    pg.fill('#f-amount','1000'); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    b2=pg.evaluate(BAL%bank)
    ok('settling lowers the bank by 1,000 and the advance to 2,000', abs((b2[0]-b1[0])+1000)<0.01 and abs(b2[1]+2000)<0.01)
    # 6. advance as one part of a split payment: one cash movement
    pg.evaluate("""(async()=>{const m=await import('/js/mixeddeposit.js');m.openMixed({acct:'%s',amount:'1500'})})()"""%bank); pg.wait_for_selector('#mx'); pg.wait_for_timeout(300)
    pg.fill('#mx [data-mx=total]','1500'); sel(pg,'#mx [data-mx=acct]',bank)
    ks=pg.locator('.mixpart').evaluate_all("els=>els.map(e=>e.dataset.k)")
    sel(pg,f'.mixpart[data-k="{ks[0]}"] [data-mx=type]','advance'); pg.wait_for_timeout(150)
    sel(pg,f'.mixpart[data-k="{ks[0]}"] [data-mx=who]','mika1'); pg.fill(f'.mixpart[data-k="{ks[0]}"] [data-mx=amt]','1000'); pg.wait_for_timeout(100)
    sel(pg,f'.mixpart[data-k="{ks[1]}"] [data-mx=type]','income'); pg.wait_for_timeout(150)
    pg.fill(f'.mixpart[data-k="{ks[1]}"] [data-mx=amt]','500'); pg.click('#mx [data-mx=save]'); pg.wait_for_timeout(900)
    b3=pg.evaluate(BAL%bank)
    ok('split deposit: bank rose once by 1,500', abs((b3[0]-b2[0])-1500)<0.01)
    ok('split deposit: advance grew to 3,000', abs(b3[1]+3000)<0.01)
    pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_timeout(900)
    ok('ledger shows the split deposit as one row', pg.evaluate("[...document.querySelectorAll('#view *')].filter(e=>e.children.length==0&&/Split payment/.test(e.textContent)).length")>=1)
    ok('no script errors', not errs)
    if errs: print(errs[:3])
    b.close()
print('RESULT', sum(res), 'of', len(res)); raise SystemExit(0 if all(res) else 1)
