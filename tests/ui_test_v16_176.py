# v16.176: a transfer outside Investments can convert again; in Investments it only moves; P2P uses the From / swap / To boxes.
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
    ids = pg.evaluate("""(async()=>{const t=await import('/js/tokens.js'),c=await import('/js/core.js');
      const u=t.ensureAsset('Binance','USDT').id,n=t.ensureAsset('Bitget','BNB').id;
      c.commit(d=>{d.settings.rates={...(d.settings.rates||{}),USDT:58,BNB:30000};d.accounts.find(a=>a.id===u).open=100;});return [u,n];})()""")
    pg.evaluate("async()=>(await import('/js/entry.js')).openEntry({preset:{kind:'transfer'}})"); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(500)
    pick = lambda sel, v: pg.evaluate("([s,v])=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}", [sel, v])
    pick('#f-acct', ids[0]); pg.wait_for_timeout(300); pick('#f-to', ids[1]); pg.wait_for_timeout(500)
    check('normal view: USDT to BNB is a trade', pg.locator('#f-toamt').count() == 1 and 'use Trade' not in pg.locator('#acctrow').inner_text())
    check('normal view: the rate is shown', pg.locator('#fxline').inner_text() != '')
    pg.locator('.sheet [aria-label=Close]').last.click(); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{location.hash='#/invest';await new Promise(r=>setTimeout(r,900));(await import('/js/invnav.js')).selectPlatform('Binance');})()"); pg.wait_for_timeout(4000)
    nudge = "document.getElementById('backupnudge')?.remove()"
    pg.evaluate(nudge); pg.click('[data-act=add]'); pg.click('.invopts [data-k=transfer]'); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(600)
    check('Investments: same coin only, no rate', 'use Trade' in pg.locator('#acctrow').inner_text() and pg.locator('#f-conv').count() == 0 and pg.locator('#fxline').inner_text() == '')
    pg.locator('.sheet [aria-label=Close]').last.click(); pg.wait_for_timeout(600)
    pg.evaluate(nudge); pg.click('[data-act=add]'); pg.click('.invopts [data-k=p2p]'); pg.wait_for_selector('#p2pf .two.sw'); pg.wait_for_timeout(400)
    boxes = lambda: pg.eval_on_selector_all('#p2p-accts .acctbtn', 'e=>e.map(x=>x.innerText)')
    a = boxes(); check(f'P2P buy: bank then coin {a}', len(a) == 2 and 'Binance' in a[1] and 'Binance' not in a[0])
    pg.click('#p2pf [data-swap]'); pg.wait_for_timeout(300); s = boxes()
    check('swap turns it into a sale', 'Binance' in s[0] and pg.locator('#p2pf [data-side=sell].on').count() == 1 and 'Sell price' in pg.locator('#p2pf').inner_text())
    h = pg.eval_on_selector_all('#p2p-accts .acctbtn', 'e=>e.map(x=>Math.round(x.getBoundingClientRect().height))')
    check(f'both boxes the same height {h}', len(set(h)) == 1)
    pg.click('#p2p-accts [data-pick=bank]'); pg.wait_for_selector('#aclist'); t = pg.locator('#aclist').inner_text()
    check('bank list has banks and no coins', 'Maribank' in t and 'USDT' not in t)
    pg.locator('#aclist .row').filter(has_text='GCash').first.click(); pg.wait_for_timeout(500)
    check('the picked bank is shown', 'GCash' in boxes()[1])
    pg.screenshot(path='/tmp/p2p176.png')
    pg.click('#p2p-accts [data-pick=coin]'); pg.wait_for_selector('#aclist'); t = pg.locator('#aclist').inner_text()
    check('coin list has coins only', 'USDT' in t and 'Maribank' not in t)
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
