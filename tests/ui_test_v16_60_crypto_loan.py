from tests.invnavhelp import go_invest
# v16.60: Crypto Loan in the Overview of an exchange
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block'); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached')
    pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.invOpen='overview';d.settings.rates=Object.assign(d.settings.rates||{},{BTC:15000000,USDT:150,USDC:150});
      const A=(id,name,cur,open,ex)=>d.accounts.push(c.stamp({id,name,cur,type:'crypto',open,include:false,archived:false,exchange:ex,wallet:'Spot',invtab:true}));
      A('lb','ZzEx Spot BTC','BTC',1,'ZzEx');A('lu','ZzEx Spot USDC','USDC',1000,'ZzEx');A('ob','Other BTC','BTC',5,'OtherEx');})})()""")
    # pure maths
    m = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js');const H=3600e3,s=Date.UTC(2026,0,1,8,59,59);
      return {t0:l.hoursSince(s,s),t1:l.hoursSince(s,Date.UTC(2026,0,1,9,0,0)),t2:l.hoursSince(s,Date.UTC(2026,0,1,10,0,0)),i:l.interestOf(2,10,24),exp:2*(Math.pow(1+0.10/8760,24)-1),ltv:l.ltvPct(80,100)}})()""")
    ok('0 h at the start, 1 h at the next hour mark (08:59:59 to 09:00), 2 h at 10:00 %s' % m, m['t0'] == 0 and m['t1'] == 1 and m['t2'] == 2)
    ok('interest = collateral x ((1 + APR/(365x24))^t - 1)', abs(m['i'] - m['exp']) < 1e-15 and m['ltv'] == 80)
    go_invest(pg, 'ZzEx'); pg.wait_for_timeout(600)
    ok('Crypto Loan section is in the Overview', pg.locator('.cloan').count() == 1 and pg.locator('[data-act=cl-new]').count() == 1)
    pg.click('[data-act=cl-new]'); pg.wait_for_selector('#clf')
    cols = pg.locator('#clf .clcoll select option').all_inner_texts()
    ok('collateral list holds only this platform\'s Spot coins %s' % cols, any('BTC' in x for x in cols) and any('USDC' in x for x in cols) and len(cols) <= 2)
    pg.fill('#clf [name=apr]', '10'); pg.fill('#clf [name=amt]', '1000'); pg.fill('#clf .clcoll input', '1000')
    pg.select_option('#clf [name=lcur]', 'USDT'); pg.wait_for_timeout(200)
    pg.select_option('#clf .clcoll select', 'USDC'); pg.fill('#clf .clcoll input', '1000'); pg.wait_for_timeout(200)
    ok('LTV 100% is shown red (warning above 80%)', pg.locator('#cl-ltv .ltvchip.bad').count() == 1 and pg.locator('#cl-warn:visible').count() == 1)
    pg.fill('#clf [name=amt]', '700'); pg.wait_for_timeout(200)
    ok('LTV 70% is not red', pg.locator('#cl-ltv .ltvchip').count() == 1 and pg.locator('#cl-ltv .ltvchip.bad').count() == 0)
    pg.fill('#clf [name=amt]', '1600'); pg.click('#cl-go'); pg.wait_for_timeout(400)
    ok('above 150% cannot be recorded', pg.locator('#clf').count() == 1)
    pg.fill('#clf [name=amt]', '900'); pg.click('#cl-add'); pg.wait_for_timeout(200)
    ok('a second collateral row was added', pg.locator('#clf .clcoll').count() == 2)
    pg.fill('#clf .clcoll >> nth=1 >> input', '0.01'); pg.fill('#clf [name=when]', '2026-11-29 08:59:59'); pg.click('#cl-go'); pg.wait_for_timeout(700)
    s = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),d=c.get(),b=c.balances(d),l=d.settings.cryptoLoans;const sp=d.accounts.find(a=>a.cur==='USDT'&&a.exchange==='ZzEx'&&(a.wallet||'Spot')==='Spot');
      return {n:l.length,usdt:sp&&b.get(sp.id),usdcSpot:b.get('lu'),btcSpot:b.get('lb'),loan:d.accounts.filter(a=>a.exchange==='ZzEx'&&a.wallet==='Loan').length,debt:d.accounts.filter(a=>a.type==='loan'&&a.cryptoLoan).length}})()""")
    ok('loan saved: USDT arrived, collateral left Spot %s' % s, s['n'] == 1 and abs(s['usdt'] - 900) < 1e-6 and abs(s['usdcSpot']) < 1e-6 and abs(s['btcSpot'] - 0.99) < 1e-9 and s['loan'] == 2 and s['debt'] == 1)
    pg.wait_for_timeout(400); ok('open loan card is listed', pg.locator('.clrow [data-act=cl-repay]').count() == 1)
    for h in ['#/accounts', '#/debts', '#/home']:
        pg.evaluate("location.hash='%s'" % h); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');const l=c.get().settings.cryptoLoans[0];await 0})()")
    go_invest(pg, 'ZzEx'); pg.click('[data-act=cl-repay]'); pg.wait_for_selector('[name=cur]')
    cur = float(pg.input_value('[name=cur]')); lo = float(pg.input_value('[name=lo]'))
    ok('Current Loan is more than the borrowed part (interest) %s %s' % (cur, lo), lo == 900 and cur > 900)
    pg.fill('[name=when]', '2026-11-30 12:00:00')
    pg.evaluate("document.querySelector('[data-act=cl-pay], #cl-pay').click()"); pg.wait_for_timeout(700)
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),d=c.get(),b=c.balances(d);return {st:d.settings.cryptoLoans[0].status,usdc:b.get('lu'),btc:b.get('lb'),exp:d.txs.filter(t=>!t.deleted&&t.kind==='expense'&&t.cryptoLoan).length}})()""")
    ok('repaid: loan closed, collateral back in Spot minus its own-coin interest %s' % r, r['st'] == 'closed' and 999 < r['usdc'] < 1000 and 0.99 < r['btc'] < 1)
    ok('interest saved as expense in the collateral coin %s' % r, r['exp'] >= 1)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('fails', R.count(False)); raise SystemExit(1 if False in R else 0)
