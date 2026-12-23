# v16.137: help chevrons keep boxes aligned; loan payment charts
import os, subprocess
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
CSV='/home/claude/Transactions.csv'
node=subprocess.run(['node','--input-type=module','-e',"""
import {amortSchedule,amortFacts} from './js/amort.js';
const s=amortSchedule({principal:500000,rate:8.5,months:60}),f=amortFacts(s),h=amortFacts(amortSchedule({principal:3000000,rate:7,months:360})),z=amortSchedule({principal:1000,rate:0,months:10});
console.log(JSON.stringify({bal:Math.round(s.rows[59].balance*100),paid:Math.round(s.rows.reduce((a,x)=>a+x.pay,0)),sum:Math.round(s.rows.reduce((a,x)=>a+x.principal,0)),ci:Math.round(s.totalInterest),first:Math.round(f.firstInterestPct),hi:h.interestFirst,hc:h.crossAt,zi:z.totalInterest}))"""],capture_output=True,text=True).stdout
import json; j=json.loads(node)
ok('schedule ends at zero owed', j['bal']==0)
ok('principal paid adds up to the loan', abs(j['sum']-500000)<1)
ok('interest is the total repaid minus borrowed', abs(j['ci']-(j['paid']-500000))<2)
ok('long loan: interest is the bigger part first, principal passes it later', j['hi'] and 200<j['hc']<300)
ok('no-interest loan has no interest', j['zi']==0)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':393,'height':852},service_workers='block'); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file',state='attached')
    pg.set_input_files('#first-file',CSV); pg.wait_for_selector('#setup',timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(800)
    pg.evaluate("(async()=>{const m=await import('/js/loans.js');m.openLoanPlanner()})()"); pg.wait_for_selector('#lp')
    pg.fill('#lp [name=principal]','3000000'); pg.fill('#lp [name=rate]','7'); pg.fill('#lp [name=months]','360'); pg.wait_for_timeout(300)
    ok('charts are drawn in the planner', pg.locator('#lp-out .amort svg.amchart').count()==2)
    ok('says most of the first payment is interest', 'goes to interest' in pg.inner_text('#lp-out .amort'))
    tops=lambda: pg.evaluate("[...document.querySelectorAll('#lp .two')].slice(0,2).map(t=>[...t.querySelectorAll('input')].map(i=>Math.round(i.getBoundingClientRect().top)))")
    t0=tops(); ok(f'boxes in a row line up {t0}', all(len(set(r))==1 for r in t0))
    pg.click('#lp .tipbtn[data-tip=rate]'); pg.wait_for_timeout(250)
    ok('help opens in its own room and the boxes in a row stay level', all(len(set(r))==1 for r in tops()) and pg.evaluate("getComputedStyle(document.querySelector('#lp .tipbox')).position")=='static')
    ok('help text is shown', 'nominal' in pg.inner_text('#lp .tipbox'))
    ok('help is a chevron, no question mark', pg.inner_text('#lp .tipbtn[data-tip=rate]').strip()=='')
    pg.click('#lp .tipbtn[data-tip=rate]'); pg.wait_for_timeout(900)
    ok('tapping the chevron again closes it', pg.locator('#lp .tipbox').count()==0)
    ok('labels stay on one line', pg.evaluate("[...document.querySelectorAll('#lp .field > span.hastip')].every(s=>s.getBoundingClientRect().height<=30)"))
    ok('no page errors', not errs); print(errs[:2])
print(sum(res),'/',len(res)); raise SystemExit(0 if all(res) else 1)
