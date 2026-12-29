import sys; sys.path.insert(0, 'tests')
from tests.invnavhelp import go_invest
# v16.73: standard currency list, folded closed loans, wrapped adjust switch, one date/time look, readable range switch, Change type button, transfer lists
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
def lum(c):
    v = [int(x) / 255 for x in c.replace('rgb(', '').replace('rgba(', '').replace(')', '').split(',')[:3]]
    v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]; return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]
def cr(a, b): x, y = sorted([lum(a), lum(b)], reverse=True); return (x + .05) / (y + .05)
with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('light', 'dark'):
        ctx = b.new_context(viewport={'width': 320, 'height': 800}, service_workers='block', color_scheme=theme); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
        pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
        pg.evaluate("""(async()=>{const c=await import('/js/core.js'),M=(await import('/js/screens.js')).ui.month;c.commit(d=>{d.settings.invOpen='overview';d.settings.rates=Object.assign(d.settings.rates||{},{USDT:150,USDC:150});
          d.accounts.push(c.stamp({id:'lu',name:'ZzEx Spot USDC',cur:'USDC',type:'crypto',open:1000,include:false,archived:false,exchange:'ZzEx',wallet:'Spot',invtab:true}),c.stamp({id:'lb',name:'ZzEx Spot BGB',cur:'BGB',type:'crypto',open:5,include:false,archived:false,exchange:'ZzEx',wallet:'Spot',invtab:true}));
          const [a,b2]=d.accounts.filter(x=>!x.deleted&&!x.exchange&&x.type!=='crypto').slice(0,2),m=M;
          d.txs.push(c.stamp({id:'x1',kind:'transfer',amount:100,cur:a.cur,fx:1,date:'2026-10-02 10:00:00',name:'Move one',acct:a.id,toAcct:b2.id,toAmount:100}),c.stamp({id:'x2',kind:'transfer',amount:50,cur:a.cur,fx:1,date:'2026-10-03 10:00:00',name:'Move two',acct:a.id,toAcct:b2.id,toAmount:50}),
            c.stamp({id:'x3',kind:'transfer',amount:5,cur:'USDC',fx:150,date:m+'-04 10:00:00',name:'Inv move',acct:'lu',toAcct:'lb',toAmount:5}));})})()""")
        T = theme + ' '
        # 1 currency list
        pg.evaluate("(async()=>{(await import('/js/acctpicker.js')).openAccountPicker({}, ()=>{})})()"); pg.wait_for_selector('#curfilter', state='attached')
        ok(T + 'currency filter is the app list (native select hidden, button shown)', pg.evaluate("(()=>{const s=document.querySelector('#curfilter');return getComputedStyle(s).display==='none'&&!!s.nextElementSibling&&s.nextElementSibling.classList.contains('pkbtn')})()"))
        pg.click('.sheet #curfilter + .pkbtn'); pg.wait_for_timeout(400); ok(T + 'it opens the shared grouped list with Fiat and Crypto', pg.locator('.sheet').last.inner_text().count('Crypto') >= 1 and pg.locator('.sheet').last.inner_text().count('Fiat') >= 1)
        pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # 5 range switch
        pg.goto('http://localhost:8123/#/accounts'); pg.wait_for_timeout(600); pg.click('[data-act=acct] >> nth=1'); pg.wait_for_selector('#ad .rangebar'); pg.wait_for_timeout(400)
        r = pg.evaluate("(()=>{const bs=[...document.querySelectorAll('#ad .rangebar button')],on=bs.find(x=>x.classList.contains('on')),off=bs.find(x=>!x.classList.contains('on')),cs=e=>getComputedStyle(e),bg=getComputedStyle(document.body).backgroundColor;return {segm:document.querySelector('#ad .rangebar').classList.contains('segm'),on:[cs(on).color,cs(on).backgroundColor],off:[cs(off).color,cs(off).backgroundColor],bg}})()")
        ok(T + 'range switch: selected pill readable (>=4.5)  %s' % r['on'], r['segm'] and cr(*r['on']) >= 4.5)
        ok(T + 'range switch: other options readable on the card (>=4.5)', cr(r['off'][0], r['bg']) >= 4.5 or cr(r['off'][0], 'rgb(255,255,255)' if theme == 'light' else 'rgb(20,26,32)') >= 4.5)
        # 6 change type
        names = pg.evaluate("[...document.querySelectorAll('#ad .btnrow button')].map(b=>[b.textContent.trim(),b.className])")
        ok(T + 'Change type is a button beside Add entry and Edit %s' % names, any(n[0] == 'Add entry' for n in names) and any(n[0] == 'Edit' for n in names) and any(n[0] == 'Change type' and 'link' not in n[1] for n in names))
        if theme == 'light':
            # 7 calendar transfers
            pg.goto('http://localhost:8123/#/calendar'); pg.wait_for_timeout(700)
            ok('calendar Transfer total is a button', pg.locator('.calsum button[data-act=xfer-month]').count() == 1)
            pg.click('.calsum button[data-act=xfer-month]'); pg.wait_for_timeout(400)
            txt = pg.locator('.sheet').last.inner_text(); ok('it lists the month transfers %s' % txt[:80].replace('\\n', ' '), 'Move one' in txt and 'Move two' in txt)
            pg.click('.sheet [data-act=xfer-rel] >> nth=0'); pg.wait_for_timeout(300); rel = pg.evaluate("(()=>{const s=[...document.querySelectorAll('.sheet')].pop();return {pair:(s.querySelector('.hint').textContent.split('·')[0]).split('⇄').map(x=>x.trim()),subs:[...s.querySelectorAll('.row.txrow .rmain > strong + small')].map(e=>e.textContent)}})()")
            ok('Related entries shows the transfers between the same accounts', len(rel['subs']) >= 2 and all(a in x for x in rel['subs'] for a in rel['pair']))
            pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            # 8 investment calendar + button
            go_invest(pg, None) if False else pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(700)
            pg.evaluate("(async()=>{const m=await import('/js/invest.js');})()")
            r = pg.evaluate("(()=>{const t=[...document.querySelectorAll('[data-act=inv-sec],[data-sec]')].map(e=>e.textContent.trim());return t})()"); print(r[:8])
            pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=calendar], [data-v=calendar]')?.click()"); pg.wait_for_timeout(500)
            ok('Investments calendar Transfer total is a button and lists its transfers', pg.locator('.invsum button[data-act=inv-xfer]').count() == 1 and (pg.click('.invsum button[data-act=inv-xfer]') or True) and 'Inv move' in pg.locator('.sheet').last.inner_text() and 'Move one' not in pg.locator('.sheet').last.inner_text())
            pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            pg.evaluate("document.querySelector('[data-act=inv-sec][data-v=accounts], [data-v=accounts]')?.click()"); pg.wait_for_timeout(500)
            ok('Investments accounts view has an Add investment button above the list', pg.evaluate("(()=>{const b=[...document.querySelectorAll('.invact button')].find(x=>x.textContent.trim()==='Add investment');const l=document.querySelector('.invacc');return !!b&&!!l&&(b.compareDocumentPosition(l)&4)>0})()"))
            # 2,3,4 loan
            r = pg.evaluate("""(async()=>{const l=await import('/js/cryptoloan.js'),c=await import('/js/core.js'),H=36e5,now=Date.now();
              const s=l.startLoan({platform:'ZzEx',loanCur:'USDT',apr:36.5,amount:10,collateral:[{cur:'USDC',qty:20}],when:c.nowStamp(new Date(now-9*H))});
              const s2=l.startLoan({platform:'ZzEx',loanCur:'USDT',apr:36.5,amount:5,collateral:[{cur:'USDC',qty:20}],when:c.nowStamp(new Date(now-8*H))});
              const rp=l.repayLoan(s2.id,{current:l.accrued(c.get(),c.get().settings.cryptoLoans[1]).owed,pay:l.accrued(c.get(),c.get().settings.cryptoLoans[1]).owed,collCur:'USDC',collUsed:6,src:'collateral',when:c.nowStamp()});return [s.ok,s2.ok,rp&&rp.ok,c.get().settings.cryptoLoans.map(x=>x.status)]})()""")
            print(r)
            go_invest(pg, 'ZzEx'); pg.wait_for_timeout(500); pg.click('.platpage > .invact [data-act=cl-open]'); pg.wait_for_selector('.cloan'); pg.wait_for_timeout(300)
            ok('closed loans are folded by default and open from their heading', pg.locator('.cloan .coll.closed').count() == 1 and pg.locator('.cloan .coll .collbody[hidden]').count() == 1 and (pg.click('.cloan .coll .collhead') or True) and pg.locator('.cloan .coll .collbody[hidden]').count() == 0)
            pg.click('.cloan [data-act=cl-adjust]'); pg.wait_for_selector('[name=aamt]'); pg.wait_for_timeout(300)
            ov = pg.evaluate("(()=>{const sh=document.querySelector('.sheet:last-of-type')||document.querySelector('.sheet'),box=document.querySelector('.segwrap').getBoundingClientRect(),bs=[...document.querySelectorAll('.segwrap > button')].map(x=>x.getBoundingClientRect());return {w:box.width,over:bs.some(r=>r.right>box.right+0.5||r.left<box.left-0.5),vw:innerWidth,sw:document.documentElement.scrollWidth,n:bs.length}})()")
            ok('Add Collateral / Additional Loan switch does not overflow at 320 px %s' % ov, not ov['over'] and ov['sw'] <= ov['vw'] and ov['n'] == 4)
            f = pg.evaluate("(()=>{const w=document.querySelector('.clf .whenbtn'),b=w.querySelector('b'),s=w.querySelector('small'),e=x=>getComputedStyle(x);return {b:e(b).fontSize+'/'+e(b).fontWeight,s:e(s).fontSize,tab:e(w).fontVariantNumeric}})()")
            ok('date and time button: date bold in the body size, time smaller, tabular digits %s' % f, f['b'].endswith('/600') and float(f['b'].split('px')[0]) > float(f['s'].replace('px','')) + 1 and 'tabular' in f['tab'])
        ok(T + 'no page errors %s' % errs, not errs); ctx.close()
    b.close()
raise SystemExit(0 if all(R) else 1)
