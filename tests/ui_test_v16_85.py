# v16.85: Add Investment row sizes, no white hover on the drawer Scan button (light mode), a hover contrast sweep
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
from invnavhelp import go_invest
from hover_sweep import sweep
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},service_workers='block',color_scheme='light'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    for sec,pl in [('accounts',None),('overview',None),('platform','Binance')]:
        go_invest(pg,pl,1000,sec)
        r=pg.evaluate("[...document.querySelectorAll('.invact > .btn, .invact > .navjump')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.height*10)/10,Math.round((r.top+r.height/2)*2)/2]})")
        ok('%s: the buttons in the action row are one height %s'%(sec,r), len(r)>=2 and len({x[0] for x in r})==1, r)
        rows={}
        for h,c in r: rows.setdefault(c,0)
        ok('%s: and share a centre line per row'%sec, all(abs(a[1]-b2[1])<1 or abs(a[1]-b2[1])>20 for a in r for b2 in r))
    pg.goto('http://localhost:8123/#/'); pg.wait_for_timeout(800)
    pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT.menu()})()"); pg.wait_for_selector('.dscanbtn'); pg.wait_for_timeout(400)
    st="(()=>{const c=getComputedStyle(document.querySelector('.dscanbtn'));return [c.backgroundColor,c.color]})()"
    a=pg.evaluate(st); pg.hover('.dscanbtn'); pg.wait_for_timeout(300); h=pg.evaluate(st)
    ok('Scan keeps its blue background on hover (light mode) %s -> %s'%(a[0],h[0]), h[0]==a[0] or h[0].startswith('rgb(29') or h[0].startswith('rgb(3') , h)
    out=[]; sweep(pg,'drawer',out=out); ok('no button in the drawer loses contrast on hover %s'%out, not out)
    pg.evaluate("document.querySelector('.drawer [aria-label=\"Close menu\"]').click()"); pg.wait_for_timeout(300)
    pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT['scan-menu']()})()"); pg.wait_for_selector('.scanpick'); pg.wait_for_timeout(400)
    out=[]; sweep(pg,'scan',out=out); ok('Read PASMO and Scan Receipt keep their look on hover %s'%out, not out)
    ok('no page errors %s'%errs, not errs)
print('fails',res.count(False))
