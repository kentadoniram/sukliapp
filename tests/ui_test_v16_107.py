# v16.107: one limit order, ONE entry: the limit price is entered once; each fill needs only its quantity (or amount); add fills later; fees and realized PnL
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.tickers=d.settings.tickers||{};
      d.settings.tickers.USDT={ticker:'USDT',assetType:'crypto',quote:'USD',price:56};d.settings.tickers.BTC={ticker:'BTC',assetType:'crypto',quote:'USDT',price:45000};
      d.accounts.push(c.stamp({id:'q-u',name:'USDT',cur:'USDT',type:'crypto',exchange:'LIM',wallet:'Spot',open:0,include:true,archived:false,invtab:true}));
      d.accounts.push(c.stamp({id:'q-b',name:'BTC',cur:'BTC',type:'crypto',exchange:'LIM',wallet:'Spot',open:0,include:true,archived:false,invtab:true}));
      d.accounts.push(c.stamp({id:'q-u2',name:'USDT',cur:'USDT',type:'crypto',exchange:'CTL',wallet:'Spot',open:0,include:true,archived:false,invtab:true}));
      d.accounts.push(c.stamp({id:'q-b2',name:'BTC',cur:'BTC',type:'crypto',exchange:'CTL',wallet:'Spot',open:0,include:true,archived:false,invtab:true}));
      d.accounts.find(a=>a.id==='q-u').open=300000;d.accounts.find(a=>a.id==='q-u2').open=50000;})}""")
    def trade(asset, cash, side):
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
        pg.evaluate("async([a,c,s])=>{(await import('/js/trades.js')).openTrade({asset:a,cashAcct:c,side:s})}", [asset, cash, side]); pg.wait_for_selector('#tr'); pg.wait_for_timeout(450)
    def fee_in_usdt(): pg.click('#tr [data-resp=taker]'); pg.wait_for_timeout(150)
    def buy_one(asset, cash):
        trade(asset, cash, 'buy'); pg.fill('#tr [name=qty]', '1.2'); pg.fill('#tr [name=price]', '40000'); pg.wait_for_timeout(150); pg.click('.tr-go'); pg.wait_for_timeout(800)
    buy_one('q-b', 'q-u'); buy_one('q-b2', 'q-u2')
    # control: ONE plain sell of 1 BTC at 45,000 with a 10 USDT fee
    trade('q-b2', 'q-u2', 'sell'); pg.fill('#tr [name=qty]', '1'); pg.fill('#tr [name=price]', '45000')
    pg.select_option('#tr [name=feeMode]', 'fixed') if pg.locator('#tr [name=feeMode]').is_visible() else pg.evaluate("()=>{const s=document.querySelector('#tr [name=feeMode]');s.value='fixed';s.dispatchEvent(new Event('change',{bubbles:true}))}")
    fee_in_usdt()
    pg.evaluate("()=>{const f=document.querySelector('#tr [name=fee]');f.value='10';f.dispatchEvent(new Event('input',{bubbles:true}))}"); pg.wait_for_timeout(150)
    fcur = pg.evaluate("document.querySelector('#tr [name=feeIn]').value")
    pg.click('.tr-go'); pg.wait_for_timeout(800)
    # the order: sell 1 BTC, limit 45,000 USDT, first fill 0.555556 BTC
    trade('q-b', 'q-u', 'sell'); fee_in_usdt(); pg.click('#tr-fillsw'); pg.wait_for_timeout(150)
    pg.fill('[data-limit]', '45000'); pg.fill('[data-osize]', '1')
    r0 = pg.locator('.tr-fillrow').nth(0); r0.locator('[data-fill=q]').fill('0.555556'); pg.wait_for_timeout(150)
    ok('the amount follows from the quantity and the limit price (25,000.02)', r0.locator('[data-fill=amt]').input_value() == '25000.02', r0.locator('[data-fill=amt]').input_value())
    ok('there is NO price field on a fill', pg.locator('.tr-fillrow [data-fill=p]').count() == 0)
    r0.locator('[data-fill=fee]').fill('5')
    sm = pg.inner_text('#tr-fillsum')
    ok('summary: 0.555556 filled, 0.444444 still unfilled, open', '0.555556' in sm and '0.444444' in sm and 'Open' in sm, sm)
    pg.click('[data-addfill]'); pg.wait_for_timeout(200)
    r1 = pg.locator('.tr-fillrow').nth(1); r1.locator('[data-fill=amt]').fill('19999.98'); pg.wait_for_timeout(150)
    ok('typing the amount gives the quantity (0.444444)', r1.locator('[data-fill=q]').input_value() == '0.444444', r1.locator('[data-fill=q]').input_value())
    r1.locator('[data-fill=fee]').fill('5'); pg.wait_for_timeout(150)
    sm = pg.inner_text('#tr-fillsum')
    ok('the order is complete: 1 BTC for 45,000 USDT, fees 10, average 45,000', 'Filled' in sm and '45,000' in sm and '10' in sm, sm)
    pg.click('.tr-go'); pg.wait_for_timeout(900)
    t = pg.evaluate("""async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.asset==='q-b'&&x.trade.side==='sell').map(x=>({q:x.trade.qty,pa:x.trade.paidAmt,f:x.trade.fills,o:x.trade.order,fee:x.trade.feeAmt}))}""")
    ok('ONE sell entry with both fills at the same limit price', len(t) == 1 and len(t[0]['f']) == 2 and all(f['p'] == 45000 for f in t[0]['f']) and t[0]['o']['limit'] == 45000, t)
    ok('quantity 1 BTC, executed value 45,000, fees 10', t and abs(t[0]['q'] - 1) < 1e-9 and abs(t[0]['pa'] - 45000) < 1e-6 and abs(t[0]['fee'] - 10) < 1e-9, t)
    pnl = pg.evaluate("""async()=>{const c=await import('/js/core.js'),m=await import('/js/tradecalc.js');const d=c.get();const g=(acct)=>m.tradeBook(d.txs,d.accounts).realized.filter(r=>r.acct===acct).map(r=>({p:r.proceeds,f:r.fee,c:r.cost,g:r.gain}))[0];return [g('q-b'),g('q-b2')]}""")
    a, c0 = pnl
    ok('realized PnL: proceeds and fees of the two fills equal the same sale as ONE trade', abs(a['p'] - c0['p']) < 1e-3 and abs(a['f'] - c0['f']) < 1e-6 and a['f'] > 0, pnl)
    ok('and the gain is proceeds minus cost minus the fees of both fills', abs(a['g'] - (a['p'] - a['c'] - a['f'])) < 1e-3, pnl)
    # an order that is only partly filled stays open; add the rest later in the same entry
    trade('q-b', 'q-u', 'buy'); pg.click('#tr-fillsw'); pg.fill('[data-limit]', '44000'); pg.fill('[data-osize]', '2')
    pg.locator('.tr-fillrow').nth(0).locator('[data-fill=q]').fill('0.5'); pg.wait_for_timeout(150); pg.click('.tr-go'); pg.wait_for_timeout(900)
    tid = pg.evaluate("""async()=>{const c=await import('/js/core.js');const x=c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.fills&&x.trade.side==='buy').pop();return x&&x.id}""")
    st = pg.evaluate("async(id)=>{const c=await import('/js/core.js');const x=c.get().txs.find(x=>x.id===id);return [x.trade.order.status,x.trade.qty]}", tid)
    ok('a partly filled order is saved as open', st == ['open', 0.5], st)
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async(id)=>{(await import('/js/trades.js')).openTrade({edit:id,addFill:true})}", tid); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    ok('editing shows the limit price and a new empty row', pg.input_value('[data-limit]') == '44000' and pg.locator('.tr-fillrow').count() == 2)
    pg.locator('.tr-fillrow').nth(1).locator('[data-fill=q]').fill('1.5'); pg.wait_for_timeout(150); pg.click('.tr-go'); pg.wait_for_timeout(900)
    t = pg.evaluate("async()=>{const c=await import('/js/core.js');return c.get().txs.filter(x=>!x.deleted&&x.trade&&x.trade.fills&&x.trade.side==='buy').map(x=>[x.trade.qty,x.trade.fills.length,x.trade.order.status,x.trade.paidAmt])}")
    ok('the later fill joined the SAME entry: 2 BTC, 2 fills, filled, 88,000', t == [[2, 2, 'filled', 88000]], t)
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
