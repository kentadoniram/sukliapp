"""v16.165: accounts and entries are two lines, so names are not cut and nothing is cramped."""
from playwright.sync_api import sync_playwright

FAILS = []


def ok(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f' {extra}' if extra and not cond else ''))
    if not cond:
        FAILS.append(name)


ACCT = """(()=>{const r=[...document.querySelectorAll('.row.acct:not(.hold)')].filter(e=>e.offsetHeight);
return {n:r.length, under:r.every(e=>e.querySelector('.ramt').getBoundingClientRect().top >= e.querySelector('.rmain strong').getBoundingClientRect().bottom-1),
right:r.every(e=>Math.abs(e.getBoundingClientRect().right - parseFloat(getComputedStyle(e).paddingRight) - e.querySelector('.ramt').getBoundingClientRect().right) < 2),
cut:r.filter(e=>{const s=e.querySelector('.rmain strong');return s.scrollWidth>s.clientWidth+1}).length}})()"""
TX = """(()=>{const r=[...document.querySelectorAll('.row.txrow')].filter(e=>e.offsetHeight).slice(0,30);
const box=(e,q)=>e.querySelector(q).getBoundingClientRect(), mid=(b)=>b.top+b.height/2;
return {n:r.length, beside:r.every(e=>Math.abs(mid(box(e,'.ramt > b'))-mid(box(e,'.rmain strong')))<4 && box(e,'.rmain strong').right <= box(e,'.ramt > b').left+1),
apart:r.every(e=>[...e.querySelectorAll('.ramt > small')].every(s=>box(e,'.rmain > strong + small').right <= s.getBoundingClientRect().left+1))}})()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for width in (393, 320):
        pg = b.new_page(viewport={'width': width, 'height': 750}, has_touch=True, is_mobile=True, service_workers='block')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://localhost:8123/')
        pg.wait_for_selector('#first-file', state='attached')
        pg.set_input_files('#first-file', '/home/claude/Transactions.csv')
        pg.wait_for_selector('#setup', timeout=30000)
        pg.click('#setup .btn')
        pg.wait_for_timeout(900)
        for mode in ('simple', 'advanced'):
            pg.evaluate("async(m)=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode=m})}", mode)
            for view, js in (('accounts', ACCT), ('ledger', TX)):
                pg.evaluate(f"location.hash='#/{view}'")
                pg.wait_for_timeout(2000)
                r = pg.evaluate(js)
                at = f'{width} {mode} {view}'
                ok(f'{at}: rows shown', r['n'] > 0, r)
                if view == 'accounts':
                    ok(f'{at}: amount sits under the name', r['under'], r)
                    ok(f'{at}: no name is cut', r['cut'] == 0, r)
                    ok(f'{at}: the amount is on the right side', r['right'], r)
                else:
                    ok(f'{at}: amount sits beside the name', r['beside'], r)
                    ok(f'{at}: detail and converted value do not collide', r['apart'], r)
                ok(f'{at}: page does not scroll sideways', pg.evaluate('document.documentElement.scrollWidth') <= width)
        ok(f'{width}: no page errors', not errs, errs)
        pg.close()
    b.close()
print('FAILS:', len(FAILS))
