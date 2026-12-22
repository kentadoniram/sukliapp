# v16.132: the entry type follows your history (a name you always enter as income switches to income; picking a
# "BDO to GCash" suggestion makes it a Transfer); a type you chose yourself is kept; Debt/Lent buttons readable in both themes
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch()
    for scheme in ['light','dark']:
        ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block',color_scheme=scheme); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
        pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
        pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
        pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{const a=d.accounts.filter(x=>!x.deleted&&x.cur===c.HOME);
          d.accounts.push({id:'zb',name:'ZBank',type:'bank',cur:c.HOME,include:true,opening:5000},{id:'zg',name:'ZGcash',type:'ewallet',cur:c.HOME,include:true,opening:900});
          for(let i=0;i<4;i++){const ds='2026-0'+(i+1)+'-05T10:00';
            d.txs.push(c.stamp({id:'zt'+i,kind:'transfer',name:'Zbank to Zgcash',amount:500,cur:c.HOME,fx:1,acct:'zb',toAcct:'zg',date:ds,createdAt:1}));
            d.txs.push(c.stamp({id:'zi'+i,kind:'income',name:'Qwerty Pay',amount:9000,cur:c.HOME,fx:1,acct:'zb',date:ds,createdAt:1}));}})})()""")
        pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(300)
        on=lambda:pg.evaluate("document.querySelector('[data-e=kind].on')?.dataset.v")
        pg.type('#f-what','qwe',delay=80); pg.wait_for_timeout(500)
        ok(f'{scheme}: typing qwe does not switch the type by itself', on()=='expense')
        pg.locator('#sugg [data-e=pickx]').first.click(); pg.wait_for_timeout(300)
        ok(f'{scheme}: tapping the Income suggestion switches to Income', on()=='income')
        pg.fill('#f-what',''); pg.click('[data-e=kind][data-v=expense]'); pg.wait_for_timeout(200)
        pg.type('#f-what','zbank',delay=80); pg.wait_for_timeout(500)
        ok(f'{scheme}: a type picked by hand is kept', on()=='expense')
        chip=pg.locator('#sugg [data-e=pickx]').first; ok(f'{scheme}: the transfer shows as a suggestion', chip.count()==1)
        chip.click(); pg.wait_for_timeout(500)
        ok(f'{scheme}: picking it makes the entry a Transfer', on()=='transfer')
        ok(f'{scheme}: from ZBank to ZGcash', pg.evaluate("document.querySelector('#f-acct').value")=='zb' and pg.evaluate("document.querySelector('#f-to').value")=='zg')
        for k in ['expense','income','transfer']:
            pg.click(f'[data-e=kind][data-v={k}]'); pg.wait_for_timeout(250)
            bgs=[pg.evaluate("s=>getComputedStyle(document.querySelector(s)).backgroundColor",f'[data-e=kind][data-v={d}]') for d in ['debt','lent']]
            sheet=pg.evaluate("getComputedStyle(document.querySelector('.sheet')).backgroundColor")
            ok(f'{scheme}/{k}: Debt and Lent sit on the plain sheet colour', all(x==sheet for x in bgs))
        ok(f'{scheme}: no page errors', not errs); ctx.close()
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
