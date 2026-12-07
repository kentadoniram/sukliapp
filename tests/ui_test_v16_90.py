# v16.90: Calendar Investment button, Investments calendar controls, Picture style overflow, Settings Appearance, Spot P/L compact and pickers, Update price
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
def boot(b,w,h=900):
    ctx=b.new_context(viewport={'width':w,'height':h},service_workers='block'); pg=ctx.new_page(); pg.errs=[]
    pg.on('pageerror',lambda e:pg.errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    return pg
with sync_playwright() as p:
    b=p.chromium.launch(); pg=boot(b,390)
    # 1 calendar: Investment at the top of the calendar card, styled like Home
    pg.evaluate("location.hash='#/calendar'"); pg.wait_for_timeout(700)
    ok('1 Investment is the first thing in the calendar card, styled as a navigation jump', pg.evaluate("(()=>{const w=document.querySelector('.calwrap');const b=w&&w.querySelector('[data-act=cal-inv]');return !!b&&w.firstElementChild.contains(b)&&b.classList.contains('navjump')&&b.classList.contains('nj-home')})()"))
    # 3 settings
    pg.evaluate("location.hash='#/settings'"); pg.wait_for_timeout(700)
    pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true);document.querySelectorAll('details.ssub').forEach(d=>d.open=true)")
    ok('3 Settings > Appearance has Light or dark, Design and Text size again', pg.locator('[data-act=look][data-k=theme]').count()==3 and pg.locator('[data-act=look][data-k=design]').count()==2 and pg.locator('[data-act=look][data-k=size]').count()==5)
    pg.click('[data-act=look][data-k=theme][data-v=dark]'); pg.wait_for_timeout(400)
    ok('3b Dark switches the app', pg.evaluate("document.documentElement.dataset.theme")=='dark')
    pg.click('[data-act=look][data-k=theme][data-v=auto]'); pg.wait_for_timeout(300)
    ok('3c Automatic removes the forced theme', pg.evaluate("document.documentElement.dataset.theme||''")=='')
    pg.close()
    for w in (360,390,820,1400,1920):
        pg=boot(b,w); pg.evaluate("location.hash='#/settings'"); pg.wait_for_timeout(700)
        pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true)"); pg.wait_for_timeout(200)
        r=pg.evaluate("""[...document.querySelectorAll('.icstile')].map(t=>{const r=t.getBoundingClientRect();return [...t.querySelectorAll('.badge')].filter(c=>{const q=c.getBoundingClientRect();return q.right>r.right+0.5||q.left<r.left-0.5}).length}).reduce((a,c)=>a+c,0)""")
        ok('3 Picture style icons stay inside their tiles at %d px'%w, r==0, r); pg.close()
    pg=boot(b,390)
    # 2 + 5 investment pages
    pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(700)
    pg.evaluate("(async()=>{const n=await import('/js/invnav.js');n.setSec('calendar');window.dispatchEvent(new Event('sukli-render'))})()"); pg.wait_for_timeout(700)
    r=pg.evaluate("(()=>{const a=document.querySelector('.invcal .invacctpick'),m=document.querySelector('.invcal .invact .monthsel'),c=a.closest('.invact').getBoundingClientRect();return [a.getBoundingClientRect().width,c.width,!!a.querySelector('.mscard'),a.querySelector('.pkbtn')===null]})()")
    ok('2 platform picker is the shared card-style selector, no wider than half the row %s'%r, r[2] and r[3] and r[0] <= r[1]*0.5+2, r)
    pg.click('.invacctpick .acctsel'); pg.wait_for_selector('.pk-list'); ok('2b it still opens the account list', 'Investments' in pg.locator('.sheet').last.inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # Spot P/L
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'spx',name:'USDT Spot',type:'Investment',cur:'USDT',exchange:'Binance',wallet:'Spot',opening:0}))})})()")
    pg.evaluate("(async()=>{const m=await import('/js/spotpnl.js');m.openSpotPnl({platform:'Binance'})})()"); pg.wait_for_timeout(600)
    ok('4 Spot P/L opens', pg.locator('#sp').count()==1)
    if pg.locator('#sp').count():
        ok('4b date uses the entry form field: label When and a calendar button', pg.locator('#sp .field:has(> span:text-is("When")) .whenbtn').count()==1 and pg.locator('#sp #sp-when svg').count()==1)
        pg.click('#sp-when'); pg.wait_for_timeout(500); ok('4c it opens the standard date and time picker', pg.locator('.dp, .datepicker, [data-dp]').count()>0 or pg.locator('.sheet').count()>1)
        h=pg.evaluate("document.querySelector('#sp').getBoundingClientRect().height"); ok('4d the form is compact (%d px)'%h, h<560, h)
    pg.close()
    b.close()
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
