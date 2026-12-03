from tests.invnavhelp import go_invest
# v16.66: fixed-term Crypto Loan, automatic finish, finished notification, editable final values, user-initiated liquidation with penalty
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
      A('lu','ZzEx Spot USDC','USDC',1000,'ZzEx');A('lb','ZzEx Spot BTC','BTC',1,'ZzEx');})})()""")
    m = pg.evaluate("(async()=>{const l=await import('/js/cryptoloan.js');return {g:l.fixedGrowth(36.5,3),e:Math.pow(1.001,3)-1,td:l.termDays({term:{days:3}}),t0:l.termDays({})}})()")
    ok('fixed growth = (1 + APR/365)^days - 1 %s' % m, abs(m['g'] - m['e']) < 1e-12 and m['td'] == 3 and m['t0'] == 0)
    # fixed term loan, 500 USDT against 600 USDC, 3 days
    r = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js');
      const r=l.startLoan({platform:'ZzEx',loanCur:'USDT',apr:36.5,amount:500,collateral:[{cur:'USDC',qty:600}],when:c.nowStamp(),termDays:3});
      const d=c.get(),ln=d.settings.cryptoLoans[0],a0=l.accrued(d,ln,Date.now()),a1=l.accrued(d,ln,Date.now()+2*864e5);
      return {ok:r.ok,id:r.id,term:ln.term,o0:a0.owed,o1:a1.owed,fixed:a0.fixed,mat:l.maturityMs(ln)-l.startMsOf(ln)}})()""")
    due = 500 * 1.001 ** 3
    ok('fixed loan: total due set once and does not grow %s' % r, r['ok'] and r['term'] == {'days': 3} and abs(r['o0'] - due) < 1e-9 and abs(r['o1'] - due) < 1e-9 and r['fixed'] and r['mat'] == 3 * 864e5)
    s = pg.evaluate("(async()=>{const l=await import('/js/cryptoloan.js');return l.sweepLoans(Date.now()+864e5).length})()")
    ok('not finished before the term ends', s == 0)
    s = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js');const n=l.sweepLoans(Date.now()+4*864e5);
      const d=c.get(),ln=d.settings.cryptoLoans[0],b=c.balances(d),it=d.txs.find(t=>!t.deleted&&t.clKind==='interest');
      return {n,st:ln.status,auto:ln.auto,qty:ln.collateral[0].qty,spot:b.get('lu'),it:it&&it.amount,cur:it&&it.cur,int:ln.paid&&ln.paid.interest}})()""")
    ok('finished by itself: closed, collateral back to Spot, one interest expense %s' % s, len(s['n']) == 1 and s['st'] == 'closed' and s['auto'] and abs(s['spot'] - (1000 - due)) < 1e-5 and s['it'] and abs(s['it'] - (due - 500)) < 1e-5 and s['cur'] == 'USDC')
    # notification
    n = pg.evaluate("(async()=>{const nf=await import('/js/notify.js'),c=await import('/js/core.js');const l=nf.notifications(c.get()).filter(x=>x.kind==='loan');return {n:l.length,t:l[0]&&l[0].title,k:Object.keys(nf.KINDS).includes('loan')}})()")
    ok('special Crypto Loan finished notification %s' % n, n['n'] == 1 and n['k'] and 'finished' in n['t'])
    pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(500); pg.click('[data-act=notifbell]'); pg.wait_for_selector('.nf-loan'); 
    ok('it shows in the bell with its own card', pg.locator('.nf-loan').count() == 1 and 'crypto loan finished' in pg.locator('.nf-loan .nf-kind').inner_text().lower())
    pg.click('.nf-loan [data-act=nf-do]'); pg.wait_for_selector('[name=fint]')
    pg.fill('[name=fint]', '2'); pg.click('#cl-fsave'); pg.wait_for_timeout(500)
    s = pg.evaluate("""(async()=>{const c=await import('/js/core.js'),nf=await import('/js/notify.js');const d=c.get(),ln=d.settings.cryptoLoans[0],it=d.txs.find(t=>!t.deleted&&t.clKind==='interest');
      return {it:it&&it.amount,int:ln.paid.interest,edited:ln.edited,rev:ln.reviewed,left:nf.notifications(d).filter(x=>x.kind==='loan').length}})()""")
    ok('final values corrected, expense updated, notification gone %s' % s, abs(s['it'] - 2) < 1e-9 and s['int'] == 2 and s['edited'] and s['rev'] and s['left'] == 0)
    # liquidation: 360 USDT against 400 USDC = 90% LTV, flexible, user records the exchange liquidation
    r = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js');
      const a=l.startLoan({platform:'ZzEx',loanCur:'USDT',apr:10,amount:360,collateral:[{cur:'USDC',qty:400}],when:c.nowStamp()});
      const r=l.repayLoan(a.id,{liquidate:true,penaltyPct:2,collCur:'USDC'});const d=c.get(),ln=d.settings.cryptoLoans.find(x=>x.id===a.id),pt=d.txs.find(t=>!t.deleted&&t.clKind==='penalty');
      return {ok:r.ok,st:ln.status,liq:ln.liquidated,pen:ln.penalty,pt:pt&&pt.amount,cur:pt&&pt.cur,paid:ln.paid,msg:r.msg}})()""")
    ok('liquidation: closed, 2%% penalty saved as its own expense %s' % r, r['ok'] and r['st'] == 'closed' and r['liq'] and r['pen']['pct'] == 2 and r['pt'] and abs(r['pt'] - r['pen']['amt']) < 1e-6 and abs(r['pen']['amt'] - 360.0 * 0.02) < 0.01 and r['cur'] == 'USDC')
    # screens
    r = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js');return l.startLoan({platform:'ZzEx',loanCur:'USDT',apr:10,amount:50,collateral:[{cur:'USDC',qty:100}],when:c.nowStamp()}).ok})()""")
    go_invest(pg, 'ZzEx'); pg.wait_for_timeout(500); pg.click('[data-act=cl-open]'); pg.wait_for_selector('.cloan'); pg.click('.cloan .coll .collhead'); pg.wait_for_timeout(200)   # closed loans start folded (v16.73)
    ok('closed loans list Edit final values and the liquidated tag', pg.locator('.cloan [data-act=cl-final]').count() == 2 and 'Liquidated' in pg.locator('.cloan').inner_text() and 'Finished' in pg.locator('.cloan').inner_text())
    pg.click('.cloan [data-act=cl-new]'); pg.wait_for_selector('#clf')
    ok('New loan: term is hidden for flexible', pg.locator('#cl-term:visible').count() == 0)
    pg.click('[data-term=fixed]'); pg.fill('#clf [name=apr]', '36.5'); pg.fill('#clf [name=amt]', '100'); pg.wait_for_timeout(200)
    ok('fixed term shows the total due', pg.locator('#cl-term:visible').count() == 1 and 'Total due after 3 days: 100.3003' in pg.locator('#cl-due').inner_text())
    pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.sheet,.scrim,[data-sheet]').forEach(e=>e.remove())")
    go_invest(pg, 'ZzEx'); pg.wait_for_timeout(400); pg.click('[data-act=cl-open]'); pg.wait_for_selector('.cloan [data-act=cl-repay]'); pg.click('.cloan [data-act=cl-repay]'); pg.wait_for_selector('[name=liq]')
    ok('Repay has the Liquidated option, penalty hidden until ticked', pg.locator('#cl-pen:visible').count() == 0)
    pg.check('[name=liq]'); pg.wait_for_timeout(200)
    ok('ticking it shows the 2% penalty and the Record liquidation button', pg.locator('#cl-pen:visible').count() == 1 and pg.input_value('[name=pen]') == '2' and 'Record liquidation' in pg.inner_text('#cl-pay') and 'penalty' in pg.inner_text('#cl-rint'))
    ok('no page errors %s' % errs, not errs)
    b.close()
print('PASSED %d/%d' % (sum(R), len(R)))
raise SystemExit(0 if all(R) else 1)
