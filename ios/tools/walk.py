#!/usr/bin/env python3
"""walk.py <Jawz.app> <tour.json> <out folder> <simulator name> [<name to fall back on> ...]
Boots a simulator (one of those names, else the newest of the same kind), installs the app, and takes it through the steps of a tour (see tour.mjs and Jawz/SelfCheck.swift), one picture per
step. Afterwards it stops the page's process the way iOS does when memory runs out, and looks whether the tank comes back, with her in it."""
import json, os, pathlib, re, shutil, subprocess as sp, sys, time
app, tour, out, *names = sys.argv[1:]; ID = 'com.samuelling.jawz'; out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
def sim(*a, timeout=300):
    try: return sp.run(['xcrun', 'simctl', *a], capture_output=True, text=True, timeout=timeout)
    except sp.TimeoutExpired: print('simctl', a[0], 'took more than', timeout, 's', flush=True); return sp.CompletedProcess(a, 1, '', 'too slow')
have = [(r, d) for r, l in json.loads(sim('list', 'devices', 'available', '-j').stdout)['devices'].items() if 'iOS' in r for d in l]
have.sort(key=lambda x: [int(q) for q in re.findall(r'\d+', x[0].split('iOS-')[1])[:2]], reverse=True)
find = lambda n: next(((r, d) for r, d in have if d['name'] == n), None)
pick = next((p for p in map(find, names) if p and p[0] == have[0][0]), None) or next((p for p in have if p[1]['name'].split()[0] == names[0].split()[0]), None)
if not pick: sys.exit('none of these simulators: ' + ', '.join(names) + '\nthere are: ' + ', '.join(sorted({d['name'] + ' ' + r.split('.')[-1] for r, d in have})))
run, dev = pick; U = dev['udid']; print(dev['name'], run.split('.')[-1], U, flush=True); (out / 'device').write_text(U)
sim('boot', U); sim('bootstatus', U, '-b', timeout=900)
sim('spawn', U, 'defaults', 'write', 'com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true')       # no lesson from the keyboard on its first use
r = sim('install', U, app); print('install', r.returncode, r.stderr[:300])
docs = pathlib.Path(sim('get_app_container', U, ID, 'data').stdout.strip()) / 'Documents'; docs.mkdir(exist_ok=True)
for f in docs.iterdir(): f.is_file() and f.unlink()                    # nothing left over from the last walk
steps = json.load(open(tour)); shutil.copy(tour, docs / 'tour.json')
def shot(name): r = sim('io', U, 'screenshot', '--type=png', str(out / f'{name}.png')); print('no picture:', r.stderr[:200]) if r.returncode else None
r = sim('launch', U, ID, '-Tour', 'YES'); print('launch', r.stdout.strip(), r.stderr[:300], flush=True)
done, bad, last, t0, again = [], 0, None, time.time(), False
while True:
    try: at = json.loads((docs / 'at.json').read_text())
    except Exception: at = None
    if at is None or at.get('n') == last:
        if time.time() - t0 > (300 if last is None else 150): print('::error::nothing more after', last); bad += 1; shot('stuck'); break
        time.sleep(0.1); continue
    if at['n'] == -1: break
    last = at['n']; name = f"{last:02d}-{at['name']}"; shot(name); (docs / f'go-{last}').write_text('')
    # a simulator that is far too slow loses its graphics now and then while the first page is made ready. The app then opens the page again by itself; that may happen once, at the start
    over = last == 0 and not again and not str(at['came']).startswith('FAILED') and any(l.startswith('STARTED OVER') and l.endswith('(1)') for l in at['log']); again |= over
    wrong = str(at['came']).startswith('FAILED') or bool(at['log']) and not over; bad += wrong; done.append(at)
    print(('BAD ' if wrong else 'AGAIN ' if over else 'ok  ') + name, f"{at['secs']:.1f} s", str(at['came'])[:1400], *(['\n       ' + l[:900] for l in at['log'][:5]]), flush=True); t0 = time.time()
json.dump(done, open(out / 'steps.json', 'w'), indent=1); print(len(done), 'of', len(steps), 'steps, bad:', bad, flush=True)
# only the page that belongs to this simulator: its parent is the simulator's own launchd, which carries the device's id
def page():
    ps = [l.split(None, 3) for l in sp.run(['ps', '-Ao', 'pid=,ppid=,rss=,command='], capture_output=True, text=True).stdout.splitlines()]
    boss = {q[0] for q in ps if len(q) > 3 and 'launchd_sim' in q[3] and U in q[3]}
    return [(q[0], int(q[2]) // 1024) for q in ps if len(q) > 3 and q[1] in boss and 'WebContent' in q[3]]
was = page(); print('page process, MB:', was)
if len(was) == 1: sp.run(['kill', '-9', was[0][0]]); time.sleep(12); shot('90-after-a-stop'); print('after a stop, MB:', page())
# what the app logged, and when a step went wrong also what the processes behind the web view said about the graphics
r = sim('spawn', U, 'log', 'show', '--last', '6m', '--style', 'compact', '--predicate', 'process == "Jawz" AND messageType >= 16'); print('\n'.join(r.stdout.splitlines()[-14:])[:2600])
if bad:
    r = sim('spawn', U, 'log', 'show', '--last', '25m', '--style', 'compact', '--predicate', 'process CONTAINS "WebKit" AND (messageType >= 16 OR eventMessage CONTAINS "MTLCommandBuffer" OR eventMessage CONTAINS[c] "context lost" OR eventMessage CONTAINS[c] "GPU process")')
    l = [x for x in r.stdout.splitlines() if re.search(r'metal|mtl|gpu|webgl|angle|lost|memory|hang|timeout|crash|assert', x, re.I) and not re.search(r'nw_|tcp|sandbox|entitle', x, re.I)]; (out / 'graphics.log').write_text(r.stdout[-900000:]); print('about the graphics,', len(l), 'lines:\n' + '\n'.join(x[:420] for x in l[:16] + l[-8:]))
sim('terminate', U, ID); sys.exit(1 if bad or len(done) < len(steps) else 0)
