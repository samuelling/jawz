"""Model and paint the small fish of the tank: python3 tools/fish.py [assets]     (needs numpy, scipy, opencv, pillow)

Twelve bodies, each built the same way from what sets its kind apart: the outline of back and belly, how thick it is, where eye, mouth, gill cover and
fins sit, and what it wears. Proportions follow side-on photographs and field guides, in shares of the whole length: nose at x = +0.5, tip of the tail at
-0.5, y up, z to its right.

Writes assets/fish.mesh.txt (every kind in three grades of fineness, one after another; the list of what lies where is in its head), assets/fish.webp (one
side view of each, colour, with how thin the fins are in the fourth channel) and assets/fishb.webp (green: relief, red: how much the skin is a mirror).
The page lays those side views on the bodies from the side, so a mark sits where it was painted.
"""
import base64, gzip, json, sys
import cv2, numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator as Pch
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'; ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
XM, YM = 0.53, 0.265; TW, TH, SS = 768, 384, 2                                   # each side view spans 1.06 by 0.53 body lengths
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, k: a + (b - a) * k
C = lambda *c: np.array(c, float) / 255

# ---------------- the kinds ----------------
# top, bot, wid: outline of back and belly and half the thickness, from nose to the root of the tail. eye: x, y, radius. jaw: corner of the mouth, and the
# height of the lips at the nose. gill: the hind edge of the gill cover, from top to bottom. dor, ana: fins along back and belly: from where to where, height
# at even steps from front to back, how far the tips lean back. tail: outline of its hind edge from upper to lower tip. pec: root x, y, length, width at the
# root, how it is cut (0 round, 1 pointed). pel: root x, length
K = {}
K['smith'] = dict(top=[(.5, .000), (.488, .020), (.46, .046), (.42, .078), (.35, .112), (.25, .142), (.12, .158), (0, .153), (-.10, .130), (-.20, .090), (-.27, .058), (-.315, .049)],
    bot=[(.5, -.008), (.488, -.022), (.46, -.040), (.42, -.060), (.35, -.090), (.25, -.124), (.12, -.146), (0, -.146), (-.10, -.128), (-.20, -.086), (-.27, -.054), (-.315, -.046)],
    wid=[(.5, .006), (.488, .017), (.46, .030), (.42, .042), (.35, .056), (.25, .067), (.12, .070), (0, .064), (-.10, .051), (-.20, .032), (-.27, .018), (-.315, .010)],
    eye=(.390, .030, .0300), jaw=(.448, -.020, -.004), gill=[(.315, .085), (.262, .040), (.250, -.010), (.275, -.060), (.330, -.092)], dor=(.200, -.272, [.030, .062, .074, .074, .072, .072, .080, .100, .110, .080, .022], .55), ana=(-.020, -.262, [.030, .062, .082, .100, .108, .085, .022], .50),
    tail=[(-.500, .135), (-.480, .105), (-.448, .060), (-.432, .020), (-.430, 0), (-.432, -.020), (-.448, -.060), (-.478, -.102), (-.494, -.130)], pec=(.236, -.018, .165, .040, .55), pel=(.190, .135), scale=27)
K['sen'] = dict(top=[(.5, .002), (.488, .013), (.46, .026), (.42, .041), (.35, .058), (.25, .072), (.10, .080), (-.05, .076), (-.18, .062), (-.28, .047), (-.345, .042)],
    bot=[(.5, -.008), (.488, -.017), (.46, -.028), (.42, -.042), (.35, -.058), (.25, -.074), (.10, -.084), (-.05, -.080), (-.18, -.062), (-.28, -.046), (-.345, -.041)],
    wid=[(.5, .005), (.488, .013), (.46, .021), (.42, .030), (.35, .040), (.25, .047), (.10, .050), (-.05, .046), (-.18, .033), (-.28, .019), (-.345, .010)],
    eye=(.408, .016, .0165), jaw=(.470, -.010, -.003), gill=[(.350, .046), (.306, .024), (.296, -.008), (.312, -.036), (.355, -.056)], dor=(.265, -.290, [.022, .036, .044, .048, .050, .052, .054, .056, .058, .052, .022], .60), ana=(-.010, -.280, [.022, .040, .048, .052, .054, .048, .020], .55),
    tail=[(-.488, .066), (-.496, .046), (-.500, .022), (-.500, 0), (-.500, -.022), (-.496, -.046), (-.488, -.066)], pec=(.282, -.010, .115, .030, .15), pel=(.235, .078), scale=26)
K['gar'] = dict(top=[(.5, -.004), (.490, .022), (.468, .058), (.435, .100), (.385, .140), (.310, .174), (.20, .196), (.08, .196), (-.05, .174), (-.16, .126), (-.24, .080), (-.305, .062)],
    bot=[(.5, -.018), (.490, -.038), (.468, -.060), (.435, -.085), (.385, -.112), (.310, -.144), (.20, -.176), (.08, -.186), (-.05, -.170), (-.16, -.122), (-.24, -.075), (-.305, -.058)],
    wid=[(.5, .009), (.490, .025), (.468, .041), (.435, .055), (.385, .068), (.310, .080), (.20, .088), (.08, .086), (-.05, .070), (-.16, .044), (-.24, .024), (-.305, .013)],
    eye=(.384, .052, .0260), jaw=(.452, -.026, -.011), gill=[(.300, .100), (.244, .050), (.232, -.010), (.256, -.070), (.318, -.112)], dor=(.205, -.285, [.026, .050, .060, .062, .062, .068, .092, .128, .138, .100, .030], .62), ana=(-.030, -.275, [.026, .058, .092, .128, .140, .105, .030], .55),
    tail=[(-.470, .148), (-.496, .118), (-.500, .078), (-.478, .036), (-.455, 0), (-.478, -.036), (-.500, -.078), (-.494, -.118), (-.468, -.146)], pec=(.222, -.026, .180, .054, .10), pel=(.180, .150), scale=29)
K['kid'] = {**K['gar'], 'eye': (.380, .050, .0330), 'scale': 27}
K['opal'] = dict(top=[(.5, -.012), (.490, .016), (.466, .048), (.43, .080), (.37, .114), (.28, .144), (.15, .164), (.02, .161), (-.10, .138), (-.20, .098), (-.27, .064), (-.325, .052)],
    bot=[(.5, -.034), (.490, -.050), (.466, -.066), (.43, -.084), (.37, -.108), (.28, -.133), (.15, -.152), (.02, -.153), (-.10, -.135), (-.20, -.092), (-.27, -.058), (-.325, -.048)],
    wid=[(.5, .014), (.490, .032), (.466, .047), (.43, .058), (.37, .068), (.28, .077), (.15, .081), (.02, .077), (-.10, .063), (-.20, .041), (-.27, .023), (-.325, .012)],
    eye=(.402, .030, .0240), jaw=(.462, -.040, -.026), gill=[(.318, .078), (.272, .036), (.262, -.014), (.284, -.064), (.340, -.098)], dor=(.190, -.270, [.030, .052, .060, .058, .054, .052, .064, .072, .070, .056, .020], .55), ana=(-.040, -.265, [.026, .052, .070, .074, .068, .054, .018], .50),
    tail=[(-.490, .118), (-.492, .090), (-.484, .050), (-.476, .020), (-.474, 0), (-.476, -.020), (-.484, -.050), (-.492, -.090), (-.488, -.116)], pec=(.246, -.030, .140, .042, .35), pel=(.180, .110), scale=48)
K['head'] = dict(top=[(.5, -.030), (.491, .004), (.474, .052), (.45, .098), (.415, .136), (.36, .162), (.27, .172), (.13, .168), (-.02, .152), (-.14, .120), (-.24, .083), (-.325, .065)],
    bot=[(.5, -.052), (.491, -.072), (.474, -.090), (.45, -.104), (.415, -.118), (.36, -.131), (.27, -.146), (.13, -.153), (-.02, -.142), (-.14, -.110), (-.24, -.075), (-.325, -.059)],
    wid=[(.5, .015), (.491, .034), (.474, .049), (.45, .061), (.415, .071), (.36, .080), (.27, .087), (.13, .086), (-.02, .075), (-.14, .054), (-.24, .033), (-.325, .017)],
    eye=(.392, .052, .0165), jaw=(.440, -.062, -.041), gill=[(.312, .092), (.262, .046), (.250, -.012), (.274, -.070), (.332, -.114)], dor=(.200, -.300, [.030, .050, .056, .056, .056, .060, .072, .086, .092, .078, .026], .60), ana=(-.050, -.290, [.026, .054, .074, .086, .090, .076, .024], .55),
    tail=[(-.496, .120), (-.500, .096), (-.488, .058), (-.482, .026), (-.480, 0), (-.482, -.026), (-.488, -.058), (-.500, -.096), (-.494, -.118)], pec=(.232, -.036, .150, .050, .30), pel=(.185, .120), scale=52)
K['hen'] = {**K['head'], 'top': [(.5, -.022), (.491, .004), (.474, .038), (.45, .070), (.415, .098), (.36, .125), (.27, .146), (.13, .153), (-.02, .143), (-.14, .115), (-.24, .081), (-.325, .064)], 'eye': (.396, .036, .0200)}
K['bass'] = dict(top=[(.5, -.012), (.488, .008), (.458, .030), (.41, .055), (.33, .087), (.23, .113), (.10, .125), (-.04, .116), (-.16, .089), (-.26, .061), (-.335, .051)],
    bot=[(.5, -.024), (.488, -.040), (.458, -.056), (.41, -.076), (.33, -.099), (.23, -.117), (.10, -.124), (-.04, -.113), (-.16, -.082), (-.26, -.054), (-.335, -.045)],
    wid=[(.5, .012), (.488, .027), (.458, .042), (.41, .055), (.33, .067), (.23, .075), (.10, .075), (-.04, .064), (-.16, .044), (-.26, .026), (-.335, .013)],
    eye=(.396, .024, .0230), jaw=(.402, -.052, -.020), gill=[(.290, .070), (.236, .040), (.214, .004), (.240, -.050), (.310, -.088)], dor=(.190, -.262, [.030, .060, .098, .096, .078, .060, .066, .084, .088, .070, .024], .45), ana=(-.080, -.250, [.034, .066, .080, .082, .072, .052, .018], .50),
    tail=[(-.490, .104), (-.496, .082), (-.488, .046), (-.482, .018), (-.480, 0), (-.482, -.018), (-.488, -.046), (-.496, -.082), (-.488, -.102)], pec=(.205, -.036, .135, .042, .15), pel=(.185, .112), scale=70)
K['goby'] = dict(top=[(.5, -.002), (.488, .024), (.462, .050), (.42, .072), (.35, .084), (.25, .088), (.10, .085), (-.05, .077), (-.20, .063), (-.31, .053)],
    bot=[(.5, -.026), (.488, -.040), (.462, -.050), (.42, -.058), (.35, -.064), (.25, -.073), (.10, -.080), (-.05, -.072), (-.20, -.057), (-.31, -.047)],
    wid=[(.5, .018), (.488, .038), (.462, .053), (.42, .062), (.35, .066), (.25, .063), (.10, .056), (-.05, .046), (-.20, .030), (-.31, .014)],
    eye=(.418, .038, .0270), jaw=(.430, -.028, -.014), gill=[(.290, .050), (.248, .020), (.240, -.014), (.262, -.046), (.310, -.062)], dor=(.200, -.255, [.060, .128, .138, .070, .030, .066, .086, .088, .084, .068, .024], .55), ana=(-.020, -.250, [.034, .066, .076, .076, .070, .058, .020], .50),
    tail=[(-.468, .074), (-.488, .050), (-.498, .022), (-.500, 0), (-.498, -.022), (-.488, -.050), (-.468, -.074)], pec=(.216, -.020, .140, .058, .05), pel=(.225, .115), scale=38)
K['mack'] = dict(top=[(.5, .000), (.490, .010), (.462, .024), (.41, .042), (.33, .061), (.20, .078), (.06, .083), (-.08, .073), (-.20, .050), (-.30, .026), (-.375, .012), (-.418, .010)],
    bot=[(.5, -.006), (.490, -.014), (.462, -.026), (.41, -.044), (.33, -.063), (.20, -.080), (.06, -.085), (-.08, -.075), (-.20, -.050), (-.30, -.025), (-.375, -.012), (-.418, -.010)],
    wid=[(.5, .004), (.490, .010), (.462, .020), (.41, .034), (.33, .048), (.20, .059), (.06, .061), (-.08, .052), (-.20, .035), (-.30, .019), (-.375, .011), (-.418, .006)],
    eye=(.406, .008, .0165), jaw=(.420, -.022, -.003), gill=[(.322, .040), (.282, .022), (.272, -.004), (.290, -.034), (.340, -.056)], dor=(.130, -.010, [.050, .076, .070, .052, .032, .012], .50), ana=(-.115, -.225, [.026, .044, .034, .020, .010], .60), dor2=(-.090, -.215, [.026, .044, .032, .020, .010], .60), finlets=6,
    tail=[(-.500, .130), (-.492, .100), (-.474, .058), (-.457, .022), (-.451, 0), (-.457, -.022), (-.474, -.058), (-.492, -.100), (-.498, -.130)], pec=(.262, .006, .085, .024, .75), pel=(.215, .060), scale=130)
K['salm'] = dict(top=[(.5, .000), (.490, .014), (.462, .032), (.41, .054), (.33, .079), (.22, .102), (.08, .113), (-.06, .105), (-.18, .082), (-.27, .058), (-.34, .045), (-.385, .045)],
    bot=[(.5, -.012), (.490, -.028), (.462, -.045), (.41, -.066), (.33, -.091), (.22, -.112), (.08, -.121), (-.06, -.111), (-.18, -.079), (-.27, -.051), (-.34, -.041), (-.385, -.043)],
    wid=[(.5, .006), (.490, .016), (.462, .028), (.41, .041), (.33, .053), (.22, .061), (.08, .063), (-.06, .056), (-.18, .040), (-.27, .026), (-.34, .016), (-.385, .008)],
    eye=(.420, .014, .0125), jaw=(.382, -.036, -.008), gill=[(.318, .052), (.280, .030), (.268, -.004), (.286, -.044), (.335, -.070)], dor=(.062, -.075, [.040, .088, .092, .074, .054, .030], .42), ana=(-.185, -.290, [.034, .072, .066, .046, .026], .50), dor2=(-.246, -.264, [.012, .028, .032, .022], .90),
    tail=[(-.496, .124), (-.491, .094), (-.476, .052), (-.464, .022), (-.460, 0), (-.464, -.022), (-.476, -.052), (-.491, -.094), (-.494, -.124)], pec=(.262, -.046, .100, .030, .55), pel=(-.020, .066), scale=132)
K['sabl'] = dict(top=[(.5, .000), (.490, .012), (.462, .026), (.41, .044), (.33, .064), (.22, .080), (.08, .086), (-.06, .078), (-.18, .060), (-.28, .040), (-.36, .026), (-.405, .025)],
    bot=[(.5, -.010), (.490, -.022), (.462, -.036), (.41, -.053), (.33, -.071), (.22, -.086), (.08, -.092), (-.06, -.083), (-.18, -.060), (-.28, -.037), (-.36, -.024), (-.405, -.024)],
    wid=[(.5, .005), (.490, .014), (.462, .025), (.41, .038), (.33, .050), (.22, .057), (.08, .058), (-.06, .050), (-.18, .036), (-.28, .022), (-.36, .013), (-.405, .007)],
    eye=(.412, .016, .0165), jaw=(.398, -.030, -.007), gill=[(.320, .044), (.280, .024), (.268, -.004), (.286, -.036), (.336, -.058)], dor=(.165, .000, [.042, .080, .080, .066, .050, .034, .018], .42), ana=(-.150, -.290, [.030, .054, .050, .040, .028, .016], .50), dor2=(-.135, -.290, [.030, .056, .052, .042, .032, .018], .50),
    tail=[(-.498, .120), (-.491, .092), (-.474, .054), (-.460, .022), (-.455, 0), (-.460, -.022), (-.474, -.054), (-.491, -.092), (-.496, -.120)], pec=(.250, -.018, .096, .028, .50), pel=(.198, .068), scale=150)
ORDER = ['smith', 'sen', 'gar', 'kid', 'opal', 'head', 'hen', 'bass', 'goby', 'mack', 'salm', 'sabl']; COLS = 2


class Body:
    def __init__(s, k):
        s.d = d = K[k]; s.k = k; f = lambda q: (lambda a: Pch(a[::-1, 0], a[::-1, 1]))(np.array(q, float)); s.top, s.bot, s.wid = f(d['top']), f(d['bot']), f(d['wid']); s.xr = d['top'][-1][0]; s.mid = lambda x: (s.top(x) + s.bot(x)) / 2; s.half = lambda x: (s.top(x) - s.bot(x)) / 2
        g = np.array(d['gill']); s.gill = Pch(g[::-1, 1], g[::-1, 0], extrapolate=True); s.gy = (g[-1, 1], g[0, 1]); xj, yj, y0 = d['jaw']; s.lip = lambda x: y0 + (yj - y0) * np.clip((.5 - x) / (.5 - xj), 0, 1.4) ** 1.25
    # the surface: place along it and angle about it, 0 at the back and pi at the belly
    def at(s, x, a): c, n = np.cos(a), np.sin(a); return np.stack([np.broadcast_to(x, np.shape(a)), s.mid(x) + s.half(x) * c, s.wid(x) * np.sign(n) * np.abs(n) ** 1.08 * (1 - .10 * c)], -1)
    def z(s, x, y): h = np.clip((y - s.mid(x)) / s.half(x), -1, 1); return s.wid(x) * np.sqrt(1 - h * h) ** 1.08 * (1 - .10 * h)
    # fins as sheets: u along the root, 0 to 1 from front to back, t from root to tip
    def strip(s, f, side):
        x0, x1, H, lean = f; H = Pch(np.linspace(0, 1, len(H)), H); e = s.top if side > 0 else s.bot
        def g(u, t): x = x0 + (x1 - x0) * u; h = H(u); return np.stack([x - lean * h * (t * .55 + .45 * t * t), e(x) - side * .010 + side * (h + .010) * t, np.zeros_like(u * t)], -1)
        return g
    def fan(s):
        T = np.array(s.d['tail']); q = np.linspace(0, 1, len(T)); fx, fy = Pch(q, T[:, 0]), Pch(q, T[:, 1]); yt, yb = float(s.top(s.xr)), float(s.bot(s.xr))
        def g(u, t): b = np.stack([np.full_like(u, s.xr + .012) - .016 * (1 - (2 * u - 1) ** 2), mix(yt, yb, u) * .96, np.zeros_like(u)], -1); e = np.stack([fx(u), fy(u), np.zeros_like(u)], -1); k = (t ** 1.0)[..., None]; o = b + (e - b) * k; o[..., 1] += (np.abs(e[..., 1]) > .01) * np.sign(e[..., 1]) * .10 * np.abs(e[..., 1] - b[..., 1]) * 4 * t * (1 - t) * .5; return o
        return g
    def paddle(s):
        x, y, l, w, cut = s.d['pec']
        def g(u, t): b = mix(.30, -.62, u); L = l * (1 - (.30 + .45 * cut) * u ** 1.5) * (1 - .16 * (1 - u) ** 6); return np.stack([x - .008 * u - L * np.cos(b) * t, y + (.5 - u) * w + L * np.sin(b) * t, s.z(x, y) * .92 + .007 + .010 * t * (1 - t) + .012 * t], -1)
        return g
    def vent(s):
        x, l = s.d['pel']
        def g(u, t): L = l * (1 - .42 * u) * (1 - .10 * (1 - u) ** 6); b = mix(.98, .26, u ** .9); return np.stack([x - .022 * u - L * np.cos(b * (1 - .18 * t)) * t, s.bot(x - .022 * u) + .012 - L * np.sin(b * (1 - .18 * t)) * t * .92, .010 + .008 * u + .034 * t * (1 - .3 * t)], -1)
        return g
    def lets(s):
        o = []
        for side, x0 in ((1, -.232), (-1, -.240)):
            for i in range(s.d.get('finlets', 0)): x = x0 - i * .0255; o.append((side, x))
        return o


# ---------------- models ----------------
def model(b, lv):
    nx, na, fu, ft, eu, er = [(46, 32, 20, 6, 14, 5), (22, 14, 9, 3, 8, 2), (10, 8, 4, 1, 0, 0)][lv]; d = b.d; P, N, A, F = [], [], [], []; n0 = lambda: sum(len(p) for p in P)
    def grid(p, nrm, a, close=False):
        m, n = p.shape[:2]; o = n0(); P.append(p.reshape(-1, 3)); N.append(nrm.reshape(-1, 3)); A.append(a.reshape(-1, 4)); i = np.arange(m - 1)[:, None] * n + np.arange(n if close else n - 1)[None]; j = np.arange(m - 1)[:, None] * n + (np.arange(n if close else n - 1)[None] + 1) % n; F.append(np.concatenate([np.stack([i, i + n, j], -1).reshape(-1, 3), np.stack([j, i + n, j + n], -1).reshape(-1, 3)]) + o)
    q = np.linspace(0, 1, nx); xs = .5 - (.5 - b.xr) * (q ** 1.55 * .62 + q * .38); xs[0] = .4995; xj, yj, _ = d['jaw']; th = np.linspace(0, 2 * np.pi, na, endpoint=False); ring = []; jaw = np.zeros((nx, na)); half = na // 2; lip0 = None
    for i, x in enumerate(xs):                                                    # rings of corners. In front of the corner of the mouth two rows of them run along the lips
        t = th[:half + 1].copy()
        if lv == 0:
            hm = np.clip((float(b.lip(x)) - b.mid(x)) / b.half(x), -.95, .95); am = np.arccos(hm); k = lip0 = lip0 or int(np.clip(round(am / np.pi * half - .5), 2, half - 3)); w = float(ss(xj - .07, xj - .005, x)); d_ = .055; t2 = np.interp(np.arange(half + 1), [0, k, k + 1, half], [0, am - d_, am + d_, np.pi]); t = mix(t, t2, w); jaw[i, k + 1:half + 1] = float(ss(xj - .035, xj + .022, x)); jaw[i, half + 1:] = jaw[i, 1:half][::-1]
        ring.append(np.concatenate([t, 2 * np.pi - t[1:half][::-1]]))
    ring = np.array(ring); X = np.repeat(xs[:, None], na, 1); p = np.stack([b.at(X[i], ring[i]) for i in range(nx)]); e = 1e-3
    dx = np.stack([(b.at(np.minimum(X[i] + e, .4999), ring[i]) - b.at(np.maximum(X[i] - e, b.xr), ring[i])) for i in range(nx)]); da = np.stack([b.at(X[i], ring[i] + e) - b.at(X[i], ring[i] - e) for i in range(nx)]); nr = np.cross(da, dx); nr /= np.maximum(np.linalg.norm(nr, axis=-1, keepdims=True), 1e-12); s_ = np.sign((nr * (p - np.stack([X, np.broadcast_to(b.mid(xs)[:, None], X.shape), 0 * X], -1))).sum(-1, keepdims=True)); nr *= np.where(s_ == 0, 1, s_); nr[0] = nr[0] * .4 + [.9, 0, 0]; nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    fade = ss(b.xr, b.xr + .03, X)[..., None]; p[..., 2:] *= .25 + .75 * fade; grid(p, nr, np.stack([0 * X, jaw, np.ones_like(X), 0 * X], -1), True)
    for q_, j_ in (((b.top(.4995) + b.lip(.4995)) / 2, 0.), ((b.bot(.4995) + b.lip(.4995)) / 2, 1.)):                    # the tip of the snout, closed above and below the lips
        o = n0(); P.append(np.array([[.5012, float(q_), 0]])); N.append(np.array([[1., 0, 0]])); A.append(np.array([[0, j_ * (lv == 0), 1, 0]])); own = [i for i in range(na) if (p[0, i, 1] >= float(b.lip(.4995))) == (j_ == 0)]; F.append(np.array([[i, (i + 1) % na, o] for i in range(na) if i in own or (i + 1) % na in own]))
    part = lambda k, t, ao, u: np.stack([np.full_like(u, k / 8), t, ao, u], -1)
    if eu:
        ex, ey, r = d['eye']
        for sg in (1, -1):
            c = np.array([ex, ey, float(b.z(ex, ey))]); g = np.array([-(b.z(ex + .01, ey) - b.z(ex - .01, ey)) / .02, -(b.z(ex, ey + .008) - b.z(ex, ey - .008)) / .016, 1.]) * [1, 1, 1]; m = g * [.55, .55, 1]; m /= np.linalg.norm(m); u = np.cross([0, 1, 0], m); u /= np.linalg.norm(u); w = np.cross(m, u); R, PH = np.meshgrid(np.linspace(0, 1, er + 1), np.linspace(0, 2 * np.pi, eu, endpoint=False), indexing='ij'); T = R * 1.25
            q_ = c + r * (np.sin(T)[..., None] / np.sin(1.25) * (np.cos(PH)[..., None] * u + np.sin(PH)[..., None] * w) + ((np.cos(T) - np.cos(1.25)) * .78 - .10)[..., None] * m); no = np.sin(T)[..., None] * (np.cos(PH)[..., None] * u + np.sin(PH)[..., None] * w) + (np.cos(T) + .15)[..., None] * m; no /= np.linalg.norm(no, axis=-1, keepdims=True); q_, no = q_ * [1, 1, sg], no * [1, 1, sg]; grid(q_, no, part(1, PH / (2 * np.pi), np.ones_like(R), R), True)
    def sheet(g, k, nu, nt, sg=1, ao=.55, hi=None):
        u, t = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nt + 1), indexing='ij'); q_ = g(u, t); a = g(np.minimum(u + e, 1), t) - g(np.maximum(u - e, 0), t); c = g(u, np.minimum(t + e, 1)) - g(u, np.maximum(t - e, 0)); no = np.cross(a, c); no /= np.maximum(np.linalg.norm(no, axis=-1, keepdims=True), 1e-9); no *= np.where(no[..., 2:] < 0, -1, 1); grid(q_ * [1, 1, sg], no * [1, 1, sg], part(k, t, hi(u) if hi else ao + (1 - ao) * t, u))
    cut_ = sum(map(len, F)); high = lambda q: (lambda H: lambda u: H(u) / .16)(Pch(np.linspace(0, 1, len(q[2])), q[2])); sheet(b.strip(d['dor'], 1), 2, fu, max(1, ft - 2), hi=high(d['dor'])); sheet(b.strip(d['ana'], -1), 2, max(3, fu * 2 // 3), max(1, ft - 2), hi=high(d['ana'])); sheet(b.fan(), 3, max(6, fu) if lv < 2 else 4, ft)
    if 'dor2' in d: sheet(b.strip(d['dor2'], 1), 2, max(3, fu // 2), max(1, ft - 3), hi=high(d['dor2']))
    if lv < 2:
        for side, x in b.lets(): e_ = b.top if side > 0 else b.bot; P0 = np.array([[x + .006, float(e_(x + .006)) - side * .002, 0], [x - .006, float(e_(x - .006)) + side * .013, 0], [x - .014, float(e_(x - .014)) - side * .001, 0]]); o = n0(); P.append(P0); N.append(np.tile([0, 0, 1.], (3, 1))); A.append(np.array([[2 / 8, 0, 0, .5], [2 / 8, .6, 0, .5], [2 / 8, .4, 0, .5]])); F.append(np.array([[0, 1, 2]]) + o)
    for sg in (1, -1): sheet(b.paddle(), 4, [10, 5, 2][lv], [6, 3, 1][lv], sg, .7); sheet(b.vent(), 5, [4, 2, 1][lv], [4, 2, 1][lv], sg, .7)
    P, N, A, F = np.concatenate(P), np.concatenate(N), np.concatenate(A), np.concatenate(F); ok = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) > 1e-10; cut_ = int(ok[:cut_].sum()); F = F[ok]; f = F.ravel(); _, first = np.unique(f, return_index=True); perm = f[np.sort(first)]; seen = np.full(len(P), -1); seen[perm] = np.arange(len(perm)); return P[perm], N[perm], A[perm], seen[f], cut_


# ---------------- side views ----------------
W, Hh = TW * SS, TH * SS; PX = W / (2 * XM); GX, GY = np.meshgrid(XM - (np.arange(W) + .5) / PX, YM - (np.arange(Hh) + .5) / PX)
rnd = np.random.default_rng(4)
def noise(cell, seed, oct=4, sx=1., sy=1.):
    o, a = np.zeros((Hh, W), np.float32), 1.
    for i in range(oct): r = np.random.default_rng(seed + i); w, h = max(3, int(W / PX / (cell * sx) * 2 ** i) + 3), max(3, int(Hh / PX / (cell * sy) * 2 ** i) + 3); o += a * cv2.resize(r.random((h, w)).astype(np.float32), (W, Hh), interpolation=cv2.INTER_CUBIC); a *= .55
    return (o - o.mean()) / o.std()
# scales laid like roof tiles with their free edges toward the tail. A runs from head to tail, B round the body, one scale to the unit. Gives how far back on its scale each place is (1 at the free edge), its distance from the scale's middle, and a number of the scale's own
def tiles(A_, B_, R=.80):
    best = np.full(A_.shape, 1e9); da, dd, rid = np.zeros_like(A_), np.ones_like(A_), np.zeros_like(A_); j0 = np.round(B_)
    for dj in (-1, 0, 1):
        j = j0 + dj; off = .5 * (np.mod(j, 2)); i0 = np.round(A_ - off)
        for di in (-1, 0, 1): i = i0 + di; ca = i + off; x, y = A_ - ca, (B_ - j) * .92; r = np.hypot(x * .92, y) / R; hit = (r < 1) & (ca < best); best = np.where(hit, ca, best); da = np.where(hit, x / R, da); dd = np.where(hit, r, dd); h = np.sin(i * 127.1 + j * 311.7) * 43758.5453; rid = np.where(hit, h - np.floor(h), rid)
    return da, dd, rid
def splat(g, fn, nu, nt, col, a, hgt, flip=None):                                # paint a sheet by laying down more dots than there are places, colour and thinness as functions of (u, t)
    u, t = np.meshgrid((np.arange(nu) + .5) / nu, (np.arange(nt) + .5) / nt, indexing='ij'); q = g(u, t) if flip is None else flip(u, t); c, al, h = fn(u, t); ix, iy = ((XM - q[..., 0]) * PX).astype(int), ((YM - q[..., 1]) * PX).astype(int); ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < Hh); f = (iy * W + ix)[ok]; n = np.bincount(f, minlength=W * Hh).astype(float); m = n > 0; S = lambda v: np.bincount(f, v[ok], minlength=W * Hh)[m] / n[m]; k = m.reshape(Hh, W); al_ = S(al); keep = al_ > .02
    def put(dst, v): r = dst[k]; r = np.where(keep, v, r); dst[k] = r
    for i in range(3): put(col[..., i], S(np.broadcast_to(c[..., i], al.shape)))
    put(a, al_); put(hgt, S(h)); return k
# fin rays: they fork toward the edge and are ribbed across; between them is thin skin, cut a little back at the edge
def rays(u, t, n, soft=1., spines=0.):
    q = u * n; f1 = np.abs(q - np.floor(q) - .5) * 2; w = .34 * (1 - .45 * t); r1 = 1 - ss(w * .55, w, 1 - f1 if False else np.abs(q - np.round(q)) * 2); s = np.clip((t - .38) / .5, 0, 1) * .25 * soft; d2 = np.minimum(np.abs(q - np.round(q) - s), np.abs(q - np.round(q) + s)) * 2; r2 = 1 - ss(.10, .22, d2); r = np.where(t > .38, np.maximum(r2, r1 * (1 - ss(.38, .50, t) * soft)), r1); seg = .5 + .5 * np.sin(t * 95 + np.round(q) * 1.7); edge = 1 - (.030 + .035 * spines) * (1 - np.clip(1 - np.abs(q - np.round(q)) * 2, 0, 1) ** .7); return r, seg, t < edge

def paint(k):
    b, d = Body(k), K[k]; x, y = GX, GY; xc = np.clip(x, b.xr - .02, .4999); top, bot, mid, half = b.top(xc), b.bot(xc), b.mid(xc), b.half(xc); h = (y - mid) / np.maximum(half, 1e-4); inside = (np.abs(h) <= 1.02) & (x > b.xr - .004) & (x < .5); hc = np.clip(h, -1, 1); th = np.arcsin(hc); s = .5 - x; n1, n2, n3 = noise(.10, 11), noise(.030, 21), noise(.007, 31, 3); up = ss(-.75, .75, hc)
    nl = d['scale']; L = .5 - b.xr; A_ = s / L * nl + .25 * n1 * .3; B_ = th * float(np.max(half)) * .92 / (L / nl) * (.35 + .65 * half / np.max(half)) ** .5; da, dd, rid = tiles(A_, B_); xg = b.gill(np.clip(y, *b.gy)); body = ss(.004, -.004, x - xg); face = 1 - body; ex, ey, er = d['eye']; re = np.hypot(x - ex, y - ey) / er
    edge = ss(.80, .97, dd); bloom = 1 - dd; col = np.zeros((Hh, W, 3)); al = np.ones((Hh, W)); hg = np.zeros((Hh, W)); sil = np.zeros((Hh, W)); I = lambda c: np.ones((Hh, W, 1)) * c; m_ = lambda a, c, q: a * (1 - q[..., None]) + c * q[..., None]
    small = {'mack': .10, 'salm': .30, 'sabl': .16, 'bass': .55, 'head': .75, 'hen': .75, 'opal': .8}.get(k, 1.)
    if k == 'smith':
        c = m_(I(C(118, 132, 152)), C(54, 65, 88), ss(-.55, .70, hc + .10 * n1)); c = m_(c, C(150, 160, 172), ss(-.45, -.95, hc) * .6); c *= (1 + .13 * bloom * body - .13 * edge * body + .10 * (rid - .5))[..., None]; c = m_(c, C(40, 48, 70), face * ss(-.2, .8, hc) * .45); sp = np.zeros((Hh, W)); r = np.random.default_rng(8)
        for _ in range(150): px, py, q = r.uniform(-.31, .06), r.uniform(-.55, .97), r.uniform(.0030, .0056); py = float(b.mid(px)) + py * float(b.half(px)); sp = np.maximum(sp, ss(q * 1.25, q * .8, np.hypot(x - px, y - py)) * (.35 + .65 * float(ss(.10, -.10, px))))
        c = m_(c, C(16, 18, 26), sp * .92); sil += .40 * ss(.5, -.4, hc); fin = (C(58, 68, 92), C(92, 106, 134), C(30, 34, 48)); iris = 0
    elif k == 'sen':
        c = m_(I(C(238, 206, 146)), C(196, 122, 62), ss(-.35, .55, hc + .08 * n1)); c = m_(c, C(122, 72, 42), ss(.55, 1.0, hc) * .75); c = m_(c, C(214, 118, 48), (1 - ss(.10, .42, np.abs(dd - .30))) * body * ss(-.8, .1, hc) * .55); c *= (1 - .09 * edge * body + .06 * (rid - .5) * body)[..., None]; q = ss(.070, .054, np.hypot((x - b.xr + .012) * .95, y * 1.0)); c = m_(c, C(14, 12, 14), q); str_ = ss(.55, .85, np.sin((y * 1.0 + .25 * (x - .36)) * 330 + n2 * .7)) * face * ss(.385, .36, x) * ss(.85, .6, np.abs(hc)); c = m_(c, C(92, 116, 168), str_ * .8); c = m_(c, C(176, 84, 44), ss(.5, .8, np.sin((y + .25 * (x - .36)) * 330 + 3.1 + n2 * .7)) * face * ss(.385, .36, x) * .5); sil += .22 * ss(.3, -.6, hc); fin = (C(222, 140, 70), C(244, 196, 128), C(170, 88, 44)); iris = 1
    elif k in ('gar', 'kid'):
        c = m_(I(C(255, 122, 14)), C(250, 82, 6), ss(-.7, .8, hc + .10 * n1)); c = m_(c, C(255, 158, 44), ss(-.35, -1, hc) * .55); c *= (1 + .06 * bloom * body - .10 * edge * body + .07 * (rid - .5) * body + .022 * n2)[..., None]; c = m_(c, C(255, 170, 84), face * ss(.44, .49, x) * .5)
        if k == 'kid':
            c = m_(c, C(226, 52, 10), np.full_like(x, .45)); sp = np.zeros((Hh, W)); r = np.random.default_rng(3); pts = []
            for _ in range(900):
                px, py = r.uniform(-.27, .43), r.uniform(-.55, .96); py = float(b.mid(px)) + py * float(b.half(px)); q = r.uniform(.0055, .0125) * (1.25 if py > .06 else .85)
                if all(np.hypot(px - a, py - b_) > 2.5 * (q + c_) for a, b_, c_ in pts) and r.random() < .30 + 3.2 * max(0, py): pts.append((px, py, q)); sp = np.maximum(sp, ss(q * 1.15, q * .75, np.hypot(x - px, y - py)))
            c = m_(c, C(40, 150, 255), sp); sil += sp * .35
        sil += .10; fin = (C(252, 96, 8), C(255, 140, 34), C(255, 176, 70)) if k == 'gar' else (C(238, 72, 10), C(255, 120, 30), C(50, 140, 255)); iris = 2
    elif k == 'opal':
        c = m_(I(C(156, 160, 124)), C(74, 88, 60), ss(-.55, .75, hc + .14 * n1)); c = m_(c, C(184, 184, 156), ss(-.55, -1, hc) * .55); c *= (1 + .10 * bloom * body - .22 * edge * body + .14 * (rid - .5) * body)[..., None]; c = m_(c, C(60, 74, 58), face * ss(-.4, .6, hc) * .35)
        for px, py, q in ((.030, .118, .0125), (-.045, .112, .0070)): c = m_(c, C(236, 232, 196), ss(q * 1.35, q * .75, np.hypot((x - px) * .8, y - py) + .0016 * n2))
        c = m_(c, C(196, 196, 172), ss(.020, .010, np.abs(x - .462 + .25 * (y + .01))) * ss(-.02, .03, y) * .55); sil += .28 * ss(.6, -.5, hc); fin = (C(72, 82, 60), C(118, 128, 96), C(48, 54, 42)); iris = 3
    elif k == 'head':
        w = .020 * n1 * .6 + (rid - .5) * .022; red = m_(I(C(206, 92, 78)), C(168, 38, 34), ss(-.7, .6, hc + .1 * n1)); blk = m_(I(C(44, 40, 46)), C(20, 19, 25), ss(-.6, .6, hc)); q1 = ss(.185, .245, x + w + .05 * hc); q2 = ss(-.075, -.135, x + w - .03 * hc); c = m_(m_(red, blk, q1), blk, q2); c *= (1 + .14 * bloom * body - .20 * edge * body + .14 * (rid - .5) * body)[..., None]; ch = ss(-.078, -.092, y - .10 * (x - .45) + .003 * n2) * ss(.345, .385, x); c = m_(c, C(232, 226, 214), ch); sil += .12; fin = (C(26, 24, 30), C(52, 48, 56), C(14, 13, 17)); iris = 4
    elif k == 'hen':
        c = m_(I(C(224, 152, 132)), C(170, 78, 68), ss(-.7, .7, hc + .12 * n1)); c *= (1 + .10 * bloom * body - .15 * edge * body + .12 * (rid - .5) * body + .035 * n2)[..., None]; ch = ss(-.070, -.086, y - .10 * (x - .45) + .003 * n2) * ss(.345, .385, x); c = m_(c, C(238, 230, 216), ch); sil += .14; fin = (C(150, 66, 62), C(200, 120, 108), C(84, 34, 38)); iris = 4
    elif k == 'bass':
        c = m_(I(C(206, 200, 172)), C(98, 92, 62), ss(-.75, .45, hc + .16 * n1)); c = m_(c, C(66, 62, 44), ss(.45, 1, hc) * .55); c = m_(c, C(58, 54, 38), ss(.35, 1.5, n2 + .4 * n1) * ss(-.75, .2, hc) * .55); r = np.random.default_rng(5); q = np.zeros((Hh, W))
        for i in range(9):
            for j, hy in enumerate((.66, .30)): px = .20 - i * .055 + r.uniform(-.008, .008) + .02 * j; py = float(b.mid(px)) + hy * float(b.half(px)); q = np.maximum(q, ss(1.25, .75, np.maximum(np.abs(x - px) / .0165, np.abs(y - py) / (.017 - .004 * j)) + .22 * n2) * (.95 - .35 * j))
        c = m_(c, C(196, 194, 160), q * .72); c *= (1 + .10 * (da * .5) * body - .10 * edge * body)[..., None]; sil += .30 * ss(.2, -.7, hc); fin = (C(112, 102, 62), C(176, 164, 104), C(74, 68, 44)); iris = 5
    elif k == 'goby':
        c = m_(I(C(255, 96, 44)), C(246, 46, 18), ss(-.8, .5, hc + .1 * n1)); q = np.zeros((Hh, W)); e_ = np.zeros((Hh, W))
        for px, w_ in ((.330, .017), (.225, .018), (.120, .016), (.020, .013), (-.070, .009), (-.145, .006)): u = np.abs(x - px - .018 * hc * hc - .004 * n1 * .5); q = np.maximum(q, ss(w_, w_ * .62, u)); e_ = np.maximum(e_, ss(w_ * 1.75, w_ * 1.05, u))
        v = ss(.0135, .0085, np.abs(y - .040 - .30 * (x - .42) * 0 - .010 * np.sin((x - .42) * 30))) * ss(.36, .40, x); q = np.maximum(q, v); q = np.maximum(q, ss(1.75, 1.40, re)); c = m_(c, C(120, 14, 34), e_ * (1 - q) * .75); c = m_(c, C(34, 96, 255), q); c = m_(c, C(110, 190, 255), q * ss(.2, 1.2, n2) * .5); sil += q * .45 + .05; fin = (C(250, 74, 30), C(255, 128, 70), C(60, 120, 255)); iris = 6
    elif k == 'salm':
        ln = .16 + .10 * n1 * .25; back = ss(ln - .22, ln + .30, hc); c = m_(I(C(212, 218, 222)), C(58, 84, 98), back); c = m_(c, C(26, 44, 58), ss(.55, 1, hc) * .8); c = m_(c, C(236, 232, 226), ss(-.45, -.95, hc) * .7); c *= (1 + .10 * bloom * body - .12 * edge * body + .10 * (rid - .5) * body)[..., None]; r = np.random.default_rng(6); q = np.zeros((Hh, W))
        for _ in range(330):
            px = r.uniform(-.385, .44); hy = r.uniform(.30, 1.) if px > -.2 else r.uniform(.05, 1.); py = float(b.mid(px)) + hy * float(b.half(px)); u = r.uniform(.0022, .0050); an = r.uniform(0, 3.1); dx, dy = x - px, y - py; q = np.maximum(q, ss(1.15, .70, np.hypot((dx * np.cos(an) + dy * np.sin(an)) / u, (dy * np.cos(an) - dx * np.sin(an)) / (u * .62)) + .18 * n2) * (.45 + .55 * hy))
        c = m_(c, C(16, 20, 26), q * .92); sil += ss(.34, -.02, hc - ln) * .82 + .12; c = m_(c, C(120, 132, 140), face * ss(.2, -.1, hc) * .35); fin = (C(72, 84, 92), C(134, 144, 148), C(38, 46, 54)); iris = 7
    elif k == 'sabl':
        back = ss(-.25, .55, hc + .12 * n1); c = m_(I(C(138, 142, 140)), C(44, 50, 52), back); c = m_(c, C(22, 27, 30), ss(.5, 1, hc) * .65); c = m_(c, C(182, 182, 176), ss(-.40, -.95, hc) * .75); c = m_(c, C(92, 100, 98), ss(.55, 1.5, n2 * .8 + .5 * n1) * ss(-.35, .25, hc) * .40); c *= (1 + .05 * (rid - .5) * body - .07 * edge * body)[..., None]; sil += .30 * ss(.35, -.35, hc) + .08; fin = (C(44, 50, 52), C(104, 110, 108), C(26, 30, 32)); iris = 5
    else:
        ln = -.02 + .10 * n1 * .25; back = ss(ln - .16, ln + .14, hc); c = m_(I(C(214, 222, 226)), C(22, 82, 92), back); c = m_(c, C(14, 46, 66), ss(.45, 1, hc) * .7); q = s * 31 + .34 * np.sin(th * 7.5 + s * 23) + .16 * n1 + .10 * n2; bar = ss(-.05, .40, np.sin(q * 6.2832) + .18 * n2) * ss(-.12, .10, hc) * ss(.385, .33, x) * ss(b.xr, b.xr + .06, x); c = m_(c, C(6, 18, 30), bar * .92); c = m_(c, C(96, 108, 116), ss(1.15, 1.9, n2 + .2) * ss(.0, -.2, hc) * ss(-.9, -.5, hc) * .55); c = m_(c, C(232, 214, 150), ss(.13, .02, np.abs(hc + .06)) * .22); c = m_(c, C(196, 206, 212), face * ss(.10, -.10, hc) * .6); c *= (1 + .03 * (rid - .5) * 2)[..., None]; sil += ss(.12, -.12, hc - ln) * .95 + .10; fin = (C(52, 70, 78), C(120, 134, 138), C(30, 40, 46)); iris = 7
    c *= (1 + .028 * n3)[..., None]
    # head: no scales on the snout; gill cover with its two edges, lips, nostril, the line of pores along the flank
    rel = .46 + small * .20 * (da - .15) * body * ss(1.0, .86, np.abs(hc)) + .020 * n3 * .4 + (.10 * small * (da - .15) * face * ss(.42, .30, x)); gd = (x - xg); lipd = y - b.lip(np.minimum(x, .5)); xj, yj, _ = d['jaw']; mouth = ss(xj - .010, xj + .004, x)
    in_g = ss(b.gy[0] - .010, b.gy[0] + .015, y) * ss(b.gy[1] + .012, b.gy[1] - .012, y); rel += .16 * np.exp(-np.clip(gd, 0, None) / .020) * (gd > 0) * in_g; dark = 1 - .34 * (.6 + .4 * n1.clip(-1, 1)) * np.exp(-(np.minimum(gd, 0) / .0048) ** 2) * (gd <= .001) * in_g - .20 * np.exp(-np.clip(-gd, 0, None) / .022) * (gd <= 0) * in_g
    pg = ex - .062 - .045 * np.clip((y + .01) / .08, -1, 1) ** 2 * -1 - .012; gp = x - (pg + .030 * np.clip(np.abs(y - (ey - .035)) / .06, 0, 1.4) ** 2); in_p = ss(.075, .050, np.abs(y - (ey - .040))); rel += .07 * np.exp(-np.clip(gp, 0, None) / .014) * (gp > 0) * in_p * face; dark *= 1 - .22 * np.exp(-(np.minimum(gp, 0) / .004) ** 2) * (gp <= 0) * in_p * face
    lw = .0032; dark *= 1 - .93 * np.exp(-(lipd / lw) ** 2) * mouth; rel += .13 * np.exp(-((np.abs(lipd) - .0095) / .0055) ** 2) * mouth; ns = np.hypot((x - ex - .046) * 1.0, (y - ey - .004) * 1.5); dark *= 1 - .75 * ss(.0042, .0022, ns); rel -= .12 * ss(.005, .002, ns)
    ll = float(b.half(.1)) * .36; ly = b.mid(xc) + b.half(xc) * mix(.62, .0, ss(.24, b.xr + .06, x)); q = np.exp(-((y - ly) / .0024) ** 2) * body * ss(b.xr, b.xr + .02, x) * (.55 + .45 * np.sin(A_ * 6.2832)); rel += .06 * q * small; dark *= 1 - .20 * q * (k != 'mack')
    dark *= 1 - .45 * ss(1.55, 1.02, re) * (re > .98); rel += .10 * np.exp(-((re - 1.12) / .10) ** 2); c = m_(c, C(8, 8, 9), ss(1.04, .98, re)); dark *= 1 - .20 * ss(.93, 1.0, np.abs(hc)); c *= dark[..., None]
    fold = lambda a: np.where(inside[..., None] if a.ndim == 3 else inside, a, 0); col, hg, sil, al = fold(c), fold(rel), fold(sil), np.where(inside, 1., 0.)
    # fins, laid down after the body but kept off it, except for the roots
    base, thin, rim = fin; bk = inside & (x > b.xr + .010)
    def skin(n, spine=0, dusk=None, thick=.86, clear=.46):
        def f(u, t):
            r, seg, on = rays(u, t, n, 1 - spine, spine); q = np.sin(np.floor(u * n + .5) * 78.233) * 43758.5; q -= np.floor(q); cc = mix(thin * (.94 + .12 * q)[..., None], base, np.clip(r * .85 + (1 - t) ** 3 * .6, 0, 1)[..., None]) * (1 - .10 * seg * r * ss(.2, .5, t))[..., None]; cc = mix(cc, rim, (ss(.80, .98, t) * .7)[..., None]); cc *= (.62 + .38 * ss(0, .16, t))[..., None]
            if dusk is not None: cc = dusk(u, t, cc)
            return np.clip(cc, 0, 1), np.where(on, np.maximum(clear + (thick - clear) * np.clip(r + ss(.22, 0, t), 0, 1), ss(.22, .06, t)), 0.), .42 + .26 * r
        return f
    def salmon(u, t, cc): r = np.random.default_rng(21); q = np.zeros_like(u); [q.__setitem__(slice(None), np.maximum(q, ss(.045, .024, np.hypot((u - a) * 1.5, (t - b_) * .55)))) for a, b_ in zip(r.uniform(.02, .98, 46), r.uniform(.05, .92, 46))]; return mix(cc, C(18, 22, 28), (q * .85)[..., None])
    layers = [(b.strip(d['dor'], 1), skin({'mack': 11, 'goby': 24, 'sen': 22, 'salm': 13, 'sabl': 19}.get(k, 26), .30 if k != 'salm' else 0, salmon if k == 'salm' else None), 2600, 420), (b.strip(d['ana'], -1), skin({'mack': 12, 'goby': 13, 'salm': 16, 'sabl': 18}.get(k, 15)), 1700, 420), (b.fan(), skin(18 if k != 'mack' else 24, clear=.40), 1700, 900)]
    fan_, tint = layers[2][1], cv2.GaussianBlur(col[:, int((XM - (b.xr + .022)) * PX)].astype(np.float32), (1, 31), 0).reshape(Hh, 3)
    def rooted(f):
        def g(u, t): cc, a_, h_ = f(u, t); y_ = b.fan()(u, t)[..., 1] * ss(.6, 0, t) + (1 - ss(.6, 0, t)) * mix(float(b.top(b.xr)), float(b.bot(b.xr)), u) * .9; iy = np.clip((YM - np.clip(y_, float(b.bot(b.xr)) * .9, float(b.top(b.xr)) * .9)) * PX, 0, Hh - 1).astype(int); return mix(tint[iy] * .92, cc, ss(.02, .42, t)[..., None]), a_, h_
        return g
    layers[2] = (layers[2][0], rooted(fan_), 1700, 900)
    if 'dor2' in d: layers.append((b.strip(d['dor2'], 1), skin(12), 900, 260))
    if k == 'smith':
        def dots(u, t, cc): r = np.random.default_rng(12); q = np.zeros_like(u); [q.__setitem__(slice(None), np.maximum(q, ss(.030, .016, np.hypot((u - a) * 1.6, (t - b_) * .45)))) for a, b_ in zip(r.uniform(.45, 1, 70), r.uniform(.02, .85, 70))]; return mix(cc, C(18, 20, 28), (q * .85)[..., None])
        layers[0] = (layers[0][0], skin(26, .30, dots), 2600, 420)
    if k == 'salm': layers[2] = (layers[2][0], rooted(skin(19, 0, salmon, clear=.52)), 1700, 900)
    if k == 'sen': layers[2] = (layers[2][0], rooted(skin(16, 0, lambda u, t, cc: mix(cc, C(14, 12, 14), (ss(.60, .34, t + .25 * np.abs(u - .5)))[..., None]))), 1500, 900)
    if k == 'goby': layers[1] = (layers[1][0], skin(13, 0, lambda u, t, cc: mix(cc, C(50, 110, 255), (ss(.12, .05, np.abs(t - .55)) * .7)[..., None])), 1700, 420)
    if k == 'bass': layers[2] = (layers[2][0], rooted(skin(18, 0, lambda u, t, cc: mix(cc, C(60, 56, 38), (ss(.3, .7, np.sin(u * 40 + 7 * np.sin(t * 9)) * np.sin(t * 21)) * .5)[..., None]))), 1700, 900)
    keep = [col.copy(), al.copy(), hg.copy(), sil.copy()]
    for g, fn, nu, nt in layers: splat(g, fn, nu, nt, col, al, hg)
    for a, o in zip((col, al, hg, sil), keep): a[bk] = o[bk]
    for side, xf in b.lets():
        e_ = b.top if side > 0 else b.bot; tri = np.array([[xf + .006, float(e_(xf + .006)) - side * .002], [xf - .006, float(e_(xf - .006)) + side * .013], [xf - .014, float(e_(xf - .014)) - side * .001]]); pts = np.stack([(XM - tri[:, 0]) * PX, (YM - tri[:, 1]) * PX], 1); m = np.zeros((Hh, W), np.uint8); cv2.fillConvexPoly(m, np.round(pts * 16).astype(np.int32), 1, shift=4); m = (m > 0) & ~inside; col[m] = base; al[m] = .8; hg[m] = .5
    # the paired fins have corners of the sheet to themselves: the pectoral above the head, the pelvic below it
    def box(x0, y0, x1, y1): return lambda u, t: np.stack([mix(x0, x1, t), mix(y0, y1, u), 0 * u], -1)
    splat(None, skin(14, clear=.34, thick=.72), 900, 1100, col, al, hg, box(.255, .255, .525, .180)); splat(None, skin(7, .15, clear=.5), 700, 1000, col, al, hg, box(.255, -.200, .525, -.255))
    a = np.clip(al, 0, 1); full = a > .02; f8 = lambda v: np.clip(v * 255, 0, 255).astype(np.float32)
    # fringe: spread the colours outward so that nothing dark seeps in from outside at the smaller sizes
    c2, w2 = col * full[..., None], full.astype(np.float32); cc, ww = c2.astype(np.float32), w2.copy(); hh = (hg * full).astype(np.float32); sh = (sil * full).astype(np.float32)
    for r in (3, 7, 15, 31, 63): k_ = (r, r); bc, bw = cv2.blur(cc, k_), cv2.blur(ww, k_); q = (ww < .01) & (bw > 1e-4); cc[q] = bc[q] / bw[q][:, None]; hh[q] = (cv2.blur(hh, k_))[q] / bw[q]; ww[q] = 1
    dn = lambda v: cv2.resize(v, (TW, TH), interpolation=cv2.INTER_AREA); return np.dstack([dn(f8(cc)), dn(f8(a))]), np.dstack([dn(f8(np.clip(sh, 0, 1))), dn(f8(np.clip(hh, 0, 1))), np.zeros((TH, TW), np.float32)]), iris


if __name__ == '__main__':
    names = [k for k in ORDER if not ONLY or k in ONLY]; rows = -(-len(ORDER) // COLS); at, bt = np.zeros((rows * TH, COLS * TW, 4), np.uint8), np.zeros((rows * TH, COLS * TW, 3), np.uint8); at[..., :3] = 90; kinds = {}
    P, N, A, F, off, list_ = [], [], [], [], 0, {}
    for i, k in enumerate(ORDER):
        if k not in names: continue
        r, c = divmod(i, COLS); ca, cb, iris = paint(k); at[r * TH:(r + 1) * TH, c * TW:(c + 1) * TW] = np.round(ca); bt[r * TH:(r + 1) * TH, c * TW:(c + 1) * TW] = np.round(cb); b = Body(k); d = K[k]; lods = []
        for lv in range(3): p, n, a, f, cut_ = model(b, lv); lods.append([off, len(p), sum(map(len, F)), len(f), cut_ * 3]); P.append(p); N.append(n); A.append(a); F.append(f); off += len(p)
        px, py = d['pec'][:2]; list_[k] = dict(lod=lods, tile=[c, r], iris=iris, pec=[round(float(v), 4) for v in (px, py, b.z(px, py) * .92 + .007)], jaw=[round(v, 4) for v in d['jaw'][:2]], eye=[round(v, 4) for v in d['eye']]); print(k, [l[1] for l in lods], [l[3] // 3 for l in lods])
    P, N, A = np.concatenate(P), np.concatenate(N), np.concatenate(A); F = np.concatenate(F)
    def oct16(n): n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); xy = n[:, :2].copy(); g = n[:, 2] < 0; xy[g] = (1 - np.abs(n[g][:, 1::-1])) * np.where(n[g][:, :2] >= 0, 1, -1); return np.clip(np.round(xy * 127), -127, 127).astype(np.int8)
    planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes(); lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16); dd = np.diff(np.concatenate([[0], F])); zz = ((dd << 1) ^ (dd >> 63)).astype(np.uint32)
    head = json.dumps(dict(n=len(P), m=len(F), lo=lo.tolist(), hi=hi.tolist(), grid=[COLS, rows], kinds=list_)).encode(); head += b' ' * (-len(head) % 4); blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + oct16(N).T.tobytes() + np.clip(np.round(A * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz)
    t = base64.b64encode(gzip.compress(blob, 9, mtime=0)).decode(); open(f'{OUT}/fish.mesh.txt', 'w').write(t); Image.fromarray(at, 'RGBA').save(f'{OUT}/fish.webp', quality=84, method=6, alpha_quality=80, exact=True); Image.fromarray(bt, 'RGB').save(f'{OUT}/fishb.webp', quality=82, method=6)
    import os; print(len(P), 'corners', len(F) // 3, 'triangles', len(t), 'bytes; pictures', os.path.getsize(f'{OUT}/fish.webp'), os.path.getsize(f'{OUT}/fishb.webp')); cv2.imwrite('/tmp/fish_a.png', cv2.cvtColor(at, cv2.COLOR_RGBA2BGRA)); cv2.imwrite('/tmp/fish_b.png', bt[..., ::-1])
