# v16.101: meaning-aware category guess, basket of items from "What is it?", name hints, Paid for Others with dropdowns
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'t-php',name:'PH Card',cur:'PHP',type:'card',open:0,include:true,archived:false}));
      for(const [g,n] of [['Food & Drinks','Groceries'],['Food & Drinks','Coffee'],['Transportation','Taxi'],['Utilities','Internet']]) c.findOrAddCategory(d,g,n,'expense')})}""")
    def opn(): pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"); pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{acct:'t-php',acctTouched:true}})}"); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    def catname(): return pg.evaluate("(async()=>{const c=await import('/js/core.js');const id=document.querySelector('#catrow .on, #catrow [aria-pressed=true], #catrow .chip.on')?.dataset.v;const x=c.get().categories.find(k=>k.id===id);return x?x.name:''})()")
    opn()
    pg.fill('#f-what', 'Starbucks zzz-new'); pg.wait_for_timeout(500)
    pg.fill('#f-what', 'gasoline'); pg.wait_for_timeout(500)
    ok('the guess explains itself when it comes from meaning', 'means' in (pg.inner_text('#catrow') or '') or pg.evaluate("document.querySelector('#catrow')?.textContent.includes('fuel')"), pg.inner_text('#catrow')[:120])
    pg.fill('#f-what', 'milk, eggs, bread'); pg.wait_for_timeout(500)
    chip = pg.locator('#smarthint [data-v=basket]'); ok('a list of things offers to split into items', chip.count() == 1)
    chip.click(); pg.wait_for_timeout(700)
    names = pg.evaluate("[...document.querySelectorAll('#itemlist .item .in-n, #itemlist .item input[type=text]')].map(i=>i.value).filter(Boolean)")
    ok('three item lines are created', len(names) == 3 and names[0] == 'Milk', names)
    ok('the entry is named after its category, not the list', pg.input_value('#f-what').lower().startswith(('groc', 'grocery', 'food')) or pg.input_value('#f-what') != 'milk, eggs, bread', pg.input_value('#f-what'))
    ok('the Items window is open', pg.locator('#itembox').count() == 1)
    pg.click('#itembox [data-e=items-done]'); pg.wait_for_timeout(300)
    opn(); pg.fill('#f-amount', '3200'); pg.fill('#f-what', 'Aeon'); pg.wait_for_timeout(500)
    ok('a supermarket offers the Items window', pg.locator('#smarthint [data-v=shop]').count() == 1)
    opn(); pg.fill('#f-what', 'Pandesal'); pg.wait_for_timeout(400)
    ok('a single thing offers no basket', pg.locator('#smarthint [data-v=basket], #smarthint [data-v=shop]').count() == 0)
    opn(); pg.fill('#f-what', 'gro'); pg.wait_for_timeout(500)
    ok('typing "gro" suggests Groceries even without history', 'Groceries' in pg.inner_text('#sugg'), pg.inner_text('#sugg'))
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
