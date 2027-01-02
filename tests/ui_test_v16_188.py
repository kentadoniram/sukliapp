# 16.188: redesigned Savings, currency lists in one order (home, money A to Z, crypto), accounts grouped by currency
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':392,'height':850},device_scale_factor=2,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=(id,name,cur,x={})=>d.accounts.push(c.stamp({id,name,cur,type:'bank',open:1000,include:true,archived:false,...x}));
      a('z1','Zeta Bank',c.HOME);a('z2','Yen Cash','JPY');a('z3','USD','USD',{type:'crypto',exchange:'Bitget',wallet:'Spot'});a('z4','USD','USD',{type:'crypto',exchange:'Bybit',wallet:'Spot'});a('z5','USDT','USDT',{type:'crypto'});
      d.goals=[c.stamp({id:'g1',name:'Japan Trip',target:80000,term:'short',due:'2027-11-01',created:'2026-10-01',start:12000,log:[]}),c.stamp({id:'g2',name:'House',target:900000,term:'long',created:'2026-10-01',start:5000,log:[]}),c.stamp({id:'g3',name:'Phone',target:900,term:'short',acct:'z1',created:'2026-10-01',log:[]})];});})()""")
    pg.wait_for_timeout(700); pg.goto('http://localhost:8123/#/savings'); pg.wait_for_selector('.goalcard'); pg.wait_for_timeout(500)
    t=pg.inner_text('.savingspage')
    ok('summary shows total, still to save and monthly need', 'Saved so far' in t and 'Still to save' in t and 'Needed a month' in t)
    ok('reached goal offers Mark as Done', pg.locator('[data-act=goal-done]').count()==1)
    ok('page does not overflow', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    pg.screenshot(path='/tmp/claude-0/sv-page.png',full_page=True)
    pg.evaluate("document.querySelector('[data-act=goal-new]').click()"); pg.wait_for_selector('select[name=a]',state='attached'); pg.wait_for_timeout(400)
    g=pg.evaluate("[...document.querySelectorAll('select[name=a] optgroup')].map(o=>o.label.split(' ')[0])")
    home=pg.evaluate("(async()=>(await import('/js/core.js')).HOME)()")
    ok('home currency group first, crypto last %s'%g, g[0]==home and g[-1]=='USDT' and g.index('JPY')<g.index('USD'))
    names=pg.evaluate("[...document.querySelectorAll('select[name=a] optgroup')].map(o=>[...o.children].map(x=>x.textContent))")
    ok('names are A to Z inside a currency', pg.evaluate("(l)=>l.every(g=>g.every((x,i)=>!i||g[i-1].split(' · ')[0].localeCompare(x.split(' · ')[0])<=0))", names))
    u=names[g.index('USD')]
    ok('exchange holdings are told apart %s'%u, len(set(u))==len(u))
    pg.screenshot(path='/tmp/claude-0/sv-form.png')
    pg.locator('select[name=a]').evaluate('s=>s.nextElementSibling.click()'); pg.wait_for_selector('.pk-list'); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/claude-0/sv-pick.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.click('[data-term] button[data-v=long]'); ok('term switch works', pg.locator('[data-term] button[data-v=long].on').count()==1)
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
