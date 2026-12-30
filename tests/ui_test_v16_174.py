# v16.174: from a platform page Transfer starts on that platform; names drop the platform under its heading; Transfer/Move keeps the coin.
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const t=await import('/js/tokens.js'),c=await import('/js/core.js');
      for (const [e,cur] of [['Binance','USDT'],['Binance','BNB'],['Bitget','USDT'],['Bitget','BTC'],['Okx','BTC']]) t.ensureAsset(e,cur);
      c.commit(d=>{d.accounts.find(a=>a.exchange==='Binance'&&a.cur==='USDT').open=100;d.accounts.find(a=>a.exchange==='Binance'&&a.cur==='BNB').open=1;});
      location.hash='#/invest'; await new Promise(r=>setTimeout(r,900)); (await import('/js/invnav.js')).selectPlatform('Binance');})()""")
    pg.wait_for_timeout(1500)
    pg.evaluate("(async()=>{(await import('/js/screens.js'));})()")
    pg.click('[data-act=add]'); pg.wait_for_selector('.invopts')
    check('+ on a platform page is about that platform', 'Binance' in pg.locator('.sheet').last.inner_text() and pg.locator('.sheet select[name=acc]').count() == 0)
    pg.click('.invopts [data-k=transfer]'); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(600)
    sel = lambda i: pg.evaluate("async i=>{const c=await import('/js/core.js');const a=c.get().accounts.find(x=>x.id===document.querySelector(i).value);return a?[a.exchange,a.cur]:null}", i)
    check(f"From is the platform {sel('#f-acct')}", sel('#f-acct') == ['Binance', 'USDT'])
    check(f"To is the same coin elsewhere {sel('#f-to')}", sel('#f-to') == ['Bitget', 'USDT'])
    check('no conversion offered', pg.locator('#f-conv').count() == 0)
    pg.click('[data-e=acctpick][data-which=acct]'); pg.wait_for_selector('#aclist')
    names = pg.eval_on_selector_all('#aclist strong', 'e=>e.map(x=>x.textContent)')
    check('names under a platform heading have no prefix', not any(n.startswith(('Binance.', 'Bitget.')) for n in names))
    pg.fill('#acq', 'BNB'); pg.locator('#aclist .row').filter(has_text='BNB').first.click(); pg.wait_for_timeout(600)
    check('another coin: To is not guessed as a different coin', 'Choose' in pg.locator('#acctrow').inner_text())
    n = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.length")
    pg.fill('#f-amount', '0.5'); pg.locator('.sheet button[type=submit], .sheet [data-e=save]').first.click(); pg.wait_for_timeout(600)
    check('cannot save without a To account', pg.evaluate("async()=>(await import('/js/core.js')).get().txs.length") == n)
    pg.click('[data-e=acctpick][data-which=to]'); pg.wait_for_selector('#aclist')
    txt = pg.locator('#aclist').inner_text()
    check('To list offers platforms without the coin', 'other platforms' in txt.lower() and 'OKX' in txt)
    check('banks can still be chosen', 'Maribank' in txt or 'Maribank' in pg.locator('#aclist').inner_text())
    pg.locator('#aclist [data-more]').filter(has_text='OKX').click(); pg.wait_for_timeout(700)
    check(f"choosing it makes the line {sel('#f-to')}", sel('#f-to') == ['OKX', 'BNB'])
    check('still no conversion', pg.locator('#f-conv').count() == 0)
    check('no page errors', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
