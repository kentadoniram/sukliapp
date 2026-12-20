# v16.55: redrawing the items box keeps the reader's place; every bottom action bar is compact floating pills, not a full-width block
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:200]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874},service_workers='block'); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.click('.fab, #fab, [data-act=add]'); pg.wait_for_timeout(700)
    bar=pg.evaluate("(()=>{const e=document.querySelector('#btns, .sheet-body > form > .btnrow:last-child');const c=getComputedStyle(e);return [c.backgroundColor,c.boxShadow,[...e.querySelectorAll('.btn')].map(x=>x.getBoundingClientRect().width)]})()")
    ok('the entry action bar has no fill and no shadow', bar[0] in ('rgba(0, 0, 0, 0)','transparent') and bar[1]=='none', bar)
    ok('its buttons are compact pills (narrower than half the screen)', all(w<201 for w in bar[2]), bar)
    pg.evaluate("[...document.querySelectorAll('button')].find(b=>/Split into items/.test(b.textContent)).click()"); pg.wait_for_timeout(600)
    for k in range(6): pg.click('[data-e=item-add]'); pg.wait_for_timeout(120)
    SC="()=>{const e=document.querySelector('.popbody');return e.scrollTop}"
    pg.evaluate("document.querySelector('.popbody').scrollTop=9999"); pg.fill('.item[data-i=\"5\"] .in-n','Milk'); pg.wait_for_timeout(300); t0=pg.evaluate(SC)   # v16.130: focusing the field may scroll it into view; leaving it must not move the page again
    pg.evaluate('document.activeElement.blur()'); pg.wait_for_timeout(500)
    ok('typing an item name and leaving the field keeps the position', abs(pg.evaluate(SC)-t0)<3, (t0,pg.evaluate(SC)))
    pg.evaluate("document.querySelector('.popbody').scrollTop=300"); t1=pg.evaluate(SC)
    pg.evaluate("document.querySelector('.item[data-i=\"3\"] [data-e=item-q]').click()"); pg.wait_for_timeout(500)
    ok('changing a quantity keeps the position', abs(pg.evaluate(SC)-t1)<3, (t1,pg.evaluate(SC)))
    pg.evaluate("document.querySelector('.popbody').scrollTop=300"); t2=pg.evaluate(SC)
    pg.evaluate("document.querySelector('.item[data-i=\"2\"] [data-e=item-disc]').click()"); pg.wait_for_timeout(500)
    ok('turning a discount on keeps the position', abs(pg.evaluate(SC)-t2)<3, (t2,pg.evaluate(SC)))
    foot=pg.evaluate("(()=>{const e=document.querySelector('.popfoot');const c=getComputedStyle(e);const w=document.querySelector('.popcard').getBoundingClientRect().width;return [c.backgroundColor,c.borderTopWidth,[...e.querySelectorAll('.btn')].map(x=>Math.round(x.getBoundingClientRect().width)),w]})()")
    ok('the pop-up footer has no fill and no line', foot[0] in ('rgba(0, 0, 0, 0)','transparent') and foot[1]=='0px', foot)
    ok('its Remove and Done buttons are compact pills', all(w<foot[3]*0.45 for w in foot[2]), foot)
    pg.click('[data-e=items-done]:not(.popback)'); pg.wait_for_timeout(500)
    ok('no page errors', not errs, errs)
    b.close()
print('fails',res.count(False))
