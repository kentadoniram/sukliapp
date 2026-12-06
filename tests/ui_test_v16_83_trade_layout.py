# v16.83: Buy and Sell share one layout; "You pay with" is a platform-first account picker; tree pickers open the level holding the current choice
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:200]+']'))
SEED="""async()=>{const c=await import('/js/core.js');const {stamp,commit}=c;
 commit((d)=>{for(const [id,cur,ex] of [['wA','AAA','Binance'],['wU','USDT','Binance'],['wX','XXX','Bybit']]) d.accounts.push(stamp({id,name:cur,cur,type:'crypto',open:100,include:true,archived:false,exchange:ex,wallet:'Spot'}));
  d.accounts.push(stamp({id:'wc',name:'Wcash',cur:'JPY',type:'cash',open:100000,include:true,archived:false}));
  d.settings.rates=d.settings.rates||{}; d.settings.rates.AAA=10; d.settings.rates.XXX=20;});}"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':844},service_workers='block'); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate(SEED); pg.wait_for_timeout(800)
    pg.evaluate("async()=>{const m=await import('/js/trades.js');m.openTrade({asset:'wA',platform:'Binance',side:'buy'})}"); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    where=lambda: pg.evaluate("({a:document.querySelector('#tslot-a').parentElement.id,c:document.querySelector('#tslot-c').parentElement.id,cap:[document.querySelector('#cap-a').innerText,document.querySelector('#cap-c').innerText],swap:!!document.querySelector('#tr-swap-p').offsetParent})")
    w=where(); ok('Buy: account on top, coin under it', w['c']=='tp-from' and w['a']=='tp-to', w)
    ok('Buy captions', w['cap']==['YOU BUY INTO','YOU PAY WITH'], w); ok('no swap button on Buy', not w['swap'])
    pg.evaluate("document.querySelector('#tr [data-side=sell]').click()"); pg.wait_for_timeout(300); w2=where()
    ok('Sell keeps the same places', w2['c']=='tp-from' and w2['a']=='tp-to', w2); ok('Sell captions', w2['cap']==['YOU SELL','YOU GET PAID IN'], w2)
    ok('same coin and account after switching', pg.evaluate("document.querySelector('#tr [name=asset]').value")=='wA')
    pg.evaluate("document.querySelector('#tr [data-side=convert]').click()"); pg.wait_for_timeout(300)
    ok('Convert shows the swap button', where()['swap'])
    pg.evaluate("document.querySelector('#tr [data-side=buy]').click()"); pg.wait_for_timeout(300)
    # the account picker
    pg.evaluate("document.querySelector('#tr [name=cash]').value='wU'; document.querySelector('#tr [name=cash]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(200)
    pg.click('#tile-c'); pg.wait_for_selector('.tr-pick'); pg.wait_for_timeout(300)
    vis=lambda sel: pg.evaluate("(s)=>[...document.querySelectorAll('.tr-pick '+s)].filter(e=>e.offsetParent).length", sel)
    ok('the platform you trade on is open with its accounts', pg.locator('.tr-pick .tr-ph b').first.inner_text()=='On Binance' and vis('.tr-prow')>=2)
    ok('the chosen account is marked', pg.evaluate("document.querySelector('.tr-pick .tr-prow.on').dataset.v")=='wU')
    ok('other folds are closed while the platform has accounts', pg.evaluate("[...document.querySelectorAll('.tr-pick [data-fold=bank],.tr-pick [data-fold=others]')].every(b=>b.getAttribute('aria-expanded')==='false')"))
    pg.fill('.tr-pick input[type=search]','wcash'); pg.wait_for_timeout(300)
    ok('search opens the folds and finds the bank account', pg.evaluate("[...document.querySelectorAll('.tr-pick .tr-prow')].filter(e=>e.offsetParent).map(e=>e.dataset.v).join()")=='wc')
    pg.click('.tr-pick .tr-prow[data-v=wc]'); pg.wait_for_timeout(300)
    ok('picking an account from outside the platform keeps the platform', pg.evaluate("document.querySelector('#tr [name=cash]').value")=='wc' and pg.evaluate("document.querySelector('#tr [name=plat]').value")=='Binance')
    pg.click('#tile-c'); pg.wait_for_selector('.tr-pick'); pg.wait_for_timeout(300)
    ok('a chosen bank account opens its own fold', pg.evaluate("document.querySelector('.tr-pick [data-fold=bank]').getAttribute('aria-expanded')")=='true' and pg.evaluate("!!document.querySelector('.tr-pick #tr-f-bank .tr-prow.on')"))
    ok('Bybit account sits in a closed fold', pg.evaluate("document.querySelector('#tr-f-others').hidden"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # tree pickers (convert) open the level that holds the current choice
    pg.evaluate("document.querySelector('#tr [data-side=convert]').click()"); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#tr [name=asset2]').value='wX'; document.querySelector('#tr [name=asset2]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.evaluate("document.querySelector('#tr [name=asset2]')._pk.open()"); pg.wait_for_timeout(400)
    ok('tree picker: the current choice is visible without opening folds', pg.evaluate("[...document.querySelectorAll('.pk-opt.on')].some(e=>e.offsetParent)"))
    ok('no page errors %s'%errs, not errs)
    b.close()
print('fails',res.count(False))
