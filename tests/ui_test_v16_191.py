# 16.191: nothing runs past its card or the screen edge, at small and large phone widths and with large text
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
JS="""(()=>{const out=new Map(), vw=document.documentElement.clientWidth;
 const scrolls=(e,stop)=>{for(let p=e.parentElement;p&&p!==stop;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o!=='visible')return true}return false};
 document.querySelectorAll('#app *, main *').forEach(e=>{if(e.closest('svg')&&e.tagName!=='svg')return;const r=e.getBoundingClientRect();if(!r.width||!r.height)return;
  if(getComputedStyle(e).visibility==='hidden')return; const box=e.parentElement&&e.parentElement.closest('.coll,.cardbox,.tile,.outlook-card,.debtrow,.dashcard,.fsum')||null;
  const lim=box?box.getBoundingClientRect().right:vw; if(r.right>lim+1&&!scrolls(e,box)){const k=(box?box.className.split(' ').slice(0,3).join('.'):'page')+' > '+e.tagName+'.'+String(e.className.baseVal??e.className).split(' ').slice(0,3).join('.');
   if(!out.has(k))out.set(k,Math.round(r.right-lim)+'px "'+(e.innerText||'').slice(0,30).replace(/\\n/g,' ')+'"')}});
 return [...out].slice(0,14).map(x=>x.join('  '))})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':392,'height':850},service_workers='block').new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    for fs in (1,1.25):
        for w in (320,360,392,430):
            pg.set_viewport_size({'width':w,'height':850}); bad=[]
            for rt in ('home','accounts','invest','reports','settings','ledger','savings','bills','summary','analytics','debts'):
                pg.goto('http://localhost:8123/#/'+rt); pg.wait_for_timeout(250)
                pg.evaluate("document.querySelectorAll('.collhead[aria-expanded=false]').forEach(h=>h.click())")
                pg.evaluate("f=>document.documentElement.style.setProperty('--fs',String(f))",fs); pg.wait_for_timeout(300)
                bad+=[rt+': '+x for x in pg.evaluate(JS)]
            ok('width %d, text size %s: everything stays inside %s'%(w,fs,bad[:4]), not bad)
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
