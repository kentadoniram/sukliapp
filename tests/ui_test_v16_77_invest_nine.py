import sys; sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
from invnavhelp import go_invest
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 320, 'height': 874}, service_workers='block').new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'),M=(await import('/js/screens.js')).ui.month;c.commit(d=>{d.settings.rates=Object.assign(d.settings.rates||{},{USDT:150});
      const A=(id,name,cur,open,w)=>d.accounts.push(c.stamp({id,name,cur,type:'crypto',open,include:false,archived:false,exchange:'ZzEx',wallet:w,invtab:true}));
      A('s1','ZzEx Spot BTC','BTC',1,'Spot');A('s2','ZzEx Earn BTC','BTC',0,'Earn');
      d.txs.push(c.stamp({id:'t1',kind:'transfer',amount:.1,cur:'BTC',fx:1,date:M+'-10 09:00:00',name:'Move A',acct:'s1',toAcct:'s2',toAmount:.1}),c.stamp({id:'t2',kind:'transfer',amount:.2,cur:'BTC',fx:1,date:M+'-11 09:00:00',name:'Move B',acct:'s1',toAcct:'s2',toAmount:.2}))})})()""")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(900)
    ok('1 Overview: no Record activity button', 'Record activity' not in pg.inner_text('.invpage') and pg.locator('.invact [data-act=inv-add]').count() == 0)
    r = pg.evaluate("(()=>{const bs=[...document.querySelectorAll('.dashstrip .segi')];return bs.map(x=>[x.textContent.trim(),x.scrollWidth<=x.clientWidth+1,parseFloat(getComputedStyle(x).paddingLeft)])})()")
    ok('5 Overview pills: every label fits with the same padding %s' % r, len(r) >= 4 and all(x[1] and x[2] >= 10 for x in r) and len({x[2] for x in r}) == 1)
    go_invest(pg, 'ZzEx'); pg.wait_for_timeout(500)
    ok('3 Platform has Update price', pg.locator('.invpage header .hact [data-act=rates-now]').count() == 1)
    ok('4 Platform Performance collapses', pg.evaluate("(()=>{const h=[...document.querySelectorAll('.platmain .collhead')].find(x=>x.textContent.includes('Performance'));return !!h})()"))
    ok('6 platform name is the switch button, with a caret', pg.locator('.plat-hero [data-act=inv-platpick] .pkcar').count() == 1 and 'ZzEx' in pg.locator('.plat-hero [data-act=inv-platpick]').inner_text())
    pg.click('.platpage > .invact [data-act=plat-tx]'); pg.wait_for_timeout(500)
    ok('8 Recent transactions opens its card directly', pg.locator('.sheet').last.inner_text().startswith('Recent transactions') and pg.evaluate("scrollY") < 50); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # calendar
    pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=calendar]').click()"); pg.wait_for_timeout(600)
    lab = pg.evaluate("document.querySelector('.invcal .monthsel .mscard h1').innerText")
    ok('2 month label shows once %r' % lab, 'Dec 2026Dec' not in lab.replace('\n', '') and len(lab) < 20 and pg.locator('.t1top .mscard').count() == 0 and pg.locator('.t1top .monthsel + .curchip, .t1top .curchip').count() == 1)
    al = pg.evaluate("(()=>{const h=document.querySelector('.invcal .nj-home').getBoundingClientRect(),f=document.querySelector('.invcal .invacctpick .acctsel').getBoundingClientRect();return [Math.round(h.top),Math.round(f.top),Math.round(h.height),Math.round(f.height)]})()")
    ok('9 Home and the platform filter share one row %s' % al, abs(al[0] + al[2] / 2 - (al[1] + al[3] / 2)) <= 3)
    pg.click('.invsum [data-act=inv-xfer]'); pg.wait_for_timeout(400)
    g = pg.evaluate("(()=>{const it=[...document.querySelectorAll('.xferitem')].find(x=>x.querySelector('.relink')),l=it.querySelector('.relink'),t=it.querySelector('.tt'),a=it.querySelector('.ramt b')||it.querySelector('.ramt');const lr=l.getBoundingClientRect(),tr=t.getBoundingClientRect();return {same:Math.abs(lr.top+lr.height/2-(tr.top+tr.height/2))<8,after:lr.left>=tr.right-1,beforeAmt:lr.right<=a.getBoundingClientRect().left+1,border:getComputedStyle(l).borderTopWidth,fs:parseFloat(getComputedStyle(l).fontSize)}})()")
    ok('9 Related sits right after the title, small, no border %s' % g, g['same'] and g['after'] and g['beforeAmt'] and g['border'] == '0px' and g['fs'] <= 13)
    pg.click('.relink >> nth=0'); pg.wait_for_timeout(400); ok('9 Related still opens its list', 'entries' in pg.locator('.sheet').last.inner_text()); pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # transfer entry naming
    pg.evaluate("(async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{kind:'transfer',acct:'s1',toAcct:'s2'}})})()"); pg.wait_for_selector('#entry'); pg.wait_for_timeout(500)
    t = pg.evaluate("[...document.querySelectorAll('#entry .acctbtn')].map(x=>x.textContent.trim())")
    ok('7 transfer accounts read Platform.Asset %s' % t, any(x.startswith('ZzEx.BTC') for x in t) and not any('(Spot)' in x for x in t))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("(async()=>{(await import('/js/acctpicker.js')).openAccountPicker({},()=>{})})()"); pg.wait_for_timeout(500)
    ok('7 and in the account list: the platform is the heading, the row is just the asset', any(h.endswith('ZzEx') for h in pg.locator('.sheet').last.locator('h3').all_inner_texts()) and 'BTC' in pg.locator('.sheet').last.locator('.row strong').all_inner_texts())
    ok('no page errors %s' % errs, not errs); b.close()
raise SystemExit(0 if all(R) else 1)
