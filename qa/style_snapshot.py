# Computed-style snapshot of the main screens, to prove a CSS clean-up changes nothing visible.
#   python3 qa/style_snapshot.py save out.json      (before the change)
#   python3 qa/style_snapshot.py diff out.json      (after: lists every element whose computed style changed)
# Take both snapshots on the same day: dates and balances on screen change with the clock and show up as differences.
# Needs the app on http://localhost:8123 and the sample CSV (default /home/claude/Transactions.csv).
import sys, json, os
sys.path.insert(0, 'tests')
from playwright.sync_api import sync_playwright
import pkhelp; pkhelp.patch()
CSV = os.environ.get('CSV', '/home/claude/Transactions.csv')
ROUTES = ['home','ledger','review','accounts','reports','settings','calendar','budget','cashflow','categories','accountset','outlook','bin','analytics','debts','owed','reimburse','savings','spend','trips','styleguide','modelguide','rates']
INV = ['overview','platform','calendar','accounts','holdings','performance']
LOOKS = [('theme1','light'),('theme1','dark'),('legacy','light'),('legacy','dark')]
JS = """()=>{const out=[];const h=s=>{let x=5381;for(let i=0;i<s.length;i++)x=((x<<5)+x+s.charCodeAt(i))|0;return x};
 const roots=[...document.querySelectorAll('#view, #tabs, header, .scrim, .sheet')];const seen=new Set();
 for(const r of roots){for(const e of [r,...r.querySelectorAll('*')]){if(seen.has(e))continue;seen.add(e);const cs=getComputedStyle(e);const ps=[];for(let i=0;i<cs.length;i++)ps.push(cs[i]);ps.sort();let s='';for(const p of ps)s+=p+':'+cs.getPropertyValue(p)+';';
  let path=e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\\s+/).filter(c=>c!=='enter'&&c!=='show').join('.'):'');out.push([path,h(s)])}}return out}"""
def run():
    snap = {}
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width':402,'height':874}, service_workers='block'); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV); pg.wait_for_selector('#setup', timeout=30000); pg.click('#setup .btn'); pg.wait_for_timeout(1200)
        pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
        pg.mouse.move(0, 0)
        pg.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}')
        ONLY=[x for x in os.environ.get('ONLY','').split(',') if x]
        def grab(key):
            if ONLY and not any(x in key for x in ONLY): return
            pg.wait_for_timeout(600); snap[key] = pg.evaluate(JS)
        for design, theme in LOOKS:
            pg.evaluate("async([d,t])=>{const m=await import('/js/appearance.js');m.setLook({design:d,theme:t})}", [design, theme]); pg.wait_for_timeout(300)
            for r in ROUTES:
                pg.evaluate("h=>{location.hash=h}", '#/'+r); pg.wait_for_timeout(250); grab(f'{design}/{theme}/{r}')
            pg.evaluate("h=>{location.hash=h}", '#/invest'); pg.wait_for_timeout(500)
            for s in INV:
                pg.evaluate("s=>{const e=document.querySelector(`[data-act=inv-sec][data-v=${s}]`);if(e)e.click()}", s); pg.wait_for_timeout(250); grab(f'{design}/{theme}/invest-{s}')
            for kind in ('income','transfer'):   # expense has a late, time-dependent suggestion row, so it is left out
                pg.evaluate("h=>{location.hash=h}", '#/home'); pg.wait_for_timeout(200)
                pg.evaluate("async k=>{const m=await import('/js/entry.js');m.openEntry({preset:{kind:k}})}", kind); pg.wait_for_timeout(1500); grab(f'{design}/{theme}/entry-{kind}')
                pg.evaluate("document.querySelectorAll('.scrim').forEach(e=>e.remove())")
        b.close()
    return snap, errs
def main():
    mode, path = sys.argv[1], sys.argv[2]
    snap, errs = run()
    if mode == 'save':
        json.dump(snap, open(path, 'w')); print('saved', len(snap), 'screens', sum(len(v) for v in snap.values()), 'elements', errs[:3])
    else:
        old = json.load(open(path)); bad = 0
        for k, v in old.items():
            n = snap.get(k, [])
            if len(n) != len(v): print('DIFF count', k, len(v), len(n)); bad += 1; continue
            d = [(a[0], i) for i, (a, c) in enumerate(zip(v, n)) if a != c]
            if d: bad += 1; print('DIFF', k, len(d), 'e.g.', [x[0][:90] for x in d[:4]])
        print('NO CHANGE' if not bad else 'CHANGED %d screens' % bad, errs[:3]); sys.exit(1 if bad else 0)
main()
