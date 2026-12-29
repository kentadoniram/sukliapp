# v16.173: in lists an entry is name, one detail line and amount; the balance and effect lines show when it is tapped.
from playwright.sync_api import sync_playwright

CSV = '/home/claude/Transactions.csv'
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.clock.set_fixed_time('2026-10-23T12:00:00+08:00')
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("location.hash='#/ledger'"); pg.wait_for_selector('.row.txrow'); pg.wait_for_timeout(1500)
    vis = lambda sel: pg.evaluate("s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).length", sel)
    check('no balance or effect lines in the list', vis('.row.txrow .eff') == 0 and vis('.row.txrow small.bal') == 0)
    heights = pg.evaluate("[...document.querySelectorAll('.row.txrow')].slice(0,20).map(e=>e.getBoundingClientRect().height)")
    check(f'rows are compact (tallest {max(heights):.0f}px)', max(heights) <= 90)
    for kind, label in (('Transfer', 'From · '), ('Expense', 'Before and after this entry')):
        pg.click(f"[data-act=f-filter][data-v={kind.lower()}]") if pg.locator(f"[data-act=f-filter][data-v={kind.lower()}]").count() else pg.get_by_role('button', name=kind, exact=True).first.click()
        pg.wait_for_timeout(1200); pg.locator('.row.txrow').first.click(); pg.wait_for_selector('.evw')
        txt = pg.locator('.evw').inner_text()
        check(f'{kind}: tap shows balances', 'Balances' in txt and '→' in txt and label in txt)
        check(f'{kind}: tap says what it did', ('Moved' in txt or 'Trade' in txt) if kind == 'Transfer' else 'recorded' in txt)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    pg.evaluate("location.hash='#/ledger'"); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'),m=await import('/js/accpage.js');const a=c.get().accounts.find(x=>!x.deleted&&x.type==='bank');const t=c.stamp({id:'int1',kind:'income',amount:8,gross:10,tax:2,taxPct:20,cur:a.cur,fx:1,date:'2026-10-20 00:00:00',name:'Interest',acct:a.id,auto:true});c.commit(d=>d.txs.push(t));m.openInterestDetail(t)})()"); pg.wait_for_timeout(900)
    check('interest view shows balances', pg.locator('.sheet').count() > 0 and 'Balances' in pg.locator('.sheet').last.inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    check('no page errors', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
