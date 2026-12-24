"""Sculpt the white shark and the fur seal as implicit surfaces, then mesh them.

Everything is in body lengths (nose tip at s = 0, upper tail tip at s = 1; y is half-width, z is up).
Outlines were traced from side-on photographs of free-swimming sharks and corrected for perspective with
published landmark positions (snout to gills, pectoral, dorsal, pelvic and tail origins).

  python3 tools/sculpt.py /tmp/out 0.0010 shark      (what is in assets; then copy the *.mesh.txt files over)
  python3 tools/sculpt.py assets 0.0010 teeth        (only her teeth)
The seals have a script of their own now, tools/seal.py.

models.js, the numbers the physics uses, is copied over only when the shape itself has changed enough to matter: the
detail added to her head and fins moved her volume by half a percent, so it was left as it was.

Writes assets/*.mesh.txt (base64 of gzip of a small binary format, so any static host will serve it)
and assets/models.js. Page frame: x forward from the centre of mass, y up, z to the animal's right.
"""
import base64, gzip, json, sys, time
import cv2
import numpy as np
import pyfqmr
import trimesh
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator as Pchip
from skimage import measure

OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'
H = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0013
WHAT = sys.argv[3] if len(sys.argv) > 3 else 'both'
X0, BIG, TRIS, t0 = 0.42, 1.0, 250000, time.time()
log = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def curve(pts, n=14):
    """Closed Catmull-Rom outline through the points (centripetal enough for fins)."""
    p = np.array(pts, float); m = len(p); out = []
    for i in range(m):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % m], p[(i + 2) % m]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


class Grid:
    def __init__(self, x, y, z, h=None):
        self.h = h = h or H
        self.xs = np.arange(x[0], x[1], h, dtype=np.float32)
        self.ys = np.arange(0, y, h, dtype=np.float32)          # half space, mirrored later
        self.zs = np.arange(z[0], z[1], h, dtype=np.float32)
        self.D = np.full((len(self.xs), len(self.ys), len(self.zs)), BIG, np.float32)

    def box(self, lo, hi):
        ix = np.clip(np.searchsorted(self.xs, [lo[0], hi[0]]), 0, len(self.xs))
        iy = np.clip(np.searchsorted(self.ys, [lo[1], hi[1]]), 0, len(self.ys))
        iz = np.clip(np.searchsorted(self.zs, [lo[2], hi[2]]), 0, len(self.zs))
        sl = (slice(*ix), slice(*iy), slice(*iz))
        return sl, self.xs[sl[0]][:, None, None], self.ys[sl[1]][None, :, None], self.zs[sl[2]][None, None, :]

    def all(self):
        return self.xs[:, None, None], self.ys[None, :, None], self.zs[None, None, :]


class Body:
    """Lofted superellipse sections: half-width a, top zt, bottom zb, widest height zw."""
    def __init__(self, a, zt, zb, fw, pt, pb, s_end):
        f = lambda pts: Pchip(*np.array(pts).T)
        self.a, self.zt, self.zb, self.fw, self.pt, self.pb, self.s_end = f(a), f(zt), f(zb), f(fw), f(pt), f(pb), s_end

    def sec(self, s):
        s = np.clip(s, 0, self.s_end)
        a, zt, zb = np.maximum(self.a(s), 1e-5), self.zt(s), self.zb(s)
        return a, zt, zb, zb + self.fw(s) * (zt - zb), self.pt(s), self.pb(s)

    def field(self, g, x0=0.0):
        for i0 in range(0, len(g.xs), 32):
            xs = g.xs[i0:i0 + 32].astype(np.float64)
            a, zt, zb, zw, pt, pb = [v.astype(np.float32)[:, None, None] for v in self.sec(xs)]
            Y, Z = g.ys[None, :, None], g.zs[None, None, :]
            up = Z >= zw
            nz = np.where(up, (Z - zw) / np.maximum(zt - zw, 1e-5), (zw - Z) / np.maximum(zw - zb, 1e-5))
            p = np.where(up, pt, pb)
            r = (np.abs(Y / a) ** p + nz ** p) ** (1 / p)
            d = (r - 1) * np.minimum(a, 0.5 * (zt - zb))
            d[(xs < x0) | (xs > self.s_end)] = BIG
            g.D[i0:i0 + 32] = d

    def at(self, s, th):
        """Surface point at station s and angle th (0 = top, pi/2 = side, pi = belly)."""
        a, zt, zb, zw, pt, pb = self.sec(s)
        c, n = np.cos(th), np.sin(th); up = c >= 0
        p = np.where(up, pt, pb); hgt = np.where(up, zt - zw, zw - zb)
        r = (np.abs(n) ** p + np.abs(c) ** p) ** (-1 / p)
        return a * r * n, zw + hgt * r * c

    def side(self, s, z):
        a, zt, zb, zw, pt, pb = self.sec(s)
        up = z >= zw
        n = np.where(up, (z - zw) / (zt - zw), (zw - z) / (zw - zb)); p = np.where(up, pt, pb)
        return a * np.clip(1 - np.clip(n, 0, 1) ** p, 0, 1) ** (1 / p)


def planform(poly, res=None):
    """Exact signed distance (positive inside) to a smooth outline, on a fine 2-D grid."""
    poly = np.asarray(poly, np.float64); res = res or H * 0.6; pad = 0.02
    u0, v0 = poly.min(0) - pad; n = np.ceil((poly.max(0) + pad - [u0, v0]) / res).astype(int)
    U, V = np.meshgrid(u0 + np.arange(n[0]) * res, v0 + np.arange(n[1]) * res)
    best = np.full(U.shape, 9.0); ins = np.zeros(U.shape, bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        d = b - a; L = max(d @ d, 1e-14); t = np.clip(((U - a[0]) * d[0] + (V - a[1]) * d[1]) / L, 0, 1)
        best = np.minimum(best, (U - a[0] - t * d[0]) ** 2 + (V - a[1] - t * d[1]) ** 2)
        cr = (a[1] > V) != (b[1] > V)
        if abs(d[1]) > 1e-14: ins ^= cr & (U < d[0] * (V - a[1]) / d[1] + a[0])
    sd = np.sqrt(best); return np.where(ins, sd, -sd).astype(np.float32), u0, v0, res


class Fin:
    """A thin foil: outline in its own plane (u aft, v out), thickest near the root and leading edge."""
    def __init__(self, origin, eu, ev, pts, hm, ell, k, cup=0.0):
        self.o = np.array(origin, float); eu, ev = np.array(eu, float), np.array(ev, float)
        self.eu = eu / np.linalg.norm(eu); ev = ev - (ev @ self.eu) * self.eu; self.ev = ev / np.linalg.norm(ev)
        self.ew = np.cross(self.eu, self.ev); self.hm, self.ell, self.k, self.cup = hm, ell, k, cup
        self.poly = curve(pts); self.sd = planform(self.poly); self.vmax = self.poly[:, 1].max()

    def uvw(self, X, Y, Z):
        q = [X - self.o[0], Y - self.o[1], Z - self.o[2]]
        u, v, w = (sum(q[i] * e[i] for i in range(3)) for e in (self.eu, self.ev, self.ew))
        return u, v, w + self.cup * np.maximum(v, 0) ** 2

    def field(self, X, Y, Z):
        u, v, w = self.uvw(X, Y, Z); sd, u0, v0, res = self.sd; eps = 1.15 * H
        u, v, w = np.broadcast_arrays(u, v, w)
        din = ndi.map_coordinates(sd, [(v - v0) / res, (u - u0) / res], order=1, mode='nearest')
        slim = 1 - 0.55 * np.clip(v / self.vmax, 0, 1)
        return np.where(din > 0, np.abs(w) - (eps + self.hm * slim * (1 - np.exp(-np.maximum(din, 0) / self.ell))), np.hypot(w, din) - eps)

    def add(self, g):
        T = self.hm + 2 * self.k + 0.01; p = self.poly; b = self.cup * self.vmax ** 2
        cs = [self.o + u * self.eu + v * self.ev + w * self.ew for u in (p[:, 0].min() - T, p[:, 0].max() + T) for v in (p[:, 1].min() - T, p[:, 1].max() + T) for w in (-T - abs(b), T + abs(b))]
        sl, X, Y, Z = g.box(np.min(cs, 0), np.max(cs, 0))
        g.D[sl] = smin(g.D[sl], self.field(X, Y, Z).astype(np.float32), self.k)

    def world(self, u, v, w=0.0):
        return self.o + u * self.eu + v * self.ev + (w - self.cup * max(v, 0) ** 2) * self.ew


def mesh_from(g, target, ao=True):
    D = np.concatenate([g.D[:, :0:-1, :], g.D], axis=1)           # mirror across the midline
    ny = len(g.ys)
    v, f, _, _ = measure.marching_cubes(D, 0.0)
    log('surface', D.shape, len(v), 'verts', len(f), 'tris')
    ms = pyfqmr.Simplify(); ms.setMesh(v.astype(np.float64), f.astype(np.int32))
    ms.simplify_mesh(target_count=target, aggressiveness=4, preserve_border=True, verbose=False)
    v, f, _ = ms.getMesh(); f = f[:, ::-1] if trimesh.Trimesh(v, f, process=False).volume < 0 else f
    samp = lambda p: ndi.map_coordinates(D, p.T, order=1, mode='nearest')
    grad = np.stack([samp(v + e) - samp(v - e) for e in np.eye(3)], 1)
    n = grad / np.maximum(np.linalg.norm(grad, axis=1, keepdims=True), 1e-9)
    occ = np.ones(len(v))
    if ao:                                                        # hemisphere occlusion traced through the distance grid
        rng = np.random.default_rng(1); dirs = rng.normal(size=(40, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True); hit = np.zeros(len(v)); wt = np.zeros(len(v))
        for d in dirs:
            c = n @ d; dd = np.where((c < 0)[:, None], -d, d); c = np.abs(c); blocked = np.zeros(len(v), bool)
            for r in (0.004, 0.008, 0.014, 0.022, 0.034, 0.05):
                blocked |= samp(v + n * (0.0022 / g.h) + dd * (r / g.h)) < 0
            hit += blocked * c; wt += c
        occ = 1 - hit / wt
    P = np.stack([g.xs[0] + v[:, 0] * g.h, (v[:, 1] - (ny - 1)) * g.h, g.zs[0] + v[:, 2] * g.h], 1)
    vol = abs(trimesh.Trimesh(P, f, process=False).volume)
    log('kept', len(P), 'verts', len(f), 'tris')
    return P, f, n, occ, vol


def octa(n, bits=8):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); xy = n[:, :2].copy(); neg = n[:, 2] < 0
    xy[neg] = (1 - np.abs(n[neg][:, 1::-1])) * np.where(n[neg][:, :2] >= 0, 1, -1); m = 2 ** (bits - 1) - 1
    return np.clip(np.round(xy * m), -m, m).astype(np.int8 if bits == 8 else np.int16)


def write(name, parts, bits=8):
    """parts: list of (P[s,y,z], F, N, C[n,4] in 0..1). Positions 16-bit, normals octahedral (8 or 16 bits), colours 8-bit."""
    off = 0; Ps, Fs, Ns, Cs = [], [], [], []
    for P, F, N, C in parts:
        Ps.append(P); Fs.append(np.asarray(F) + off); Ns.append(N); Cs.append(C); off += len(P)
    P, F, N, C = map(np.concatenate, (Ps, Fs, Ns, Cs))
    P = np.stack([X0 - P[:, 0], P[:, 2], P[:, 1]], 1); N = np.stack([-N[:, 0], N[:, 2], N[:, 1]], 1)
    # (s, y, z) -> (x, y, z) flips handedness once for x and once for the swap, so windings are kept
    seen = np.full(len(P), -1, np.int64); nxt = 0; flat = F.reshape(-1)   # reorder vertices by first use: better compression and cache use
    _, first = np.unique(flat, return_index=True); perm = flat[np.sort(first)]; seen[perm] = np.arange(len(perm))
    P, N, C, flat = P[perm], N[perm], C[perm], seen[flat]
    lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)
    d = np.diff(np.concatenate([[0], flat])).astype(np.int64); zz = ((d << 1) ^ (d >> 63)).astype(np.uint32)      # delta + zigzag indices
    head = json.dumps(dict(n=len(P), m=len(flat), lo=lo.tolist(), hi=hi.tolist(), **({} if bits == 8 else dict(nb=bits)))).encode(); head += b' ' * (-len(head) % 4)
    planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes()
    blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + (octa(N).T.tobytes() if bits == 8 else planes(octa(N, bits).T.reshape(-1))) + np.clip(np.round(C * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz)
    txt = base64.b64encode(gzip.compress(blob, 9)).decode(); open(f'{OUT}/{name}.mesh.txt', 'w').write(txt)
    log('wrote', name, len(P), 'verts', len(flat) // 3, 'tris', f'{len(txt) / 1e6:.2f} MB')


# ---------------------------------------------------------------- primitives
def ellipsoid(X, Y, Z, c, r):
    return (np.sqrt(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2) - 1) * min(r)


def bar(X, Y, Z, a, b, ra, rb, tall=1.0):
    px, py, pz = X - a[0], Y - a[1], (Z - a[2]) / tall
    bx, by, bz = b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / tall
    h = np.clip((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1)
    return np.sqrt((px - bx * h) ** 2 + (py - by * h) ** 2 + (pz - bz * h) ** 2) - (ra + (rb - ra) * h)


def chain(X, Y, Z, pts, radii, tall, k=0.002):
    d = None
    for i in range(len(pts) - 1):
        t = tall[i] if hasattr(tall, '__len__') else tall
        f = bar(X, Y, Z, pts[i], pts[i + 1], radii[i], radii[i + 1], t); d = f if d is None else smin(d, f, k)
    return d


def tube(pts, radii, n=6, flat=1.0, cap=True):
    """Polyline tube. Returns V, F, N and the arc-length fraction of each vertex."""
    p = np.array(pts, float); r = np.broadcast_to(np.array(radii, float), (len(p),)); tg = np.gradient(p, axis=0); tg /= np.maximum(np.linalg.norm(tg, axis=1, keepdims=True), 1e-12)
    a = np.cross(tg[0], np.eye(3)[np.argmin(np.abs(tg[0]))]); a /= np.linalg.norm(a); V, N, T = [], [], []; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; L /= max(L[-1], 1e-9)
    for i in range(len(p)):
        a = a - (a @ tg[i]) * tg[i]; a /= np.linalg.norm(a); b = np.cross(tg[i], a)               # carry the frame along, no twist
        for j in range(n):
            an = 2 * np.pi * j / n; V.append(p[i] + r[i] * (np.cos(an) * a + flat * np.sin(an) * b)); N.append(np.cos(an) * a + np.sin(an) * b); T.append(L[i])
    F = []
    for i in range(len(p) - 1):
        for j in range(n):
            a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n; F += [(a, b, c), (b, d, c)]
    if cap:
        for i, s in ((0, -1), (len(p) - 1, 1)):
            k = len(V); V.append(p[i]); N.append(s * tg[i]); T.append(L[i])
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n; F.append((k, a, b) if s < 0 else (k, b, a))
    V, F, N = np.array(V), np.array(F), np.array(N); m = trimesh.Trimesh(V, F, process=False)
    if m.volume < 0: F = F[:, ::-1]
    return V, F, N, np.array(T)


# ---------------------------------------------------------------- white shark
MF, MC = 0.0655, 0.0975                                            # front of the mouth, corner of the mouth
JOINT, HYO_TOP = (0.1240, 0.0480, -0.0215), (0.1070, 0.0300, 0.0045)
LIG_SKULL, LIG_JAW, OCCIPUT = (0.0520, 0.0, -0.0085), (0.0590, 0.0, -0.0170), (0.1285, 0.0, 0.0085)
EYE, EYE_R = (0.0500, 0.0100), 0.0086                                # s, z; radius of the cap that carries the eye and the skin around it
GILLS = [(0.2060, 0.0375), (0.2265, 0.0420), (0.2450, 0.0445), (0.2590, 0.0450), (0.2700, 0.0445)]     # s, top
GILL_LOW, GILL_BOW, GILL_SWEEP = (-0.0570, -0.0555, -0.0530, -0.0465, -0.0405), (0.0040, 0.0046, 0.0050, 0.0052, 0.0050), (0.0125, 0.0110, 0.0095, 0.0085, 0.0075)      # bottom, how far each bows back, and how far its lower end sweeps forward under the throat


def gill(i, z):
    """Station of slit i at height z, and how far up the slit that is (0 bottom, 1 top). src/skin.js draws the opening itself along the same curve."""
    t = (z - GILL_LOW[i]) / (GILLS[i][1] - GILL_LOW[i]); c = np.clip(t, 0, 1)
    return GILLS[i][0] + GILL_BOW[i] * 4 * c * (1 - c) - GILL_SWEEP[i] * (1 - c) ** 2.2 - 0.0025 * c * c, t


def zocc(s):
    """Height of the mouth line: low at the front, rising toward the back and dropping again at the very corner."""
    t = np.clip((np.asarray(s, float) - MF) / (MC - MF), 0, 2.0)
    return -0.0290 + 0.0112 * np.where(t < 1, t ** 1.35, 1 + 0.35 * (1 - np.exp(-(t - 1) * 1.6))) - 0.0034 * smooth(0.62, 1.10, t)


jaw_w = lambda s: 0.0525 * np.sqrt(np.clip(1 - (np.clip((0.1255 - np.asarray(s, float)) / 0.0600, 0, 1)) ** 2.15, 0, 1))      # half-width of the lower jaw, seen from below
UP = [(0.0620, 0.0), (0.0632, 0.0100), (0.0672, 0.0190), (0.0740, 0.0272), (0.0845, 0.0355), (0.1020, 0.0435), (0.1240, 0.0480)]
LO = [(0.0685, 0.0), (0.0698, 0.0088), (0.0740, 0.0170), (0.0805, 0.0245), (0.0900, 0.0325), (0.1060, 0.0415), (0.1240, 0.0475)]


def body():
    return Body(
        a=[(0, 0.0004), (0.0007, 0.0040), (0.003, 0.0082), (0.010, 0.0150), (0.020, 0.0212), (0.034, 0.0284), (0.050, 0.0354), (0.070, 0.0434), (0.095, 0.0526), (0.130, 0.0622), (0.170, 0.0705),
           (0.210, 0.0765), (0.255, 0.0810), (0.300, 0.0838), (0.350, 0.0845), (0.410, 0.0812), (0.470, 0.0735), (0.550, 0.0585), (0.620, 0.0440), (0.680, 0.0330), (0.730, 0.0262), (0.765, 0.0238), (0.795, 0.0262),
           (0.820, 0.0272), (0.844, 0.0206), (0.862, 0.0146), (0.879, 0.0086), (0.892, 0.0044), (0.902, 0.0020)],
        zt=[(0, -0.0016), (0.0007, 0.0012), (0.003, 0.0052), (0.010, 0.0110), (0.020, 0.0162), (0.034, 0.0222), (0.050, 0.0286), (0.070, 0.0360), (0.095, 0.0446), (0.130, 0.0535), (0.170, 0.0622),
            (0.210, 0.0690), (0.255, 0.0742), (0.300, 0.0782), (0.350, 0.0812), (0.410, 0.0806), (0.470, 0.0735), (0.550, 0.0572), (0.620, 0.0420), (0.680, 0.0302), (0.730, 0.0222), (0.770, 0.0172), (0.797, 0.0140), (0.820, 0.0148), (0.860, 0.0130), (0.902, 0.0085)],
        zb=[(0, -0.0024), (0.0007, -0.0056), (0.003, -0.0096), (0.010, -0.0146), (0.020, -0.0184), (0.034, -0.0222), (0.050, -0.0252), (0.066, -0.0272), (0.080, -0.0300), (0.095, -0.0400), (0.112, -0.0520), (0.130, -0.0583), (0.170, -0.0655),
            (0.210, -0.0712), (0.255, -0.0758), (0.300, -0.0796), (0.350, -0.0824), (0.410, -0.0812), (0.470, -0.0745), (0.550, -0.0575), (0.620, -0.0420), (0.680, -0.0295), (0.730, -0.0213), (0.770, -0.0163), (0.797, -0.0132), (0.820, -0.0142), (0.860, -0.0125), (0.902, -0.0085)],
        fw=[(0, 0.46), (0.05, 0.42), (0.10, 0.40), (0.16, 0.42), (0.30, 0.45), (0.60, 0.49), (0.902, 0.5)],
        pt=[(0, 2.05), (0.05, 2.0), (0.12, 2.05), (0.25, 2.0), (0.36, 1.88), (0.5, 1.92), (0.70, 1.95), (0.78, 1.55), (0.83, 1.30), (0.902, 1.35)],
        pb=[(0, 2.2), (0.03, 2.7), (0.06, 3.0), (0.09, 2.6), (0.13, 2.35), (0.22, 2.30), (0.36, 2.25), (0.6, 2.1), (0.70, 1.95), (0.78, 1.55), (0.83, 1.30), (0.902, 1.35)], s_end=0.902)


def fins(B):
    nick = lambda pts, u: pts
    dorsal = [(-0.010, -0.020), (0.000, 0.000), (0.019, 0.027), (0.040, 0.055), (0.060, 0.0785), (0.076, 0.0925), (0.0855, 0.0965), (0.0890, 0.0930), (0.0868, 0.082),
              (0.0850, 0.0660), (0.0862, 0.0625), (0.0848, 0.0500), (0.0868, 0.0350), (0.0885, 0.0320), (0.0915, 0.0190), (0.0995, 0.0075), (0.1140, 0.0010), (0.1130, -0.0060), (0.100, -0.020)]
    pect = [(-0.008, -0.030), (0.000, 0.000), (0.0130, 0.0300), (0.0300, 0.0640), (0.0510, 0.0990), (0.0760, 0.1340), (0.0970, 0.1580), (0.1080, 0.1665), (0.1145, 0.1640), (0.1140, 0.1530),
            (0.1070, 0.1290), (0.1055, 0.1250), (0.0985, 0.0980), (0.0915, 0.0690), (0.0880, 0.0450), (0.0905, 0.0270), (0.1015, 0.0110), (0.1010, 0.0030), (0.090, -0.012), (0.080, -0.030)]
    pelv = [(-0.004, -0.016), (0, 0), (0.0120, 0.0170), (0.0270, 0.0320), (0.0370, 0.0390), (0.0425, 0.0375), (0.0420, 0.0260), (0.0450, 0.0130), (0.0560, 0.0030), (0.0550, -0.004), (0.045, -0.016)]
    small = [(-0.003, -0.010), (0, 0), (0.0065, 0.0095), (0.0125, 0.0150), (0.0170, 0.0150), (0.0178, 0.0085), (0.0265, 0.0015), (0.0260, -0.003), (0.020, -0.010)]
    caudal = [(-0.040, 0.0100), (-0.010, 0.0125), (0.0060, 0.0170), (0.0230, 0.0300), (0.0460, 0.0540), (0.0750, 0.0840), (0.1100, 0.1150), (0.1480, 0.1380), (0.1800, 0.1500), (0.1960, 0.1535), (0.2010, 0.1500),
              (0.1960, 0.1390), (0.1850, 0.1285), (0.1860, 0.1215), (0.1720, 0.1010), (0.1520, 0.0750), (0.1320, 0.0480), (0.1170, 0.0240), (0.1095, 0.0030), (0.1105, -0.0170), (0.1180, -0.0410), (0.1300, -0.0690), (0.1420, -0.0970), (0.1480, -0.1160), (0.1450, -0.1215),
              (0.1330, -0.1190), (0.1080, -0.1030), (0.0790, -0.0775), (0.0500, -0.0500), (0.0250, -0.0275), (0.0060, -0.0160), (-0.010, -0.0120), (-0.040, -0.0095)]                 # area set so span squared over area is close to the measured 3.33
    dp, dv = np.radians(17), np.radians(50)
    return dict(
        dorsal=Fin((0.356, 0, float(B.zt(0.362)) - 0.0050), (1, 0, -0.10), (0.02, 0, 1), dorsal, 0.0062, 0.016, 0.0075),
        pectoral=Fin((0.2600, 0.0660, -0.0470), (1, 0, 0.055), (0, np.cos(dp), -np.sin(dp)), pect, 0.0082, 0.017, 0.0095, cup=0.55),
        pelvic=Fin((0.5450, 0.0260, float(B.zb(0.56)) + 0.012), (1, 0, 0.18), (0, np.cos(dv), -np.sin(dv)), pelv, 0.0036, 0.009, 0.0055),
        dorsal2=Fin((0.683, 0, float(B.zt(0.69)) - 0.0018), (1, 0, -0.17), (0.17, 0, 1), small, 0.0022, 0.005, 0.0032),
        anal=Fin((0.708, 0, float(B.zb(0.715)) + 0.0018), (1, 0, 0.17), (0.17, 0, -1), small, 0.0022, 0.005, 0.0032),
        caudal=Fin((0.800, 0, 0), (1, 0, 0), (0, 0, 1), caudal, 0.0058, 0.020, 0.0060))


def bones(X, Y, Z):
    """Head cartilages in place under the skin. Lamnid layout from published descriptions, not from a scan."""
    Y = np.abs(Y)
    cr = ellipsoid(X, Y, Z, (0.0930, 0, 0.0115), (0.0345, 0.0200, 0.0125))
    cr = smin(cr, ellipsoid(X, Y, Z, (0.1085, 0.0185, 0.0110), (0.0165, 0.0125, 0.0115)), 0.004)      # ear capsule
    cr = smin(cr, ellipsoid(X, Y, Z, (0.0560, 0, 0.0055), (0.0160, 0.0140, 0.0095)), 0.005)
    cr = smin(cr, ellipsoid(X, Y, Z, (0.0370, 0.0150, -0.0030), (0.0095, 0.0085, 0.0075)), 0.004)     # nose capsule
    cr = smin(cr, bar(X, Y, Z, (0.0440, 0.0170, 0.0125), (0.0720, 0.0265, 0.0190), 0.0026, 0.0032), 0.004)   # roof over the eye
    cr = smin(cr, bar(X, Y, Z, (0.0780, 0.0180, 0.0170), (0.0740, 0.0320, 0.0130), 0.0046, 0.0030), 0.004)   # behind the eye
    cr = np.maximum(cr, -(np.sqrt((X - 0.0525) ** 2 + (Y - 0.0300) ** 2 + (Z - 0.0090) ** 2) - 0.0110))      # eye socket
    cr = smin(cr, bar(X, Y, Z, (0.0400, 0, -0.0100), (0.0085, 0, -0.0040), 0.0032, 0.0020), 0.003)           # three-legged snout support
    cr = smin(cr, bar(X, Y, Z, (0.0360, 0.0110, 0.0060), (0.0085, 0.0012, -0.0020), 0.0027, 0.0018), 0.003)
    cr = smin(cr, bar(X, Y, Z, (0.1190, 0, 0.0085), (0.1290, 0, 0.0085), 0.0085, 0.0072), 0.004)
    rvU, rvL = [0.0055, 0.0056, 0.0056, 0.0056, 0.0056, 0.0062, 0.0075], [0.0048, 0.0050, 0.0056, 0.0062, 0.0070, 0.0070, 0.0060]
    up = chain(X, Y, Z, [(s, y, float(zocc(s)) + 0.0048 + r) for (s, y), r in zip(UP, rvU)], [0.0036] * 7, [r / 0.0036 for r in rvU])
    lo = chain(X, Y, Z, [(s, y, float(zocc(s)) - 0.0046 - r) for (s, y), r in zip(LO, rvL)], [0.0036] * 7, [r / 0.0036 for r in rvL])
    hy = bar(X, Y, Z, HYO_TOP, (0.1270, 0.0465, -0.0170), 0.0046, 0.0036)
    hd = smin(bar(X, Y, Z, (0.1260, 0.0420, -0.0290), (0.0980, 0.0110, -0.0400), 0.0033, 0.0030, 1.2), ellipsoid(X, Y, Z, (0.0910, 0, -0.0400), (0.0100, 0.0095, 0.0026)), 0.003)
    return dict(cranium=cr, upper=up, lower=lo, hyomandibula=hy, hyoid=hd)


BONE = dict(cranium=0, upper=1, lower=2, hyomandibula=3, hyoid=4, column=5, gill=6, girdle=7, ray=8)
UPPER_T = [0.96, 1.0, 0.66, 0.90, 0.95, 0.88, 0.78, 0.66, 0.54, 0.44, 0.35, 0.28, 0.22]     # 13 a side; the third is the small one
LOWER_T = [0.90, 1.0, 0.90, 0.84, 0.78, 0.70, 0.60, 0.50, 0.40, 0.32, 0.26, 0.20]
N_VERT = 177


def blade(base, tip, wdir, w, t, outward):
    """One tooth: a triangular blade, flat outside, swollen inside, edges very slightly hollow."""
    base, tip, wdir, outward = (np.array(v, float) for v in (base, tip, wdir, outward)); wdir /= np.linalg.norm(wdir); ax = tip - base
    V, N = [], []; rows = [(0.0, 1.0, 1.0), (0.22, 0.80, 0.95), (0.5, 0.50, 0.70), (0.78, 0.22, 0.38)]
    for h, ww, tt in rows:
        c = base + ax * h
        for side, th in ((-1, 0.0), (-0.45, 0.30), (0.0, 0.42), (0.45, 0.30), (1, 0.0), (0.45, -1.0), (0.0, -1.35), (-0.45, -1.0)):
            V.append(c + wdir * side * w / 2 * ww + outward * th * t * tt); N.append(wdir * side * 0.35 + outward * np.sign(th))
    V.append(tip); N.append(ax / np.linalg.norm(ax)); F = []; n = 8
    for i in range(3):
        for j in range(n): a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n; F += [(a, b, c), (b, d, c)]
    for j in range(n): F.append((3 * n + j, 3 * n + (j + 1) % n, 4 * n))
    V, F, N = np.array(V), np.array(F), np.array(N); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    cen = V.mean(0); fc = V[F].mean(1); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); flip = ((fc - cen) * fn).sum(1) < 0; F[flip] = F[flip][:, ::-1]
    return V, F, N


def teeth():
    out = []
    rt = np.random.default_rng(9)
    def row(poly, sizes, crown, wf, up, bone, back, lean, sunk=0.0, gap=1.05):
        p = np.array(poly); cum = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; pos = 0.0004
        for i, sz in enumerate(sizes):
            hgt, w = crown * sz, crown * sz * wf; c = pos + w * gap / 2.1; pos += w * gap
            if c > cum[-1] - 0.02: break
            k = min(np.searchsorted(cum, c) - 1, len(p) - 2); t = (c - cum[k]) / (cum[k + 1] - cum[k]); s, y = p[k] + t * (p[k + 1] - p[k]); tg = (p[k + 1] - p[k]) / np.linalg.norm(p[k + 1] - p[k]); nr = np.array([-tg[1], tg[0]])
            z = float(zocc(s)); sg = -1 if up else 1; rec = 0.10 * hgt * i / 6; hgt *= rt.uniform(0.92, 1.05); lean_ = lean + rt.normal(0, 0.05); rec += rt.normal(0, 0.05) * hgt      # crowns lean toward the corner, more so further back; no two stand quite alike
            for side in (1, -1):
                b = (s + nr[0] * -back, side * (y + nr[1] * -back), z - sg * (0.0044 + sunk))
                e = (s + nr[0] * (-back - lean_ * hgt) + rec * tg[0], side * (y + nr[1] * (-back - lean_ * hgt) + rec * tg[1]), z - sg * (0.0044 + sunk) + sg * hgt)
                V, F, N = blade(b, e, (tg[0], side * tg[1], 0), w, 0.0011 * max(sz, 0.45), (nr[0], side * nr[1], 0)); C = np.zeros((len(V), 4)); C[:, 0] = bone / 10; C[:, 1] = 1; C[:, 2] = np.clip((V[:, 2] - b[2]) * sg / hgt, 0, 1); C[:, 3] = 1; out.append((V, F, N, C))
    row(UP, UPPER_T, 0.0122, 0.90, True, 1, 0.0030, -0.02, 0.0052, 1.02); row(LO, LOWER_T, 0.0100, 0.66, False, 2, 0.0004, 0.05, 0.0, 1.06)      # root to tip, part of it hidden in the gum. For the crown alone Shimada 2019 gives 0.85% of her length (length in cm = 11.8 x crown in mm)
    row(UP, UPPER_T[:9], 0.0086, 0.92, True, 1, 0.0072, 1.35, 0.0088, 1.04); row(LO, LOWER_T[:9], 0.0080, 0.62, False, 2, 0.0040, 1.05, 0.0010, 1.10)           # the next row, waiting behind
    return out


def column(B):
    """Fixed-length vertebral column: hourglass centra from the skull into the upper tail lobe."""
    ss = np.linspace(0.129, 0.795, 400); path = [(float(x), float(B.zb(x) + 0.57 * (B.zt(x) - B.zb(x)))) for x in ss] + [(0.825, 0.0060), (0.855, 0.0230), (0.890, 0.0560), (0.925, 0.0900), (0.960, 0.1180), (0.985, 0.1350)]
    for i in range(0, 40): w = i / 40; path[i] = (path[i][0], 0.0085 * (1 - w) ** 2 + path[i][1] * (1 - (1 - w) ** 2))
    p = np.array(path); seg = np.linalg.norm(np.diff(p, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)]; L = cum[-1] / N_VERT; parts = []; ang = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    for k in range(N_VERT):
        c = (k + 0.5) * L; i = min(np.searchsorted(cum, c) - 1, len(p) - 2); t = (c - cum[i]) / seg[i]; ctr = p[i] + t * (p[i + 1] - p[i]); tg = (p[i + 1] - p[i]) / seg[i]; up = np.array([-tg[1], tg[0]]); s_ = ctr[0]
        r = 0.0070 * (0.82 + 0.18 * smooth(0.13, 0.30, s_)) * (1 - 0.80 * smooth(0.55, 0.985, s_)); V, N, F = [], [], []
        for ax, rr, nx in ((-0.43, 0.96, -0.6), (-0.30, 1.0, 0.5), (0.0, 0.66, 0.0), (0.30, 1.0, -0.5), (0.43, 0.96, 0.6)):
            for q in ang: d = ctr + tg * ax * L + up * np.sin(q) * r * rr; V.append((d[0], np.cos(q) * r * rr, d[1])); N.append((tg[0] * nx + up[0] * np.sin(q), np.cos(q), tg[1] * nx + up[1] * np.sin(q)))
        for j in range(4):
            for q in range(10): a, b, c_, d = j * 10 + q, j * 10 + (q + 1) % 10, (j + 1) * 10 + q, (j + 1) * 10 + (q + 1) % 10; F += [(a, b, c_), (b, d, c_)]
        for j, sg in ((0, -1), (4, 1)):
            o = len(V); V.append((ctr[0] + tg[0] * sg * 0.36 * L, 0, ctr[1] + tg[1] * sg * 0.36 * L)); N.append((tg[0] * sg, 0, tg[1] * sg)); F += [(o, j * 10 + q, j * 10 + (q + 1) % 10) for q in range(10)]
        V, F, N = np.array(V), np.array(F), np.array(N, float); cen = V.mean(0); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); flip = ((V[F].mean(1) - cen) * fn).sum(1) < 0; F[flip] = F[flip][:, ::-1]; N /= np.linalg.norm(N, axis=1, keepdims=True)
        C = np.zeros((len(V), 4)); C[:, 0] = BONE['column'] / 10; C[:, 2] = 1; C[:, 3] = 1; parts.append((V, F, N, C))
        h = (1.75 if s_ < 0.8 else 2.3) * r                                                   # neural arch over the cord, haemal arch below in the tail
        for sg in ((1, -1) if s_ > 0.56 else (1,)):
            hh = h * (1.0 if sg > 0 else 0.8 + 0.8 * smooth(0.80, 0.90, s_)); a0 = ctr + up * sg * r * 0.8; a1 = ctr + up * sg * (r * 0.8 + hh * 0.55) + tg * 0.25 * L; a2 = ctr + up * sg * (r * 0.8 + hh) + tg * 0.7 * L
            Vt, Ft, Nt, _ = tube([(a0[0], 0, a0[1]), (a1[0], 0, a1[1]), (a2[0], 0, a2[1])], [r * 0.34, r * 0.26, r * 0.10], 4); Ct = np.zeros((len(Vt), 4)); Ct[:, 0] = BONE['column'] / 10; Ct[:, 2] = 0.9; Ct[:, 3] = 1; parts.append((Vt, Ft, Nt, Ct))
    return parts, float(cum[-1]), p


def rods(B, FN):
    """Gill arches, girdles and fin rays: bent rods. Schematic in number, placed on the sculpt."""
    parts = []
    def add(pts, rad, bone, n=6, both=True):
        for side in ((1, -1) if both else (1,)):
            V, F, N, T = tube([(a, side * b, c) for a, b, c in pts], rad, n); C = np.zeros((len(V), 4)); C[:, 0] = bone / 10; C[:, 2] = 1; C[:, 3] = 1; parts.append((V, F, N, C))
    for i in range(5):                                             # five gill arches, folded forward like a half-open fan
        s = 0.150 + 0.0215 * i; w = float(B.a(s + 0.02)) * 0.70; lo_, hi_ = float(B.zb(s)) * 0.60, float(B.zt(s)) * 0.30; t = np.linspace(0, np.pi, 11)
        add([(s + 0.022 * np.sin(a) ** 1.5, 0.007 + w * np.sin(a) ** 0.8, lo_ + (hi_ - lo_) * (1 - np.cos(a)) / 2) for a in t], np.interp(t, [0, np.pi / 2, np.pi], [0.0026, 0.0031, 0.0018]), BONE['gill'])
    t = np.linspace(0, 1, 13)                                       # shoulder girdle: one U-shaped bar
    add([(0.272 + 0.020 * u + 0.012 * u * u, float(B.a(0.285)) * 0.90 * np.sin(u * 1.75) ** 0.85 * (1 - 0.10 * u), -0.066 + 0.088 * u ** 1.15) for u in t], np.interp(t, [0, 0.35, 0.55, 1], [0.0050, 0.0062, 0.0055, 0.0020]), BONE['girdle'], 8)
    add([(0.556, y, float(B.zb(0.556)) + 0.0085 + 3.5 * y * y) for y in np.linspace(-0.030, 0.030, 9)], 0.0026, BONE['girdle'], both=False)
    def fan(fn, n, u0, u1, v0, reach, rad, both, bone=BONE['ray'], bend=0.0):
        poly = fn.poly; sd, a0, b0, res = fn.sd
        ins = lambda u, v: ndi.map_coordinates(sd, [[(v - b0) / res], [(u - a0) / res]], order=1, mode='nearest')[0]
        for i in range(n):
            f = i / (n - 1); u = u0 + (u1 - u0) * f; du, dv = bend
            d = np.array([du[0] + (du[1] - du[0]) * f, dv]); d /= np.linalg.norm(d); L = 0.0
            while L < 0.4 and ins(u + d[0] * (L + 0.002), v0 + d[1] * (L + 0.002)) > 0.0030: L += 0.002
            L *= reach
            if L < 0.008: continue
            tt = np.linspace(0, 1, 6); add_pts = [fn.world(u + d[0] * L * q, v0 + d[1] * L * q) for q in tt]
            for side in ((1, -1) if both else (1,)):
                V, F, N, T = tube([(p[0], side * p[1], p[2]) for p in add_pts], rad * (1 - 0.65 * tt), 5); C = np.zeros((len(V), 4)); C[:, 0] = bone / 10; C[:, 2] = 1; C[:, 3] = 1; parts.append((V, F, N, C))
    fan(FN['dorsal'], 26, 0.006, 0.098, 0.000, 0.92, 0.0013, False, bend=((0.95, 0.10), 1.0))
    fan(FN['pectoral'], 25, 0.006, 0.080, 0.012, 0.93, 0.0016, True, bend=((0.62, 0.42), 1.0))
    fan(FN['pelvic'], 16, 0.004, 0.044, 0.002, 0.85, 0.0009, True, bend=((0.85, 0.35), 1.0))
    c = FN['caudal']
    for lobe in (1, -1):                                            # stiff rays filling both tail lobes
        for i in range(34):
            f = i / 33; a = (0.004 + 0.140 * f, 0.004 + 0.112 * f ** 1.12) if lobe > 0 else (0.006 + 0.088 * f, -0.003 - 0.076 * f ** 1.1); d = np.array([0.80 - 0.28 * f, lobe * (0.62 + 0.15 * f)]); d /= np.linalg.norm(d); sd, a0, b0, res = c.sd; L = 0.0
            ins = lambda u, v: ndi.map_coordinates(sd, [[(v - b0) / res], [(u - a0) / res]], order=1, mode='nearest')[0]
            while L < 0.2 and ins(a[0] + d[0] * (L + 0.002), a[1] + d[1] * (L + 0.002)) > 0.0022: L += 0.002
            if L < 0.008: continue
            tt = np.linspace(0, 1, 5); V, F, N, T = tube([c.world(a[0] + d[0] * L * q, a[1] + d[1] * L * q) for q in tt], 0.0011 * (1 - 0.6 * tt), 5); C = np.zeros((len(V), 4)); C[:, 0] = BONE['ray'] / 10; C[:, 2] = 1; C[:, 3] = 1; parts.append((V, F, N, C))
    return parts


def nerves(B, spine):
    """Brain, cord and the main nerves. Colour: r = channel / 16, g = position along the fibre, b = side, a = 1 for brain tissue.
    Channels: 0 smell, 1 eyes, 2 electric sense, 3 forebrain, 4 midbrain, 5 cerebellum, 6 hindbrain, 7 spinal cord, 8 motor roots, 9 lateral line, 10 jaw nerve."""
    parts = []; col = lambda n, ch, t, side, br: np.stack([np.full(n, ch / 16), t, np.full(n, side), np.full(n, br)], 1)
    g = Grid((0.030, 0.140), 0.026, (-0.016, 0.026), h=0.0005); X, Y, Z = [v.astype(np.float64) for v in g.all()]
    lobes = {0: smin(ellipsoid(X, Y, Z, (0.0385, 0.0135, -0.0015), (0.0050, 0.0040, 0.0032)), bar(X, Y, Z, (0.0410, 0.0125, -0.0010), (0.0660, 0.0045, 0.0050), 0.0014, 0.0016), 0.002),
             3: smin(ellipsoid(X, Y, Z, (0.0705, 0.0036, 0.0062), (0.0066, 0.0046, 0.0040)), ellipsoid(X, Y, Z, (0.0770, 0, 0.0050), (0.0050, 0.0032, 0.0032)), 0.002),
             4: ellipsoid(X, Y, Z, (0.0835, 0.0034, 0.0082), (0.0046, 0.0037, 0.0036)),
             5: smin(ellipsoid(X, Y, Z, (0.0868, 0, 0.0122), (0.0088, 0.0046, 0.0040)), ellipsoid(X, Y, Z, (0.0955, 0.0055, 0.0085), (0.0050, 0.0036, 0.0030)), 0.002) + 0.00028 * np.sin(X * 2600) * (Z > 0.0105),
             6: bar(X, Y, Z, (0.0850, 0, 0.0050), (0.1290, 0, 0.0088), 0.0044, 0.0024, 0.85)}
    allb = None
    for f in lobes.values(): allb = f if allb is None else smin(allb, f, 0.0012)
    g.D[:] = allb.astype(np.float32); P, F, N, occ, _ = mesh_from(g, 26000, ao=False)
    keys = list(lobes); PX, PY, PZ = P[:, 0], np.abs(P[:, 1]), P[:, 2]
    val = np.stack([smin(ellipsoid(PX, PY, PZ, (0.0385, 0.0135, -0.0015), (0.0050, 0.0040, 0.0032)), bar(PX, PY, PZ, (0.0410, 0.0125, -0.0010), (0.0660, 0.0045, 0.0050), 0.0014, 0.0016), 0.002),
                    smin(ellipsoid(PX, PY, PZ, (0.0705, 0.0036, 0.0062), (0.0066, 0.0046, 0.0040)), ellipsoid(PX, PY, PZ, (0.0770, 0, 0.0050), (0.0050, 0.0032, 0.0032)), 0.002),
                    ellipsoid(PX, PY, PZ, (0.0835, 0.0034, 0.0082), (0.0046, 0.0037, 0.0036)),
                    smin(ellipsoid(PX, PY, PZ, (0.0868, 0, 0.0122), (0.0088, 0.0046, 0.0040)), ellipsoid(PX, PY, PZ, (0.0955, 0.0055, 0.0085), (0.0050, 0.0036, 0.0030)), 0.002),
                    bar(PX, PY, PZ, (0.0850, 0, 0.0050), (0.1290, 0, 0.0088), 0.0044, 0.0024, 0.85)], 1).argmin(1)
    C = np.zeros((len(P), 4)); C[:, 0] = np.array(keys)[val] / 16; C[:, 1] = 0; C[:, 2] = (P[:, 1] > 0) * 1.0; C[:, 3] = 1; parts.append((P, F, N, C))
    def wire(pts, r, ch, side, n=5, t=(0, 1)):
        V, F, N, T = tube(pts, r, n); parts.append((V, F, N, col(len(V), ch, t[0] + (t[1] - t[0]) * T, side, 0)))
    cum = np.r_[0, np.cumsum(np.linalg.norm(np.diff(spine, axis=0), axis=1))]; at = lambda s: np.array([s, np.interp(s, spine[:, 0], spine[:, 1])])
    top = lambda s: at(s)[1] + 0.0070 * (0.82 + 0.18 * float(smooth(0.13, 0.30, s))) * (1 - 0.80 * float(smooth(0.55, 0.985, s))) * 1.25
    cord = np.linspace(0.128, 0.93, 160); wire([(s, 0, top(s)) for s in cord], np.interp(cord, [0.128, 0.3, 0.93], [0.0022, 0.0019, 0.0005]), 7, 0.5, 6)
    for side in (1, -1):
        sd = (side + 1) / 2; Q = lambda pts: [(a, side * b, c) for a, b, c in pts]
        wire(Q([(0.0800, 0.002, 0.0045), (0.0720, 0.010, 0.0060), (0.0620, 0.0190, 0.0085), (0.0525, 0.0262, 0.0098)]), 0.0011, 1, sd)
        wire(Q([(0.0960, 0.006, 0.0050), (0.0860, 0.0190, -0.0050), (0.0800, 0.0280, -0.0140), (0.0900, 0.0350, -0.0290)]), 0.0010, 10, sd)
        rng = np.random.default_rng(5)
        for k in range(22):                                         # fibres from the electric-sense pores, gathered into one trunk
            s = 0.008 + 0.040 * rng.random(); th = rng.uniform(0.6, 2.7); y, z = B.at(s, th); y, z = 0.93 * float(y), 0.93 * float(z); m = 0.5 + 0.3 * rng.random()
            wire(Q([(s, y, z), (s + (0.055 - s) * m, y * 0.75 + 0.004, z * 0.6 - 0.001), (0.0700, 0.0130, 0.0010), (0.0935, 0.0060, 0.0070)]), 0.00045, 2, sd, 4, (1, 0))
        ll = np.linspace(0.115, 0.80, 90); wire(Q([(0.1010, 0.005, 0.0080)] + [(s, float(B.a(s)) * 0.985 if s > 0.17 else float(B.a(s)) * (0.25 + 0.735 * float(smooth(0.11, 0.17, s))), float(B.zb(s) + 0.56 * (B.zt(s) - B.zb(s)))) for s in ll]), 0.0008, 9, sd, 4)
        for i, s in enumerate(np.linspace(0.165, 0.795, 58)):        # motor roots, one pair in three
            z0 = top(s); out = 0.80 * float(B.a(s + 0.010)); zt, zb = float(B.zt(s)), float(B.zb(s))
            wire(Q([(s, 0.0008, z0), (s + 0.004, 0.30 * out, z0 * 0.55 + 0.45 * at(s)[1]), (s + 0.011, 0.80 * out, at(s)[1] + 0.10 * zb), (s + 0.018, out * 0.93, 0.62 * zb)]), 0.00055, 8, sd, 4)
            wire(Q([(s + 0.003, 0.22 * out, z0 * 0.75 + 0.25 * at(s)[1]), (s + 0.010, 0.55 * out, 0.52 * zt), (s + 0.018, 0.60 * out, 0.74 * zt)]), 0.00045, 8, sd, 4, (0.3, 1))
    return parts


def muscle(B):
    """The body wall as one clean loft just under the skin. Colour: r = s, g = angle / pi (0 back, 1 belly), b = side, a = 1; the shader draws the folded blocks."""
    ss = np.r_[np.linspace(0.118, 0.16, 14, endpoint=False), np.linspace(0.16, 0.80, 200, endpoint=False), np.linspace(0.80, 0.868, 16)]; n = 128; V, N, C = [], [], []
    th = np.linspace(0, 2 * np.pi, n, endpoint=False); inset = 0.0034
    for s in ss:
        a, zt, zb, zw, pt, pb = B.sec(s); y, z = B.at(s, np.minimum(th, 2 * np.pi - th)); y = y * np.where(th > np.pi, -1, 1); k = max(0.3, 1 - inset / min(a, (zt - zb) / 2)); k *= 0.55 + 0.45 * float(smooth(0.116, 0.150, s))
        V.append(np.stack([np.full(n, s), y * k, zw + (z - zw) * k], 1)); C.append(np.stack([np.full(n, s), np.minimum(th, 2 * np.pi - th) / np.pi, (th < np.pi) * 1.0, np.ones(n)], 1))
    V = np.concatenate(V); C = np.concatenate(C); F = []
    for i in range(len(ss) - 1):
        a = i * n + np.arange(n); b = i * n + (np.arange(n) + 1) % n; F += [np.stack([a, b, a + n], 1), np.stack([b, b + n, a + n], 1)]
    for i in (0, len(ss) - 1):
        k = len(V); V = np.concatenate([V, V[i * n:(i + 1) * n].mean(0)[None]]); C = np.concatenate([C, [[ss[i], 0.5, 0.5, 1]]]); a = i * n + np.arange(n); F.append(np.stack([np.full(n, k), a, i * n + (np.arange(n) + 1) % n], 1)[:, ::(1 if i else -1)])
    F = np.concatenate(F); m = trimesh.Trimesh(V, F, process=False)
    if m.volume < 0: F = F[:, ::-1]; m = trimesh.Trimesh(V, F, process=False)
    parts = [(V, F, np.array(m.vertex_normals), C)]
    for side in (1, -1):                                            # jaw closer: the bulge in the cheek
        e = trimesh.creation.icosphere(subdivisions=3); q = e.vertices * np.array([0.0215, 0.0135, 0.0190]); q = q * (1 + 0.10 * np.sin(e.vertices[:, [2]] * 26)); c = np.array([0.1085, side * 0.0415, -0.0170])
        C2 = np.zeros((len(q), 4)); C2[:, 0] = 1.0; C2[:, 1] = (e.vertices[:, 2] + 1) / 2; C2[:, 2] = (side + 1) / 2; C2[:, 3] = 0.5; parts.append((q + c, np.array(e.faces), np.array(e.vertices), C2))
    return parts


def outer(g, s_, z_):
    """Half-width of the skin at station s, height z: the outermost crossing of zero, between grid lines too."""
    i, k = (s_ - g.xs[0]) / g.h, (z_ - g.zs[0]) / g.h; i0, k0 = int(i), int(k); fi, fk = i - i0, k - k0
    c = (g.D[i0, :, k0] * (1 - fi) + g.D[i0 + 1, :, k0] * fi) * (1 - fk) + (g.D[i0, :, k0 + 1] * (1 - fi) + g.D[i0 + 1, :, k0 + 1] * fi) * fk; j = np.nonzero(c < 0)[0]
    if not len(j): return 0.0
    j = j[-1]; return float(g.ys[j] + g.h * c[j] / (c[j] - c[j + 1]))


def thin(P, F, N, B, FN):
    """The grid cannot hold an edge thinner than itself, so the fins come out with fat rims. Pinch them toward their own middle plane.
    Also says, for every vertex, how far it is from the outline (0 at the rim, 1 from two hundredths of a body length in, and 1 on the body) and whether that rim trails."""
    P = P.copy(); s, ay, z = P[:, 0].copy(), np.abs(P[:, 1]), P[:, 2].copy(); sg = np.where(P[:, 1] < 0, -1.0, 1.0); edge, trail = np.ones(len(P)), np.zeros(len(P)); touched = np.zeros(len(P), bool)
    a, zt, zb, zw, pt, pb = B.sec(np.clip(s, 0, B.s_end)); up = z >= zw; nz = np.where(up, (z - zw) / np.maximum(zt - zw, 1e-5), (zw - z) / np.maximum(zw - zb, 1e-5)); p_ = np.where(up, pt, pb)
    off = ((np.abs(ay / a) ** p_ + np.maximum(nz, 0) ** p_) ** (1 / p_) - 1) * np.minimum(a, 0.5 * (zt - zb)); off = np.where(s > B.s_end - 0.012, np.maximum(off, 0.004 + (s - B.s_end) * 0.3), off)      # height above the bare body
    for name, f in FN.items():
        u, v, w = f.uvw(s, ay, z); sd, u0, v0, res = f.sd; smp = lambda a_, b_: ndi.map_coordinates(sd, [(b_ - v0) / res, (a_ - u0) / res], order=1, mode='nearest'); din = smp(u, v); poly = f.poly
        on = (din > -0.004) & (np.abs(w) < 0.022) & (off > 0.0004) & (u > poly[:, 0].min() - 0.004) & (u < poly[:, 0].max() + 0.004) & (v > -0.004) & (v < f.vmax + 0.004) & (s > 0.24)
        if name == 'caudal': on = (din > -0.004) & (np.abs(w) < 0.022) & (off > 0.0004) & (s > 0.80)
        k = smooth(0.0004, 0.0075, off) * on; eps, e2 = 1.15 * H, 0.00035; core = f.hm * (1 - 0.55 * np.clip(v / f.vmax, 0, 1)) * (1 - np.exp(-np.maximum(din, 0) / f.ell)); r = 1 + ((e2 + core) / (eps + core) - 1) * k
        d = (w * (r - 1))[:, None] * f.ew; d[:, 1] *= sg; P += d; h_ = 0.0015; back = -(smp(u + h_, v) - smp(u - h_, v)) / (2 * h_)
        ed = 1 - k * (1 - np.clip(din / 0.020, 0, 1)); tr = smooth(0.15, 0.60, back) * k; edge = np.where(on, np.minimum(edge, ed), edge); trail = np.where(on, np.maximum(trail, tr), trail); touched |= on & (k > 0.02)
    m = trimesh.Trimesh(P, F, process=False); vn = np.array(m.vertex_normals); vn *= np.sign((vn * N).sum(1).mean()); N = np.where(touched[:, None], vn, N); log('fins thinned', int(touched.sum()), 'vertices'); return P, N, edge, trail


def shark():
    B = body(); FN = fins(B)
    g = Grid((-0.010, 1.016), 0.262, (-0.150, 0.188)); B.field(g); log('body loft', g.D.shape)

    # the lower jaw: a shallow boat, narrower than the snout above it, running back into the throat
    sl, X, Y, Z = g.box((0.055, 0, -0.075), (0.190, 0.085, 0.004)); Xd = X.astype(np.float64)
    wj = np.maximum(np.where(Xd < 0.1255, jaw_w(Xd), 0.0525 + (B.a(Xd) - 0.0525) * smooth(0.120, 0.160, Xd) * 0.9), 1e-4); zm = zocc(Xd); keel = Pchip([0.05, 0.0655, 0.069, 0.076, 0.088, 0.104, 0.130, 0.19], [-0.034, -0.0345, -0.0382, -0.0432, -0.0484, -0.0532, -0.0583, -0.0680])(Xd)
    nz = np.maximum(zm - Z, 0) / np.maximum(zm - keel, 1e-4); jaw = ((np.abs(Y / wj) ** 2.5 + nz ** 2.2) ** (1 / 2.3) - 1) * np.minimum(wj, zm - keel); jaw = np.maximum(jaw, Z - zm); jaw = np.where(Xd < 0.0656, BIG, jaw).astype(np.float32)
    low = jaw + (0.022 * smooth(0.122, 0.186, Xd)).astype(np.float32)               # fades into the throat
    # upper head keeps a flat underside ahead of the corner; cheeks close the gap behind it
    lipline = np.where(Xd < MC + 0.006, zm + 0.0, -1.0); inside = np.clip((wj - np.abs(Y)) / 0.010, -1, 1)
    head = g.D[sl]; head = np.where((Xd < MC) & (np.abs(Y) < wj + 0.004), np.maximum(head, zm - Z), head)
    blend = smin(head, low, 0.0004 + 0.0120 * smooth(MC, MC + 0.022, Xd)); g.D[sl] = blend.astype(np.float32)
    # labial fold: a soft swelling along the upper lip, and the cheek muscle behind the corner
    sl, X, Y, Z = g.box((0.05, 0, -0.06), (0.16, 0.09, 0.03)); g.D[sl] = smin(g.D[sl], ellipsoid(X, Y, Z, (0.1130, 0.0440, -0.0150), (0.0270, 0.0150, 0.0210)).astype(np.float32), 0.012)
    for f in FN.values(): f.add(g)
    log('fins')

    # brow: a faint shelf over the eye so it sits in shade, and the shallow dish the eye lies in
    ey = float(B.side(EYE[0], EYE[1])); sl, X, Y, Z = g.box((0.026, 0.012, -0.010), (0.080, 0.06, 0.038))
    g.D[sl] -= (0.0009 * np.exp(-((X - 0.0515) / 0.0135) ** 2 - ((Z - EYE[1] - 0.0100) / 0.0048) ** 2)).astype(np.float32)
    g.D[sl] += (0.0009 * np.exp(-((X - EYE[0]) / 0.0092) ** 2 - ((Z - EYE[1]) / 0.0080) ** 2)).astype(np.float32)
    # nostrils: a dimple with a small flap in front of it. The slit in it is drawn in the shader
    sl, X, Y, Z = g.box((0.018, 0.005, -0.030), (0.048, 0.036, 0.004)); u, v = (X - 0.0335) + 0.25 * (Z + 0.0130), Z + 0.0130
    g.D[sl] += (0.0022 * np.exp(-(u / 0.0024) ** 2 - np.abs(v / 0.0058) ** 3) - 0.0009 * np.exp(-((u + 0.0046) / 0.0030) ** 2 - (v / 0.0056) ** 2)).astype(np.float32) * smooth(0.008, 0.013, Y)
    # gills: five flaps lying one over the next like slates. Each swells a little toward its free edge, and the skin behind starts a step lower
    sl, X, Y, Z = g.box((0.180, 0.012, -0.088), (0.310, 0.11, 0.075)); carve = np.zeros(np.broadcast_shapes(X.shape, Y.shape, Z.shape), np.float32)
    for i in range(5):
        sc, t = gill(i, Z); dx = X - sc; win = smooth(-0.04, 0.14, t) * smooth(1.05, 0.82, t)
        carve += (win * (0.0024 / (1 + np.exp(-np.clip(dx / 0.0007, -30, 30))) * np.exp(-np.maximum(dx, 0) / 0.0070) - 0.0017 * np.exp(-((dx + 0.0050) / 0.0042) ** 2))).astype(np.float32)
    g.D[sl] += carve * smooth(0.015, 0.035, Y)
    whole = g.D.copy()                                             # as she is with her mouth sewn shut: how deep a point lies in this tells lip from gum from throat

    # the mouth: a gap that follows the jaw outline, then the hollow behind the teeth
    sl, X, Y, Z = g.box((0.045, 0, -0.062), (0.165, 0.075, 0.012)); Xd, Yd, Zd = (v.astype(np.float64) for v in (X, Y, Z)); zo = zocc(Xd); bf = bones(Xd, Yd, Zd)
    wj = np.where(Xd < 0.1255, jaw_w(Xd), 0.0525); gap = 0.0025 * (1 - 0.55 * smooth(0.075, MC, Xd)); shut = smooth(MC - 0.002, MC + 0.004, Xd) * 0.03
    slit = np.abs(Zd - zo) - gap + shut + np.maximum(np.abs(Yd) - wj - 0.010, 0); slit = np.where(Xd < MF - 0.0060, BIG, slit); front = np.maximum(MF - 0.0035 - Xd, 0) * 1.2; g.D[sl] = np.maximum(g.D[sl], -(slit + front)).astype(np.float32)
    edge = wj - np.abs(Yd); roof = np.maximum(ellipsoid(Xd, Yd, Zd, (0.1080, 0, -0.0250), (0.0410, 0.0370, 0.0195)), np.maximum(zo - Zd - 0.001, 0.0095 - edge)); roof = np.maximum(roof, np.maximum(0.0034 - bf['upper'], 0.0036 - bf['cranium'])); roof = np.maximum(roof, 0.0036 - bf['hyomandibula'])
    floor = np.maximum(ellipsoid(Xd, Yd, Zd, (0.1080, 0, -0.0260), (0.0370, 0.0320, 0.0135)), np.maximum(Zd - zo - 0.001, 0.0100 - edge)); floor = np.maximum(floor, np.maximum(0.0034 - bf['lower'], 0.0040 - bf['hyoid']))
    hole = np.minimum(roof, floor); g.D[sl] = np.maximum(g.D[sl], -hole).astype(np.float32)
    log('head')

    # how much cartilage would break the skin (should be none)
    sl, X, Y, Z = g.box((0.0, 0, -0.065), (0.145, 0.07, 0.04)); b2 = bones(X.astype(np.float64), Y.astype(np.float64), Z.astype(np.float64)); print('cartilage outside skin, voxels:', {k: int(((v < 0) & (g.D[sl] > 0.0004)).sum()) for k, v in b2.items()})

    P, F, N, occ, vol = mesh_from(g, TRIS); P, N, edge, trail = thin(P, F, N, B, FN); s, y, z = P.T; ay = np.abs(y); zo = zocc(s); wj = np.where(s < 0.1255, jaw_w(s), 0.0525)
    # how the skin follows the jaws. The lips meet in a web of skin at the corner of the mouth, so near it they lag behind the jaw; deeper flesh goes with it all the way
    deep = -ndi.map_coordinates(whole, [(s - g.xs[0]) / g.h, ay / g.h, (z - g.zs[0]) / g.h], order=1, mode='nearest'); mouth = np.clip(deep / 0.014, 0, 1) * smooth(0.158, 0.150, s) * (s > MF - 0.0045) * 0.85
    below = z < zo; dz = zo - z; back = smooth(0.168, 0.112, s); c = smooth(MC + 0.005, MC - 0.026, s)
    wl = np.where(s < MC, below * (c + (1 - c) * smooth(0.0010, 0.0170, dz)), smooth(0.0010, 0.0170 + 0.9 * np.clip(s - MC, 0, 1), dz)) * back * (s > MF - 0.0035) * (1 - smooth(0.0015, 0.0060, ay - wj) * smooth(0.090, 0.079, s)) * smooth(0.024, 0.012, ay - wj)      # ahead of the cheeks, whatever lies outside the lower jaw is snout and stays put
    wu = np.where(below, 0, 1) * smooth(0.0145, 0.0050, bones(s, y, z)['upper']) * smooth(0.130, 0.094, s) * smooth(0.0160, 0.0070, z - zo) * (s > 0.054) * (0.46 + 0.54 * smooth(0.0004, 0.0024, deep))      # the lip slides back over the gums as the upper jaw swings out
    fin = s > 0.200; C = np.stack([np.where(fin, trail, wl), mouth, occ, np.where(fin, edge, wu)], 1); parts = [(P, F, N, C)]      # r, a: jaw weights on the head; behind the gills, trailing edge and distance from a fin's outline
    # the eyes: caps lying on the skin, a little proud of it. r, a: place across the cap
    skin_y = lambda s_, z_: np.array([outer(g, a_, b_) for a_, b_ in zip(np.ravel(s_), np.ravel(z_))]).reshape(np.shape(s_)); e_ = 0.002
    ns = np.array([-(skin_y([EYE[0] + e_], [EYE[1]]) - skin_y([EYE[0] - e_], [EYE[1]]))[0] / (2 * e_), 1.0, -(skin_y([EYE[0]], [EYE[1] + e_]) - skin_y([EYE[0]], [EYE[1] - e_]))[0] / (2 * e_)]); ns /= np.linalg.norm(ns)
    e1 = np.array([1.0, 0, 0]) - ns[0] * ns; e1 /= np.linalg.norm(e1); e2 = np.cross(ns, e1); e2 *= np.sign(e2[2]); nr, na = 13, 56; an = np.arange(na) * 2 * np.pi / na
    U = np.concatenate([[[0, 0]]] + [np.stack([np.cos(an), np.sin(an)], 1) * (i / nr) for i in range(1, nr + 1)]); Q = U[:, :1] * EYE_R * e1 + U[:, 1:] * EYE_R * e2 + np.array([EYE[0], 0, EYE[1]]); Q[:, 1] = skin_y(Q[:, 0], Q[:, 2]); r2 = (U ** 2).sum(1); V0 = Q + ns * ((0.0015 * np.clip(1 - r2, 0, 1) ** 1.5 - 0.00025)[:, None]); N0 = np.stack([-(skin_y(Q[:, 0] + e_, Q[:, 2]) - skin_y(Q[:, 0] - e_, Q[:, 2])) / (2 * e_), np.ones(len(Q)), -(skin_y(Q[:, 0], Q[:, 2] + e_) - skin_y(Q[:, 0], Q[:, 2] - e_)) / (2 * e_)], 1); N0 /= np.linalg.norm(N0, axis=1, keepdims=True)
    T = np.array([(0, 1 + j, 1 + (j + 1) % na) for j in range(na)] + [t for i in range(nr - 1) for j in range(na) for t in ((1 + i * na + j, 1 + (i + 1) * na + j, 1 + i * na + (j + 1) % na), (1 + i * na + (j + 1) % na, 1 + (i + 1) * na + j, 1 + (i + 1) * na + (j + 1) % na))])
    if (np.cross(V0[T[0, 1]] - V0[T[0, 0]], V0[T[0, 2]] - V0[T[0, 0]]) @ ns) < 0: T = T[:, ::-1]
    for side in (1, -1): m_ = np.array([1, side, 1]); parts.append((V0 * m_, T if side > 0 else T[:, ::-1], N0 * m_, np.stack([0.5 + 0.5 * U[:, 0], np.ones(len(U)), np.ones(len(U)), 0.5 + 0.5 * U[:, 1]], 1)))
    er, ec = 0.0052, float(skin_y([EYE[0]], [EYE[1]])[0]) - 0.0036; print('eye faces', ns.round(3))
    write('shark', parts, 16)

    tt = teeth(); write('teeth', tt)
    hb = ((0.002, 0.146), 0.060, (-0.062, 0.034)); sk = []
    for name, tc in dict(cranium=20000, upper=6000, lower=6000, hyomandibula=1400, hyoid=2400).items():
        gs = Grid(*hb, h=0.0008); gs.D[:] = bones(*[v.astype(np.float64) for v in gs.all()])[name].astype(np.float32); p_, f_, n_, o_, _ = mesh_from(gs, tc); c = np.zeros((len(p_), 4)); c[:, 0] = BONE[name] / 10; c[:, 2] = o_; c[:, 3] = 1; sk.append((p_, f_, n_, c))
    cp, col_len, spine = column(B); write('skeleton', sk + cp + rods(B, FN)); write('nerves', nerves(B, spine)); write('muscle', muscle(B))

    # numbers the physics needs, read off the sculpt
    st = np.linspace(0, 1, 101); inb = st <= 0.905; a_ = np.where(inb, B.a(np.clip(st, 0, 0.905)), 0.003); d_ = np.where(inb, B.zt(np.clip(st, 0, 0.905)) - B.zb(np.clip(st, 0, 0.905)), 0)
    area = np.array([(g.D[min(np.searchsorted(g.xs, x), len(g.xs) - 1)] < 0).sum() * 2 * g.h * g.h for x in st]); ix = np.clip(np.searchsorted(g.xs, st), 0, len(g.xs) - 1); solid = (g.D[ix, 0, :] < 0).sum(1) * g.h
    fa = {k: round(float(0.5 * abs(np.dot(f.poly[:, 0], np.roll(f.poly[:, 1], 1)) - np.dot(f.poly[:, 1], np.roll(f.poly[:, 0], 1)))), 6) for k, f in FN.items()}
    sl3, X3, Y3, Z3 = g.box((0.080, 0.0, -0.046), (0.140, 0.075, 0.006)); b3 = bones(X3.astype(np.float64), Y3.astype(np.float64), Z3.astype(np.float64)); c3 = np.minimum.reduce(list(b3.values())); zone = (ellipsoid(X3, Y3, Z3, (0.1080, 0.0440, -0.0170), (0.0290, 0.0200, 0.0250)) < 0) & (g.D[sl3] < -0.002) & (c3 > 0.0008); xm = np.broadcast_to(X3, zone.shape)[zone & (np.broadcast_to(Z3, zone.shape) > -0.021) & (np.broadcast_to(Z3, zone.shape) < -0.018)]
    r5 = lambda v: [round(float(x), 5) for x in v]; xy = lambda p: [round(X0 - p[0], 5), round(p[2], 5)]
    return dict(volume=vol, eye=[EYE[0], round(ec, 5), EYE[1]], eyeR=er, width=2 * float(B.a(0.35)), depth=float(B.zt(0.36) - B.zb(0.36)), joint=xy(JOINT), hyoTop=xy(HYO_TOP), ligSkull=xy(LIG_SKULL), ligJaw=xy(LIG_JAW), occiput=xy(OCCIPUT), mouth=[MF, MC], vertebrae=N_VERT, columnLength=col_len,
                gills=[a for a, _ in GILLS], finArea=fa, profile=dict(s=r5(st), halfWidth=r5(a_), depth=r5(d_), area=[round(float(x), 7) for x in area], solid=r5(solid), top=r5(np.where(inb, B.zt(np.clip(st, 0, .905)), 0.01)), bottom=r5(np.where(inb, B.zb(np.clip(st, 0, .905)), -0.01))),
                adductor=dict(volume=float(zone.sum() * g.h ** 3), armIn=float(JOINT[0] - np.broadcast_to(X3, zone.shape)[zone].mean()), armFront=float(JOINT[0] - LO[0][0]), armBack=float(JOINT[0] - 0.0905), jawLength=float(JOINT[0] - LO[0][0])))


def seal():
    """A young Cape fur seal, about 1.5 m, in its own body lengths."""
    B = Body(
        a=[(0, 0), (0.006, 0.0130), (0.018, 0.0215), (0.036, 0.0280), (0.060, 0.0420), (0.085, 0.0500), (0.110, 0.0490), (0.150, 0.0520), (0.200, 0.0720), (0.270, 0.0980), (0.350, 0.1080), (0.430, 0.1040), (0.550, 0.0840), (0.680, 0.0560), (0.780, 0.0360), (0.840, 0.0260), (0.880, 0.018)],
        zt=[(0, 0.0060), (0.006, 0.0150), (0.018, 0.0205), (0.036, 0.0250), (0.050, 0.0360), (0.070, 0.0500), (0.095, 0.0560), (0.125, 0.0520), (0.160, 0.0540), (0.220, 0.0780), (0.300, 0.0960), (0.390, 0.0980), (0.500, 0.0820), (0.640, 0.0530), (0.760, 0.0320), (0.840, 0.0200), (0.880, 0.013)],
        zb=[(0, -0.0050), (0.006, -0.0130), (0.018, -0.0195), (0.036, -0.0240), (0.060, -0.0320), (0.090, -0.0420), (0.130, -0.0500), (0.200, -0.0780), (0.300, -0.1000), (0.390, -0.1000), (0.500, -0.0840), (0.640, -0.0540), (0.760, -0.0320), (0.840, -0.0200), (0.880, -0.013)],
        fw=[(0, 0.5), (0.05, 0.42), (0.1, 0.45), (0.3, 0.48), (0.88, 0.5)], pt=[(0, 2.1), (0.88, 2.0)], pb=[(0, 2.2), (0.88, 2.0)], s_end=0.88)
    g = Grid((-0.012, 1.02), 0.36, (-0.24, 0.125), h=0.0021); B.field(g)
    fore = [(-0.020, -0.030), (0, 0), (0.024, 0.060), (0.060, 0.130), (0.110, 0.200), (0.150, 0.235), (0.166, 0.236), (0.160, 0.205), (0.138, 0.150), (0.118, 0.095), (0.110, 0.045), (0.120, 0.000), (0.110, -0.030)]
    da = np.radians(30); Fin((0.250, 0.075, -0.045), (1, 0, 0.04), (0, np.cos(da), -np.sin(da)), fore, 0.0065, 0.018, 0.014, cup=0.4).add(g)
    hind = [(-0.03, -0.014), (0.0, -0.018), (0.050, -0.030), (0.100, -0.040), (0.140, -0.040), (0.150, -0.020), (0.142, 0.000), (0.150, 0.018), (0.140, 0.030), (0.090, 0.028), (0.040, 0.020), (0.0, 0.014), (-0.03, 0.012)]
    Fin((0.855, 0.020, 0.0), (1, 0.34, 0.02), (0, 0.45, 1), hind, 0.0050, 0.014, 0.010).add(g)
    ear = [(-0.002, -0.004), (0, 0), (0.008, 0.0065), (0.018, 0.0080), (0.021, 0.0040), (0.014, -0.001), (0.010, -0.004)]; Fin((0.098, 0.0475, 0.0170), (1, 0.18, -0.35), (0.1, 1, 0.2), ear, 0.0022, 0.004, 0.003).add(g)
    sl, X, Y, Z = g.box((0.02, 0.01, 0.0), (0.09, 0.06, 0.06)); ez, es = 0.0205, 0.0520; ey = float(B.side(es, ez)); g.D[sl] = np.maximum(g.D[sl], -(np.sqrt((X - es) ** 2 + (Y - ey + 0.0050) ** 2 + (Z - ez) ** 2) - 0.0078)).astype(np.float32)
    sl, X, Y, Z = g.box((-0.01, 0, -0.03), (0.075, 0.045, 0.02)); g.D[sl] += (0.0045 * np.exp(-((Z + 0.0085 + 0.10 * X) / 0.0014) ** 2) * smooth(0.070, 0.052, X)).astype(np.float32); g.D[sl] += (0.0050 * np.exp(-(((X - 0.004) / 0.004) ** 2 + ((Y - 0.0065) / 0.0032) ** 2 + ((Z - 0.006) / 0.0045) ** 2))).astype(np.float32)
    P, F, N, occ, vol = mesh_from(g, 26000); C = np.zeros((len(P), 4)); C[:, 2] = occ; parts = [(P, F, N, C)]
    for side in (1, -1):
        e = trimesh.creation.icosphere(subdivisions=2); c = np.zeros((len(e.vertices), 4)); c[:, 1] = 1; c[:, 2] = 1; parts.append((e.vertices * 0.0074 + np.array([es, side * (ey - 0.0050), ez]), np.array(e.faces), np.array(e.vertices), c))
    rng = np.random.default_rng(3)
    for side in (1, -1):
        for k in range(9):
            a = rng.uniform(-0.5, 0.35); p0 = np.array([0.016 + 0.004 * rng.random(), side * 0.0195, -0.001 + 0.010 * a]); d = np.array([0.45 + 0.3 * rng.random(), side * 1.0, -0.35 + 0.5 * a]); d /= np.linalg.norm(d); L = 0.055 + 0.03 * rng.random()
            V, Fq, Nq, T = tube([p0, p0 + d * L * 0.5 + np.array([0.004, 0, -0.002]), p0 + d * L + np.array([0.016, 0, -0.010])], [0.0006, 0.0005, 0.0002], 3); c = np.zeros((len(V), 4)); c[:, 1] = 0.5; c[:, 2] = 1; parts.append((V, Fq, Nq, c))
    write('seal', parts); return dict(volume=vol)


try: M = json.loads(open(f'{OUT}/models.js').read().split('export default ', 1)[1].rstrip().rstrip(';'))
except Exception: M = {}
if WHAT == 'teeth': write('teeth', teeth()); sys.exit()      # just these
if WHAT in ('shark', 'both'): M['shark'] = shark()
if WHAT in ('seal', 'both'): M['seal'] = seal()
open(f'{OUT}/models.js', 'w').write('// written by tools/sculpt.py\nexport default ' + json.dumps(M) + ';\n')
if 'shark' in M: print('volume TL^3', round(M['shark']['volume'], 5), 'mass at 4 m', round(M['shark']['volume'] * 64 * 1040), 'kg; fins', M['shark']['finArea'], 'adductor', M['shark']['adductor'])
