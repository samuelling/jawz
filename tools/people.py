"""Two visitors for scale: a grown-up and a child in a raincoat, sculpted as distance fields. Metres, feet at y = 0, facing +z.
  python3 tools/people.py assets      writes assets/people.mesh.txt (attr r = part / 10, g = figure, b = occlusion)"""
import sys, numpy as np
sys.argv = [sys.argv[0], sys.argv[1] if len(sys.argv) > 1 else 'assets', '0.0014', 'none']
import importlib.util, os
spec = importlib.util.spec_from_file_location('sculpt', os.path.join(os.path.dirname(__file__), 'sculpt.py')); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
from skimage import measure
import pyfqmr, trimesh
from scipy import ndimage as ndi

def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def cap(P, a, b, ra, rb, sq=(1, 1, 1)):
    a, b = np.array(a, float), np.array(b, float); q = [(P[i] - a[i]) / sq[i] for i in range(3)]; d = [(b[i] - a[i]) / sq[i] for i in range(3)]; h = np.clip(sum(q[i] * d[i] for i in range(3)) / sum(x * x for x in d), 0, 1); return (np.sqrt(sum((q[i] - d[i] * h) ** 2 for i in range(3))) - (ra + (rb - ra) * h)) * min(sq)
def ell(P, c, r): q = np.sqrt(sum(((P[i] - c[i]) / r[i]) ** 2 for i in range(3))); return (q - 1) * min(r)

def figure(child):
    k = 1.0; lo, hi = np.array([-0.42, -0.01, -0.34]), np.array([0.46, 1.80, 0.52]); h = 0.0085
    if child: hi = np.array([0.46, 1.22, 0.60]); h = 0.0065
    ax = [np.arange(lo[i], hi[i], h) for i in range(3)]; P = np.meshgrid(*ax, indexing='ij', sparse=True); parts = {}
    if not child:                                                                         # grown-up: long dark coat, weight on the left leg, head tipped back to look up
        legs = smin(cap(P, (-.085, .92, 0), (-.095, .10, .0), .088, .052), cap(P, (.085, .92, 0), (.125, .10, .055), .088, .052), .02); parts[1] = legs
        parts[2] = np.minimum(smin(cap(P, (-.095, .045, -.03), (-.105, .040, .115), .046, .040), cap(P, (-.095, .10, -.02), (-.095, .05, 0), .045, .045), .02), smin(cap(P, (.128, .045, .03), (.165, .040, .165), .046, .040), cap(P, (.125, .10, .035), (.128, .05, .05), .045, .045), .02))
        coat = smin(cap(P, (0, 1.36, -.01), (0, .98, .0), .150, .150, (1.12, 1, .80)), cap(P, (0, 1.0, .0), (.012, .56, .008), .152, .205, (1.08, 1, .82)), .05); coat = np.maximum(coat, .565 - P[1]); sh = smin(coat, cap(P, (-.135, 1.42, -.01), (.135, 1.42, -.01), .082, .082), .06)
        arm = smin(cap(P, (-.205, 1.40, -.01), (-.262, 1.12, -.030), .064, .054), cap(P, (-.262, 1.12, -.030), (-.215, .885, .075), .054, .046), .02); arm2 = smin(cap(P, (.205, 1.40, -.01), (.268, 1.12, -.01), .064, .054), cap(P, (.268, 1.12, -.01), (.262, .86, .05), .054, .044), .02); col = cap(P, (0, 1.485, -.022), (0, 1.53, -.018), .082, .070, (1, 1, .92)); parts[3] = smin(smin(sh, np.minimum(arm, arm2), .025), col, .02)
        parts[4] = np.minimum(cap(P, (.262, .83, .055), (.264, .775, .065), .034, .026, (.7, 1, 1)), cap(P, (-.205, .85, .09), (-.198, .81, .10), .032, .028)); head = smin(ell(P, (0, 1.632, .004), (.078, .108, .096)), ell(P, (0, 1.585, .040), (.052, .062, .060)), .03); head = smin(head, cap(P, (0, 1.50, -.015), (0, 1.58, -.008), .052, .050), .02); nose = ell(P, (0, 1.625, .104), (.014, .024, .020)); parts[5] = smin(head, nose, .012)
        hair = np.maximum(ell(P, (0, 1.650, -.018), (.094, .112, .106)), -(ell(P, (0, 1.602, .085), (.080, .085, .070)))); parts[6] = smin(hair, ell(P, (0, 1.560, -.075), (.060, .060, .042)), .03)
    else:                                                                                 # child, about 1.12 m: yellow raincoat, hood down, one hand up on the glass
        parts[1] = np.minimum(cap(P, (-.062, .56, 0), (-.066, .16, .005), .062, .046), cap(P, (.062, .56, 0), (.070, .16, -.012), .062, .046)); parts[2] = np.minimum(smin(cap(P, (-.066, .22, .0), (-.066, .05, .0), .056, .050), cap(P, (-.066, .042, .0), (-.072, .042, .085), .046, .042), .02), smin(cap(P, (.070, .22, -.012), (.070, .05, -.012), .056, .050), cap(P, (.070, .042, -.012), (.082, .042, .072), .046, .042), .02))
        coat = smin(cap(P, (0, .80, 0), (0, .62, 0), .108, .128, (1.10, 1, .88)), cap(P, (0, .62, 0), (0, .44, .002), .130, .182, (1.02, 1, .88)), .04); coat = np.maximum(coat, .435 - P[1]); sh = smin(coat, cap(P, (-.085, .845, 0), (.085, .845, 0), .058, .058), .05)
        a1 = smin(cap(P, (-.130, .830, 0), (-.186, .660, .005), .050, .046), cap(P, (-.186, .660, .005), (-.176, .520, .060), .046, .044), .02); a2 = smin(cap(P, (.125, .835, .01), (.190, .800, .175), .050, .046), cap(P, (.190, .800, .175), (.175, .905, .350), .046, .042), .02); hood = np.maximum(ell(P, (0, .895, -.062), (.098, .074, .062)), -ell(P, (0, .925, -.045), (.070, .060, .046))); parts[3] = smin(smin(sh, np.minimum(a1, a2), .02), hood, .02)
        parts[4] = np.minimum(cap(P, (-.176, .490, .070), (-.172, .455, .080), .026, .022), smin(cap(P, (.173, .935, .392), (.170, .985, .405), .030, .026, (1, 1, .55)), cap(P, (.150, .955, .398), (.140, .985, .405), .010, .009), .01)); head = smin(ell(P, (0, 1.018, .004), (.076, .092, .086)), ell(P, (0, .985, .030), (.054, .052, .054)), .03); head = smin(head, cap(P, (0, .89, -.005), (0, .97, 0), .040, .040), .02); parts[5] = smin(head, ell(P, (0, 1.004, .092), (.010, .014, .012)), .01)
        hair = np.maximum(ell(P, (0, 1.034, -.014), (.091, .096, .096)), -ell(P, (0, .990, .080), (.076, .074, .068))); parts[6] = smin(hair, ell(P, (0, .955, -.070), (.066, .070, .040)), .03)
    return lo, h, {k: np.broadcast_to(v, tuple(len(a) for a in ax)) for k, v in parts.items()}

out = []
for f, target in ((0, 9000), (1, 7000)):
    lo, h, parts = figure(f); D = np.minimum.reduce(list(parts.values())); v, F, _, _ = measure.marching_cubes(D, 0.0); ms = pyfqmr.Simplify(); ms.setMesh(v.astype(np.float64), F.astype(np.int32)); ms.simplify_mesh(target_count=target, aggressiveness=4, verbose=False); v, F, _ = ms.getMesh(); F = F[:, ::-1] if trimesh.Trimesh(v, F, process=False).volume < 0 else F
    samp = lambda p: ndi.map_coordinates(D, p.T, order=1, mode='nearest'); n = np.stack([samp(v + e) - samp(v - e) for e in np.eye(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); ids = np.array(list(parts)); near = ids[np.argmin(np.stack([ndi.map_coordinates(parts[i], v.T, order=1, mode='nearest') for i in ids], 1), 1)]
    rng = np.random.default_rng(2); hit = wt = 0
    for d in rng.normal(size=(36, 3)):
        d /= np.linalg.norm(d); c = n @ d; dd = np.where((c < 0)[:, None], -d, d); c = np.abs(c); b = np.zeros(len(v), bool)
        for r in (.02, .045, .08, .13): b |= samp(v + n * (.012 / h) + dd * (r / h)) < 0
        hit = hit + b * c; wt = wt + c
    P = lo + v * h; C = np.stack([near / 10, np.full(len(v), f * 1.0), 1 - hit / wt, np.ones(len(v))], 1); out.append((np.stack([S.X0 - P[:, 0], P[:, 2], P[:, 1]], 1), F, np.stack([-n[:, 0], n[:, 2], n[:, 1]], 1), C)); print(f, len(v), len(F), P.min(0).round(2), P.max(0).round(2))
S.write('people', out)
