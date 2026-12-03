from tests.invnavhelp import go_invest
# v16.70: currency dropdown grouped Fiat/Crypto, Fee Responsibility pill switch, Crypto Loan buttons
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 360, 'height': 800}, service_workers='block'); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'zs',name:'ZzEx Spot USDT',cur:'USDT',type:'crypto',open:500,include:false,archived:false,exchange:'ZzEx',wallet:'Spot',invtab:true}))})})()""")
    pg.click('[data-act=add]'); pg.wait_for_timeout(600); pg.click('.scrim [data-v=transfer]'); pg.wait_for_timeout(400)
    pg.click('[data-which=acct]'); pg.wait_for_selector('#curfilter', state='attached')
    g = pg.evaluate("[...document.querySelectorAll('#curfilter optgroup')].map(o=>[o.label,[...o.children].map(c=>c.value)])")
    ok('account list: currency is one dropdown, Fiat then Crypto %s' % g, g[0][0] == 'Fiat' and g[1] == ['Crypto', ['USDT']] and pg.locator('[data-chip]').count() == 0)
    w0 = pg.evaluate("document.querySelector('.sheet.pickfix').scrollWidth - document.querySelector('.sheet.pickfix').clientWidth")
    ok('no sideways scroll in the picker', w0 <= 0)
    pg.select_option('#curfilter', 'USDT'); pg.wait_for_timeout(200)
    n = pg.evaluate("[...document.querySelectorAll('#aclist .row')].map(r=>r.innerText.replace(/\\s+/g,' ').slice(0,40))"); ok('choosing Crypto USDT lists only USDT accounts %s' % (n,), len(n) >= 1 and all('USDT' in x for x in n))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.click('.feebox [data-v=pct]'); pg.wait_for_timeout(300)
    r = pg.evaluate("""()=>{const s=document.querySelector('.feedet .segm'),i=document.querySelector('.feedet > label.field').getBoundingClientRect(),w=s.getBoundingClientRect();return {t:[...s.children].map(x=>x.textContent.trim()),row:Math.abs(i.top-w.top)<40&&w.left>i.right-1,h:w.height}}""")
    ok('Fee Responsibility is a Maker | Taker pill switch on the Fee row %s' % (r,), r['t'] == ['Maker', 'Taker'] and r['row'] and r['h'] < 60)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    go_invest(pg, 'ZzEx', 900, 'platform')
    t = pg.evaluate("[...document.querySelectorAll('[data-act=cl-open]')].map(e=>[e.textContent.trim(),!!e.closest('.holdhead')])")
    ok('Crypto Loan once, in the top shortcut row (v16.71) %s' % t, len(t) == 1 and t[0][0] == 'Crypto Loan' and not t[0][1])
    ok('no page errors %s' % errs, not errs)
    b.close()
raise SystemExit(0 if all(R) else 1)
