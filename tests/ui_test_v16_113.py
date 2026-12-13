# v16.113: tag confirmation (Done), Undo history pill = standard segmented control, date picker 24 h time + clock icon + AM/PM pill, Pasmo rows in true order
from playwright.sync_api import sync_playwright
import json
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
TXT="""23:28
Balance
¥5,809 Add Money
Latest Transactions
Lawson Kawasaki ¥210 >
Purchase
Yesterday
Kita-Senju Station ¥178 >
From Yako Station — Transit
Yesterday
Yako Station ¥178 >
From Kita-Senju — Transit
Yesterday"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    # 1 tags
    pg.evaluate("(async()=>{(await import('/js/entry.js')).openEntry()})()"); pg.wait_for_selector('[data-e=newtag]',timeout=5000)
    ok('no Done before a change', pg.locator('[data-e=tagdone]').count()==0)
    pg.locator('[data-e=tag]').first.click(); pg.wait_for_timeout(200)
    ok('Done and an applied note appear after picking a tag', pg.locator('[data-e=tagdone]').count()==1 and 'Applied to this entry' in pg.inner_text('#tagsrow'))
    pg.locator('[data-e=tagdone]').click(); pg.wait_for_timeout(200)
    ok('Done folds the suggestions and keeps the chosen tag', pg.locator('[data-e=tagedit]').count()==1 and pg.locator('[data-e=tagdone]').count()==0 and pg.locator('#tagsrow [aria-pressed=true]').count()==1)
    pg.locator('[data-e=tagedit]').click(); pg.wait_for_timeout(200)
    ok('Edit tags reopens the suggestions', pg.locator('[data-e=newtag]').count()==1)
    # 3 date picker
    pg.locator('.whenbtn').first.click(); pg.wait_for_selector('.dpsum',timeout=5000)
    import re
    ok('time shown in 24 hour format at the top right', re.fullmatch(r'\d\d:\d\d', pg.inner_text('.dpsum span').strip()) is not None)
    ok('clock button is an icon, not an emoji', pg.locator('.dpclockbtn svg').count()==1 and '🕒' not in pg.inner_text('.dptime'))
    ok('AM/PM is the standard segmented pill', pg.locator('.dpampm.segm').count()==1 and pg.locator('.dpampm .dpap').count()==2)
    pg.locator('[data-ap=am]').click(); pg.wait_for_timeout(150); h=int(pg.inner_text('.dpsum span').split(':')[0])
    ok('AM sets an hour below 12', h<12 and pg.locator('[data-ap=am].on').count()==1)
    pg.locator('[data-ap=pm]').click(); pg.wait_for_timeout(150); h=int(pg.inner_text('.dpsum span').split(':')[0])
    ok('PM sets an hour of 12 or more', h>=12 and pg.locator('[data-ap=pm].on').count()==1)
    pg.keyboard.press('Escape')
    # 2 undo history
    pg.goto('http://localhost:8123/#/bin?v=history'); pg.wait_for_selector('.bintabs',timeout=5000)
    ok('Undo history tabs use the standard segmented control', pg.locator('.segm.bintabs > a').count()==2 and pg.locator('.segm.bintabs > a.on').count()==1)
    a=pg.locator('.bintabs > a.on').bounding_box(); bx=pg.locator('.bintabs').bounding_box()
    ok('pill fills its box evenly', a['height']>=30 and a['y']>=bx['y'] and a['y']+a['height']<=bx['y']+bx['height'])
    # 4 pasmo order
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(800)
    pg.evaluate("window.__walletText="+json.dumps(TXT))
    open('/tmp/blank.png','wb').write(bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f0300050001a5f645400000000049454e44ae426082'))
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{d.accounts.push(c.stamp({id:'pm1',name:'Pasmo',cur:'JPY',type:'ic',open:6000,include:true,archived:false}))})})()""")
    pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT['wallet-scan']()})()"); pg.wait_for_selector('#ws-file',state='attached',timeout=5000); pg.set_input_files('#ws-file','/tmp/blank.png'); pg.wait_for_selector('.wslist',timeout=15000)
    names=pg.evaluate("[...document.querySelectorAll('.wslist > li.wsrow')].map(l=>l.innerText.replace(/\\n/g,' '))")
    ok('one date heading for the day', pg.locator('.wsdate').count()==1 and 'earliest first' in pg.inner_text('.wsdate'))
    ok('rides run oldest first: Yako→Kita-Senju trip before the purchase', len(names)==3 and 'Yak' in names[0] and 'Lawson' in names[2])
    pg.keyboard.press('Escape')
    r=pg.evaluate("""(async()=>{const m=await import('/js/walletparse.js');const d=(h,pic,x={})=>({kind:'purchase',place:'x',amount:1,when:new Date(2026,11,12,h),pic,...x});
      const o=m.orderRows([d(12,0),d(12,0),d(12,0),d(9,1)]);return o.map(x=>x.when.getHours()*60+x.when.getMinutes())})()""")
    ok('equal approximate times become distinct and keep screen order', r==sorted(r) and len(set(r))==4)
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
