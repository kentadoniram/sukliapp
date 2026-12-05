# v16.82: Wallet screenshot with bus rides, "Transit" rows without a From, No Charge card reads and a credit
from playwright.sync_api import sync_playwright
import json
CSV='/home/claude/Transactions.csv'; res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
TXT="""22:19
Balance
¥2,589 Add Money
Latest Transactions
Kawasaki Station ¥2,736 >
From Jōgasaki-Kaigan Statio…
1 hour ago
Ito, Shizuoka No Charge >
Card Read
3 hours ago
Ito, Shizuoka ¥490 >
Bus
7 hours ago
Fuji, Shizuoka ¥330 >
Bus
12 hours ago
Fuji, Shizuoka ¥330 >
Bus
14 hours ago
Izu-Kōgen Station ¥1,760 >
Transit
9 hours ago
Yakō Station +¥10,000 >
Credit
17 hours ago"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844},service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js');c.commit(d=>{
      d.categories.push(c.stamp({id:'bus1',name:'Bus',group:'Transport',kind:'expense'}));
      d.accounts.push(c.stamp({id:'pm1',name:'Pasmo',cur:'JPY',type:'ic',open:6000,include:true,archived:false}))})})()""")
    pg.evaluate("window.__walletText="+json.dumps(TXT))
    open('/tmp/blank.png','wb').write(bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f0300050001a5f645400000000049454e44ae426082'))
    pg.evaluate("(async()=>{(await import('/js/ui.js')).ACT['wallet-scan']()})()"); pg.wait_for_selector('#ws-file',state='attached',timeout=5000); pg.set_input_files('#ws-file','/tmp/blank.png'); pg.wait_for_selector('.wsrow',timeout=8000)
    t=pg.locator('.wslist').inner_text()
    ok('three bus rows listed %s'%t[:0], t.count('Bus: ')==3)
    ok('Transit-only row listed as a ride to the station', 'Train ride to' in t)
    ok('top-up listed and the No Charge row ignored', 'Top-up' in t and pg.locator('.wsrow').count()==6)
    ok('bus rows can be marked reimbursable', pg.locator('.wsrow [data-act=ws-reimb]').count()==5)
    pg.locator('[data-act=ws-add]').click(); pg.wait_for_timeout(800)
    r=pg.evaluate("window.sukli.get().txs.filter(t=>!t.deleted&&t.notes==='From a Wallet screenshot').map(t=>[t.kind,t.name,t.amount,(window.sukli.get().categories.find(c=>c.id===t.cat)||{}).name])")
    ok('bus entries saved as Bus with the Bus category %s'%r, sum(1 for x in r if x[1].startswith('Bus: ') and x[3]=='Bus')==3)
    ok('ride without From saved as Train to the station', any(x[1].startswith('Train to ') and x[2]==1760 for x in r))
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
