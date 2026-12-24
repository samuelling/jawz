"""Grow the rock of the little reef: python3 tools/reef.py [assets]

A pinnacle like the ones off California: broad at the foot, a crest at 11 m, ledges, cracks, a swim-through and a sandy bowl on top.
It is one implicit surface (rounded towers, ledges and noise), turned into triangles, thinned where it is deep and dark, and given
baked shade. Tank frame: x and z across, y up, 0 at the still water line. Metres.

Writes assets/reef.mesh.txt (drawn; same format as the other meshes) and assets/reef.sdf.txt (distance to the rock on a one-metre
grid, for everything that has to stay out of it).
"""
import base64, gzip, json, sys, time
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
import fast_simplification as fs
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'; T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True)
rng = np.random.default_rng(12); PERM = np.concatenate([rng.permutation(256)] * 3).astype(np.int32)
GR = np.array([[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [0, -1, 1], [-1, 1, 0], [0, -1, -1]], np.float32)
def noise(x, y, z, s=0):                                                       # Perlin's, about -0.9 to 0.9
    x, y, z = (np.asarray(v, np.float32) + o for v, o in ((x, 37.2 + 11.3 * s), (y, 91.7 + 5.1 * s), (z, 13.4 + 7.7 * s))); xi, yi, zi = (np.floor(v).astype(np.int32) for v in (x, y, z)); xf, yf, zf = x - xi, y - yi, z - zi; xi &= 255; yi &= 255; zi &= 255
    u, v, w = (t * t * t * (t * (t * 6 - 15) + 10) for t in (xf, yf, zf)); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                g = GR[PERM[PERM[PERM[xi + a] + yi + b] + zi + c] & 15]; d = g[..., 0] * (xf - a) + g[..., 1] * (yf - b) + g[..., 2] * (zf - c); out = out + d * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
    return out
smin = lambda a, b, k: (lambda h: b + (a - b) * h - k * h * (1 - h))(np.clip(0.5 + 0.5 * (b - a) / k, 0, 1))
smax = lambda a, b, k: -smin(-a, -b, k); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
BOWL = (3.0, -12.9, 28.0, 5.0, 3.7)                                            # sandy floor on the crest: middle, half length, half width
def tower(x, y, z, cx, cz, top, D, RX, RZ, s, lean=0.0, wob=0.20, k=2.0):       # a rounded rock tower: half widths given at a few depths
    d = -y; rx = np.interp(d, D, RX).astype(np.float32); rz = np.interp(d, D, RZ).astype(np.float32); u, v = x - cx, z - cz - lean * (d + top); a = np.arctan2(v / rz, u / rx); m = 1 + wob * noise(np.cos(a) * 1.3, np.sin(a) * 1.3, d / 26, s) + 0.5 * wob * noise(np.cos(a) * 3.1, np.sin(a) * 3.1, d / 12, s + 1)
    r = (np.abs(u / rx) ** 2.3 + np.abs(v / rz) ** 2.3) ** (1 / 2.3) / m; side = (r - 1) * np.minimum(rx, rz) * 0.92; cap = y - top - 1.5 * noise(x / 6.5, z / 6.5, 0 * x + s, s + 2) + 1.6 * np.clip(r, 0, 1.4) ** 4; return smax(side, cap, k)
r2 = np.random.default_rng(5); BOULD = []                                        # loose blocks: on the crest, and fallen round the foot
for i in range(16): a, q = r2.uniform(0, 6.283), r2.uniform(0.45, 0.95); BOULD.append((4 + 12 * q * np.cos(a), -11.6 - 1.2 * q ** 3, 32 + 7.5 * q * np.sin(a), r2.uniform(0.5, 1.25), 0.75))
for i in range(46): a, q = r2.uniform(3.0, 6.6), r2.uniform(0.95, 1.55) ; BOULD.append((3 + 33 * q * np.cos(a), -80 + r2.uniform(-0.6, 0.5), 36 + 25 * q * np.sin(a), r2.uniform(0.7, 3.0) * (1.5 - 0.6 * q), 0.7))
BOULD = [b for b in BOULD if abs(b[0]) < 47 and b[2] < 47 and ((b[0] - BOWL[0]) / 6.2) ** 2 + ((b[2] - BOWL[2]) / 4.9) ** 2 > 1 or b[1] < -70 and abs(b[0]) < 47]
def base(x, y, z):
    f = tower(x, y, z, 4, 32, -11.3, [9, 11, 13, 17, 25, 45, 82], [11.5, 13.5, 15.5, 16.5, 18.5, 23, 33], [7.0, 8.4, 9.8, 11, 13, 17, 24], 0, lean=0.055)
    f = smin(f, tower(x, y, z, -17.5, 36, -15.6, [14, 16, 19, 28, 50, 82], [1.8, 3.2, 4.4, 6.0, 9, 14], [1.8, 3.4, 4.6, 6.5, 9, 13], 10, wob=0.26, k=1.4), 2.6)
    f = smin(f, tower(x, y, z, 24, 38, -19.6, [18, 21, 25, 40, 82], [2.0, 3.6, 5.0, 8, 14], [2.0, 3.4, 4.6, 7, 11], 20, wob=0.26, k=1.4), 2.6)
    f = smin(f, tower(x, y, z, -7.5, 20.6, -13.9, [13, 15, 18, 26, 50, 82], [0.8, 1.5, 2.1, 3.0, 5.5, 9], [0.8, 1.4, 1.9, 2.8, 5, 8], 30, wob=0.30, k=0.9), 1.8)
    for (bx, by, bz, br, sq) in BOULD: q = np.sqrt((x - bx) ** 2 + ((y - by) / sq) ** 2 + (z - bz) ** 2) - br; f = smin(f, q, 0.35)
    return smax(smax(f, z - 46.6 - 0.7 * noise(x / 6, y / 6, 0 * x, 90), 2.0), np.abs(x) - 45.6, 1.5)                    # a sheer back, clear of the glass
def shape(x, y, z, f=None):
    f = base(x, y, z) if f is None else f; bx, by, bz, ba, bb = BOWL; pr = np.sqrt(((x - bx) / ba) ** 2 + ((z - bz) / bb) ** 2) + 0.20 * noise(x / 2.7, 0 * x, z / 2.7, 81) + 0.09 * noise(x / 1.1, 0 * x, z / 1.1, 82); calm = 1 - 0.93 * ss(1.02, 0.72, pr) * ss(-15.5, -13.8, y); d = -y
    led = d / 6.8 + 0.55 * noise(x / 13, y / 40, z / 13, 41); t = led - np.floor(led); f = f - 0.95 * (ss(0.0, 0.16, t) * (1 - t) ** 1.5 * 1.5 - 0.42) * ss(12, 16, d)                    # ledges: flat on top, undercut below
    q = [x + 1.1 * noise(x / 5, y / 5, z / 5, 50), y, z + 1.1 * noise(x / 5, y / 5, z / 5, 51)]; f = f - calm * (1.55 * noise(q[0] / 7.5, y / 6.0, q[2] / 7.5, 60) + 0.85 * noise(q[0] / 3.4, y / 2.6, q[2] / 3.4, 61) + 0.42 * (0.42 - np.abs(noise(q[0] / 2.1, y / 2.8, q[2] / 2.1, 62)) * 2.2) + 0.15 * noise(q[0] / 0.85, y / 0.7, q[2] / 0.85, 63))
    ax, az = -10.6, 34; tx = x - ax - 0.8 * np.sin(z / 4); ty = y + 18.3 - 0.05 * (z - 34); tun = np.sqrt((tx / 2.3) ** 2 + (ty / 1.9) ** 2 + (np.maximum(np.abs(z - az) - 12, 0) / 2) ** 2) - 1; f = smax(f, -tun * 2.0 + 0.25 * noise(x / 1.6, y / 1.6, z / 1.6, 70), 0.6)                    # a swim-through under the west shoulder
    floor = by + 0.12 * noise(x / 1.7, z / 1.7, 0 * x, 80) + 2.0 * np.clip(pr - 0.45, 0, 2) ** 2; f = np.where(pr < 1.7, smax(f, -np.maximum((pr - 1.08) * bb * 0.75, floor - y), 0.9), f); return f
H = 0.36; LO = np.array([-46.0, -82.0, -2.0]); N = np.array([92, 76, 52]); N = np.round(N / H).astype(int); ax = [LO[i] + H * np.arange(N[i]) for i in range(3)]; vol = np.empty(N, np.float32); log('grid', N)
for i in range(0, N[0], 32):                                                    # rough shape everywhere, detail only near the surface
    X, Y, Z = np.meshgrid(ax[0][i:i + 32], ax[1], ax[2], indexing='ij'); X, Y, Z = (v.astype(np.float32) for v in (X, Y, Z)); f = base(X, Y, Z); m = np.abs(f) < 5.5; f[m] = shape(X[m], Y[m], Z[m], f[m]); vol[i:i + 32] = f
log('field'); lab, n = ndi.label(vol < 0); keep = np.argmax(np.bincount(lab.ravel())[1:]) + 1; small = (lab > 0) & (lab != keep); vol[small] = np.abs(vol[small]) + 0.1; log('pieces', n)                     # no floating crumbs
P, F, _, _ = measure.marching_cubes(vol, 0.0, spacing=(H, H, H)); P = P + LO; log('cubes', len(P), len(F))
keepF = (P[F][:, :, 1] > -80.9).any(1); F = F[keepF]
def sample(p, order=1): return ndi.map_coordinates(vol, ((p - LO) / H).T, order=order, mode='nearest')
fine = lambda y: 0.36 + 0.64 * ss(-34, -22, y)                                   # how much detail to keep at each depth, against the crest
def warp(P):                                                                    # shrink the deep part before thinning, so it loses more triangles
    ys = np.linspace(-90, 0, 2000); k = fine(ys); Y = np.cumsum(k) * (ys[1] - ys[0]); c = np.array([3.0, 0, 33.0]); f = fine(P[:, 1]); return np.stack([c[0] + (P[:, 0] - c[0]) * f, np.interp(P[:, 1], ys, Y), c[2] + (P[:, 2] - c[2]) * f], 1)
def unwarp(W): ys = np.linspace(-90, 0, 2000); k = fine(ys); Y = np.cumsum(k) * (ys[1] - ys[0]); y = np.interp(W[:, 1], Y, ys); f = fine(y); return np.stack([3 + (W[:, 0] - 3) / f, y, 33 + (W[:, 2] - 33) / f], 1)
W, F = fs.simplify(warp(P).astype(np.float32), F.astype(np.int32), target_count=52000, agg=4); P = unwarp(W.astype(float)); log('thinned', len(P), len(F))
used = np.unique(F); mp = np.full(len(P), -1); mp[used] = np.arange(len(used)); P, F = P[used], mp[F]
e = 0.12; G = np.stack([shape(*(P + np.eye(3)[i] * e).T.astype(np.float32)) - shape(*(P - np.eye(3)[i] * e).T.astype(np.float32)) for i in range(3)], 1); NN = G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)
fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); vn = np.zeros_like(P); [np.add.at(vn, F[:, i], fn) for i in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
if (vn * NN).sum(1).mean() < 0: F = F[:, ::-1]; vn = -vn
NN = np.where(((vn * NN).sum(1) > 0.2)[:, None], NN * 0.6 + vn * 0.4, vn); bad = ~(np.linalg.norm(NN, axis=1) > 1e-6) | ~np.isfinite(NN).all(1); NN[bad] = [0, 1, 0]; NN /= np.linalg.norm(NN, axis=1, keepdims=True); log('normals')
def visible(P, D, far, steps=26):                                               # share of rays that get away without meeting rock
    t = 0.45 + far * (np.arange(steps) / (steps - 1)) ** 1.7; hit = np.zeros(len(P), bool); S = np.full(len(P), 1.0)
    for q in t: v = sample(P + D * q); S = np.minimum(S, np.clip(0.5 + v / (0.10 * q + 0.12), 0, 1))
    return S
sky = np.zeros(len(P)); w = 0; nr = 40
for i in range(nr): c = 1 - (i + 0.5) / nr * 0.93; a = i * 2.39996; d = np.array([np.sqrt(1 - c * c) * np.cos(a), c, np.sqrt(1 - c * c) * np.sin(a)]); cw = np.clip(NN @ d * 0.75 + 0.25, 0, 1); sky += visible(P + NN * 0.25, d, 16) * cw; w = w + cw
sky /= np.maximum(w, 1e-6); near = np.mean([np.clip(sample(P + NN * h) / h, 0, 1) for h in (0.35, 0.8, 1.6)], 0); sd = np.array([0.30, 0.95, 0.12]); sd /= np.linalg.norm(sd); sw = np.array([sd[0] / 1.333, 0, sd[2] / 1.333]); sw[1] = np.sqrt(1 - sw @ sw); sun = np.mean([visible(P + NN * 0.2, (sw + j) / np.linalg.norm(sw + j), 30) for j in np.array([[0, 0, 0], [0.05, 0, 0], [-0.05, 0, 0], [0, 0, 0.05], [0, 0, -0.05]])], 0); log('shade', sky.mean(), sun.mean())
pr = np.sqrt(((P[:, 0] - BOWL[0]) / BOWL[3]) ** 2 + ((P[:, 2] - BOWL[2]) / BOWL[4]) ** 2); sand = np.maximum(ss(1.25, 0.70, pr) * ss(-14.2, -13.4, P[:, 1]) * ss(0.70, 0.93, NN[:, 1]), ss(0.86, 0.97, NN[:, 1]) * ss(0.75, 0.45, near) * 0.8); C = np.stack([sky, sun, near, sand], 1)
oct8 = lambda n: (lambda n: (lambda xy, neg: (xy.__setitem__(neg, (1 - np.abs(n[neg][:, 1::-1])) * np.where(n[neg][:, :2] >= 0, 1, -1)), np.clip(np.round(xy * 127), -127, 127).astype(np.int8))[1])(n[:, :2].copy(), n[:, 2] < 0))(n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9))
flat = F.reshape(-1); _, first = np.unique(flat, return_index=True); perm = flat[np.sort(first)]; seen = np.full(len(P), -1); seen[perm] = np.arange(len(perm)); P, NN, C, flat = P[perm], NN[perm], C[perm], seen[flat]
planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes(); lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16); d = np.diff(np.concatenate([[0], flat])); zz = ((d << 1) ^ (d >> 63)).astype(np.uint32); head = json.dumps(dict(n=len(P), m=len(flat), lo=lo.tolist(), hi=hi.tolist())).encode(); head += b' ' * (-len(head) % 4)
blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + oct8(NN).T.tobytes() + np.clip(np.round(C * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz); t = base64.b64encode(gzip.compress(blob, 9)).decode(); open(f'{OUT}/reef.mesh.txt', 'w').write(t); log('mesh', len(P), 'verts', len(flat) // 3, 'tris', len(t), 'bytes', lo, hi)
# true distances for the physics: near the surface from the field itself, farther off by counting cells
g = np.stack(np.gradient(vol, H), 0); sl = np.maximum(np.sqrt((g ** 2).sum(0)), 0.3); inn = vol < 0; far = ndi.distance_transform_edt(~inn, sampling=H) - ndi.distance_transform_edt(inn, sampling=H); far -= np.sign(far) * H * 0.5; nearv = vol / sl; k = ss(0.4, 1.0, np.abs(far)); dist = nearv * (1 - k) + far * k; dist = ndi.gaussian_filter(dist, 0.8)
S = 1.0; lo2 = np.array([-46, -80, -2]); n2 = np.array([92, 76, 52]); g3 = np.stack(np.meshgrid(*[lo2[i] + S * np.arange(n2[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3); v = ndi.map_coordinates(dist, ((g3 - LO) / H).T, order=1, mode='nearest'); b = np.clip(np.round(v * 20), -127, 127).astype(np.int8)
head = json.dumps(dict(lo=lo2.tolist(), n=n2.tolist(), step=S, per=20)).encode(); head += b' ' * (-len(head) % 4); dl = np.diff(b.astype(np.int16), prepend=0).astype(np.int8); t = base64.b64encode(gzip.compress(np.uint32(len(head)).tobytes() + head + dl.tobytes(), 9)).decode(); open(f'{OUT}/reef.sdf.txt', 'w').write(t); log('distances', len(t), 'bytes; crest top', P[:, 1].max())
