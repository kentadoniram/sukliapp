# v16.94: shop-price split into items (typed in the shop's currency, the posted total shared by ratio, parts add up exactly), single homes for tax rates / loan limits / brand colours
import sys, re
sys.path.insert(0,'tests')
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:300]+']'))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874},service_workers='block'); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached'); pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("""async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'t-php',name:'PH Card',cur:'PHP',type:'card',open:0,include:true,archived:false}))})}""")
    opn=lambda: (pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())"), pg.evaluate("async()=>{const m=await import('/js/entry.js');m.openEntry({preset:{acct:'t-php',acctTouched:true}})}"), pg.wait_for_selector('#f-amount'), pg.wait_for_timeout(400))
    opn(); pg.fill('#f-amount','3456.78'); pg.fill('#f-what','Groceries Zq')
    pg.click('#shoprow [data-e=shop-on]'); pg.wait_for_selector('#f-shopamt'); pg.fill('#f-shopamt','10000'); pg.click('#shopbox [data-e=shop-done]')
    pg.click('#itemsrow [data-e=items-on]'); pg.wait_for_selector('#itembox'); pg.wait_for_timeout(300)
    ok('items are typed in the shop currency (¥ placeholder)', '¥' in pg.get_attribute('.item .in-a','placeholder'), pg.get_attribute('.item .in-a','placeholder'))
    ok('shop prices switch is on', pg.locator('#itembox [data-e=items-shop]').count()==1)
    vals=[('Milk',2980),('Rice',4120),('Fish',2900)]
    for i,(n,a) in enumerate(vals):
        if i: pg.click('#itembox [data-e=item-add]'); pg.wait_for_timeout(150)
        row=pg.locator('.item').nth(i); row.locator('.in-n').fill(n); row.locator('.in-a').fill(str(a)); pg.wait_for_timeout(100)
    ok('items add up to the shop price', 'shop price' in pg.inner_text('#itemleft'), pg.inner_text('#itemleft'))
    ok('each row shows its share of the posted amount', all('₱' in pg.locator('.item .iline').nth(i).inner_text() for i in range(3)), [pg.locator('.item .iline').nth(i).inner_text() for i in range(3)])
    ok('note explains the sharing', '3,456.78' in pg.inner_text('#itemshopnote'), pg.inner_text('#itemshopnote'))
    pg.click('#itembox [data-e=items-done]'); pg.wait_for_timeout(200); pg.click('#btns [data-e=save]'); pg.wait_for_timeout(900)
    t=pg.evaluate("async()=>{const c=await import('/js/core.js');const x=c.get().txs.find(x=>x.name==='Groceries Zq'&&!x.deleted);return x?{amount:x.amount,items:x.items,orig:x.orig,flag:x.flag}:null}")
    ok('saved', t is not None, (t['amount'], t['flag']))
    its=t['items']; tot=round(sum(i['amt'] for i in its)*100)
    ok('parts add up exactly to the posted amount 3456.78 (%s)'%tot, tot==345678, its)
    exp=[3456.78*a/10000 for _,a in vals]
    ok('each part is the ratio share (within one centavo)', all(abs(i['amt']-e)<=0.0101 for i,e in zip(its,exp)), [i['amt'] for i in its])
    ok('shop price of each line kept', [i.get('sp') for i in its]==[2980,4120,2900], its)
    ok('amount stays the posted amount', t['amount']==3456.78, t['amount'])
    # reopen: the shop prices come back
    pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
    pg.evaluate("""async()=>{const c=await import('/js/core.js');const m=await import('/js/entry.js');m.openEntry({id:c.get().txs.find(x=>x.name==='Groceries Zq'&&!x.deleted).id})}"""); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(500)
    if pg.locator('#itemsrow [data-e=items-open]').count(): pg.click('#itemsrow [data-e=items-open]'); pg.wait_for_selector('#itembox')
    ok('editing shows the original shop prices', [pg.locator('.item .in-a').nth(i).input_value() for i in range(3)]==['2980','4120','2900'], [pg.locator('.item .in-a').nth(i).input_value() for i in range(pg.locator('.item .in-a').count())])
    # switch off: items are in the card's money again
    pg.click('#itembox [data-e=items-shop]'); pg.wait_for_timeout(250)
    ok('switching off shows the card currency placeholder', '₱' in pg.get_attribute('.item .in-a','placeholder'))
    # constants
    src={k:pg.evaluate("p=>fetch(p).then(r=>r.text())",'/js/'+k) for k in ('receipt.js','itemsolve.js','entry.js','appearance.js','platicons.js','cryptoloan.js','palette.js','taxrates.js')}
    ok('receipt.js reads the tax rates, no typed 0.08 / 0.1', not re.search(r'0\.08|1\.08|1\.1\b',src['receipt.js']) and 'taxrates.js' in src['receipt.js'])
    ok('itemsolve.js reads the tax rates', 'TAX.reduced' in src['itemsolve.js'] and not re.search(r'0\.08',src['itemsolve.js'].split('DEFAULT_RATES')[1][:80]))
    ok('entry.js has no typed 8 / 10 tax rate strings', not re.search(r"'(8|10)'",src['entry.js']))
    ok('appearance.js and platicons.js hold no hex', not re.search(r'#[0-9a-fA-F]{3,6}\b',src['appearance.js']) and not re.search(r'#[0-9a-fA-F]{3,6}\b',src['platicons.js']))
    ok('palette.js has the presets and brand colours', 'export const ACCENTS' in src['palette.js'] and 'EXCHANGE_BRANDS' in src['palette.js'])
    ok('loan limits live once, in cryptoloan.js', len(re.findall(r'LIQ_LTV\s*=',src['cryptoloan.js']))==1)
    ok('no page errors', not errs, errs)
    b.close()
print('ALL' if all(res) else 'SOME FAILED', sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
