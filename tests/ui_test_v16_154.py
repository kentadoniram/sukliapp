"""v16.154: mode, skewness, kurtosis, CAGR and autocorrelation, and statistics on budgets, accounts, net worth, investments, analytics and entry lists."""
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
    m = ev("""(async()=>{const s=await import('/js/stats.js'),a=[3,4,5,2,3,4,5,6,4,7],saw=Array.from({length:28},(_,i)=>i%7===0?100:10);return{sk:s.skewness(a),ku:s.kurtosis(a),mo:s.mode(a),none:s.mode([1,2,3]),flat:s.skewness([5,5,5]),g:s.cagr(100,121,2),short:s.cagr(100,121,0.5),zero:s.cagr(0,5,2),ac:s.autocorr(saw,7),few:s.autocorr([1,2,3],1),l1:s.autocorr([1,2,3,4,5,6,7,8],1)}})()""")
    check(f'skew and kurtosis match Excel {m["sk"]:.6f} {m["ku"]:.6f}', abs(m['sk'] - 0.359543) < 1e-6 and abs(m['ku'] + 0.151800) < 1e-5)
    check(f'mode {m["mo"]}', m['mo']['values'] == [4] and m['mo']['count'] == 3 and m['none'] is None and m['flat'] is None)
    check('CAGR: 10% a year, refused under a year or from zero', abs(m['g'] - 0.1) < 1e-9 and m['short'] is None and m['zero'] is None)
    check(f'autocorrelation {m["ac"]:.3f} {m["l1"]:.3f}', m['ac'] > 0.7 and abs(m['l1'] - 0.625) < 1e-9 and m['few'] is None)
    bad = lambda t: any(x in t for x in ('NaN', 'undefined', 'Infinity', '[object'))
    fits = lambda: ev("document.documentElement.scrollWidth<=innerWidth")
    def look(name, sel):
        t = ev("(s)=>[...document.querySelectorAll(s)].map(e=>e.textContent).join(' ')", sel)
        check(f'{name}: drawn, clean, fits', len(t) > 40 and not bad(t) and fits()); return t
    pg.goto('http://localhost:8123/#/cashflow'); pg.wait_for_selector('.cfstrip'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Statistics').first.click(); pg.wait_for_selector('[data-sec=st-shape]')
    check('mode and shape', 'Mode (most common)' in look('st-shape', '[data-sec=st-shape]'))
    check('autocorrelation by month and day', 'Day to Day' in look('st-auto', '[data-sec=st-auto]'))
    check('CAGR says why it cannot be shown yet', 'Needs 24 finished months' in look('st-cagr', '[data-sec=st-cagr]'))
    ev("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=d.accounts.find(x=>!x.deleted&&x.cur==='PHP'),food=c.findOrAddCategory(d,'Food & Drinks','Meals','expense');
    for(let i=0;i<30;i++){const y=2024+Math.floor(i/12),mm=String(i%12+1).padStart(2,'0');d.txs.push(c.stamp({id:'old'+i,kind:'expense',cat:food.id,acct:a.id,cur:'PHP',amount:100+i*10,date:`${y}-${mm}-01 10:00:00`,name:'Zz old',items:[]}))}
    d.budgets.push(c.stamp({id:'bz',cat:food.id,amount:500}));
    const inv=c.stamp({id:'zzinv',name:'Zz coin',type:'crypto',cur:'ZZC',open:2,include:true,exchange:'Zz Exchange'});d.accounts.push(inv);
    d.rates=d.rates||{};d.settings.tickers=d.settings.tickers||{};d.settings.tickers.ZZC={ticker:'ZZC',quote:'USD',price:200,priceDate:'2026-10-01',history:Array.from({length:30},(_,i)=>({date:`${2024+Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}-15`,ts:i,price:100+i*3+(i%3)*5,quote:'USD',src:'you'}))};
    })})()""")
    pg.wait_for_timeout(600); pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(400); pg.goto('http://localhost:8123/#/cashflow'); pg.wait_for_selector('[data-sec=st-cagr]')
    check('CAGR with two years', 'Latest 12 months' in look('cagr', '[data-sec=st-cagr]'))
    pg.goto('http://localhost:8123/#/budget'); pg.wait_for_selector('[data-sec=b-stats]', state='attached')
    check('budget statistics', 'Months over' in look('budget', '[data-sec=b-stats]'))
    pg.goto('http://localhost:8123/#/accounts'); pg.wait_for_selector('[data-sec=acc-stats]', state='attached')
    check('net worth statistics', 'CAGR' in look('net worth', '[data-sec=acc-stats]'))
    acct = ev("(async()=>{const c=await import('/js/core.js');return c.get().accounts.find(x=>!x.deleted&&x.cur==='PHP').id})()")
    ev("(async(i)=>(await import('/js/accpage.js')).openAccountDetail(i))", acct); pg.wait_for_selector(f'[data-sec="as-{acct}"]', state='attached')
    check('account statistics', 'Months up / down' in look('account', f'[data-sec="as-{acct}"]'))
    pg.locator(f'[data-sec="as-{acct}"] .collhead').click(); pg.wait_for_timeout(300)
    check('card opens inside the sheet', pg.locator(f'[data-sec="as-{acct}"] .collbody').is_visible() and fits())
    pg.reload(); pg.wait_for_timeout(700); pg.goto('http://localhost:8123/#/analytics'); pg.wait_for_selector('[data-sec=an-shape]', state='attached')
    pg.locator('[data-act=an-range][data-v=y]').first.click(); pg.wait_for_timeout(600)
    check('analytics spending patterns', 'Median' in look('analytics', '[data-sec=an-shape]'))
    ev("""(async()=>{const c=await import('/js/core.js'),a=await import('/js/analytics.js');a.openTxList('Zz list',c.partsBetween(c.get(),'2024-01-01','2026-12-31').filter(p=>p.t.name==='Zz old'))})()"""); pg.wait_for_selector('[data-sec=txl-stats]', state='attached')
    check('entry list statistics', 'Mode' in look('entry list', '[data-sec=txl-stats]'))
    pg.reload(); pg.wait_for_timeout(700)
    ev("(async()=>(await import('/js/core.js')).get().accounts.length)()")
    t = ev("(async()=>{const c=await import('/js/core.js'),v=await import('/js/statviews.js'),d=document.createElement('div');d.innerHTML=v.priceStats(c.get(),'ZZC');return d.textContent})()")
    check('price statistics: CAGR, returns, autocorrelation', all(x in t for x in ('CAGR of the price', 'Volatility', 'Skewness', 'Do Moves Carry Over')) and not bad(t))
    g = ev("(async()=>(await import('/js/modeldocs.js')).STAT_AUDIT.filter(r=>r[1]==='Fully implemented').map(r=>r[0]).join('|'))()")
    check('guide marks the five as implemented', all(x in g for x in ('Mode', 'Skewness', 'CAGR', 'Autocorrelation')))
    check('no page errors', not errs)
    b.close()
print(errs)
print(f'{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
