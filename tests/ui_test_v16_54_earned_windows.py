# v16.53: first funding is not earned; Gains has separate trading and interest blocks; no left borders or divider lines in Investments cards; Buy/Sell have get/pay in one row
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+('' if c else '  ['+str(x)[:200]+']'))
SEED="""async()=>{const c=await import('/js/core.js');const {stamp,commit}=c;
 commit((d)=>{const h=d.settings.homeCurrency||'PHP';const k=d.categories.find(x=>x.group==='Earn'&&x.name==='Interest');
  d.accounts.push(stamp({id:'m2',name:'MP2 Z',cur:h,type:'invest',open:0,include:true,archived:false,invtab:true}));
  d.txs.push(stamp({id:'f1',kind:'income',amount:500,cur:h,fx:1,acct:'m2',date:'2026-03-01 10:00:00',name:'first input',cat:k&&k.id,fee:0,notes:'',labels:'',items:[]}));
  d.txs.push(stamp({id:'f2',kind:'income',amount:12,cur:h,fx:1,acct:'m2',date:'2026-04-01 10:00:00',name:'interest',cat:k&&k.id,fee:0,notes:'',labels:'',items:[]}));
  d.accounts.push(stamp({id:'m3',name:'Opening Z',cur:h,type:'invest',open:300,include:true,archived:false,invtab:true}));
  d.txs.push(stamp({id:'f3',kind:'income',amount:7,cur:h,fx:1,acct:'m3',date:'2026-04-01 10:00:00',name:'interest',cat:k&&k.id,fee:0,notes:'',labels:'',items:[]}));});}"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':402,'height':874},service_workers='block'); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate(SEED)
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit((d)=>{d.settings.rates=Object.assign({},d.settings.rates,{USDT:1});d.settings.invCur='USDT'})}")
    pg.evaluate("localStorage.setItem('sukli-dpanels','[\"i-gain\"]')"); pg.evaluate("location.hash='#/invest'"); pg.wait_for_timeout(1500)
    pg.click('.gblk .rowbtn[data-act=inv-earned] >> nth=0'); pg.wait_for_timeout(500)
    w=pg.inner_text('.sheet')
    ok('amounts use the Investments currency (USDT) with the home equivalent under them', '₮' in w and '≈ ₱' in w, w[:200])
    sizes=pg.evaluate("""()=>{const q=(s)=>[...document.querySelectorAll(s)].filter(e=>e.offsetWidth).map(e=>parseFloat(getComputedStyle(e).fontSize));return {h2:q('.sheet h2')[0],sub:q('.sheet .subh'),row:q('.sheet .dsrow span')}}""")
    ok('subheadings are not larger than the window title', all(x<=sizes['h2'] for x in sizes['sub']), sizes)
    ok('subheadings and rows share one size', all(abs(x-sizes['row'][0])<0.6 for x in sizes['sub']), sizes)
    ok('only 10 entries are listed', pg.locator('.sheet ul.calfacts li.ohr').count()<=10)
    pg.click('.sheet .pkbtn:has-text("See more")'); pg.wait_for_timeout(500)
    ok('See more opens Recent Earnings with day/month/year grouping', 'Recent Earnings' in pg.inner_text('.sheet >> nth=-1') and pg.locator('[data-by]').count()==3)
    pg.click('[data-by=month]'); pg.wait_for_timeout(200)
    ok('By month shows month blocks', pg.locator('.sheet >> nth=-1 >> .dayblk').count()>=1 and 'March 2026' in pg.inner_text('.sheet >> nth=-1'), pg.inner_text('.sheet >> nth=-1')[:200])
    pg.click('[data-by=year]'); pg.wait_for_timeout(200)
    ok('By year shows year blocks', pg.locator('.sheet >> nth=-1 >> .dayblk').count()>=1 and '2026' in pg.inner_text('.sheet >> nth=-1 >> .dayblk summary'))
    pg.select_option('[data-per]','2026-04'); pg.wait_for_timeout(200)
    ok('period filter narrows the records', 'April 2026' in pg.inner_text('.sheet >> nth=-1') and pg.locator('.sheet >> nth=-1 >> .dayblk').count()==1)
    ok('no page errors', not errs, errs)
    b.close()
print('fails',res.count(False))
