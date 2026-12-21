# v16.138: suggested categories, icons, owed buttons in one row, wording variety
import json, subprocess
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
w=json.loads(subprocess.run(['node','--input-type=module','-e',"""
import {vary,hash} from './js/wording.js';
const a=vary('2026-12over','a','b','c'),b=vary('2026-12over','a','b','c');
const set=new Set(['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06'].map(m=>vary(m+'over','a','b','c')));
console.log(JSON.stringify({same:a===b,spread:set.size}))"""],capture_output=True,text=True).stdout)
ok('same month gives the same wording', w['same']); ok('different months give different wording', w['spread']>=2)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file','/home/claude/Transactions.csv'); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate("document.querySelector('#backupnudge')&&document.querySelector('#backupnudge').remove()")
    pg.evaluate("(async()=>{const m=await import('/js/entry.js');m.openCategoryForm({kind:'expense'})})()"); pg.wait_for_selector('#catform')
    pg.fill('#catform [name=g]','Pets'); pg.wait_for_timeout(300)
    sug=pg.locator('#nchips .chip.more'); ok('suggested categories for Pets are shown', sug.count()>=3)
    first=sug.first.inner_text(); sug.first.click(); pg.wait_for_timeout(200)
    ok('tapping a suggestion fills the box', pg.input_value('#catform [name=n]').lower()==first.replace('+','').strip().lower())
    pg.fill('#catform [name=g]',''); pg.wait_for_timeout(200); ok('suggested groups are dashed', pg.locator('#gchips .chip.more').count()>=3)
    ok('no existing category repeated as a suggestion', pg.evaluate("(()=>{const solid=[...document.querySelectorAll('#nchips .chip:not(.more)')].map(x=>x.innerText.trim().toLowerCase());return !([...document.querySelectorAll('#nchips .chip.more')].some(x=>solid.includes(x.innerText.replace('+','').trim().toLowerCase())))})()"))
    pg.evaluate("document.querySelector('.sheet [data-no],.sheet .x')&&0")
    pg.keyboard.press('Escape')
    pg.evaluate("(async()=>{const a=await import('/js/core.js');a.commit(d=>{d.accounts.push({id:'ow1',name:'Ana',type:'owed',cur:'PHP',open:5000,include:true,archived:false});})})()")
    pg.evaluate("location.hash='#/owed'"); pg.wait_for_timeout(800)
    ok('Owed to You action buttons sit on one row', pg.evaluate("(()=>{const r=document.querySelector('.owedpage .debtrow .btnrow');const k=[...r.children];return k.length>=3&&new Set(k.map(c=>Math.round(c.getBoundingClientRect().top))).size===1&&r.scrollWidth<=r.clientWidth+1})()"))
    ok('no page errors', not errs); print(errs[:2])
print(sum(res),'/',len(res)); raise SystemExit(0 if all(res) else 1)
