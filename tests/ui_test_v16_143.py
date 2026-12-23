"""v16.143: a touch tap on a transfer suggestion switches the entry to Transfer (also when an expense has the same name); the account list filters by category."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
KIND = "document.querySelector('[data-e=kind].on')?.dataset.v"
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True).new_page()
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    for text in ('BDO', 'BDO → Maribank'):
        pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(400)
        pg.click('#f-what'); pg.keyboard.type(text, delay=60); pg.wait_for_timeout(600)
        first = pg.locator('#sugg button').first
        check(f'{text}: the transfer is offered first', 'Transfer · BDO → Maribank' in first.inner_text())
        first.tap(); pg.wait_for_timeout(900)
        body = pg.locator('#f-what').evaluate("e=>e.closest('form').innerText")
        check(f'{text}: tapping it switches to Transfer', pg.evaluate(KIND) == 'transfer')
        check(f'{text}: accounts and amount come from history', 'BDO' in body and 'Maribank' in body and pg.input_value('#f-amount') != '')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelectorAll('.scrim').forEach(x=>x.remove())")
    pg.evaluate("import('/js/acctpicker.js').then(m=>m.openAccountPicker({title:'Account'},()=>{}))"); pg.wait_for_selector('#kindfilter', state='attached'); pg.wait_for_timeout(300)
    opts = pg.evaluate("[...document.querySelectorAll('#kindfilter option')].map(o=>o.textContent)")
    check('categories offered: %s' % opts, opts[0] == 'All categories' and 'Banks' in opts and 'E-wallets' in opts)
    total = pg.locator('#aclist [data-id]').count()
    for label, val, types in (('Banks', 'bank', ['bank']), ('E-wallets', 'ewallet', ['ewallet', 'ic']), ('Credit cards', 'card', ['card']), ('Crypto', 'crypto', ['crypto'])):
        if label not in opts: continue
        pg.evaluate("v=>{const s=document.querySelector('#kindfilter');s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))}", val); pg.wait_for_timeout(200)
        got = pg.evaluate("import('/js/core.js').then(c=>[...document.querySelectorAll('#aclist [data-id]')].map(r=>c.get().accounts.find(a=>a.id===r.dataset.id).type))")
        check(f'{label}: only those accounts ({len(got)} of {total})', got and all(t in types for t in got))
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
