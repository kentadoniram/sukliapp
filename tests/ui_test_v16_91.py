# v16.91: icons (USD), crypto card values and details, chip contrast, Investments calendar row, Update price in the Overview header, Accounts "Earned so far", Performance padding
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
def boot(b,w,h=900,scheme='light'):
    ctx=b.new_context(viewport={'width':w,'height':h},service_workers='block',color_scheme=scheme); pg=ctx.new_page(); pg.errs=[]
    pg.on('pageerror',lambda e:pg.errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    return pg
def invsec(pg,sec):
    pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(700)
    pg.evaluate("(async()=>{const n=await import('/js/invnav.js');n.setSec('%s');window.dispatchEvent(new Event('sukli-render'))})()"%sec); pg.wait_for_timeout(700)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=boot(b,390)
    # 7 Home calendar
    pg.evaluate("location.hash='#/calendar'"); pg.wait_for_timeout(700)
    ok('7 Investment button sits above the totals card, styled like Home', pg.evaluate("(()=>{const b=document.querySelector('[data-act=cal-inv]'),c=document.querySelector('.t1-card, .strip');return !!b&&!!c&&b.classList.contains('nj-home')&&(b.compareDocumentPosition(c)&4)>0&&b.closest('.calwrap')===null})()"))
    # 4 Investments calendar row
    for w in (360,390,430):
        pg2=boot(b,w); invsec(pg2,'calendar')
        r=pg2.evaluate("(()=>{const q=s=>document.querySelector('.invcal > .invact '+s).getBoundingClientRect();const a=[q('.nj-home'),q('.acctsel'),q('.monthsel .mscard')];return [a.map(x=>Math.round(x.top+x.height/2)),Math.round(a[2].right),innerWidth]})()")
        ok('4 Home, platform and month share one row at %d px %s'%(w,r), max(r[0])-min(r[0])<=3 and r[1]<=r[2], r); pg2.close()
    # 5 Update price
    invsec(pg,'overview')
    ok('5 Overview: Update price is in the header beside the currency and the eye', pg.locator('.invpage header .hact [data-act=rates-now]').count()==1 and pg.locator('.invact [data-act=rates-now]').count()==0)
    # 2 crypto card values follow the Investments currency
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.invCur='USD'})})()"); invsec(pg,'overview')
    t=pg.evaluate("(()=>{const n=s=>parseFloat((document.querySelector(s)||{innerText:'0'}).innerText.replace(/[^0-9.]/g,''));const rows=[...document.querySelectorAll('.inv-card .sc-row .sc-val')].map(e=>parseFloat(e.innerText.replace(/[^0-9.]/g,'')));return [n('.inv-card .sc-net b'),rows]})()")
    ok('2 Crypto + Other add up to the market value in the same currency %s'%t, abs(sum(t[1])-t[0])<=1.5 and t[0]>0, t)
    pg.click('.inv-card .sc-rowgo[data-k=crypto]'); pg.wait_for_timeout(500)
    ok('2b the Crypto row opens its holdings', 'Crypto holdings' in pg.locator('.sheet').last.inner_text() and pg.locator('.sheet').last.locator('.calfacts li').count()>3)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('2c the Other row, the 30 day chip and the equivalent pill are buttons', pg.locator('.inv-card .sc-rowgo[data-k=other]').count()==1 and pg.locator('.inv-card button.sc-eq').count()==1)
    # 6 accounts earned so far
    invsec(pg,'accounts')
    ok('6 Accounts shows Earned so far (all time and this year) as buttons', pg.locator('.earnsum [data-act=inv-earned]').count()==2 and 'Earned so far' in pg.locator('.earnsum').inner_text())
    pg.click('.earnsum [data-act=inv-earned][data-r=all]'); pg.wait_for_timeout(500); ok('6b it opens the earnings details', pg.locator('.sheet').count()>=1)
    # 8 performance padding (inject a row into a section card)
    invsec(pg,'overview')
    pad=pg.evaluate("(()=>{const s=document.querySelector('.dashcard.flat .dashcardsec');if(!s)return -1;const d=document.createElement('div');d.className='perf';d.textContent='x';s.appendChild(d);return parseFloat(getComputedStyle(d).paddingLeft)})()")
    ok('8 asset rows inside a performance card keep side padding (%s px)'%pad, pad>=8, pad)
    pg.close()
    # 3 chip contrast in dark
    pg=boot(b,390,900,'dark'); pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(900)
    cc=pg.evaluate("(()=>{const s=document.querySelector('.inv-card .bm-chip > span');return s?[getComputedStyle(s).color,getComputedStyle(document.querySelector('.inv-card')).getPropertyValue('--gsub').trim()]:null})()")
    ok('3 the "vs 30 days ago" text uses the card subtitle colour, not the grey page colour %s'%cc, cc and cc[0]=='rgb(228, 224, 251)', cc); pg.close()
    # 1 USD icon
    pg=boot(b,390)
    r=pg.evaluate("""(async()=>{const cp=await import('/js/curpicker.js');const a=cp.assetIcon({cur:'USD',name:'Cash'},{}).html,u=cp.coinIcon('USDX');const fl=s=>/[\\u{1F1E6}-\\u{1F1FF}]/u.test(s);return [a,u,fl(a),fl(cp.curIcon('PHP')),fl(cp.curIcon('JPY'))]})()""")
    ok('1 USD is a green dollar coin and no money icon is a flag emoji (Windows shows those as letters) %s'%r[0][:80], 'fiat usd' in r[0] and 'fiat usd' in r[1] and not r[2] and not r[3] and not r[4], r)
    pg.close(); b.close()
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
