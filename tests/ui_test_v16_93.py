# v16.93: formulas checked against independently worked values, no NaN/undefined on any screen, market value graph range buttons, merchant "add branch"
import sys, re
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
near=lambda a,b,e=1e-6: abs(a-b)<=e
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':900},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:160]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    r=pg.evaluate("""(async()=>{const I=await import('/js/interest.js'),L=await import('/js/loancalc.js'),D=await import('/js/debtplan.js');
      return {loan:L.loanCalc({principal:100000,rate:12,months:12}),ear:[I.earFromNominal(12,'monthly'),I.earFromNominal(12,'daily'),I.earFromNominal(12,'quarterly'),I.earFromNominal(12,'yearly')],nom:I.nominalFromEar(12.682503013196977,'monthly'),
      ci:[I.compInterest(1000,12,'monthly',12),I.compInterest(1000,12,'daily',6)],addon:I.addonInterest(1000,10,6),sim:D.simulate([{id:'a',name:'A',owed:1000,rate:12,min:50}],100)}})()""")
    ok('loan: 100,000 at 12% over 12 months pays 8,884.88 a month, 6,618.55 interest', near(r['loan']['monthly'],8884.87886783,1e-5) and near(r['loan']['interest'],6618.5464140,1e-4), r['loan'])
    ok('interest: 12% compounded monthly / daily / quarterly / yearly gives 12.6825 / 12.7475 / 12.5509 / 12.0', all(near(a,e,1e-4) for a,e in zip(r['ear'],[12.682503,12.747462,12.550881,12.0])), r['ear'])
    ok('interest: converting back and forth returns the same rate, and 1000 earns 126.83 in a year / 61.83 in 6 months of daily', near(r['nom'],12,1e-9) and near(r['ci'][0],126.825030,1e-5) and near(r['ci'][1],61.826076,1e-5), r)
    ok('add-on interest 10% on 1000 for 6 months is 50', near(r['addon'],50))
    ok('debt plan: 1000 at 12% a year paying 100 a month is clear in 11 months, 55.77 interest', r['sim']['months']==11 and near(r['sim']['interest'],55.7699,1e-3), r['sim'])
    routes=['home','ledger','review','accounts','reports','settings','calendar','budget','cashflow','categories','accountset','outlook','bin','analytics','invest','debts','owed','reimburse','savings','spend','trips','styleguide','modelguide','modelslab','rates']
    bad=[]
    for rt in routes:
        pg.evaluate("location.hash='#/%s'"%rt); pg.wait_for_timeout(400)
        t=pg.evaluate("document.body.innerText")
        for m in re.finditer(r"\bNaN\b|\bundefined\b|\bInfinity\b|\[object",t): bad.append((rt,t[max(0,m.start()-30):m.end()+15].replace('\n',' ')))
    ok('no screen shows NaN, undefined or Infinity (%d screens)'%len(routes), not bad, bad[:3])
    # market value graph
    pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(800)
    pg.evaluate("document.querySelector('.inv-card [data-act=inv-graph]').click()"); pg.wait_for_timeout(700)
    ok('graph range buttons are the standard segmented control, with the chosen range filled', pg.locator('.sheet .ivseg.segm .segi').count()==4 and pg.locator('.sheet .ivseg .segi.on').count()==1 and pg.evaluate("getComputedStyle(document.querySelector('.sheet .ivseg .segi.on')).backgroundColor")!='rgba(0, 0, 0, 0)')
    pg.click('.sheet .ivseg [data-rg="3M"]'); pg.wait_for_timeout(300)
    ok('choosing 3M selects it', pg.evaluate("document.querySelector('.sheet .ivseg .segi.on').innerText.trim()")=='3M')
    # merchant add branch no longer fails
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    src=pg.evaluate("fetch('/js/merchantset.js').then(r=>r.text())")
    ok('merchant settings imports promptDialog (Add branch used to throw)', re.search(r"import \{[^}]*promptDialog[^}]*\} from './ui.js'",src) is not None)
    ok('no page errors', not errs, errs)
    b.close()
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
