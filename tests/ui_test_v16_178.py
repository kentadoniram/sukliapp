# v16.178: a normal transfer between a bank and an exchange coin asks whether it is a P2P buy or sell.
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 393, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block')
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    u, v, bank = pg.evaluate("""(async()=>{const t=await import('/js/tokens.js'),c=await import('/js/core.js');
      const u=t.ensureAsset('Binance','USDT').id,v=t.ensureAsset('Bitget','USDT').id;
      c.commit(d=>{d.settings.rates={...(d.settings.rates||{}),USDT:58};d.accounts.find(a=>a.id===u).open=100;});
      return [u,v,c.get().accounts.find(a=>a.name==='Maribank').id];})()""")
    pick = lambda sel, val: pg.evaluate("([s,v])=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}", [sel, val])
    state = lambda: pg.evaluate("async()=>{const t=(await import('/js/core.js')).get().txs;return [t.length,t[t.length-1]]}")
    def fill(a, z, amt, got=None):
        pg.evaluate("document.getElementById('backupnudge')?.remove()")
        pg.evaluate("async()=>(await import('/js/entry.js')).openEntry({preset:{kind:'transfer'}})"); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(500)
        pick('#f-acct', a); pg.wait_for_timeout(300); pick('#f-to', z); pg.wait_for_timeout(500)
        pg.fill('#f-amount', amt)
        if got:
            if pg.locator('#f-conv').count() and not pg.is_checked('#f-conv'): pg.check('#f-conv')
            pg.fill('#f-toamt', got)
        pg.wait_for_timeout(300); pg.locator('.sheet button[type=submit], .sheet [data-e=save]').first.click(); pg.wait_for_timeout(900)
    ask = lambda: pg.locator('.sheet [data-ans]')
    n = state()[0]
    pg.evaluate("async()=>(await import('/js/entry.js')).openEntry({preset:{kind:'transfer'}})"); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(500)
    pick('#f-acct', bank); pg.wait_for_timeout(300); pick('#f-to', u); pg.wait_for_timeout(500); pg.fill('#f-amount', '580'); pg.wait_for_timeout(700)
    check(f'conversion is on with the known rate ({pg.input_value("#f-toamt") if pg.locator("#f-toamt").count() else None})', pg.locator('#f-conv').count() == 0 and abs(float(pg.input_value('#f-toamt') or 0) - 10) < 0.01)
    pg.locator('.sheet').last.locator('[aria-label=Close]').click(); pg.wait_for_timeout(700)
    fill(bank, u, '600', '10')
    check('asks for a bank to exchange transfer', ask().count() == 2 and state()[0] == n)
    pg.screenshot(path='/tmp/p2pask.png')
    pg.click('.sheet [data-ans=yes]'); pg.wait_for_timeout(900)
    c, t = state()
    check(f'saved as a P2P buy {t.get("trade")}', c == n + 1 and t['trade']['side'] == 'buy' and t['trade']['qty'] == 10 and t['trade']['paidAmt'] == 600)
    fill(u, bank, '5', '300')
    pg.click('.sheet [data-ans=trade]'); pg.wait_for_timeout(900)
    c, t = state()
    check('Convert records the sale, not as P2P', c == n + 2 and t['trade']['side'] == 'sell' and not t.get('notP2p'))
    fill(u, bank, '1', '60')
    pg.locator('.sheet').last.locator('[aria-label=Close]').click(); pg.wait_for_timeout(700)
    check('closing the question saves nothing and keeps the form', state()[0] == n + 2 and pg.locator('#f-amount').count() == 1)
    pg.locator('.sheet button[type=submit], .sheet [data-e=save]').first.click(); pg.wait_for_timeout(700)
    pg.click('.sheet [data-ans=yes]'); pg.wait_for_timeout(900)
    c, t = state()
    check('then it can be saved as a sale', c == n + 3 and t['trade']['side'] == 'sell' and t['trade']['qty'] == 1)
    fill(u, v, '2')
    check('exchange to exchange is not asked', ask().count() == 0 and state()[0] == n + 4)
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
