# v16.119: entry card tints are readable and distinct (light and dark), Debt and Lent have their own colours, Transfer rows are evenly spaced
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
LUM="""(c)=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const x=cv.getContext('2d',{colorSpace:'srgb'});x.fillStyle=c;x.fillRect(0,0,1,1);const m=x.getImageData(0,0,1,1).data;const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])}"""
def ratio(a,b):
    hi,lo=max(a,b),min(a,b); return (hi+.05)/(lo+.05)
for scheme in ['light','dark']:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':1400},service_workers='block',color_scheme=scheme); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.click('.fab'); pg.wait_for_selector('#entry'); pg.wait_for_timeout(300)
    bgs={}
    for k in ['expense','income','transfer','debt','lent']:
        pg.click(f'#seg [data-e=kind][data-v={k}]'); pg.wait_for_timeout(450)
        bg,ink,ek=pg.evaluate("(()=>{const s=document.querySelector('#entry').closest('.sheet');return [getComputedStyle(s).backgroundColor,getComputedStyle(document.querySelector('#entry .field > span, #entry label')).color,s.dataset.ek]})()")
        bgs[k]=bg; L=lambda c: pg.evaluate("("+LUM+")('"+c+"')")
        ok(f'{scheme} {k}: card has its own type', ek==k)
        ok(f'{scheme} {k}: labels stay readable on the tint (>= 4.5:1)', ratio(L(bg),L(ink))>=4.5)
        if k=='transfer':
            g=pg.evaluate("""(()=>{const f=document.querySelector('#entry');const o=[];let prev=null;for(const el of f.children){const r=el.getBoundingClientRect();if(r.height<1)continue;if(prev!==null)o.push(Math.round(r.top-prev));prev=r.bottom}return o.slice(2)})()""")
            ok(f'{scheme} transfer: rows are evenly spaced {g}', max(g)-min(g)<=1)
            h=pg.evaluate("[...document.querySelectorAll('#acctrow .acctbtn')].map(e=>Math.round(e.getBoundingClientRect().height))")
            ok(f'{scheme} transfer: From and To boxes are the same height {h}', len(h)==2 and h[0]==h[1])
            sw=pg.evaluate("(()=>{const s=document.querySelector('.swapbtn').getBoundingClientRect(),a=document.querySelector('#acctrow .acctbtn').getBoundingClientRect();return Math.abs((s.top+s.height/2)-(a.top+a.height/2))})()")
            ok(f'{scheme} transfer: swap button is centred on the boxes', sw<=2)
    ok(f'{scheme}: five different card colours', len(set(bgs.values()))==5)
    pg.click('#seg [data-e=kind][data-v=transfer]'); pg.wait_for_timeout(300)
    cols=pg.evaluate("[...document.querySelectorAll('.segloan button')].map(e=>getComputedStyle(e).backgroundColor+'|'+getComputedStyle(e).color)")
    ok(f'{scheme}: Debt and Lent buttons have different colours', len(cols)==2 and cols[0]!=cols[1])
    ok(f'{scheme}: no page errors', not errs); print(errs[:3])
    b.close()
print('fails',res.count(False)); raise SystemExit(1 if False in res else 0)
