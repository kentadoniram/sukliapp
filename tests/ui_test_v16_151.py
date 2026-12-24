"""v16.151: Cash Flow Statistics view: variance, standard deviation, budget variance, frequency distribution, seasonal decomposition, year on year."""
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
    m = pg.evaluate("""async()=>{const s=await import('/js/stats.js');
      const x=[2,4,4,4,5,5,7,9], wave=[10,-10,0,5,-5,0,0,0,0,0,0,0], ser=Array.from({length:48},(_,i)=>100+i+wave[i%12]);
      const d=s.decompose(ser,12), w=s.decompose(Array.from({length:28},(_,i)=>i%7===6?80:10),7), f=s.frequency([1,5,30,30,200,9000,100000]);
      return {v:s.variance(x),sd:s.stdev(x),idx:d.index.map(v=>Math.round(v)),res:Math.max(...d.residual.filter(v=>v!=null).map(Math.abs)),strength:d.strength,sat:Math.round(w.index[6]),short:s.decompose([1,2,3],12),n:f.reduce((t,b)=>t+b.n,0),bins:f.length}}""")
    check('sample variance and standard deviation', abs(m['v'] - 32/7) < 1e-9 and abs(m['sd'] - (32/7) ** .5) < 1e-9)
    check('12-month decomposition recovers the pattern', m['idx'] == [10,-10,0,5,-5,0,0,0,0,0,0,0] and m['res'] < 1e-6 and m['strength'] > 0.99)
    check('weekly decomposition finds the big day', m['sat'] == 60 and m['short'] is None)
    check('every value falls in one class, at most 8 classes', m['n'] == 7 and m['bins'] <= 8)
    pg.goto('http://localhost:8123/#/cashflow'); pg.wait_for_selector('.cfstrip'); pg.click('[data-act=cf-view][data-v=stats]'); pg.wait_for_timeout(900)
    for k, words in [('st-spread', ['Standard deviation', 'Variance', 'Coefficient of variation']), ('st-budget', ['Budget']), ('st-freq', ['Entries', 'so far']), ('st-season', ['Observed', 'Trend', 'Seasonal', 'Residual']), ('st-yoy', ['Change', 'Months compared'])]:
        t = pg.inner_text(f'[data-sec={k}]'); check(k + ' shows its figures', all(w.lower() in t.lower() for w in words))
    for kind in ('income', 'net'):
        pg.click(f'[data-act=st-kind][data-v={kind}]'); pg.wait_for_timeout(700)
        check(kind + ': drawn without running off the screen', pg.locator('[data-sec=st-spread] .cftile').count() == 6 and pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    pg.click('[data-act=st-kind][data-v=expense]'); pg.wait_for_timeout(700)
    pg.click('[data-act=st-cycle][data-v=month]'); pg.wait_for_timeout(700)
    check('the yearly pattern says what it needs', '24' in pg.inner_text('[data-sec=st-season]'))
    pg.locator('[data-act=st-bin]').nth(1).click(); pg.wait_for_timeout(600)
    check('a range opens its entries', pg.locator('.sheet .row').count() >= 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    pg.click('[data-act=cf-view][data-v=summary]'); pg.wait_for_timeout(600)
    check('summary is back', pg.locator('.cfstrip [data-act=flow]').count() >= 1)
    check(f'no page errors {errs}', not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
