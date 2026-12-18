# v16.124: the Add Asset form opens even when saved data has odd entries (a ticker without a price currency, a platform list with blanks)
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
VARIANTS={
 'a ticker without a price currency':"d.settings.tickers=d.settings.tickers||{}; d.settings.tickers.NOQ={ticker:'NOQ'};",
 'blank platform names':"d.settings.platforms=[null,'','Bitget'];",
 'an account without a wallet or exchange':"d.accounts.push({id:'zz1',name:'Odd',type:'invest',cur:'BTC',open:0,include:true,updatedAt:1,createdAt:1});",
}
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,code in VARIANTS.items():
        ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
        pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
        pg.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#backupnudge{display:none'))s.remove()});document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
        pg.evaluate("import('/js/core.js').then(c=>c.commit(d=>{"+code+"}))"); pg.wait_for_timeout(300)
        pg.goto('http://localhost:8123/#/invest'); pg.wait_for_timeout(1200)
        pg.click('[data-act=inv-sec]:has-text("Bitget")'); pg.wait_for_timeout(500)
        pg.locator('.invact button', has_text='Add asset').first.click(); pg.wait_for_selector('.sheet [data-k=coin]'); pg.click('.sheet [data-k=coin]'); pg.wait_for_timeout(900)
        ok('Add an asset opens with '+name, pg.locator('#ic').count()==1 and not errs)
        ctx.close()
    b.close()
print('RESULT',sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
