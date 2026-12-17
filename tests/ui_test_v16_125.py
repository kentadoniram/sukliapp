# v16.125: an unexpected script error is shown with the file and line that raised it
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page()
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("import('/js/invest.js').then(m=>{const o=m.platformNames; setTimeout(()=>{ const e=new Error('boom'); e.stack='Error: boom\\n at x (http://h/js/invest.js:77:3)'; window.dispatchEvent(new ErrorEvent('error',{message:'Uncaught TypeError: boom',error:e})); },10)})"); pg.wait_for_timeout(500)
    t=pg.inner_text('.toast')
    ok('the message is shown', 'Something went wrong: Uncaught TypeError: boom' in t)
    ok('it names the file and line', '(js/invest.js:77)' in t)
    b.close()
print('RESULT',sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
