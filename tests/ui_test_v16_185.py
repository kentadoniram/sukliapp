# v16.185: the Summary Report page: totals for any period, narrowed by type, category, platform, account and currency.
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

SEED = """(async()=>{const c=await import('/js/core.js');
  c.commit(d=>{d.settings.mode='advanced';d.settings.rates={...(d.settings.rates||{}),ZZC:50};
    const mk=(id,name,type,cur,x={})=>d.accounts.push(c.stamp({id,name,type,cur,open:0,include:false,...x}));
    mk('bk','Zz Bank','bank','PHP',{open:90000}); mk('ex','Zz Coin','crypto','ZZC',{exchange:'Zzex',wallet:'Spot'});
    d.categories.push(c.stamp({id:'zf',name:'Zz Food',group:'Zz Living',kind:'expense'}));
    const tx=(id,kind,date,x)=>d.txs.push(c.stamp({id,kind,date,name:id,fx:1,cur:'PHP',acct:'bk',...x}));
    tx('e1','expense','2025-03-05 10:00:00',{amount:300,cat:'zf'});
    tx('e2','expense','2025-04-05 10:00:00',{amount:700,cat:'zf'});
    tx('i1','income','2025-04-06 10:00:00',{amount:5000,cat:''});
    tx('m1','transfer','2025-04-07 10:00:00',{amount:1000,toAmount:20,toAcct:'ex'});
    tx('i2','income','2025-04-08 10:00:00',{amount:2,cur:'ZZC',fx:50,acct:'ex'});
  });})()"""

def run(pg, f):
    return pg.evaluate("async f=>{const c=await import('/js/core.js'),m=await import('/js/summaryview.js');const s=m.summarize(c.get(),{preset:'custom',from:'2025-01-01',to:'2025-12-31',type:'',group:[],cat:[],plat:[],acct:[],cur:[],merchant:[],tag:[],...f});return {...s,expenseCats:[...s.expenseCats],incomeCats:[],by:{}}}", f)

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 393, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block')
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate(SEED); pg.wait_for_timeout(1200)
    s = run(pg, {'acct': ['bk', 'ex']})
    check(f"income and spent {s['income']} {s['spent']}", s['income'] == 5100 and s['spent'] == 1000)
    check(f"bought with the bank {s['bought']}", s['bought'] == 1000 and s['entries'] == 5)
    s = run(pg, {'cat': ['zf']})
    check('category', s['spent'] == 1000 and s['income'] == 0 and s['bought'] == 0)
    s = run(pg, {'group': ['Zz Living'], 'from': '2025-04-01', 'to': '2025-04-30'})
    check('group and dates', s['spent'] == 700)
    s = run(pg, {'plat': ['Zzex']})
    check(f"platform {s['income']} {s['entries']}", s['income'] == 100 and s['spent'] == 0 and s['entries'] == 2)
    s = run(pg, {'cur': ['ZZC']})
    check('currency', s['income'] == 100 and s['spent'] == 0)
    s = run(pg, {'acct': ['bk'], 'type': 'expense'})
    check('type', s['spent'] == 1000 and s['income'] == 0 and s['bought'] == 0)
    pg.goto('http://localhost:8123/#/summary'); pg.wait_for_selector('[data-sec=sr-filter]')
    pg.click('[data-act=sr-preset][data-v=all]'); pg.wait_for_timeout(500)
    pg.click('[data-srdd=acct] summary'); pg.check('[data-sr=acct][value=bk]'); pg.wait_for_timeout(500)
    pg.check('[data-sr=acct][value=ex]'); pg.wait_for_timeout(700)
    txt = pg.locator('#view').inner_text()
    check('page shows the ticked accounts', '5,100' in txt and 'Zz Food' in txt and 'Zzex' in txt and 'Zz Bank, Zz Coin' in txt)
    pg.click('[data-srdd=acct] summary'); pg.wait_for_timeout(300)
    wide = pg.evaluate('document.documentElement.scrollWidth <= 393 && [...document.querySelectorAll("#view .field, #view .segm > button")].every(e => e.getBoundingClientRect().right <= 393)')
    if not wide: print(pg.evaluate('[document.documentElement.scrollWidth, innerWidth, [...document.querySelectorAll("#view *")].filter(e=>e.getBoundingClientRect().right>394).slice(0,8).map(e=>[e.tagName,e.className,Math.round(e.getBoundingClientRect().right),Math.round(e.getBoundingClientRect().width)])]'))
    check('no sideways scroll', wide)
    pg.wait_for_timeout(5000); pg.screenshot(path='/tmp/sum185.png', full_page=True)
    pg.reload(); pg.wait_for_selector('[data-sec=sr-filter]'); pg.wait_for_timeout(900)
    check('the filters are remembered', 'Zz Bank, Zz Coin' in pg.locator('#view').inner_text())
    pg.click('[data-act=sr-clear]'); pg.wait_for_timeout(600)
    check('clear resets', 'Zz Bank, Zz Coin' not in pg.locator('#view').inner_text())
    pg.click('[data-act=menu]'); pg.wait_for_timeout(300)
    check('in the menu', pg.locator('.drawer a[href="#/summary"]').count() == 1)
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS')
