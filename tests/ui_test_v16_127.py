# v16.127: Error Log also catches card taps and swipes that did nothing, slow responses, frozen screens and stuck animations
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block',has_touch=True,is_mobile=True); pg=ctx.new_page()
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("import('/js/errlog.js').then(m=>m.clearErrors())")
    log="import('/js/errlog.js').then(m=>m.errEntries())"
    pg.evaluate("""const h=document.createElement('div');h.id='tt';h.style.cssText='position:fixed;top:60px;left:0;right:0;z-index:9999;background:#fff;padding:8px';
      h.innerHTML='<div id="card" style="cursor:pointer;padding:12px">Dead card</div><div id="okcard" style="cursor:pointer;padding:12px">Live card</div><button id="slow">Slow one</button><div id="area" style="height:80px;background:#eee">swipe here</div><div id="fade" style="opacity:1;transition:opacity 12s">Fader</div>';
      document.body.appendChild(h);document.getElementById('okcard').onclick=()=>{document.body.dataset.k=Math.random()};document.getElementById('slow').onclick=()=>{const t=performance.now();while(performance.now()-t<700);document.body.dataset.s=1}""")
    pg.wait_for_timeout(300)
    pg.tap('#card'); pg.wait_for_timeout(1100); pg.tap('#okcard'); pg.wait_for_timeout(1100)
    e=pg.evaluate(log); dead=[x['msg'] for x in e if x['kind']=='dead']
    ok('a card tap that did nothing is logged', any('Dead card' in m for m in dead))
    ok('...a working card is not', not any('Live card' in m for m in dead))
    pg.tap('#slow'); pg.wait_for_timeout(1500)
    e=pg.evaluate(log); ok('a slow response is logged', any(x['kind']=='slow' and 'Slow one' in x['msg'] for x in e))
    ok('...and the frozen screen too', any(x['kind']=='slow' and 'froze' in x['msg'] for x in e))
    cdp=ctx.new_cdp_session(pg)
    def swipe(x0,x1,y):
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x0,'y':y}]})
        for i in range(1,6): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x0+(x1-x0)*i/5,'y':y}]}); pg.wait_for_timeout(20)
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    bx=pg.evaluate("(()=>{const r=document.getElementById('area').getBoundingClientRect();return [r.left,r.top+r.height/2]})()")
    swipe(300,80,bx[1]); pg.wait_for_timeout(1300)
    e=pg.evaluate(log); ok('a swipe that did nothing is logged', any(x['kind']=='dead' and 'Swipe left' in x['msg'] for x in e))
    pg.evaluate("document.getElementById('fade').style.opacity='0'"); pg.wait_for_timeout(4600)
    e=pg.evaluate(log); ok('a transition that never finishes is logged', any(x['kind']=='stuck' and 'Fader' in x['msg'] for x in e))
    pg.evaluate("document.getElementById('tt').remove()")
    b.close()
print('RESULT',sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
