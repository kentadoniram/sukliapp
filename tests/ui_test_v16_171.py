"""v16.171: on phones from 360px the bell and eye sit on the title row; the Home graph is a clear, taller line."""
from playwright.sync_api import sync_playwright

FAILS = []


def ok(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f' {extra}' if extra and not cond else ''))
    if not cond:
        FAILS.append(name)


ROW = """(()=>{const h=[...document.querySelectorAll('#view header.top, header.top')].find(e=>e.offsetHeight);
const mid=e=>{const r=e.getBoundingClientRect();return r.y+r.height/2};
const b=h.querySelector('.burger'),it=[...h.querySelectorAll('[data-act=eye],.bellbtn,.mscard')].filter(e=>e.offsetHeight);
const boxes=[...h.querySelectorAll('.burger,.areatitle.on,h1,.areatitle,[data-act=eye],.bellbtn,.mscard,.helpbtn')].filter(e=>e.offsetHeight&&!e.closest('.mscard:not(:scope)')).map(e=>e.getBoundingClientRect());
return {n:it.length, one:it.every(e=>Math.abs(mid(e)-mid(b))<8), inside:boxes.every(r=>r.left>=0&&r.right<=innerWidth+.5)}})()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for width in (360, 384, 392, 402, 412):
        pg = b.new_page(viewport={'width': width, 'height': 850}, has_touch=True, is_mobile=True, service_workers='block')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://localhost:8123/')
        pg.wait_for_selector('#first-file', state='attached')
        pg.set_input_files('#first-file', '/home/claude/Transactions.csv')
        pg.wait_for_selector('#setup', timeout=30000)
        pg.click('#setup .btn')
        pg.wait_for_timeout(900)
        pg.evaluate("location.hash='#/home'")
        pg.wait_for_timeout(4000)
        r = pg.evaluate(ROW)
        ok(f'{width}: bell, eye and month share the title row', r['n'] == 3 and r['one'], r)
        ok(f'{width}: nothing in the header runs off the screen', r['inside'], r)
        for view in ('ledger', 'accounts', 'calendar'):
            pg.evaluate(f"location.hash='#/{view}'")
            pg.wait_for_timeout(1500)
            ok(f'{width} {view}: page does not scroll sideways', pg.evaluate('document.documentElement.scrollWidth') <= width)
            ok(f'{width} {view}: header stays on screen', pg.evaluate(ROW)['inside'])
        pg.evaluate("location.hash='#/home'")
        pg.wait_for_timeout(1500)
        line = pg.evaluate("""(()=>{const s=document.querySelector('.main-home-card .sc-spark'),c=getComputedStyle(s.querySelector('.sk-line'));return [s.getBoundingClientRect().height, parseFloat(c.opacity), parseFloat(c.strokeWidth)]})()""")
        ok(f'{width}: the graph is tall and its line is clear', line[0] >= 80 and line[1] >= .8 and line[2] >= 2, line)
        ok(f'{width}: no page errors', not errs, errs)
        pg.close()
    b.close()
print('FAILS:', len(FAILS))
