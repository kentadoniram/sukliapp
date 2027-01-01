# v16.183: the buy/sell question is one row of equal buttons with a P2P tooltip; it shows the gain or loss against the average
# purchase price, even after the coin moved to another exchange; a credit card can pay for a buy.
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
    k, o, bank, card = pg.evaluate("""(async()=>{const t=await import('/js/tokens.js'),c=await import('/js/core.js');
      const k=t.ensureAsset('KuCoin','USDT').id,o=t.ensureAsset('OKX','USDT').id;
      c.commit(d=>{d.settings.mode='advanced';d.settings.rates={...(d.settings.rates||{}),USDT:64};
        d.accounts.push(c.stamp({id:'cc',name:'Zz Credit Card',type:'card',cur:'PHP',open:0,include:true}));
        const bank=d.accounts.find(a=>a.name==='Maribank').id;
        d.txs.push(c.stamp({id:'b1',kind:'transfer',date:'2026-12-01 10:00:00',name:'Buy 100 USDT',amount:6000,cur:'PHP',fx:1,acct:bank,toAcct:o,toAmount:100,trade:{side:'buy',asset:o,qty:100,valueHome:6000,paidCur:'PHP',paidAmt:6000,feeHome:0,p2p:true}}));
        d.txs.push(c.stamp({id:'m1',kind:'transfer',date:'2026-12-02 10:00:00',name:'OKX to KuCoin',amount:100,cur:'USDT',fx:64,acct:o,toAcct:k,toAmount:100}));});
      return [k,o,c.get().accounts.find(a=>a.name==='Maribank').id,'cc'];})()""")
    pg.wait_for_timeout(900)
    def start(a, b_, amount, got=None):
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
        pg.evaluate("([a,b])=>import('/js/entry.js').then(m=>m.openEntry({preset:{kind:'transfer',acct:a,toAcct:b}}))", [a, b_]); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
        pg.fill('#f-amount', amount)
        if got: pg.fill('#f-toamt', got)
        pg.wait_for_timeout(400)
    start(k, bank, '50', '3250')
    gn = pg.locator('#f-gain').inner_text()
    check(f'the form shows the gain on a moved coin: {gn}', '60.00' in gn and '65.00' in gn and 'gain' in gn and '250.00' in gn)
    pg.locator('[data-e=save]').first.click(); pg.wait_for_timeout(700)
    sh = pg.locator('.sheet').last
    labels = pg.eval_on_selector_all('[data-ans]', 'e=>e.map(x=>x.textContent.trim())')
    boxes = pg.eval_on_selector_all('[data-ans]', 'e=>e.map(x=>{const r=x.getBoundingClientRect();return [Math.round(r.top),Math.round(r.width),x.scrollWidth<=x.clientWidth]})')
    check(f'choices {labels}', labels == ['Transfer', 'Convert', 'P2P Sell'])
    check(f'one row, same size, no clipping {boxes}', len({x[0] for x in boxes}) == 1 and max(x[1] for x in boxes) - min(x[1] for x in boxes) <= 1 and all(x[2] for x in boxes))
    check('the question shows the estimated gain', 'Estimated gain' in sh.inner_text())
    pg.screenshot(path='/tmp/ask183.png')
    sh.locator('.tipbtn').click(); pg.wait_for_timeout(400)
    check('the tooltip explains P2P', 'another person' in pg.inner_text('body') and 'bank card' in pg.inner_text('body'))
    pg.screenshot(path='/tmp/tip183.png')
    sh.locator('.tipbtn').click(); sh.locator('[data-ans=yes]').click(); pg.wait_for_timeout(900)
    r = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/tradecalc.js');return m.tradeBook(c.get().txs,c.get().accounts).realized.map(r=>Math.round(r.gain*100)/100)}")
    check(f'saved gain {r}', 250 in r)
    start(card, k, '640', '10')
    pg.locator('[data-e=save]').first.click(); pg.wait_for_timeout(700)
    labels = pg.eval_on_selector_all('[data-ans]', 'e=>e.map(x=>x.textContent.trim())')
    check(f'a card can buy {labels}', labels == ['Transfer', 'Card / Convert', 'P2P Buy'])
    pg.locator('[data-ans=trade]').click(); pg.wait_for_timeout(900)
    t = pg.evaluate("async()=>(await import('/js/core.js')).get().txs.slice(-1)[0]")
    check('a card buy is not P2P', t['trade']['side'] == 'buy' and not t['trade'].get('p2p'))
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
