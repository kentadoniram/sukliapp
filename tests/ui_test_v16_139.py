# v16.139: no endless type switching when typing BDO; chevron help on touch; tap the pie to enlarge it
import time
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
CSV='/home/claude/Transactions.csv'
def boot(p):
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},has_touch=True,is_mobile=True,service_workers='block'); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500); pg.evaluate("document.querySelectorAll('#backupnudge').forEach(e=>e.remove());localStorage.setItem('sukli-went','pie')"); pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate("document.querySelectorAll('#backupnudge').forEach(e=>e.remove())"); return pg,errs
with sync_playwright() as p:
    pg,errs=boot(p); pg.set_default_timeout(8000)
    # 1 typing BDO then picking its suggestions never hangs
    pg.click('[data-act=add], #fab, .fab'); pg.wait_for_selector('#f-what'); pg.click('#f-what'); pg.keyboard.type('BDO'); pg.wait_for_timeout(700)
    t=time.time(); pg.evaluate("setTimeout(()=>{const b=document.querySelectorAll('#sugg [data-e=pickx],#sugg [data-e=pick]')[0];b&&b.click()},0)"); pg.wait_for_timeout(800)
    alive=pg.evaluate("1+1"); ok('app still responds after tapping the first BDO suggestion', alive==2 and time.time()-t<6)
    for k in range(3):
        pg.evaluate("(k)=>{const b=document.querySelectorAll('#sugg [data-e=pickx],#sugg [data-e=pick]')[k];b&&b.click()}",k); pg.wait_for_timeout(300)
    ok('and after tapping several more', pg.evaluate("1+1")==2)
    # 2 chevron help opens on a tap and the note is on screen
    pg.keyboard.press('Escape'); pg.evaluate("(async()=>{const m=await import('/js/accpage.js');const c=await import('/js/core.js');m.openAccount(c.get().accounts[0].id)})()"); pg.wait_for_selector('#acct-form')
    b=pg.locator('#acct-form .tipbtn').first; b.scroll_into_view_if_needed(); b.tap(); pg.wait_for_timeout(300)
    ok('help opens on a touch tap', b.get_attribute('aria-expanded')=='true' and pg.locator('.tipbox').count()==1)
    ok('the note is inside the screen', pg.evaluate("(()=>{const r=document.querySelector('.tipbox').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()"))
    b.tap(); pg.wait_for_timeout(200); ok('a second tap closes it', pg.locator('.tipbox').count()==0)
    # 3 pie
    pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.sheet [data-no],.sheet .x').forEach(e=>e.click())")
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const k=Object.keys(d).find(x=>Array.isArray(d[x])&&d[x].length>1000);d[k].filter(t=>String(t.date).startsWith('2025-06')).forEach((t,i)=>d[k].push({...t,id:'z'+i,date:'2026-12-'+String(t.date).slice(8)}))})})()"); pg.wait_for_timeout(1200)
    pg.evaluate("(()=>{const h=document.querySelector('.collhead[data-id=\"h-out\"]');if(h)h.click()})()"); pg.wait_for_timeout(1200)
    ok('Home pie is one tappable drawing', pg.locator('svg.donut[data-v=went] .pie-lab').count()>=3)
    pg.evaluate("document.querySelectorAll('.collbody[hidden]').forEach(e=>e.hidden=false)"); pg.wait_for_timeout(400)
    pg.locator('svg.donut[data-v=went]').scroll_into_view_if_needed(); pg.locator('svg.donut[data-v=went]').tap(); pg.wait_for_timeout(600)
    ok('tapping the pie opens a bigger one', pg.locator('.sheet .donut.lg').count()==1)
    ok('legend rows are at least 44px tall', pg.evaluate("[...document.querySelectorAll('.sheet .pielegend.big button')].every(b=>b.getBoundingClientRect().height>=43)"))
    pg.locator('.sheet .pie-lab.tap').first.dispatch_event('click'); pg.wait_for_timeout(600)
    ok('tapping a percentage shows that group beside the pie', pg.locator('.sheet').count()==1 and pg.locator('.sheet .pvhead').count()==1)
    ok('no page errors', not errs); print(errs[:2])
print(sum(res),'/',len(res)); raise SystemExit(0 if all(res) else 1)
