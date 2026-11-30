# v16.59: the backup folder is remembered (a mocked folder handle stands in for the real picker)
from playwright.sync_api import sync_playwright
R = []
def ok(n, c): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
MOCK = """window.showDirectoryPicker = async () => { const root = await navigator.storage.getDirectory(); return root.getDirectoryHandle('GDrive-test', {create:true}); };"""
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 402, 'height': 874}, service_workers='block'); ctx.add_init_script(MOCK); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file', state='attached')
    pg.set_input_files('#first-file', '/home/claude/Transactions.csv'); pg.wait_for_selector('#setup', timeout=20000); pg.click('#setup .btn'); pg.wait_for_timeout(1000)
    pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("location.hash='#/settings'"); pg.wait_for_timeout(800); pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true)")
    ok('no folder yet: a Choose button is shown', pg.locator('[data-act=backup-folder]').count() == 1 and 'No backup folder' in pg.inner_text('#bkfolder'))
    pg.click('[data-act=backup-folder]'); pg.wait_for_timeout(800); pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true)")
    ok('the folder name is shown', 'GDrive-test' in pg.inner_text('#bkfolder'))
    pg.click('[data-act=export-json]:visible >> nth=0'); pg.wait_for_timeout(1200)
    n = pg.evaluate("""async () => { const r = await navigator.storage.getDirectory(); const d = await r.getDirectoryHandle('GDrive-test'); const out = []; for await (const [k] of d.entries()) out.push(k); return out; }""")
    ok('the backup file was written into the folder %s' % n, len(n) == 1 and n[0].startswith('sukli-backup-') and n[0].endswith('.json'))
    pg.goto('http://localhost:8123/#/home'); pg.wait_for_timeout(2500); pg.evaluate("document.getElementById('backupnudge')&&document.getElementById('backupnudge').remove()")
    pg.evaluate("location.hash='#/settings'"); pg.wait_for_timeout(1000); pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true)")
    ok('the folder is still remembered after a reload', 'GDrive-test' in pg.inner_text('#bkfolder'))
    pg.click('[data-act=backup-folder-forget]'); pg.wait_for_timeout(600); pg.evaluate("document.querySelectorAll('details.sgroup').forEach(d=>d.open=true)")
    ok('forgetting the folder clears it', 'No backup folder' in pg.inner_text('#bkfolder'))
    ok('no page errors %s' % errs, not errs)
    b.close()
print('fails', R.count(False)); raise SystemExit(1 if False in R else 0)
