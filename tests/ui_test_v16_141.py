"""v16.141: Add an Asset accepts full-width ticker and platform text and names the missing field."""
import sys, asyncio
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852})
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    def run(ex, coin):
        pg.evaluate("import('./js/invest.js').then(m=>m.addAsset())"); pg.wait_for_selector('#ic')
        pg.fill('#ic [name=ex]', ex); pg.fill('#ic [name=coin]', coin); pg.fill('#ic [name=amt]', '1')
        pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.textContent='')")
        pg.click('#ic [type=submit]'); pg.wait_for_timeout(700)
        t = pg.evaluate("[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|')"); done = pg.locator('#ic').count() == 0
        if not done: pg.evaluate("document.querySelector('#ic [data-x]').click()"); pg.wait_for_timeout(400)
        return done, t
    d, t = run('Binance', 'ＢＮＢ'); check('full-width ticker saves: ' + t, d)
    d, t = run('ＳＢＩ', 'F'); check('one-letter ticker saves: ' + t, d)
    d, t = run('Interactive Brokers', 'NVDA'); check('new stock ticker saves: ' + t, d)
    d, t = run('', 'ETH'); check('empty platform keeps the form open', not d)
    d, t = run('Binance', 'トヨタ'); check('non-latin ticker explains: ' + t, (not d) and 'ticker' in t.lower())
    d, t = run('Binance', 'U'); check('United Stables (U) saves: ' + t, d)
    u = pg.evaluate("import('./js/core.js').then(c=>{const db=c.get();return {n:c.curName('U'),cg:(db.settings.tickers.U||{}).cgId,acc:db.accounts.filter(a=>a.cur==='U'&&!a.deleted).length}})")
    check('U has its name, price id and accounts: %s' % u, u['n'] == 'United Stables' and u['cg'] == 'united-stables' and u['acc'] > 0)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
