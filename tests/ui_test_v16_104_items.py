# v16.104: What was it? may stay blank; with split items it is saved as a short list of them, and the lists show what was bought
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'t-php',name:'PH Card',cur:'PHP',type:'card',open:0,include:true,archived:false}));c.findOrAddCategory(d,'Food & Drinks','Groceries','expense')})}""")
    pg.evaluate("async()=>{const c=await import('/js/core.js');window.__gc=c.get().categories.find(x=>x.name==='Groceries').id}")
    def opn(): pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"); pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{acct:'t-php',acctTouched:true,cat:window.__gc,catTouched:true}})}"); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    def items(vals):
        pg.click('#itemsrow [data-e=items-on]'); pg.wait_for_selector('#itembox'); pg.wait_for_timeout(300)
        for i, (n, a, q) in enumerate(vals):
            if i: pg.click('#itembox [data-e=item-add]'); pg.wait_for_timeout(120)
            row = pg.locator('.item').nth(i); row.locator('.in-n').fill(n); row.locator('.in-a').fill(str(a)); pg.wait_for_timeout(80)
    def last(name_like=None):
        return pg.evaluate("async()=>{const c=await import('/js/core.js');const l=c.get().txs.filter(x=>!x.deleted).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));const x=l[0];return x?{name:x.name,auto:x.autoName,flag:x.flag,id:x.id,n:(x.items||[]).length}:null}")
    # 1) blank name + 5 items
    opn(); pg.fill('#f-amount', '1000')
    items([('milk', 100, 1), ('eggs', 200, 1), ('bread', 150, 1), ('rice', 350, 1), ('salt', 200, 1)])
    ok('the field shows what a blank name will become (placeholder)', pg.get_attribute('#f-what', 'placeholder') == 'Milk, Eggs, Bread +2 more', pg.get_attribute('#f-what', 'placeholder'))
    ok('a hint says so under the field', 'Left blank' in pg.inner_text('#nameitems') and pg.locator('#nameitems').is_visible(), pg.inner_text('#nameitems'))
    ok('the name field itself stays empty', pg.input_value('#f-what') == '')
    pg.click('#itembox [data-e=items-done]'); pg.wait_for_timeout(200); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    x = last()
    ok('saved as a short list of the items, 5 items kept', x and x['name'] == 'Milk, Eggs, Bread +2 more' and x['n'] == 5, x)
    ok('it is marked as an automatic name and is not sent to Review', x and x['auto'] is True and x['flag'] != 'review', x)
    # 2) typed name wins
    opn(); pg.fill('#f-amount', '300'); pg.fill('#f-what', 'Aeon'); items([('tofu', 100, 1), ('natto', 200, 1)])
    ok('a typed name hides the hint', pg.locator('#nameitems').is_hidden())
    pg.click('#itembox [data-e=items-done]'); pg.wait_for_timeout(200); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    x = last(); ok('the typed name is kept', x and x['name'] == 'Aeon', x)
    # 3) the list shows what was bought under a typed name
    pg.evaluate("location.hash='#/ledger'"); pg.wait_for_timeout(900)
    sub = pg.evaluate("[...document.querySelectorAll('.row')].filter(r=>r.innerText.includes('Aeon')).map(r=>r.querySelector('small').innerText)[0]||''")
    ok('the entry row lists the items under its title', 'Tofu' in sub and 'Natto' in sub and '2 items' in sub, sub)
    sub = pg.evaluate("[...document.querySelectorAll('.row')].filter(r=>r.innerText.includes('Milk, Eggs')).map(r=>r.querySelector('small').innerText)[0]||''")
    ok('an automatic name is not repeated: just the count', '5 items' in sub and 'Milk' not in sub, sub)
    # 4) editing the items of an automatic name updates the name
    tid = pg.evaluate("async()=>{const c=await import('/js/core.js');return c.get().txs.find(x=>!x.deleted&&x.autoName&&x.name.startsWith('Milk'))?.id}")
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async(id)=>{const m=await import('/js/entry.js');m.openEntry({id})}", tid); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    pg.click('#itemsrow [data-e=items-open]'); pg.wait_for_selector('#itembox'); pg.wait_for_timeout(300)
    pg.locator('.item').nth(0).locator('.in-n').fill('oat milk'); pg.wait_for_timeout(100)
    pg.click('#itembox [data-e=items-done]'); pg.wait_for_timeout(200); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    nm = pg.evaluate("async(id)=>{const c=await import('/js/core.js');return c.get().txs.find(x=>x.id===id).name}", tid)
    ok('an automatic name follows the items when they change', nm.startswith('Oat milk, Eggs'), nm)
    # 5) no items and no name still works as before (guessed label, to Review)
    opn(); pg.fill('#f-amount', '50'); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    x = last(); ok('blank name without items is still allowed', x and x['name'] and x['flag'] == 'review', x)
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
