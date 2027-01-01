# 見本データで動かす確認用サーバー: python server.py <アプリのフォルダ> <ポート>
import sys,os,http.server,urllib.parse
root=os.path.abspath(sys.argv[1]); here=os.path.dirname(os.path.abspath(__file__)); port=int(sys.argv[2])
M={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def do_GET(s):
        p=urllib.parse.unquote(s.path.split('?')[0]); p='/index.html' if p=='/' else p
        f=os.path.join(here,'fx.js') if p=='/__fx.js' else os.path.abspath(os.path.join(root,p.lstrip('/')))
        if p!='/__fx.js' and not f.startswith(root+os.sep) or not os.path.isfile(f): s.send_error(404); return
        b=open(f,'rb').read(); e=os.path.splitext(f)[1]
        if p=='/index.html': b=b.replace(b'<head>',b'<head><script src="/__fx.js"></script>',1).replace(b"navigator.serviceWorker.register('sw.js')",b"Promise.resolve()")
        if p=='/src/App.js':
            x=b'const [t, n] = await Promise.all('; assert x in b; b=b.replace(x,b'if (window.__slow) await new Promise((r) => { window.__go = r; });\n      '+x)
        s.send_response(200); s.send_header('Content-Type',M.get(e,'application/octet-stream')+('; charset=utf-8' if e!='.png' else '')); s.send_header('Cache-Control','no-store'); s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b)
class S(http.server.ThreadingHTTPServer): request_queue_size=256
H.protocol_version="HTTP/1.1"
S(("127.0.0.1",port),H).serve_forever()
