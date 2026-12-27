# v16.162: Backup Reminder labels sit above their boxes, so nothing runs into the next label
import sys
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (393, 320):
        pg = b.new_page(viewport={'width': w, 'height': 800}, device_scale_factor=2, service_workers='block'); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
        pg.evaluate("location.hash='#/settings'"); pg.wait_for_selector('.bkrow', state='attached'); pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); pg.wait_for_timeout(500)
        g = pg.evaluate("""(()=>{const r=e=>e.getBoundingClientRect();const [a,z]=document.querySelector('.bkrow').querySelectorAll('.field');
          const box=f=>f.querySelector('.pkbtn')||f.querySelector('input');const lab=f=>f.querySelector('span,label');
          return {above:[a,z].every(f=>r(lab(f)).bottom<=r(box(f)).top+1),gap:r(box(z)).left-r(box(a)).right,level:Math.abs(r(box(a)).bottom-r(box(z)).bottom),fit:r(box(z)).right<=innerWidth}})()""")
        ok(f'{w}: labels are above their boxes', g['above'], g); ok(f'{w}: boxes are apart, level and on screen', g['gap'] >= 6 and g['level'] <= 3 and g['fit'], g)
        pg.locator('.bkrow').first.locator('xpath=..').screenshot(path=f'/tmp/claude-0/bk{w}.png')
        ok(f'{w}: no script errors', not errs, errs); pg.close()
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
