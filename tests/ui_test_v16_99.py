# v16.99: coin logos and ticker badge, Investments tab mapping, Recent transactions filter tabs, tighter header, Trips and Events cards
import os, sys
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
CSV = '/home/claude/Transactions.csv'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_timeout(2500)
    # coins
    r = pg.evaluate("""async()=>{const c=await import('/js/curpicker.js');const known=['INJ','GALA','BERA','WLD','AXS','MNT','CAKE'].map(x=>c.curIcon(x));const miss=c.curIcon('OKB'),bgb=c.curIcon('BGB');
      const files=await Promise.all(['inj','gala','bera','wld','axs','mnt','cake'].map(n=>fetch('/vendor/coins/'+n+'.svg').then(r=>r.ok)));return {known:known.every(h=>h.includes('coinimg')),files:files.every(Boolean),miss,bgb}}""")
    ok('newly added coins use their logo and the files exist', r['known'] and r['files'])
    ok('no logo: ticker badge, up to 3 letters', 'coin tkr t3' in r['miss'] and '>OKB<' in r['miss'] and '>BGB<' in r['bgb'])
    # tab mapping Home -> Investments
    for home, sec in (('#/calendar', 'calendar'), ('#/accounts', 'accounts'), ('#/home', 'overview'), ('#/budget', 'overview')):
        pg.goto('http://localhost:8123/' + home); pg.wait_for_timeout(700)
        pg.evaluate("import('/js/invnav.js').then(m=>m.setSec('overview'))")
        pg.evaluate("document.body.insertAdjacentHTML('beforeend','<nav class=areasw><a id=toinv href=\"#/invest\">Investments</a></nav>')"); pg.evaluate("document.getElementById('toinv').click()"); pg.wait_for_timeout(900)
        got = pg.evaluate("import('/js/invnav.js').then(m=>m.INV.sec)")
        ok('switch from Home %s -> Investments %s (got %s)' % (home, sec, got), got == sec)
    # and back: Investments Calendar -> Home Calendar through the switch
    pg.evaluate("import('/js/invnav.js').then(m=>m.setSec('calendar'))"); pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(500)
    pg.evaluate("import('/js/invnav.js').then(m=>{m.setSec('calendar');window.dispatchEvent(new Event('sukli-render'))})"); pg.wait_for_timeout(500)
    pg.evaluate("document.body.insertAdjacentHTML('beforeend','<nav class=areasw><a id=tohome href=\"#/home\">Home</a></nav>')"); pg.evaluate("document.getElementById('tohome').click()"); pg.wait_for_timeout(700)
    ok('Investments Calendar -> Home Calendar', pg.evaluate("location.hash") == '#/calendar')
    pg.goto('http://localhost:8123/#/calendar'); pg.wait_for_timeout(500); pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(700)
    ok('a plain link to Investments still opens Overview', pg.evaluate("import('/js/invnav.js').then(m=>m.INV.sec)") == 'overview')
    # Recent transactions filter tabs
    pg.evaluate("(async()=>{const m=await import('/js/invnav.js');m.INV.plat='Bitget';m.setSec('platform');window.dispatchEvent(new Event('sukli-render'))})()"); pg.wait_for_timeout(900)
    pg.locator('[data-act=plat-tx]').first.click(); pg.wait_for_timeout(700)
    tabs = pg.locator('.sheet .txtab[data-act=inv-txf]'); ok('eight filter tabs with counts', tabs.count() == 8 and pg.locator('.sheet .txtab[data-act=inv-txf] small').count() == 8)
    ok('tabs sit in one line', pg.evaluate("(()=>{const t=[...document.querySelectorAll('.sheet .txtab[data-act=inv-txf]')].map(x=>Math.round(x.getBoundingClientRect().top));return new Set(t).size===1})()"))
    ok('no box around a tab', pg.evaluate("getComputedStyle(document.querySelector('.sheet .txtab')).borderTopWidth")=='0px')
    n_all = int(pg.locator('.sheet .txtab[data-act=inv-txf] small').nth(0).inner_text()); n_buy = int(pg.locator('.sheet .txtab[data-act=inv-txf] small').nth(1).inner_text())
    rows0 = pg.locator('.sheet .invtx .row').count()
    pg.locator('.sheet .txtab[data-v=buy]').click(); pg.wait_for_timeout(500)
    ok('Buy tab turns on and shows only its entries', pg.locator('.sheet .txtab.on[data-v=buy]').count() == 1 and 0 < pg.locator('.sheet .invtx .row').count() <= n_buy and n_buy < n_all)
    pg.keyboard.press('Escape')
    # spacing under header
    pg.evaluate("document.querySelector('.sheet .xbtn, .sheet [data-act=close]')?.click()"); pg.wait_for_timeout(400)
    gap = pg.evaluate("(()=>{const h=document.querySelector('.invpage > header.top'),a=document.querySelector('.invpage .invact');if(!h||!a)return -1;return Math.round(a.getBoundingClientRect().top-h.getBoundingClientRect().bottom)})()")
    ok('Update price row and the buttons under it are close (%spx)' % gap, 0 <= gap <= 14)
    # Trips
    pg.goto('http://localhost:8123/#/trips'); pg.wait_for_timeout(1500)
    n = pg.locator('.tripcard').count(); ok('trip cards (%d), each a raised card with its own edge' % n, n >= 2 and pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.tripcard')).borderLeftWidth)") >= 3)
    ok('cards are separated (gap between two cards)', pg.evaluate("(()=>{const c=document.querySelectorAll('.tripcard');return c[1].getBoundingClientRect().top-c[0].getBoundingClientRect().bottom>=8})()"))
    ok('year heading, kind tag and cost', pg.locator('.tripyear .sect').count() >= 1 and pg.locator('.tripkind').count() == n and pg.locator('.tripamt b').count() == n)
    ok('events and trips use different colours', pg.evaluate("(()=>{const e=document.querySelector('.tripcard.is-event'),t=document.querySelector('.tripcard.is-trip');return !e||!t||getComputedStyle(e).borderLeftColor!==getComputedStyle(t).borderLeftColor})()"))
    ok('no script errors', not errs); print(errs)
    b.close()
print('ALL %d / %d' % (sum(R), len(R)))
sys.exit(0 if all(R) else 1)
