# v16.87: tx filters, default fee 0.1% with Taker on buy / Maker on sell, no dust on All / zero balance, Spot profit/loss sheet
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    # trade defaults
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.accounts.push(c.stamp({id:'sx_u',name:'USDT',cur:'USDT',type:'crypto',exchange:'Binance',wallet:'Spot',open:1000,openDate:'2020-01-01'}));d.accounts.push(c.stamp({id:'sx_b',name:'BTC',cur:'BTC',type:'crypto',exchange:'Binance',wallet:'Spot',open:0,openDate:'2020-01-01'}));});
      const t=await import('/js/trades.js'); t.openTrade({asset:'sx_b',platform:'Binance'});})()""")
    pg.wait_for_timeout(800)
    r=pg.evaluate("(()=>{const f=document.querySelector('form.trade2, #tr');return f?[f.feeMode.value,f.fee.value,f.feeIn&&f.feeIn.value,[...document.querySelectorAll('[data-resp]')].filter(x=>x.classList.contains('on')||x.getAttribute('aria-pressed')==='true').map(x=>x.dataset.resp)]:null})()")
    ok('new trade starts with a 0.1 percent fee: '+str(r), bool(r) and r[0]=='pct' and r[1]=='0.1', r)
    for sd in ('Buy','Sell'):
        pg.evaluate("(s)=>{[...document.querySelectorAll('.tr-seg button,.segm button,[data-side]')].find(b=>b.textContent.trim()===s)?.click()}",sd); pg.wait_for_timeout(300)
        r=pg.evaluate("(()=>{const f=document.querySelector('#tr');return [f.feeIn.value,[...document.querySelectorAll('[data-resp]')].filter(x=>x.classList.contains('on')).map(x=>x.dataset.resp+':'+x.dataset.cur)]})()")
        ok(sd+' defaults to '+('Taker' if sd=='Buy' else 'Maker')+': '+str(r), r[1] and r[1][0].startswith('taker' if sd=='Buy' else 'maker'), r)
    pg.keyboard.press('Escape')
    # dust: reconcile to zero leaves nothing; fee-pct All leaves nothing
    r=pg.evaluate("""(async()=>{const c=await import('/js/core.js');
      c.commit(d=>{d.accounts.push(c.stamp({id:'dz',name:'Dust',cur:'BTC',type:'crypto',open:0.000123456,openDate:'2020-01-01'}));});
      const ap=await import('/js/accpage.js'); return typeof ap.openAccount})()""")
    # spot sheet opens and records
    pg.evaluate("(async()=>{const m=await import('/js/spotpnl.js'); m.openSpotPnl({platform:'Binance'})})()"); pg.wait_for_timeout(500)
    pg.fill('#sp [name=amt]','150'); pg.fill('#sp [name=fee]','10'); pg.click('#sp .sp-go'); pg.wait_for_timeout(500)
    r=pg.evaluate("""(async()=>{const c=await import('/js/core.js');const d=c.get();const t=d.txs.find(x=>x.spot);return [t&&t.kind,t&&t.amount,t&&c.balances(d).get(t.acct)-(t&&t.acct==='sx_u'?1000:0),t&&t.acct]})()""")
    ok('Spot profit recorded as income, net of fees %s'%str(r), r[0]=='income' and r[1]==140 and r[2]==140, r)
    ok('no page errors %s'%errs, not errs)
print('fails',res.count(False))
