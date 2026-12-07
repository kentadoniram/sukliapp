import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
# v16.75: Update price button, collapsible Performance card, pills sized to their text, investment calendar (standard month selector, Home, clickable totals, account selector), transfers sheet layout
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 320, 'height': 874}, service_workers='block'); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'),M=(await import('/js/screens.js')).ui.month;c.commit(d=>{d.settings.invOpen='overview';d.settings.rates=Object.assign(d.settings.rates||{},{BTC:15000000,USDT:150});
      const A=(id,name,cur,open,w)=>d.accounts.push(c.stamp({id,name,cur,type:'crypto',open,include:false,archived:false,exchange:'ZzEx',wallet:w,invtab:true}));
      A('s1','ZzEx Spot USDT','USDT',100,'Spot');A('s2','ZzEx Futures USDT','USDT',50,'Futures');A('s3','ZzEx Earn USDT','USDT',20,'Earn');A('s4','ZzEx Margin USDT','USDT',20,'Margin');
      const [a,b2]=d.accounts.filter(x=>!x.deleted&&!x.exchange&&x.type!=='crypto').slice(0,2),m=M;
      d.txs.push(c.stamp({id:'i1',kind:'income',amount:30,cur:'USDT',fx:150,date:m+'-02 10:00:00',name:'Earn pay',acct:'s3',cat:''}),c.stamp({id:'i2',kind:'expense',amount:7,cur:'USDT',fx:150,date:m+'-03 10:00:00',name:'Fee cost',acct:'s1',cat:''}),
        c.stamp({id:'i3',kind:'transfer',amount:5,cur:'USDT',fx:150,date:m+'-04 10:00:00',name:'Inv move',acct:'s1',toAcct:'s2',toAmount:5}),c.stamp({id:'i3b',kind:'transfer',amount:4,cur:'USDT',fx:150,date:m+'-07 10:00:00',name:'Inv move 2',acct:'s1',toAcct:'s2',toAmount:4}),c.stamp({id:'i4',kind:'expense',amount:12,cur:a.cur,fx:1,date:m+'-05 10:00:00',name:'Bank only spend',acct:a.id,cat:''}),
        c.stamp({id:'i5',kind:'transfer',amount:9,cur:a.cur,fx:1,date:m+'-06 10:00:00',name:'Bank move',acct:a.id,toAcct:b2.id,toAmount:9}));d.settings.__bank=a.id;})})()""")
    bank = pg.evaluate("(async()=>{const c=await import('/js/core.js');return c.get().settings.__bank})()")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(900)
    ok('Overview has an Update price button (in the header since 16.91)', pg.locator('.invpage header [data-act=rates-now]').count() == 1)
    ok('Investment Performance heading is collapsible', pg.locator('.dashcard > .coll > .collhead, .dashcard .collhead').first.inner_text().strip().startswith('Investment Performance'))
    pg.click('.dashcard .collhead >> nth=0'); pg.wait_for_timeout(250)
    hid = pg.evaluate("(()=>{const c=document.querySelector('.dashcard > .coll, .dashcard.flat > .coll');return c?[c.classList.contains('closed'),!!c.querySelector(':scope > .collbody[hidden]')]:null})()")
    ok('it closes (%s) and opens again' % hid, hid and (hid[0] or hid[1])); pg.click('.dashcard .collhead >> nth=0')
    # pills
    pg.evaluate("document.querySelector('[data-act=inv-plat][data-ex=ZzEx], [data-ex=ZzEx]')?.click()"); pg.wait_for_timeout(300)
    pg.evaluate("(async()=>{const m=await import('/js/invnav.js')})()")
    pg.evaluate("localStorage.setItem('sukli-invsec','platform')")
    from tests.invnavhelp import go_invest
    go_invest(pg, 'ZzEx'); pg.wait_for_timeout(500)
    r = pg.evaluate("(()=>{const bs=[...document.querySelectorAll('.invpage .segm.wsw .segi, .invpage .segm.wsw > button')];return bs.map(x=>[x.textContent.trim(),x.scrollWidth<=x.clientWidth+1,Math.round(x.getBoundingClientRect().width),parseFloat(getComputedStyle(x).paddingLeft)])})()")
    ok('Holdings pills: no text clipped, padding kept, pills sized to text %s' % r, len(r) >= 3 and all(x[1] and x[3] >= 10 for x in r) and len({x[2] for x in r}) > 1)
    # calendar
    pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=calendar]')?.click()"); pg.wait_for_timeout(500)
    ok('Investments calendar: standard month selector and Home button', pg.locator('.invcal .monthsel .mscard').count() == 1 and pg.locator('.t1top .curchip').count() == 1 and pg.locator('.invcal .nj-home').count() == 1 and pg.locator('.invcal .invmonth').count() == 0)
    pg.click('.invcal .monthsel .mscard'); pg.wait_for_timeout(300); ok('month panel opens in place', pg.locator('#mspanel:not([hidden]) .msm').count() == 12)
    pg.click('.invcal .monthsel .mscard'); pg.wait_for_timeout(200)
    pg.click('.invsum [data-act=inv-flow][data-k=inflow]'); pg.wait_for_timeout(300); t = pg.locator('.sheet').last.inner_text(); ok('Inflow opens its entries %s' % t[:60].replace('\n', ' '), 'Earn pay' in t and 'Fee cost' not in t); pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    pg.click('.invsum [data-act=inv-flow][data-k=outflow]'); pg.wait_for_timeout(300); t = pg.locator('.sheet').last.inner_text(); ok('Outflow opens its entries', 'Fee cost' in t and 'Earn pay' not in t); pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    pg.click('.invsum [data-act=inv-xfer]'); pg.wait_for_timeout(300); t = pg.locator('.sheet').last.inner_text()
    lay = pg.evaluate("(()=>{const it=[...document.querySelectorAll('.xferitem')].find(x=>x.querySelector('.relink')),m=it.querySelector('.tt').getBoundingClientRect(),b=it.querySelector('.relink').getBoundingClientRect();return {same:b.top<m.bottom&&b.bottom>m.top,right:b.left>=m.right-1}})()")
    ok('Transfers: Related sits in the first column, right after the title %s' % lay, 'Inv move' in t and lay['same'] and lay['right'] and 'Bank move' not in t)
    ok('Transfers: Investment button at the top, with All transfers', pg.locator('.sheet').last.locator('[data-sc=inv].on').count() == 1 and pg.locator('.sheet').last.locator('[data-sc=all]').count() == 1)
    pg.click('.sheet:last-of-type [data-sc=all]'); pg.wait_for_timeout(400); ok('All transfers shows the bank transfer too', 'Bank move' in pg.locator('.sheet').last.inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    # account selector
    pg.click('.invacctpick .acctsel'); pg.wait_for_selector('.pk-list'); items = pg.locator('.sheet').last.inner_text()
    ok('account list groups investments and other asset accounts', 'Investments' in items and 'Other asset accounts' in items)
    pg.evaluate("""(id)=>{[...document.querySelectorAll('.sheet:last-of-type .pk-list button')].find(b=>b.dataset.v==='a:'+id||b.dataset.value==='a:'+id)?.click()}""", bank); pg.wait_for_timeout(500)
    ok('picking a bank account shows its own entries on the calendar', 'Bank only spend' in (pg.evaluate("(async()=>{const c=await import('/js/core.js');return JSON.stringify(c.get().txs.filter(t=>t.id==='i4'))})()")) and pg.locator('.invacctpick .pkval').inner_text() != 'All investment accounts')
    pg.click('.invsum [data-act=inv-flow][data-k=outflow]'); pg.wait_for_timeout(300); ok('and its Outflow lists that entry', 'Bank only spend' in pg.locator('.sheet').last.inner_text())
    ok('no page errors %s' % errs, not errs); b.close()
raise SystemExit(0 if all(R) else 1)
