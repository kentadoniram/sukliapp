# v16.135: an account has a Closing Date, an event like its opening; history, balance and reports stay the same
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push({id:'zcl',name:'Closing Bank',type:'bank',cur:c.HOME,include:true,opening:1000,openDate:'2026-01-01'});
      d.txs.push(c.stamp({id:'zc1',kind:'expense',name:'Early',amount:100,cur:c.HOME,fx:1,acct:'zcl',date:'2026-02-03T10:00',createdAt:1}),c.stamp({id:'zc2',kind:'income',name:'Late pay',amount:500,cur:c.HOME,fx:1,acct:'zcl',date:'2026-06-04T10:00',createdAt:1}))})})()""")
    snap=lambda:pg.evaluate("""(async()=>{const c=await import('/js/core.js');const db=c.get();const ym='2026-06';return [db.txs.filter(x=>!x.deleted&&x.acct==='zcl').length,c.balances(db).get('zcl'),c.monthParts(db,ym).length]})()""")
    before=snap()
    # 1. close it from the edit form with a date
    pg.evaluate("import('/js/accpage.js').then(m=>m.openAccount('zcl'))"); pg.wait_for_selector('#acct-form'); pg.wait_for_timeout(300)
    ok('closing date field is hidden until the account is closed', pg.evaluate("document.querySelector('#closef').hidden"))
    pg.check('input[name=archived]'); pg.wait_for_timeout(200)
    ok('ticking Account closed shows the Closing Date', not pg.evaluate("document.querySelector('#closef').hidden"))
    pg.fill('input[name=closeDate]','2026-05-20'); pg.click('#acct-form [type=submit]'); pg.wait_for_timeout(700)
    a=pg.evaluate("import('/js/core.js').then(c=>c.get().accounts.find(x=>x.id==='zcl'))")
    ok('saved as closed on that date', a['archived'] and a['closeDate']=='2026-05-20')
    ok('every entry, the balance and the month report are unchanged', snap()==before)
    # 2. lists
    pg.goto('http://localhost:8123/#/accountset'); pg.wait_for_timeout(600)
    ok('hidden from the active list', 'Closing Bank' not in pg.inner_text('#view'))
    pg.click('[data-act=as-filter][data-v=archived]'); pg.wait_for_timeout(300)
    ok('Archived tab says when it was closed', 'Closed 2026-05-20' in pg.inner_text('#view'))
    # 3. history shows the closing as an event, between the two entries
    pg.evaluate("import('/js/accpage.js').then(m=>m.openAccountDetail('zcl'))"); pg.wait_for_timeout(900)
    txt=pg.inner_text('body')
    ok('history has an Account closed row and a Closed on line', 'Account closed' in txt and 'Closed on' in txt)
    i_late=txt.find('Late pay'); i_close=txt.find('Account closed'); i_early=txt.find('Early')
    ok('the closing sits between the later and the earlier entry', 0<=i_late<i_close<i_early)
    ok('older and later entries are both still listed', i_late>=0 and i_early>=0)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # 4. reopen from the Archived tab
    pg.goto('http://localhost:8123/#/accountset'); pg.wait_for_timeout(500); pg.click('[data-act=as-filter][data-v=archived]'); pg.wait_for_timeout(300)
    pg.locator('.asrow:has-text("Closing Bank") [data-act=as-hide]').click(); pg.wait_for_timeout(500)
    a=pg.evaluate("import('/js/core.js').then(c=>c.get().accounts.find(x=>x.id==='zcl'))")
    ok('Reopen clears the closing date', not a['archived'] and not a.get('closeDate'))
    # 5. archive from the list: asks, then for the closing date
    pg.click('[data-act=as-filter][data-v=active]'); pg.wait_for_timeout(300)
    pg.locator('.asrow:has-text("Closing Bank") [data-act=as-hide]').click(); pg.wait_for_timeout(400)
    pg.get_by_role('button',name='Archive',exact=True).last.click(); pg.wait_for_timeout(500)
    ok('a Closing Date picker (date only) opens', pg.locator('[data-ok]').count()==1 and 'Closing Date' in pg.inner_text('body'))
    pg.click('[data-ok]'); pg.wait_for_timeout(600)
    a=pg.evaluate("import('/js/core.js').then(c=>[c.get().accounts.find(x=>x.id==='zcl'),c.today()])")
    ok('closing from the list uses the date picked (today by default)', a[0]['archived'] and a[0]['closeDate']==a[1])
    ok('history unchanged again', snap()==before)
    ok('no page errors %s'%errs, not errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
