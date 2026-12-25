"""A young humpback, dead, 8.6 m long: sculpted as a distance field with its back up, though it floats belly up. Metres, head at +x.
  python3 tools/whale.py assets      writes assets/whale.mesh.txt (attr r = part / 10: 0 body, 1 flipper, 2 fluke, 3 back fin; g = how white, b = occlusion, a = how much of the throat's folds)"""
import sys, os, importlib.util, numpy as np
dst = sys.argv[1] if len(sys.argv) > 1 else 'assets'; sys.argv = [sys.argv[0], dst, '0.0014', 'none']
spec = importlib.util.spec_from_file_location('sculpt', os.path.join(os.path.dirname(__file__), 'sculpt.py')); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
from skimage import measure
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator as Pc
import pyfqmr, trimesh
rng = np.random.default_rng(8); h = .034; lo, hi = np.array([-5.05, -1.25, -3.30]), np.array([4.45, 1.35, 3.30]); ax = [np.arange(lo[i], hi[i], h, dtype=np.float32) for i in range(3)]; X, Y, Z = np.meshgrid(*ax, indexing='ij', sparse=True); W = np.abs(Z)
smin = lambda a, b, k: (lambda t: b + (a - b) * t - k * t * (1 - t))(np.clip(.5 + .5 * (b - a) / k, 0, 1))
# half its height above and below the middle, and half its width, along its length. The throat is blown up with gas
st = np.array([[4.34, .03, .05, .05], [4.22, .10, .17, .17], [3.95, .18, .33, .32], [3.4, .29, .66, .54], [2.6, .42, .96, .73], [1.6, .58, 1.10, .88], [.6, .72, 1.04, .93], [-.4, .76, .86, .85], [-1.4, .67, .66, .67], [-2.3, .49, .46, .45], [-3.1, .31, .28, .26], [-3.7, .20, .185, .155], [-4.15, .12, .12, .10], [-4.4, .04, .04, .05]])[::-1]
hd, hv, hw = (Pc(st[:, 0], st[:, i], extrapolate=True) for i in (1, 2, 3)); mid = lambda x: .30 * np.clip((-1.3 - x) / 3., 0, None) ** 1.8 - .02 * np.clip(x - 2.6, 0, None) ** 2          # the tail hangs: toward its back, which is down
x1 = np.clip(X, -4.4, 4.34); A, B, C = hd(x1), hv(x1), hw(x1); yc = Y - mid(X); q = np.sqrt((yc / np.where(yc > 0, A, B)) ** 2 + (Z / C) ** 2); D = (q - 1) * np.minimum(np.minimum(A, B), C); D = np.maximum(D, np.maximum(X - 4.34, -4.4 - X)).astype(np.float32); body = D.copy()
# the snout is flat on top, with a low ridge down the middle
flat = np.where(X > 2.2, .16 * np.clip((X - 2.2) / 1.2, 0, 1) * np.exp(-((Y - .34) / .16) ** 2) * (1 - .5 * np.exp(-(W / .10) ** 2)), 0); D = D + flat * .55
# knobs in rows along the snout and the edge of the jaw, each with a hair in it when it was alive
def knob(x, z, y, r):
    global D; i0 = [max(0, int((c - r * 2.5 - l) / h)) for c, l in zip((x, y, z), lo)]; i1 = [int((c + r * 2.5 - l) / h) + 2 for c, l in zip((x, y, z), lo)]; sl = tuple(slice(a, b) for a, b in zip(i0, i1)); q = np.sqrt((ax[0][sl[0]][:, None, None] - x) ** 2 + (ax[1][sl[1]][None, :, None] - y) ** 2 + (ax[2][sl[2]][None, None, :] - z) ** 2) - r; D[sl] = smin(D[sl], q, r * .9)
top = lambda x, z: float(mid(np.array(x)) + hd(x) * np.sqrt(max(0, 1 - (z / hw(x)) ** 2)) - .03)
for x in np.arange(2.7, 4.15, .27):
    for z in (0, .22 * hw(x) / .5, -.22 * hw(x) / .5): knob(x + rng.normal() * .03, z + rng.normal() * .015, top(x, z), .050 + .014 * rng.random())
for x in np.arange(2.75, 4.1, .24):
    for s in (-1, 1): a = 1.9 + .06 * rng.normal(); knob(x, s * hw(x) * np.sin(a) * .98, float(mid(np.array(x))) + hv(x) * np.cos(a) * .98, .048 + .015 * rng.random())
# flippers: a third as long as the whale, knobbed along the front, trailing out and down
def blade(P0, P1, c0, c1, t0, t1, sweep, knobs=0, tip=2.2):
    d = np.array(P1, float) - P0; L = np.linalg.norm(d[1:]); d3 = np.linalg.norm(d); u = d / d3; e = np.array([1., 0, 0]) - u[0] * u; e /= np.linalg.norm(e); n = np.cross(u, e); G = [X - P0[0], Y - P0[1], W - P0[2]]; s = np.clip(sum(G[i] * u[i] for i in range(3)) / d3, -.08, 1.0); r = [G[i] - s * d[i] for i in range(3)]; a = sum(r[i] * e[i] for i in range(3)); b = sum(r[i] * n[i] for i in range(3))
    sh = (1 - np.clip(s, 0, 1) ** tip) ** .5; c = (c0 + (c1 - c0) * np.clip(s, 0, 1)) * np.maximum(sh, .08); t = (t0 + (t1 - t0) * np.clip(s, 0, 1)) * np.maximum(sh, .15); a = a - sweep * np.sin(np.clip(s, 0, 1) * 3.14); bump = 1 + (.10 * np.abs(np.sin(np.clip(s, 0, 1) * knobs * 3.14)) ** .7 if knobs else 0); return ((np.sqrt((np.where(a > 0, a / (c * bump), a / c)) ** 2 + (b / t) ** 2) - 1) * t).astype(np.float32)
flip = blade((1.95, -.30, .70), (.55, .10, 3.12), .36, .17, .115, .045, .10, 9); D2 = flip
fl = blade((-4.30, float(mid(np.array(-4.3))), -.02), (-4.72, float(mid(np.array(-4.3))) + .10, 1.42), .44, .10, .075, .022, .10); fl = np.maximum(fl, -(np.sqrt((X + 4.93) ** 2 + (W / .55) ** 2) - .13)); fin = (np.sqrt(((X + 1.95 + (Y - .60) * .9) / .30) ** 2 + ((Y - .66) / .30) ** 2 + (Z / .055) ** 2) - 1) * .055
parts = [D, flip, fl, fin.astype(np.float32)]; all_ = smin(smin(smin(D, flip, .10), fl, .10), fin, .05).astype(np.float32); print('field', all_.shape)
v, F, _, _ = measure.marching_cubes(all_, 0.0); print('raw', len(v), len(F)); ms = pyfqmr.Simplify(); ms.setMesh(v.astype(np.float64), F.astype(np.int32)); ms.simplify_mesh(target_count=30000, aggressiveness=5, max_iterations=200, verbose=False); v, F, _ = ms.getMesh(); F = F[:, ::-1] if trimesh.Trimesh(v, F, process=False).volume < 0 else F
G = ndi.gaussian_filter(all_, .8); sm = lambda f, p: ndi.map_coordinates(f, p.T, order=1, mode='nearest'); n = np.stack([sm(G, v + e) - sm(G, v - e) for e in np.eye(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); P = lo + v * h
part = np.argmin(np.stack([sm(f, v) for f in parts], 1), 1); r2 = np.random.default_rng(2); hit = wt = 0
for d in r2.normal(size=(40, 3)):
    d /= np.linalg.norm(d); c = n @ d; dd = np.where((c < 0)[:, None], -d, d); c = np.abs(c); b = np.zeros(len(v), bool)
    for r in (.06, .14, .30, .55): b |= sm(all_, v + n * (.03 / h) + dd * (r / h)) < 0
    hit = hit + b * c; wt = wt + c
# white under the throat and belly and on the undersides of the flippers, in patches
y = P[:, 1] - mid(P[:, 0]); ang = np.degrees(np.arctan2(np.abs(P[:, 2]), -y)); nb = ndi.gaussian_filter(np.random.default_rng(5).normal(size=(90, 40, 60)), 3.); nb /= nb.std(); w = ndi.map_coordinates(nb, ((P - lo) / (hi - lo) * [89, 39, 59]).T, order=1); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
white = ss(78 + 14 * w, 52 + 14 * w, ang) * ss(-3.2, -.6, P[:, 0] + .5 * w); white = np.where(part == 1, np.clip(ss(.25, -.35, n[:, 1]) + .5 * ss(.3, 1.2, w), 0, 1), white); white = np.where(part == 2, ss(.2, -.4, n[:, 1]) * .7, white); folds = np.where(part == 0, ss(98, 84, ang) * ss(4.22, 3.7, P[:, 0]) * ss(-.9, .1, P[:, 0]), 0)
C_ = np.stack([part / 10, white, 1 - hit / wt, folds], 1); print('whale', len(v), len(F), P.min(0).round(2), P.max(0).round(2), 'volume', round(trimesh.Trimesh(P, F, process=False).volume, 2), 'm3'); S.write('whale', [(np.stack([S.X0 - P[:, 0], P[:, 2], P[:, 1]], 1), F, np.stack([-n[:, 0], n[:, 2], n[:, 1]], 1), C_)])
