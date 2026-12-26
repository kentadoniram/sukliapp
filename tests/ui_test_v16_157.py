# v16.157: U logo, long account names no longer run into the amount, the redesigned "What was it?" box
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}, device_scale_factor=2, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{const ex='Bybit (Arandelle)';
      for(const [id,cur,n] of [['l1','USDC','Bybit Arandelle USDC'],['l2','USDT','Bybit Arandelle USDT'],['l3','U','U']])
        d.accounts.push(c.stamp({id,name:n,cur,type:'crypto',exchange:ex,wallet:'Spot',open:id==='l3'?9994:1234567.89,include:false,archived:false,invtab:true}));});}""")
    pg.click('[data-act=add]'); pg.wait_for_selector('#entry')
    ok('name box has an icon', pg.locator('#nameic svg').count() == 1)
    pg.fill('#f-what', 'Grab'); pg.wait_for_timeout(500)
    ok('suggestions show the name over its details', pg.evaluate("(()=>{const s=document.querySelector('#sugg button small');return !!s&&getComputedStyle(s.parentElement).display==='grid'})()"))
    pg.screenshot(path='/tmp/claude-0/name.png')
    xs = pg.evaluate("[...document.querySelectorAll('#namefield button')].filter(b=>b.checkVisibility()&&b.textContent.trim()==='×').length")
    ok('one clear button, not two', xs == 1, xs)
    pg.click('[data-e=kind][data-v=transfer]'); pg.wait_for_timeout(300); pg.click('[data-e=acctpick][data-which=acct]'); pg.wait_for_selector('#acq'); pg.fill('#acq', 'arandelle'); pg.wait_for_selector('#aclist [data-id=l1]')
    pg.locator('#aclist [data-id=l1]').evaluate("e=>e.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    bad = pg.evaluate("""[...document.querySelectorAll('#aclist .row')].filter(r=>{const n=r.querySelector('.rmain').getBoundingClientRect(),a=r.querySelector('.ramt').getBoundingClientRect(),s=r.querySelector('.rmain strong');
      return n.right>a.left+1||s.scrollWidth>s.clientWidth+1}).map(r=>r.textContent)""")
    ok('no account name runs into its amount', not bad, bad[:3])
    ok('U uses its logo file', pg.locator('#aclist [data-id=l3] img[src="vendor/coins/u.svg"]').count() == 1 and pg.evaluate("fetch('/vendor/coins/u.svg').then(r=>r.ok)"))
    ok('platform initials skip brackets', '(' not in pg.evaluate("(async()=>(await import('/js/platicons.js')).platLetters('Bybit (Arandelle)'))()"))
    pg.screenshot(path='/tmp/claude-0/pick.png')
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
