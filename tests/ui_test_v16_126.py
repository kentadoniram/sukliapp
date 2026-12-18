# v16.126: Error Log: script errors, failing buttons, dead buttons, bad numbers; viewer in Settings > Help
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("localStorage.removeItem('sukli-errlog')"); 
    pg.evaluate("import('/js/errlog.js').then(m=>m.clearErrors())")
    log="import('/js/errlog.js').then(m=>m.errEntries())"
    # a handler that throws
    pg.evaluate("import('/js/ui.js').then(u=>{u.ACT['t-boom']=()=>{throw new Error('boom here')};u.ACT['t-ok']=()=>{document.body.dataset.x=String(Math.random())};const h=document.createElement('div');h.id='tt';h.style.cssText='position:fixed;top:0;left:0;z-index:9999;background:#fff';h.innerHTML='<button data-act=\"t-boom\">Boom</button><button data-act=\"t-ok\">Fine</button><button id=\"nohandler\" data-act=\"t-missing\">Nothing</button><button id=\"plain\">Plain</button>';document.body.appendChild(h)})"); pg.wait_for_timeout(200)
    pg.click('#tt [data-act=t-boom]'); pg.wait_for_timeout(300)
    e=pg.evaluate(log); ok('a throwing button is logged as a Button error', any(x['kind']=='click' and 'boom here' in x['msg'] for x in e))
    ok('the message points to the Error Log', 'Error Log' in pg.inner_text('.toast'))
    pg.click('#tt [data-act=t-ok]'); pg.wait_for_timeout(1100); pg.click('#nohandler'); pg.wait_for_timeout(1100); pg.click('#plain'); pg.wait_for_timeout(1300)
    e=pg.evaluate(log); dead=[x['msg'] for x in e if x['kind']=='dead']
    ok('a tap that did nothing is logged', any('Nothing' in m for m in dead) and any('Plain' in m for m in dead))
    ok('...and a working button is not', not any('Fine' in m for m in dead))
    ok('...a missing handler is named', any('no handler' in (x['info'] or '') for x in e if x['kind']=='dead'))
    # numbers
    pg.evaluate("import('/js/core.js').then(c=>c.fmt(NaN,'PHP'))"); pg.evaluate("import('/js/core.js').then(c=>c.fmt(Infinity,'PHP'))"); pg.wait_for_timeout(200)
    e=pg.evaluate(log); ok('fmt(NaN) is logged as a Bad number', any(x['kind']=='number' and 'NaN' in x['msg'] for x in e))
    pg.evaluate("const v=document.getElementById('view');const d=document.createElement('p');d.textContent='Total ₱undefined this month';v.appendChild(d);window.dispatchEvent(new Event('sukli-render'))"); pg.wait_for_timeout(1100)
    e=pg.evaluate(log); ok('text such as undefined on screen is logged', any(x['kind']=='number' and 'undefined' in x['msg'] for x in e))
    # an uncaught script error
    pg.evaluate("setTimeout(()=>{throw new TypeError('late failure')},10)"); pg.wait_for_timeout(400)
    e=pg.evaluate(log); ok('an uncaught script error is logged', any(x['kind']=='script' and 'late failure' in x['msg'] for x in e))
    n=len(e); pg.evaluate("setTimeout(()=>{throw new TypeError('late failure')},10)"); pg.wait_for_timeout(400)
    e=pg.evaluate(log); ok('a repeat raises the count, not the list', len(e)==n and any(x['n']>=2 for x in e if 'late failure' in x['msg']))
    # the viewer
    pg.goto('http://localhost:8123/#/settings'); pg.wait_for_timeout(1200)
    ok('Settings has an Error Log section', pg.locator('#errlog-set').count()==1)
    ok('...listing what was logged', 'boom here' in pg.evaluate("document.getElementById('errlog-set').textContent"))
    pg.evaluate("document.querySelector('#errlog-set [data-act=errlog-clear]').click()"); pg.wait_for_timeout(800)
    ok('Clear empties the log', pg.evaluate(log+".then?0:0") is None or len([x for x in pg.evaluate(log) if x['kind']=='click'])==0)
    ok('no unexpected page errors', all('late failure' in x for x in errs))
    b.close()
print('RESULT',sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
