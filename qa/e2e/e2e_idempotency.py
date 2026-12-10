"""END-TO-END IDEMPOTENCY: doing it again must not change anything.
 1 opening the app again and again (every start posts interest, runs Earn, repairs names, seeds tokens, sweeps loans): after the first start the data stays byte for byte the same
 2 restoring the same backup twice gives the same data as restoring it once
 3 a double tap on Save in the entry form makes one entry, not two
 4 the same entry saved from two taps in a row while editing keeps one record"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'tests'))
from qahelp import *
import pkhelp; pkhelp.patch()
DB = "(async()=>{const c=await import('/js/core.js');await c.flush();const d=c.get();return JSON.stringify({a:d.accounts,t:d.txs,c:d.categories,b:d.budgets,g:d.goals,s:d.settings})})()"
def snap(pg): return json.loads(pg.evaluate(DB))
def same(x, y): return json.dumps(x, sort_keys=True) == json.dumps(y, sort_keys=True)
def firstdiff(x, y):
    for k in x:
        if json.dumps(x[k], sort_keys=True) != json.dumps(y[k], sort_keys=True):
            if isinstance(x[k], list):
                mx = {r.get('id'): r for r in x[k]}; my = {r.get('id'): r for r in y[k]}
                if set(mx) != set(my): return f'{k}: {len(mx)} vs {len(my)} records'
                for i in mx:
                    if json.dumps(mx[i], sort_keys=True) != json.dumps(my[i], sort_keys=True): return f'{k}/{mx[i].get("name", i)}: ' + ','.join(f for f in mx[i] if mx[i].get(f) != my[i].get(f))
            else:
                return f'{k}: ' + ','.join(f for f in x[k] if json.dumps(x[k].get(f)) != json.dumps(y[k].get(f)))
    return ''
with sync_playwright() as p:
    ctx = new_ctx(p, 390, 844, touch=False); P = Page(ctx); pg = P.pg; boot_csv(P)
    # ============ 1. start the app again and again
    pg.goto(URL + 'index.html#/home'); pg.wait_for_timeout(1500); s1 = snap(pg)
    seen = []
    for i in range(3):
        pg.reload(); pg.wait_for_selector('#view'); pg.wait_for_timeout(1800); seen.append(snap(pg))
    ok('1a the number of entries, accounts and categories is the same after every restart', all(len(seen[0][k]) == len(s1[k]) for k in 'atcbg') and all(len(seen[0][k]) == len(seen[2][k]) for k in 'atcbg'), str([len(s1['t']), len(seen[0]['t']), len(seen[2]['t'])]))
    ok('1b after the first restart, every later restart leaves every record exactly as it was', same(seen[0], seen[1]) and same(seen[1], seen[2]), firstdiff(seen[0], seen[1]) or firstdiff(seen[1], seen[2]))
    ok('1c the first restart changes nothing the CSV import had already settled', same({k: s1[k] for k in 'atcbg'}, {k: seen[0][k] for k in 'atcbg'}), firstdiff(s1, seen[0]))
    # ============ 2. restore the same backup twice
    bk = pg.evaluate("import('/js/core.js').then(c=>JSON.stringify(c.get()))")
    def restore():
        pg.evaluate("(async(t)=>{const c=await import('/js/core.js');c.replaceAll(JSON.parse(t));await c.flush();})", bk) if False else pg.evaluate("t=>import('/js/core.js').then(async c=>{c.replaceAll(JSON.parse(t));await c.flush();})", bk)
        pg.wait_for_timeout(400); return snap(pg)
    r1 = restore(); r2 = restore()
    ok('2a restoring the same backup a second time gives exactly the same data', same(r1, r2), firstdiff(r1, r2))
    pg.reload(); pg.wait_for_selector('#view'); pg.wait_for_timeout(1500); r3 = snap(pg)
    ok('2b and starting the app after a restore changes nothing more', same(r2, r3), firstdiff(r2, r3))
    ok('2c the restored data has the same number of entries as before the backup', len(r1['t']) == len(seen[2]['t']))
    # ============ 3. a double tap on Save
    pg.goto(URL + 'index.html#/home'); pg.wait_for_timeout(600); n0 = len([t for t in snap(pg)['t'] if not t.get('deleted')])
    pg.click('.fab'); pg.wait_for_selector('#entry'); pg.fill('#f-amount', '77.77'); pg.type('#f-what', 'QA double tap', delay=15); pg.wait_for_timeout(400)
    pg.evaluate("(()=>{const b=document.querySelector('[data-e=save]');b.click();b.click();})()"); pg.wait_for_timeout(1000)
    mine = [t for t in snap(pg)['t'] if not t.get('deleted') and 'qa double tap' in (t.get('name') or '').lower()]
    ok('3a two taps on Save in the same moment make one entry', len(mine) == 1, str(len(mine)))
    ok('3b and the list grew by exactly one', len([t for t in snap(pg)['t'] if not t.get('deleted')]) == n0 + 1)
    # ============ 4. save an edit twice
    if mine:
        pg.evaluate("id=>import('/js/app.js').catch(()=>0).then(()=>window.sukli.openEntry({id}))", mine[0]['id']); pg.wait_for_selector('#entry'); pg.wait_for_timeout(400)
        pg.fill('#f-amount', '88.88'); pg.evaluate("(()=>{const b=document.querySelector('[data-e=save]');b.click();b.click();})()"); pg.wait_for_timeout(900)
        after = [t for t in snap(pg)['t'] if not t.get('deleted') and 'qa double tap' in (t.get('name') or '').lower()]
        ok('4a saving an edit with two taps keeps one record with the new amount', len(after) == 1 and abs(after[0]['amount'] - 88.88) < 1e-9, str([(t['amount']) for t in after]))
    errs, b404 = P.take(); ok('no script errors, no missing files', not errs and not b404, str(errs[:2] + b404[:2]))
finish()
