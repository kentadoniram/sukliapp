# Loaded by Python itself when tests/ci is on PYTHONPATH (run-all-tests.sh and qa/run_qa.py do that).
# The backup reminder appears every day after 20:00 (js/backup.js) and sits over the bottom of the screen, so a test that runs in the
# evening could not click what it covers. It is hidden in test browsers so a test gives the same result at any time of day.
from playwright.sync_api import Browser
_JS = "document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#backupnudge{display:none!important}';document.head.appendChild(s)})"
_page, _ctx = Browser.new_page, Browser.new_context
def new_page(self, *a, **k):
    pg = _page(self, *a, **k); pg.add_init_script(_JS); return pg
def new_context(self, *a, **k):
    c = _ctx(self, *a, **k); c.add_init_script(_JS); return c
Browser.new_page, Browser.new_context = new_page, new_context
