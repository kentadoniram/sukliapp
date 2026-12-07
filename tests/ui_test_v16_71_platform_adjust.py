import sys; sys.path.insert(0, 'tests')
from tests.invnavhelp import go_invest
from pkhelp import open_menu
# v16.71: platform top shortcut row, Crypto Loan Add Collateral / Additional Loan with date-time re-basing, BGB as crypto, fee row alignment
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
      A('lu','ZzEx Spot USDC','USDC',1000,'ZzEx');A('lb','ZzEx Spot BGB','BGB',50,'ZzEx');A('lq','ZzEx Spot ZQX','ZQX',5,'ZzEx');})})()""")
    # ---- engine: borrow more re-bases interest at the chosen time
    r = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js');const H=36e5,now=Date.now();
      const st=c.nowStamp(new Date(now-72*H)),ad=c.nowStamp(new Date(now-24*H));
      const s=l.startLoan({platform:'ZzEx',loanCur:'USDT',apr:36.5,amount:100,collateral:[{cur:'USDC',qty:200}],when:st});
      const a=l.adjustLoan(s.id,{kind:'borrow',amount:50,when:ad});
      let d=c.get(),ln=d.settings.cryptoLoans[0];const ms=ln.adjs[0].atMs;
      const owedAdj=100*(1+l.growth(36.5,l.chargedHours(l.startMsOf(ln),ms)));
      const exp=(owedAdj+50)*(1+l.growth(36.5,l.hoursSince(ms,now)));
      const back=l.adjustLoan(s.id,{kind:'borrow',amount:1,when:c.nowStamp(new Date(now-48*H))});
      const up=l.adjustLoan(s.id,{kind:'coll+',cur:'USDC',qty:100,when:c.nowStamp(new Date(now-10*H))});
      const dn=l.adjustLoan(s.id,{kind:'coll-',cur:'USDC',qty:50,when:c.nowStamp(new Date(now-5*H))});
      const big=l.adjustLoan(s.id,{kind:'coll-',cur:'USDC',qty:9999,when:c.nowStamp(new Date(now-2*H))});
      d=c.get();ln=d.settings.cryptoLoans[0];const b=c.balances(d);
      return {a:a.ok,owedAdj:ln.adjs[0].owedBefore,after:ln.adjs[0].after,p:ln.principal,owed:l.accrued(d,ln,now).owed,exp,back:back.ok,up:up.ok,dn:dn.ok,big:big.ok,coll:ln.collateral[0].qty,n:ln.adjs.length,
        debtTx:d.txs.filter(t=>!t.deleted&&t.cryptoLoan===s.id&&t.acct===ln.debtId).length,spot:b.get('lu')}})()""")
    ok('borrow more: balance re-based at the chosen time, interest on the new amount %s' % r, r['a'] and abs(r['owedAdj'] - r['after'] + 50) < 1e-4 and r['p'] == 150 and abs(r['owed'] - r['exp']) < 1e-3)
    ok('backdated change refused; collateral added then taken back; too much refused %s' % r, not r['back'] and r['up'] and r['dn'] and not r['big'] and abs(r['coll'] - 250) < 1e-9 and r['n'] == 3)
    ok('ledger: two borrow transfers from the debt, collateral moved with Spot %s' % r, r['debtTx'] == 2 and abs(r['spot'] - (1000 - 250)) < 1e-9)
    # ---- UI: card button, sheet
    go_invest(pg, 'ZzEx'); pg.wait_for_timeout(600)
    tr = pg.evaluate("[...document.querySelectorAll('.platpage > .invact > button')].map(b=>b.textContent.replace(/[‹\\s]+/g,' ').trim())")
    ok('platform top row: Home, Record activity, Crypto Loan, Add asset, Recent transactions (Update price moved to the header, v16.90) %s' % tr, len(tr) == 5 and tr[2].startswith('Crypto Loan') and tr[:2] + tr[3:] == ['Home', 'Record activity', 'Add asset', 'Recent transactions'])
    ok('no Crypto Loan button in the Transactions header or page header', pg.locator('#plattx [data-act=cl-open]').count() == 0 and pg.locator('.invpage [data-act=cl-open]').count() == 1)
    pg.evaluate("window.scrollTo(0,0)"); pg.click('.platpage > .invact [data-act=plat-tx]'); pg.wait_for_timeout(600)
    ok('Recent transactions opens the card right away, no scrolling', pg.locator('.sheet').last.inner_text().startswith('Recent transactions') and pg.evaluate("scrollY")<50)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("window.scrollTo(0,0)"); pg.click('.platpage > .invact [data-act=cl-open]'); pg.wait_for_selector('.cloan [data-act=cl-adjust]')
    row = pg.evaluate("[...document.querySelectorAll('.cloan .lrow [data-act]')].map(b=>b.textContent.trim())")
    ok('Add Collateral / Additional Loan sits beside Update and Repay %s' % row, row[:3] == ['Update', 'Add Collateral / Additional Loan', 'Repay'])
    pg.click('.cloan [data-act=cl-adjust]'); pg.wait_for_selector('[name=aamt]')
    pg.click('[data-kind=borrow]'); pg.fill('[name=aamt]', '10'); pg.wait_for_timeout(200)
    ok('When uses the standard date and time picker, not a text box', pg.locator('.clf .whenbtn').count() == 1 and pg.locator('.clf input[name=when][type=hidden]').count() == 1 and pg.locator('.clf input[name=when][type=text]').count() == 0)
    pg.click('.clf .whenbtn'); pg.wait_for_selector('.dpday'); ok('the picker opens with the days and time', pg.locator('.dpday').count() > 27); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if not pg.locator('[name=aamt]').count(): raise SystemExit('sheet closed')
    ok('sheet previews owed at that time and LTV with an editable date-time', 'after borrowing' in pg.locator('#cl-asum').inner_text() and pg.locator('.ltvchip').count() >= 1 and pg.input_value('[name=when]') != '')
    pg.click('#cl-asave'); pg.wait_for_timeout(500)
    ok('saved from the sheet', pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().settings.cryptoLoans[0].adjs.length})()") == 4)
    # ---- BGB / unknown crypto accounts are crypto, never fiat
    r = pg.evaluate("""(async()=>{const m=await import('/js/curpicker.js');return {bgb:m.isCoin('BGB'),zqx:m.isCoin('ZQX'),jpy:m.isCoin('JPY'),php:m.isCoin('PHP'),html:m.curFilter(['PHP','BGB','ZQX','USDT','JPY']).replace(/\\s+/g,' ')}})()""")
    ok('BGB and an unlisted crypto account are crypto; JPY and PHP are fiat %s' % r['html'][:200], r['bgb'] and r['zqx'] and not r['jpy'] and not r['php'] and r['html'].index('Fiat') < r['html'].index('BGB') and r['html'].index('label="Crypto"') < r['html'].index('value="BGB"') and r['html'].index('value="JPY"') < r['html'].index('label="Crypto"'))
    # ---- fee row alignment
    for W in (320, 402):
        pg.set_viewport_size({'width': W, 'height': 800}); pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(500)
        pg.click('[data-act=add]'); pg.wait_for_timeout(700); pg.click('.scrim [data-v=transfer]'); pg.wait_for_timeout(600); pg.click('.feebox [data-v=pct]'); pg.wait_for_timeout(300)
        q = pg.evaluate("""()=>{const i=document.querySelector('.feedet > label.field input').getBoundingClientRect(),g=document.querySelector('.feedet > div.field .segm').getBoundingClientRect();return {dt:Math.abs(i.top-g.top),db:Math.abs(i.bottom-g.bottom)}}""")
        ok('%dpx: Fee input and Fee Responsibility switch are level %s' % (W, q), q['dt'] <= 1 and q['db'] <= 1)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # ---- trade: a percentage fee shows what it comes to
    pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(500)
    open_menu(pg, 'trade'); pg.wait_for_timeout(600)
    if pg.locator('#tr').count():
        pg.fill('#tr [name=qty]', '10'); pg.fill('#tr [name=total]', '3000'); pg.dispatch_event('#tr [name=total]', 'input'); pg.click('#tr [data-fm=pct]'); pg.fill('#tr [name=fee]', '0.1'); pg.wait_for_timeout(300)
        ft = pg.inner_text('#feecalc') if pg.locator('#feecalc:not([hidden])').count() else ''
        ok('percentage fee shows its amount %s' % ft, '0.1% of' in ft and '=' in ft)
        pg.click('#tr [data-fm=fixed]'); pg.wait_for_timeout(200); ok('fixed fee hides the calculation', pg.locator('#feecalc:not([hidden])').count() == 0)
    else: ok('trade sheet opened', False)
    ok('no page errors %s' % errs, not errs)
    b.close()
raise SystemExit(0 if all(R) else 1)
