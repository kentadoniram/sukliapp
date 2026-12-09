# v16.98: a shop-price (JPY) expense on a PHP card, split into items, with a whole-bill discount (and tax) saves; the parts add up to the posted amount
import sys
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
def case(label, wd, tax, itemdisc):
    with sync_playwright() as p:
        b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874},service_workers='block'); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached'); pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
        pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'t-php',name:'PH Card',cur:'PHP',type:'card',open:0,include:true,archived:false}))})}""")
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"); pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{acct:'t-php',acctTouched:true}})}"); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(400)
        name='Groceries Bug'+str(abs(hash(label))%1000); pg.fill('#f-what',name); pg.fill('#f-amount','3456.78')
        pg.click('#shoprow [data-e=shop-on]'); pg.wait_for_selector('#f-shopamt'); pg.fill('#f-shopamt','10000'); pg.click('#shopbox [data-e=shop-done]')
        pg.click('#itemsrow [data-e=items-on]'); pg.wait_for_selector('#itembox'); pg.wait_for_timeout(300)
        for i,(n,a) in enumerate([('Milk',6000),('Rice',5000)]):
            if i: pg.click('#itembox [data-e=item-add]'); pg.wait_for_timeout(150)
            r=pg.locator('.item').nth(i); r.locator('.in-n').fill(n); r.locator('.in-a').fill(str(a))
        if itemdisc: pg.locator('.item').nth(0).locator('[data-e=item-disc]').click(); pg.wait_for_timeout(200); pg.locator('.item').nth(0).locator('.in-d').fill('1000')
        if wd: pg.click('#itembox [data-e=wd-toggle]'); pg.wait_for_timeout(200); pg.click('#itembox [data-e=wd-mode][data-v=amt]'); pg.wait_for_timeout(200); pg.fill('#f-wdv','1000')
        if tax: pg.click('#itembox [data-e=tax-toggle]'); pg.wait_for_timeout(200); pg.fill('#f-taxv','10')
        pg.wait_for_timeout(300); pg.click('#itembox [data-e=items-done]'); pg.wait_for_timeout(200); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(1000)
        t=pg.evaluate("async n=>{const c=await import('/js/core.js');const x=c.get().txs.find(x=>x.name===n&&!x.deleted);return x?{amount:x.amount,items:x.items}:null}",name)
        ok(label+': saved without an error', t is not None and not errs, errs)
        if t:
            tot=round(sum(i['amt'] for i in t['items'])*100)
            ok(label+': amount stays what the card posted', t['amount']==3456.78, t['amount'])
            ok(label+': the parts add up to 3456.78 (%d)'%tot, tot==345678, t['items'])
            ok(label+': discount line is negative and tied to its ¥ amount' if wd else label+': no discount line', (any(i.get('wd') and i['amt']<0 for i in t['items']) if wd else not any(i.get('wd') for i in t['items'])), t['items'])
        b.close()
case('whole discount',True,False,False)
case('whole discount and tax',True,True,False)
case('item and whole discount',True,False,True)
case('no discount',False,False,False)
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
