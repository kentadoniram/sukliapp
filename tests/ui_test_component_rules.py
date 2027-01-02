# v15.13: guard rails for the component system. Counts may only go DOWN; lower the numbers when you move screens over.
import re, glob
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
BUTTONS_BASELINE=0       # hand-written <button in js/*.js outside components.js
FIELDS_BASELINE=0        # hand-written <label class="field in js/*.js outside components.js (use textField / selectField / field)
CARDRULE_BASELINE=0     # rules in styles.css with their own fill + outline + corner (not using the card-kind table)
HEX_BASELINE=0            # raw hex colours in styles.css outside :root blocks
css=open('design.css').read()+open('styles.css').read()   # v16.11: the design layer (design.css) defines the tokens, styles.css uses them
styles_only=open('styles.css').read()
js={f:open(f).read() for f in glob.glob('js/*.js')}
# 1. every var(--x) used in the CSS exists (set in CSS or by the app at run time)
SET_AT_RUNTIME={'--fs','--vvh','--vvt','--coin','--d','--heat','--pc'}
used=set(re.findall(r'var\((--[a-z0-9-]+)',css)); defined=set(re.findall(r'(--[a-z0-9-]+)\s*:',css))|SET_AT_RUNTIME
ok('every colour/size token used in styles.css is defined %s'%sorted(used-defined), not (used-defined))
ok('no hex fallbacks hiding a missing token', len(re.findall(r'var\(--[a-z0-9-]+, *#[0-9a-fA-F]{3,8}\)',css))<=3)
# 2. ratchets
nb=sum(len(re.findall(r'<button',t)) for f,t in js.items() if not f.endswith('components.js'))
ok('hand-written buttons %d (limit %d)'%(nb,BUTTONS_BASELINE), nb<=BUTTONS_BASELINE)
nfl=sum(len(re.findall(r'<label class="field',t)) for f,t in js.items() if not f.endswith('components.js'))
ok('hand-written field labels %d (limit %d)'%(nfl,FIELDS_BASELINE), nfl<=FIELDS_BASELINE)
noroot=re.sub(r'/\*.*?\*/','',re.sub(r':root[^{]*\{[^}]*\}','',css),flags=re.S)
nh=len(re.findall(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b',noroot))
ok('raw hex colours outside :root %d (limit %d)'%(nh,HEX_BASELINE), nh<=HEX_BASELINE)
# v16.190: the compact list spacing must also reach wrapped rows (.delrow), so its rules may not use a direct-child selector
narrow=re.findall(r'\.rows\.plain > \.row(?:\.cur)?(?: \.rmain[^,{]*)?\s*(?=[,{])',styles_only)
ok('compact list spacing rules reach wrapped rows %s'%narrow, not narrow)
# v16.11 ratchets: sizes, radii and gaps come from the design layer, not from numbers typed into styles.css
raw_fs=len(re.findall(r'(?<![-\w])font-size:\s*calc\([\d.]+px \* var\(--fs',styles_only))
ok('no raw font-size calc() in styles.css, use var(--fz-N) from design.css (%d)'%raw_fs, raw_fs==0)
raw_r=len(re.findall(r'border-radius:\s*(?:6|8|10|12|14|16|18|22|99|999)px\s*(?:;|}|!)',styles_only))
ok('no raw 6/8/10/12/14/16/18/22/999px radius in styles.css, use the radius scale (%d)'%raw_r, raw_r==0)
raw_h=len(re.findall(r'(?<![-\w])min-height:\s*(?:2[6-9]|[3-5]\d|6[0-2])px',styles_only))
ok('no raw min-height of 26 to 62px in styles.css, use var(--h-N) or a role like --h-field (%d)'%raw_h, raw_h==0)
nchip=len(re.findall(r'(?m)^\.chip\s*\{',styles_only))
ok('.chip has exactly one base definition (%d)'%nchip, nchip==1)
raw_g=len(re.findall(r'(?<![-\w])gap:\s*(?:2|4|6|8|10|12)px\s*;',styles_only))
ok('no raw single gap of 2/4/6/8/10/12px, use the spacing scale (%d)'%raw_g, raw_g==0)
# v16.12: a card-like rule (fill + outline + corner) must take its look from the card-kind table in design.css (var(--cd-*)); controls are the ones left
nc=len([1 for sel,body in re.findall(r'(?m)^([^\n{}@]+?)\s*\{([^{}]*)\}',styles_only) if re.search(r'(?<![-\w])border:\s*1px solid',body) and 'border-radius' in body and re.search(r'background:\s*var\(--(sheet|tint)\b',body) and 'var(--cd-' not in body])
ok('rules that draw their own fill + outline + corner instead of the card-kind or control-kind table: %d (limit %d)'%(nc,CARDRULE_BASELINE), nc<=CARDRULE_BASELINE)
# v16.51 ratchets from the design audit (docs/DESIGN_AUDIT.md). They may only go DOWN; lower the numbers when you consolidate.
FONTSIZE_VALUES_BASELINE=20   # distinct font-size values (the scale has 12 steps: --fz-N)
IMPORTANT_BASELINE=59         # !important declarations (each one is a specificity fight that was lost)
INLINE_STYLE_BASELINE=34     # style=" attributes written inside js/*.js
SPACEBETWEEN_BASELINE=12      # rules that lay out a label-and-figure row by hand (the one row is .kvrow / rowHtml)
_all=[(a,b) for a,b in re.findall(r'([^{}]+)\{([^{}]*)\}',css)]
_fz=set(m.strip() for _,b in _all for m in re.findall(r'font-size:\s*([^;]+)',b))
ok('distinct font-size values %d (limit %d)'%(len(_fz),FONTSIZE_VALUES_BASELINE), len(_fz)<=FONTSIZE_VALUES_BASELINE)
ok('!important declarations %d (limit %d)'%(css.count('!important'),IMPORTANT_BASELINE), css.count('!important')<=IMPORTANT_BASELINE)
_inl=sum(len(re.findall(r'style="',t)) for t in js.values())
ok('inline style attributes in js %d (limit %d)'%(_inl,INLINE_STYLE_BASELINE), _inl<=INLINE_STYLE_BASELINE)
_sb=sum(1 for _,b in _all if 'space-between' in b)
ok('hand-made space-between rules %d (limit %d)'%(_sb,SPACEBETWEEN_BASELINE), _sb<=SPACEBETWEEN_BASELINE)
# v16.54 ratchets: padding values, raw radii and dead CSS may only go down
_pd=set(m.strip() for _,b in _all for m in re.findall(r'(?<![-\w])padding:\s*([^;]+)',b))
ok('distinct padding values %d (limit 105)'%len(_pd), len(_pd)<=105)
_rr=[m.strip() for _,b in _all for m in re.findall(r'border-radius:\s*([^;]+)',b) if re.search(r'(?<![\w.-])[1-9]\d*(?:\.\d+)?px',m)]
ok('raw border-radius values %d (limit 0): use the --r-* scale'%len(_rr), len(_rr)<=0)
_src=open('index.html').read()+''.join(js.values())
_cls=set(c for c in re.findall(r'(?<![\w-])\.([a-zA-Z_][\w-]*)',re.sub(r'/\*.*?\*/','',css,flags=re.S)) if not re.match(r'(nf-|pvf-|pkh\d|ui-card--)',c))
_dead=[c for c in _cls if not re.search(r'(?<![\w-])'+re.escape(c)+r'(?![\w-])',_src)]
ok('class names in the CSS that nothing uses %d (limit 0) %s'%(len(_dead),_dead[:6]), len(_dead)==0)
# v16.57 ratchets: no hard-coded spacing or border widths, and rules are not written twice
_px=re.compile(r'(?<![\w.-])[1-9]\d*(?:\.\d+)?px')
_hard=[p+': '+v for p,v in re.findall(r'(?<![-\w])((?:margin(?:-[a-z]+)?|gap|row-gap|column-gap|padding(?:-[a-z]+)?)):\s*([^;{}]+);',css) if _px.search(v)]
ok('hard-coded px in margin/gap/padding: %d (limit 0, use --sp-N) %s'%(len(_hard),_hard[:3]), len(_hard)==0)
_bw=re.findall(r'(?<![\w.-])[12]px\s+(?:solid|dashed|dotted)',css)
ok('hard-coded 1px/2px border widths: %d (limit 0, use --bw / --bw-2)'%len(_bw), len(_bw)==0)
# v16.74 ratchets: every remaining design literal comes from a token (design.css), none typed into a rule
_lit=re.compile(r'(?<![\w.-])-?\d*\.?\d+px')
def _rules(text):
    for m in re.finditer(r'([^{}]*)\{([^{}]*)\}',text):
        for d in m.group(2).split(';'):
            if ':' in d:
                k,v=d.split(':',1); yield k.strip(), re.sub(r'(var|env)\([^)]*\)','',v)
_all=css+open('design.css').read()
for _name,_props in (('border and outline widths and offsets',r'(border(-[a-z]+)*(-width)?|outline|outline-offset|stroke-width|text-underline-offset)'),('letter-spacing',r'letter-spacing'),('translate, blur, background size and position',r'(transform|filter|background-size|background-position|perspective|vertical-align)'),('grid columns, rows and flex basis',r'(grid-template-(columns|rows)|flex)'),('font shorthand',r'font')):
    _bad=[k+': '+v.strip() for k,v in _rules(re.sub(r'/\*.*?\*/','',_all,flags=re.S)) if re.fullmatch(_props,k) and not k.startswith('--') and _lit.search(v) and not re.search(r'(^|\s)0px',v)]
    ok('hard-coded px in %s: %d (limit 0, use the tokens in design.css) %s'%(_name,len(_bad),_bad[:3]), len(_bad)==0)
import glob as _g
_jsx=[f for f in _g.glob('js/*.js') if f not in ('js/palette.js',) and re.search(r'style="[^"]*[0-9]px',open(f).read())]
ok('inline style attributes in js with a typed px size: %d (limit 0, use a token) %s'%(len(_jsx),_jsx[:3]), len(_jsx)==0)
# v16.59 ratchet: shadows come from tokens (--sh-*, --ring-*, --ic-sh-*); no rule outside the token blocks writes its own shadow
_sh=set()
for _m in re.finditer(r'([^{}]+)\{([^{}]*)\}',css):
    if _m.group(1).strip().startswith((':root {','*,')) or _m.group(1).strip()==':root': continue
    for _d in re.finditer(r'(?<![-\w])(?:box-shadow|text-shadow|filter)\s*:\s*([^;]+)',_m.group(2)):
        if re.search(r'\d+(?:\.\d+)?px|rgba?\(|#[0-9a-fA-F]{3,6}',_d.group(1)) and 'blur(' not in _d.group(1): _sh.add(_d.group(1).strip())
ok('hard-coded shadow values outside the token blocks: %d (limit 0, use --sh-* / --ring-*) %s'%(len(_sh),list(_sh)[:3]), len(_sh)==0)
# v16.63 ratchets: box sizes come from --box-N (design.css); colours written in js come from js/palette.js
_box=0
for _m in re.finditer(r'([^{}]+)\{([^{}]*)\}',css):
    if _m.group(1).strip().startswith((':root {','*,')) or _m.group(1).strip()==':root': continue
    for _d in re.finditer(r'(?<![-\w])(?:min-|max-)?(?:width|height)\s*:\s*([^;]+)',_m.group(2)): _box+=len(re.findall(r'(?<![\w.-])\d+(?:\.\d+)?px',_d.group(1)))
ok('hard-coded px in width/height/min/max: %d (limit 0, use var(--box-N))'%_box, _box<=0)
# v16.65 ratchets: overlays, layers, motion, offsets and font px all come from tokens in design.css
_body=''
for _m in re.finditer(r'([^{}@]+)\{([^{}]*)\}',re.sub(r'/\*.*?\*/','',css,flags=re.S)):
    if _m.group(1).strip().startswith((':root','*')): continue
    _body+=_m.group(2)+';\n'
_cnt=lambda rx: len(re.findall(rx,_body))
_nums={
 'rgb()/rgba() outside tokens': _cnt(r'(?<![-\w])rgba?\('),
 'numeric z-index': len([v for v in re.findall(r'z-index\s*:\s*([^;]+)',_body) if v.strip() not in ('0','auto','-1') and 'var(' not in v]),
 'duration literals in transition/animation': len([x for d in re.findall(r'(?<![-\w])(?:transition|animation)(?:-duration|-delay)?\s*:\s*([^;]+)',_body) for x in re.findall(r'(?<![\w.-])\.?\d*\.?\d+m?s\b(?![-\w])',re.sub(r'var\([^)]*\)','',d)) if x not in ('0s','0ms')]),
 'cubic-bezier outside tokens': _cnt(r'cubic-bezier\('),
 'px in top/left/right/bottom/inset': len([1 for d in re.findall(r'(?<![-\w])(?:top|left|right|bottom|inset(?:-inline|-block)?)\s*:\s*([^;]+)',_body) for x in re.findall(r'(?<![\w.-])-?[1-9]\d*(?:\.\d+)?px',d)]),
 'px in font-size/line-height': len([1 for d in re.findall(r'(?<![-\w])(?:font-size|line-height)\s*:\s*([^;]+)',_body) for x in re.findall(r'(?<![\w.-])\d+(?:\.\d+)?px',d)])}
for _k,_v in _nums.items(): ok('%s: %d (limit 0; use the tokens in design.css)'%(_k,_v), _v==0)
_hx=re.compile(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])'); _HEX_OK={'js/palette.js':10**9}
_bad={f:len(_hx.findall(t)) for f,t in js.items() if len(_hx.findall(t))>_HEX_OK.get(f,0)}
ok('hex colours written outside js/palette.js (above the allowance): %s (limit none)'%_bad, not _bad)
def _top(t):
    out=[];dp=0;cur=''
    for ch in t:
        cur+=ch
        if ch=='{': dp+=1
        elif ch=='}':
            dp-=1
            if dp==0: out.append(cur);cur=''
    return out
def _sels(t):
    c={}
    for b in _top(t):
        h=re.sub(r'/\*.*?\*/','',b[:b.index('{')],flags=re.S).strip()
        if h and not h.startswith('@'): c[h]=c.get(h,0)+1
    return c
_cd=_sels(open('design.css').read()); _cs=_sels(open('styles.css').read())
_rep=sum(1 for v in _cs.values() if v>1)+sum(1 for v in _cd.values() if v>1); _both=len(set(_cd)&set(_cs))
ok('selectors written more than once: %d (limit 16); in both files: %d (limit 1)'%(_rep,_both), _rep<=16 and _both<=1)
# v16.96: no comment in the style sheets is a version tag any more (history lives in the README)
_vt=len(re.findall(r'/\*\s*v16\.\d+',open('styles.css').read()+open('design.css').read()))
ok('v16.N version comments in styles.css and design.css: %d (limit 0)'%_vt, _vt==0)
# 3. the helpers produce the classes the CSS expects
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(service_workers='block').new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8123/'); pg.wait_for_selector('#first-file',state='attached')
    h=pg.evaluate("""(async()=>{const c=await import('/js/components.js');return {
      primary:c.button({label:'Save',kind:'primary',act:'x'}), ghost:c.button({label:'Cancel',kind:'ghost',size:'sm',e:'y',v:3}), danger:c.button({label:'Remove',kind:'danger'}),
      link:c.button({label:'Edit',kind:'link',cls:'rm'}), icon:c.button({label:'Close',kind:'icon',icon:'x'}),
      seg:c.seg({options:[{label:'A',value:'a'},{label:'B',value:'b'}],value:'b',e:'pick',aria:'Pick'}), seg3:c.seg({options:[{label:'A',value:1},{label:'B',value:2},{label:'C',value:3}],value:1,data:'fm'}),
      tog:c.toggle({label:'Tax',on:true,e:'t'}), box:c.box({title:'Items',cancel:{e:'off'},hint:'hi',body:'<i>x</i>',cls:'items'}), field:c.field({label:'Name',control:'<input>'}), xss:c.button({label:'<b>',kind:'chip'})}})()""")
    ok('primary button', 'class="btn"' in h['primary'] and 'data-act="x"' in h['primary'] and 'type="button"' in h['primary'])
    ok('ghost small button with data-e and value', 'btn ghost sm' in h['ghost'] and 'data-e="y"' in h['ghost'] and 'data-v="3"' in h['ghost'])
    ok('danger, link with extra class, icon has a label', 'btn danger' in h['danger'] and 'linkbtn rm' in h['link'] and 'aria-label="Close"' in h['icon'] and '<svg' in h['icon'])
    ok('seg: two options equal, second on, aria-pressed', 'class="segm' in h['seg'] and h['seg'].count('<button')==2 and 'segi on' in h['seg'] and 'aria-pressed="true"' in h['seg'] and 'aria-label="Pick"' in h['seg'])
    ok('seg with three options and data-fm', 'class="segm' in h['seg3'] and 'data-fm="2"' in h['seg3'])
    ok('toggle is pressed', 'class="tog on"' in h['tog'] and 'aria-pressed="true"' in h['tog'])
    ok('box has title, Cancel, hint and body', 'othbox items' in h['box'] and '<b>Items</b>' in h['box'] and 'data-e="off"' in h['box'] and 'class="hint"' in h['box'] and '<i>x</i>' in h['box'])
    ok('field wraps label and control', 'class="field' in h['field'] and '<span>Name</span><input>' in h['field'])
    ok('labels are escaped', '&lt;b&gt;' in h['xss'])
    ok('no errors %s'%errs, not errs)
print('fails',res.count(False))
