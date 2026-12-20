# v16.129: kind buttons readable on a plain sheet; typing an account name then picking an account switches to Transfer
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
def lum(rgb):
    v=[int(x) for x in rgb.replace('rgb(','').replace(')','').split(',')[:3]]
    f=lambda c:(c/255/12.92) if c/255<=.03928 else (((c/255)+.055)/1.055)**2.4
    return .2126*f(v[0])+.7152*f(v[1])+.0722*f(v[2])
def cr(a,b):
    x,y=sorted([lum(a),lum(b)],reverse=True); return (x+.05)/(y+.05)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push({id:'zbdo',name:'BDO Test',type:'bank',cur:c.HOME,include:true,opening:5000},{id:'zgc',name:'GCash Test',type:'ewallet',cur:c.HOME,include:true,opening:900})})})()""")
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(800)
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(300)
    bg=lambda sel:pg.evaluate("s=>{let e=document.querySelector(s);return getComputedStyle(e).backgroundColor}",sel)
    col=lambda sel:pg.evaluate("s=>getComputedStyle(document.querySelector(s)).color",sel)
    for k in ['expense','income','transfer']:
        pg.click(f'[data-e=kind][data-v={k}]'); pg.wait_for_timeout(300)
        for d in ['debt','lent']:
            sel=f'[data-e=kind][data-v={d}]'; bgc=bg(sel)
            ok(f'{k} selected: {d} is white with readable text', bgc=='rgb(255, 255, 255)' and cr(col(sel),bgc)>=7)
    for d in ['debt','lent']:
        pg.click(f'[data-e=kind][data-v={d}]'); pg.wait_for_timeout(300)
        sel=f'[data-e=kind][data-v={d}]'; ok(f'{d} selected: white text on its colour', cr(col(sel),bg(sel))>=4.5)
    # name an account, then pick an account
    pg.click('[data-e=kind][data-v=expense]'); pg.wait_for_timeout(300)
    pg.fill('#f-what','BDO Test'); pg.fill('#f-amount','100'); pg.wait_for_timeout(300)
    pg.evaluate("const s=document.querySelector('#f-acct');s.value='zgc';s.dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(500)
    ok('now a Transfer', pg.locator('[data-e=kind][data-v=transfer].on').count()==1)
    ok('From GCash, To BDO', pg.evaluate("document.querySelector('#f-acct').value")=='zgc' and pg.evaluate("document.querySelector('#f-to').value")=='zbdo')
    # a normal name stays an expense
    pg.click('[data-e=kind][data-v=expense]'); pg.wait_for_timeout(300)
    pg.fill('#f-what','Coffee'); pg.evaluate("const s=document.querySelector('#f-acct');s.value='zbdo';s.dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(400)
    ok('Coffee stays an expense', pg.locator('[data-e=kind][data-v=expense].on').count()==1)
    ok('no page errors', not errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
