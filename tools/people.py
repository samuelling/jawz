"""Two visitors for scale: a grown-up and a child in a raincoat, sculpted as distance fields. Metres, feet at y = 0, facing +z.
  python3 tools/people.py assets      writes assets/people.mesh.txt (attr r = part / 10, g = figure, b = occlusion)
  and assets/crowd.mesh.txt, the plainer figures that stand about in groups. python3 tools/people.py assets crowd makes only those."""
import sys, numpy as np
sys.argv = [sys.argv[0], sys.argv[1] if len(sys.argv) > 1 else 'assets', '0.0014', 'none'] + sys.argv[2:]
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

# ---- the others: plainer, seen from across the hall, each standing in a way of its own ----
# arms: for each side the elbow and the wrist. top: how far down the jacket or coat goes. hair: short, long, bun, cap. More: a backpack, a phone held up, a child on the shoulders
def other(el, wr, top=.86, feet=((-.10, .02), (.12, -.03)), lean=0.0, hair='short', bag=False, phone=False, rider=False, wide=1.0):
    lo, hi = np.array([-0.46, -0.01, -0.40]), np.array([0.50, 2.32 if rider else 1.82, 0.72]); h = .0105; ax = [np.arange(lo[i], hi[i], h) for i in range(3)]; Q = np.meshgrid(*ax, indexing='ij', sparse=True); parts = {}
    z = lambda y: lean * max(0, (y - .92) / .5) ** 1.1; P = [Q[0] / wide, Q[1], Q[2]]; parts[1] = smin(cap(P, (-.085, .92, 0), (feet[0][0], .10, feet[0][1]), .090, .054), cap(P, (.085, .92, 0), (feet[1][0], .10, feet[1][1]), .090, .054), .02)
    shoe = lambda x, zz: smin(cap(P, (x, .045, zz - .04), (x * 1.1, .040, zz + .11), .046, .040), cap(P, (x, .10, zz), (x, .05, zz), .045, .045), .02); parts[2] = np.minimum(shoe(*feet[0]), shoe(*feet[1]))
    coat = smin(cap(P, (0, 1.36, z(1.36) - .01), (0, 1.0, z(1.0)), .148, .150, (1.12, 1, .80)), cap(P, (0, 1.0, z(1.0)), (0, top, .004), .150, .158 if top > .7 else .205, (1.08, 1, .82)), .05); coat = np.maximum(coat, top - Q[1]); sz = z(1.40) - .01
    sh = smin(coat, cap(P, (-.135, 1.42, sz), (.135, 1.42, sz), .082, .082), .06); arms = [smin(cap(P, (s * .205, 1.40, sz), e, .063, .053), cap(P, e, w, .053, .043), .02) for s, e, w in zip((-1, 1), el, wr)]; col = cap(P, (0, 1.485, z(1.48) - .022), (0, 1.53, z(1.53) - .018), .080, .068, (1, 1, .92)); parts[3] = smin(smin(sh, np.minimum(*arms), .025), col, .02)
    hands = [cap(P, w, tuple(np.array(w) + .055 * (np.array(w) - np.array(e)) / np.linalg.norm(np.array(w) - np.array(e))), .036, .030) for e, w in zip(el, wr)]; hz = z(1.6); skin = np.minimum(*hands)
    head = smin(ell(P, (0, 1.632, hz + .004), (.078, .108, .096)), ell(P, (0, 1.585, hz + .040), (.052, .062, .060)), .03); parts[5] = smin(head, cap(P, (0, 1.50, hz - .015), (0, 1.58, hz - .008), .052, .050), .02)
    H = np.maximum(ell(P, (0, 1.650, hz - .018), (.095, .112, .107)), -ell(P, (0, 1.602, hz + .085), (.080, .085, .070)))
    if hair == 'long': H = smin(H, cap(P, (0, 1.62, hz - .070), (0, 1.40, sz - .095), .072, .060, (1.3, 1, .7)), .04)
    if hair == 'bun': H = smin(H, ell(P, (0, 1.735, hz - .075), (.050, .048, .050)), .02)
    if hair == 'cap': H = np.minimum(np.maximum(ell(P, (0, 1.665, hz - .004), (.098, .108, .112)), 1.655 - Q[1]), ell(P, (0, 1.668, hz + .115), (.070, .010, .062)))
    parts[6] = H
    if bag: parts[7] = smin(cap(P, (0, 1.32, sz - .185), (0, 1.02, z(1.02) - .175), .095, .110, (1.25, 1, .72)), cap(P, (0, 1.10, z(1.1) - .24), (0, 1.02, z(1.02) - .235), .055, .060, (1.4, 1, .8)), .03)
    if phone: q = [np.abs(Q[0]) - .076, np.abs(Q[1] - 1.475) - .038, np.abs(Q[2] - .375) - .009]; parts[8] = np.maximum.reduce([np.broadcast_to(a, tuple(len(b) for b in ax)) for a in q])
    if rider:                                                                             # a child on the shoulders: none of its parts turn with the head under it
        legs = [smin(cap(P, (s * .075, 1.60, -.02), (s * .115, 1.585, .105), .058, .050), cap(P, (s * .115, 1.585, .105), (s * .105, 1.33, .135), .046, .038), .02) for s in (-1, 1)]; parts[1] = np.minimum(parts[1], np.minimum(*legs)); parts[2] = np.minimum(parts[2], np.minimum(*[cap(P, (s * .105, 1.30, .14), (s * .105, 1.285, .20), .036, .030) for s in (-1, 1)]))
        body = smin(cap(P, (0, 1.66, -.055), (0, 1.90, -.045), .108, .088, (1.08, 1, .84)), cap(P, (-.070, 1.915, -.045), (.070, 1.915, -.045), .050, .050), .04); up = [smin(cap(P, (s * .105, 1.905, -.04), (s * .17, 1.80, .04), .040, .036), cap(P, (s * .17, 1.80, .04), (s * .07, 1.755, .085), .036, .030), .02) for s in (-1, 1)]; parts[3] = np.minimum(parts[3], smin(body, np.minimum(*up), .02))
        kid = smin(ell(P, (0, 2.095, -.035), (.076, .092, .086)), cap(P, (0, 1.96, -.045), (0, 2.04, -.04), .038, .038), .03); skin = np.minimum(skin, kid); parts[7] = np.maximum(ell(P, (0, 2.112, -.053), (.091, .096, .096)), -ell(P, (0, 2.066, .042), (.076, .074, .068)))
    parts[4] = skin; return lo, h, {k: np.broadcast_to(v, tuple(len(a) for a in ax)) for k, v in parts.items()}
mir = lambda e: ((-e[0], e[1], e[2]), e); down = (.262, 1.12, -.02); dw = (.245, .87, .05); L = lambda e: (-e[0], e[1], e[2])
OTHERS = [
    dict(el=mir((.285, 1.13, -.045)), wr=mir((.175, .935, .060)), hair='short', bag=True, feet=((-.13, .02), (.13, .0))),                    # hands in pockets, a backpack
    dict(el=(L(down), (.300, 1.43, .215)), wr=(L(dw), (.330, 1.535, .465)), hair='bun', top=.80, feet=((-.08, -.02), (.10, .09))),           # points at her
    dict(el=mir((.225, 1.165, .165)), wr=mir((.085, 1.415, .325)), hair='long', phone=True, top=.84),                                        # films it
    dict(el=mir((.255, 1.265, .150)), wr=mir((.115, 1.395, .160)), hair='short', rider=True, wide=1.04, feet=((-.12, .03), (.12, -.02))),       # a child on the shoulders
    dict(el=mir((.245, 1.115, .285)), wr=mir((.070, 1.095, .400)), lean=.17, hair='cap', feet=((-.10, -.10), (.09, .03))),                    # leans on the railing
    dict(el=mir((.262, 1.12, -.035)), wr=mir((.225, .875, .045)), hair='long', top=.58, feet=((-.07, .0), (.09, .04))),                        # only looks
]

def mesh_(lo, h, parts, target, f):
    D = np.minimum.reduce(list(parts.values())); v, F, _, _ = measure.marching_cubes(D, 0.0); ms = pyfqmr.Simplify(); ms.setMesh(v.astype(np.float64), F.astype(np.int32)); ms.simplify_mesh(target_count=target, aggressiveness=4 if target > 5000 else 8, max_iterations=100 if target > 5000 else 400, verbose=False); v, F, _ = ms.getMesh(); F = F[:, ::-1] if trimesh.Trimesh(v, F, process=False).volume < 0 else F
    samp = lambda p: ndi.map_coordinates(D, p.T, order=1, mode='nearest'); n = np.stack([samp(v + e) - samp(v - e) for e in np.eye(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); ids = np.array(list(parts)); near = ids[np.argmin(np.stack([ndi.map_coordinates(parts[i], v.T, order=1, mode='nearest') for i in ids], 1), 1)]
    rng = np.random.default_rng(2); hit = wt = 0
    for d in rng.normal(size=(36, 3)):
        d /= np.linalg.norm(d); c = n @ d; dd = np.where((c < 0)[:, None], -d, d); c = np.abs(c); b = np.zeros(len(v), bool)
        for r in (.02, .045, .08, .13): b |= samp(v + n * (.012 / h) + dd * (r / h)) < 0
        hit = hit + b * c; wt = wt + c
    P = lo + v * h; C = np.stack([near / 10, np.full(len(v), f), 1 - hit / wt, np.ones(len(v))], 1); print(f, len(v), len(F), P.min(0).round(2), P.max(0).round(2)); return np.stack([S.X0 - P[:, 0], P[:, 2], P[:, 1]], 1), F, np.stack([-n[:, 0], n[:, 2], n[:, 1]], 1), C
if 'crowd' not in sys.argv: S.write('people', [mesh_(*figure(f), t, f * 1.0) for f, t in ((0, 9000), (1, 7000))])
S.write('crowd', [mesh_(*other(**o), 2600, k / 10) for k, o in enumerate(OTHERS)])
