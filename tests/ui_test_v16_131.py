# v16.131: budget alert is a card with a progress bar; the best/worst case button spans the Spendable card
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
from playwright.sync_api import sync_playwright
CSV='/home/claude/Transactions.csv'; 
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,service_workers='block'); pg=ctx.new_page()
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1200)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.goto('http://localhost:8123/#/budget'); pg.wait_for_timeout(600)
    pg.click('[data-act=budget-setup]'); pg.wait_for_selector('#bs')
    pg.fill('#bs [name=alert]','50')
    pg.evaluate("document.querySelectorAll('#bs details').forEach(d=>d.open=true)")
    def setb(name,amt,cls):
        r=pg.locator(f'#bs .bsrow:has-text("{name}")').first; r.locator('[data-on]').check(); r.locator('[data-amt]').fill(amt); r.locator(f'[data-cls={cls}]').click()
    setb('Dining Out','100','want'); setb('Grocery','1000','need')
    pg.click('#bs .btn:not(.ghost)'); pg.wait_for_timeout(600)
    pg.evaluate("""(async()=>{const m=await import('/js/core.js');m.commit(d=>{const c=d.categories.find(x=>!x.deleted&&x.name==='Dining Out'),g=d.categories.find(x=>!x.deleted&&x.name==='Grocery'),a=d.accounts.find(x=>!x.deleted&&x.cur===m.HOME);
      d.txs.push(m.stamp({id:'dine1',kind:'expense',date:m.nowStamp(),name:'Test dinner',amount:500,cur:a.cur,fx:1,acct:a.id,cat:c.id,createdAt:Date.now()}));
      d.txs.push(m.stamp({id:'gro1',kind:'expense',date:m.nowStamp(),name:'Test grocery',amount:700,cur:a.cur,fx:1,acct:a.id,cat:g.id,createdAt:Date.now()}));});})()""")
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(900)
    ok('budget alert card with a bar', pg.locator('.balert .bal .bal-bar').count()>=1 and '%' in pg.inner_text('.balert .bal-pct'))
    ok('it says what is left', 'left of' in pg.inner_text('.balert') or 'over a budget' in pg.inner_text('.balert'))
    ok('it opens the budget', pg.get_attribute('.balert','href')=='#/budget')
    w=pg.evaluate("(()=>{const a=document.querySelector('.spcard').getBoundingClientRect(),b=document.querySelector('.spcard .sp-month').getBoundingClientRect();return b.width/a.width})()")
    ok(f'best and worst case button spans the card ({w:.2f})', w>0.8)
    pg.click('.sp-month'); pg.wait_for_selector('.ms-cols')
    ok('detail lines put the note under the label', pg.evaluate("getComputedStyle(document.querySelector('.ms-list li > span')).display")=='grid')
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
