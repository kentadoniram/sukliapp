# v16.181: a transfer between your money and a coin, an investment or a property is a buy or sell; MP2 stays a deposit;
# fees and taxes count in cost and gain; the Investments kind filter is a dropdown that takes several.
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
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.settings.mode='advanced';d.settings.rates={...(d.settings.rates||{}),BTC:4000000,JFC:200};
        const mk=(id,name,type,cur,x={})=>d.accounts.push(c.stamp({id,name,type,cur,open:0,include:false,...x}));
        mk('bk','Zz Bank','bank','PHP',{open:9000000,include:true}); mk('cw','Zz Cold BTC','crypto','BTC');
        mk('jf','Zz JFC','invest','JFC',{assetType:'stock',exchange:'ZzBroker'}); mk('mp','Zz MP2','invest','PHP',{invtab:true});
        mk('ld','Zz Land','asset','PHP');});})()""")
    pg.wait_for_timeout(900)
    tx = lambda i: pg.evaluate("async i=>(await import('/js/core.js')).get().txs.filter(t=>!t.deleted&&(t.acct===i||t.toAcct===i)).pop()", i)
    bal = lambda i: pg.evaluate("async i=>{const c=await import('/js/core.js');return c.balances(c.get()).get(i)||0}", i)

    def move(src, dst, amount, got=None, fee=None, answer=None):
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
        pg.evaluate("([a,b])=>import('/js/entry.js').then(m=>m.openEntry({preset:{kind:'transfer',acct:a,toAcct:b}}))", [src, dst]); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(400)
        pg.fill('#f-amount', amount)
        if got: pg.fill('#f-toamt', got)
        if fee:
            pg.locator('.feebox [data-v=fixed]').click(); pg.wait_for_timeout(200); pg.fill('#f-fee', fee)
            pg.evaluate("()=>{const e=document.querySelector('#f-feecat');e.value=[...e.options].find(o=>o.textContent==='Transfer fee').value;e.dispatchEvent(new Event('change',{bubbles:true}))}")
        pg.locator('[data-e=save]').first.click(); pg.wait_for_timeout(700)
        if pg.locator('[data-ans]').count():
            opts = pg.eval_on_selector_all('[data-ans]', 'e=>e.map(x=>x.dataset.ans)')
            pg.locator(f'[data-ans={answer}]').click(); pg.wait_for_timeout(900)
            return opts
        pg.wait_for_timeout(600)
        return []

    o = move('bk', 'cw', '400000', got='0.1', fee='100', answer='trade'); t = tx('cw')
    check(f'bank to a non-custodial wallet asks buy {o}', o == ['no', 'trade'])
    check('saved as a buy with the fee', t['trade']['side'] == 'buy' and t['trade']['qty'] == 0.1 and t['trade']['feeHome'] == 100 and t['name'] == 'Buy 0.1 BTC')
    o = move('bk', 'jf', '20000', got='100', fee='50', answer='trade'); t = tx('jf')
    check(f'shares bought from a bank {o}', t['trade']['side'] == 'buy' and t['trade']['qty'] == 100)
    o = move('jf', 'bk', '40', got='10000', fee='30', answer='trade')
    book = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/tradecalc.js');return m.tradeBook(c.get().txs,c.get().accounts).realized.filter(r=>r.acct==='jf')}")
    check(f'selling shares: gain after both fees {book and round(book[0]["gain"],2)}', len(book) == 1 and abs(book[0]['gain'] - (10000 - 20050 * 0.4 - 30)) < 0.01)
    o = move('bk', 'mp', '5000'); t = tx('mp')
    check(f'MP2 is a deposit: no question {o}', o == [] and t and not t.get('trade'))
    o = move('bk', 'ld', '2000000', fee='50000', answer='trade'); t = tx('ld')
    check(f'land bought: price plus fee {o}', t['trade']['prop'] and t['trade']['side'] == 'buy' and t['name'] == 'Buy Zz Land' and bal('ld') == 2000000)
    # a tax paid later, added from the trade
    pg.evaluate("id=>import('/js/ui.js').then(m=>m.ACT.edit({dataset:{id}}))", t['id']); pg.wait_for_selector('.tradefacts')
    pg.click('[data-addfee]'); pg.wait_for_selector('#tfee'); pg.fill('#tfee [name=amt]', '30000'); pg.click('[data-savefee]'); pg.wait_for_timeout(900)
    pg.evaluate("id=>import('/js/ui.js').then(m=>m.ACT.edit({dataset:{id}}))", t['id']); pg.wait_for_selector('.tradefacts')
    txt = pg.locator('.sheet').last.inner_text()
    check('total cost includes fee and tax', '2,080,000' in txt and 'Other Fees and Taxes' in txt)
    pg.screenshot(path='/tmp/land181.png')
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.txs.push(c.stamp({id:'rv',kind:'income',date:c.nowStamp(),name:'Value update',amount:500000,cur:'PHP',acct:'ld'}))})}"); pg.wait_for_timeout(600)
    perf = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/invest.js');const d=document.createElement('div');d.innerHTML=m.assetPerfHtml(c.get(),c.get().accounts.find(a=>a.id==='ld'));return d.textContent}")
    check(f'appreciation against full cost: {perf[:120]}', '2,080,000' in perf and '2,500,000' in perf and '420,000' in perf)
    o = move('ld', 'bk', '3000000', answer='trade'); t = tx('ld')
    book = pg.evaluate("async()=>{const c=await import('/js/core.js'),m=await import('/js/tradecalc.js');return m.tradeBook(c.get().txs,c.get().accounts).realized.filter(r=>r.acct==='ld')}")
    check(f'selling all of the land {o}', o == ['no', 'part', 'trade'] and abs(bal('ld')) < 1e-6 and t['toAmount'] == 3000000)
    check(f'land gain {book and book[0]["gain"]}', len(book) == 1 and abs(book[0]['gain'] - 920000) < 0.01)
    # editing keeps it a sale
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("id=>import('/js/entry.js').then(m=>m.openEntry({id}))", t['id']); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    pg.locator('[data-e=save]').first.click(); pg.wait_for_timeout(1000)
    t2 = tx('ld')
    check('editing a sale keeps it, without asking', t2['trade']['side'] == 'sell' and abs(bal('ld')) < 1e-6 and t2['toAmount'] == 3000000)
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
