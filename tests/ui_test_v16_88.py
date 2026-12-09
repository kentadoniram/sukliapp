# v16.88: new icons and categories, regroup/merge, Paid for Others add person, Spot P/L asset, calendar Investment, calculator window
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    r=pg.evaluate("""(async()=>{const m=await import('/js/caticons.js');return ['Souvenirs','Tricycle ride','Dog food','Cat','Water bottle','Phone','Camera'].map(n=>n+':'+m.guessIcon(n,''))})()""")
    ok('icons are guessed '+str(r), 'Souvenirs:souvenir' in r and 'Tricycle ride:tricycle' in r and 'Dog food:bone' in r and 'Cat:cat' in r and 'Water bottle:waterbottle' in r and 'Phone:phone' in r and 'Camera:camera' in r, r)
    r=pg.evaluate("""(async()=>{const c=await import('/js/core.js'),o=await import('/js/catorg.js');
      c.commit(d=>{for(const [g,n] of [['G1','A'],['G1','B'],['G2','C']]) c.findOrAddCategory(d,g,n,'expense');});
      let d=c.get(); const id=(n)=>d.categories.find(x=>!x.deleted&&x.name===n).id;
      c.commit(d=>{d.txs.push(c.stamp({id:'tq',kind:'expense',date:'2026-12-01 10:00:00',cur:c.HOME,fx:1,amount:10,cat:id('B'),acct:d.accounts[0].id}))});
      o.moveCategories([id('A')],'G2'); d=c.get(); const mv=d.categories.find(x=>x.name==='A').group;
      o.mergeCategory(id('B'),id('C')); d=c.get(); const t=d.txs.find(x=>x.id==='tq').cat===id('C'), gone=!d.categories.find(x=>!x.deleted&&x.name==='B');
      o.mergeGroup('G2','G3','expense'); d=c.get(); return [mv,t,gone,d.categories.filter(x=>!x.deleted&&x.group==='G3').length]})()""")
    ok('move, merge category and merge group '+str(r), r==['G2',True,True,2], r)
    # Paid for Others: the picker offers adding a person
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(500)
    pg.click('[data-act=add]'); pg.wait_for_selector('#entry'); pg.fill('#f-amount','1000'); pg.click('[data-e=oth-on]'); pg.wait_for_timeout(400)
    pg.click('[data-e=oth-mode][data-v=amount]'); pg.wait_for_timeout(200); pg.click('.othrow .pkbtn'); pg.wait_for_timeout(300)
    ok('Paid for Others offers Add a new person', 'Add a new person' in pg.inner_text('body'))
    pg.evaluate("[...document.querySelectorAll('.scrim')].pop().querySelector('[data-close]').click()"); pg.wait_for_timeout(300)
    # calculator window has no Save buttons and hands the answer back
    pg.evaluate("document.querySelector('[data-e=calc]').click()"); pg.wait_for_timeout(300)
    ok('calculator window has no save buttons', pg.locator('.sheet [data-use]').count()==1 and pg.evaluate("!document.querySelector('.scrim:last-of-type #btns')"))
    for k in ['C','2','0','×','5','=']: pg.click('.keypad [data-v="%s"]'%k)
    pg.click('[data-use]'); pg.wait_for_timeout(300)
    ok('Use this amount fills the amount', pg.input_value('#f-amount')=='100', pg.input_value('#f-amount'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # calendar Investment button
    pg.goto('http://localhost:8123/#/calendar'); pg.wait_for_timeout(600)
    ok('calendar has an Investment button', pg.locator('[data-act=cal-inv]').count()==1)
    pg.click('[data-act=cal-inv]'); pg.wait_for_timeout(500)
    ok('it opens the Investments calendar', '#/invest' in pg.url)
    # Spot P/L: asset field, compact, per-asset total
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.accounts.push(c.stamp({id:'sx_u',name:'USDT',cur:'USDT',type:'crypto',exchange:'Binance',wallet:'Spot',open:1000,openDate:'2020-01-01'}));d.accounts.push(c.stamp({id:'sx_b',name:'BTC',cur:'BTC',type:'crypto',exchange:'Binance',wallet:'Spot',open:0,openDate:'2020-01-01'}));});
      const m=await import('/js/spotpnl.js'); m.openSpotPnl({platform:'Binance'})})()"""); pg.wait_for_timeout(500)
    ok('Spot sheet has Asset traded', pg.locator('#sp [name=asset]').count()==1)
    for amt in ('100','50'):
        pg.fill('#sp [name=asset]','btc'); pg.fill('#sp [name=amt]',amt); pg.click('#sp .sp-go'); pg.wait_for_timeout(400)
        pg.evaluate("(async()=>{const m=await import('/js/spotpnl.js'); m.openSpotPnl({platform:'Binance'})})()"); pg.wait_for_timeout(400)
    pg.fill('#sp [name=asset]','BTC'); pg.wait_for_timeout(200)
    t=pg.inner_text('#sp-by'); ok('combined BTC result is shown: '+t, 'BTC' in t and '150' in t, t)
    ok('no page errors '+str(errs), not errs)
print('fails',res.count(False))
