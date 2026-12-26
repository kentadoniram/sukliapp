# v16.156: people who owe nothing wait behind "Show more"; United Stables (U) has its own icon
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{
      for(const a of d.accounts) if(a.type==='owed') a.deleted=true;
      const add=(id,name,open,cur='PHP')=>d.accounts.push(c.stamp({id,name,cur,type:'owed',open,include:true,archived:false}));
      add('o1','Zed Owing',500); add('o2','Zed Cleared',0); add('o3','Zed Both',300); add('o4','Zed Both',0,'JPY');});}""")
    pg.evaluate("location.hash='#/owed'"); pg.wait_for_selector('.owedpage details.needmore')
    d = pg.locator('.owedpage details.needmore')
    ok('zero balances are folded by default', d.get_attribute('open') is None and not pg.get_by_text('Zed Cleared').is_visible())
    ok('the summary counts every zero balance', d.locator('summary').inner_text() == 'Show 2 with nothing owed', d.locator('summary').inner_text())
    ok('people who still owe stay in view', pg.locator('.debtrow').filter(has_text='Zed Owing').first.is_visible())
    d.locator('summary').click()
    ok('Show more reveals them, including the cleared currency of someone who still owes', pg.get_by_text('Zed Cleared').is_visible() and 'Zed Both · JPY' in d.inner_text())
    pg.evaluate("location.hash='#/accounts'"); pg.wait_for_selector('select[data-aview=group]', state='attached'); pg.wait_for_timeout(500)
    for grp in ('class', 'type', 'cur'):
        pg.evaluate("g=>{const s=document.querySelector('select[data-aview=group]');s.value=g;s.dispatchEvent(new Event('change',{bubbles:true}))}", grp); pg.wait_for_timeout(500)
        vis = pg.evaluate("[...document.querySelectorAll('#view .row.acct')].filter(e=>e.checkVisibility()).map(e=>e.querySelector('strong').textContent)")
        ok('Accounts grouped by %s hides the zero ones' % grp, 'Zed Cleared' not in vis and pg.locator('#view .needmore summary', has_text='nothing owed').count() >= 1, vis[:8])
    h = pg.evaluate("(async()=>{const m=await import('/js/curpicker.js');return [m.coinIcon('U'),m.coinIcon('USDT'),m.coinIcon('BGB')]})()")
    ok('U has its logo file (v16.157); other coins are unchanged', 'vendor/coins/u.svg' in h[0] and 'usdt.svg' in h[1] and '<img' not in h[2], h)
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
