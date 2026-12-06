# v16.84: stacked Trade rows, asset picker with a platform tree, smaller trade components, subscript without parentheses, redesigned Performance card
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
from invnavhelp import go_invest
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:200]+']'))
SEED="""async()=>{const c=await import('/js/core.js');c.commit(d=>{for(const [id,cur,ex,o,cost] of [['pA','BTC','Binance',0.02,50000],['pB','ETH','Binance',0.5,60000],['pC','SOL','Bybit',20,9000],['pU','USDT','Binance',100,0],['pX','XRP','Bybit',10,0]]) d.accounts.push(c.stamp({id,name:cur,cur,type:'crypto',open:o,costHome:cost,include:true,archived:false,exchange:ex,wallet:'Spot'}));
  d.settings.rates=d.settings.rates||{};Object.assign(d.settings.rates,{BTC:3000000,ETH:110000,SOL:350,XRP:30})})}"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':844},service_workers='block'); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate(SEED); pg.wait_for_timeout(1000)
    # 2 subscript
    r=pg.evaluate("(async()=>{const c=await import('/js/core.js');return [c.tinyText(0.000001),c.tinyText(0.00001234),c.qtyText(0.000001)]})()")
    ok('subscript has no parentheses %s'%r, r[0]=='0.0₄1' and r[1]=='0.0₃1234' and r[2]=='0.0₄1' and '₍' not in ''.join(r))
    # 1 trade rows
    pg.evaluate("async()=>{const m=await import('/js/trades.js');m.openTrade({asset:'pA',platform:'Binance',side:'buy'})}"); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    g=pg.evaluate("(()=>{const a=document.querySelector('#tp-from').getBoundingClientRect(),c=document.querySelector('#tp-to').getBoundingClientRect(),t=document.querySelector('#tile-a').getBoundingClientRect();return {ay:a.top,cy:c.top,ax:a.left,cx:c.left,aw:a.width,cw:c.width,th:t.height}})()")
    ok('You pay with and You buy into are two rows, one under the other %s'%g, g['cy']>g['ay'] and abs(g['ax']-g['cx'])<2 and g['aw']>250 and g['cw']>250)
    ok('tiles are compact (<= 48px tall) %s'%g['th'], g['th']<=48)
    pg.click('#tile-a'); pg.wait_for_selector('.tr-pick'); pg.wait_for_timeout(300)
    ok('the picker has collapsible sections, this platform open', pg.evaluate("document.querySelector('.tr-pick [data-fold=here]').getAttribute('aria-expanded')")=='true')
    pg.click('.tr-pick [data-fold=here]'); pg.wait_for_timeout(200)
    ok('the platform section can be folded', pg.evaluate("document.querySelector('#tr-f-here').hidden"))
    pg.click('.tr-pick [data-fold=others]'); pg.wait_for_timeout(200)
    ok('other platforms are a tree: a fold per platform inside', pg.evaluate("[...document.querySelectorAll('#tr-f-others [data-fold]')].map(b=>b.textContent).join('|')").count('Bybit')==1)
    pg.click('#tr-f-others [data-fold^=p]'); pg.wait_for_timeout(200)
    ok('opening a platform shows its coins', pg.evaluate("[...document.querySelectorAll('#tr-f-others .tr-prow')].filter(e=>e.offsetParent).length")>=2)
    pg.fill('.tr-pick input[type=search]','xrp'); pg.wait_for_timeout(300)
    ok('search finds a coin on another platform and hides empty folds', pg.evaluate("[...document.querySelectorAll('.tr-pick .tr-prow')].filter(e=>e.offsetParent).map(e=>e.dataset.v).join()")=='pX' and pg.evaluate("[...document.querySelectorAll('.tr-pick [data-fold]')].filter(b=>b.offsetParent).length")>=2)
    pg.click('.tr-pick .tr-prow[data-v=pX]'); pg.wait_for_timeout(500)
    ok('picking it switches the platform', pg.evaluate("document.querySelector('#tr [name=plat]').value")=='Bybit' and pg.evaluate("document.querySelector('#tr [name=asset]').value")=='pX')
    pg.evaluate("document.querySelectorAll('.sheet,.scrim').forEach(x=>x.remove())")
    # 3 performance
    go_invest(pg,None,1200,'overview')
    pg.evaluate("localStorage.setItem('sukli-dpanels','[\"i-perf\"]')"); pg.evaluate("window.dispatchEvent(new Event('sukli-render'))"); pg.wait_for_timeout(800)
    pg.evaluate("document.querySelectorAll('.collbody[hidden]').forEach(e=>e.hidden=false)")
    t=pg.locator('.perfsum').inner_text()
    ok('Performance opens with Paid / Worth now / Gain %s'%t.replace('\n',' '), 'Paid' in t and 'Worth now' in t and ('Gain' in t or 'Loss' in t))
    ok('one row per asset with value, paid and gain', pg.locator('.perf').count()==3 and all(('Paid' in x) for x in pg.locator('.perf').all_inner_texts()))
    ok('one bar per asset (no double paid/now bars)', pg.locator('.perf .pb').count()==3 and pg.locator('.perfbars').count()==0)
    w=pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
    ok('nothing runs off the screen', w)
    ok('no page errors %s'%errs, not errs)
    b.close()
print('fails',res.count(False))
