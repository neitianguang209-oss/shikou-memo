import json,sys,time,base64,urllib.request,os
UD=sys.argv[1]; B='http://localhost:4555'; U='http://localhost:5601/'; os.makedirs('out',exist_ok=True)
def req(m,p,b=None):
    r=urllib.request.Request(B+p,method=m,data=json.dumps(b or {}).encode() if m=='POST' else None,headers={'Content-Type':'application/json'})
    try: return json.load(urllib.request.urlopen(r,timeout=240))['value']
    except urllib.error.HTTPError as e: raise Exception(e.read().decode()[:400])
for i in range(8):
    try:
        S=req('POST','/session',{'capabilities':{'alwaysMatch':{'browserName':'Safari','platformName':'iOS','safari:useSimulator':True,'safari:deviceUDID':UD}}})['sessionId']; break
    except Exception as e: print('待ち',e); time.sleep(20)
P='/session/'+S
req('POST',P+'/timeouts',{'script':60000,'pageLoad':120000})
H='''const W=ms=>new Promise(r=>setTimeout(r,ms)); const B=t=>[...document.querySelectorAll('button')].filter(b=>b.textContent.includes(t)&&b.offsetParent).pop(); const NAV=i=>[...document.querySelectorAll('.bottom-nav__item')][i].click(); const Q=s=>document.querySelector(s); const SHAPE=()=>[...document.querySelectorAll('.note-bubble,.acc__head,.acc__all,.memo,.panel,.hbar,.map__bar,.jibun-today,.jibun-q,.jibun-section,.reader__card')].slice(0,16).map(e=>{const r=e.getBoundingClientRect();return Math.round(r.top)+'+'+Math.round(r.height)+'@'+Math.round(r.left)}).join(' ');'''
def js(c):
    try: return req('POST',P+'/execute/async',{'script':'const done=arguments[arguments.length-1];(async()=>{'+H+c+'})().then(done,e=>done("エラー "+e))','args':[]})
    except Exception as e: return 'エラー '+str(e)
def go(m): req('POST',P+'/url',{'url':U+'?fx='+m}); time.sleep(5)
def shot(n): open('out/'+n+'.png','wb').write(base64.b64decode(req('GET',P+'/screenshot')))
def tap(sel): # 自動操作のタップは遅く長押し扱いになるので、押した合図だけ送る
    r=js("const e=Q('"+sel+"');if(!e)return 'ない';e.click();await W(1100);return 'ok'")
    if r!='ok': say('押せない',sel,r)
def say(*a): print(*a,flush=True)
def part(n,f):
    try: f()
    except Exception as e: say('失敗',n,e)
OVER='const w=innerWidth; return w+"x"+innerHeight+" はみ出し:"+([...document.querySelectorAll(".app-body > * *")].filter(e=>e.getBoundingClientRect().right>w+1&&!e.closest(".strip,.jibun-themes,.carousel,.day-sum,[data-noswipe]")).slice(0,3).map(e=>e.className).join()||"なし");'
def home():
    go('ok'); shot('01-home'); say('ホーム',js(OVER)); js("Q('.app-body').scrollTop=520;await W(600)"); shot('02-home-down')
    js("Q('.app-body').scrollTop=0;await W(600)"); tap('.note-bubble'); say('押して開く',js("return !!Q('.reader__card')")); shot('03-reader')
def find():
    js("NAV(1);await W(800)"); tap('.acc__head'); shot('04-find'); say('探す',js(OVER))
    js("Q('.app-body').scrollTop=170;await W(500)"); shot('05-find-sticky')
def write():
    js("NAV(0);await W(600)"); tap('.bottom-nav__write'); tap('.input-sheet__textarea'); shot('06-write')
    say('書く',js("const t=Q('.input-sheet__textarea').getBoundingClientRect(),s=Q('.input-sheet__send').getBoundingClientRect();return [t.height,s.top,visualViewport.height].join()"))
    js("const t=Q('.input-sheet__textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'見本の文章です。\\n'.repeat(14));t.dispatchEvent(new Event('input',{bubbles:true}));await W(400)"); shot('07-write-long')
    js("B('ほかのタグも付ける').click();await W(400);B('新しいタグ').click();await W(600);const i=Q('.tag-maker input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'見本');i.dispatchEvent(new Event('input',{bubbles:true}));await W(300)"); shot('08-tag-maker')
    js("Q('.input-sheet__close').click();await W(500)"); say('小窓の数',js("return document.querySelectorAll('.overlay').length+' 確認段:'+!!Q('.ask')")); shot('09-ask')
def menu():
    go('ok')
    for n,t in (('10-week','今週のふりかえり'),('11-overview','全体を見る'),('12-tags','タグの管理'),('13-settings','見た目')):
        js("NAV(3);await W(600);B('"+t+"').click();await W(1100)"); shot(n); say(t,js(OVER))
def jibun():
    go('ok'); js("NAV(2);await W(1200)"); shot('14-jibun'); say('じぶん',js(OVER)); tap('.jibun-today'); shot('15-question'); js("Q('.jibun-acts').scrollIntoView({block:'end'});await W(400)"); shot('16-question-end')
    js("Q('.modal-card [aria-label=\"閉じる\"]').click();await W(600)")
    for n,t in (('17-review','ふりかえり'),('18-story','じぶん像')):
        js("[...document.querySelectorAll('.app-body button')].find(b=>b.textContent.trim()==='"+t+"').click();await W(1200)"); shot(n); say(t,js(OVER))
def ghosts():
    for n,i in (('19-ghost-home',0),('20-ghost-find',1)):
        go('ok'); js(f"NAV({i});await W(900);NAV({i});await W(1200)"); go('slow'); shot(n); a=js('return SHAPE()'); js('window.__slow=0;window.__go();await W(1200)'); b=js('return SHAPE()'); say(n,'枠',a); say(n,'後',b)
def off():
    go('offline'); js("NAV(0);await W(600);Q('.bottom-nav__write').click();await W(600);const t=Q('.input-sheet__textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'電波のない所のメモ');t.dispatchEvent(new Event('input',{bubbles:true}));await W(300);Q('.input-sheet__send').click();await W(2500)"); shot('21-offline')
for n,f in list(globals().items()):
    if n in ('home','find','write','jibun','ghosts'): part(n,f)
req('DELETE',P)
