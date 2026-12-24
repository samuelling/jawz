"""Sculpt the gull: python3 tools/gull.py [assets] [--look]     (needs gcc, numpy, scipy, scikit-image, pyfqmr)

One bird in metres, afloat with its wings shut: x forward, y up, z to its right, the middle of the body at 0. Body, neck, head, thighs and the shut wings are
solids blended into each other. Bill, eyes, legs, webbed feet, tail and the open wings are pieces of their own; the open wings lie folded away inside the
body until it flies, and the shut ones shrink when it does. Every corner carries which of eighteen bones it hangs on, so that src/gulls.js can fly it.

Proportions after the large pale gulls of California: 0.62 m from bill to tail, 1.40 m across the wings, a heavy bill with a red spot, pink legs.

Writes assets/gull.mesh.txt: three grades of fineness one after another (what lies where is in its head), then bones and weights.
"""
import base64, ctypes as ct, gzip, json, os, subprocess, sys, tempfile, time
import numpy as np
from scipy.interpolate import PchipInterpolator as Pch
from skimage import measure
import pyfqmr
args = [a for a in sys.argv[1:] if not a.startswith('-')]; OUT = args[0] if args else 'assets'; T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, k: a + (b - a) * k; nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
# along the body, breast to rump: x, height of the middle, how far up, how far down, how far to the side
TR = np.array([(-.215, .034, .010, .010, .013), (-.190, .030, .020, .020, .027), (-.155, .022, .034, .034, .042), (-.110, .012, .048, .050, .058), (-.060, .003, .060, .063, .071), (-.010, -.003, .067, .071, .079), (.040, -.004, .070, .074, .082), (.085, .002, .066, .069, .076), (.120, .010, .046, .050, .054), (.146, .020, .020, .022, .024)])
CODE = r'''
#include <math.h>
typedef float F; static F TB[4][1025], X0, X1; void tables(const F *t, F a, F b) { for (int i = 0; i < 4 * 1025; i++) ((F *)TB)[i] = t[i]; X0 = a; X1 = b; }
static inline F cl(F x, F a, F b) { return x < a ? a : x > b ? b : x; } static inline F ss(F a, F b, F x) { F t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); } static inline F tab(int k, F x) { F u = cl((x - X0) / (X1 - X0), 0, 1) * 1024; int i = u; if (i > 1023) i = 1023; return TB[k][i] + (TB[k][i + 1] - TB[k][i]) * (u - i); }
static inline F mn(F a, F b, F k) { F h = cl(.5f + .5f * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); } static inline F mx(F a, F b, F k) { return -mn(-a, -b, k); }
static inline F ell(F x, F y, F z, F a, F b, F c) { F k0 = sqrtf(x * x / (a * a) + y * y / (b * b) + z * z / (c * c)), k1 = sqrtf(x * x / (a * a * a * a) + y * y / (b * b * b * b) + z * z / (c * c * c * c)); return k1 < 1e-6f ? -fminf(a, fminf(b, c)) : k0 * (k0 - 1) / k1; }
static inline F cap(F x, F y, F z, F x0, F y0, F z0, F r0, F x1, F y1, F z1, F r1) { F dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, t = cl(((x - x0) * dx + (y - y0) * dy + (z - z0) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), a = x - x0 - dx * t, b = y - y0 - dy * t, c = z - z0 - dz * t; return sqrtf(a * a + b * b + c * c) - (r0 + (r1 - r0) * t); }
static F barrel(F x, F y, F z) { F xc = cl(x, X0, X1), dy = y - tab(0, xc), h = dy > 0 ? tab(1, xc) : tab(2, xc), w = tab(3, xc), r = sqrtf(dy * dy / (h * h) + z * z / (w * w)), l = sqrtf(dy * dy + z * z), d = r < 1e-4f ? -fminf(h, w) : l * (1 - 1 / r), ax = x - xc; return ax != 0 ? (d > 0 ? sqrtf(d * d + ax * ax) : fabsf(ax) + d * .3f) : d; }
static F trunk(F x, F y, F z) { return mn(barrel(x, y, z), ell(x - .0960f, y - .0080f, z, .0770f, .0655f, .0710f), .022f); }
static F headd(F x, F y, F z) { F az = fabsf(z), d = ell(x - .1980f, y - .1480f, z, .0365f, .0315f, .0275f); d = mn(d, ell(x - .2200f, y - .1450f, z, .0255f, .0200f, .0165f), .014f); d = mn(d, ell(x - .1800f, y - .1560f, z, .0290f, .0210f, .0205f), .014f); d = mn(d, ell(x - .1950f, y - .1370f, az - .0100f, .0260f, .0190f, .0160f), .012f);
  F ex = x - .2090f, ey = y - .1525f, ez = az - .0255f, r = sqrtf(ex * ex + ey * ey + ez * ez); d = mx(d, -(r - .0058f), .0024f); F br = ell(x - .2090f, y - .1615f, az - .0215f, .0130f, .0030f, .0050f); d = mn(d, br, .006f); return d; }
static F neck(F x, F y, F z) { F d = cap(x, y, z, .100f, .026f, 0, .0600f, .1530f, .0860f, 0, .0390f); return mn(d, cap(x, y, z, .1530f, .0860f, 0, .0390f, .1870f, .1360f, 0, .0268f), .018f); }
// the shut wing: a long flat shell on each side, its quills reaching over the tail
static F wing(F x, F y, F z) { F az = fabsf(z), t = cl((.095f - x) / .26f, 0, 1); F cy = .030f + .018f * t, cz = .0665f - .030f * t * t, c = .940f, s = .342f, dy = y - cy, dz = az - cz, u = dy * c - dz * s, v = dy * s + dz * c; F d = ell(x + .030f, u, v - .002f, .140f, .046f * (1 - .25f * t), .0155f);
  F q = cap(x, y * 1.35f, az, -.110f, .0585f * 1.35f, .0400f, .0165f, -.250f, .0560f * 1.35f, .0165f, .0095f); q = mn(q, cap(x, y * 1.5f, az, -.200f, .0560f * 1.5f, .0230f, .0120f, -.338f, .0510f * 1.5f, .0060f, .0040f), .012f); return mn(d, q, .022f); }
static F thigh(F x, F y, F z) { F az = fabsf(z); return cap(x, y, az, -.012f, -.040f, .0330f, .0290f, .004f, -.0820f, .0345f, .0130f); }
static F all(F x, F y, F z) { F d = trunk(x, y, z); d = mn(d, neck(x, y, z), .034f); d = mn(d, headd(x, y, z), .020f); d = mn(d, thigh(x, y, z), .020f); return mn(d, wing(x, y, z), .010f); }
void field(int nx, int ny, int nz, const F *lo, F H, F *o) {
#pragma omp parallel for schedule(dynamic, 2)
  for (int i = 0; i < nx; i++) for (int j = 0; j < ny; j++) for (int k = 0; k < nz; k++) o[(i * ny + j) * nz + k] = all(lo[0] + i * H, lo[1] + j * H, lo[2] + k * H); }
void at(int n, const F *P, F *o) { for (int i = 0; i < n; i++) o[i] = all(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
void parts(int n, const F *P, F *o) { for (int i = 0; i < n; i++) { F x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], *q = o + i * 4; q[0] = mn(trunk(x, y, z), neck(x, y, z), .034f); q[1] = headd(x, y, z); q[2] = wing(x, y, z); q[3] = thigh(x, y, z); } }
'''
tmp = tempfile.mkdtemp(); open(f'{tmp}/s.c', 'w').write(CODE); subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', f'{tmp}/s.so', f'{tmp}/s.c', '-lm'], check=True); L = ct.CDLL(f'{tmp}/s.so'); f4 = np.ctypeslib.ndpointer(np.float32, flags='C'); it, fl = ct.c_int, ct.c_float
L.tables.argtypes = [f4, fl, fl]; L.field.argtypes = [it] * 3 + [f4, fl, f4]; L.at.argtypes = [it, f4, f4]; L.parts.argtypes = [it, f4, f4]; a4 = lambda a: np.ascontiguousarray(a, np.float32)
q = np.linspace(TR[0, 0], TR[-1, 0], 1025); L.tables(a4(np.stack([Pch(TR[:, 0], TR[:, k])(q) for k in (1, 2, 3, 4)])), float(TR[0, 0]), float(TR[-1, 0]))
def d_at(P): o = np.empty(len(P), np.float32); L.at(len(P), a4(P), o); return o
def grad(P, e=4e-4): return nrm(np.stack([d_at(P + np.eye(3)[i] * e) - d_at(P - np.eye(3)[i] * e) for i in range(3)], 1).astype(float))

# ---------------- bones ----------------
BONES = ['body', 'neck', 'head', 'jaw', 'tail', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'thighR', 'shankR', 'footR', 'thighL', 'shankL', 'footL', 'shut']; PAR = [-1, 0, 1, 2, 0, 0, 5, 6, 0, 8, 9, 0, 11, 12, 0, 14, 15, 0]
J = np.array([[0, 0, 0], [.118, .040, 0], [.182, .128, 0], [.214, .1385, 0], [-.185, .030, 0], [.070, .052, .045], [.020, .052, .150], [.092, .052, .285], [0] * 3, [0] * 3, [0] * 3, [-.004, -.045, .033], [.004, -.092, .0345], [-.006, -.168, .0350], [0] * 3, [0] * 3, [0] * 3, [0, .035, 0]], float)
for r, l in ((5, 8), (6, 9), (7, 10), (11, 14), (12, 15), (13, 16)): J[l] = J[r] * [1, 1, -1]

# what a corner is made of, for the shader. x: kind; y and z: place on that kind of thing; w: how open to the light it is
# kinds in steps of 1/16: 0 plumage (y: grey of the back, z: black of the quills), 1 open wing from above and below (y: which quill, z: how far along it),
# 2 tail, 3 upper bill, 4 lower bill, 5 eye, 6 leg and foot
def body(n, H):
    lo = np.array([-.365, -.115, -.105]); hi = np.array([.262, .200, .105]); m = np.ceil((hi - lo) / H).astype(int) + 1; v = np.empty(m, np.float32); L.field(*map(int, m), a4(lo), H, v); P, F, _, _ = measure.marching_cubes(v, 0, spacing=(H,) * 3); P = P + lo
    s = pyfqmr.Simplify(); s.setMesh(P, F); s.simplify_mesh(target_count=n, aggressiveness=4, preserve_border=True, verbose=0); P, F, _ = s.getMesh()
    for _ in range(3): P = P - grad(P) * np.clip(d_at(P), -.002, .002)[:, None] * .8
    N = grad(P); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); F = F if (fn * N[F[:, 0]]).sum() > 0 else F[:, ::-1]; o = np.empty((len(P), 4), np.float32); L.parts(len(P), a4(P), o)
    ao = np.ones(len(P))
    for h in (.003, .008, .018, .036): ao -= .30 * np.clip(1 - d_at(P + N * h) / h, 0, 1)
    x, y, z = P.T; az = np.abs(z); w = ss(.0035, -.0015, o[:, 2] - np.minimum(o[:, 0], o[:, 3])); back = ss(.030, .046, y + .10 * np.clip(-x, -.1, .1) * 0) * ss(.105, .070, x) * ss(-.175, -.135, x) * (y > .02) * ss(.4, .75, N[:, 1])
    grey = np.clip(np.maximum(w * ss(-.012, -.004, y), back), 0, 1); dark = w * ss(-.165, -.205, x)
    W = np.zeros((len(P), 18)); shut = w * ss(.060, .015, x); q = x + .62 * (y - .03); a = ss(.070, .200, q) * (1 - w) * ss(-.030, .020, y); b = ss(.088, .150, y + .25 * (x - .18)) * ss(.128, .172, x + .15 * (y - .12)); W[:, 17] = shut; W[:, 1] = (1 - shut) * a * (1 - b); W[:, 2] = (1 - shut) * a * b; W[:, 0] = (1 - shut) * (1 - a)
    th = ss(.004, -.004, o[:, 3] - np.minimum(o[:, 0], o[:, 2])) * ss(-.050, -.075, y); r = z >= 0; W *= (1 - th)[:, None]; W[r, 11] += th[r]; W[~r, 14] += th[~r]
    return P, N, np.stack([grey * 0, grey, dark, np.clip(ao, .15, 1)], 1), F, W
def sheet(Pts, u, v, kind, bone, thick, flip=False, side=1):                    # a thin blade: a grid of places, upper and lower skin
    nu, nv = len(u), len(v); P, N, A, F, W = [], [], [], [], []
    du, dv = np.gradient(Pts, axis=0), np.gradient(Pts, axis=1); n = nrm(np.cross(du, dv)); n *= np.sign(n[..., 1].mean() or 1)
    for up in (1, -1):
        o = len(P)
        for i in range(nu):
            for j in range(nv): P.append(Pts[i, j] + n[i, j] * thick[i, j] * .5 * up); N.append(n[i, j] * up); A.append([kind / 16, u[i], v[j], 1]); W.append(bone(i, j))
        for i in range(nu - 1):
            for j in range(nv - 1): a, b, c, d = o + i * nv + j, o + i * nv + j + 1, o + (i + 1) * nv + j, o + (i + 1) * nv + j + 1; F += [[a, b, c], [b, d, c]]
    P, N, A, F, W = map(np.array, (P, N, A, F, W)); P = P * [1, 1, side]; N = N * [1, 1, side]; fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = (fn * N[F[:, 0]]).sum(1) < 0; F[bad] = F[bad][:, ::-1]; return P, N, A, F, W
def onehot(b, k=None, b2=0): w = np.zeros(18); w[b] = 1 if k is None else 1 - k; w[b2] += 0 if k is None else k; return w
# the open wing. Every quill is a strip from the arm to its tip: twenty along the forearm, ten on the hand that spread like fingers. u counts quills from the body out
def openwing(nu, nv, side):
    sh, el, wr = J[5], J[6], J[7]; U = np.linspace(0, 1, nu); V = np.linspace(0, 1, nv); le = Pch([0, .10, .24, .40, .47, .55, .70, .85, 1], [.090, .098, .108, .122, .126, .118, .082, .030, -.052]); zz = Pch([0, .10, .24, .40, .47, .55, .70, .85, 1], [.030, .085, .160, .246, .286, .344, .470, .594, .700]); te = Pch([0, .10, .24, .40, .47, .55, .70, .85, 1], [-.092, -.088, -.074, -.066, -.070, -.078, -.082, -.080, -.064]); tz = Pch([0, .10, .24, .40, .47, .55, .70, .85, 1], [.030, .080, .150, .232, .276, .346, .484, .604, .700])
    G = np.zeros((nu, nv, 3)); T = np.zeros((nu, nv))
    for i, u in enumerate(U):
        a, b = np.array([le(u), 0, zz(u)]), np.array([te(u), 0, tz(u)]); c = np.linalg.norm(a - b); camber = .085 * (1 - .55 * u) * c
        for j, v in enumerate(V): p = a + (b - a) * v; p[1] = .052 + camber * 4 * (v ** .75) * (1 - v) * .8 - .010 * v + .012 * np.sin(u * 3.1) - .020 * u * u; G[i, j] = p; T[i, j] = max(.0012, (.026 * (1 - ss(.0, .62, u)) + .010 * (1 - u)) * (1 - ss(0, .42, v)) * (v / .10 if v < .10 else 1) ** .5 + .0014)
    b5, b6, b7 = (5, 6, 7) if side > 0 else (8, 9, 10)
    def bone(i, j):
        u = U[i]; z = G[i, j, 2]; a = ss(.115, .175, z); h = ss(.262, .318, z); w = np.zeros(18); r = 1 - ss(.034, .064, z); w[0] = r * .6; w[b5] = (1 - w[0]) * (1 - a); w[b6] = (1 - w[0]) * a * (1 - h); w[b7] = (1 - w[0]) * a * h; return w
    return sheet(G, U, V, 1, bone, T, side=side)
def tail(nu, nv):
    U, V = np.linspace(-1, 1, nu), np.linspace(0, 1, nv); G = np.zeros((nu, nv, 3)); T = np.zeros((nu, nv))
    for i, u in enumerate(U):
        for j, v in enumerate(V): a = u * .24; l = .055 + .118 * v; G[i, j] = [-.150 - l * np.cos(a), .032 - .006 * v - .010 * (u * v) ** 2, l * np.sin(a) * 1.25]; T[i, j] = .010 * (1 - v) ** 2 + .0014
    return sheet(G, U * .5 + .5, V, 2, lambda i, j: onehot(4), T)
def bill(k, n, upper):
    X = np.linspace(0, 1, n); P, N, A, F, W = [], [], [], [], []; top = Pch([0, .45, .72, .88, 1], [.0118, .0108, .0092, .0052, -.0046]); bot = Pch([0, .5, .8, 1], [.0, .0, -.0004, -.0062]); gon = Pch([0, .5, .70, .86, 1], [-.0082, -.0086, -.0098, -.0062, -.0012]); wd = Pch([0, .4, .8, 1], [.0092, .0066, .0046, .0014])
    for i, t in enumerate(X):
        x = .224 + .0560 * t * (1 if upper else .90); y0 = .1420 - .0030 * t; hi, lo = (top(t), bot(t)) if upper else (0. - .0004, gon(t)); c, h, w = (hi + lo) / 2, (hi - lo) / 2, wd(t) * (1 if upper else .86)
        for j in range(k): a = j / k * 2 * np.pi; ca, sa = np.cos(a), np.sin(a); e = .75; P.append([x, y0 + c + h * np.sign(sa) * abs(sa) ** e, w * np.sign(ca) * abs(ca) ** e]); N.append([.12, sa / max(h, 1e-4) * .004, ca / max(w, 1e-4) * .004]); A.append([(3 if upper else 4) / 16, t, .5 + .5 * sa, 1]); W.append(onehot(2 if upper else 3))
    for i in range(n - 1):
        for j in range(k): a, b, c, d = i * k + j, i * k + (j + 1) % k, (i + 1) * k + j, (i + 1) * k + (j + 1) % k; F += [[a, b, c], [b, d, c]]
    return fix(P, N, A, F, W)
def fix(P, N, A, F, W): P, N, A, F, W = map(np.array, (P, N, A, F, W)); N = nrm(N.astype(float)); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = (fn * N[F[:, 0]]).sum(1) < 0; F[bad] = F[bad][:, ::-1]; return P, N, A, F, W
def eyes(nu, nv):
    P, N, A, F, W = [], [], [], [], []
    for sg in (1, -1):
        c = np.array([.2090, .1525, .0232]); m = nrm(np.array([.30, .06, 1.])); a = nrm(np.cross([0, 1, 0], m)); b = np.cross(m, a); o = len(P)
        for i in range(nv + 1):
            th = i / nv * 1.45
            for j in range(nu): ph = j / nu * 2 * np.pi; n = np.sin(th) * (np.cos(ph) * a + np.sin(ph) * b) + np.cos(th) * m; P.append((c + n * .0056) * [1, 1, sg]); N.append(n * [1, 1, sg]); A.append([5 / 16, th / 1.45, 0, 1]); W.append(onehot(2))
        for i in range(nv):
            for j in range(nu): p, q_, r, t = o + i * nu + j, o + i * nu + (j + 1) % nu, o + (i + 1) * nu + j, o + (i + 1) * nu + (j + 1) % nu; F += [[p, r, q_], [q_, r, t]]
    return fix(P, N, A, F, W)
def legs(k, fine):
    P, N, A, F, W = [], [], [], [], []
    def tube(path, rad, kind, bones):
        o = len(P); path = np.array(path, float); u = None
        for i, p in enumerate(path):
            t = nrm(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]); u = nrm(np.cross(t, [0, 0, 1.])) if u is None else nrm(u - t * (u @ t)); w = np.cross(t, u)
            for j in range(k): a = j / k * 2 * np.pi; d = np.cos(a) * u + np.sin(a) * w; P.append(p + d * rad[i]); N.append(d); A.append([6 / 16, i / (len(path) - 1), kind, 1]); W.append(onehot(*bones[i]))
        for i in range(len(path) - 1):
            for j in range(k): a, b, c, d = o + i * k + j, o + i * k + (j + 1) % k, o + (i + 1) * k + j, o + (i + 1) * k + (j + 1) % k; F.extend([[a, b, c], [b, d, c]])
    for sg, (t, s, f) in ((1, (11, 12, 13)), (-1, (14, 15, 16))):
        M = np.array([1, 1, sg]); hip, ank, toe = J[11] * M * [1, 1, sg] * 1, J[12], J[13]; ank, toe = ank * M, toe * M; hip = np.array([.002, -.076, .0342 * sg])
        tube([hip, mix(hip, ank, .55), ank], [.0095, .0068, .0072], 0, [(t,), (t,), (t, .5, s)]); tube([ank, mix(ank, toe, .12), mix(ank, toe, .5), mix(ank, toe, .92), toe], [.0072, .0052, .0044, .0050, .0056], 0, [(t, .5, s), (s,), (s,), (s,), (s, .5, f)])
        tips = [toe + np.array([.046, -.005, .026 * sg]), toe + np.array([.060, -.005, .003 * sg]), toe + np.array([.047, -.005, -.021 * sg])]
        for tp in tips: tube([toe, mix(toe, tp, .35) + [0, .0015, 0], mix(toe, tp, .72) + [0, .0006, 0], tp], [.0050, .0036, .0030, .0012], .25, [(f,)] * 4)
        tube([toe + np.array([-.003, .012, 0]), toe + np.array([-.012, .007, -.003 * sg])], [.0026, .0010], .25, [(f,)] * 2)
        for a, b in ((0, 1), (1, 2)):                                           # the web between the toes
            for up in (1, -1):
                o = len(P); m = fine
                for i in range(m + 1):
                    for j in range(m + 1): u, v = i / m, j / m; r = u * (1 - .16 * np.sin(np.pi * v)); p = toe + (mix(tips[a], tips[b], v) - toe) * r; P.append(p + [0, .0006 * up, 0]); N.append([0, up, 0]); A.append([6 / 16, u, 1., 1]); W.append(onehot(f))
                for i in range(m):
                    for j in range(m): p, q_, r, s_ = o + i * (m + 1) + j, o + i * (m + 1) + j + 1, o + (i + 1) * (m + 1) + j, o + (i + 1) * (m + 1) + j + 1; F.extend([[p, q_, r], [q_, s_, r]])
    return fix(P, N, A, F, W)

LV = [(7000, .0030, (40, 14), (15, 7), (14, 12), (14, 6), (10, 4)), (2000, .0052, (22, 8), (9, 4), (8, 7), (8, 3), (6, 2)), (420, .0090, (12, 4), (5, 3), (5, 4), (5, 2), (3, 1))]
P, N, A, F, I, Wt, lods, no, io = [], [], [], [], [], [], [], 0, 0
for nb, H, w, tl, bl, ey, lg in LV:
    ps = [body(nb, H), openwing(*w, 1), openwing(*w, -1), tail(*tl), bill(*bl, True), bill(*bl, False), eyes(*ey), legs(*lg)]; k = np.cumsum([0] + [len(p[0]) for p in ps]); p, n, a, W = (np.concatenate([np.asarray(x[i], float) for x in ps]) for i in (0, 1, 2, 4)); f = np.concatenate([x[3] + k[i] for i, x in enumerate(ps)])
    i_ = np.argsort(-W, 1)[:, :4]; w_ = np.take_along_axis(W, i_, 1); w_ /= w_.sum(1, keepdims=True); fr = f.ravel(); _, first = np.unique(fr, return_index=True); perm = fr[np.sort(first)]; seen = np.full(len(p), -1); seen[perm] = np.arange(len(perm)); f = seen[fr]
    P.append(p[perm]); N.append(n[perm]); A.append(a[perm]); F.append(f); I.append(i_[perm]); Wt.append(w_[perm]); lods.append([no, len(perm), io, len(f)]); no += len(perm); io += len(f); log('grade', len(perm), 'corners', len(f) // 3, 'triangles')
P, N, A, F, I, Wt = map(np.concatenate, (P, N, A, F, I, Wt)); wq = np.floor(Wt * 255 + .5).astype(int); wq[:, 0] += 255 - wq.sum(1)
def oct16(n): n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); xy = n[:, :2].copy(); g = n[:, 2] < 0; xy[g] = (1 - np.abs(n[g][:, 1::-1])) * np.where(n[g][:, :2] >= 0, 1, -1); return np.clip(np.round(xy * 127), -127, 127).astype(np.int8)
planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes(); lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16); dd = np.diff(np.concatenate([[0], F])); zz = ((dd << 1) ^ (dd >> 63)).astype(np.uint32)
head = json.dumps(dict(n=len(P), m=len(F), lo=lo.tolist(), hi=hi.tolist(), lods=lods, joints=np.round(J, 5).tolist(), parents=PAR, bones=BONES)).encode(); head += b' ' * (-len(head) % 4)
blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + oct16(N).T.tobytes() + np.clip(np.round(A * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz) + I.astype(np.uint8).T.tobytes() + wq.astype(np.uint8).T.tobytes(); t = base64.b64encode(gzip.compress(blob, 9, mtime=0)).decode(); open(f'{OUT}/gull.mesh.txt', 'w').write(t); log(len(P), 'corners', len(F) // 3, 'triangles', len(t), 'bytes', lo, hi)
