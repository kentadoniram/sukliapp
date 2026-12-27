# v16.158: "Hide transfers" in Entries; Simple mode is pared down (no Debt/Lent, fewer fields, larger text, no quick date ranges)
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
MODE = "async(m)=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode=m})}"
KINDS = "(async()=>{const s=await import('/js/screens.js');const c=await import('/js/core.js');const by=new Map(c.get().txs.map(t=>[t.id,t.kind]));return [...document.querySelectorAll('#ledger-list [data-id]')].map(e=>by.get(e.dataset.id)).filter(Boolean)})()"
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}, device_scale_factor=2, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    size = lambda: pg.evaluate("parseFloat(getComputedStyle(document.body).fontSize)")
    pg.evaluate(MODE, 'advanced'); pg.evaluate("location.hash='#/ledger'"); pkhelp.filters(pg); pg.wait_for_selector('#lf-moves')
    big = size(); ok('Advanced keeps the quick ranges', pg.locator('.fquick').count() == 1)
    ok('transfers are listed to begin with', 'transfer' in pg.evaluate(KINDS))
    pg.check('#lf-moves'); pg.wait_for_timeout(400); k = pg.evaluate(KINDS)
    ok('Hide transfers removes them and keeps the rest', k and 'transfer' not in k, k[:10])
    pg.click('[data-act=filter][data-v=transfer]'); pg.wait_for_timeout(400)
    ok('asking for Transfer still shows them', 'transfer' in pg.evaluate(KINDS))
    pg.reload(); pkhelp.filters(pg); pg.wait_for_selector('#lf-moves'); ok('the choice is remembered', pg.is_checked('#lf-moves'))
    pg.evaluate(MODE, 'simple'); pg.wait_for_timeout(700)
    ok('Simple text is larger', size() > big * 1.1 or pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--fs')") > '1.1', [big, size()])
    pkhelp.filters(pg); ok('Simple has no quick ranges', pg.locator('.fquick').count() == 0 and pg.locator('.fdbtn').count() == 2)
    pg.screenshot(path='/tmp/claude-0/s_led.png')
    pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(700); pg.screenshot(path='/tmp/claude-0/s_home.png')
    pg.click('[data-act=add]'); pg.wait_for_selector('#entry.lite')
    vis = lambda s: pg.locator(s).first.is_visible()
    ok('no Debt or Lent', not vis('.segloan'))
    hid = [s for s in ['#adjgroup','#tagsrow','#notesrow','#locrow','#itemsrow','#merchrow'] if pg.locator(s).count() and vis(s)]
    ok('extra fields are out of the way', not hid, hid)
    ok('name, amount, account and date stay', all(vis(s) for s in ['#f-what','#f-amount','#acctrow','#whenrow']))
    pg.fill('#f-what', 'Matcha'); pg.fill('#f-amount', '150'); pg.wait_for_timeout(500); pg.locator('#f-what').blur(); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/claude-0/s_new.png')
    n = pg.evaluate("(async()=>(await import('/js/core.js')).get().txs.length)()")
    pg.click('#morerow button'); pg.wait_for_timeout(300)
    ok('More options brings everything back', vis('.segloan') and vis('#notesrow') and not vis('#morerow'))
    pg.locator('#btns .btn').last.click(); pg.wait_for_timeout(800)
    ok('the entry saves', pg.evaluate("(async()=>(await import('/js/core.js')).get().txs.length)()") == n + 1)
    ok('no sideways scroll', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
