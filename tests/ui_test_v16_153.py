"""v16.153: missing statistics, one Safe to Spend rule, editable rates, Item Prices screen, guide statuses."""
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
    ev = pg.evaluate
    m = ev("""(async()=>{const s=await import('/js/stats.js'),k=await import('/js/mlkit.js');return{w:s.weightedMean([1,2,3],[1,2,3]),c:s.covariance([1,2,3],[2,4,6]),e:s.ema([10,20],3),ci:s.meanInterval([10,12,14,16,18],k.tTwoSidedP),t:s.welch([10,11,12,10,11],[30,31,29,32,30],k.tTwoSidedP)}})()""")
    check(f'weighted mean, covariance, EMA {m["w"]:.3f} {m["c"]} {m["e"]}', abs(m['w'] - 14/6) < 1e-9 and m['c'] == 2 and m['e'][-1] == 15)
    check('95% interval and Welch', abs(m['ci']['low'] - 10.07) < 0.01 and abs(m['ci']['high'] - 17.93) < 0.01 and m['t']['p'] < 0.001)
    pg.goto('http://localhost:8123/#/cashflow'); pg.wait_for_selector('.cfstrip'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Statistics').first.click(); pg.wait_for_selector('[data-sec=st-sum]')
    for sec in ('st-sum', 'st-mom', 'st-ema', 'st-spread'): check(f'{sec} drawn', pg.locator(f'[data-sec={sec}]').count() == 1)
    check('no NaN or undefined', not any(x in pg.inner_text('#view' if pg.locator('#view').count() else 'body') for x in ('NaN', 'undefined', 'Infinity')))
    check('fits the screen', ev("document.documentElement.scrollWidth<=innerWidth"))
    r = ev("""(async()=>{const c=await import('/js/core.js'),a=await import('/js/safe.js'),f=await import('/js/finance.js'),d=c.get();return{h:a.safeToSpend(d).items.filter(x=>x.kind.startsWith('Credit')).map(x=>[x.name,Math.round(x.amount)]),o:f.safeToSpend(d)}})()""")
    names = {b['name'] for b in r['o']['bills']}
    check(f'both Safe to Spend views count the same cards {r["h"]}', r['h'] and all(n in names for n, _ in r['h']))
    pg.goto('http://localhost:8123/#/rates'); pg.wait_for_selector('.rcrow'); n = pg.locator('.rcrow').count()
    pg.get_by_role('button', name='Add a Rate').click(); pg.fill('#rt-name', 'Zz bank'); pg.fill('#rt-rate', '4.5'); pg.click('#rt-save'); pg.wait_for_timeout(700)
    check('own rate added', pg.locator('.rcrow').count() == n + 1 and 'Zz bank' in pg.inner_text('body'))
    first = pg.locator('.rcrow').first; name = first.locator('b').first.inner_text(); first.locator('[data-act=rate-edit]').click(); pg.fill('#rt-rate', '9.9'); pg.click('#rt-save'); pg.wait_for_timeout(700)
    check('built-in rate edited', '9.9%' in pg.locator('.rcrow').first.inner_text())
    pg.locator('.rcrow').first.locator('[data-act=rate-edit]').click(); pg.click('#rt-del'); pg.wait_for_timeout(700)
    check('original restored', '9.9%' not in pg.locator('.rcrow').first.inner_text() and pg.locator('.rcrow').count() == n + 1)
    pg.locator('.rcrow', has_text='Zz bank').locator('[data-act=rate-edit]').click(); pg.click('#rt-del'); pg.get_by_role('button', name='Delete', exact=True).last.click(); pg.wait_for_timeout(700)
    check('own rate deleted', pg.locator('.rcrow').count() == n)
    ev("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=d.accounts.find(x=>!x.deleted&&x.cur==='PHP'),food=c.findOrAddCategory(d,'Food & Drinks','Meals','expense');
    [['p1',100,[['Zz egg',1,30],['Zz bun',1,0]]],['p2',170,[['Zz egg',1,30],['Zz bun',2,0]]]].forEach(([id,amt,items],i)=>d.txs.push(c.stamp({id,kind:'expense',cat:food.id,acct:a.id,cur:'PHP',amount:amt,date:`2026-12-0${i+1} 10:00:00`,name:'Zz Shop',items:items.map(([n,q,p])=>({n,q,amt:p}))})))})})()""")
    pg.goto('http://localhost:8123/#/settings'); pg.wait_for_selector('#itempr', state='attached'); ev("document.querySelector('[data-act=open-itemprices]').click()"); pg.wait_for_timeout(900)
    t = pg.inner_text('body')
    check('item prices page: priced line and solved line', 'Zz Shop' in t and 'Zz egg' in t and '30' in t and 'worked out from your totals' in t)
    pg.goto('http://localhost:8123/#/modelguide'); pg.wait_for_timeout(900); g = ev("document.body.textContent")
    a = ev("(async()=>(await import('/js/modeldocs.js')).STAT_AUDIT.map(r=>[r[0],r[1]]))()")
    st = dict(a)
    for k in ('Minimum / Maximum', 'Variance', 'Standard deviation', 'Frequency distribution', 'Exponential Moving Average (EMA)', 'Month-over-Month (MoM)', 'Year-over-Year (YoY)', 'Seasonal decomposition'): check(f'{k} implemented', st.get(k) == 'Fully implemented')
    check('missing ones say not yet', st.get('Geometric and harmonic mean') == 'Not yet implemented' and 'Not yet implemented:' in g)
    check('nothing partial is left', 'Partially implemented' not in st.values() and not errs)
    b.close()
print(errs)
print(f'{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
