import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
# v16.76: transfer details with before/after balances (live), picker grouped by platform with a platform filter, Overview platform switch, no native list boxes, no Home pop-in
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'),M=(await import('/js/screens.js')).ui.month;c.commit(d=>{d.settings.rates=Object.assign(d.settings.rates||{},{USDT:150});
      const A=(id,name,cur,open,w,ex)=>d.accounts.push(c.stamp({id,name,cur,type:ex?'crypto':'bank',open,include:false,archived:false,exchange:ex,wallet:w,invtab:!!ex}));
      A('p1','PlatOne Spot USDT','USDT',100,'Spot','PlatOne');A('p2','PlatOne Earn USDT','USDT',0,'Earn','PlatOne');A('q1','PlatTwo Spot USDT','USDT',40,'Spot','PlatTwo');A('b1','Plain Bank','USDT',500,'','');
      d.txs.push(c.stamp({id:'t1',kind:'transfer',amount:30,cur:'USDT',fx:150,date:M+'-10 09:00:00',name:'Move A',acct:'p1',toAcct:'p2',toAmount:30}));
    })})()""")
    pg.evaluate("(async()=>{(await import('/js/entryview.js')).openEntryView('t1')})()"); pg.wait_for_timeout(500)
    t = pg.locator('.sheet').last.inner_text()
    ok('transfer details show both balances %s' % t.replace('\n', ' ')[:200], 'Balances' in t and 'PlatOne Spot USDT' in t and '100' in t and '70' in t and '→' in t)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.txs.push(c.stamp({id:'t0',kind:'income',amount:50,cur:'USDT',fx:150,date:'2000-01-01 09:00:00',name:'Old money',acct:'p1',cat:''}))})})()"); pg.wait_for_timeout(500)
    t = pg.locator('.sheet').last.inner_text(); ok('an earlier entry changes the balances while it is open (150 -> 120)', '150' in t and '120' in t)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=d.accounts.find(x=>x.id==='p2');a.open=10;c.stamp(a)})})()"); pg.wait_for_timeout(500)
    t = pg.locator('.sheet').last.inner_text(); ok('a later change to the receiving account updates it too (10 -> 40)', '40' in t)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # picker by platform
    pg.evaluate("(async()=>{(await import('/js/acctpicker.js')).openAccountPicker({title:'From'},()=>{})})()"); pg.wait_for_timeout(500)
    heads = pg.evaluate("[...document.querySelectorAll('.sheet:last-of-type #aclist h3')].map(h=>h.textContent.trim())")
    ok('list is grouped by platform, not by wallet %s' % heads[6:], any(h.endswith('PlatOne') for h in heads) and any(h.endswith('PlatTwo') for h in heads) and not any('·' in h for h in heads))
    ok('a platform selector is there and it is the app list', pg.locator('.sheet').last.locator('#platfilter + .pkbtn').count() == 1)
    pg.click('.sheet:last-of-type #platfilter + .pkbtn'); pg.wait_for_timeout(300); pg.evaluate("[...document.querySelectorAll('.sheet:last-of-type .pk-list button, .pk-dd button, .pkdd button, [role=option]')].find(x=>x.textContent.trim()==='PlatOne')?.click()"); pg.wait_for_timeout(300)
    heads = pg.evaluate("[...document.querySelectorAll('.sheet:last-of-type #aclist h3')].map(h=>h.textContent.trim())"); ok('choosing a platform shows only its assets %s' % heads, len(heads) == 1 and heads[0].endswith('PlatOne'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # overview selector
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(800)
    ok('Overview has a platform switch', pg.locator('[data-act=inv-platpick]').count() == 1)
    pg.click('[data-act=inv-platpick]'); pg.wait_for_timeout(300); print('DBG2', pg.evaluate("[...document.querySelectorAll('.sheet:last-of-type button')].map(x=>x.textContent.trim())")); pg.evaluate("[...document.querySelectorAll('.sheet:last-of-type button, .sheet:last-of-type [role=option]')].find(x=>x.textContent.trim()==='PlatTwo')?.click()"); pg.wait_for_timeout(700)
    print('DBG', pg.evaluate("document.querySelector('.invpage').className"), pg.locator('.sheet').count()); ok('picking one opens that platform', 'PlatTwo' in pg.locator('.invpage').inner_text() and pg.evaluate("document.querySelector('.invpage').classList.contains('sec-platform')"))
    # no native selects, no Home pop-in
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(900)
    pg.evaluate("window.__m=0;new MutationObserver(l=>{window.__m++}).observe(document.getElementById('view'),{childList:true,subtree:true})")
    pg.evaluate("window.dispatchEvent(new Event('sukli-render'))"); pg.wait_for_timeout(600)
    ok('re-drawing an unchanged Home touches nothing', pg.evaluate("window.__m") == 0)
    pg.evaluate("window.__m=0"); pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.__x=Date.now()})})()"); pg.wait_for_timeout(600)
    ok('a real change repaints Home in one step (%s mutation batches)' % pg.evaluate("window.__m"), pg.evaluate("window.__m") <= 2)
    ok('no page errors %s' % errs, not errs); b.close()
raise SystemExit(0 if all(R) else 1)
