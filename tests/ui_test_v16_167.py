"""v16.167: Simple Home is a spending card with shortcuts, latest entries, a 7-day line and top spending; Settings has no long paragraphs."""
from playwright.sync_api import sync_playwright

FAILS = []


def ok(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f' {extra}' if extra and not cond else ''))
    if not cond:
        FAILS.append(name)


with sync_playwright() as p:
    b = p.chromium.launch()
    for width, scheme in ((393, 'light'), (320, 'dark')):
        pg = b.new_page(viewport={'width': width, 'height': 800}, has_touch=True, is_mobile=True, color_scheme=scheme, service_workers='block')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.clock.set_fixed_time('2026-10-22T12:00:00')
        pg.goto('http://localhost:8123/')
        pg.wait_for_selector('#first-file', state='attached')
        pg.set_input_files('#first-file', '/home/claude/Transactions.csv')
        pg.wait_for_selector('#setup', timeout=30000)
        pg.click('#setup .btn')
        pg.wait_for_timeout(900)
        pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode='simple'})}")
        pg.evaluate("location.hash='#/home'")
        pg.wait_for_selector('.calmcard')
        pg.wait_for_timeout(5000)
        at = f'{width} {scheme}'
        ok(f'{at}: the chart and the eye are inside the card', pg.locator('.calmcard .calmweek').count() == 1 and pg.locator('.calmcard [data-act=eye]').count() == 1 and pg.locator('#view header [data-act=eye]').count() == 0)
        ok(f'{at}: day of the month and days left', pg.inner_text('.calmprog').split() == 'Day 22 of 31 9 days left'.split(), pg.inner_text('.calmprog'))
        pg.click('.calmcard [data-act=eye]')
        pg.wait_for_timeout(800)
        ok(f'{at}: the eye hides the amount', '71,943' not in pg.inner_text('.calmcard'))
        pg.click('.calmcard [data-act=eye]')
        pg.wait_for_timeout(800)
        ok(f'{at}: four shortcuts', pg.locator('.calmact').count() == 4)
        ok(f'{at}: latest is short', pg.locator('.calmrows .row').count() == 2)
        ok(f'{at}: seven days', pg.locator('.calmdays button').count() == 7)
        ok(f'{at}: the days are a shaded smooth line', pg.locator('.calmweek .sc-spark .sk-area').count() == 1 and 'C' in pg.locator('.calmweek .sk-line').get_attribute('d') and pg.locator('.calmweek .sc-spark').bounding_box()['height'] > 60)
        ok(f'{at}: the amount is centred', pg.evaluate("(()=>{const c=document.querySelector('.calmcard'),a=c.querySelector('.calmamt');return getComputedStyle(a).textAlign==='center'&&parseFloat(getComputedStyle(a).fontSize)<36})()"))
        ok(f'{at}: the month is written short', pg.inner_text('.mscard h1').strip() == 'Oct 2026', pg.inner_text('.mscard h1'))
        ok(f'{at}: detail and amount share a line', pg.evaluate("""[...document.querySelectorAll('.calmrows .row')].every(r=>{const base=e=>{const i=document.createElement('i');i.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';e.prepend(i);const y=i.getBoundingClientRect().bottom;i.remove();return y};return Math.abs(base(r.querySelector('.rmain > strong + small'))-base(r.querySelector('.ramt b')))<=1.5})"""))
        ok(f'{at}: up to four spending tiles', 0 < pg.locator('.calmcat').count() <= 4)
        ok(f'{at}: page does not scroll sideways', pg.evaluate('document.documentElement.scrollWidth') <= width)
        before = pg.inner_text('.calmweek .calmhead')
        pg.locator('.calmdays button').nth(1).click()
        after = pg.inner_text('.calmweek .calmhead')
        ok(f'{at}: tapping a day shows that day', before != after and pg.locator('.calmdays button').nth(1).get_attribute('aria-pressed') == 'true', (before, after))
        mid = lambda s: (lambda r: r['x'] + r['width'] / 2)(pg.locator(s).bounding_box())
        ok(f'{at}: the dot sits over the picked day', abs(mid('.calmweek .sk-dot') - mid('.calmdays button.on')) < 8, (mid('.calmweek .sk-dot'), mid('.calmdays button.on')))
        box = pg.locator('.calmweek .sc-spark').bounding_box()
        pg.mouse.move(box['x'] + box['width'] - 2, box['y'] + box['height'] / 2)
        ok(f'{at}: pointing at the line tells that day', pg.locator('.calmweek .sk-tip').is_visible() and 'Today' in pg.inner_text('.calmweek .sk-tip'))
        pg.mouse.move(2, 2)
        pg.wait_for_timeout(300)
        ok(f'{at}: the dot returns to the picked day', abs(mid('.calmweek .sk-dot') - mid('.calmdays button.on')) < 8)
        pg.click('.calmact[data-k=income]')
        pg.wait_for_selector('#f-amount')
        ok(f'{at}: Income opens an income entry', pg.evaluate("!!document.querySelector('.sheet [aria-pressed=true], .sheet .on') && /income/i.test(document.querySelector('.sheet .on, .sheet [aria-pressed=true]').textContent)"))
        ok(f'{at}: the amount is large', pg.evaluate("parseFloat(getComputedStyle(document.querySelector('#f-amount')).fontSize)") >= 30)
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(500)
        pg.evaluate("location.hash='#/settings'")
        pg.wait_for_selector('[data-act=set-mode]', state='attached')
        pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true)")
        ok(f'{at}: no paragraphs in Look and Feel', pg.evaluate("![...document.querySelectorAll('[data-sgroup=look] p.hint')].some(e=>e.offsetHeight)"))
        ok(f'{at}: no page errors', not errs, errs)
        pg.close()
    b.close()
print('FAILS:', len(FAILS))
