# v16.97: tags browser, shop currency picker (fiat first), Whole Bill Discount+Tax on one row, Split Equally person chips, Count by Group as summary + window, Amount label and Hide amounts on one row
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874},service_workers='block'); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached'); pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'t-php',name:'PH Card',cur:'PHP',type:'card',open:0,include:true,archived:false}));for(let i=0;i<14;i++)d.txs.push(c.stamp({id:'tg'+i,kind:'expense',date:'2026-0'+(1+i%9)+'-0'+(1+i%8),acct:'t-php',name:'x'+i,amount:10,cur:'PHP',cat:'',labels:'oldtag'+i}))})}""")
    opn=lambda: (pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"), pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{acct:'t-php',acctTouched:true}})}"), pg.wait_for_selector('#f-amount'), pg.wait_for_timeout(500))
    opn()
    # 6 amount label row
    l=pg.locator('.amtlabel b').bounding_box(); e=pg.locator('.amtlabel .eye').bounding_box()
    ok('Amount label and Hide amounts share a row', abs((l['y']+l['height']/2)-(e['y']+e['height']/2))<8 and e['x']>l['x'], (l,e))
    # 1 tags
    pg.fill('#f-what','Tagtest Zq')
    shown=pg.locator('#tagsrow .tagchips .chip').count()
    ok('tag row shows only the latest few', shown<=11, shown)
    pg.click('#tagsrow [data-e=alltags]'); pg.wait_for_selector('#taglist .chip'); n=pg.locator('#taglist .chip').count()
    ok('All tags lists every tag (14+)', n>=14, n)
    pg.fill('#tagq','oldtag3'); pg.wait_for_timeout(200); ok('search narrows the list', pg.locator('#taglist .chip').count()==1)
    pg.click('#taglist .chip'); pg.wait_for_timeout(200); pg.click('#tagdone'); pg.wait_for_timeout(300)
    ok('picked tag is on the entry', 'oldtag3' in pg.inner_text('#tagsrow'))
    # 2 shop currency
    pg.fill('#f-amount','1000'); pg.click('#shoprow [data-e=shop-on]'); pg.wait_for_selector('#f-shopcur')
    pg.click('#f-shopcur'); pg.wait_for_selector('#curlist .row.cur'); t=pg.inner_text('#curlist')
    ok('currency picker opens with Fiat before Crypto', 'Fiat currencies' in t and (t.find('Fiat currencies')<t.find('Crypto') or 'Crypto' not in t), t[:120])
    pg.fill('#curq','thai'); pg.wait_for_timeout(200); pg.click('#curlist [data-c=THB]'); pg.wait_for_timeout(300)
    ok('any currency can be the shop currency (THB)', 'THB' in pg.inner_text('#f-shopcur'), pg.inner_text('#f-shopcur'))
    pg.click('#shopbox [data-e=shop-done]')
    # 3 whole bill
    pg.click('#itemsrow [data-e=items-on]'); pg.wait_for_selector('#itembox'); pg.click('#itembox [data-e=wd-toggle]'); pg.click('#itembox [data-e=tax-toggle]'); pg.wait_for_timeout(200)
    d=pg.locator('#wdcol input').bounding_box(); t2=pg.locator('#taxcol input').bounding_box()
    print('WB', pg.evaluate("(()=>{const e=document.querySelector('.wbcols');const r=e.getBoundingClientRect();return [r.width,getComputedStyle(e).gridTemplateColumns,getComputedStyle(document.documentElement).getPropertyValue('--box-140')]})()")); ok('Discount and Tax fields sit on one row', abs(d['y']-t2['y'])<4 and t2['x']>d['x'], (d,t2))
    pg.click('#itembox [data-e=items-done]')
    # 4 split equally chips
    opn(); pg.fill('#f-amount','900')
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{for(const n of ['Ana','Ben','Cora'])d.accounts.push(c.stamp({id:'o-'+n,name:n,cur:'PHP',type:'owed',open:0,include:true,archived:false}))})}")
    pg.click('#othrow [data-e=oth-on]'); pg.wait_for_selector('select.oth-who')
    ok('Split Equally uses person dropdowns (v16.100)', pg.locator('select.oth-who').count()>=1 and pg.locator('#othwho').count()==0)
    pg.locator('select.oth-who').first.select_option('o-Ana'); pg.wait_for_timeout(200)
    pg.click('#othbox [data-e=oth-add]'); pg.wait_for_timeout(200); pg.locator('select.oth-who').nth(1).select_option('o-Ben'); pg.wait_for_timeout(200)
    ok('a drop-down offers Add a new person', 'Add a new person' in pg.locator('select.oth-who').first.inner_html() or pg.locator('select.oth-who').first.locator('option[value=__new]').count()==1)
    ok('two picked: three equal shares with me', '3 ways' in pg.inner_text('.othcount'), pg.inner_text('.othcount'))
    ok('line shows 300 each', pg.inner_text('#othsumline').count('300')>=1 or '300' in pg.inner_text('#oth-sum'), pg.inner_text('#oth-sum'))
    pg.click('#othbox [data-e=oth-mode][data-v=amount]'); pg.wait_for_timeout(200)
    ok('other modes keep the person dropdowns', pg.locator('select.oth-who').count()>=2)
    # 5 count by group
    pg.click('#othbox [data-e=oth-done]'); pg.click('#countsrow [data-e=counts-on]'); pg.wait_for_selector('#countbox'); 
    ok('Count by Group opens as a window like Items', pg.locator('#countbox [data-e=counts-done]').count()>=1, pg.locator('#countbox [data-e=counts-done]').count())
    pg.click('#countbox [data-e=counts-done]'); pg.wait_for_timeout(200)
    ok('after Done it is a summary row with Edit', pg.locator('#countsrow .itemsumbtn').count()==1 and pg.locator('#countbox').count()==0)
    ok('no page errors', not errs, errs)
    b.close()
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
