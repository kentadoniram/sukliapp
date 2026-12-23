"""v16.146: a paid bill is no longer overdue (listed bills, card leftovers, loans paid early); help chevrons float."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    r = pg.evaluate("""(async()=>{const s=await import('/js/safe.js'),d=await import('/js/debts.js'),f=await import('/js/finance.js');
      const tx=(id,name,date,amount,extra)=>({id,kind:'expense',name,date:date+' 10:00:00',amount,cur:'PHP',fx:1,acct:'x',...extra});
      const bill={id:'b',name:'Internet',amount:1500,due:'2026-12-10',every:'month',left:0},once={id:'o',name:'Phone bill',amount:800,due:'2026-12-20',every:'once'};
      const db=(txs)=>({txs,accounts:[],settings:{},categories:[]});
      const a=s.settledBill(db([tx('1','Internet Dec','2026-12-12',1500)]),bill,'2026-12-23');
      const none=s.settledBill(db([tx('1','Groceries','2026-12-12',1500),tx('2','Internet','2026-12-12',200),tx('3','Internet','2026-11-05',1500)]),bill,'2026-12-23');
      const gone=s.settledBill(db([tx('1','PHONE BILL','2026-12-18',800)]),once,'2026-12-23');
      const pay={txs:[{id:'p',kind:'transfer',toAcct:'L',date:'2026-11-28 10:00:00',amount:100}]};
      const card={id:'c',type:'card',open:0,stmtDay:1,dueDay:15,cur:'PHP'};
      const left=f.cardBilling({txs:[tx('e','x','2026-11-20',100.1,{acct:'c'}),tx('e2','y','2026-11-21',200.2,{acct:'c'}),{id:'t',kind:'transfer',acct:'bk',toAcct:'c',date:'2026-12-05 10:00:00',amount:300.3}],accounts:[card],settings:{}},card,-(100.1+200.2-300.3),'2026-12-23');
      return {a:a&&[a.due,a.paidOn],none:none.due,gone,early:d.paidFor(pay,{id:'L'},'2026-12-05'),old:d.paidFor(pay,{id:'L'},'2027-01-05'),card:left.overdue}})()""")
    check('a recorded payment moves a monthly bill on %s' % r['a'], r['a'] == ['2027-01-10', '2026-12-12'])
    check('other names, small or old payments do not count', r['none'] == '2026-12-10')
    check('a one-time bill that was paid leaves the list', r['gone'] is None)
    check('a loan paid a few days early, last month, counts', r['early'] and not r['old'])
    check('a card paid in full is not overdue', r['card'] is False)
    pg.evaluate("import('/js/accpage.js').then(m=>m.openAccount(null))"); pg.wait_for_selector('.sheet .tipbtn'); pg.wait_for_timeout(2500)
    before = pg.evaluate("(()=>{const t=document.querySelector('.sheet .tipbtn');t.scrollIntoView({block:'center'});const f=t.closest('.field');const two=f.parentElement;return [two.className, two.getBoundingClientRect().height]})()")
    pg.wait_for_timeout(300); pg.locator('.sheet .tipbtn').first.tap(); pg.wait_for_timeout(600)
    h1 = pg.evaluate("document.querySelector('.sheet .tipbtn').closest('.field').parentElement.getBoundingClientRect().height")
    info = pg.evaluate("(()=>{const d=document.querySelector('.tipbox');if(!d)return null;const r=d.getBoundingClientRect();return {pos:getComputedStyle(d).position,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,h:r.height}})()")
    check('the note floats inside the screen %s' % info, info and info['pos'] == 'fixed' and info['inside'] and info['h'] > 20)
    check('nothing is pushed', abs(h1 - before[1]) < 1)
    pg.screenshot(path='/tmp/pp/t1.png')
    pg.locator('.sheet .tipbtn').first.tap(); pg.wait_for_timeout(900)
    check('the chevron closes it', pg.locator('.tipbox').count() == 0)
    pg.locator('.sheet .tipbtn').first.tap(); pg.wait_for_timeout(1000)
    pg.locator('.sheet h2').first.tap(); pg.wait_for_timeout(400)
    check('a tap outside closes it', pg.locator('.tipbox').count() == 0)
    check('no page errors %s' % errs, not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
