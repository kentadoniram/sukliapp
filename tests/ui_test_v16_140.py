# v16.140: no automatic type switch, At a Glance buttons in a row, category search and folding, new icons
import json, subprocess
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
ic=json.loads(subprocess.run(['node','--input-type=module','-e',"""
import {ICONS} from './js/caticons.js';
console.log(JSON.stringify({tri:ICONS.tricycle[1].length>400,shin:!!ICONS.shinkansen,k:Object.keys(ICONS).includes('shinkansen')}))"""],capture_output=True,text=True).stdout or '{}')
ok('Shinkansen has its own icon', ic.get('shin'))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500); pg.evaluate("document.querySelectorAll('#backupnudge').forEach(e=>e.remove())"); pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate("document.querySelectorAll('#backupnudge').forEach(e=>e.remove())")
    pg.click('[data-act=add], #fab, .fab'); pg.wait_for_selector('#f-what'); pg.click('#f-what'); pg.keyboard.type('BDO',delay=60); pg.wait_for_timeout(600)
    kind=lambda: pg.evaluate("document.querySelector('[data-e=kind].on')?.dataset.v")
    k0=kind(); pg.keyboard.type(' cash',delay=60); pg.wait_for_timeout(500)
    ok('typing never switches the type by itself', kind()==k0)
    pg.keyboard.press('Escape')
    pg.wait_for_selector('.sheet', state='detached'); pg.wait_for_timeout(300); pg.evaluate("location.hash='#/categories'"); pg.wait_for_selector('#catq'); pg.wait_for_timeout(300)
    n0=pg.locator('.catgroups > section:visible').count(); ok('groups listed', n0>5)
    pg.fill('#catq','coffee'); pg.wait_for_timeout(250)
    ok('search narrows to the matching category', pg.locator('.cattile[data-n]:visible').count()>=1 and pg.locator('.catgroups > section:visible').count()<n0)
    pg.fill('#catq','zzzz'); pg.wait_for_timeout(150); ok('says when nothing matches', pg.locator('#catnone').is_visible())
    pg.fill('#catq',''); pg.wait_for_timeout(150); ok('clearing the search restores everything', pg.locator('.catgroups > section:visible').count()==n0)
    pg.click('[data-act=cat-fold][data-v=in]'); pg.wait_for_timeout(400); ok('Collapse all closes every group', pg.locator('.catgroups > section.closed').count()==n0)
    pg.fill('#catq','coffee'); pg.wait_for_timeout(250); ok('a search opens the matching group even when folded', pg.locator('.cattile[data-n]:visible').count()>=1)
    pg.fill('#catq',''); pg.click('[data-act=cat-fold][data-v=out]'); pg.wait_for_timeout(400); ok('Expand all opens them again', pg.locator('.catgroups > section.closed').count()==0)
    pg.click('[data-act=cat-compact]'); pg.wait_for_timeout(400); ok('Names only hides the tile pictures', pg.locator('.catgroups.compact').count()==1 and not pg.locator('.cattile > i').first.is_visible())
    pg.click('[data-act=cat-compact]')
    pg.click('[data-act=catkind][data-v=income]'); pg.wait_for_selector('#catq'); pg.wait_for_timeout(300); ok('the search is on the Income page too', pg.locator('#catq').count()==1)
    ok('no page errors', not errs); print(errs[:2])
print(sum(res),'/',len(res)); raise SystemExit(0 if all(res) else 1)
