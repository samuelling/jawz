"""Sculpt the fur seals: python3 tools/seal.py [assets]     (needs gcc, numpy, scipy, scikit-image, pyfqmr)

One animal, stretched out as in a glide, one unit from nose to the tips of the hind flippers: x forward (nose at 0.42), y up, z to its right. Body and
flippers are solids blended into each other; the head, which people look at, is cut from a finer block than the rest. Every corner also carries which of
eighteen bones it hangs on and how firmly, so that src/sealrig.js can sit it up, lay it down and row it through the water.

Proportions after Cape and California animals: a pointed, dog-like muzzle, small rolled ears set low behind large eyes, the greatest girth just behind the
fore flippers, fore flippers a good quarter of the whole length, bare and black like the hind ones, whose five toes run out into flaps.

Writes assets/seal.mesh.txt: four grades of fineness one after another (what lies where is in its head), then bones and weights.
"""
import base64, ctypes as ct, gzip, json, os, subprocess, sys, tempfile, time
import numpy as np
from scipy.interpolate import PchipInterpolator as Pch
from skimage import measure
import pyfqmr
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'; T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True)
# along the trunk, by distance from the nose: height of the middle, how far up, how far down, how far to the side
TR = np.array([(.085, .0135, .0325, .0290, .0325), (.100, .0120, .0360, .0320, .0345), (.130, .0090, .0410, .0400, .0400), (.170, .0030, .0490, .0520, .0500), (.210, -.0030, .0580, .0640, .0610), (.260, -.0090, .0690, .0780, .0745), (.310, -.0125, .0790, .0880, .0870), (.360, -.0130, .0850, .0930, .0935), (.420, -.0110, .0845, .0930, .0940), (.500, -.0065, .0765, .0815, .0830), (.580, -.0020, .0635, .0655, .0670), (.660, .0020, .0490, .0485, .0510), (.720, .0040, .0370, .0350, .0390), (.770, .0045, .0245, .0225, .0275), (.800, .0040, .0125, .0110, .0150)])
CODE = r'''
#include <math.h>
typedef float F; static F TB[5][1025]; void tables(const F *t) { for (int i = 0; i < 5 * 1025; i++) ((F *)TB)[i] = t[i]; }
static inline F cl(F x, F a, F b) { return x < a ? a : x > b ? b : x; } static inline F ss(F a, F b, F x) { F t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); } static inline F tab(int k, F s) { F u = cl(s, 0, 1) * 1024; int i = u; if (i > 1023) i = 1023; return TB[k][i] + (TB[k][i + 1] - TB[k][i]) * (u - i); }
static inline F mn(F a, F b, F k) { F h = cl(.5f + .5f * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); } static inline F mx(F a, F b, F k) { return -mn(-a, -b, k); }
static inline F ell(F x, F y, F z, F a, F b, F c) { F k0 = sqrtf(x * x / (a * a) + y * y / (b * b) + z * z / (c * c)), k1 = sqrtf(x * x / (a * a * a * a) + y * y / (b * b * b * b) + z * z / (c * c * c * c)); return k1 < 1e-6f ? -fminf(a, fminf(b, c)) : k0 * (k0 - 1) / k1; }
static inline F cap(F s, F y, F z, F s0, F y0, F z0, F r0, F s1, F y1, F z1, F r1, F fy) { F dx = s1 - s0, dy = y1 - y0, dz = z1 - z0, t = cl(((s - s0) * dx + (y - y0) * dy + (z - z0) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), a = s - s0 - dx * t, b = (y - y0 - dy * t) * fy, c = z - z0 - dz * t; return sqrtf(a * a + b * b + c * c) - (r0 + (r1 - r0) * t); }
// the fore flipper: root O, long axis A, leading edge C, thin way N
static const F O1[3] = {.085f, -.050f, .064f}, L1 = .300f; static F A1[3], C1[3], N1[3], A2[3], C2[3], N2[3]; static const F O2[3] = {-.338f, .003f, .0175f}, L2 = .242f;
static void frame(F *A, F *C, F *N, F ax, F ay, F az, F cx, F cy, F cz) { F l = sqrtf(ax * ax + ay * ay + az * az); A[0] = ax / l; A[1] = ay / l; A[2] = az / l; F d = cx * A[0] + cy * A[1] + cz * A[2]; C[0] = cx - d * A[0]; C[1] = cy - d * A[1]; C[2] = cz - d * A[2]; l = sqrtf(C[0] * C[0] + C[1] * C[1] + C[2] * C[2]); for (int i = 0; i < 3; i++) C[i] /= l; N[0] = A[1] * C[2] - A[2] * C[1]; N[1] = A[2] * C[0] - A[0] * C[2]; N[2] = A[0] * C[1] - A[1] * C[0]; }
void init(void) { frame(A1, C1, N1, -.64f, -.36f, .68f, 1, .10f, .10f); frame(A2, C2, N2, -1, -.03f, .13f, .1f, .42f, .90f); }
static F lerpt(const F *t, int n, F u) { F q = cl(u, 0, 1) * (n - 1); int i = q; if (i > n - 2) i = n - 2; F k = q - i; k = k * k * (3 - 2 * k) * .5f + k * .5f; return t[i] + (t[i + 1] - t[i]) * k; }
static F fore(F x, F y, F z, F *T, F *Q) { F dx = x - O1[0], dy = y - O1[1], dz = z - O1[2], a = dx * A1[0] + dy * A1[1] + dz * A1[2], c = dx * C1[0] + dy * C1[1] + dz * C1[2], n = dx * N1[0] + dy * N1[1] + dz * N1[2], t = a / L1, tc = cl(t, 0, 1);
  static const F le[9] = {.030f, .027f, .0255f, .0265f, .0275f, .0265f, .0225f, .0145f, .0015f}, te[9] = {.036f, .034f, .036f, .0425f, .0480f, .0485f, .0430f, .0290f, .0030f}, th[9] = {.0270f, .0190f, .0135f, .0108f, .0088f, .0070f, .0054f, .0040f, .0022f};
  F sw = -.062f * powf(tc, 1.7f), l = lerpt(le, 9, tc), e = lerpt(te, 9, tc) * (1 + .045f * sinf(tc * 31) * ss(.45f, .7f, tc)), h = lerpt(th, 9, tc), m = c - sw, w = m > 0 ? l : e, q = m / w; n -= .020f * tc * tc - .006f * q * q * tc; if (T) { *T = t; *Q = q; }
  F k0 = sqrtf(q * q + n * n / (h * h)), k1 = sqrtf(q * q / (w * w) + n * n / (h * h * h * h)), o = k1 < 1e-5f ? -h : k0 * (k0 - 1) / k1, over = fmaxf(fabsf(t - .5f) - .5f, 0) * L1; if (o < .02f) o -= .0009f * cosf((m / (l + e) + .30f) * 5 * 3.1416f) * ss(.34f, .6f, tc) * fmaxf(0, 1 - q * q) * ss(1.f, .85f, tc); return over > 0 ? sqrtf(over * over + fmaxf(o, 0) * fmaxf(o, 0)) : o; }
static F hind(F x, F y, F z, F *T, F *Q) { F dx = x - O2[0], dy = y - O2[1], dz = z - O2[2], a = dx * A2[0] + dy * A2[1] + dz * A2[2], c = dx * C2[0] + dy * C2[1] + dz * C2[2], n = dx * N2[0] + dy * N2[1] + dz * N2[2]; static const F wd[9] = {.0170f, .0155f, .0160f, .0185f, .0220f, .0258f, .0290f, .0310f, .0315f}, th[9] = {.0165f, .0130f, .0100f, .0082f, .0068f, .0054f, .0042f, .0032f, .0022f};
  F t0 = a / L2, tc = cl(t0, 0, 1), w = lerpt(wd, 9, tc), q = c / w, aq = fabsf(q), toe = (q + 1) * 2.5f, notch = fabsf(cosf(toe * 3.14159f)), tip = 1 - .10f * (1 - aq * aq) - .055f * powf(1 - fabsf(sinf(toe * 3.14159f)), 1.6f) * step_(aq); F t = t0 / tip; (void)notch;
  F h = lerpt(th, 9, cl(t, 0, 1)); n -= .010f * tc * tc; if (T) { *T = t0; *Q = q; } F k0 = sqrtf(q * q + n * n / (h * h)), k1 = sqrtf(q * q / (w * w) + n * n / (h * h * h * h)), o = k1 < 1e-5f ? -h : k0 * (k0 - 1) / k1, over = fmaxf(t - 1, -t) * L2; if (o < .02f) o -= .0011f * (fabsf(sinf(toe * 3.14159f)) * 1.6f - .9f) * ss(.25f, .6f, tc) * fmaxf(0, 1 - q * q); return over > 0 ? sqrtf(over * over + fmaxf(o, 0) * fmaxf(o, 0)) : o; }
static F lipY(F s) { return -.0062f - .0052f * ss(.0f, .040f, s) + .0062f * ss(.034f, .060f, s); }
static F trunk(F s, F y, F z) { F sc = cl(s, .085f, .80f), h, dy = y - tab(0, sc), w = tab(3, sc); h = dy > 0 ? tab(1, sc) : tab(2, sc); F az = fabsf(z), r = sqrtf(dy * dy / (h * h) + z * z / (w * w)), l = sqrtf(dy * dy + z * z), d = r < 1e-4f ? -fminf(h, w) : l * (1 - 1 / r), ax = s - sc; (void)az; return ax != 0 ? (d > 0 ? sqrtf(d * d + ax * ax) : fmaxf(d, -.0f) + fabsf(ax)) : d; }
static F head(F s, F y, F z) { F az = fabsf(z), d = ell(s - .0800f, y - .0165f, z, .0400f, .0315f, .0325f); d = mn(d, cap(s, y, z, .060f, .0085f, 0, .0245f, .0165f, .0018f, 0, .0128f, 1.05f), .012f); d = mn(d, ell(s - .0205f, y + .0010f, az - .0072f, .0145f, .0098f, .0098f), .006f); d = mn(d, cap(s, y, z, .078f, -.0115f, 0, .0170f, .0205f, -.0112f, 0, .0072f, 1.0f), .008f); d = mn(d, ell(s - .0720f, y + .0030f, az - .0170f, .0230f, .0180f, .0135f), .012f); d = mn(d, ell(s - .0500f, y - .0245f, az - .0145f, .0150f, .0058f, .0080f), .014f); d = mn(d, ell(s - .0052f, y - .0052f, az - .0030f, .0062f, .0056f, .0058f), .0030f); return d; }
// eyes: a socket with lids, the ball itself is a mesh of its own
static const F E[3] = {.0480f, .0158f, .0178f}; static F eyes(F s, F y, F z, F d) { F ds = s - E[0], dy = y - E[1], dz = fabsf(z) - E[2], r = sqrtf(ds * ds + dy * dy + dz * dz); if (r > .04f) return d; d = mn(d, r - .0124f, .0060f); F u = (ds + .10f * dy), v = dy - .0006f - .10f * ds, o = sqrtf(u * u / (.0092f * .0092f) + v * v / ((v > 0 ? .0062f : .0058f) * (v > 0 ? .0062f : .0058f))) - 1; F hole = fmaxf(o * .0068f, -dz + .002f); d = mx(d, -hole, .0016f); return d; }
static F all(F x, F y, F z, int fine) { F s = .42f - x, az = fabsf(z), d = mn(trunk(s, y, z), head(s, y, z), .024f); if (fine && s < .14f) { d = eyes(s, y, z, d); F g = y - lipY(s); d += .0030f * expf(-g * g / (.0010f * .0010f)) * ss(.0010f, .006f, s) * ss(.063f, .052f, s); F ny = y - .0056f, nz = az - .0040f - .25f * fabsf(ny); d += .0042f * expf(-nz * nz / (.0010f * .0010f) - ny * ny / (.0026f * .0026f)) * ss(.011f, .004f, s); d += .0010f * expf(-z * z / (.0008f * .0008f)) * ss(.010f, .003f, s) * ss(-.010f, -.002f, y) * ss(.006f, .0f, y); }
  F f = fore(x, y, az, 0, 0), h = hind(x, y, az, 0, 0); d = mn(d, f, .026f); d = mn(d, h, .022f); d = mn(d, cap(s, y, z, .795f, .008f, 0, .0065f, .842f, .006f, 0, .0028f, 1), .010f); return d; }
void field(int nx, int ny, int nz, const F *lo, F H, int fine, F *o) {
#pragma omp parallel for schedule(dynamic, 2)
  for (int i = 0; i < nx; i++) for (int j = 0; j < ny; j++) for (int k = 0; k < nz; k++) o[(i * ny + j) * nz + k] = all(lo[0] + i * H, lo[1] + j * H, lo[2] + k * H, fine); }
void at(int n, const F *P, int fine, F *o) { for (int i = 0; i < n; i++) o[i] = all(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], fine); }
// what each corner belongs to: trunk and head, fore flipper with place along and across it, hind flipper likewise, height above the lips
void parts(int n, const F *P, F *o) { for (int i = 0; i < n; i++) { F x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], s = .42f - x, *q = o + i * 8; q[0] = mn(trunk(s, y, z), head(s, y, z), .024f); q[1] = fore(x, y, fabsf(z), q + 2, q + 3); q[4] = hind(x, y, fabsf(z), q + 5, q + 6); q[7] = y - lipY(s); } }
'''.replace('step_(aq)', '(aq < .98f)')
tmp = tempfile.mkdtemp(); open(f'{tmp}/s.c', 'w').write(CODE); subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', f'{tmp}/s.so', f'{tmp}/s.c', '-lm'], check=True); L = ct.CDLL(f'{tmp}/s.so'); f4 = np.ctypeslib.ndpointer(np.float32, flags='C'); it, fl = ct.c_int, ct.c_float
L.tables.argtypes = [f4]; L.field.argtypes = [it] * 3 + [f4, fl, it, f4]; L.at.argtypes = [it, f4, it, f4]; L.parts.argtypes = [it, f4, f4]; a4 = lambda a: np.ascontiguousarray(a, np.float32)
q = np.linspace(0, 1, 1025); T = np.stack([Pch(TR[:, 0], TR[:, k])(np.clip(q, TR[0, 0], TR[-1, 0])) for k in (1, 2, 3, 4)] + [q * 0]); L.tables(a4(T)); L.init()
def d_at(P, fine=1): o = np.empty(len(P), np.float32); L.at(len(P), a4(P), fine, o); return o
def grad(P, e=4e-4, fine=1): g = np.stack([d_at(P + np.eye(3)[i] * e, fine) - d_at(P - np.eye(3)[i] * e, fine) for i in range(3)], 1).astype(float); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
def skin(lo, hi, H, fine):
    n = np.ceil((np.array(hi) - lo) / H).astype(int) + 1; v = np.empty(n, np.float32); L.field(*map(int, n), a4(lo), H, fine, v); P, F, _, _ = measure.marching_cubes(v, 0, spacing=(H,) * 3); return P + np.array(lo), F
def thin(P, F, n):
    s = pyfqmr.Simplify(); s.setMesh(P, F); s.simplify_mesh(target_count=n, aggressiveness=4, preserve_border=True, verbose=0); P, F, _ = s.getMesh(); return P, F
def settle(P, fine=1, k=3):
    for _ in range(k): g = grad(P, 3e-4, fine); P = P - g * np.clip(d_at(P, fine), -.002, .002)[:, None] * .8
    return P
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------------- bones ----------------
BONES = ['mid', 'chest', 'neck2', 'neck1', 'head', 'jaw', 'loin', 'pelvis', 'armR', 'handR', 'tipR', 'armL', 'handL', 'tipL', 'footR', 'toesR', 'footL', 'toesL']; PAR = [-1, 0, 1, 2, 3, 4, 0, 6, 1, 8, 9, 1, 11, 12, 7, 14, 7, 16]
SJ = [(.115, 4, 3), (.190, 3, 2), (.265, 2, 1), (.360, 1, 0), (.500, 0, 6), (.610, 6, 7)]                    # the joints of the back, nose to tail, and the bones that meet there
O1, A1, O2, A2 = np.array([.085, -.050, .064]), np.array([-.64, -.36, .68]), np.array([-.338, .003, .0175]), np.array([-1, -.03, .13]); A1 /= np.linalg.norm(A1); A2 /= np.linalg.norm(A2)
yc = Pch(TR[:, 0], TR[:, 1]); J = np.zeros((18, 3)); J[0] = [0, 0, 0]
for s, a, b in SJ: J[a if a in (4, 3, 2, 1) else b] = [.42 - s, float(yc(np.clip(s, .085, .8))) + (.004 if s < .3 else .012), 0]
J[5] = [.42 - .073, .0015, 0]; J[8], J[9], J[10] = O1 - A1 * .012, O1 + A1 * .300 * .36, O1 + A1 * .300 * .68 + [-.018, 0, 0]; J[14], J[15] = O2, O2 + A2 * .242 * .46
for r, l in ((8, 11), (9, 12), (10, 13), (14, 16), (15, 17)): J[l] = J[r] * [1, 1, -1]
def rig(P):
    o = np.empty((len(P), 8), np.float32); L.parts(len(P), a4(P), o); s = .42 - P[:, 0]; W = np.zeros((len(P), 18)); prev = np.ones(len(P)); right = P[:, 2] >= 0
    for sj, a, b in SJ: w = smooth(sj - (.034 if sj < .3 else .048), sj + (.034 if sj < .3 else .048), s); W[:, a] += prev * (1 - w); prev = prev * w; last = b
    W[:, last] += prev; jw = smooth(.0004, -.0010, o[:, 7]) * smooth(.080, .064, s) * (P[:, 1] < .004); W[:, 5] = W[:, 4] * jw; W[:, 4] *= 1 - jw
    lf = smooth(.010, -.004, o[:, 1] - o[:, 0]) * smooth(-.02, .13, o[:, 2]); lh = smooth(.006, -.004, o[:, 4] - o[:, 0]) * smooth(-.02, .16, o[:, 5]) * (s > .74); t = o[:, 2]; b1, b2 = smooth(.24, .48, t), smooth(.56, .80, t); u = o[:, 5]; c1 = smooth(.32, .60, u); W *= (1 - np.maximum(lf, lh))[:, None]
    for m, k, f in ((right, 0, 0), (~right, 3, 2)): W[m, 8 + k] += (lf * (1 - b1))[m]; W[m, 9 + k] += (lf * b1 * (1 - b2))[m]; W[m, 10 + k] += (lf * b1 * b2)[m]; W[m, 14 + f] += (lh * (1 - c1))[m]; W[m, 15 + f] += (lh * c1)[m]
    I = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, I, 1); w /= w.sum(1, keepdims=True); return I, w, o
def paint(P, N, o):                                                              # what it is made of, for the shader: bare skin, special parts, shade, how pale the fur is
    s = .42 - P[:, 0]; y, z = P[:, 1], np.abs(P[:, 2]); bare = np.maximum(smooth(.012, -.002, o[:, 1] - o[:, 0]) * smooth(.24, .46, o[:, 2] + .06 * np.sin(z * 300)), smooth(.008, -.002, o[:, 4] - o[:, 0]) * smooth(.10, .34, o[:, 5])); nose = smooth(.0085, .0060, np.hypot(np.hypot((s - .0035) * .9, y - .0052), z * .72)); kind = np.where(nose > .5, 1, 0) / 4.; ao = np.ones(len(P))
    for h in (.004, .010, .022, .045): ao -= .30 * np.clip(1 - d_at(P + N * h) / h, 0, 1)
    pale = np.clip(.95 * smooth(.055, .015, s) * (nose < .5) + .55 * smooth(-.15, -.85, N[:, 1]) * smooth(.62, .30, s) + .40 * smooth(.20, .10, s) * smooth(.012, -.012, y), 0, 1) * (1 - bare); return np.stack([bare, kind, np.clip(ao, .12, 1), pale], 1)

# ---------------- separate pieces: eyeballs, ears, whiskers ----------------
def ball(nu, nv):
    P, N, A, F = [], [], [], []
    for sg in (1, -1):
        c = np.array([.42 - .0480, .0158, .0178]); o = len(P); m = np.array([.12, .10, 1.]); m /= np.linalg.norm(m); a = np.cross([0, 1, 0], m); a /= np.linalg.norm(a); b = np.cross(m, a)
        for i in range(nv + 1):
            th = i / nv * 1.35
            for j in range(nu): ph = j / nu * 2 * np.pi; n = np.sin(th) * (np.cos(ph) * a + np.sin(ph) * b) + np.cos(th) * m; P.append((c + n * .0112) * [1, 1, sg]); N.append(n * [1, 1, sg]); A.append([np.clip(.5 + .5 * np.sin(th) * np.cos(ph) / .98, 0, 1), 1., np.clip(.5 + .5 * np.sin(th) * np.sin(ph) / .98, 0, 1), 0])
        for i in range(nv):
            for j in range(nu): p, q_, r, t = o + i * nu + j, o + i * nu + (j + 1) % nu, o + (i + 1) * nu + j, o + (i + 1) * nu + (j + 1) % nu; F += [[p, r, q_], [q_, r, t]] if sg > 0 else [[p, q_, r], [q_, t, r]]
    return np.array(P), np.array(N), np.array(A), np.array(F), 4
def tube(path, rad, k, a, flat=1.):
    P, N, A, F = [], [], [], []; path = np.array(path, float); u = None
    for i, p in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; t /= np.linalg.norm(t); u = np.cross(t, [0, 1, 0]) if u is None else u - t * (u @ t); u /= np.linalg.norm(u); w = np.cross(t, u)
        for j in range(k): an = j / k * 2 * np.pi; d = np.cos(an) * u + np.sin(an) * w * flat; P.append(p + d * rad[i]); n = np.cos(an) * u * flat + np.sin(an) * w; N.append(n / np.linalg.norm(n)); A.append(a)
    for i in range(len(path) - 1):
        for j in range(k): p, q_, r, s = i * k + j, i * k + (j + 1) % k, (i + 1) * k + j, (i + 1) * k + (j + 1) % k; F += [[p, r, q_], [q_, r, s]]
    return P, N, A, F
def join(L_):
    P, N, A, F, o = [], [], [], [], 0
    for p, n, a, f in L_: P += list(p); N += list(n); A += list(a); F += [[x + o for x in t] for t in f]; o += len(p)
    return np.array(P), np.array(N), np.array(A), np.array(F)
def ears(k):
    L_ = []
    z = np.linspace(.01, .07, 400); z0 = z[np.argmax(d_at(np.stack([z * 0 + .42 - .0900, z * 0 + .0150, z], 1)) > 0)]
    for sg in (1, -1): b = np.array([.42 - .0900, .0150, (z0 - .0015) * sg]); d = np.array([-.80, -.42, .46 * sg]); d /= np.linalg.norm(d); g = np.array([-.04, -.10, -.22 * sg]); L_.append(tube([b - d * .004, b + d * .004, b + d * .011 + g * .002, b + d * .018 + g * .008, b + d * .024 + g * .018, b + d * .0275 + g * .026], [.0034, .0039, .0040, .0034, .0021, .0004], k, [.25, 0, .75, .1], .62))
    return (*join(L_), 4)
def whiskers(n, seg):
    r = np.random.default_rng(3); L_ = []
    for sg in (1, -1):
        for i in range(n):
            u, v = (i % 5) / 4, (i // 5) / max(1, (n - 1) // 5); s, y = .0125 + .0165 * u + r.normal(0, .0008), .0022 - .0070 * v + r.normal(0, .0004); z = .0165 - .0035 * v - .10 * abs(u - .5) * .02; l = (.030 + .042 * u) * r.uniform(.7, 1.15); d = np.array([-.10 - .75 * u, -.10 - .42 * v, .95 - .35 * u]); d /= np.linalg.norm(d); p = np.array([.42 - s, y, z]); pts = [p - d * .003]
            for j in range(1, seg + 1): t = j / seg; pts.append(p + d * l * t + np.array([-.30, -.42, -.12]) * l * t * t)
            pts = np.array(pts) * [1, 1, sg]; L_.append(tube(pts, np.linspace(.00055, .00022, seg + 1), 3, [0, .75, 1, 0]))
    return (*join(L_), 4)

def solid(body, headn, H, Hh, extra):
    P, F = skin([-.62, -.24, -.33], [.32, .14, .33], H, 0); keep = (P[F][:, :, 0] < .42 - .124).any(1); F = F[keep]; P, F = thin(P, F, body); P = settle(P, 1); P2, F2 = skin([.42 - .152, -.055, -.055], [.427, .062, .055], Hh, 1); P2, F2 = thin(P2, F2, headn); P2 = settle(P2, 1)
    c = P2[F2][:, :, 0].mean(1) > .42 - .1500; F2 = F2[c]; out = []
    for p, f in ((P, F), (P2, F2)): u = np.unique(f); m = np.full(len(p), -1); m[u] = np.arange(len(u)); p, f = p[u], m[f]; n = grad(p); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); f = f if (fn * n[f[:, 0]]).sum() > 0 else f[:, ::-1]; I, w, o = rig(p); out.append((p, n, paint(p, n, o), f, I, w))
    for p, n, a, f, b in extra: I = np.zeros((len(p), 4), int); I[:, 0] = b; w = np.zeros((len(p), 4)); w[:, 0] = 1; out.append((p, n, a, f, I, w))
    k = np.cumsum([0] + [len(o[0]) for o in out]); return [np.concatenate([o[i] for o in out]) for i in (0, 1, 2)] + [np.concatenate([o[3] + k[i] for i, o in enumerate(out)])] + [np.concatenate([o[i] for o in out]) for i in (4, 5)]
LV = [(16000, 13000, .0022, .00085, [ball(20, 7), ears(10), whiskers(13, 6)]), (5200, 3200, .0038, .0014, [ball(12, 4), ears(6)]), (1500, 700, .0060, .0024, [ball(8, 2)]), (420, 160, .0085, .0036, [])]
P, N, A, F, I, Wt, lods, no, io = [], [], [], [], [], [], [], 0, 0
for lv in LV:
    p, n, a, f, i, w = solid(*lv); fr = f.ravel(); _, first = np.unique(fr, return_index=True); perm = fr[np.sort(first)]; seen = np.full(len(p), -1); seen[perm] = np.arange(len(perm)); f = seen[fr]; P.append(p[perm]); N.append(n[perm]); A.append(a[perm]); F.append(f); I.append(i[perm]); Wt.append(w[perm]); lods.append([no, len(perm), io, len(f)]); no += len(perm); io += len(f); log('grade', lods[-1][1], 'corners', len(f) // 3, 'triangles')
P, N, A, F, I, Wt = map(np.concatenate, (P, N, A, F, I, Wt)); wq = np.floor(Wt * 255 + .5).astype(int); wq[:, 0] += 255 - wq.sum(1)
def oct16(n): n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); xy = n[:, :2].copy(); g = n[:, 2] < 0; xy[g] = (1 - np.abs(n[g][:, 1::-1])) * np.where(n[g][:, :2] >= 0, 1, -1); return np.clip(np.round(xy * 127), -127, 127).astype(np.int8)
planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes(); lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16); dd = np.diff(np.concatenate([[0], F])); zz = ((dd << 1) ^ (dd >> 63)).astype(np.uint32)
head = json.dumps(dict(n=len(P), m=len(F), lo=lo.tolist(), hi=hi.tolist(), lods=lods, joints=np.round(J, 5).tolist(), parents=PAR, bones=BONES)).encode(); head += b' ' * (-len(head) % 4)
blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + oct16(N).T.tobytes() + np.clip(np.round(A * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz) + I.astype(np.uint8).T.tobytes() + wq.astype(np.uint8).T.tobytes(); t = base64.b64encode(gzip.compress(blob, 9, mtime=0)).decode(); open(f'{OUT}/seal.mesh.txt', 'w').write(t); log(len(P), 'corners', len(F) // 3, 'triangles', len(t), 'bytes', lo, hi)
