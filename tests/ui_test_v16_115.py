# v16.115: smarter Outlook notes, platform + currency filters in one row, more category/wallet pictures, Interest Limits cards
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
SCEN="""(async()=>{const c=await import('/js/core.js'),f=await import('/js/finance.js');
 c.commit(d=>{
  const a=d.accounts.find(x=>x.cur==='PHP'&&x.type==='bank'); const cat=d.categories.find(x=>x.kind==='expense'&&x.group==='Food & Drinks')||d.categories.find(x=>x.kind==='expense'); const inc=d.categories.find(x=>x.kind==='income');
  d.txs=[]; d.recurring=[]; a.open=200000;
  const T=(date,amt,kind,name)=>d.txs.push({id:'t'+d.txs.length,kind,date,name,amount:amt,cur:'PHP',fx:1,cat:kind==='income'?inc.id:cat.id,acct:a.id,notes:'',labels:'',updatedAt:1});
  const pad=n=>String(n).padStart(2,'0');
  for(const m of ['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11']){T(m+'-01',60000,'income','Salary');for(let k=0;k<6;k++)T(m+'-'+pad(3+k*4),500+k,'expense','Meal '+k);T(m+'-20',1200,'expense','Gym Plus');}
  // this month: heavy first half, many small buys, a big one
  T('2026-12-01',60000,'income','Salary'); for(let k=1;k<=13;k++){T('2026-12-'+pad(k),k%2?60:900,'expense','Snack '+k);} T('2026-12-12',9000,'expense','Big thing'); for(let k=0;k<12;k++)T('2026-12-'+pad(2+k),55,'expense','Tiny '+k); T('2026-12-13',70,'expense','Snack b'); T('2026-12-14',70,'expense','Snack c');
  for(let k=1;k<=30;k++) T('2026-09-'+pad(k%28+1),80,'expense','Small '+k);
 });
 const out=f.behaviorNotes(c.get(),'2026-12'); return out.map(x=>[x.tone,x.text]);})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    # limits
    pg.goto('http://localhost:8123/#/debts'); pg.wait_for_timeout(1200); pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); pg.wait_for_timeout(300)
    ok('interest limits are cards, not a squeezed list', pg.locator('.limcard').count()==3 and pg.locator('.limchip').count()>=6)
    w=pg.evaluate("(()=>{const c=document.querySelector('.limcard').getBoundingClientRect();return [c.left,window.innerWidth-c.right]})()")
    ok('cards sit evenly in the page, not pushed left', abs(w[0]-w[1])<2 and w[0]>=8)
    ok('no horizontal scroll', pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    notes=pg.evaluate(SCEN); tx=' || '.join(t for _,t in notes); print(tx[:1500])
    ok('notes are returned, warnings first', notes and [n[0] for n in notes]==sorted([n[0] for n in notes],key=lambda t:{'warn':0,'good':1,'note':2}[t]))
    ok('a group on pace above its own usual month is flagged', 'is on pace for' in tx and 'above your usual' in tx)
    ok('small purchases are added up', 'small purchase' in tx and 'added up to' in tx)
    ok('one big purchase is called out with its share', 'Big thing' in tx and '% of the last 30 days' in tx)
    ok('regular payments are summed with a yearly figure', 'regular payment' in tx and 'a year' in tx)
    ok('savings rate note', 'kept' in tx and '% of what came in' in tx)
    ok('every note has a plain action or fact, no raw numbers like NaN', 'NaN' not in tx and 'undefined' not in tx and 'Infinity' not in tx)
    ok('texts are unique', len(set(t for _,t in notes))==len(notes))
    # empty data
    e=pg.evaluate("(async()=>{const c=await import('/js/core.js'),f=await import('/js/finance.js');c.commit(d=>{d.txs=[]});return f.behaviorNotes(c.get(),'2026-12').length})()")
    ok('no entries: still one gentle note', e==1)
    # 2 pickers in one row
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const m=await import('/js/acctpicker.js'),c=await import('/js/core.js');c.commit(d=>{d.accounts.forEach((a,i)=>{if(i%4==0)a.exchange='Binance';if(i%4==1)a.exchange='Bybit'})});m.openAccountPicker({title:'From'},()=>{})})()"); pg.wait_for_selector('.pickfilters',timeout=5000); pg.wait_for_timeout(300)
    r=pg.evaluate("(()=>{const a=document.querySelector('#platfilter').closest('label').getBoundingClientRect(),b=document.querySelector('#curfilter').closest('label').getBoundingClientRect();return [a.top,b.top,a.height,b.height,a.right,b.left,b.right,window.innerWidth]})()")
    ok('platform and currency selectors share one row', abs(r[0]-r[1])<1 and abs(r[2]-r[3])<1 and r[4]<=r[5]+1 and r[6]<=r[7])
    pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.scrim').forEach(x=>x.remove())")
    # icons
    ic=pg.evaluate("""(async()=>{const m=await import('/js/caticons.js'),mo=await import('/js/moreicons.js'),pc=await import('/js/pictures.js');
      const keys=Object.keys(mo.MORE);const bad=keys.filter(k=>!m.ICONS[k]||!m.iconSvg(k).includes('<path')&&!m.iconSvg(k).includes('<rect')&&!m.iconSvg(k).includes('<circle'));
      const groups=m.iconGroupsFull();const inGroups=new Set(groups.flatMap(g=>g[1]));
      return {n:keys.length,bad,missing:keys.filter(k=>!inGroups.has(k)),wallets:(groups.find(g=>g[0]==='Wallets & Payments')||[0,[]])[1].length,
        g:['Milk Tea','Rental income','Pocket money','Vending machine','Sneakers','Birthday party','Emergency fund','Refund'].map(x=>m.guessIcon(x)),
        a:[pc.guessAcctIcon('PayPay','ewallet'),pc.guessAcctIcon('Card holder','other'),pc.guessAcctIcon('Petty cash','cash')],other:(groups.find(g=>g[0]==='Other')||[0,[]])[1]}})()""")
    print(ic)
    ok('at least 40 new pictures, all drawn', ic['n']>=40 and not ic['bad'])
    ok('every new picture is in a picker group', not ic['missing'])
    ok('wallet and payment pictures have their own group', ic['wallets']>=7)
    ok('names choose the new pictures', ic['g']==['bubbletea','rentalincome','handcoin','vending','sneaker','balloon','lifebuoy','refund'])
    ok('accounts get wallet pictures', ic['a']==['qr','cardholder','moneybag'])
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
