"""Sculpt the white shark and the seal as implicit surfaces, then mesh them.

Everything is in body lengths (nose tip at s = 0, tail tip at s = 1).
Width follows the drone morphometrics used by the physics (widest at 35% of
length, 0.187 TL across). Fin positions follow standard lamnid proportions.
Output: assets/shark.glb and assets/seal.glb, in the page's local frame
(x forward from the centre of mass, y up, z lateral), plus assets/models.json.

Vertex colour channels: r = lower-jaw weight, g = part (0 skin, 0.5 tooth,
1 eye), b = cavity shading (1 open, 0 deep crease).
"""
import json, sys, time
import numpy as np
import cv2
from scipy.interpolate import PchipInterpolator as Pchip
from scipy import ndimage as ndi
from skimage import measure
import pyfqmr, trimesh

OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'
H = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0015
X0 = 0.42
BIG = 1.0
t0 = time.time()
log = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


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
            out = (xs < x0) | (xs > self.s_end)
            d[out] = BIG
            g.D[i0:i0 + 32] = d

    def skin_low(self, s, y):
        a, zt, zb, zw, pt, pb = self.sec(s)
        return zw - (zw - zb) * np.clip(1 - np.clip(np.abs(y) / a, 0, 1) ** pb, 0, 1) ** (1 / pb)

    def skin_side(self, s, z):
        a, zt, zb, zw, pt, pb = self.sec(s)
        up = z >= zw
        n = np.where(up, (z - zw) / (zt - zw), (zw - z) / (zw - zb)); p = np.where(up, pt, pb)
        return a * np.clip(1 - np.clip(n, 0, 1) ** p, 0, 1) ** (1 / p)


def planform(poly, round_r=0.0025):
    # also used for the outline of the mouth seen from below
    """Signed inside-distance image for a fin outline given as (u, v) points."""
    poly = np.array(poly, np.float64); res = H / 2; pad = 0.02
    u0, v0 = poly.min(0) - pad
    n = np.ceil((poly.max(0) + pad - [u0, v0]) / res).astype(int)
    img = np.zeros((n[1], n[0]), np.uint8)
    cv2.fillPoly(img, [np.round((poly - [u0, v0]) / res).astype(np.int32)], 255)
    k = max(3, int(round_r / res) * 2 + 1)
    m = cv2.GaussianBlur(img, (k, k), 0) > 127
    sd = (ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m)) * res
    return sd.astype(np.float32), u0, v0, res


def add_fin(g, origin, eu, ev, poly, hm, ell, k, eps=None):
    eps = eps or 1.5 * H
    sd, u0, v0, res = planform(poly)
    origin, eu, ev = np.array(origin, float), np.array(eu, float), np.array(ev, float)
    eu /= np.linalg.norm(eu); ev /= np.linalg.norm(ev); ew = np.cross(eu, ev)
    poly = np.array(poly); T = hm + eps + 2 * k
    cs = [origin + u * eu + v * ev + w * ew for u in (poly[:, 0].min() - T, poly[:, 0].max() + T)
          for v in (poly[:, 1].min() - T, poly[:, 1].max() + T) for w in (-T, T)]
    sl, X, Y, Z = g.box(np.min(cs, 0), np.max(cs, 0))
    q = [X - origin[0], Y - origin[1], Z - origin[2]]
    u = sum(q[i] * eu[i] for i in range(3)); v = sum(q[i] * ev[i] for i in range(3)); w = sum(q[i] * ew[i] for i in range(3))
    din = ndi.map_coordinates(sd, [(v - v0) / res, (u - u0) / res], order=1, mode='nearest')
    F = np.where(din > 0, np.abs(w) - (eps + hm * (1 - np.exp(-np.maximum(din, 0) / ell))), np.hypot(w, din) - eps)
    g.D[sl] = smin(g.D[sl], F.astype(np.float32), k)


def sphere(g, c, r, cut=True, k=None):
    sl, X, Y, Z = g.box(np.array(c) - r - 4 * H, np.array(c) + r + 4 * H)
    d = np.sqrt((X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2) - r
    g.D[sl] = np.maximum(g.D[sl], -d) if cut else (smin(g.D[sl], d, k) if k else np.minimum(g.D[sl], d))


def mesh_from(g, target):
    D = np.concatenate([g.D[:, :0:-1, :], g.D], axis=1)           # mirror across the midline
    ny = len(g.ys)
    log('grid', D.shape, f'{D.size / 1e6:.0f}M voxels')
    v, f, _, _ = measure.marching_cubes(D, 0.0, step_size=1)
    log('surface', len(v), 'verts', len(f), 'tris')
    ms = pyfqmr.Simplify(); ms.setMesh(v.astype(np.float64), f.astype(np.int32))
    ms.simplify_mesh(target_count=target, aggressiveness=5, preserve_border=True, verbose=False)
    v, f, _ = ms.getMesh()
    log('simplified', len(v), 'verts', len(f), 'tris')
    samp = lambda p: ndi.map_coordinates(D, p.T, order=1, mode='nearest')
    grad = np.stack([samp(v + e) - samp(v - e) for e in np.eye(3)], 1)
    n = grad / np.maximum(np.linalg.norm(grad, axis=1, keepdims=True), 1e-9)
    cav = np.zeros(len(v))
    for dd in (4, 9, 18):                                          # voxels along the normal: open surface gives ~1
        cav += np.clip(samp(v + n * dd) * (1 / (dd * g.h)), 0, 1) / 3
    P = np.stack([g.xs[0] + v[:, 0] * g.h, (v[:, 1] - (ny - 1)) * g.h, g.zs[0] + v[:, 2] * g.h], 1)
    vol = trimesh.Trimesh(P, f, process=False).volume
    return P, f, n, cav, abs(vol)


def export(path, P, F, N, col):
    """(s, y, z) to the page frame (x forward, y up, z lateral)."""
    P3 = np.stack([X0 - P[:, 0], P[:, 2], P[:, 1]], 1); N3 = np.stack([-N[:, 0], N[:, 2], N[:, 1]], 1)
    m = trimesh.Trimesh(P3.astype(np.float32), F, vertex_normals=N3.astype(np.float32), process=False)
    m.visual = trimesh.visual.ColorVisuals(m, vertex_colors=np.clip(col * 255, 0, 255).astype(np.uint8))
    m.export(path); log('wrote', path, f'{len(P)} verts {len(F)} tris')


def tooth(base, tip, wdir, w, t):
    """A flat triangular blade: base centre, tip, width direction, width, thickness."""
    base, tip, wdir = map(np.array, (base, tip, wdir)); wdir = wdir / np.linalg.norm(wdir)
    ax = tip - base; nrm = np.cross(wdir, ax); nrm /= np.linalg.norm(nrm)
    a, b = base - wdir * w / 2, base + wdir * w / 2
    V = np.array([a, b, base + nrm * t / 2 + ax * 0.1, base - nrm * t / 2 + ax * 0.1, tip])
    F = np.array([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [0, 3, 2], [3, 1, 2]])
    N = V - (base + ax * 0.3); N /= np.linalg.norm(N, axis=1, keepdims=True)
    return V, F, N


def ball(c, r, n=14):
    s = trimesh.creation.icosphere(subdivisions=2, radius=r)
    return s.vertices + np.array(c), s.faces, s.vertices / r


# ---------------------------------------------------------------- skeleton primitives
def ellipsoid(X, Y, Z, c, r):
    return (np.sqrt(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2) - 1) * min(r)


def bar(X, Y, Z, a, b, ra, rb, tall=1.0):
    """Tapered rod from a to b; tall > 1 makes its section taller than it is thick."""
    px, py, pz = X - a[0], Y - a[1], (Z - a[2]) / tall
    bx, by, bz = b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / tall
    h = np.clip((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1)
    return np.sqrt((px - bx * h) ** 2 + (py - by * h) ** 2 + (pz - bz * h) ** 2) - (ra + (rb - ra) * h)


def chain(X, Y, Z, pts, radii, tall, k=0.002):
    d = None
    for i in range(len(pts) - 1):
        t = tall[i] if hasattr(tall, '__len__') else tall
        f = bar(X, Y, Z, pts[i], pts[i + 1], radii[i], radii[i + 1], t)
        d = f if d is None else smin(d, f, k)
    return d


# ---------------------------------------------------------------- white shark head: cartilages first, skin second
# Lamnid layout from published descriptions (no scan): a short tripod rostrum, nasal capsules, orbits, otic capsules;
# an upper jaw (palatoquadrate) slung under the braincase, held in front by one midline ligament under the nasal
# capsules (Wilga 2005) and behind by the hyomandibula; a lower jaw (Meckel's cartilage) hinged on the upper jaw.
S0, S1 = 0.0535, 0.124                                             # mouth front and corner
JOINT = (0.124, 0.050, -0.020)                                     # jaw joint
HYO_TOP = (0.106, 0.030, 0.004)                                    # hyomandibula on the otic capsule
LIG_SKULL, LIG_JAW = (0.047, 0.0, -0.0035), (0.052, 0.0, -0.0125)   # palatonasal ligament ends
OCCIPUT = (0.128, 0.0, 0.008)
GAP = 0.0042
zocc = lambda s: -0.0225 + 0.0030 * ((np.clip(s, 0.05, 0.13) - 0.090) / 0.035) ** 2      # where the tooth rows meet
UP = [(0.052, 0.0), (0.0555, 0.0125), (0.060, 0.019), (0.068, 0.028), (0.082, 0.039), (0.102, 0.047), (0.124, 0.050)]
LO = [(0.0655, 0.0), (0.0680, 0.0100), (0.0720, 0.0155), (0.0800, 0.0240), (0.0935, 0.0350), (0.1090, 0.0440), (0.124, 0.050)]
LIP = [(0.0535, 0.0), (0.0565, 0.0105), (0.0605, 0.0165), (0.068, 0.0255), (0.080, 0.0355), (0.089, 0.049), (0.097, 0.080), (0.20, 0.090)]


def bones(X, Y, Z):
    Y = np.abs(Y)
    cr = ellipsoid(X, Y, Z, (0.093, 0, 0.012), (0.035, 0.0205, 0.0135))
    cr = smin(cr, ellipsoid(X, Y, Z, (0.108, 0.019, 0.011), (0.0165, 0.0125, 0.012)), 0.004)        # otic capsule
    cr = smin(cr, ellipsoid(X, Y, Z, (0.054, 0, 0.008), (0.016, 0.0165, 0.0105)), 0.005)            # between the orbits
    cr = smin(cr, ellipsoid(X, Y, Z, (0.0415, 0.0195, 0.0035), (0.0105, 0.0115, 0.0088)), 0.004)    # nasal capsule
    cr = smin(cr, bar(X, Y, Z, (0.056, 0.024, 0.0185), (0.086, 0.033, 0.0175), 0.0032, 0.0036), 0.004)   # roof over the orbit
    cr = smin(cr, bar(X, Y, Z, (0.089, 0.020, 0.016), (0.0865, 0.0375, 0.0115), 0.0050, 0.0034), 0.004)  # postorbital process
    cr = np.maximum(cr, -(np.sqrt((X - 0.0665) ** 2 + (Y - 0.0385) ** 2 + (Z - 0.0065) ** 2) - 0.0125))  # the orbit
    cr = smin(cr, bar(X, Y, Z, (0.042, 0, -0.0045), (0.0095, 0, -0.0015), 0.0034, 0.0022), 0.003)   # rostrum: one rod below
    cr = smin(cr, bar(X, Y, Z, (0.038, 0.0135, 0.0085), (0.0095, 0.0012, -0.0005), 0.0030, 0.0020), 0.003)   # and two above
    cr = smin(cr, bar(X, Y, Z, (0.120, 0, 0.008), (0.129, 0, 0.008), 0.0085, 0.0075), 0.004)        # occiput
    zu = lambda s, rv: float(zocc(s)) + 0.0046 + rv                # upper jaw sits on the occlusal surface
    rvU = [0.0080, 0.0080, 0.0074, 0.0066, 0.0060, 0.0064, 0.0085]
    up = chain(X, Y, Z, [(s, y, zu(s, rv)) for (s, y), rv in zip(UP, rvU)], [0.0042] * 7, [rv / 0.0042 for rv in rvU])
    zl = lambda s, rv: float(zocc(s)) - 0.0050 - rv
    rvL = [0.0052, 0.0055, 0.0060, 0.0066, 0.0072, 0.0074, 0.0066]
    lo = chain(X, Y, Z, [(s, y, zl(s, rv)) for (s, y), rv in zip(LO, rvL)], [0.0042] * 7, [rv / 0.0042 for rv in rvL])
    hy = bar(X, Y, Z, HYO_TOP, (0.1265, 0.0485, -0.0165), 0.0050, 0.0040, 1.0)
    hd = smin(bar(X, Y, Z, (0.1255, 0.044, -0.027), (0.094, 0.0115, -0.0315), 0.0036, 0.0032, 1.2),
              ellipsoid(X, Y, Z, (0.087, 0, -0.0315), (0.0100, 0.0100, 0.0028)), 0.003)
    return dict(cranium=cr, upper=up, lower=lo, hyomandibula=hy, hyoid=hd)


class Lips:
    """Outline of the mouth seen from below, as a signed distance (positive inside)."""
    def __init__(self):
        poly = LIP + [(s, -y) for s, y in LIP[::-1]]
        self.sd, self.u0, self.v0, self.res = planform(poly, 0.0018)

    def __call__(self, X, Y):
        X, Y = np.broadcast_arrays(X, Y)
        return ndi.map_coordinates(self.sd, [(Y - self.v0) / self.res, (X - self.u0) / self.res], order=1, mode='nearest')

    def jaw(self, X, Y, Z):
        """Signed distance to the lower-jaw block: inside the outline and below the occlusal surface."""
        a, b = -self(X, Y), Z - zocc(X)
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0))


def arc(poly, n):
    """n evenly spaced stations along a polyline in (s, y), with unit tangents."""
    p = np.array(poly); seg = np.linalg.norm(np.diff(p, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)]
    return p, cum


def teeth_row(poly, sizes, crown, wfrac, up, bone, inner=False):
    """Blades along one jaw half. sizes are relative crown heights from the symphysis back."""
    p, cum = arc(poly, 0); out = []
    widths = [crown * sz * wfrac for sz in sizes]; pos = 0.0008
    for sz, w in zip(sizes, widths):
        c = pos + w / 2; pos += w * 1.06
        if c > cum[-1] - 0.002: break
        i = min(np.searchsorted(cum, c) - 1, len(p) - 2); t = (c - cum[i]) / (cum[i + 1] - cum[i])
        s_, y_ = p[i] + t * (p[i + 1] - p[i]); tg = (p[i + 1] - p[i]) / np.linalg.norm(p[i + 1] - p[i])
        nrm = np.array([-tg[1], tg[0]])                              # outward in plan
        z0 = float(zocc(s_)); hgt = crown * sz
        for side in (1, -1):
            if up:
                off = -0.0026 if inner else 0.0004
                base = (s_ + nrm[0] * off, side * (y_ + nrm[1] * off), z0 + (0.0062 if inner else 0.0048))
                tip = (s_ + nrm[0] * (off - (0.004 if inner else 0.0)) + 0.0012 * (0 if inner else 1), side * (y_ + nrm[1] * (off - (0.004 if inner else 0.0))), z0 - hgt * (0.35 if inner else 1.0) + 0.0034)
            else:
                off = -0.0036 if inner else -0.0010
                base = (s_ + nrm[0] * off, side * (y_ + nrm[1] * off), z0 - (0.0066 if inner else 0.0052))
                tip = (s_ + nrm[0] * (off - (0.004 if inner else 0.0006)), side * (y_ + nrm[1] * (off - (0.004 if inner else 0.0006))), z0 + hgt * (0.3 if inner else 1.0) - 0.0036)
            out.append(tooth(base, tip, (tg[0], side * tg[1], 0.0), w * (0.85 if inner else 1.0), 0.0019 * max(sz, 0.5)) + (bone,))
    return out


UPPER_T = [1.0, 1.0, 0.62, 0.90, 0.95, 0.86, 0.76, 0.64, 0.52, 0.42, 0.33, 0.26, 0.20]      # 13 a side: two anteriors, one small intermediate, laterals
LOWER_T = [0.92, 1.0, 0.92, 0.84, 0.76, 0.66, 0.56, 0.46, 0.38, 0.30, 0.24, 0.20]           # 12 a side
BONE_ID = dict(cranium=0, upper=1, lower=2, hyomandibula=3, hyoid=4, column=5)
N_VERT = 177                                                       # total vertebrae: 170 to 187 in the species


def column(B):
    """Fixed-length vertebral column: hourglass centra from the occiput into the upper tail lobe."""
    ss = np.linspace(0.129, 0.80, 400)
    path = [(float(x), float(B.zb(x) + 0.60 * (B.zt(x) - B.zb(x)))) for x in ss] + [(0.83, 0.010), (0.86, 0.024), (0.90, 0.049), (0.94, 0.082), (0.975, 0.116)]
    path[0] = (0.129, 0.008)
    for i in range(1, 30):                                           # ease out of the skull
        w = i / 30; path[i] = (path[i][0], 0.008 * (1 - w) ** 2 + path[i][1] * (1 - (1 - w) ** 2))
    p = np.array(path); seg = np.linalg.norm(np.diff(p, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)]
    L = cum[-1] / N_VERT; V, F, N = [], [], []; off = 0; n = 8
    ring = np.array([[np.cos(a), np.sin(a)] for a in np.linspace(0, 2 * np.pi, n, endpoint=False)])
    for k in range(N_VERT):
        c = (k + 0.5) * L; i = min(np.searchsorted(cum, c) - 1, len(p) - 2); t = (c - cum[i]) / (cum[i + 1] - cum[i])
        ctr = p[i] + t * (p[i + 1] - p[i]); tg = (p[i + 1] - p[i]) / seg[i]; up = np.array([-tg[1], tg[0]])
        s_ = ctr[0]; r = 0.0074 * (0.80 + 0.20 * smooth(0.13, 0.30, s_)) * (1 - 0.80 * smooth(0.55, 0.99, s_))
        for j, (ax, rr) in enumerate(((-0.42, 1.0), (0.0, 0.62), (0.42, 1.0))):      # two rims and a waist
            for q in ring:
                pos2 = ctr + tg * ax * L + up * q[1] * r * rr
                V.append((pos2[0], q[0] * r * rr, pos2[1])); N.append((tg[0] * (ax * 0.8) + up[0] * q[1], q[0], tg[1] * (ax * 0.8) + up[1] * q[1]))
        for j in range(2):
            for q in range(n):
                a0, a1, b0, b1 = off + j * n + q, off + j * n + (q + 1) % n, off + (j + 1) * n + q, off + (j + 1) * n + (q + 1) % n
                F += [(a0, b0, a1), (a1, b0, b1)]
        V.append((ctr[0] - tg[0] * 0.42 * L, 0, ctr[1] - tg[1] * 0.42 * L)); N.append((-tg[0], 0, -tg[1]))
        V.append((ctr[0] + tg[0] * 0.42 * L, 0, ctr[1] + tg[1] * 0.42 * L)); N.append((tg[0], 0, tg[1]))
        for q in range(n):
            F += [(off + 3 * n, off + q, off + (q + 1) % n), (off + 3 * n + 1, off + 2 * n + (q + 1) % n, off + 2 * n + q)]
        # neural arch: a low ridge over the cord
        top = ctr + up * r * 1.0; apex = ctr + up * r * (1.9 if s_ < 0.8 else 1.5); b0 = len(V)
        for ax in (-0.3, 0.3):
            for yy in (-0.45, 0.45): V.append((top[0] + tg[0] * ax * L, yy * r, top[1] + tg[1] * ax * L)); N.append((up[0], yy, up[1]))
        V.append((apex[0], 0, apex[1])); N.append((up[0], 0, up[1]))
        F += [(b0, b0 + 1, b0 + 4), (b0 + 1, b0 + 3, b0 + 4), (b0 + 3, b0 + 2, b0 + 4), (b0 + 2, b0, b0 + 4)]
        off = len(V)
    N = np.array(N, float); N /= np.linalg.norm(N, axis=1, keepdims=True)
    return np.array(V, float), np.array(F), N, float(cum[-1]), float(2 * 0.0074)


def shark():
    B = Body(
        a=[(0, 0), (0.004, 0.0092), (0.012, 0.0170), (0.03, 0.0285), (0.06, 0.0440), (0.10, 0.0610), (0.18, 0.081), (0.26, 0.091),
           (0.35, 0.0935), (0.45, 0.086), (0.55, 0.068), (0.65, 0.047), (0.72, 0.036), (0.77, 0.030), (0.82, 0.032), (0.87, 0.019), (0.905, 0.007)],
        zt=[(0, 0.0000), (0.004, 0.0055), (0.012, 0.0108), (0.03, 0.0185), (0.06, 0.0300), (0.10, 0.047), (0.18, 0.072), (0.27, 0.091),
            (0.36, 0.098), (0.45, 0.092), (0.55, 0.075), (0.65, 0.052), (0.72, 0.037), (0.78, 0.023), (0.82, 0.017), (0.88, 0.012), (0.905, 0.010)],
        zb=[(0, -0.0050), (0.004, -0.0105), (0.012, -0.0142), (0.03, -0.0178), (0.048, -0.0205), (0.060, -0.0285), (0.075, -0.0350), (0.10, -0.0425), (0.125, -0.0500), (0.18, -0.066),
            (0.26, -0.081), (0.36, -0.086), (0.45, -0.082), (0.55, -0.064), (0.65, -0.043), (0.72, -0.030), (0.78, -0.021), (0.82, -0.016), (0.88, -0.012), (0.905, -0.010)],
        fw=[(0, 0.45), (0.05, 0.40), (0.08, 0.46), (0.15, 0.42), (0.35, 0.45), (0.6, 0.5), (0.905, 0.5)],
        pt=[(0, 2.0), (0.1, 2.0), (0.3, 1.9), (0.6, 2.0), (0.76, 1.7), (0.82, 1.4), (0.905, 1.6)],
        pb=[(0, 2.4), (0.04, 3.0), (0.065, 2.3), (0.12, 2.0), (0.2, 2.2), (0.3, 2.3), (0.6, 2.1), (0.76, 1.7), (0.82, 1.4), (0.905, 1.6)], s_end=0.905)
    lips = Lips()

    # ---- skeleton: each cartilage meshed on a fine grid of the head ----
    sk = []                                                          # (V, F, N, bone id, tooth flag)
    hb = ((-0.004, 0.142), 0.066, (-0.060, 0.040)); HS = 0.0009
    targets = dict(cranium=20000, upper=7000, lower=7000, hyomandibula=1600, hyoid=2600)
    for name in ('cranium', 'upper', 'lower', 'hyomandibula', 'hyoid'):
        gs = Grid(*hb, h=HS); gs.D[:] = bones(*gs.all())[name].astype(np.float32)
        P_, F_, N_, cav_, _ = mesh_from(gs, targets[name]); sk.append((P_, F_, N_, BONE_ID[name], 0.0, cav_))
    for V_, F_, N_, bone in teeth_row(UP, UPPER_T, 0.0108, 0.80, True, 1) + teeth_row(LO, LOWER_T, 0.0088, 0.62, False, 2) \
            + teeth_row(UP, UPPER_T, 0.0100, 0.80, True, 1, inner=True) + teeth_row(LO, LOWER_T, 0.0082, 0.62, False, 2, inner=True):
        sk.append((V_, F_, N_, bone, 1.0, np.ones(len(V_))))
    Vc, Fc, Nc, col_len, col_d = column(B); sk.append((Vc, Fc, Nc, BONE_ID['column'], 0.0, np.ones(len(Vc))))
    off = 0; Vs, Fs, Ns, Cs = [], [], [], []
    for V_, F_, N_, bone, tth, cav_ in sk:
        c = np.zeros((len(V_), 4)); c[:, 0] = bone / 5; c[:, 1] = tth; c[:, 2] = cav_; c[:, 3] = 1
        Vs.append(V_); Fs.append(F_ + off); Ns.append(N_); Cs.append(c); off += len(V_)
    export(f'{OUT}/skeleton.glb', np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ns), np.concatenate(Cs))
    log('skeleton')

    # ---- skin: the body loft, then flesh laid over the head cartilages ----
    g = Grid((-0.012, 1.014), 0.262, (-0.150, 0.228))
    B.field(g); log('body')
    sl, X, Y, Z = g.box((-0.004, 0, -0.064), (0.150, 0.080, 0.050))
    bf = bones(X.astype(np.float64), Y.astype(np.float64), Z.astype(np.float64))
    flesh = smin(smin(bf['upper'] - 0.0042, bf['lower'] - 0.0040, 0.006), bf['cranium'] - 0.0050, 0.006)
    flesh = smin(flesh, ellipsoid(X, Y, Z, (0.109, 0.047, -0.014), (0.024, 0.0165, 0.021)), 0.010)       # jaw-closing muscle: the cheek
    g.D[sl] = smin(g.D[sl], flesh.astype(np.float32), 0.008)

    dorsal = [(-0.006, -0.03), (0, 0), (0.018, 0.034), (0.040, 0.068), (0.062, 0.098), (0.078, 0.111), (0.088, 0.113), (0.093, 0.104),
              (0.091, 0.072), (0.090, 0.046), (0.094, 0.024), (0.104, 0.010), (0.122, 0.003), (0.120, -0.006), (0.104, -0.03)]
    add_fin(g, (0.352, 0, float(B.zt(0.36)) - 0.006), (1, 0, -0.06), (0.06, 0, 1), dorsal, 0.0070, 0.016, 0.008)
    pect = [(-0.006, -0.04), (0, 0), (0.026, 0.060), (0.058, 0.118), (0.088, 0.162), (0.102, 0.176), (0.112, 0.176), (0.116, 0.166),
            (0.111, 0.130), (0.103, 0.088), (0.099, 0.048), (0.106, 0.020), (0.122, 0.006), (0.120, -0.008), (0.104, -0.04)]
    dr = np.radians(20)
    add_fin(g, (0.243, 0.070, -0.050), (1, 0, 0.03), (0, np.cos(dr), -np.sin(dr)), pect, 0.0105, 0.018, 0.010)
    pelv = [(-0.004, -0.02), (0, 0), (0.014, 0.022), (0.030, 0.040), (0.040, 0.045), (0.046, 0.040), (0.046, 0.022), (0.052, 0.008), (0.060, 0.002), (0.058, -0.02)]
    dp = np.radians(52)
    add_fin(g, (0.540, 0.026, -0.064), (1, 0, 0.08), (0, np.cos(dp), -np.sin(dp)), pelv, 0.005, 0.010, 0.006)
    small = [(-0.003, -0.012), (0, 0), (0.008, 0.012), (0.015, 0.018), (0.021, 0.017), (0.023, 0.009), (0.031, 0.002), (0.030, -0.012)]
    add_fin(g, (0.703, 0, float(B.zt(0.71)) - 0.002), (1, 0, -0.16), (0.16, 0, 1), small, 0.003, 0.006, 0.004)
    add_fin(g, (0.735, 0, float(B.zb(0.74)) + 0.002), (1, 0, 0.12), (0.12, 0, -1), small, 0.003, 0.006, 0.004)
    caudal = [(-0.04, 0.012), (0.0, 0.015), (0.028, 0.028), (0.070, 0.056), (0.115, 0.089), (0.160, 0.121), (0.184, 0.135), (0.196, 0.136),
              (0.201, 0.127), (0.193, 0.117), (0.189, 0.106), (0.170, 0.082), (0.147, 0.052), (0.127, 0.024), (0.118, 0.0),
              (0.124, -0.022), (0.139, -0.050), (0.156, -0.080), (0.166, -0.098), (0.162, -0.106), (0.150, -0.102), (0.122, -0.084),
              (0.086, -0.058), (0.048, -0.034), (0.016, -0.019), (0.0, -0.015), (-0.04, -0.012)]
    add_fin(g, (0.80, 0, 0), (1, 0, 0), (0, 0, 1), caudal, 0.0068, 0.020, 0.007)
    log('fins')

    # gill slits: a raised flap edge with a groove behind it
    sl, X, Y, Z = g.box((0.15, 0, -0.09), (0.27, 0.11, 0.05))
    carve = np.zeros(np.broadcast_shapes(X.shape, Y.shape, Z.shape), np.float32)
    for i, sg in enumerate((0.176, 0.192, 0.208, 0.224, 0.239)):
        zlo, zhi = -0.060 + 0.004 * i, 0.016 - 0.002 * i
        t = (Z - 0.5 * (zlo + zhi)) / (0.5 * (zhi - zlo))
        win = smooth(1.0, 0.75, np.abs(t))
        dx = X - (sg + 0.005 * t * t - 0.004 * t)
        carve += win * (0.0050 * np.exp(-(dx / 0.0020) ** 2) - 0.0016 * np.exp(-((dx + 0.0045) / 0.0035) ** 2))
    g.D[sl] += carve * smooth(0.02, 0.04, Y)

    # the mouth: a gap wrapped round the lower-jaw block, then the hollow of the mouth above and below it
    sl, X, Y, Z = g.box((0.035, 0, -0.068), (0.150, 0.080, 0.012))
    Xd, Yd, Zd = X.astype(np.float64), Y.astype(np.float64), Z.astype(np.float64)
    dJ = lips.jaw(Xd, Yd, Zd)
    fade = smooth(S1 - 0.003, S1 + 0.005, Xd) * 0.03                # no gap behind the mouth corner
    g.D[sl] = np.maximum(g.D[sl], -(np.abs(dJ) - GAP / 2 + fade).astype(np.float32))
    inset = lips(Xd, Yd)
    zo = zocc(Xd)
    roof = ellipsoid(Xd, Yd, Zd, (0.104, 0, -0.022), (0.040, 0.036, 0.0165))
    roof = np.maximum(np.maximum(roof, -(Zd - zo)), 0.0105 - np.minimum(inset, 0.05)) + smooth(S1 + 0.012, S1 + 0.03, Xd) * 0.0
    bf_m = bones(Xd, Yd, Zd)
    roofU = np.maximum(np.maximum(roof, np.maximum(0.0045 - bf_m['upper'], 0.0040 - bf_m['cranium'])), np.maximum(0.0045 - bf_m['hyomandibula'], 0.0042 - bf_m['lower']))
    g.D[sl] = np.maximum(g.D[sl], -roofU.astype(np.float32))
    floor = ellipsoid(Xd, Yd, Zd, (0.104, 0, -0.022), (0.036, 0.030, 0.0115))
    floor = np.maximum(np.maximum(floor, Zd - zo), 0.0125 - np.minimum(inset, 0.05))
    floor = np.maximum(floor, np.maximum(0.0042 - bf_m['lower'], 0.0042 - bf_m['hyoid']))
    g.D[sl] = np.maximum(g.D[sl], -floor.astype(np.float32))

    # nostrils and eye sockets
    es = 0.0665; a_, zt_, zb_, zw_, _, _ = B.sec(es); ez = 0.0070
    sl, X, Y, Z = g.box((es - 0.012, 0.02, ez - 0.012), (es + 0.012, 0.07, ez + 0.012))
    col_ = g.D[sl][:, :, :]; iy = np.argmin(np.abs(col_[col_.shape[0] // 2, :, col_.shape[2] // 2])); ey = float(g.ys[sl[1]][iy])
    sphere(g, (es, ey - 0.0036, ez), 0.0066)
    log('details')

    # numbers the muscle models need, read off the sculpt
    st = np.linspace(0, 1, 101); ix = np.clip(np.searchsorted(g.xs, st), 0, len(g.xs) - 1)
    solid = (g.D[ix, 0, :] < 0).sum(1) * g.h                       # depth of body plus fins on the midline plane
    aw = np.where(st <= 0.905, B.a(np.clip(st, 0, 0.905)), 0.004); bd = np.where(st <= 0.905, B.zt(np.clip(st, 0, 0.905)) - B.zb(np.clip(st, 0, 0.905)), 0.0)
    prof = dict(s=[round(float(v), 3) for v in st], halfWidth=[round(float(v), 5) for v in aw], bodyDepth=[round(float(v), 5) for v in bd], solidDepth=[round(float(v), 5) for v in solid])
    sl, X, Y, Z = g.box((0.07, 0.0, -0.0145), (0.14, 0.08, -0.0128))
    bfm = bones(X.astype(np.float64), Y.astype(np.float64), Z.astype(np.float64))
    cart = np.minimum(np.minimum(bfm['upper'], bfm['lower']), np.minimum(bfm['hyomandibula'], bfm['cranium']))
    musc = (ellipsoid(X, Y, Z, (0.109, 0.047, -0.014), (0.024, 0.0165, 0.021)) < -0.002) & (g.D[sl] < -0.003) & (cart > 0.001)
    k0 = musc[:, :, 0]; pcsa = float(k0.sum() * g.h * g.h); xs_m = np.broadcast_to(X[:, :, 0], k0.shape)[k0]
    arm_in = float(JOINT[0] - xs_m.mean()) if k0.any() else 0.0
    pl, cl = arc(LO, 0); wts = [0.0088 * z * 0.62 for z in LOWER_T]; cc = np.cumsum([w * 1.06 for w in wts]) - np.array(wts) * 0.53 + 0.0008
    tooth_s = [float(np.interp(c, cl, pl[:, 0])) for c in cc]
    sl3, X3, Y3, Z3 = g.box((0.078, 0.0, -0.046), (0.142, 0.08, 0.006))
    b3 = bones(X3.astype(np.float64), Y3.astype(np.float64), Z3.astype(np.float64))
    c3 = np.minimum(np.minimum(b3['upper'], b3['lower']), np.minimum(b3['hyomandibula'], np.minimum(b3['cranium'], b3['hyoid'])))
    zone = (ellipsoid(X3, Y3, Z3, (0.108, 0.047, -0.016), (0.030, 0.024, 0.026)) < 0) & (g.D[sl3] < -0.002) & (c3 > 0.0008)
    lever = dict(volume=float(zone.sum() * g.h ** 3), armIn=arm_in, armFront=float(JOINT[0] - tooth_s[0]), armBack=float(JOINT[0] - tooth_s[7]), jawLength=float(JOINT[0] - LO[0][0]))
    log('adductor', lever)

    P, F, N, cav, vol = mesh_from(g, 160000)
    s = P[:, 0]; dJv = lips.jaw(P[:, 0], P[:, 1], P[:, 2]); bv = bones(P[:, 0], P[:, 1], P[:, 2])
    back = smooth(S1 + 0.034, S1 - 0.002, s)
    wl = (dJv < 0) * back * np.where(s > S1, smooth(0.0, -0.012, P[:, 2] - zocc(s)), 1.0) * (s > S0 - 0.004)
    wu = (dJv >= 0) * smooth(0.0125, 0.0055, bv['upper']) * smooth(S1 + 0.02, S1 - 0.004, s) * smooth(0.004, -0.002, P[:, 2] - (zocc(s) + 0.019))
    lining = ((np.abs(dJv) < GAP * 0.9) & (s < S1 + 0.004) & (s > S0 - 0.003) & (lips(P[:, 0], P[:, 1]) > 0.0015)) | \
             ((lips(P[:, 0], P[:, 1]) > 0.008) & (np.abs(P[:, 2] - zocc(s)) < 0.020) & (s < S1 + 0.028) & (cav < 0.9) & (np.abs(P[:, 1]) < 0.04) & (P[:, 2] > -0.036) & (P[:, 2] < -0.004))
    col = np.stack([wl, 0.25 * lining, cav, wu], 1)
    parts = [(P, F, N, col)]
    for side in (1, -1):
        V, Fc_, Nn = ball((es, side * (ey - 0.0036), ez), 0.0060)
        c = np.zeros((len(V), 4)); c[:, 1] = 1; c[:, 2] = 1; parts.append((V, Fc_, Nn, c))
    off = 0; Vs, Fs, Ns, Cs = [], [], [], []
    for V, Fc_, Nn, c in parts:
        Vs.append(V); Fs.append(Fc_ + off); Ns.append(Nn); Cs.append(c); off += len(V)
    export(f'{OUT}/shark.glb', np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ns), np.concatenate(Cs))
    xy = lambda p: [X0 - p[0], p[2]]
    return dict(volume=vol, eye=[es, ey, ez], width=2 * float(B.a(0.35)), depth=float(B.zt(0.36) - B.zb(0.36)),
                joint=xy(JOINT), hyoTop=xy(HYO_TOP), ligSkull=xy(LIG_SKULL), ligJaw=xy(LIG_JAW), occiput=xy(OCCIPUT),
                mouth=[S0, S1], vertebrae=N_VERT, columnLength=col_len, centrum=col_d, upperTeeth=2 * len(UPPER_T), lowerTeeth=2 * len(LOWER_T),
                gills=[0.176, 0.192, 0.208, 0.224, 0.239], profile=prof, adductor=lever)


def bf_upper_guard(X, Y, Z):
    """Keep the hollow of the mouth clear of the upper jaw and braincase."""
    b = bones(X, Y, Z)
    return np.maximum(0.0045 - b['upper'], 0.0040 - b['cranium'])


# ---------------------------------------------------------------- Cape fur seal (young of the year)
def seal():
    B = Body(
        a=[(0, 0), (0.006, 0.012), (0.02, 0.024), (0.05, 0.043), (0.09, 0.056), (0.14, 0.058), (0.20, 0.064), (0.30, 0.094),
           (0.42, 0.116), (0.52, 0.112), (0.64, 0.088), (0.74, 0.060), (0.82, 0.036), (0.87, 0.020), (0.90, 0.008)],
        zt=[(0, 0.012), (0.006, 0.022), (0.02, 0.032), (0.05, 0.054), (0.09, 0.070), (0.14, 0.072), (0.20, 0.076), (0.30, 0.100),
            (0.42, 0.116), (0.52, 0.110), (0.64, 0.086), (0.74, 0.058), (0.82, 0.034), (0.87, 0.020), (0.90, 0.010)],
        zb=[(0, 0.002), (0.006, -0.006), (0.02, -0.014), (0.05, -0.026), (0.09, -0.040), (0.14, -0.048), (0.20, -0.060), (0.30, -0.092),
            (0.42, -0.108), (0.52, -0.104), (0.64, -0.082), (0.74, -0.056), (0.82, -0.032), (0.87, -0.018), (0.90, -0.008)],
        fw=[(0, 0.5), (0.9, 0.5)], pt=[(0, 2.0), (0.9, 2.0)], pb=[(0, 2.2), (0.9, 2.1)], s_end=0.90)
    g = Grid((-0.012, 1.02), 0.36, (-0.19, 0.14))
    B.field(g)
    fore = [(-0.01, -0.05), (0, 0), (0.030, 0.070), (0.078, 0.160), (0.130, 0.240), (0.156, 0.268), (0.170, 0.266), (0.172, 0.246),
            (0.150, 0.180), (0.120, 0.110), (0.104, 0.050), (0.100, 0.0), (0.09, -0.05)]
    df = np.radians(24)
    add_fin(g, (0.30, 0.070, -0.035), (1, 0.0, 0.05), (0, np.cos(df), -np.sin(df)), fore, 0.010, 0.016, 0.012)
    hind = [(-0.03, -0.012), (0, -0.016), (0.05, -0.030), (0.12, -0.050), (0.168, -0.058), (0.176, -0.040), (0.160, -0.016),
            (0.172, 0.004), (0.166, 0.022), (0.12, 0.020), (0.05, 0.016), (0, 0.014), (-0.03, 0.012)]
    add_fin(g, (0.84, 0.024, 0.0), (1, 0.16, -0.04), (0, 1, 0.25), hind, 0.006, 0.014, 0.010)
    # ear, eye socket, nostril
    add_fin(g, (0.118, 0.052, 0.040), (1, 0.25, -0.1), (0, 0.55, 0.85), [(-0.004, -0.01), (0, 0), (0.012, 0.012), (0.020, 0.014), (0.018, 0.004), (0.010, -0.01)], 0.002, 0.004, 0.003)
    es = 0.058; a_, zt_, zb_, zw_, _, _ = B.sec(es); ez = float(zw_ + 0.42 * (zt_ - zw_)); ey = float(B.skin_side(es, ez))
    sphere(g, (es, ey - 0.004, ez), 0.0085)
    P, F, N, cav, vol = mesh_from(g, 36000)
    col = np.stack([np.zeros(len(P)), np.zeros(len(P)), cav, np.ones(len(P))], 1)
    parts = [(P, F, N, col)]
    for side in (1, -1):
        V, Fc, Nn = ball((es, side * (ey - 0.004), ez), 0.0080)
        c = np.zeros((len(V), 4)); c[:, 1] = 1; c[:, 2] = 1; c[:, 3] = 1; parts.append((V, Fc, Nn, c))
    off = 0; Vs, Fs, Ns, Cs = [], [], [], []
    for V, Fc, Nn, c in parts:
        Vs.append(V); Fs.append(Fc + off); Ns.append(Nn); Cs.append(c); off += len(V)
    export(f'{OUT}/seal.glb', np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ns), np.concatenate(Cs))
    return dict(volume=vol)


if __name__ == '__main__':
    which = sys.argv[3] if len(sys.argv) > 3 else 'both'
    meta = {}
    try: meta = json.load(open(f'{OUT}/models.json'))
    except Exception: pass
    if which in ('both', 'shark'): meta['shark'] = shark()
    if which in ('both', 'seal'): meta['seal'] = seal()
    json.dump(meta, open(f'{OUT}/models.json', 'w'))
    open(f'{OUT}/models.js', 'w').write('// written by tools/sculpt.py\nexport default ' + json.dumps(meta) + ';\n')
    log(json.dumps(meta))
