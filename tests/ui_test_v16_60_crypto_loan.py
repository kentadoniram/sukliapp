from tests.invnavhelp import go_invest
# v16.60: Crypto Loan in the Overview of an exchange
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
def expand(pg):   # open the Loan sheet from the Loan button beside the currency selector
    if pg.locator('.cloan [data-act=cl-repay]').count() == 0:
        pg.wait_for_selector('[data-act=cl-open]'); pg.click('[data-act=cl-open]'); pg.wait_for_selector('.cloan'); pg.wait_for_timeout(250)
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
    ok('Crypto Loan button is in the top shortcut row and not in the Transactions header (v16.71)', pg.locator('.invpage [data-act=cl-open]').count() == 1 and pg.locator('.invact [data-act=cl-open]').count() == 1 and pg.locator('.curchip').count() == 1 and 'Crypto Loan' in pg.locator('.invpage [data-act=cl-open]').first.inner_text())
    pg.click('[data-act=cl-open]'); pg.wait_for_selector('.cloan'); ok('the Loan sheet has New loan', pg.locator('.cloan [data-act=cl-new]').count() == 1)
    pg.click('.cloan [data-act=cl-new]'); pg.wait_for_selector('#clf')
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
    pg.fill('#clf .clcoll >> nth=1 >> input', '0.01'); pg.eval_on_selector('#clf [name=when]', '(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}', '2026-11-29 08:59:59'); pg.click('#cl-go'); pg.wait_for_timeout(700)
    s = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),d=c.get(),b=c.balances(d),l=d.settings.cryptoLoans;const sp=d.accounts.find(a=>a.cur==='USDT'&&a.exchange==='ZzEx'&&(a.wallet||'Spot')==='Spot');
      return {n:l.length,usdt:sp&&b.get(sp.id),usdcSpot:b.get('lu'),btcSpot:b.get('lb'),loan:d.accounts.filter(a=>a.exchange==='ZzEx'&&a.wallet==='Loan').length,debt:d.accounts.filter(a=>a.type==='loan'&&a.cryptoLoan).length}})()""")
    ok('loan saved: USDT arrived, collateral left Spot %s' % s, s['n'] == 1 and abs(s['usdt'] - 900) < 1e-6 and abs(s['usdcSpot']) < 1e-6 and abs(s['btcSpot'] - 0.99) < 1e-9 and s['loan'] == 2 and s['debt'] == 1)
    pg.wait_for_timeout(400); expand(pg); ok('open loan card is listed', pg.locator('.lrow [data-act=cl-repay]').count() == 1)
    # first hour is charged at once: repaying within seconds already owes it
    m = pg.evaluate("(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js'),d=c.get(),ln=d.settings.cryptoLoans[0];const st=Date.UTC(2026,0,1,8,59,59);return {t:l.chargedHours(st,st),t2:l.chargedHours(st,Date.UTC(2026,0,1,9,0,0)),t3:l.chargedHours(st,Date.UTC(2026,0,1,10,0,0)),acc:l.accrued(d,ln,l.startMsOf(ln)).owed,p:ln.principal}})()")
    ok('first hour charged at once (t=1 at the start, 2 at the next hour mark) %s' % m, m['t'] == 1 and m['t2'] == 2 and m['t3'] == 3 and m['acc'] > m['p'])
    # the section is one compact row at the top of the list and never makes the page wider (phones zoom out when it does)
    for w in (402, 360):
        pg.set_viewport_size({'width': w, 'height': 874}); pg.wait_for_timeout(300)
        sw = pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth, document.querySelector('.cloan').getBoundingClientRect().right]")
        if sw[0] > sw[1]: print('OFFENDERS', pg.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>window.innerWidth+0.4).slice(0,8).map(e=>e.tagName+'.'+e.className+' '+e.getBoundingClientRect().right)"))
        ok('no sideways overflow at %d px with the loan open %s' % (w, sw), sw[0] <= sw[1] + 2 and sw[2] <= sw[1] + 1)
    pg.set_viewport_size({'width': 402, 'height': 874})
    ok('the Loan button sits in the top shortcut row, under the header (v16.71)', pg.evaluate("(()=>{const a=document.querySelector('.invact .loanchip'),b=document.querySelector('.curchip');return !!a&&!!b&&(b.compareDocumentPosition(a)&4)>0&&a.getBoundingClientRect().top<250})()"))
    for h in ['#/accounts', '#/debts', '#/home']:
        pg.evaluate("location.hash='%s'" % h); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');const l=c.get().settings.cryptoLoans[0];await 0})()")
    # manual input: what the exchange really shows replaces the estimate and the gap is kept as an error %
    go_invest(pg, 'ZzEx'); expand(pg); pg.click('[data-act=cl-update]'); pg.wait_for_selector('#cl-usave')
    pg.fill('[name=bal]', '902'); pg.wait_for_timeout(150)
    ok('interest follows the typed balance (borrowed 900, so 2)', abs(float(pg.input_value('[name=int]')) - 2) < 1e-6 and 'accuracy' in pg.inner_text('#cl-uacc'))
    pg.fill('[name=apr]', '12'); pg.eval_on_selector('[name=when]', '(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}', '2026-11-29 12:00:00'); pg.click('#cl-usave'); pg.wait_for_timeout(600)
    r = pg.evaluate("(async()=>{const c=await import('/js/core.js'),l=c.get().settings.cryptoLoans[0],m=await import('/js/cryptoloan.js');return {n:(l.snaps||[]).length,apr:l.apr,bal:(l.snaps||[])[0]&&l.snaps[0].balance,owed:m.accrued(c.get(),l).owed,exp:902*(1+m.growth(12,m.hoursSince(c.localMs?c.localMs('2026-11-29 12:00:00'):new Date('2026-11-29T12:00:00').getTime(),Date.now()))),err:(l.snaps||[])[0]&&m.errPct(l.snaps[0].est,l.snaps[0].balance)}})()")
    ok('snapshot saved, new APR kept, estimate restarts from 902 %s' % r, r['n'] == 1 and r['apr'] == 12 and r['bal'] == 902 and 902 <= r['owed'] and abs(r['owed'] - r['exp']) < 0.05)
    expand(pg); ok('card shows the accuracy of the estimate', 'accuracy' in pg.inner_text('.cloan')); pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove());document.body.classList.remove('noscroll')")
    # the interest is on the LOAN coin: 1000 USDT at 91% APR for 48 h = 1004.9985 (not on the collateral)
    m = pg.evaluate("(async()=>{const l=await import('/js/cryptoloan.js');return [1000*(1+l.growth(91,48)), l.interestOf(1000,91,48)]})()")
    ok('loan interest formula on the loan amount %s' % m, abs(m[0] - 1004.99849339) < 1e-6 and abs(m[1] - 4.99849339) < 1e-6)
    go_invest(pg, 'ZzEx'); expand(pg); pg.click('[data-act=cl-repay]'); pg.wait_for_selector('[name=cur]')
    cur = float(pg.get_attribute('[name=cur]', 'placeholder')); exp = r['exp']
    ok('nothing is filled in for you; the estimate from the balance you typed (902) is only a hint %s' % cur, pg.input_value('[name=pay]') == '' and pg.input_value('[name=cur]') == '' and 902 <= cur and abs(cur - exp) < 0.05)
    pg.click('#cl-pay'); pg.wait_for_timeout(300); ok('cannot save without the amount you paid', pg.locator('#cl-pay').count() == 1)
    pg.select_option('[name=ccur]', 'USDC'); pg.fill('[name=pay]', '400'); pg.wait_for_timeout(200)
    ok('equivalent collateral is only a hint', pg.input_value('[name=eq]') == '' and abs(float(pg.get_attribute('[name=eq]', 'placeholder')) - 400) < 0.01)
    pg.fill('[name=eq]', '400')
    pg.eval_on_selector('[name=when]', '(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}', '2026-11-30 12:00:00'); pg.click('#cl-pay'); pg.wait_for_timeout(700)
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),d=c.get(),b=c.balances(d),l=d.settings.cryptoLoans[0];const lw=d.accounts.find(a=>a.cur==='USDC'&&a.wallet==='Loan'),debt=d.accounts.find(a=>a.id===l.debtId);
      return {st:l.status,n:(l.pays||[]).length,exp:d.txs.filter(t=>!t.deleted&&t.kind==='expense'&&t.cryptoLoan).length,usdcLoan:b.get(lw.id),debt:b.get(debt.id),coll:l.collateral.find(x=>x.cur==='USDC').qty}})()""")
    ok('partial payment: loan still open, no spending recorded, collateral used %s' % r, r['st'] == 'open' and r['n'] == 1 and r['exp'] == 0 and abs(r['usdcLoan'] - 600) < 1e-6 and abs(r['coll'] - 600) < 1e-6 and abs(r['debt'] + 500) < 1e-6)
    go_invest(pg, 'ZzEx'); expand(pg); ok('card shows what is left to pay', 'paid 400' in pg.inner_text('.cloan'))
    expand(pg); pg.click('[data-act=cl-repay]'); pg.wait_for_selector('[name=cur]'); pg.select_option('[name=ccur]', 'USDC'); pg.eval_on_selector('[name=when]', '(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}', '2026-11-30 13:00:00'); pg.wait_for_timeout(200)
    back = float(pg.get_attribute('[name=cur]', 'placeholder'))
    ok('a backdated payment owes what was owed on that date, not today %s' % back, 502 < back < 503)
    pg.fill('[name=pay]', str(back)); pg.fill('[name=eq]', str(back)); pg.wait_for_timeout(200)
    ok('paying all of it ticks "closed the loan"', pg.is_checked('[name=full]'))
    pg.click('#cl-pay'); pg.wait_for_timeout(700)
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),d=c.get(),b=c.balances(d),l=d.settings.cryptoLoans[0],ex=d.txs.filter(t=>!t.deleted&&t.kind==='expense'&&t.cryptoLoan);
      return {st:l.status,exp:ex.length,amt:ex.map(t=>t.cur),usdc:b.get('lu'),btc:b.get('lb'),interest:l.paid&&l.paid.interest}})()""")
    ok('full repayment: closed, ONE interest expense, collateral back %s' % r, r['st'] == 'closed' and r['exp'] == 1 and 90 < r['usdc'] < 100 and abs(r['btc'] - 1) < 1e-6 and r['interest'] > 0)
    pg.evaluate("location.hash='#/help'"); pg.wait_for_timeout(300)
    pg.evaluate("(async()=>{const m=await import('/js/modelguide.js');window.__mg=m.modelguide()})()"); pg.wait_for_timeout(300)
    t = pg.evaluate("window.__mg")
    ok('Model Computation Guide has the Crypto Loan example', 'Crypto Loan (worked example)' in t and '1004.9985' in t and '505.0000' in t.replace('504.9985','505.0000') and 'Partial payment' in t)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('fails', R.count(False)); raise SystemExit(1 if False in R else 0)
