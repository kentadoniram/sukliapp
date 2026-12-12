# v16.108: a swipe from the left edge (the phone's back gesture) never opens the menu; smaller burger; slimmer Account / When / Category rows
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    # simulate the back gesture: touch starts at the left edge and moves right
    pg.evaluate("async()=>{const u=await import('/js/ui.js');window.__m=0;const o=u.ACT.menu;u.ACT.menu=()=>{window.__m++;return o&&o()}}")
    pg.evaluate("""()=>{const mk=(t,x,y)=>{const e=new Event(t,{bubbles:true,cancelable:true});e.touches=t==='touchend'?[]:[{clientX:x,clientY:y}];e.changedTouches=[{clientX:x,clientY:y}];document.body.dispatchEvent(e)};
      mk('touchstart',4,400);mk('touchmove',40,404);mk('touchmove',120,406);mk('touchmove',200,406);mk('touchend',200,406)}""")
    pg.wait_for_timeout(500)
    ok('an edge swipe does not open the menu', pg.evaluate('window.__m') == 0, pg.evaluate('window.__m'))
    h = pg.evaluate("document.querySelector('.burger').getBoundingClientRect().height")
    ok('burger is smaller than 44px', h < 44, h)
    pg.evaluate("async()=>{(await import('/js/entry.js')).openEntry?.()}"); pg.wait_for_timeout(600)
    hs = pg.evaluate("[...document.querySelectorAll('.acctbtn,.whenbtn')].map(e=>e.getBoundingClientRect().height)")
    ok('account and when rows are slimmer than before (47 / 46)', hs and max(hs) < 46, hs)
    ok('no page errors', not errs, errs)
    b.close()
print(sum(R), 'passed', len(R) - sum(R), 'failed')
sys.exit(0 if all(R) else 1)
