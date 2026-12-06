import sys, json, re
from playwright.sync_api import sync_playwright
sys.path.insert(0,'tests')
from invnavhelp import go_invest
JS="""(sel)=>{
 const P=(s)=>{const m=s.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const a=m[1].split(/[, \\/]+/).map(Number);return {r:a[0],g:a[1],b:a[2],a:a.length>3?a[3]:1}};
 const L=(c)=>{const f=(v)=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
 const under=(e)=>{let n=e;while(n){const c=P(getComputedStyle(n).backgroundColor);if(c&&c.a>.5)return c;n=n.parentElement}return {r:255,g:255,b:255,a:1}};
 const cr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 return [...document.querySelectorAll(sel)].filter(e=>e.offsetParent&&e.getBoundingClientRect().width>20&&e.getBoundingClientRect().height>14).map((e,i)=>{const r=e.getBoundingClientRect();return {i,cls:(e.className||'').toString().slice(0,40),txt:(e.innerText||e.getAttribute('aria-label')||'').slice(0,24).replace(/\\n/g,' '),x:r.left+r.width/2,y:r.top+r.height/2}})}"""
ST="""(args)=>{const [sel,i]=args;const e=[...document.querySelectorAll(sel)].filter(e=>e.offsetParent&&e.getBoundingClientRect().width>20&&e.getBoundingClientRect().height>14)[i];if(!e)return null;
 const P=(s)=>{const m=s.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const a=m[1].split(/[, \\/]+/).map(Number);return {r:a[0],g:a[1],b:a[2],a:a.length>3?a[3]:1}};
 const L=(c)=>{const f=(v)=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
 const under=(n)=>{while(n){const c=P(getComputedStyle(n).backgroundColor);if(c&&c.a>.5)return c;n=n.parentElement}return {r:255,g:255,b:255,a:1}};
 const cr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 const cs=getComputedStyle(e),bg=under(e),fg=P(cs.color);return {bg:cs.backgroundColor,fg:cs.color,cr:fg?cr(fg,bg):null,filter:cs.filter,op:cs.opacity}}"""
def sweep(pg,name,sel='button, a.btn, a[data-act], [role=button], .btn, .row, label.chip',out=None):
    els=pg.evaluate(JS,sel)[:70]
    for e in els:
        i=e['i']
        pg.mouse.move(2,2); pg.wait_for_timeout(40)
        a=pg.evaluate(ST,[sel,i])
        if not a: continue
        pg.mouse.move(e['x'],e['y']); pg.wait_for_timeout(120)
        b=pg.evaluate(ST,[sel,i])
        if not b: continue
        if a['cr'] and b['cr'] and (b['cr']<2.6 and b['cr']<a['cr']-0.8):
            out.append((name,e['cls'],e['txt'],a['bg'],b['bg'],round(a['cr'],1),round(b['cr'],1)))
if __name__=='__main__':
    mode=sys.argv[1]; res=[]
    with sync_playwright() as p:
        b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},service_workers='block',color_scheme=mode); pg=ctx.new_page()
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
        pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
        for design in ('theme1','legacy'):
            pg.evaluate("d=>{try{const l=JSON.parse(localStorage.getItem('sukli-look')||'{}');l.design=d;localStorage.setItem('sukli-look',JSON.stringify(l))}catch(e){}}",design); pg.reload(); pg.wait_for_timeout(1500)
            sweep(pg,design+' home',out=res)
            pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT.menu()})()"); pg.wait_for_timeout(500); sweep(pg,design+' drawer',out=res)
            pg.evaluate("document.querySelector('.drawer [aria-label=\"Close menu\"]').click()"); pg.wait_for_timeout(300)
            pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT['scan-menu']()})()"); pg.wait_for_timeout(500); sweep(pg,design+' scan',out=res); pg.keyboard.press('Escape'); pg.evaluate("document.querySelectorAll('.sheet,.scrim').forEach(x=>x.remove())")
            for sec,pl in [('overview',None),('platform','Binance'),('calendar',None),('accounts',None)]:
                go_invest(pg,pl,1000,sec); sweep(pg,design+' inv-'+sec,out=res)
            for h in ('#/accounts','#/analytics','#/settings','#/calendar','#/debts'):
                pg.goto('http://localhost:8123/'+h); pg.wait_for_timeout(1200); sweep(pg,design+' '+h,out=res)
            pg.goto('http://localhost:8123/#/'); pg.wait_for_timeout(800)
            pg.evaluate("(async()=>{(await import('/js/entry.js')).openEntry && (await import('/js/entry.js')).openEntry({})})()"); pg.wait_for_timeout(800); sweep(pg,design+' entry',out=res)
    seen=set()
    for r in res:
        k=(r[1],r[3],r[4])
        if k in seen: continue
        seen.add(k); print(r)
    print('flagged',len(res))
