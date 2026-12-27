"""v16.150: Transactions can hide interest and crypto earned (off by default); Cash Flow leads with numbers, findings, a money bridge and a trend."""
import sys
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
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
    pg.goto('http://localhost:8123/#/ledger'); pkhelp.filters(pg); pg.wait_for_selector('#lf-earn')
    text = lambda: pg.inner_text('#ledger-list')
    check('unchecked by default, interest listed', not pg.is_checked('#lf-earn') and 'Zz interest' in text())
    pg.check('#lf-earn'); pg.wait_for_timeout(400)
    check('checked: interest hidden, other entries stay', 'Zz interest' not in text() and 'Payday' in text() and 'Zz feast' in text())
    pg.reload(); pkhelp.filters(pg); pg.wait_for_selector('#lf-earn')
    check('the choice is remembered', pg.is_checked('#lf-earn') and 'Zz interest' not in text())
    pg.uncheck('#lf-earn'); pg.wait_for_timeout(400)
    check('unchecking brings it back', 'Zz interest' in text())
    pg.goto('http://localhost:8123/#/cashflow'); pg.wait_for_selector('.cfstrip'); pg.wait_for_timeout(600)
    labels = pg.locator('.cftile > span').all_inner_texts()
    check(f'four headline numbers {labels}', labels == ['Money in', 'Money out', 'Net (kept)', 'Savings rate'])
    num = lambda s: float(''.join(ch for ch in s if ch.isdigit()) or 0) * (-1 if '−' in s or s.startswith('-') else 1)
    for mode in ('month', 'quarter', 'year'):
        pg.click(f'[data-act=cf-mode][data-v={mode}]'); pg.wait_for_timeout(700)
        v = [num(x) for x in pg.locator('.cftile b').all_inner_texts()]
        check(f'{mode}: net is in minus out', abs(v[0] - v[1] - v[2]) <= 1)
        rows = pg.locator('[data-sec=c-bridge] .bridge li')
        amounts = [num(x) for x in pg.locator('[data-sec=c-bridge] .brv').all_inner_texts()]
        kept = amounts[-1] if 'Kept' in rows.last.inner_text() else -amounts[-1]
        check(f'{mode}: the bridge adds up', abs(amounts[0] - sum(abs(x) for x in amounts[1:-1]) - kept) <= len(amounts))
        check(f'{mode}: findings and trend drawn', pg.locator('[data-sec=c-find] li').count() >= 1 and pg.locator('svg.cftrend .run').count() == 1)
        check(f'{mode}: nothing runs off the screen', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    pg.click('[data-act=cf-mode][data-v=month]'); pg.wait_for_timeout(600)
    pg.locator('button.cftile').first.click(); pg.wait_for_timeout(600)
    check('a headline opens what is in it', 'Cash inflow' in pg.locator('.sheet h2').first.inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    pg.locator('[data-sec=c-out] button.brrow').first.click(); pg.wait_for_timeout(600)
    check('a group opens its detail', pg.locator('.sheet').count() == 1)
    check(f'no page errors {errs}', not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
