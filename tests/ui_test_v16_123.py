# v16.123: Add Asset opens from platform settings, Trade pickers and the Investments entry menu
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("(()=>{const g=history.go.bind(history);history.go=(n)=>setTimeout(()=>g(n),350);const b=history.back.bind(history);history.back=()=>setTimeout(()=>b(),350)})()")   # a slow phone: history steps land late
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(1200)
    # 1. platform settings > + Asset
    pg.evaluate("import('/js/platform.js').then(m=>m.openPlatform('Bitget'))"); pg.wait_for_selector('.platset'); pg.wait_for_timeout(500)
    pg.evaluate("[...document.querySelectorAll('.platset button')].find(x=>x.textContent.trim()==='+ Asset').click()"); pg.wait_for_timeout(900)
    ok('platform settings > + Asset opens the form', pg.locator('#ic').count()==1)
    ok('...with the platform filled in', pg.locator('#ic').count()==1 and pg.input_value('#ic [name=ex]')=='Bitget')
    pg.click('#ic [data-x]'); pg.wait_for_timeout(500)
    # 2. Trade: Platform picker > add new, and typed ticker > Add New Asset
    pg.evaluate("import('/js/trades.js').then(m=>m.openTrade({platform:'Bitget'}))"); pg.wait_for_selector('#tile-a',timeout=8000); pg.wait_for_timeout(400)
    pg.click('#tile-a'); pg.wait_for_selector('.tr-search input'); pg.fill('.tr-search input','ZZQX'); pg.wait_for_timeout(300)
    pg.click('[data-addasset]'); pg.wait_for_timeout(900)
    ok('Trade > Add New Asset opens the form', pg.locator('#ic').count()==1)
    ok('...with the typed ticker', pg.locator('#ic').count()==1 and pg.input_value('#ic [name=coin]')=='ZZQX')
    pg.click('#ic [data-x]'); pg.wait_for_timeout(500)
    # 3. Investments > Add > asset still works
    pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(800)
    pg.click('[data-act=inv-sec]:has-text("Bitget")'); pg.wait_for_timeout(600); pg.locator('.invact button', has_text='Add asset').first.click(); pg.wait_for_selector('.sheet [data-k=coin]'); pg.click('.sheet [data-k=coin]'); pg.wait_for_timeout(900)
    ok('Investments > Add an asset opens the form', pg.locator('#ic').count()==1)
    ok('no script errors', not errs)
    b.close()
print('RESULT',sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
