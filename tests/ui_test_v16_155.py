"""v16.155: a trade is quoted against the stablecoin (USDT first) whatever pays for it, and the price, totals, fills and saved trade agree."""
import sys
from playwright.sync_api import sync_playwright
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += bool(c); fail += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, service_workers='block').new_page(); pg.set_default_timeout(9000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_timeout(3000)
    ev = pg.evaluate
    ev("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    ev("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.rates=Object.assign(d.settings.rates||{},{USDT:60,USDG:59.4,USDC:60,BTC:5400000,ETH:180000,PHP:1});
      const A=(id,cur,open)=>d.accounts.push(c.stamp({id,name:`Zz Spot ${cur}`,cur,type:'crypto',wallet:'Spot',open,include:false,archived:false,exchange:'ZzEx',invtab:true}));
      A('ug','USDG',1000);A('ut','USDT',1000);A('bt','BTC',1);A('et','ETH',10);})})()""")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(600)
    val = lambda n: pg.input_value(f'#tr input[name={n}]')
    txt = lambda s: ev("(s)=>(document.querySelector(s)||{}).textContent||''", s)
    def form(asset, cash, side='buy'):
        ev("(async(o)=>{(await import('/js/trades.js')).openTrade(o)})", {'asset': asset, 'cashAcct': cash, 'side': side}); pg.wait_for_selector('#tr'); pg.wait_for_timeout(500)
    def close():
        pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    form('ut', 'ug')
    check(f"USDT bought with USDG is quoted in USDT: {txt('#l-price')}", txt('#l-price') == 'Price (USDT per USDG)')
    check(f"pair reads USDG/USDT: {txt('#pair')}", txt('#pair').startswith('USDG/USDT') and 'buying USDT with USDG' in txt('#pair'))
    check(f"filled price is USDT per USDG: {val('price')}", abs(float(val('price')) - 0.99) < 1e-6)
    pg.fill('#tr input[name=qty]', '99'); pg.wait_for_timeout(250)
    check(f"99 USDT costs 100 USDG: {val('total')}", abs(float(val('total')) - 100) < 1e-6)
    pg.fill('#tr input[name=total]', '200'); pg.fill('#tr input[name=price]', '0.98'); pg.wait_for_timeout(250)
    check(f"200 USDG at 0.98 buys 196 USDT: {val('qty')}", abs(float(val('qty')) - 196) < 1e-6)
    check(f"summary says 1 USDG = 0.98 USDT: {txt('#tr-sum')}", '1 USDG = 0.98 USDT' in txt('#tr-sum'))
    pg.click('#tr [type=submit]'); pg.wait_for_timeout(900)
    t = ev("(async()=>{const c=await import('/js/core.js'),f=await import('/js/tradefacts.js'),d=c.get(),x=d.txs.filter(t=>t.trade&&!t.deleted).pop(),b=c.balances(d);return{id:x.id,n:x.notes,amt:x.amount,to:x.toAmount,p:f.tradeFacts(d,x).priceText,ug:b.get('ug'),ut:b.get('ut')}})()")
    check(f"paid 200 USDG, got 196 USDT less the 0.1% fee, balances follow {t}", t['amt'] == 200 and t['to'] == 196 and t['ug'] == 800 and abs(t['ut'] - (1196 - 0.196)) < 1e-9)
    check(f"saved price reads the same way: {t['p']}", t['p'] == '1 USDG = 0.98 USDT' and t['n'] == 'Price 0.98 USDT per USDG')
    ev("(async(i)=>(await import('/js/trades.js')).openTrade({edit:i}))", t['id']); pg.wait_for_selector('#tr'); pg.wait_for_timeout(600)
    check(f"editing keeps it: {val('price')} {val('qty')} {val('total')}", val('price') == '0.98' and val('qty') == '196' and val('total') == '200'); close()
    form('ug', 'ut')
    check(f"the other way round stays in USDT: {txt('#l-price')} {val('price')}", txt('#l-price') == 'Price (USDT)' and abs(float(val('price')) - 0.99) < 1e-6); close()
    form('ut', 'bt')
    check(f"USDT bought with BTC: {txt('#l-price')} {val('price')}", txt('#l-price') == 'Price (USDT per BTC)' and abs(float(val('price')) - 90000) < 1e-3); close()
    form('et', 'bt')
    check(f"ETH bought with BTC reads 1 BTC = 30 ETH: {txt('#l-price')} {val('price')}", txt('#l-price') == 'Price (ETH per BTC)' and abs(float(val('price')) - 30) < 1e-6); close()
    form('bt', 'ut', 'sell')
    check(f"BTC sold for USDT: {txt('#l-price')}", txt('#l-price') == 'Price (USDT)'); close()
    form('ut', 'ug')
    pg.click('#tr-fillsw'); pg.fill('#tr [data-limit]', '0.8'); pg.fill('#tr [data-fill=q]', '80'); pg.wait_for_timeout(300)
    check(f"fills in the quoted direction: 80 USDT at 0.8 costs 100 USDG: {val('total')} {val('price')}", abs(float(val('total')) - 100) < 1e-6 and abs(float(val('price')) - 0.8) < 1e-9)
    close()
    check(f'no page errors {errs}', not errs)
    b.close()
print(f'{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
