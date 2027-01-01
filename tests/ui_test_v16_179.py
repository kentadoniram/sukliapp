# v16.179: transaction rows put the amount beside the name; investment rows show only name, date and amount, with a Loan filter.
from playwright.sync_api import sync_playwright
import sys; sys.path.insert(0, 'tests')
from invnavhelp import go_invest

fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 402, 'height': 874}, device_scale_factor=2, service_workers='block')
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.rates={...(d.settings.rates||{}),USDT:58,BTC:4000000};
      const A=(id,name,cur,open,wallet)=>d.accounts.push(c.stamp({id,name,cur,type:'crypto',open,include:false,archived:false,exchange:'ZzEx',wallet,invtab:true}));
      A('zs','ZzEx Spot USDT','USDT',5000,'Spot');A('ze','ZzEx Earn USDT','USDT',0,'Earn');A('zl','ZzEx Loan BTC','BTC',0.1,'Loan');
      const T=(id,date,name,acct,toAcct,amount,cur,extra)=>d.txs.push(c.stamp({id,kind:'transfer',date,name,acct,toAcct,amount,cur,toAmount:amount,cat:'',fx:58,...extra}));
      T('t1','2026-12-20 06:34:00','Spot to Earn','zs','ze',100,'USDT');
      T('t2','2026-12-21 07:00:00','Collateral in','zs','zl',50,'USDT');});})()""")
    pg.evaluate("document.getElementById('backupnudge')?.remove()")
    pg.evaluate("location.hash='#/entries'"); pg.wait_for_selector('.row.txrow', timeout=8000); pg.wait_for_timeout(600)
    pos = pg.evaluate("""()=>{const r=[...document.querySelectorAll('.row.txrow:not(.selrow)')].find(x=>x.offsetParent&&x.querySelector('.ramt small'))||[...document.querySelectorAll('.row.txrow')].find(x=>x.offsetParent);
      const y=(s)=>{const e=r.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return [b.top,b.bottom]};return {t:y('.rmain strong'),d:y('.rmain > strong + small'),a:y('.ramt > b'),c:y('.ramt > small')}}""")
    mid = lambda r: (r[0] + r[1]) / 2
    check(f'amount is on the name line {pos}', abs(mid(pos['a']) - mid(pos['t'])) < 4)
    if pos['c']: check('what it is worth is on the detail line', abs(mid(pos['c']) - mid(pos['d'])) < 4)
    pg.screenshot(path='/tmp/rows179.png')
    go_invest(pg, 'ZzEx'); pg.wait_for_selector('.invtx .row', timeout=8000); pg.wait_for_timeout(500)
    lines = pg.evaluate("[...document.querySelectorAll('.invtx .row .rmain > strong + small')].map(e=>e.textContent)")
    check(f'investment rows show the date and time only {lines}', len(lines) == 2 and lines[1].endswith('06:34') and 'Transfer' not in lines[1] and '→' not in lines[1])
    pg.locator('.invtx').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/inv179.png')
    pg.locator('.txfdd summary').first.click(); pg.wait_for_timeout(300)
    tab = pg.locator('.txfdd [data-txf=loan]')
    check('there is a Loan filter counting collateral moves', tab.count() == 1 and tab.locator('xpath=..').locator('small').inner_text() == '1')
    tab.check(); pg.wait_for_timeout(500)
    names = pg.locator('.invtx .row .tt').all_inner_texts()
    check(f'Loan shows only loan entries {names}', names == ['Collateral in'])
    pg.locator('.invtx .row').first.click(); pg.wait_for_timeout(600)
    check('tapping shows the rest', 'ZzEx Loan BTC' in pg.locator('.sheet').last.inner_text())
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
