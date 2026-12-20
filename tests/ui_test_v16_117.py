# v16.117: backup buttons centered in one row; cross-type entry suggestions; the card (not the buttons) carries the entry type colour
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
SCEN="""(async()=>{const c=await import('/js/core.js');
 c.commit(d=>{
  const bdo=d.accounts.find(a=>!a.deleted&&!a.archived&&a.type==='bank'); const gc=d.accounts.find(a=>!a.deleted&&!a.archived&&a.id!==bdo.id&&a.cur===bdo.cur);
  bdo.name='BDO Savings'; gc.name='GCash Wallet'; d.txs=d.txs.filter(t=>t.kind!=='transfer');
  const ex=d.categories.find(x=>!x.deleted&&x.kind==='expense');
  const T=(date,o)=>d.txs.push(Object.assign({id:'x'+d.txs.length,date,notes:'',labels:'',cur:bdo.cur,fx:1,updatedAt:1},o));
  for(const m of ['2026-08-03','2026-09-03','2026-10-03']) T(m+' 09:00:00',{kind:'transfer',name:'Cash in',amount:2000,acct:bdo.id,toAcct:gc.id});
  for(const m of ['2026-08-05','2026-09-05']) T(m+' 09:00:00',{kind:'expense',name:'Bdo loan fee',amount:150,acct:bdo.id,cat:ex.id});
  T('2026-10-05 09:00:00',{kind:'transfer',name:'Once only',amount:10,acct:bdo.id,toAcct:gc.id});
  window.__a=[bdo.id,gc.id,ex.id];
 });return window.__a})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    ids=pg.evaluate(SCEN)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()})")
    # backup pop-up
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.backupRemind={mode:'daily',time:'00:00'};d.settings.lastLocalBackup=0;d.settings.backupSnooze=0})})()"); pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(500)
    m=pg.evaluate("""(()=>{const n=document.querySelector('#backupnudge .nudge');if(!n)return null;const s=n.getBoundingClientRect();return [...n.querySelectorAll('.btnrow .btn')].map(x=>{const r=x.getBoundingClientRect();return [r.left-s.left,s.right-r.right,r.height,r.width,r.top]})})()""")
    ok('backup buttons: same row, same size, equal side margins', m and len(m)==2 and abs(m[0][0]-m[1][1])<1.5 and abs(m[0][2]-m[1][2])<1 and abs(m[0][3]-m[1][3])<1.5 and abs(m[0][4]-m[1][4])<1)
    pg.click('#backupnudge [data-act=backup-later]'); pg.wait_for_timeout(300)
    # entry: type colour on the card
    pg.click('.fab'); pg.wait_for_selector('#entry',timeout=5000); pg.wait_for_timeout(400)
    ek=lambda: pg.evaluate("document.querySelector('#entry').closest('.sheet').dataset.ek")
    bgs={}
    for k in ['expense','income','transfer']:
        pg.click(f'#seg [data-e=kind][data-v={k}]'); pg.wait_for_timeout(450)
        bgs[k]=pg.evaluate("getComputedStyle(document.querySelector('#entry').closest('.sheet')).backgroundColor")
        ok(f'{k}: card carries the type', ek()==k)
    ok('the card stays plain white (v16.129); the buttons carry the colour', len(set(bgs.values()))==1)
    ok('buttons do not change colour with the type', pg.evaluate("document.querySelectorAll('#seg .kcol').length")==0)
    # cross suggestions: on Income, "bdo" offers the Transfer
    pg.click('#seg [data-e=kind][data-v=income]'); pg.wait_for_timeout(300)
    pg.fill('#f-what','BDO'); pg.wait_for_timeout(500)
    t=pg.locator('#sugg [data-e=pickx]').all_inner_texts()
    ok('Income + "BDO" offers the repeated Transfer', any('Transfer' in x and 'Cash in' in x for x in t)); print(t)
    ok('the one-off is not offered', not any('Once only' in x for x in t))
    ok('an Expense matching the account name or name is offered too', any('Expense' in x for x in t))
    pg.locator('#sugg [data-e=pickx]', has_text='Transfer').first.click(); pg.wait_for_timeout(600)
    st=pg.evaluate("document.querySelector('#entry').closest('.sheet').dataset.ek"); ok('picking switches the type to Transfer', st=='transfer')
    v=pg.evaluate("({n:document.querySelector('#f-what').value,a:document.querySelector('#f-acct').value,t:document.querySelector('#f-to').value,m:document.querySelector('#f-amount').value})")
    ok('name, from, to and amount are filled', v['n']=='Cash in' and v['a']==ids[0] and v['t']==ids[1] and v['m'].replace(',','')=='2000'); print(v)
    # lower case, from Expense: "gcash"
    pg.click('#seg [data-e=kind][data-v=expense]'); pg.wait_for_timeout(300); pg.fill('#f-what',''); pg.fill('#f-what','gcash'); pg.wait_for_timeout(500)
    ok('lower-case "gcash" on Expense finds the Transfer by account name', any('Transfer' in x for x in pg.locator('#sugg [data-e=pickx]').all_inner_texts()))
    ok('no page errors', not errs); print(errs[:3])
    pg.screenshot(path='/tmp/e1.png'); b.close()
print('fails',res.count(False)); raise SystemExit(1 if False in res else 0)
