#!/usr/bin/env python3
"""depth.py <folder with the versions> <out folder>: opens depth.html in Safari and Chrome on this Mac, and in Safari on a simulated iPhone with each iOS there is, and writes down what they say."""
import http.server, json, pathlib, re, subprocess as sp, sys, threading, time, urllib.parse as U, socketserver
root, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); got = {}
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(root), **k)
    def log_message(s, *a): pass
    def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_GET(s):
        if s.path.startswith('/report'):
            q = dict(U.parse_qsl(U.urlsplit(s.path).query)); got.setdefault(q['n'], []).append(q); print('   ', q['n'], q['t'], q['k'], q['v'][:300], flush=True); s.send_response(204); s.end_headers(); return
        super().do_GET()
class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
threading.Thread(target=S(('127.0.0.1', 8123), H).serve_forever, daemon=True).start()
def run(*a, t=300):
    try: return sp.run(a, capture_output=True, text=True, timeout=t)
    except sp.TimeoutExpired: print('slow:', a[:3]); return sp.CompletedProcess(a, 1, '', '')
sim = lambda *a, t=300: run('xcrun', 'simctl', *a, t=t); url = lambda n: 'http://localhost:8123/depth.html?' + U.urlencode({'n': n, 'v': 'now'})
def wait(n, s):
    t = time.time()
    while time.time() - t < s and not any(r['k'] == 'end' for r in got.get(n, [])): time.sleep(0.3)
print('== Safari on the Mac', flush=True); print(run('open', '-a', 'Safari', url('safari')).stderr[:200]); wait('safari', 170); run('screencapture', '-x', str(out / 'safari.png')); run('pkill', '-x', 'Safari')
print('== Chrome on the Mac', flush=True); print(run('open', '-na', 'Google Chrome', '--args', '--no-first-run', '--no-default-browser-check', '--user-data-dir=/tmp/ch', url('chrome')).stderr[:200]); wait('chrome', 170); run('screencapture', '-x', str(out / 'chrome.png')); run('pkill', '-f', 'Google Chrome')
have = [(r, d) for r, l in json.loads(sim('list', 'devices', 'available', '-j').stdout)['devices'].items() if 'iOS' in r for d in l if re.match(r'iPhone \d+ Pro$', d['name'])]; ver = lambda r: [int(q) for q in re.findall(r'\d+', r.split('iOS-')[1])[:2]]; done = set()
for r, d in sorted(have, key=lambda x: (ver(x[0]), x[1]['name']), reverse=True):
    if r in done or len(done) > 1: continue
    done.add(r); n = 'ios-' + '.'.join(map(str, ver(r))); u = d['udid']; print('==', d['name'], n, flush=True); sim('boot', u); sim('bootstatus', u, '-b', t=900); sim('openurl', u, 'http://localhost:8123/depth.html?n=warm'); time.sleep(15); sim('terminate', u, 'com.apple.mobilesafari'); sim('openurl', u, url(n)); wait(n, 240); sim('io', u, 'screenshot', '--type=jpeg', str(out / (n + '.jpg'))); sim('shutdown', u)
json.dump(got, open(out / 'said.json', 'w'), indent=1); print('\nSUMMARY'); [print(k, [(r['k'], r['v'][:160]) for r in v if r['k'] in ('card', 'd24-linear-color', 'hers', 'end')]) for k, v in got.items() if k != 'warm']
