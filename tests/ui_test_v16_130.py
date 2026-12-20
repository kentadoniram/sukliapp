# v16.130: typing an item name keeps the keyboard open (focus stays in the field) even with several rows
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(300)
    pg.fill('#f-what','Groceries'); pg.fill('#f-amount','900')
    pg.click('[data-e=items-on]'); pg.wait_for_selector('#itemlist .item'); pg.wait_for_timeout(300)
    for i in range(6):
        pg.evaluate("document.querySelector('[data-e=item-add]')&&document.querySelector('[data-e=item-add]').click()"); pg.wait_for_timeout(150)
    n=pg.locator('#itemlist .item').count(); ok(f'several rows ({n})', n>=4)
    first=pg.locator('#itemlist .item .in-n').first; first.click()
    kept=True
    for ch in 'Chicken breast fillet':
        pg.keyboard.type(ch); pg.wait_for_timeout(120)
        same=pg.evaluate("(()=>{const a=document.activeElement;return !!a&&a.classList.contains('in-n')&&a===document.querySelector('#itemlist .item .in-n')})()")
        kept=kept and same
    ok('the first item name keeps focus on every character', kept)
    ok('the full text was typed', first.input_value()=='Chicken breast fillet')
    ok('no page errors', not errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
