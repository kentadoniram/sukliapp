# v16.164: category tiles line up, names are centred and a long one stays on one line
import sys
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (393, 320):
        pg = b.new_page(viewport={'width': w, 'height': 1200}, has_touch=True, is_mobile=True, service_workers='block'); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
        pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode='advanced'});const m=await import('/js/entry.js');m.openEntry({kind:'income'})})()"); pg.wait_for_selector('#catrow .cattile'); pg.wait_for_timeout(1500)
        g = pg.evaluate("""(()=>{const t=[...document.querySelectorAll('#catrow .cattiles:not(.grptiles) .cattile')];t[1].querySelector('span').textContent='Reimbursement';
          const rows={};t.forEach(e=>{const k=Math.round(e.getBoundingClientRect().top);(rows[k]??=new Set()).add(Math.round(e.querySelector('i').getBoundingClientRect().top))});
          const s=t[1].querySelector('span');return {level:Object.values(rows).every(v=>v.size===1),
          centred:t.every(e=>{const i=e.querySelector('i').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(e.querySelector('span'));const q=r.getBoundingClientRect();return Math.abs(i.x+i.width/2-q.x-q.width/2)<2}),
          lines:Math.round(s.getBoundingClientRect().height/parseFloat(getComputedStyle(s).lineHeight==='normal'?parseFloat(getComputedStyle(s).fontSize)*1.3:getComputedStyle(s).lineHeight))}})()""")
        ok(f'{w}: icons in a row are level', g['level'], g); ok(f'{w}: names sit under the middle of their icon', g['centred'], g); ok(f'{w}: Reimbursement is one line', g['lines'] == 1, g); ok(f'{w}: no script errors', not errs, errs); pg.close()
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
