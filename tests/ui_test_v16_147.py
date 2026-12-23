"""v16.147: a new entry is offered the next time, even typed in full; a paid loan or card stops being reminded."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
    pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(500); pg.evaluate("document.querySelector('#backupnudge')?.remove()")
    def new(text):
        pg.evaluate("import('/js/entry.js').then(m=>m.openEntry())"); pg.wait_for_selector('#f-what'); pg.wait_for_timeout(500)
        pg.click('#f-what'); pg.keyboard.type(text, delay=60); pg.wait_for_timeout(600)
    def shut():
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400); pg.evaluate("document.querySelectorAll('.scrim').forEach(x=>x.remove())")
    new('Zyxtest'); pg.fill('#f-amount', '55'); pg.click('[data-e=save]'); pg.wait_for_timeout(1500); shut()
    for t in ('Zyx', 'Zyxtest', 'zyxtest'):
        new(t)
        got = pg.evaluate("[...document.querySelectorAll('#sugg [data-e=pick]')].map(b=>b.textContent)")
        check(f'typing {t} offers the saved entry {got}', any(x.startswith('Zyxtest ') for x in got))
        if t == 'Zyxtest':
            pg.locator('#sugg [data-e=pick]', has_text='Zyxtest').first.tap(); pg.wait_for_timeout(700)
            check('taking it fills the amount and closes that suggestion', pg.input_value('#f-amount').startswith('55') and not pg.evaluate("[...document.querySelectorAll('#sugg [data-e=pick]')].some(b=>b.textContent.startsWith('Zyxtest '))"))
        shut()
    r = pg.evaluate("""(async()=>{const d=await import('/js/debts.js'),f=await import('/js/finance.js'),c=await import('/js/core.js');
      const today=c.nowStamp().slice(0,10),dd=Math.min(28,+today.slice(8)+2);
      const acct={id:'L',type:'loan',name:'My loan',open:-5000,cur:'PHP',dueDay:dd,include:false},card={id:'C',type:'card',name:'My card',open:-900,cur:'PHP',dueDay:dd};
      const pay=(to)=>({id:'p'+to,kind:'transfer',acct:'bk',toAcct:to,amount:100,cur:'PHP',fx:1,date:today+' 08:00:00'});
      const db=(txs)=>({txs,accounts:[acct,card],categories:[],settings:{}});
      const days=(x)=>Math.round((Date.parse(x)-Date.parse(today))/864e5);
      return {loanBefore:days(d.debtList(db([])).find(x=>x.id==='L').due),loanAfter:days(d.debtList(db([pay('L')])).find(x=>x.id==='L').due),
        cardBefore:days(f.cardBilling(db([]),card,-900,today).due),cardAfter:days(f.cardBilling(db([pay('C')]),card,-800,today).due)}})()""")
    check('a paid loan moves to next month %s' % r, r['loanBefore'] <= 3 and r['loanAfter'] > 20)
    check('a paid card (no statement day) moves to next month', r['cardBefore'] <= 3 and r['cardAfter'] > 20)
    check('no page errors %s' % errs, not errs)
    b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
