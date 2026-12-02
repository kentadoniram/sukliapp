from tests.invnavhelp import go_invest
# v16.67: market tab pills (All / Earn / Spot) are never a near-black fill, and the selected one is the accent, in light and dark
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
JS = """()=>{const L=s=>{const m=s.match(/[\\d.]+/g).map(Number);const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return {l:.2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2]),a:m[3]===undefined?1:m[3]}};
 return [...document.querySelectorAll('.mktbar .wtab')].map(e=>{const cs=getComputedStyle(e);return {t:e.textContent.trim(),on:e.classList.contains('on'),bg:L(cs.backgroundColor),fg:L(cs.color)}})}"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('light', 'dark'):
        ctx = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block', color_scheme=theme); pg = ctx.new_page()
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
        pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.marketTabs=[{id:'m1',name:'Earn',ids:[]},{id:'m2',name:'Spot',ids:[]}]})})()""")
        pg.wait_for_timeout(2500); pg.evaluate("localStorage.setItem('sukli-look', JSON.stringify({theme:'%s'}))" % theme); pg.reload(); pg.wait_for_timeout(1000)
        pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
        go_invest(pg, None, 900, 'overview'); pg.click('.mktbar .wtab:has-text("Earn")'); pg.wait_for_timeout(500)
        t = pg.evaluate(JS)
        off = [x for x in t if not x['on']]; on = [x for x in t if x['on']]
        ok(theme + ': unselected tabs are not filled (or not black) %s' % [(x['t'], round(x['bg']['l'], 3), x['bg']['a']) for x in off], all(x['bg']['a'] < .5 or x['bg']['l'] > .02 for x in off))
        ok(theme + ': selected tab is the accent fill with readable text', len(on) == 1 and on[0]['bg']['a'] > .9 and abs(on[0]['bg']['l'] - on[0]['fg']['l']) > .25)
    b.close()
raise SystemExit(0 if all(R) else 1)
