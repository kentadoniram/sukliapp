# 16.190: time of day on entry rows (Normal view); rows with a delete button are as compact as other rows
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':392,'height':850},device_scale_factor=2,service_workers='block').new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode='normal';let i=0;for(const t of d.txs.filter(x=>x.kind==='expense').slice(0,30)){t.merchant=['Life','7-eleven','Vendo','GU'][i++%4]}})})()")
    pg.wait_for_timeout(700); pg.goto('http://localhost:8123/#/ledger'); pg.wait_for_selector('.row.txrow'); pg.wait_for_timeout(500)
    t=pg.inner_text('.row.txrow .rmain > strong + small')
    ok('entry row starts with its time: %s'%t, len(t)>5 and t[2]==':' and t[:2].isdigit())
    pg.screenshot(path='/tmp/claude-0/ld.png')
    pg.evaluate("document.body.classList.add('simple')")
    ok('Simple view keeps the row without the time', not pg.locator('.rtime').first.is_visible())
    pg.evaluate("document.body.classList.remove('simple')")
    pg.evaluate("(async()=>{const m=await import('/js/merchantpick.js');m.openMerchantPicker({},()=>{})})()"); pg.wait_for_selector('.delrow'); pg.wait_for_timeout(500)
    h=pg.evaluate("[...document.querySelectorAll('.delrow')].slice(0,3).map(e=>Math.round(e.getBoundingClientRect().height))")
    ok('merchant rows are compact %s'%h, max(h)<=54)
    pg.screenshot(path='/tmp/claude-0/mp.png')
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
