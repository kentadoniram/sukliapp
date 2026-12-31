# v16.180: a Crypto Loan follows its payment entries: delete, edit, undo and restore recalculate the balance, collateral and closed state.
from playwright.sync_api import sync_playwright

fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

SETUP = """(async()=>{const c=await import('/js/core.js');c.commit(d=>{Object.assign(d.settings.rates=d.settings.rates||{},{BTC:15000000,USDT:150,USDC:150});
  const A=(id,cur,open)=>d.accounts.push(c.stamp({id,name:'ZzEx Spot '+cur,cur,type:'crypto',open,include:false,archived:false,exchange:'ZzEx',wallet:'Spot',invtab:true}));
  A('lu','USDC',2000);A('lt','USDT',50);});})()"""
STATE = """(async()=>{const c=await import('/js/core.js'),m=await import('/js/cryptoloan.js'),d=c.get(),l=d.settings.cryptoLoans.at(-1),a=m.accrued(d,l),b=c.balances(d);
  const debt=b.get(l.debtId), wallet=d.accounts.find(x=>x.cur==='USDC'&&x.wallet==='Loan');
  return {st:l.status,n:m.paysOf(l).length,owed:a.owed,paid:a.paid,coll:l.collateral.find(x=>x.cur==='USDC').qty,debt,lw:b.get(wallet.id),spot:b.get('lu'),
    exp:d.txs.filter(t=>!t.deleted&&t.cryptoLoan===l.id&&t.kind==='expense').map(t=>t.amount)}})()"""

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block')
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate(SETUP)
    run = lambda js, *a: pg.evaluate(js, *a)
    state = lambda: run(STATE)
    near = lambda x, y: abs(x - y) < 0.01
    lid = run("(async()=>{const m=await import('/js/cryptoloan.js');return m.startLoan({platform:'ZzEx',loanCur:'USDT',apr:8.76,amount:900,collateral:[{cur:'USDC',qty:1500}],when:'2026-12-01 10:00:00'}).id})()")
    pay = lambda amt, when, **k: run("async([id,o])=>(await import('/js/cryptoloan.js')).repayLoan(id,o)", [lid, {'pay': str(amt), 'collCur': 'USDC', 'collUsed': str(amt), 'src': 'collateral', 'when': when, **k}])
    paytx = lambda i: run("async([id,i])=>(await import('/js/core.js')).get().settings.cryptoLoans.find(l=>l.id===id).pays[i].txId", [lid, i])
    delete = lambda tid: run("async(id)=>{const c=await import('/js/core.js');c.commit(d=>c.softDelete(d.txs.find(t=>t.id===id)))}", tid)
    restore = lambda tid: run("async(id)=>{const c=await import('/js/core.js');c.commit(d=>c.restoreRec(d.txs.find(t=>t.id===id)))}", tid)
    clean = state()
    pg.wait_for_timeout(900); pay(400, '2026-12-02 10:00:00'); paid1 = state(); t1 = paytx(0)
    check(f'partial payment counted {paid1}', paid1['n'] == 1 and near(paid1['coll'], 1100) and near(paid1['paid'], 400) and paid1['owed'] < clean['owed'] - 399)
    delete(t1); s = state()
    check(f'deleting it puts the balance and collateral back {s}', s['n'] == 0 and near(s['owed'], clean['owed']) and near(s['coll'], 1500) and near(s['lw'], 1500) and near(s['debt'], -900) and s['paid'] == 0)
    restore(t1); s = state()
    check(f'restoring it counts it again {s}', s['n'] == 1 and near(s['owed'], paid1['owed']) and near(s['coll'], 1100))
    # edited through the entry form, the way a person does it
    pg.evaluate("async(id)=>(await import('/js/entry.js')).openEntry({id})", t1); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(600)
    pg.fill('#f-amount', '300'); pg.wait_for_timeout(600); pg.locator('.sheet [data-e=save]').first.click(); pg.wait_for_timeout(1000)
    s = state()
    check(f'editing the payment to 300 recalculates {s}', s['n'] == 1 and near(s['paid'], 300) and paid1['owed'] + 100 < s['owed'] < paid1['owed'] + 102 and near(s['coll'], 1200) and near(s['lw'], 1200) and near(s['debt'], -600))
    # two payments, then the first one is removed: the second one's balance moves back up
    pg.wait_for_timeout(900); pay(100, '2026-12-03 10:00:00'); both = state()
    delete(t1); s = state()
    check(f'deleting an earlier payment keeps the later one right {both} -> {s}', s['n'] == 1 and both['owed'] + 300 < s['owed'] < both['owed'] + 304 and near(s['paid'], 100) and near(s['coll'], 1400))
    restore(t1)
    # pay it all, then delete the last payment: open again, interest expense and returned collateral undone
    owed = state()['owed']; pg.wait_for_timeout(900); r = pay(owed, '2026-12-04 10:00:00'); full = state()
    check(f'paid in full {r} {full}', full['st'] == 'closed' and len(full['exp']) == 1 and full['exp'][0] > 0 and near(full['lw'], 0))
    t3 = paytx(2); delete(t3); s = state()
    check(f'deleting the final payment reopens the loan {s}', s['st'] == 'open' and s['exp'] == [] and near(s['coll'], 1100) and near(s['lw'], 1100) and near(s['spot'], 500) and near(s['owed'], owed))
    restore(t3); s = state()
    check(f'restoring it closes the loan again {s}', s['st'] == 'closed' and s['exp'] == full['exp'] and near(s['spot'], full['spot']) and near(s['lw'], 0))
    delete(paytx(0)); s = state()
    check(f'deleting an earlier payment of a closed loan reopens it {s}', s['st'] == 'open' and s['exp'] == [] and near(s['paid'], 100 + owed) and 297 < s['owed'] < 310 and near(s['lw'], s['coll']))
    pg.wait_for_timeout(900); restore(paytx(0)); check('and restoring closes it', state()['st'] == 'closed')
    # undo of the delete
    pg.wait_for_timeout(900); delete(paytx(1)); pg.wait_for_timeout(100); run("async()=>(await import('/js/core.js')).undoLast()"); s = state()
    check(f'undo brings the payment back {s}', s['st'] == 'closed' and s['n'] == 3)
    # payments saved before this version have no link to their entry: found by date and amount, also when already deleted
    lid = run("(async()=>{const m=await import('/js/cryptoloan.js');return m.startLoan({platform:'ZzEx',loanCur:'USDT',apr:8.76,amount:300,collateral:[{cur:'USDC',qty:500}],when:'2026-12-10 10:00:00'}).id})()")
    pg.wait_for_timeout(900); pay(100, '2026-12-11 10:00:00'); pay(50, '2026-12-12 10:00:00'); two = state()
    run("""async(id)=>{const c=await import('/js/core.js');const d=c.get(),l=d.settings.cryptoLoans.find(x=>x.id===id);
      const t=d.txs.find(x=>x.id===l.pays[1].txId);for(const p of l.pays){for(const k of ['id','txId','tx0','knows','applied','off','now'])delete p[k];}
      t.deleted=true;c.commit(()=>{})}""", lid)
    s = state()
    check(f'an old loan with an already deleted payment is corrected {two} -> {s}', s['n'] == 1 and near(s['paid'], 100) and near(s['coll'], 400) and near(s['lw'], two['lw'] + 50) and two['owed'] + 49 < s['owed'] < two['owed'] + 51)
    again = state(); run("async()=>(await import('/js/core.js')).commit(()=>{})")
    check('running it again changes nothing', near(state()['coll'], again['coll']) and state()['st'] == again['st'])
    pg.wait_for_timeout(900); pg.reload(); pg.wait_for_timeout(1500); s = state()
    check(f'same after a restart {s}', s['st'] == 'open' and s['n'] == 1 and near(s['coll'], 400))
    check(f'no page errors {errs}', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
