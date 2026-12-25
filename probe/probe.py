#!/usr/bin/env python3
"""probe.py <folder with the versions> <out folder> <cases.json>: opens each case in Safari on a simulated iPhone, one after the other, and writes down what became of it."""
import http.server, json, pathlib, re, subprocess as sp, sys, threading, time, urllib.parse as U, socketserver
root, out, cases = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), json.load(open(sys.argv[3])); out.mkdir(parents=True, exist_ok=True); got = {}
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(root), **k)
    def log_message(s, *a): pass
    def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_GET(s):
        if s.path.startswith('/report'):
            q = dict(U.parse_qsl(U.urlsplit(s.path).query)); got.setdefault(q['n'], []).append(q); print('   ', q['n'], q['t'], q['k'], q['v'][:260], flush=True); s.send_response(204); s.end_headers(); return
        super().do_GET()
class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
threading.Thread(target=S(('127.0.0.1', 8123), H).serve_forever, daemon=True).start()
def sim(*a, t=300):
    try: return sp.run(['xcrun', 'simctl', *a], capture_output=True, text=True, timeout=t)
    except sp.TimeoutExpired: print('slow:', a[0]); return sp.CompletedProcess(a, 1, '', '')
have = [(r, d) for r, l in json.loads(sim('list', 'devices', 'available', '-j').stdout)['devices'].items() if 'iOS' in r for d in l]; pick = None
for n in ['iPhone 18 Pro', 'iPhone 17 Pro', 'iPhone 16 Pro']:
    c = sorted([(r, d) for r, d in have if d['name'] == n], key=lambda x: [int(q) for q in re.findall(r'\d+', x[0].split('iOS-')[1])[:2]]); pick = pick or (c[-1] if c else None)
u = pick[1]['udid']; print(pick[1]['name'], pick[0].split('.')[-1], flush=True); sim('boot', u); sim('bootstatus', u, '-b', t=900)
SAF = 'com.apple.mobilesafari'; sim('openurl', u, 'http://localhost:8123/probe.html?v=none&n=warm'); time.sleep(20); sim('terminate', u, SAF)
for c in cases:
    print('==', c['n'], flush=True); q = U.urlencode({k: c[k] for k in ('v', 'n', 'js', 'q', 'secs') if k in c}); t = time.time(); start = time.strftime('%Y-%m-%d %H:%M:%S'); sim('openurl', u, 'http://localhost:8123/probe.html?' + q)
    while time.time() - t < 150 and not any(r['k'] == 'end' for r in got.get(c['n'], [])): time.sleep(0.3)
    sim('io', u, 'screenshot', '--type=jpeg', str(out / (c['n'] + '.jpg'))); lost = any(r['k'] == 'lost' for r in got.get(c['n'], [])); c['lost'] = lost; c['said'] = got.get(c['n'], []); mem = sp.run("ps -Ao rss=,command= | grep -i 'WebKit.GPU\\|WebContent' | grep -v grep | awk '{print int($1/1024), $2}' | sed 's|/.*/||'", shell=True, capture_output=True, text=True).stdout.split('\n'); print('   memory, MB:', [m for m in mem if m][:6])
    r = sim('spawn', u, 'log', 'show', '--start', start, '--style', 'compact', '--predicate', '(process CONTAINS "WebKit" OR process CONTAINS "Safari") AND (messageType >= 16 OR eventMessage CONTAINS[c] "MTLCommandBuffer" OR eventMessage CONTAINS[c] "GPU process" OR eventMessage CONTAINS[c] "hang" OR eventMessage CONTAINS[c] "context lost" OR eventMessage CONTAINS[c] "jetsam")', t=120)
    L = [l for l in r.stdout.splitlines() if re.search(r'metal|mtl|gpu|webgl|angle|lost|memory|hang|fault|timeout|crash|assert', l, re.I) and not re.search(r'nw_|tcp|sandbox|entitle|apsd|RunningBoard|IOSurfaceQuery|mach message|Compilation succeeded', l, re.I)]; (out / (c['n'] + '.log')).write_text(r.stdout[-400000:]); print('\n'.join('      ' + l[:420] for l in (L[:6] + ['      ...'] + L[-6:] if len(L) > 12 else L)), flush=True); sim('terminate', u, SAF); time.sleep(1.5)
print('\nSUMMARY'); [print(('LOST ' if c['lost'] else 'ok   ') + c['n'], next((r['v'][:200] for r in c['said'] if r['k'] == 'end'), 'no end')) for c in cases]
json.dump(cases, open(out / 'cases.json', 'w'), indent=1); crash = sp.run('ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | head -20', shell=True, capture_output=True, text=True).stdout; print('crash reports:', crash.split())
for f in crash.split()[:3]:
    if 'GPU' in f or 'WebKit' in f: t = (pathlib.Path.home() / 'Library/Logs/DiagnosticReports' / f).read_text(errors='replace'); (out / f).write_text(t); print(f, t[:3000])
