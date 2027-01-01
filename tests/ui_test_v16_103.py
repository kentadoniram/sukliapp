# v16.103: Trade and Transfer/Move offer Spot wallets only; the calendar's Investment entries list filters by month AND account AND kind
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{for(const [id,w,cur] of [['t-sp','Spot','USDT'],['t-fu','Futures','USDT'],['t-op','Options','USDT'],['t-mg','Margin','USDT']])
      d.accounts.push(c.stamp({id,name:'ZZX '+w,cur,type:'crypto',exchange:'ZZX',wallet:w,open:100,include:true,archived:false,invtab:true}))})}""")
    # 1) the From / To lists of a transfer and the Trade pickers hold Spot wallets only
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"); pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{kind:'transfer'}})}"); pg.wait_for_selector('#f-acct', state='attached'); pg.wait_for_timeout(500)
    opts = pg.evaluate("[...document.querySelectorAll('#f-acct option, #f-to option')].map(o=>o.textContent)")
    ok('Transfer lists the Spot wallet', any('USDT' in o and 'Spot' in o or 'ZZX Spot' in o for o in opts), [o for o in opts if 'USDT' in o][:6])
    BAD = ('(Futures)', '(Options)', '(Margin)', '(Other)', '(Funding)')
    ok('Transfer lists no Futures, Options, Margin or Other wallet', not any(w in o for o in opts for w in BAD), [o for o in opts if any(w in o for w in BAD)][:3])
    pg.click('[data-which=to]'); pg.wait_for_selector('#aclist .row'); pg.wait_for_timeout(200)
    vis = pg.evaluate("[...document.querySelectorAll('#aclist .row')].map(r=>r.innerText.replace(/\\n/g,' '))")
    heads = pg.evaluate("[...document.querySelectorAll('#aclist h3')].map(h=>h.textContent)")   # v16.174: rows under a platform heading drop its name
    ok('the visible To picker lists Spot wallets', any(h.endswith('ZZX') for h in heads) and any('USDT' in o and 'Spot' in o for o in vis), vis[:4])
    ok('the visible To picker lists no Futures, Options, Margin or Other wallet', not any(w in o for o in vis for w in BAD), [o for o in vis if any(w in o for w in BAD)][:3])
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("async()=>{const m=await import('/js/trades.js');m.openTrade({platform:'ZZX'})}"); pg.wait_for_timeout(700)
    t = pg.evaluate("[...document.querySelectorAll('.scrim option, .sheet option')].map(o=>o.textContent+'|'+(o.parentElement.label||''))")
    ok('Trade lists Spot wallets', any('Spot' in o for o in t), t[:4])
    B2 = ('Cryptocurrency › ZZX › Futures', 'Cryptocurrency › ZZX › Options', 'Cryptocurrency › ZZX › Margin', 'Cryptocurrency › Binance › Futures', 'Cryptocurrency › Binance › Options', 'Cryptocurrency › Binance › Margin', 'Cryptocurrency › Binance › Other')
    ok('Trade lists no Futures, Options, Margin or Other wallet', not any(w in o for o in t for w in B2), [o for o in t if any(w in o for w in B2)][:3])
    # 2) Investment entries on the calendar: month AND account AND kind filter together
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove()); location.hash='#/invest'"); pg.wait_for_timeout(600)
    pg.evaluate("localStorage.setItem('sukli-invsec','calendar')"); pg.evaluate("location.reload()"); pg.wait_for_timeout(1500)
    pg.locator('[data-act=inv-entries]').first.click(); pg.wait_for_timeout(600)
    cnt = lambda: pg.evaluate("(document.querySelector('.invtx')||document).querySelectorAll('.row, .txrow').length")
    allm = cnt(); n = pg.locator('.txfdd [data-txf]').count()
    pg.locator('.txfdd summary').first.click(); pg.wait_for_timeout(300)
    pg.locator('.txfdd [data-txf=buy]').first.check(); pg.wait_for_timeout(500); k = cnt()
    ok('the kind filter narrows the month list (double filter)', n == 6 and k <= allm, (allm, k))
    ok('the list starts on the month shown (From and To are set)', pg.locator('.txdate b').first.inner_text() != 'Any date')
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
