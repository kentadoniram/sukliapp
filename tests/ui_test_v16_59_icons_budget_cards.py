# v16.59: food icons, Nightlife in Fun & Leisure, budget toast when a budget goes from near to over, gradient kind cards
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached')
    pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    r = pg.evaluate("""async()=>{const m=await import('/js/caticons.js');const g=Object.fromEntries(m.iconGroupsFull());
      return {keys:['rice','onigiri','carrot','broccoli','tomato','mushroom','salad','sushi','cheese','milk','drumstick','donut'].every(k=>m.ICONS[k]&&g['Food & Drink'].includes(k)),
        night:[g['Food & Drink'].includes('cocktail'),g['Fun & Leisure'].includes('cocktail')],
        guess:['Rice','Vegetables','Sushi','Milk','Chicken','Price check'].map(n=>m.guessIcon(n,'Food & Drinks'))}}""")
    ok('12 new food icons are in Food & Drink', r['keys'])
    ok('Nightlife moved to Fun & Leisure %s' % r['night'], r['night'] == [False, True])
    ok('names guess the new icons %s' % r['guess'], r['guess'][:5] == ['rice', 'carrot', 'sushi', 'milk', 'drumstick'] and r['guess'][5] != 'rice')
    t = pg.evaluate("""async()=>{const m=await import('/js/budgetsetup.js');const a={key:'c:1',over:false},o={key:'c:1',over:true};
      return [m.newAlertsSince([],[a]).length, m.newAlertsSince([a],[o]).length, m.newAlertsSince([o],[o]).length, m.newAlertsSince([o],[a]).length]}""")
    ok('budget toast: new=1, near to over=1, still over=0, over to near=0 %s' % t, t == [1, 1, 0, 0])
    pg.evaluate("import('/js/core.js').then(c=>c.commit(d=>{d.settings.addStart='ask'}))"); pg.wait_for_timeout(300)
    pg.click('[data-act=add]'); pg.wait_for_timeout(700)
    g = pg.evaluate("[...document.querySelectorAll('.askk')].map(e=>getComputedStyle(e).backgroundImage.includes('linear-gradient'))")
    ok('Expense, Income and Transfer cards have a gradient %s' % g, g == [True, True, True])
    pg.click('[data-kind=income]'); pg.wait_for_selector('#f-amount'); pg.wait_for_timeout(700)
    s = pg.evaluate("(()=>{const on=document.querySelector('.kindseg .segi.on');return [on.classList.contains('k-income'),getComputedStyle(on).backgroundImage.includes('linear-gradient')]})()")
    ok('chosen kind pill is marked (the card, not the button, carries the colour) %s' % s, s[0] is True)
    ok('no page errors %s' % errs, not errs)
    b.close()
print('fails', R.count(False)); raise SystemExit(1 if False in R else 0)
