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
    def __init__(self, x, y, z):
        self.xs = np.arange(x[0], x[1], H, dtype=np.float32)
        self.ys = np.arange(0, y, H, dtype=np.float32)          # half space, mirrored later
        self.zs = np.arange(z[0], z[1], H, dtype=np.float32)
        self.D = np.full((len(self.xs), len(self.ys), len(self.zs)), BIG, np.float32)

    def box(self, lo, hi):
        ix = np.clip(np.searchsorted(self.xs, [lo[0], hi[0]]), 0, len(self.xs))
        iy = np.clip(np.searchsorted(self.ys, [lo[1], hi[1]]), 0, len(self.ys))
        iz = np.clip(np.searchsorted(self.zs, [lo[2], hi[2]]), 0, len(self.zs))
        sl = (slice(*ix), slice(*iy), slice(*iz))
        return sl, self.xs[sl[0]][:, None, None], self.ys[sl[1]][None, :, None], self.zs[sl[2]][None, None, :]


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
        cav += np.clip(samp(v + n * dd) * (1 / (dd * H)), 0, 1) / 3
    P = np.stack([g.xs[0] + v[:, 0] * H, (v[:, 1] - (ny - 1)) * H, g.zs[0] + v[:, 2] * H], 1)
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


# ---------------------------------------------------------------- white shark
def shark():
    B = Body(
        a=[(0, 0), (0.004, 0.0062), (0.012, 0.0125), (0.03, 0.0235), (0.06, 0.041), (0.10, 0.060), (0.18, 0.081), (0.26, 0.091),
           (0.35, 0.0935), (0.45, 0.086), (0.55, 0.068), (0.65, 0.047), (0.72, 0.036), (0.77, 0.030), (0.82, 0.032), (0.87, 0.019), (0.905, 0.007)],
        zt=[(0, -0.003), (0.004, 0.001), (0.012, 0.005), (0.03, 0.013), (0.06, 0.028), (0.10, 0.047), (0.18, 0.072), (0.27, 0.091),
            (0.36, 0.098), (0.45, 0.092), (0.55, 0.075), (0.65, 0.052), (0.72, 0.037), (0.78, 0.023), (0.82, 0.017), (0.88, 0.012), (0.905, 0.010)],
        zb=[(0, -0.006), (0.004, -0.0090), (0.012, -0.0115), (0.03, -0.016), (0.05, -0.022), (0.08, -0.033), (0.12, -0.048), (0.18, -0.066),
            (0.26, -0.081), (0.36, -0.086), (0.45, -0.082), (0.55, -0.064), (0.65, -0.043), (0.72, -0.030), (0.78, -0.021), (0.82, -0.016), (0.88, -0.012), (0.905, -0.010)],
        fw=[(0, 0.45), (0.06, 0.36), (0.15, 0.40), (0.35, 0.45), (0.6, 0.5), (0.905, 0.5)],
        pt=[(0, 2.0), (0.1, 2.0), (0.3, 1.9), (0.6, 2.0), (0.76, 1.7), (0.82, 1.4), (0.905, 1.6)],
        pb=[(0, 2.4), (0.06, 3.2), (0.14, 2.8), (0.3, 2.3), (0.6, 2.1), (0.76, 1.7), (0.82, 1.4), (0.905, 1.6)], s_end=0.905)
    g = Grid((-0.012, 1.014), 0.262, (-0.150, 0.228))
    B.field(g); log('body')

    # fins: outlines as (chordwise back from the origin, spanwise out)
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

    # mouth: a gap wrapped round the lower-jaw mound, opening along a U on the underside
    s0, s1, Wm, Hj, gap = 0.054, 0.122, 0.049, 0.012, 0.0042
    sl, X, Y, Z = g.box((0.03, 0, -0.075), (0.15, 0.075, 0.0))
    Xd = X.astype(np.float64)
    m = Wm * np.sqrt(np.clip((Xd - s0) / (s1 - s0), 1e-6, 1)) ** 1.15
    zrim = B.skin_low(np.clip(Xd, s0, s1), m * 0.98)
    rho = np.abs(Y) / m + smooth(s0 + 0.004, s0, Xd) * 3
    jf = np.sqrt(rho ** 2 + (np.maximum(0, Z - zrim) / Hj) ** 2) - 1
    jf = np.broadcast_to(jf, np.broadcast_shapes(X.shape, Y.shape, Z.shape)).astype(np.float32)
    gr = np.gradient(jf, H)
    dJ = jf / np.maximum(np.sqrt(gr[0] ** 2 + gr[1] ** 2 + gr[2] ** 2), 1e-3)
    dgap = np.abs(dJ) - gap / 2 + smooth(s1 - 0.004, s1 + 0.004, X) * 0.02 + (np.abs(jf) > 0.6) * 0.02 + (Z > zrim + Hj + 2 * gap) * 0.02
    g.D[sl] = np.maximum(g.D[sl], -dgap)
    # a deeper vault above the jaw so the open mouth reads as a mouth
    vault = np.sqrt((np.abs(Y) / (m * 0.80 + 1e-4)) ** 2 + ((Z - (zrim + Hj * 0.75)) / 0.014) ** 2 + ((X - 0.100) / 0.036) ** 2) - 1
    g.D[sl] = np.maximum(g.D[sl], -np.maximum(vault * 0.012, gap / 2 - dJ).astype(np.float32))
    jaw = dict(s0=s0, s1=s1, Wm=Wm, Hj=Hj)

    # nostrils and eye sockets
    sphere(g, (0.031, 0.0205, float(B.skin_low(0.031, 0.0205)) + 0.0005), 0.0032)
    es = 0.066; a_, zt_, zb_, zw_, _, _ = B.sec(es); ez = float(zw_ + 0.36 * (zt_ - zw_)); ey = float(B.skin_side(es, ez))
    sphere(g, (es, ey - 0.0030, ez), 0.0066)
    log('details')

    P, F, N, cav, vol = mesh_from(g, 150000)
    s = P[:, 0]
    # lower-jaw weight: inside the mound, fading out behind the mouth corners
    mm = Wm * np.sqrt(np.clip((s - s0) / (s1 - s0), 1e-6, 1)) ** 1.15
    zr = B.skin_low(np.clip(s, s0, s1), mm * 0.98)
    rh = np.abs(P[:, 1]) / mm + smooth(s0 + 0.004, s0, s) * 3
    jv = np.sqrt(rh ** 2 + (np.maximum(0, P[:, 2] - zr) / Hj) ** 2) - 1
    wj = (jv < 0) * smooth(s1 + 0.020, s1 - 0.012, s) * (s > s0 - 0.002) * (P[:, 2] < zr + Hj + 0.004)
    wj = np.where(s > s1, wj * smooth(1.25, 0.8, rh), wj)
    col = np.stack([wj, np.zeros(len(P)), cav, np.ones(len(P))], 1)

    # teeth and eyes as extra geometry in the same mesh
    parts = [(P, F, N, col)]
    def add(V, Fc, Nn, r, gch):
        c = np.zeros((len(V), 4)); c[:, 0] = r; c[:, 1] = gch; c[:, 2] = 1; c[:, 3] = 1
        parts.append((V, Fc, Nn, c))
    nt = 12
    for side in (1, -1):
        for i in range(nt):
            f = (i + 0.5) / nt                                     # 0 at the front, 1 at the corner
            sx = s0 + (s1 - s0) * (0.02 + 0.92 * f ** 1.6)
            mw = Wm * np.sqrt((sx - s0) / (s1 - s0)) ** 1.15
            ds = 0.002; mw2 = Wm * np.sqrt((sx + ds - s0) / (s1 - s0)) ** 1.15
            tang = np.array([ds, side * (mw2 - mw), 0.0]); tang /= np.linalg.norm(tang)
            size = (1 - 0.55 * f) * (0.8 if i == 0 else 1)
            zsk = float(B.skin_low(sx, mw * 0.98))
            # upper teeth hang outside the lower jaw
            yo = side * (mw + 0.0020)
            V, Fc, Nn = tooth((sx - 0.0008, yo, zsk + 0.0035), (sx + 0.0010, yo * 0.985, zsk - 0.0085 * size), tang, 0.0080 * size, 0.0020)
            add(V, Fc, Nn, 0, 0.5)
            # lower teeth stand on the jaw rim, inside
            yi = side * (mw * 0.86)
            zl = zsk + Hj * np.sqrt(max(0, 1 - 0.86 ** 2))
            V, Fc, Nn = tooth((sx, yi, zl - 0.002), (sx - 0.0012, yi, zl + 0.0075 * size), tang, 0.0052 * size, 0.0018)
            add(V, Fc, Nn, float(smooth(s1 + 0.020, s1 - 0.012, sx)), 0.5)
    for side in (1, -1):
        V, Fc, Nn = ball((es, side * (ey - 0.0030), ez), 0.0060)
        add(V, Fc, Nn, 0, 1.0)
    off = 0; Vs, Fs, Ns, Cs = [], [], [], []
    for V, Fc, Nn, c in parts:
        Vs.append(V); Fs.append(Fc + off); Ns.append(Nn); Cs.append(c); off += len(V)
    export(f'{OUT}/shark.glb', np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ns), np.concatenate(Cs))
    zh = float(B.skin_low(s1, Wm * 0.98))
    return dict(volume=vol, hinge=[X0 - (s1 + 0.006), zh + 0.004], eye=[es, ey, ez], width=2 * float(B.a(0.35)),
                depth=float(B.zt(0.36) - B.zb(0.36)), jaw=jaw, gills=[0.176, 0.192, 0.208, 0.224, 0.239])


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
    json.dump(meta, open(f'{OUT}/models.json', 'w'), indent=1)
    open(f'{OUT}/models.js', 'w').write('// written by tools/sculpt.py\nexport default ' + json.dumps(meta, indent=1) + ';\n')
    log(json.dumps(meta))
