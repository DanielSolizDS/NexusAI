"""Local-only HTTP application. No credentials, external calls or real orders."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlparse
import json
if __package__:
    from .engine import Replay, backtest
else:
    from engine import Replay, backtest

ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'research' / 'replay'
lock = Lock()
replay = Replay()

class Handler(BaseHTTPRequestHandler):
    def respond(self, status, body, content_type):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)

    def json(self, value, status=200):
        self.respond(status, json.dumps(value, ensure_ascii=False).encode(), 'application/json; charset=utf-8')

    def do_GET(self):
        path = urlparse(self.path).path
        assets = {'/':('index.html','text/html'), '/app.js':('app.js','text/javascript'), '/style.css':('style.css','text/css')}
        if path in assets:
            name, mime = assets[path]
            return self.respond(200, ((ROOT if name == 'style.css' else WEB)/name).read_bytes(), mime+'; charset=utf-8')
        if path == '/api/state':
            with lock:
                return self.json(replay.snapshot())
        if path == '/api/backtest':
            result = backtest()
            result.pop('candles'); result.pop('history')
            return self.json(result)
        self.json({'error':'Não encontrado'},404)

    def do_POST(self):
        global replay
        if self.headers.get('Origin') not in ('http://127.0.0.1:8000','http://localhost:8000') or self.headers.get('Host') not in ('127.0.0.1:8000','localhost:8000'):
            return self.json({'error':'Origem local obrigatória'},403)
        path = urlparse(self.path).path
        with lock:
            if path == '/api/start': replay.start()
            elif path == '/api/stop': replay.stop()
            elif path == '/api/step': replay.step()
            elif path == '/api/reset': replay = Replay()
            else: return self.json({'error':'Não encontrado'},404)
            return self.json(replay.snapshot())

if __name__ == '__main__':
    print('Nexus AI demo: http://127.0.0.1:8000', flush=True)
    ThreadingHTTPServer(('127.0.0.1',8000), Handler).serve_forever()
