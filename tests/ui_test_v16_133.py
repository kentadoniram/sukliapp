# v16.133: the place tapped on the map wins over the address that was there; delivery icons; (accounts archive: see below)
from playwright.sync_api import sync_playwright
import json, re
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
def reverse(route):
    m=re.search(r'lat=([\d.\-]+)&lon=([\d.\-]+)',route.request.url)
    route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps({'address':{'road':'Road at '+m.group(1)}}))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.route('**/nominatim.openstreetmap.org/reverse*',reverse)
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(300)
    def pick(la,lo):
        pg.evaluate("document.querySelector('[data-e=loc-map]').click()"); pg.wait_for_function("window.__mapPick",timeout=15000); pg.wait_for_timeout(400)
        pg.evaluate(f"window.__mapPick.put({la},{lo},false)"); pg.wait_for_function("document.querySelector('#mp-txt').textContent.includes('Road at')",timeout=8000)
        shown=pg.inner_text('#mp-txt'); pg.evaluate("document.querySelector('[data-mp=use]').click()"); pg.wait_for_timeout(600); return shown
    s1=pick(35.53120,139.69870)
    ok('the picker shows the address of the tapped spot', 'Road at 35.53120' in s1)
    ok('the entry uses it', 'Road at 35.53120' in pg.inner_text('#locrow'))
    s2=pick(35.53410,139.69650)      # a different spot inside the same ~1 km square
    ok('a second tap in the same square shows its own address', 'Road at 35.53410' in s2 and 'Road at 35.53120' not in s2)
    ok('the entry now has the new address, not the first', 'Road at 35.53410' in pg.inner_text('#locrow') and 'Road at 35.53120' not in pg.inner_text('#locrow'))
    pg.evaluate("document.querySelector('[data-e=loc-map]').click()"); pg.wait_for_function("window.__mapPick",timeout=15000); pg.wait_for_timeout(400)
    ok('reopening the picker shows the saved address first', 'Road at 35.53410' in pg.inner_text('#mp-txt'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # delivery icons
    g=pg.evaluate("""async()=>{const m=await import('/js/caticons.js');const n=m.iconGroupsFull().find(x=>x[0]==='Delivery & Online');return [n&&n[1].join(','),['Grab Food','foodpanda','Lalamove','Shopee order','Grab Pay'].map(x=>m.guessIcon(x,'')).join(',')]}""")
    ok(f'delivery icons in the picker and on names {g}', g[0]=='grab,foodpanda,lalamove,shopee' and g[1]=='grab,foodpanda,lalamove,shopee,taxi')
    # accounts: archive and reopen
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push({id:'zold',name:'Old Zbank',type:'bank',cur:c.HOME,include:true,opening:1000});
      d.txs.push(c.stamp({id:'zo1',kind:'expense',name:'Old spend',amount:250,cur:c.HOME,fx:1,acct:'zold',date:'2026-02-03T10:00',createdAt:1}),c.stamp({id:'zo2',kind:'income',name:'Old pay',amount:4000,cur:c.HOME,fx:1,acct:'zold',date:'2026-02-04T10:00',createdAt:1}))})})()""")
    snap=lambda:pg.evaluate("""(async()=>{const c=await import('/js/core.js');const db=c.get();const t=db.txs.filter(x=>!x.deleted&&x.acct==='zold');return [t.length,c.balances(db).get('zold')]})()""")
    before=snap()
    pg.goto('http://localhost:8123/#/accountset'); pg.wait_for_timeout(700)
    ok('Active is the default view and lists the account', 'Old Zbank' in pg.inner_text('#view') and pg.locator('[data-act=as-filter][data-v=active].on').count()==1)
    pg.locator('.asrow:has-text("Old Zbank") [data-act=as-hide]').click(); pg.wait_for_timeout(400)
    ok('Archive asks first and explains', 'history' in pg.inner_text('body').lower() and 'reopen' in pg.inner_text('body').lower())
    pg.get_by_role('button',name='Archive',exact=True).last.click(); pg.wait_for_timeout(500); pg.click('[data-ok]'); pg.wait_for_timeout(600)
    ok('archived account leaves the active list', 'Old Zbank' not in pg.inner_text('#view'))
    pg.click('[data-act=as-filter][data-v=archived]'); pg.wait_for_timeout(400)
    ok('Archived tab shows it with a Reopen button', 'Old Zbank' in pg.inner_text('#view') and pg.locator('.asrow:has-text("Old Zbank") [data-act=as-hide]').inner_text().strip()=='Reopen')
    ok('history and balance are untouched', snap()==before)
    pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(300)
    ok('new entries cannot pick it', 'zold' not in pg.evaluate("[...document.querySelectorAll('#f-acct option')].map(o=>o.value)"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    pg.goto('http://localhost:8123/#/accountset'); pg.wait_for_timeout(500); pg.click('[data-act=as-filter][data-v=archived]'); pg.wait_for_timeout(300)
    pg.locator('.asrow:has-text("Old Zbank") [data-act=as-hide]').click(); pg.wait_for_timeout(500)
    pg.click('[data-act=as-filter][data-v=active]'); pg.wait_for_timeout(300)
    ok('Reopen puts it back on the active list', 'Old Zbank' in pg.inner_text('#view') and snap()==before)
    pg.locator('.asrow:has-text("Old Zbank") [data-act=as-del]').click(); pg.wait_for_timeout(400)
    ok('delete with history offers Archive instead and removes nothing', 'Archive it instead' in pg.inner_text('body') and snap()==before)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('no page errors %s'%errs, not errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); raise SystemExit(0 if all(res) else 1)
