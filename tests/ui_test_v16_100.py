# v16.100: idempotency fixes (Earn no re-stamp, single Save) and style guide without inline font-size
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
CSV = '/home/claude/Transactions.csv'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_timeout(2500)
    ok('version is 16.100 or later', pg.evaluate("import('/js/version.js').then(m=>{const v=m.versionText().split('.');return +v[0]===16&&+v[1]>=100})"))
    ok('line-spacing classes defined', pg.evaluate("""(()=>{const mk=c=>{const e=document.createElement('span');e.className='pv-type '+c;document.body.appendChild(e);const v=parseFloat(getComputedStyle(e).lineHeight)/parseFloat(getComputedStyle(e).fontSize);e.remove();return v};
      const a=mk('pv-lh-auto'),t=mk('pv-lh-tight'),y=mk('pv-lh-airy');return t<a&&a<y})()"""))
    ok('style guide has no inline font-size beyond the size preview', pg.evaluate("fetch('/js/styleguide.js').then(r=>r.text()).then(t=>(t.match(/style=\"font-size/g)||[]).length===0)"))
    ok('no script errors', not errs)
    b.close()

print('fails', R.count(False)); sys.exit(1 if False in R else 0)
