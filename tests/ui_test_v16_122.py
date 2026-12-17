# v16.122: Spendable net-income bridge; item details stay available on saved entries
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    # 1. spendable bridge with real activity this month
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');const d=c.get();const a=d.accounts.find(x=>!x.deleted&&x.type==='bank'&&x.cur===c.HOME)||d.accounts.find(x=>!x.deleted&&x.type==='bank');
      const day=c.nowStamp().slice(0,10);
      c.commit(db=>{db.txs.push({id:'inc1',kind:'income',name:'Salary test',amount:50000,cur:a.cur,fx:1,acct:a.id,date:day+'T09:00',cat:'',updatedAt:1,createdAt:1},{id:'exp1',kind:'expense',name:'Rent test',amount:12000,cur:a.cur,fx:1,acct:a.id,date:day+'T10:00',cat:'',updatedAt:1,createdAt:1});});})()""")
    pg.wait_for_timeout(500)
    d=pg.evaluate("(async()=>{const m=await import('/js/monthspend.js'),c=await import('/js/core.js');return m.monthSpendable(c.get())})()")
    ok('income and expenses are this month\'s actual', d['income']>=50000-0.01 and d['spent']>=12000-0.01)
    ok('net income = income - expenses', abs(d['net']-(d['income']-d['spent']))<0.01)
    ok('left from this month = net - owed - repeating - daily needs', abs(d['monthLeft']-(d['net']-d['committed']-d['recurringTotal']-d['needs']))<0.01)
    ok('carry-over + this month = available now', abs(d['carry']+d['monthLeft']-d['now'])<0.01)
    ok('projected income is not in available now', abs(d['now']-(d['cash']-d['committed']-d['recurringTotal']-d['needs']))<0.01)
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(1200)
    pg.evaluate("document.querySelector('[data-act=sp-month]').click()"); pg.wait_for_selector('.ms-cols'); pg.wait_for_timeout(300)
    t=pg.inner_text('.sheet')
    ok('sheet shows the net income breakdown', all(x in t for x in ["This Month's Net Income",'Income received (actual)','Expenses so far (actual)','Net income so far','Available now']))
    pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.sheet,.scrim').forEach(e=>e.remove())")
    # 2. saved itemised entry in a shop currency, then open it from the ledger
    pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_timeout(700)
    pg.click('.fab'); pg.wait_for_selector('#entry'); pg.fill('#f-what','Groceries test'); pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('[data-e=items-on]').click()"); pg.wait_for_timeout(400)
    pg.fill('.item .in-n','Milk'); pg.fill('.item .in-a','120'); pg.evaluate("document.querySelector('[data-e=item-q][data-v$=\":1\"]').click()"); pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('[data-e=items-done]').click()"); pg.wait_for_timeout(500)
    pg.fill('#f-amount','240'); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(1000)
    saved=pg.evaluate("(async()=>{const c=await import('/js/core.js');const t=c.get().txs.find(x=>!x.deleted&&(x.items||[]).some(i=>i.n==='Milk'));return t?{n:t.items.length,items:t.items,amt:t.amount,id:t.id}:null})()")
    ok('items were saved with the entry', saved and saved['n']>=1)
    pg.evaluate("(id)=>import('/js/entryview.js').then(m=>m.openEntryView(id))", saved['id']); pg.wait_for_selector('.evw'); pg.wait_for_timeout(300)
    ok('saved entry shows Item details, closed by default', pg.evaluate("(()=>{const d=document.querySelector('.evw .itemdet');return !!d&&!d.open})()"))
    pg.click('.evw .itemdet summary'); pg.wait_for_timeout(200)
    t=pg.inner_text('.evw .itemdet')
    ok('opens to show name, price, quantity, currency and amount', all(x in t for x in ['Milk','₱120.00','× 2','PHP','₱240.00']))
    pg.click('.evw .itemdet summary'); pg.wait_for_timeout(200)
    ok('collapses again', pg.evaluate("!document.querySelector('.evw .itemdet').open"))
    pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.sheet,.scrim').forEach(e=>e.remove())")
    # 3. a shop-currency receipt: JPY prices, paid in the account currency
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');const a=c.get().accounts.find(x=>!x.deleted&&x.type==='bank'&&x.cur===c.HOME);
      c.commit(db=>{db.txs.push({id:'shop1',kind:'expense',name:'Tokyo shop',amount:1000,cur:a.cur,fx:1,acct:a.id,date:c.nowStamp().slice(0,10)+'T12:00',cat:'',orig:{cur:'JPY',amt:2500,rate:0.4},
        items:[{n:'Ramen',amt:600,q:2,so:{u:750,q:2}},{n:'Tea',amt:400,q:1,so:{u:1000,q:1}}],updatedAt:1,createdAt:1});});})()""")
    pg.evaluate("import('/js/entryview.js').then(m=>m.openEntryView('shop1'))"); pg.wait_for_selector('.evw'); pg.wait_for_timeout(300)
    pg.click('.evw .itemdet summary'); pg.wait_for_timeout(200)
    t=pg.inner_text('.evw .itemdet')
    ok('shop currency rows: unit price in JPY, amount in the payment currency', all(x in t for x in ['Ramen','¥750','× 2','JPY','₱600.00','Tea','¥1,000','₱400.00']))
    ok('shows the original shop price', '¥2,500' in t)
    ok('no script errors', not errs)
    if errs: print(errs[:3])
    b.close()
print('RESULT', sum(res), 'of', len(res)); raise SystemExit(0 if all(res) else 1)
