# Helpers for forms whose <select> is hidden behind the shared picker (js/picker.js).
def choose(pg, sel, text=None, value=None):
    """Pick an option the way the user ends up with it: set the hidden select and fire change."""
    pg.evaluate("""([sel,text,value])=>{const s=document.querySelector(sel);const o=[...s.options].find(o=>value!=null?o.value===value:o.textContent.includes(text));if(!o)throw new Error('no option '+(text||value)+' in '+sel);s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));}""",[sel,text,value])
def open_menu(pg, kind, nth=0):
    pg.click(f'#view [data-act=inv-add] >> nth={nth}' if pg.locator('#view [data-act=inv-add]').count() else '#tabs [data-act=add]'); pg.wait_for_selector(f'.sheet [data-k={kind}]'); pg.click(f'.sheet [data-k={kind}]')

def open_all(pg):
    """Settings sections are folded <details> (v13.7) and collapsible cards re-collapse: open them all so controls inside can be clicked."""
    pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true);document.querySelectorAll('.collbody[hidden]').forEach(e=>e.hidden=false)")
    pg.wait_for_timeout(150)

def patch():
    patch_reveal()
    """Many forms now hide the <select> behind the shared picker (js/picker.js), so select_option cannot click it. This makes
    page.select_option set the hidden select and fire input + change, the way the picker does. If the select is not found it falls back."""
    from playwright.sync_api import Page
    if getattr(Page.select_option, '_patched', False): return
    orig = Page.select_option
    JS = """([sel,v,label,idx])=>{const s=document.querySelector(sel);if(!s||s.tagName!=='SELECT')return false;
      const o=[...s.options];let m=null;if(v!=null)m=o.find(x=>x.value===v)||o.find(x=>x.textContent.trim()===v);
      if(!m&&label!=null)m=o.find(x=>x.textContent.trim()===label);if(!m&&idx!=null)m=o[idx];if(!m)return false;
      s.value=m.value;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));return true;}"""
    def sel(self, selector, value=None, **kw):
        v = value if isinstance(value, str) else None
        if isinstance(value, dict): kw = {**value, **kw}
        if self.evaluate(JS, [selector, v if v is not None else kw.get('value'), kw.get('label'), kw.get('index')]): return []
        return orig(self, selector, value, **kw)
    sel._patched = True
    Page.select_option = sel
    # the same for a locator: pg.locator('#x').select_option(...) on a select the app list now hides
    from playwright.sync_api import Locator
    origL = Locator.select_option
    LJS = """(s,[v,label,idx])=>{if(!s||s.tagName!=='SELECT')return false;const o=[...s.options];let m=null;if(v!=null)m=o.find(x=>x.value===v)||o.find(x=>x.textContent.trim()===v);
      if(!m&&label!=null)m=o.find(x=>x.textContent.trim()===label);if(!m&&idx!=null)m=o[idx];if(!m)return false;
      s.value=m.value;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));return true;}"""
    def lsel(self, value=None, **kw):
        v = value if isinstance(value, str) else None
        if isinstance(value, dict): kw = {**value, **kw}
        try:
            if self.first.evaluate(LJS, [v if v is not None else kw.get('value'), kw.get('label'), kw.get('index')]): return []
        except Exception: pass
        return origL(self, value, **kw)
    Locator.select_option = lsel

REVEAL = """(sel)=>{let el=null;try{el=document.querySelector(sel)}catch(e){return false}
  const fp=document.querySelector('#tr-feepanel'); let k0=0; if(fp&&fp.hidden&&/data-fm|name=fee|data-resp|feeAcct/.test(sel)){document.querySelector('#tr-feerow').click();k0=1}
  if(!el)return k0>0;let n=el,k=k0;while(n&&n!==document.body){if(n.tagName==='DETAILS'&&!n.open){n.open=true;k++}
  if(n.classList&&n.classList.contains('collbody')&&n.hidden){n.hidden=false;k++}n=n.parentElement}return k>0}"""
def patch_reveal():
    """Settings sections are folded <details>, cards collapse: open whatever hides a control before the test clicks or waits for it."""
    from playwright.sync_api import Page
    if getattr(Page.click, '_revealed', False): return
    def wrap(name):
        orig = getattr(Page, name)
        def f(self, selector, *a, **kw):
            if isinstance(selector, str) and not selector.startswith(('xpath=', 'text=')):
                try: self.evaluate(REVEAL, selector)
                except Exception: pass
            if name == 'click' and isinstance(selector, str) and 'data-e' in selector and 'save' in selector:
                try: self.evaluate("document.querySelectorAll('.popwin [data-e=items-done],.popwin [data-e=oth-done],.popwin [data-e=cb-done],.popwin [data-e=shop-done]').forEach(b=>b.click())")
                except Exception: pass
            if name in ('click', 'tap', 'dblclick', 'hover', 'check', 'uncheck'):
                try: self.evaluate("document.getElementById('backupnudge')?.remove()")   # the evening backup reminder (after 20:00) must not cover what a test taps
                except Exception: pass
            return orig(self, selector, *a, **kw)
        f._revealed = True; setattr(Page, name, f)
    for n in ('click', 'fill', 'tap', 'check', 'uncheck', 'press', 'dblclick', 'type', 'hover'): wrap(n)
    ow = Page.wait_for_selector
    def w(self, selector, *a, **kw):
        st = kw.get('state', 'visible')
        if st == 'visible':
            try: ow(self, selector, state='attached', timeout=kw.get('timeout', 30000))
            except Exception: pass
            try: self.evaluate(REVEAL, selector)
            except Exception: pass
            try:   # a <select> the app list now stands in for is present, though not drawn
                if self.evaluate("(s)=>{const e=document.querySelector(s);return !!e&&e.tagName==='SELECT'&&e.dataset.picked!=null&&getComputedStyle(e).display==='none'}", selector): return self.query_selector(selector)
            except Exception: pass
        return ow(self, selector, *a, **kw)
    Page.wait_for_selector = w

def acc_side(pg, side='liabs'):
    """v16.20: Accounts shows Assets or Liabilities, one at a time. Switch to the side the test needs."""
    if pg.locator(f'[data-act=accside][data-v={side}]').count() and pg.locator(f'[data-act=accside][data-v={side}][aria-pressed=true]').count() == 0:
        pg.click(f'[data-act=accside][data-v={side}]'); pg.wait_for_timeout(300)


def pick_people(pg, ids):
    """Paid for Others: choose people in the drop-down rows (v16.101): add rows until there is one per person, then pick each."""
    ids = list(ids)
    for _ in range(12):
        if pg.locator('select.oth-who').count() >= len(ids): break
        pg.click('[data-e=oth-add]'); pg.wait_for_timeout(150)
    for i, v in enumerate(ids):
        pg.evaluate("([i,v])=>{const s=document.querySelectorAll('select.oth-who')[i];s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))}", [i, v]); pg.wait_for_timeout(200)   # the native select is hidden behind the picker button

# v16.160: Transactions filters live behind the "Filters" button; open it (no-op when it is already open)
def filters(pg):
    pg.wait_for_selector('[data-act=f-toggle], .selbar', state='attached')
    pg.evaluate("if(!document.getElementById('fpanel'))document.querySelector('[data-act=f-toggle]')?.click()")
    pg.wait_for_selector('#fpanel', state='attached')
