# v16.68: Transfer entry: Fee selector stays inside the screen and amount row is not cramped, at 320, 360 and 402 px wide
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch()
    for W in (320, 360, 402):
        ctx = b.new_context(viewport={'width': W, 'height': 800}, service_workers='block'); pg = ctx.new_page()
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
        pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
        pg.click('[data-act=add]'); pg.wait_for_timeout(700); pg.click('.scrim [data-v=transfer]'); pg.wait_for_timeout(600)
        r = pg.evaluate("""()=>{const out=e=>[...e.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().right>innerWidth-8).map(x=>x.className);
          const a=document.querySelector('.amtrow .amtwrap').getBoundingClientRect(),i=document.querySelector('#f-amount').getBoundingClientRect(),c=document.querySelector('.amtrow .curwrap').getBoundingClientRect();
          return {fee:out(document.querySelector('.feebox')),amtW:a.width,inpW:i.width,stack:c.top>=a.bottom-1||c.left>=a.right-1,labTop:document.querySelector('.feehead .feelab').getBoundingClientRect().bottom<=document.querySelector('.feehead .segm').getBoundingClientRect().top+1}}""")
        ok('%dpx: fee options stay on screen %s' % (W, r['fee']), not r['fee'] and r['labTop'])
        pg.click('.feebox [data-v=pct]'); pg.wait_for_timeout(300)
        q = pg.evaluate("""()=>{const i=document.querySelector('.feedet > label.field').getBoundingClientRect(),w=document.querySelector('.feedet > .field:not(label)').getBoundingClientRect(),t=document.querySelector('.feedet > .pkbtn').getBoundingClientRect(),h=document.querySelector('.feehead .segm').getBoundingClientRect(),d=document.querySelector('.feedet').getBoundingClientRect();return {same:Math.abs(i.top-w.top)<4&&w.left>i.right-1,typeBelow:t.top>=Math.max(i.bottom,w.bottom)-1,gap:d.top-h.bottom,full:t.width>=d.width-2}}""")
        ok('%dpx: Fee %% and Fee Responsibility share a row, fee type full width below %s' % (W, q), q['same'] and q['typeBelow'] and q['full'])
        ok('%dpx: pills sit close to the fee fields (%d px)' % (W, q['gap']), 0 <= q['gap'] <= 16)
        ok('%dpx: amount input has room (%d px) and the currency is beside or below' % (W, r['inpW']), r['inpW'] >= 60 and r['stack'])
    b.close()
raise SystemExit(0 if all(R) else 1)
