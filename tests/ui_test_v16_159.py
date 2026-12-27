# v16.159: Simple mode asks for no category (and does not mark the entry to check); Budget buttons share one row
import sys
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
LAST = "(async()=>{const c=await import('/js/core.js');const t=c.get().txs.at(-1);return {flag:t.flag||null,cat:!!t.cat,name:t.name||t.what}})()"
SEED = """async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode='advanced';d.budgets=[];
  const ex=d.categories.filter(x=>x.kind==='expense'&&!x.deleted);const by={};ex.forEach(x=>(by[x.group]??=[]).push(x));
  const g=Object.values(by).filter(v=>v.length>1);d.budgets.push(c.stamp({id:c.uid(),cat:g[0][0].id,amount:5000}),c.stamp({id:c.uid(),cat:g[1][0].id,amount:500}),c.stamp({id:c.uid(),cat:g[1][1].id,amount:700}))})}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}, device_scale_factor=2, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(900)
    vis = lambda s: pg.locator(s).first.is_visible()
    pg.evaluate(SEED); pg.evaluate("location.hash='#/budget'"); pg.wait_for_selector('.mgrp')
    pg.click('[data-act=mg-all]'); pg.wait_for_timeout(600)
    info = pg.evaluate("""[...document.querySelectorAll('.mgrp:not([data-k=_none])')].map(d=>({cats:d.querySelectorAll('.mgcat').length,
      foot:d.querySelectorAll('.pbody > .btnrow').length,tops:[...new Set([...d.querySelectorAll('.mgbtn .btn')].map(x=>Math.round(x.getBoundingClientRect().top)))].length}))""")
    ok('Edit, Remove and the group button share a row', info and all(x['foot'] == 0 for x in info), info)
    ok('one row for a single category', all(x['tops'] == 1 for x in info if x['cats'] == 1), info)
    ok('no sideways scroll', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    pg.screenshot(path='/tmp/claude-0/b.png', full_page=True)
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.settings.mode='simple'})}"); pg.wait_for_timeout(600)
    pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(500)
    pg.click('[data-act=add]'); pg.wait_for_selector('#entry.lite')
    ok('Simple asks for no category', not vis('#catrow'))
    pg.fill('#f-what', 'Zzqx thing'); pg.fill('#f-amount', '150'); pg.locator('#f-amount').blur(); pg.wait_for_timeout(500)
    ok('the save buttons share a row', pg.evaluate("new Set([...document.querySelectorAll('#btns .btn')].filter(x=>x.offsetWidth).map(x=>Math.round(x.getBoundingClientRect().top))).size===1"))
    ok('and fit', pg.evaluate("[...document.querySelectorAll('#btns .btn')].filter(x=>x.offsetWidth).every(x=>x.getBoundingClientRect().left>=0&&x.getBoundingClientRect().right<=innerWidth&&x.scrollWidth<=x.clientWidth+1)"))
    pg.screenshot(path='/tmp/claude-0/s_159.png')
    pg.locator('#btns .btn').last.click(); pg.wait_for_timeout(900)
    t = pg.evaluate(LAST)
    ok('it saves with a category and nothing to check', t['cat'] and t['flag'] is None, t)
    pg.click('[data-act=add]'); pg.wait_for_selector('#entry.lite'); pg.click('#morerow button'); pg.wait_for_timeout(300)
    ok('More options shows the category', vis('#catrow'))
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
