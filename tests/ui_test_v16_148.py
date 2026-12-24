"""v16.148: every pie enlarges by tapping the pie itself; the chosen portion is highlighted and its details sit below (phone) or beside (wide) the chart, never on it."""
import sys
from playwright.sync_api import sync_playwright
CSV = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/Transactions.csv'
ok = fail = 0
def check(n, c):
    global ok, fail
    print(('PASS ' if c else 'FAIL ') + n); ok += c; fail += (not c)
CLEAR = "document.querySelectorAll('#backupnudge').forEach(e=>e.remove());const t=document.querySelector('#toast,.toast');if(t)t.textContent=''"
RECTS = "(()=>{const r=e=>{const b=document.querySelector(e).getBoundingClientRect();return {t:b.top,b:b.bottom,l:b.left,r:b.right,w:b.width,h:b.height}};return {svg:r('.sheet.pieview svg.donut.lg'),side:r('.sheet.pieview .pvside'),vw:innerWidth,vh:innerHeight}})()"
def clear_of(r): return r['svg']['b'] <= r['side']['t'] + 1 or r['svg']['r'] <= r['side']['l'] + 1
with sync_playwright() as p:
    for label, vp, touch, shot in (('phone', {'width': 393, 'height': 852}, True, 'a'), ('wide', {'width': 1100, 'height': 760}, False, 'w'), ('landscape', {'width': 852, 'height': 393}, True, 'l')):
        b = p.chromium.launch(); pg = b.new_context(viewport=vp, has_touch=touch, is_mobile=touch, service_workers='block').new_page(); pg.set_default_timeout(9000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8123/'); pg.wait_for_selector('.welcome'); pg.wait_for_timeout(500); pg.evaluate("localStorage.setItem('sukli-went','pie')"); pg.evaluate(CLEAR)
        pg.click('[data-act=wz-old]'); pg.wait_for_selector('#first-file', state='attached'); pg.set_input_files('#first-file', CSV)
        pg.wait_for_selector('#setup'); pg.click('#setup .btn'); pg.wait_for_timeout(500); pg.evaluate(CLEAR)
        pg.evaluate("(async()=>{const c=await import('/js/core.js'),t=new Date().toISOString().slice(0,7);c.commit(d=>{const old=d.txs.filter(x=>x.date.startsWith('2025-06'));for(const x of old)d.txs.push({...x,id:c.uid(),date:t+x.date.slice(7)});d.settings.projIncome=400000})})()")
        pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(1500)
        pg.evaluate("document.querySelectorAll('.collbody[hidden]').forEach(e=>e.hidden=false)"); pg.wait_for_timeout(5000); pg.evaluate(CLEAR)
        for pid, name in (('went', 'Where It Went'), ('proj', 'Spending vs Expected Income'), ('budget', 'Budget'), ('invest', 'Investments')):
            tag = f'{label} {name}:'
            if pid == 'budget': pg.goto('http://localhost:8123/#/budget'); pg.wait_for_selector('svg.donut .slice'); pg.wait_for_timeout(700); pg.evaluate(CLEAR)
            if pid == 'invest':
                pg.goto('http://localhost:8123/#/invest'); pg.wait_for_selector('svg.donut[data-v=inv]'); pg.wait_for_timeout(700); pg.evaluate(CLEAR); pg.evaluate("document.querySelector('svg.donut[data-v=inv] .slice').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
            else:
                check(f'{tag} no separate Enlarge button', pg.locator('text=Enlarge the pie').count() == 0)
                sv = pg.locator(f'svg.donut[data-v={pid}]'); sv.scroll_into_view_if_needed()
                pg.evaluate(f"document.querySelector('svg.donut[data-v={pid}] .slice').dispatchEvent(new MouseEvent('click',{{bubbles:true}}))")
            pg.wait_for_timeout(700)
            if pg.locator('.sheet.pieview svg.donut.lg').count() == 0:
                check(f'{tag} the pie opens enlarged', pid == 'invest' and pg.locator('.sheet.pieview .empty').count() == 1)
                pg.keyboard.press('Escape'); pg.wait_for_timeout(500); continue
            check(f'{tag} the pie opens enlarged', pg.locator('.sheet').count() == 1)
            check(f'{tag} nothing is chosen yet', pg.locator('.sheet .slice.picked').count() == 0 and pg.locator('.sheet .pvhead').count() == 0)
            before = pg.evaluate(RECTS)
            n = pg.locator('.sheet .slice').count(); k = 1 if n > 1 else 0
            pg.evaluate(f"document.querySelectorAll('.sheet .slice')[{k}].dispatchEvent(new MouseEvent('click',{{bubbles:true}}))"); pg.wait_for_timeout(400)
            check(f'{tag} the portion is highlighted and the rest faded', pg.locator('.sheet .slice.picked').count() == 1 and pg.locator('.sheet .slice.dim').count() == n - 1 and pg.get_attribute('.sheet .slice.picked', 'stroke-width') == '34')
            txt = pg.locator('.sheet .pvdetail').inner_text()
            check(f'{tag} value, percentage and breakdown shown', '%' in txt and any(c.isdigit() for c in txt) and pg.locator('.sheet .pvdetail :is(ul,.bprog,p.hint,.btnrow)').count() > 0)
            after = pg.evaluate(RECTS)
            check(f"{tag} details never cover the pie", clear_of(after))
            check(f'{tag} the pie keeps its place and size', abs(after['svg']['w'] - before['svg']['w']) < 1 and abs(after['svg']['t'] - before['svg']['t']) < 1 and after['svg']['h'] > 120)
            check(f'{tag} the pie is fully on screen', after['svg']['t'] >= 0 and after['svg']['b'] <= after['vh'] + 1 and after['svg']['l'] >= 0 and after['svg']['r'] <= after['vw'] + 1)
            if label != 'phone': check(f'{tag} details beside the pie', after['svg']['r'] <= after['side']['l'] + 1)
            else: check(f'{tag} details below the pie', after['svg']['b'] <= after['side']['t'] + 1)
            pg.screenshot(path=f'/tmp/pp/{shot}-{pid}.png')
            pg.evaluate("document.querySelector('.sheet .pie-lab.tap').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); pg.wait_for_timeout(300)
            check(f'{tag} a percentage label also chooses its portion', pg.locator('.sheet .slice.picked').count() == 1 and pg.get_attribute('.sheet .slice.picked', 'data-pk') == pg.locator('.sheet .pie-lab.tap').first.get_attribute('data-pk'))
            pg.evaluate("document.querySelector('.sheet .pielegend button.on').click()"); pg.wait_for_timeout(300)
            check(f'{tag} tapping it again clears', pg.locator('.sheet .slice.picked').count() == 0)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
            check(f'{tag} closes cleanly', pg.locator('.sheet').count() == 0)
        # a legend name on Home opens the big pie with that part chosen, and a Budget warning does the same
        pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(900); pg.evaluate("document.querySelectorAll('.collbody[hidden]').forEach(e=>e.hidden=false)")
        pg.evaluate("document.querySelector('.wentpie .pielegend button[data-k]').click()"); pg.wait_for_timeout(600)
        check(f'{label}: a Home legend name opens with it chosen', pg.locator('.sheet.pieview .slice.picked').count() == 1)
        pg.evaluate("document.querySelector('.sheet .pvdetail [data-act=grp]').click()"); pg.wait_for_timeout(700)
        check(f'{label}: See entries opens the group on top', pg.locator('.sheet').count() == 2)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(500); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
        pg.goto('http://localhost:8123/#/budget'); pg.wait_for_selector('svg.donut .slice'); pg.wait_for_timeout(600)
        pg.evaluate("(async()=>{const c=await import('/js/core.js');const g=document.querySelector('#bpie details.pierow').dataset.k;c.commit(d=>{d.budgets.push({id:'b148',group:g,amount:1})})})()"); pg.wait_for_timeout(900)
        pg.evaluate("document.querySelector('.bwarn [data-act=slice]').click()"); pg.wait_for_timeout(600)
        check(f'{label}: a Budget warning opens the pie on that group', pg.locator('.sheet.pieview .slice.picked').count() == 1 and pg.locator('.sheet.pieview .pvdetail .bprog').count() == 1)
        pg.evaluate("document.querySelector('.sheet.pieview .pvdetail [data-act=budget]').click()"); pg.wait_for_timeout(900)
        check(f'{label}: Change budget still opens its dialog', pg.locator('.sheet input[type=number]').count() == 1 and pg.locator('.sheet.pieview').count() == 0)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
        check(f'{label}: no page errors {errs}', not errs)
        b.close()
print(ok, 'passed', fail, 'failed'); sys.exit(1 if fail else 0)
