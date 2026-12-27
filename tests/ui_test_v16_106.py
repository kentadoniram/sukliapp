# v16.106: pie leader lines end on their slice, labels never overlap or get clipped; tags are light; Outlook head
import os, sys, math
sys.path.insert(0, os.path.dirname(__file__)); import pkhelp
from playwright.sync_api import sync_playwright
R = []
def ok(n, c, x=''): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n, x if not c else '')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 402, 'height': 874}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1200)
    pg.evaluate("localStorage.setItem('sukli-went','pie')"); pg.reload(); pg.wait_for_selector('.wentpie'); pg.wait_for_timeout(600)
    d = pg.evaluate("""()=>{const s=document.querySelector('.wentpie svg'),vb=s.viewBox.baseVal;return {vb:[vb.x,vb.y,vb.width,vb.height],labs:[...s.querySelectorAll('.pie-lab')].map(g=>{const pl=g.querySelector('polyline').getAttribute('points').trim().split(/\\s+/).map(q=>q.split(',').map(Number)),dt=g.querySelector('circle'),t=g.querySelector('text'),bb=t.getBBox();return {a0:pl[0],last:pl[pl.length-1],dot:[+dt.getAttribute('cx'),+dt.getAttribute('cy')],bb:[bb.x,bb.y,bb.width,bb.height],txt:t.textContent}})}}""")
    labs = d['labs']; vb = d['vb']
    ok('slices are labelled', len(labs) >= 4, len(labs))
    ok('every leader line starts at a dot on the ring edge (65 from the centre)', all(abs(math.hypot(l['dot'][0] - 70, l['dot'][1] - 70) - 65) < 0.6 and l['a0'] == l['dot'] for l in labs))
    ok('every leader line ends at its label', all(abs(l['last'][1] - (l['bb'][1] + l['bb'][3] / 2)) < 4 for l in labs), [(l['last'], l['bb']) for l in labs][:2])
    ok('no label is clipped by the picture', all(l['bb'][0] >= vb[0] and l['bb'][0] + l['bb'][2] <= vb[0] + vb[2] and l['bb'][1] >= vb[1] and l['bb'][1] + l['bb'][3] <= vb[1] + vb[3] for l in labs), [(l['txt'], l['bb']) for l in labs if l['bb'][0] < vb[0] or l['bb'][0] + l['bb'][2] > vb[0] + vb[2]])
    ok('labels on one side never overlap', all(abs(a['bb'][1] - c['bb'][1]) >= 11 for i, a in enumerate(labs) for c in labs[i + 1:] if (a['last'][0] > 70) == (c['last'][0] > 70)))
    # tags are light
    pg.evaluate("async()=>{const c=await import('/js/core.js');c.commit(d=>{d.txs.filter(x=>!x.deleted&&x.kind==='expense').slice(0,3).forEach(x=>{x.labels='Trip';c.stamp(x)})})}")
    pg.evaluate("location.hash='#/ledger'"); pkhelp.filters(pg); pg.wait_for_selector('.tagbar .chip'); pg.wait_for_timeout(500)
    lum = lambda sel: pg.evaluate("(s)=>{const m=getComputedStyle(document.querySelector(s)).backgroundColor.match(/[\\d.]+/g).map(Number);const k=m.slice(0,3).every(v=>v<=1)?255:1;return (0.2126*m[0]+0.7152*m[1]+0.0722*m[2])*k}", sel)
    ok('tag chips have a light background', lum('.tagbar .chip') > 215, lum('.tagbar .chip'))
    pg.click('.tagbar .chip'); pg.wait_for_timeout(400)
    ok('a chosen tag chip stays light too', lum('.tagbar .chip.on') > 190 if pg.locator('.tagbar .chip.on').count() else True, lum('.tagbar .chip'))
    if pg.locator('.pill.tagpill').count(): ok('the tag pill beside an entry is light', lum('.pill.tagpill') > 215, lum('.pill.tagpill'))
    # Outlook
    pg.evaluate("location.hash='#/outlook'"); pg.wait_for_selector('.outhero'); pg.wait_for_timeout(500)
    ok('the Outlook head shows the forecast, a range meter and a verdict', pg.locator('.outhero .oh-v').count() == 1 and pg.locator('.outhero .fcrange').count() == 1 and pg.locator('.outhero .fcverdict').count() == 1)
    ok('the forecast marker sits inside the range bar', pg.evaluate("()=>{const m=document.querySelector('.fcr-mark').getBoundingClientRect(),t=document.querySelector('.fcr-track').getBoundingClientRect();return m.left>=t.left-3&&m.right<=t.right+3}"))
    ok('how it is worked out is folded by default', pg.locator('[data-sec=o-how].closed').count() == 1)
    pg.click('[data-sec=o-how] .collhead'); pg.wait_for_timeout(300)
    ok('and opens to the explanation', 'Based on the' in pg.inner_text('[data-sec=o-how]'))
    ok('tips and warnings are tinted cards with an icon', pg.evaluate("()=>{const l=document.querySelector('.ins li');return getComputedStyle(l,'::before').content!=='none'&&getComputedStyle(l).borderLeftWidth==='0px'}"))
    ok('no horizontal scroll at phone width', pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    ok('no script errors', not errs, errs)
    b.close()
print('fails', R.count(False)); sys.exit(1 if False in R else 0)
