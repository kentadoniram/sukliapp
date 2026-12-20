# v16.134: a clearer Error Log report (device, data size, what you did right before, freezes merged with the worst time),
# sample pages are not "dead taps", the model screens draw a Calculating card first, memoised month work stays correct
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1200)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("import('/js/errlog.js').then(m=>m.clearErrors())")
    # a freeze right after a tap is merged into one row with the worst time and the tap that came before it
    pg.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=\"hog\" style=\"position:fixed;top:60px;left:10px;z-index:9999\">Heavy one</button>');document.getElementById('hog').onclick=()=>{const t=performance.now();while(performance.now()-t<420);document.body.dataset.k=Math.random()}")
    pg.click('#hog'); pg.wait_for_timeout(700); pg.click('#hog'); pg.wait_for_timeout(1500)
    e=pg.evaluate("import('/js/errlog.js').then(m=>m.errEntries())"); fr=[x for x in e if x['msg']=='The screen froze']
    ok('freezes are one merged row', len(fr)==1 and fr[0]['n']>=2)
    ok('with the worst time', fr and fr[0].get('max',0)>=300)
    ok('and what was done right before', fr and 'tapped' in fr[0].get('doing',''))
    rep=pg.evaluate("import('/js/errlog.js').then(m=>m.errReport())")
    ok('report names the device', 'Device:' in rep and 'Screen:' in rep and 'Network:' in rep)
    ok('report says how much data there is', 'Data:' in rep and 'entries' in rep)
    ok('report has a summary and "right before" lines', 'Log:' in rep and 'right before:' in rep and 'worst' in rep)
    # sample pages
    pg.evaluate("import('/js/errlog.js').then(m=>m.clearErrors())")
    pg.goto('http://localhost:8123/#/styleguide'); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelectorAll('#view div').forEach((d,i)=>{if(i<40)d.style.cursor='pointer'})")
    pg.mouse.click(120,400); pg.mouse.click(200,520); pg.wait_for_timeout(1500)
    e=pg.evaluate("import('/js/errlog.js').then(m=>m.errEntries())")
    ok('the style guide never logs "nothing happened"', not [x for x in e if x['kind']=='dead'])
    # model screens
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(600)
    pg.evaluate("location.hash='#/modelslab'"); pg.wait_for_timeout(5)
    first=pg.inner_text('#view'); pg.wait_for_function("!document.querySelector('#view').innerText.includes('Calculating on your own data')",timeout=20000)
    ok('Models Lab shows a Calculating card first, then the page', 'Calculating' in first and 'Models Lab' in pg.inner_text('#view') or 'Regression' in pg.inner_text('#view') or 'regression' in pg.inner_text('#view').lower())
    # memoised month work still follows new data
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(800)
    a=pg.evaluate("""(async()=>{const c=await import('/js/core.js');const ym=c.thisMonth();const n0=c.monthParts(c.get(),ym).length;
      c.commit(d=>{const a=d.accounts.find(x=>!x.deleted);d.txs.push(c.stamp({id:'perf1',kind:'expense',name:'Memo check',amount:77,cur:a.cur,fx:1,acct:a.id,date:c.nowStamp(),createdAt:1}))});
      return [n0,c.monthParts(c.get(),ym).length]})()""")
    ok(f'a new entry shows up in the month at once {a}', a[1]==a[0]+1)
    ok('no page errors %s'%errs, not errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
