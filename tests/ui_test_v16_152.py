"""v16.152: cashback is its own income linked to the purchase, with pending and credited dates."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
SEED = """(async()=>{const c=await import('/js/core.js'),n=new Date(),p=v=>String(v).padStart(2,'0'),t=`${n.getFullYear()}-${p(n.getMonth()+1)}`,day=`${t}-01 09:00:00`;c.commit(d=>{
const a=d.accounts.find(x=>!x.deleted&&x.cur==='PHP'),sal=c.findOrAddCategory(d,'Employer','Salary','income'),int=c.findOrAddCategory(d,'Earn','Interest','income'),food=c.findOrAddCategory(d,'Food & Drinks','Meals','expense');
for(const [id,kind,cat,v,name] of [['s','income',sal,50000,'Payday'],['i','income',int,12.5,'Zz interest'],['f','expense',food,20000,'Zz feast']])d.txs.push(c.stamp({id:'v150'+id,kind,cat:cat.id,acct:a.id,cur:'PHP',amount:v,date:day,name,items:[]}))})})()"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True, service_workers='block').new_page(); pg.set_default_timeout(9000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500); pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(600); pg.evaluate(SEED); pg.wait_for_timeout(600)
    JS = """async()=>{const c=await import('/js/core.js'),d=c.get(),p=d.txs.find(t=>t.id==='cbp1'),k=p&&p.cashback&&d.txs.find(t=>t.id===p.cashback.id);return p&&{id:p.id,amt:p.amount,del:!!p.deleted,cb:p.cashback,inc:k&&!k.deleted?{id:k.id,amount:k.amount,date:k.date,of:k.cashbackOf,acct:k.acct===p.acct}:null}}"""
    ID = pg.evaluate("""async()=>{const c=await import('/js/core.js');let id='cbp1';c.commit(d=>{const a=d.accounts.find(x=>!x.deleted&&x.cur==='PHP');a.type='card';a.stmtDay=15;a.dueDay=5;const food=c.findOrAddCategory(d,'Food & Drinks','Meals','expense');
      d.txs.push(c.stamp({id,kind:'expense',name:'CB card',amount:1000,cur:'PHP',fx:1,acct:a.id,date:'2026-09-10 12:30:00',cat:food.id,items:[],cashback:{mode:'pct',v:5,id:'cbi1',basis:'soa',status:'pending'}}))});return id}""")
    r = pg.evaluate(JS); check('pending cashback is not income yet', r['inc'] is None and r['cb']['status'] == 'pending')
    info = pg.evaluate("async()=>{const c=await import('/js/core.js'),k=await import('/js/cashback.js');return k.cbInfo(c.get(),c.get().txs.find(t=>t.id==='cbp1'))}")
    check(f'statement date is worked out {info["soa"]}', info['soa'] == '2026-09-15' and info['expected'] == '2026-09-15' and info['bought'] == '2026-09-10')
    edit = lambda js: pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{const p=d.txs.find(t=>t.id==='cbp1');%s;c.stamp(p)})}" % js)
    edit("p.cashback={...p.cashback,status:'credited',on:'2026-09-20'}")
    r = pg.evaluate(JS); check('credited: income on the crediting date, linked', r['inc'] and r['inc']['amount'] == 50 and r['inc']['date'].startswith('2026-09-20') and r['inc']['of'] == ID)
    edit("p.amount=3000;p.name='CB card'")
    r = pg.evaluate(JS); check('new amount recalculates', r['inc']['amount'] == 150)
    edit("p.date='2026-09-11 09:00:00'")
    r = pg.evaluate(JS); check('purchase date change keeps the crediting date and link', r['inc']['date'].startswith('2026-09-20') and r['inc']['of'] == ID)
    pg.evaluate("async()=>{const s=await import('/js/splitbill.js');s.deleteWithMates(['cbp1'])}")
    r = pg.evaluate(JS); check('deleting the purchase removes the cashback', r['del'] and r['inc'] is None)
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{c.restoreRec(d.txs.find(t=>t.id==='cbp1'))})}")
    r = pg.evaluate(JS); check('restoring the purchase brings it back', r['inc'] and r['inc']['amount'] == 150)
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{c.softDelete(d.txs.find(t=>t.id==='cbi1'))})}")
    r = pg.evaluate(JS); check('deleting only the cashback leaves it pending', r['inc'] is None and r['cb']['status'] == 'pending' and not r['del'])
    pg.evaluate("async()=>{const v=await import('/js/entryview.js');v.openEntryView('cbp1')}"); pg.wait_for_timeout(600)
    t = pg.locator('.sheet').last.inner_text()
    check('the purchase shows each date', all(w in t for w in ['Purchase date', 'Posted date', 'Statement date (SOA)', 'Pending']))
    pg.click('.sheet [data-act=cb-sheet]'); pg.wait_for_timeout(700)
    pg.click('#cbs [data-e=cb-save]'); pg.wait_for_timeout(700)
    r = pg.evaluate(JS); check('Mark as Credited records the income', r['inc'] is not None and r['cb']['status'] == 'credited')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    pg.evaluate("async()=>{const v=await import('/js/entryview.js');v.openEntryView('cbi1')}"); pg.wait_for_timeout(600)
    check('the cashback entry names its purchase', 'From a Purchase' in pg.locator('.sheet').last.inner_text())
    pg.locator('.sheet [data-act=cb-go]').last.click(); pg.wait_for_timeout(600)
    check('and opens it', 'CB card' in pg.locator('.sheet').last.inner_text() and pg.locator('.sheet').last.locator('[data-act=cb-sheet]').count() == 1)
    pg.locator('.sheet').last.locator('[data-ev=edit]').click(); pg.wait_for_timeout(900)
    check('the entry form has the crediting choices', pg.locator('#cbrow [data-e=cb-open]').count() == 1)
    pg.click('#cbrow [data-e=cb-open]'); pg.wait_for_timeout(500)
    check('four timings offered', pg.locator('#cbbox [data-e=cb-basis]').count() == 4)
    pg.click('#cbbox [data-e=cb-basis][data-v=date]'); pg.wait_for_timeout(300)
    pg.click('#cbbox [data-e=cb-status][data-v=credited]'); pg.wait_for_timeout(300)
    pg.fill('#cbbox #f-cbt', '14:05'); pg.click('#cbbox [data-e=cb-done]'); pg.wait_for_timeout(300)
    pg.locator('[data-e=save]').last.click(); pg.wait_for_timeout(900)
    pg.wait_for_timeout(900)
    r = pg.evaluate(JS); check(f'saved from the form with date and time {r["cb"]}', r['cb']['basis'] == 'date' and r['cb']['time'] == '14:05' and r['inc'] and r['inc']['date'].endswith('14:05:00'))
    check('no sideways scroll', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    check(f'no page errors {errs}', not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
