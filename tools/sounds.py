"""Make the sounds: python3 tools/sounds.py [assets] [--look out.png]     (needs gcc, numpy, ffmpeg with libmp3lame)

Nothing here is a recording. Water is made of bubbles: each one that gets shut under the surface rings like a small bell, high if it is small, and dies away
at a rate that goes with its size (Minnaert's note, and the damping and rise in pitch that van den Doel put to it). A trickle is a few hundred of them a
second, a breaking wave ten thousand. Splashes add the slap, the hole closing and the spray coming down. The voices of gulls and seals are a buzz with a
throat round it. The crackle over the reef is snapping shrimp, near and far.

Writes assets/sounds.mp3, everything one after another in one file, and assets/sounds.json, which says what lies where. Loops close on themselves.
"""
import ctypes as ct, json, os, subprocess, sys, tempfile, time
import numpy as np
args = [a for a in sys.argv[1:] if not a.startswith('-')]; OUT = args[0] if args else 'assets'; T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True); SR = 44100; pi = np.pi
CODE = r'''
#include <math.h>
// n bubbles into a stretch of N samples: when, how big (mm), how loud, how much the note rises. wrap: the stretch is a loop
void bubbles(double *o, long N, double sr, long n, const double *t, const double *r, const double *a, const double *xi, int wrap) {
  static float b[1 << 17]; for (long i = 0; i < n; i++) { float f = 3000. / r[i], d = 130. / r[i] + .0072 * pow(r[i] * 1e-3, -1.5), s = xi[i] * d * .5f, dt = 1 / sr, A = a[i], w = 2 * (float)M_PI * f; if (f > sr * .45) continue; long k0 = (long)ceil(t[i] * sr), m = (long)(6.5 / d * sr); if (m > 1 << 17) m = 1 << 17;
    for (int k = 0; k < m; k++) { float T = k * dt; b[k] = A * expf(-d * T) * sinf(w * T * (1 + s * T)) * (1 - expf(-T * f * 1.5f)); } if (wrap) { long j = ((k0 % N) + N) % N; for (long k = 0; k < m; k++) { o[j] += b[k]; if (++j == N) j = 0; } } else { long k1 = k0 < 0 ? -k0 : 0, k2 = m < N - k0 ? m : N - k0; for (long k = k1; k < k2; k++) o[k0 + k] += b[k]; } } }
// n short clicks: when, how loud, how long the rise (s), a ring and its fading. Shrimp, drops hitting water, things that crack
void clicks(double *o, long N, double sr, long n, const double *t, const double *a, const double *tau, const double *f, const double *q, int wrap) {
  for (long i = 0; i < n; i++) { long k0 = (long)ceil(t[i] * sr); double T1 = tau[i], d = f[i] / q[i] * M_PI; long m = (long)((T1 * 8 + 5 / d) * sr) + 2; for (long k = 0; k < m; k++) { long j = k0 + k; if (wrap) { j %= N; if (j < 0) j += N; } else if (j < 0 || j >= N) continue; double T = k / sr, u = T / T1; o[j] += a[i] * ((1 - u) * exp(-u) * .7 + sin(2 * M_PI * f[i] * T) * exp(-d * T)); } } }
'''
tmp = tempfile.mkdtemp(); open(f'{tmp}/s.c', 'w').write(CODE); subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', f'{tmp}/s.so', f'{tmp}/s.c', '-lmvec', '-lm'], check=True); L = ct.CDLL(f'{tmp}/s.so'); d1 = np.ctypeslib.ndpointer(np.float64, flags='C'); lg, db, it = ct.c_long, ct.c_double, ct.c_int
L.bubbles.argtypes = [d1, lg, db, lg, d1, d1, d1, d1, it]; L.clicks.argtypes = [d1, lg, db, lg, d1, d1, d1, d1, d1, it]; D = lambda a: np.ascontiguousarray(a, np.float64)
rng = np.random.default_rng(41); U = rng.uniform; Nrm = rng.normal
n_ = lambda s: int(round(s * SR)); tt = lambda s: np.arange(n_(s)) / SR; mix = lambda a, b, k: a + (b - a) * k
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bub(o, t, r, a, xi=.0, wrap=False): t = D(np.broadcast_to(t, np.shape(r)) if np.ndim(t) == 0 else t); n = len(t); L.bubbles(o, len(o), SR, n, t, D(np.broadcast_to(r, n)), D(np.broadcast_to(a, n)), D(np.broadcast_to(xi, n)), int(wrap)); return o
def clk(o, t, a, tau, f, q, wrap=False): t = D(t); n = len(t); b = lambda v: D(np.broadcast_to(v, n)); L.clicks(o, len(o), SR, n, t, b(a), b(tau), b(f), b(q), int(wrap)); return o
def shaped(n, H):                                                               # noise with a given spectrum; it closes on itself
    X = np.fft.rfft(Nrm(size=n)); f = np.fft.rfftfreq(n, 1 / SR); y = np.fft.irfft(X * H(np.maximum(f, 1e-3)), n); return y / (y.std() + 1e-12)
hump = lambda lo, hi, a=2, b=2: (lambda f: 1 / np.sqrt(1 + (lo / f) ** (2 * a)) / np.sqrt(1 + (f / hi) ** (2 * b)))
def slow(n, lo, hi, depth=1.): return 1 + depth * shaped(n, hump(lo, hi, 2, 3))  # a loop that swells and sinks
def sizes(n, lo, hi, p=1.6): u = U(size=n); q = 1 - p; return lo * (hi / lo) ** u if abs(q) < 1e-6 else (lo ** q + (hi ** q - lo ** q) * u) ** (1 / q)      # many small ones, few large
def poisson(rate, T, env=None): n = rng.poisson(rate * T * (1 if env is None else 1)); t = U(0, T, n); return t if env is None else t[U(size=n) < env(t)]
def bands(T, lo, hi, env, k=14):                                                # noise in bands, each with a rise and fall of its own
    n = n_(T); t = tt(T); e = np.geomspace(lo, hi, k + 1); y = np.zeros(n)
    for a, b in zip(e[:-1], e[1:]): y += shaped(n, hump(a, b, 3, 3)) * env(t, np.sqrt(a * b))
    return y / np.sqrt(k)
ad = lambda t, a, d, t0=0.: np.where(t > t0, (1 - np.exp(-np.maximum(t - t0, 0) / a)) * np.exp(-np.maximum(t - t0, 0) / d), 0.)
def tone(t, f0, f1, tf, a, d, t0=0.): u = np.maximum(t - t0, 0); f = f1 + (f0 - f1) * np.exp(-u / tf); return np.where(t >= t0, np.sin(2 * pi * np.cumsum(np.where(t >= t0, f, 0)) / SR) * (1 - np.exp(-u / a)) * np.exp(-u / d), 0.)
warm = lambda y, g=1.6: np.tanh(y * g) / np.tanh(g)                              # a little overload, so that the deep notes are heard on small speakers too
def end(y, s=.03): m = n_(s); y = y.copy(); y[-m:] *= np.linspace(1, 0, m) ** 1.5; return y
def level(y, rms=None, peak=None): return y * ((rms / (np.sqrt((y * y).mean()) + 1e-12)) if rms else (peak / (np.abs(y).max() + 1e-12)))

# ---------------- what goes on and on ----------------
def lap(T=15.):                                                                 # small waves against the glass and the raft
    n = n_(T); t = tt(T); o = np.zeros(n); at = np.cumsum(U(.34, 1.25, 40)); at = at[at < T - .2]; o += .018 * shaped(n, hump(140, 850, 2, 1.6)) * np.clip(slow(n, .08, .5, .5), .2, 3)
    for a in at:
        v = np.exp(Nrm(0, .45)); f = 420 * np.exp(Nrm(0, .35)); m = n_(.55); u = np.arange(m) / SR; s = shaped(m, hump(f * .45, f * 2.4, 2, 1.5)) * ad(u, .022, .075) * .16 * v + shaped(m, hump(1500, 5200)) * ad(u, .040, .10) * .020 * v; o[(int(a * SR) + np.arange(m)) % n] += end(s)
        k = rng.poisson(46 * v); r = sizes(k, .9, 8., 1.25); bub(o, a + .03 + rng.gamma(1.6, .10, k), r, .020 * v * r ** .85 * U(0, 1, k) ** 1.6, U(0, .14, k), True)
    k = int(34 * T); r = sizes(k, .5, 3., 1.5); return bub(o, U(0, T, k), r, .013 * r ** .9 * U(0, 1, k) ** 2.2, U(0, .1, k), True)
def wash(T=12.):                                                                # big ones, breaking and running back
    n = n_(T); e = np.clip(slow(n, .12, .45, .34), .35, 2.2); y = np.zeros(n); fs = np.geomspace(90, 7000, 15)
    for a, b in zip(fs[:-1], fs[1:]): y += shaped(n, hump(a, b, 3, 3)) * (a / 300) ** -.55 * np.clip(slow(n, .3, 5., .24), .2, 2) * np.roll(e, int(SR * .16 * np.log2(a / 90))) ** (1 + .25 * np.log2(a / 90))
    o = level(y, .11); k = int(2600 * T); t = U(0, T, k); r = sizes(k, .45, 9., 1.55); return bub(o, t, r, .010 * r ** .7 * U(0, 1, k) ** 2 * e[(t * SR).astype(int) % n] ** 1.6, U(0, .1, k), True)
def patter(T=8.):                                                               # spray coming down on the water
    n = n_(T); o = .010 * shaped(n, hump(1800, 8000)); k = int(330 * T); t = U(0, T, k); a = np.exp(Nrm(0, .75, k)); clk(o, t, .11 * a, U(3e-5, 1.1e-4, k), U(2200, 7800, k), U(1.2, 3.5, k), True); m = U(size=k) < .42; r = sizes(m.sum(), .36, 2.1, 1.3); return bub(o, t[m] + U(.002, .012, m.sum()), r, .050 * a[m] * r ** .5, U(.02, .16, m.sum()), True)
def pour(T=9., lo=365., tl=.18, am=.066, ah=21., bd=3000, ba=.020, br=8.5, sw=.05):          # water going over the side and landing on stone
    n = n_(T); y = np.zeros(n); fs = np.geomspace(lo, 11000, 17); g = np.clip(slow(n, .2, 1.5, sw), .3, 2)
    for a, b in zip(fs[:-1], fs[1:]): y += shaped(n, hump(a, b, 3, 3)) * (a / 300) ** -tl * np.clip(slow(n, 3, ah, am), .1, 3)
    o = level(y * g, .13) + .035 * shaped(n, hump(70, 260)) * g; k = int(bd * T); r = sizes(k, .5, br, 1.6); return bub(o, U(0, T, k), r, ba * r ** .7 * U(0, 1, k) ** 2, U(0, .1, k), True)
def hall(T=11.):                                                                # the air of a very large room: low, and hardly there
    n = n_(T); t = tt(T); o = .050 * shaped(n, hump(34, 90, 2, 1.6)) * np.clip(slow(n, .1, .5, .18), .3, 2) + .030 * shaped(n, lambda f: hump(120, 700, 1.5, 1.)(f) * (f / 200) ** -.6) * np.clip(slow(n, .1, .7, .2), .3, 2)
    for f, a in ((58.8, .012), (117.6, .009), (176.5, .0045), (294.2, .0020)): f = round(f * T) / T; o += a * np.sin(2 * pi * f * t + U(0, 6)) * (1 + .35 * np.sin(2 * pi * round(U(.1, .5) * T) / T * t + U(0, 6)))
    return o
def deep(T=16.):                                                                # under water: the weight of it, a far-off slosh, a groan now and then
    n = n_(T); o = .055 * shaped(n, lambda f: hump(48, 130, 2, 1.25)(f)) * np.clip(slow(n, .07, .4, .26), .3, 2.2) + .034 * shaped(n, lambda f: hump(240, 1100, 2, 1.0)(f)) * np.clip(slow(n, .09, .6, .40), .15, 3)
    for f in (78., 131., 204., 318.): o += .012 * shaped(n, lambda q, f=f: 1 / np.sqrt(1 + (9 * (q / f - f / q)) ** 2)) * np.clip(slow(n, .08, .5, .6), 0, 3)
    for a in U(0, T, 6): m = n_(1.3); u = np.arange(m) / SR; f = U(82, 170); o[(int(a * SR) + np.arange(m)) % n] += .035 * U(.3, 1) * np.sin(2 * pi * np.cumsum(f * (1 + U(-.18, .22) * u)) / SR + .6 * np.sin(2 * pi * U(3, 7) * u)) * np.sin(pi * np.clip(u / 1.3, 0, 1)) ** 2
    k = int(12 * T); r = sizes(k, 1.2, 8., 1.4); return bub(o, U(0, T, k), r, .014 * r ** .5 * U(0, 1, k) ** 2, U(0, .05, k), True)
def shrimp(T=10.):                                                              # snapping shrimp: every snap a crack, near ones loud and most far off. Together they sound like a frying pan
    n = n_(T); o = np.zeros(n); k = int(390 * T); t = U(0, T, k); a = np.minimum(.030 * np.exp(Nrm(0, 1.0, k)), .45); tau = U(3e-5, 9e-5, k); f = U(3250, 9900, k); q = U(1.15, 7.1, k)
    for dl, g in ((0, 1), (1, -.05), (2, .03)): clk(o, t + dl * U(.0016, .013, k), a * g, tau * (1 + .8 * dl), f, q, True)
    X = np.fft.rfft(o); fr = np.fft.rfftfreq(n, 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (1170 / np.maximum(fr, 1)) ** 4), n) + .014 * shaped(n, hump(1800, 8000))
def fizz(T=7.):                                                                 # a cloud of bubbles going by
    n = n_(T); o = np.zeros(n); k = int(4200 * T); t = U(0, T, k); e = np.clip(slow(n, .4, 7, .35), .1, 2.4); r = sizes(k, .45, 9., 1.8); bub(o, t, r, r ** .6 * U(0, 1, k) ** 2.6 * e[(t * SR).astype(int) % n], U(0, .05, k), True); return level(o, .07) + .055 * shaped(n, hump(160, 900)) * e

# ---------------- what happens once ----------------
full = lambda y, p=1.1: y / (np.abs(y).max() + 1e-9) * p
def splash(T, lo, hi, sa, sd, st, slap, tf, td, thud, ca, cd, ct, crown, rb, tc, hole, second, nb, bt, br, ba, nd, dt0, dt, da, drv):          # something goes in: the slap, the crown thrown up, the hole shutting behind it, bubbles, and what comes down again
    t = tt(T); y = np.zeros(len(t)); y += bands(T, lo, hi, lambda t, f: ad(t, sa, sd * (600 / f) ** .35) * (f / 500) ** -st, 12) * slap; y += full(tone(t, tf * 2.2, tf, .05, .002, td), 1.) * thud; y += bands(T, 700, 10500, lambda t, f: ad(t, ca, cd, .01) * (f / 2500) ** -ct, 10) * crown
    tc = tc * U(.92, 1.08); bub(y, np.array([1, 1.12, 1.25, 1.4]) * tc, rb * U(.9, 1.1) * np.array([1, .72, .5, .36]), np.array([1, .6, .45, .35]) * hole, .14); y += bands(T, 90, 2600, lambda t, f: ad(t, .02, cd * .6, tc) * (f / 300) ** -.4, 10) * second
    k = int(nb); tb = .02 + rng.gamma(1.5, bt, k); r = sizes(k, .6, br, 1.5); bub(y, tb, r, ba * r ** .6 * U(0, 1, k) ** 1.8 * np.exp(-tb / T), U(0, .13, k))
    k = int(nd); u = dt0 + rng.gamma(2., dt, k); a = np.exp(Nrm(0, .7, k)) * np.exp(-u / T * 1.5); clk(y, u, da * a, U(3e-5, 1.2e-4, k), U(1700, 8200, k), U(1, 3, k)); j = U(size=k) < .4; r = sizes(j.sum(), .4, 2.6, 1.3); bub(y, u[j] + .006, r, da * 1.3 * a[j] * r ** .5, U(.02, .15, j.sum())); return end(warm(full(y), drv), .25)
SEAL = dict(lo=299, hi=6010, sa=.005, sd=.111, st=.298, slap=.25, tf=160, td=.109, thud=.307, ca=.075, cd=.355, ct=.559, crown=1.026, rb=26.9, tc=.2, hole=.104, second=.337, nb=2318, bt=.4, br=12.8, ba=.056, nd=1134, dt0=.336, dt=.221, da=.099, drv=1.6)
HER = dict(lo=130, hi=5054, sa=.012, sd=.361, st=.113, slap=.404, tf=68, td=.185, thud=.42, ca=.041, cd=.903, ct=.516, crown=1.026, rb=39.3, tc=.469, hole=.189, second=.602, nb=14230, bt=.426, br=13.7, ba=.039, nd=4766, dt0=.791, dt=.493, da=.103, drv=1.15)
def plop():                                                                     # a small fish
    T = 1.; t = tt(T); y = bands(T, 320, 5200, lambda t, f: ad(t, .0015, .030 * (600 / f) ** .35) * (f / 500) ** -.25, 12) * .55 + tone(t, 190, 120, .05, .002, .045) * .30 + tone(t, 300, 210, .04, .002, .03) * .16 + bands(T, 700, 9500, lambda t, f: ad(t, .02, .10, .010) * (f / 2500) ** -.35, 10) * .13; tc = .085 * U(.9, 1.1); bub(y, np.array([tc, tc + .03, tc + .055]) * U(.95, 1.08, 3), 9 * np.array([1, .72, .5]), np.array([.46, .23, .16]), np.array([.18, .14, .12])); k = 150; tb = .02 + rng.gamma(1.5, .10, k); r = sizes(k, .7, 6, 1.4); bub(y, tb, r, .034 * r ** .75 * U(0, 1, k) ** 1.7 * np.exp(-tb * 1.5), U(0, .13, k)); k = 90; u = .16 + rng.gamma(2., .15, k); a = np.exp(Nrm(0, .7, k)) * np.exp(-u * 2.); clk(y, u, .05 * a, U(3e-5, 1.2e-4, k), U(1700, 7200, k), U(1, 3, k)); return end(y, .25)
def leap(T=2.4):                                                                # she comes out through the surface
    t = tt(T); y = bands(T, 110, 8500, lambda t, f: ss(0, .24, t - .05 * np.log2(max(f, 110) / 110) * .6) * np.exp(-np.maximum(t - .22, 0) / .34) * (f / 500) ** -.22, 14) * .75; k = 2600; td = .25 + rng.gamma(2, .30, k); a = np.exp(Nrm(0, .7, k)); clk(y, td, .075 * a, U(3e-5, 1.2e-4, k), U(1700, 8000, k), U(1, 3, k)); r = sizes(1800, .6, 9., 1.5); bub(y, .05 + rng.gamma(2, .20, 1800), r, .040 * r ** .6 * U(0, 1, 1800) ** 1.7, U(0, .14, 1800)); return end(warm(full(y), 1.2), .25)
def boom(T=3.8):                                                                # her weight coming down, heard from below
    t = tt(T); y = full(tone(t, 118, 49, .10, .004, .24) * .55 + tone(t, 210, 92, .08, .004, .16) * .40 + bands(T, 70, 1100, lambda t, f: ad(t, .008, .24 * (120 / f) ** .3) * (f / 120) ** -.45, 12) * .55 + bands(T, 60, 1500, lambda t, f: ad(t, .11, .75 * (200 / f) ** .22, .06) * (f / 150) ** -.42, 12) * .5 + tone(t, 60, 96, .20, .02, .2, .62) * .35, 1.); k = 9000; tb = .05 + rng.gamma(1.7, .55, k); r = sizes(k, 1.1, 22., 1.35); b = np.zeros(len(t)); bub(b, tb, r, r ** .7 * U(0, 1, k) ** 1.7 * np.exp(-tb * .5), U(0, .05, k)); return end(warm(full(y + full(b, .95)), 1.3), .4)
def bubbles(T, k, tau): y = np.zeros(n_(T)); t = rng.gamma(1.6, tau, k); r = sizes(k, .6, 5.5, 1.34); bub(y, t, r, r ** .69 * U(0, 1, k) ** 1.5 * np.exp(-t / T), U(0, .064, k)); y = full(y, 1.); u = tt(T); return end(y + .47 * shaped(len(y), hump(188, 500)) * ad(u, .05, tau * 1.6) * .25 * np.clip(slow(len(y), 6, 30, .5), .1, 3), .1)
def dunk(up):                                                                   # your own head going under, or coming out
    T = 1.; t = tt(T); y = bands(T, 60, 900 if not up else 5000, lambda t, f: ad(t, .02, .16 if not up else .22) * (f / 200) ** -.5, 10) * .5; k = 60 if not up else 90; r = sizes(k, 2.2 if not up else .8, 15 if not up else 6, 1.1); bub(y, .03 + rng.gamma(1.8, .11 if not up else .19, k), r, .05 * r ** .6 * U(0, 1, k) ** 1.3, U(0, .10, k)); return end(y, .15)
def swish(T, f, w): t = tt(T); u = t / T; g = np.exp(-((u - .42) / .20) ** 2); return end(sum(shaped(len(t), hump(a, a * 1.7, 2.5, 2)) * g * np.exp(-((np.log2(a / f) - .9 * g + .3) / .75) ** 2) * (1 + .3 * np.sin(2 * pi * w * t + a)) for a in np.geomspace(38, 620, 9)) * .3, .1)
def cracks(T, n, lo, hi, q0, q1, sp, sd, dc, first=1):                          # shell, bone or ice giving way in small steps
    y = np.zeros(n_(T)); at = np.sort(np.concatenate([.002 + .008 * np.arange(first), .004 + rng.gamma(1.25, sp, int(n))])); at = at[at < T - .06]; a = np.exp(Nrm(0, sd, len(at))) * .35 * np.exp(-at * 3); a[:first] = .85; clk(y, at, a * .6, U(4e-5, 1.6e-4, len(at)), np.exp(U(np.log(lo), np.log(hi), len(at))), U(q0, q1, len(at))); m = n_(.04); u = np.arange(m) / SR
    for p, v in zip(at, a): i = int(p * SR); f = np.exp(U(np.log(lo), np.log(hi))); s = shaped(m, hump(f * .5, f * 2.)) * ad(u, .0004, dc * U(.5, 1.6)) * v; e = min(len(y), i + m); y[i:e] += s[:e - i]
    return y
def bite(big):                                                                  # teeth, bone, a swallow, what air was in it
    T = .95; t = tt(T); y = full(cracks(T, 9 + 9 * big, 500, 2300, 2, 6, .055, .6, .004, 2), .95) + tone(t, 170, 78, .03, .0015, .060) * .42 + tone(t, 330, 190, .02, .001, .030) * .22 + shaped(len(t), hump(330, 3000)) * ad(t, .03, .11, .02) * .10 * np.clip(1 + np.sin(2 * pi * U(28, 36) * t) + .5 * slow(len(t), 15, 60, .6), 0, 3) + tone(t, 128, 66, .07, .012, .070, .40) * .42; k = 12 + int(16 * big); r = sizes(k, 2, 11, 1.); bub(y, .14 + rng.gamma(2, .13, k), r, .045 * r ** .6 * U(0, 1, k) ** 1.2, U(0, .08, k)); return end(warm(full(y), 1.25), .1)
def tap(f):                                                                     # knuckles on glass a metre thick
    T = .8; t = tt(T); y = sum(np.sin(2 * pi * f * r * t + j) * np.exp(-t / d) * a for j, (r, a, d) in enumerate(((1, .70, .042), (1.636, .60, .043), (2.9, .24, .060), (4.5, .20, .039), (8.3, .05, .05)))) * (1 - np.exp(-t / .0006)); return end(warm(full(y + shaped(len(t), hump(216, 1200)) * ad(t, .0006, .003) * .55), 1.2), .1)
def bell():                                                                     # a small brass bell under water
    T = 3.4; t = tt(T); f = 571; y = np.zeros(len(t))
    for r, a, d in ((.5, .16, 1.05), (1, .30, .92), (1.19, .15, .66), (1.5, .11, .50), (2., .20, .46), (2.51, .06, .30), (2.74, .07, .26), (3.0, .045, .22), (3.76, .040, .15), (4.07, .030, .12), (5.4, .016, .07)):
        for s in (-1, 1): y += .5 * a * np.sin(2 * pi * f * r * (1 + s * .00065 * U(.6, 1.6)) * t + U(0, .6)) * np.exp(-t / d)
    return end(y * (1 - np.exp(-t / .0009)) + shaped(len(t), hump(1500, 5200)) * ad(t, .0004, .004) * .10, .4)
def bonk(f): T = .5; t = tt(T); y = tone(t, f * 1.6, f, .02, .0012, .024) * .8 + tone(t, f * 2.85, f * 2.72, .02, .0008, .012) * .21 + shaped(len(t), hump(520, 1000)) * ad(t, .0008, .011) * .70; r = sizes(9, 2, 8, 1.); bub(y, .03 + rng.gamma(2, .05, 9), r, .035 * r ** .6 * U(.2, 1, 9), U(0, .08, 9)); return end(y, .06)
def thump(): T = .30; t = tt(T); return end(tone(t, 128, 88, .02, .003, .034) * .9 + tone(t, 236, 170, .02, .002, .018) * .4, .05)     # a garibaldi telling somebody to go away
def clack(f): T = .35; t = tt(T); return end(tone(t, f * 1.02, f, .02, .0005, .009) * .7 + tone(t, f * 1.96, f * 1.96, .02, .0004, .020) * .20 + tone(t, f * .5, f * .49, .02, .0008, .018) * .25 + shaped(len(t), hump(985, 4100)) * ad(t, .0004, .006) * .29, .05)     # wood on wood
# a voice: a buzz whose pitch follows a line, through a throat with a few resonances that open and close
def voice(T, f0, amp, forms, tilt=1., rough=0., breath=.05, sub=0., vib=(0, 0), top=9000.):
    t = tt(T); u = t / T; P = lambda pts, x=u: np.interp(x, *zip(*pts)); sm = lambda y, s: np.convolve(np.pad(y, (n_(s), n_(s)), 'edge'), np.hanning(2 * n_(s) + 1) / np.hanning(2 * n_(s) + 1).sum(), 'valid'); f = sm(P(f0), .012) * (1 + vib[1] * np.sin(2 * pi * vib[0] * t)); w = shaped(len(t), hump(8, 70)) * .006 + shaped(len(t), hump(90, 400)) * .010 * rough; f = f * (1 + w); ph = 2 * pi * np.cumsum(f) / SR; y = np.zeros(len(t)); F = [(sm(P(c), .012), b, g) for c, b, g in forms]
    gain = lambda q: sum(g / np.sqrt(1 + ((q - c) / b) ** 2 * (1 + ((q - c) / b) ** 2 * .3)) for c, b, g in F) + .03
    for k in range(1, int(top / f.min()) + 1): q = k * f; y += np.where(q < top, k ** -tilt * gain(q), 0) * np.sin(k * ph + .3 * k)
    if sub:
        m = sm(P([(0, 0), (.22, 0), (.4, 1), (.8, 1), (1, .3)]), .02) * sub
        for k in range(0, int(top / f.min())): q = (k + .5) * f; y += np.where(q < top, (k + 1) ** -tilt * gain(q), 0) * np.sin((k + .5) * ph + .7 * k) * m
    y /= np.abs(y).max() + 1e-9; r = shaped(len(t), hump(30, 110)) * rough; y *= np.clip(1 + r, .1, 2.2); z = np.zeros(len(t))
    for c, b, g in F: c_ = c.mean(); z += g * shaped(len(t), hump(c_ * .75, c_ * 1.35, 3, 3))
    e = sm(P(amp), .006); return end((y + breath * z * (1 + .5 * r)) * e, .012)
GULL = ([(0, 2160), (.3, 2700), (.75, 2700), (1, 2160)], 200, 1.), ([(0, 3010), (.3, 3350), (1, 3010)], 417, .247), ([(0, 4380), (1, 4380)], 700, .597)
def yelp(s): T = U(.26, .31); q = lambda f: f * s * U(.98, 1.02); return voice(T, [(0, q(640)), (.05, q(800)), (.34, q(985)), (.62, q(965)), (.86, q(800)), (1, q(690))], [(0, 0), (.05, .5), (.34, 1), (.62, .92), (.86, .45), (1, 0)], GULL, .647, .147, .056, .032)     # one note of the long call
def mew(s): T = U(.86, .98); q = lambda f: f * s; return voice(T, [(0, q(430)), (.15, q(890)), (.65, q(840)), (1, q(600))], [(0, 0), (.08, .5), (.15, .95), (.6, 1), (.85, .5), (1, 0)], [([(0, 1590), (.35, 2116), (.75, 2010), (1, 1480)], 310, 1.), ([(0, 2340), (.4, 2600), (1, 2290)], 250, .72), ([(0, 5746), (1, 5746)], 700, .18)], .15, .10, .056, .10, (9., .010))
def kek(s):                                                                     # alarm
    y = np.zeros(n_(.62)); at = .0
    for k in range(4): v = voice(.088, [(0, 640 * s), (.35, 880 * s), (1, 640 * s)], [(0, 0), (.15, 1), (.55, .9), (1, 0)], GULL, .6, .16, .07, .03) * (1 - .11 * k); i = int(at * SR); y[i:i + len(v)] += v; at += .135 * U(.95, 1.06)
    return y
def bark(s): T = U(.20, .24); q = lambda f: f * s; return warm(voice(T, [(0, q(222)), (.2, q(505)), (.5, q(495)), (.8, q(285)), (1, q(232))], [(0, 0), (.05, .8), (.25, 1), (.6, .8), (.85, .3), (1, 0)], [([(0, 554), (.3, 852), (.7, 792), (1, 528)], 186, 1.), ([(0, 1515), (.4, 1783), (1, 1426)], 439, .263), ([(0, 2469), (1, 2469)], 420, .05)], 1.0, .342, .24, .55, (0, 0), 6800.), 1.39)
def bleat(s): T = U(.66, .76); q = lambda f: f * s; return voice(T, [(0, q(472)), (.18, q(486)), (.6, q(461)), (1, q(507))], [(0, 0), (.08, .8), (.3, 1), (.75, .75), (1, 0)], [([(0, 825), (.3, 1178), (1, 884)], 120, 1.), ([(0, 2384), (.4, 2805), (1, 2440)], 343, .556), ([(0, 3395), (1, 3395)], 500, .58)], .158, .03, .02, .343, (10.6, .082), 7000.)
def puff(): T = .9; t = tt(T); y = bands(T, 380, 8500, lambda t, f: ad(t, .055, .20 * (900 / f) ** .15) * np.exp(-((np.log2(f / 1700)) / 1.4) ** 2), 12) * (1 + .12 * np.sin(2 * pi * 27 * t + 3 * np.sin(9 * t))) + bands(T, 900, 6500, lambda t, f: np.exp(-((t - .46) / .10) ** 2) * np.exp(-((np.log2(f / 2300)) / .9) ** 2), 10) * U(.25, .4); return end(y, .1)     # out and in again
def flap(): T = .30; t = tt(T); return end(shaped(len(t), hump(330, 3200, 2, 1.4)) * np.exp(-((t - .10) / .050) ** 2) * .4 + shaped(len(t), hump(2600, 9000)) * np.exp(-((t - .09) / .034) ** 2) * .22, .05)

LOOPS = dict(lap=(lap, .060), wash=(wash, .110), patter=(patter, .060), pour=(pour, .110), hall=(hall, .040), deep=(deep, .070), shrimp=(shrimp, .034), fizz=(fizz, .070))
ONCE = dict(plop=([plop] * 3, .75), splash=([lambda: splash(2.1, **SEAL)] * 3, .85), breach=([lambda: splash(4.6, **HER)] * 2, .97), leap=([leap, leap], .85), boom=([boom, boom], .95), bubbles=([lambda: bubbles(1.4, 48, .30), lambda: bubbles(1.7, 80, .36), lambda: bubbles(1.0, 26, .20)], .55), under=([lambda: dunk(False)], .7), over=([lambda: dunk(True)], .6), swish=([lambda: swish(1.2, 95, 7), lambda: swish(1.0, 120, 9), lambda: swish(1.4, 80, 6)], .6),
    bite=([lambda: bite(.2), lambda: bite(.6), lambda: bite(1.)], .85), crack=([lambda: cracks(.5, 27, 1070, 5200, 3, 13, .105, .8, .001)] * 4, .6), tap=([lambda: tap(196), lambda: tap(208)], .8), bell=([bell], .7), bonk=([lambda: bonk(178), lambda: bonk(196)], .7), thump=([thump, thump], .6), clack=([lambda: clack(1033), lambda: clack(980)], .6), ice=([lambda: cracks(1.3, 50, 1160, 6050, 4.2, 27, .19, .75, .002, 2), lambda: cracks(1.3, 44, 1400, 6900, 8, 50, .20, .5, .006, 2)], .7),
    yelp=([lambda: yelp(1.), lambda: yelp(.93), lambda: yelp(1.06)], .8), mew=([lambda: mew(1.), lambda: mew(.92)], .7), kek=([lambda: kek(1.), lambda: kek(1.07)], .75), bark=([lambda: bark(.92), lambda: bark(.84), lambda: bark(1.0), lambda: bark(.88)], .8), bleat=([lambda: bleat(1.), lambda: bleat(1.1)], .6), puff=([puff, puff], .6), flap=([flap] * 3, .6))
if __name__ == '__main__':
    out = [np.zeros(n_(.10)), np.array([0, .9, -.9, 0]), np.zeros(n_(.15) - 4)]; at = sum(map(len, out)); idx = dict(mark=.10 + 1 / SR, loops={}, once={}); pad = n_(.20); gap = np.zeros(n_(.06))
    for k, (f, r) in LOOPS.items(): y = np.clip(level(f(), rms=r), -.98, .98); y = np.concatenate([y[-pad:], y, y[:pad]]); idx['loops'][k] = [round((at + pad) / SR, 5), round((at + len(y) - pad) / SR, 5)]; out += [y, gap]; at += len(y) + len(gap); log(k, f'{len(y) / SR:.1f} s, crest {np.abs(y).max() / r:.1f}')
    for k, (fs, p) in ONCE.items():
        idx['once'][k] = []
        for f in fs: y = level(np.nan_to_num(f()), peak=p); idx['once'][k].append([round(at / SR, 5), round(len(y) / SR, 4)]); out += [y, gap]; at += len(y) + len(gap)
        log(k, len(fs))
    x = np.concatenate(out).astype(np.float32); idx['length'] = round(len(x) / SR, 3); x.tofile(f'{tmp}/x.f32'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', f'{tmp}/x.f32', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', f'{OUT}/sounds.mp3'], check=True)
    open(f'{OUT}/sounds.json', 'w').write(json.dumps(idx, separators=(',', ':'))); log(f'{len(x) / SR:.0f} s in all, {os.path.getsize(f"{OUT}/sounds.mp3") / 1024:.0f} kB'); np.save('/tmp/sounds.npy', x) if '--look' in sys.argv else None
