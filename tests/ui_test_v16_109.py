# v16.109: Name Map is useful: counts, a hub to start from, tap a name to move the map, try-a-name with category and reason, decide a link, mixed groups flagged
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.goto('http://localhost:8123/index.html#/settings'); pg.wait_for_selector('[data-act=nm-map]', state='attached'); pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); pg.wait_for_timeout(200)
    pg.click('[data-act=nm-map]'); pg.wait_for_selector('svg.namemap'); pg.wait_for_timeout(300)
    t = pg.inner_text('.sheet-body')
    ok('four counts at the top', all(w in t for w in ['Names', 'Groups', 'Mixed groups', 'To review']))
    ok('map has several names around the centre (a hub, not a pair)', pg.locator('svg.namemap circle').count() >= 4, pg.locator('svg.namemap circle').count())
    ok('names in the map are tappable', pg.locator('svg.namemap g[data-act=nm-focus]').count() >= 4)
    first = pg.inner_text('.sblock-head h3 >> nth=0')
    pg.locator('svg.namemap g[data-act=nm-focus] circle').nth(1).click(); pg.wait_for_timeout(300)
    ok('tapping a name moves the map', pg.inner_text('.sblock-head h3 >> nth=0') != first)
    ok('links list has strength and Decide', pg.locator('.lrow [data-act=nm-pick]').count() >= 1 and pg.locator('.lrow .track .fill').count() >= 1)
    pg.locator('.lrow [data-act=nm-pick]').first.click(); pg.wait_for_selector('#nmcmp2 .cmp'); ok('Decide opens Same / Related / Different', pg.locator('#nmcmp2 [data-act=nm-same]').count() == 1 and pg.locator('#nmcmp2 [data-act=nm-diff]').count() == 1)
    pg.locator('#nmcmp2 [data-act=nm-diff]').click(); pg.wait_for_selector('.nmnote', timeout=5000); ok('the map redraws with a saved note', 'Kept apart' in pg.inner_text('.nmnote'))
    pg.fill('#nmq', 'Life Tsukagoshi Annex'); pg.press('#nmq', 'Enter'); pg.wait_for_timeout(400)
    t = pg.inner_text('.sheet-body')
    ok('try-a-name gives a category and a reason', 'Would be filed as' in t and '%' in t and 'Life Tsukagoshi' in t)
    ok('try-a-name can compare in place', pg.locator('[data-act=nm-cmp]').count() == 1)
    ok('mixed groups are flagged', pg.locator('.lrow--bad .pill.warn').count() >= 1)
    ok('no horizontal scroll', pg.evaluate("document.querySelector('.sheet-body').scrollWidth <= document.querySelector('.sheet-body').clientWidth + 1"))
    ok('no page errors', not errs, errs)
    b.close()
print(sum(R), '/', len(R))
sys.exit(0 if all(R) else 1)
