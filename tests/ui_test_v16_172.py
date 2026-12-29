# v16.172: PACF, chi-square, ANOVA, Pareto/ABC and the plain-language Significance Report in Cash Flow > Statistics.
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
    pg.evaluate("location.hash='#/cashflow'"); pg.wait_for_selector('[data-act=cf-view][data-v=stats]'); pg.click('[data-act=cf-view][data-v=stats]'); pg.wait_for_selector('[data-sec=st-sig]')
    for sec in ('st-sig', 'st-anova', 'st-chi', 'st-abc', 'st-auto'): check(f'{sec} drawn', pg.locator(f'[data-sec={sec}]').count() == 1)
    sig = pg.locator('[data-sec=st-sig]').text_content()
    check('report counts the tested patterns', 'tested pattern' in sig)
    check('every finding has a verdict and a sentence', pg.evaluate("[...document.querySelectorAll('.sig')].every(e=>e.querySelector('.sigstate').textContent && e.querySelector('p').textContent.length>20)") and pg.locator('.sig').count() >= 6)
    check('report explains p', 'less than 1 time in 20' in sig)
    check('no broken numbers', not any(x in pg.inner_text('body') for x in ('NaN', 'undefined', 'Infinity')))
    check('PACF column', 'PACF' in pg.locator('[data-sec=st-auto] thead').first.text_content())
    check('ANOVA lists seven days', pg.locator('[data-sec=st-anova] tbody tr').count() == 7)
    check('chi-square shows the p value', 'p-value' in pg.locator('[data-sec=st-chi]').text_content())
    abc = pg.locator('[data-sec=st-abc]')
    check('ABC has three classes', all(f'Class {c}' in abc.text_content() for c in 'ABC'))
    pg.click('[data-act=st-abc][data-v=name]'); pg.wait_for_timeout(600)
    check('ABC can rank by name', 'names' in abc.text_content())
    for w in (393, 320):
        pg.set_viewport_size({'width': w, 'height': 850}); pg.wait_for_timeout(300)
        check(f'no sideways scroll at {w}', pg.evaluate("document.documentElement.scrollWidth") <= w)
    check('no page errors', not errs)
    b.close()
print('FAILED' if fails else 'ALL PASSED', fails)
