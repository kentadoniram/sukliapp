# v16.182: a coin sent to the bank from Investments asks whether it is a sale; the list filters sit in one compact row.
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
    k, o, bank = pg.evaluate("""(async()=>{const t=await import('/js/tokens.js'),c=await import('/js/core.js');
      const k=t.ensureAsset('KuCoin','USDT').id,o=t.ensureAsset('OKX','USDT').id;
      c.commit(d=>{d.settings.mode='advanced';d.settings.rates={...(d.settings.rates||{}),USDT:64};d.accounts.find(a=>a.id===k).open=500;
        d.txs.push(c.stamp({id:'m1',kind:'transfer',date:c.nowStamp(),name:'KuCoin to OKX',amount:10,cur:'USDT',fx:64,acct:k,toAcct:o,toAmount:10}));});
      return [k,o,c.get().accounts.find(a=>a.name==='Maribank').id];})()""")
    pg.wait_for_timeout(900)
    pg.evaluate("(async()=>{location.hash='#/invest';await new Promise(r=>setTimeout(r,600));(await import('/js/invnav.js')).selectPlatform('KuCoin');})()"); pg.wait_for_timeout(1500)
    n = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.length")
    pg.evaluate("([a,b])=>import('/js/entry.js').then(m=>m.openEntry({preset:{kind:'transfer',acct:a,toAcct:b}}))", [k, bank]); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    pg.fill('#f-amount', '50'); pg.wait_for_timeout(500)
    check('the price box is on, from Investments', pg.locator('#f-conv').count() == 0 and abs(float(pg.input_value('#f-toamt') or 0) - 3200) < 0.01)
    check('no "moves as it is" hint when going to a bank', 'as it is' not in pg.locator('.sheet').last.inner_text())
    pg.locator('[data-e=save]').first.click(); pg.wait_for_timeout(700)
    check('asks whether it is a sale', pg.locator('[data-ans]').count() == 2 and 'sell' in pg.locator('.sheet').last.inner_text())
    pg.locator('[data-ans=yes]').click(); pg.wait_for_timeout(900)
    t = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.slice(-1)[0]")
    check(f'saved as a sale {t.get("trade", {}).get("side")}', t['trade']['side'] == 'sell' and t['trade']['qty'] == 50)
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    card = pg.locator('.invcard .txpicks').first; card.scroll_into_view_if_needed(); pg.wait_for_timeout(400)
    tops = pg.evaluate("[...document.querySelector('.invcard .txpicks').children].map(e=>Math.round(e.getBoundingClientRect().top))")
    check(f'Show and Platform share one row {tops}', len(tops) == 2 and tops[0] == tops[1])
    pg.screenshot(path='/tmp/picks182.png')
    pg.locator('.txfdd summary').first.click(); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/picks182o.png')
    h = pg.evaluate("Math.round(document.querySelector('.txfmenu').getBoundingClientRect().height)")
    check(f'the open list is short ({h}px)', h < 200)
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
