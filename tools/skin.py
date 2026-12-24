"""Paint the shark's flanks: assets/skin.jpg, both sides stacked, 1 texel = 1/3072 body length. s runs 0..1, height -0.16..0.168.

R = tone (0.5 is neutral): clouds, spots, bruised and rubbed patches.
G = how far above the line where dark back meets white belly, in body lengths: 0.5 is on the line, 0 and 1 are 0.025 below and above it.
    src/skin.js frays that line with finer noise, so its edge stays sharp however close the camera comes.
B = marks (0.5 is none): above it pale scars, below it dark creases and scratches. Pups are drawn with fewer of them.

Pores, gill openings, nostrils, the eye and the grain of the skin are not here: the shader draws them."""
import sys, time
import cv2, numpy as np
from scipy.interpolate import PchipInterpolator
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'; W = 3072; HLO, HHI = -0.160, 0.168; HT = int((HHI - HLO) * W)
px = lambda s: s * W; py = lambda h: (HHI - h) * W

def noise(cell_s, cell_h, seed):
    r = np.random.default_rng(seed); w, h = max(2, int(1 / cell_s) + 2), max(2, int((HHI - HLO) / cell_h) + 2)
    n = cv2.resize(r.random((h, w)).astype(np.float32), (W, HT), interpolation=cv2.INTER_CUBIC); return (n - n.mean()) / n.std()

def fbm(c, seed, o=5, stretch=1.0, gain=0.55):
    a, t, tot = 1.0, np.zeros((HT, W), np.float32), 0
    for i in range(o): t += a * noise(c * stretch / 2 ** i, c / 2 ** i, seed + i); tot += a * a; a *= gain
    return t / np.sqrt(tot)

S = (np.arange(W) + 0.5) / W; Hh = HHI - (np.arange(HT) + 0.5) / W; SS, HH = np.meshgrid(S, Hh)
# height of the colour line along the body. It dips to the nostril, runs just above the lip, lifts behind the corner of the mouth and drops at the last gills
LINE = np.array([(0, -0.0060), (0.012, -0.0066), (0.022, -0.0078), (0.029, -0.0085), (0.0335, -0.0128), (0.039, -0.0118), (0.046, -0.0098), (0.058, -0.0105), (0.072, -0.0112), (0.0875, -0.0108), (0.105, -0.0090), (0.125, -0.0072), (0.150, -0.0052), (0.178, -0.0038), (0.200, -0.0046), (0.217, -0.0085),
                 (0.236, -0.0200), (0.252, -0.0370), (0.266, -0.0500), (0.300, -0.0525), (0.335, -0.0490), (0.360, -0.0365), (0.385, -0.0300), (0.440, -0.0272), (0.550, -0.0245), (0.640, -0.0145), (0.745, -0.0050), (0.800, -0.0010), (1.0, -0.001)]); LN = PchipInterpolator(*LINE.T)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def side(seed):
    r = np.random.default_rng(seed); ln = LN(S)[None, :]; big, mid, fine = fbm(0.090, seed, 4), fbm(0.022, seed + 20, 4), fbm(0.006, seed + 40, 3)
    # ---- the line: long lobes along the flank, close to straight on the head ----
    wob = smooth(0.12, 0.30, S)[None, :]; d = HH - ln + wob * 0.0032 * fbm(0.045, seed + 80, 3, 1.4)
    tail = smooth(0.798, 0.806, SS + 0.10 * (HH + 0.012)); patch = 0.012 * (np.hypot((SS - 0.826 + 0.55 * (HH + 0.03)) / 0.020, (HH + 0.030) / 0.021) - 1.0); patch = np.where(HH > -0.006, 0.02, patch); d = d * (1 - tail) + patch * tail      # the tail is dark but for one freckled patch at the root of its lower lobe
    # ---- tone ----
    t = 0.5 + 0.042 * big + 0.034 * mid + 0.012 * fine; t += 0.012 * fbm(0.0040, seed + 120, 3, 8.0); t -= 0.06 * np.clip((HH - 0.115) / 0.05, 0, 1) * (SS < 0.6) + 0.03 * tail
    P = lambda s, h: (int(round(px(s) * 16)), int(round(py(h) * 16))); rub, spot, mark = (np.zeros((HT, W), np.float32) for _ in range(3))
    for _ in range(26):                                                                           # rubbed and bruised patches, a little lighter or darker, with soft uneven edges
        s, h = r.uniform(0.03, 0.80), 0; h = LN(s) + r.uniform(0.002, 0.075); a, b = r.gamma(3, 0.0032), r.gamma(3, 0.0018); cv2.ellipse(rub, P(s, h), (int(a * W * 16), int(b * W * 16)), r.uniform(-30, 30), 0, 360, float(r.choice([1, 1, -1]) * r.uniform(0.3, 1.0)), -1, cv2.LINE_AA, 4)
    rub = cv2.GaussianBlur(rub, (0, 0), 9) * (0.7 + 0.45 * mid)
    for _ in range(520):                                                                          # small dark spots, thickest low on the flank
        s = 0.06 + 0.74 * r.random(); h = LN(s) + (r.random() ** 1.5) * 0.095 - 0.003; rad = min(r.gamma(2.0, 0.00036), 0.0026); cv2.circle(spot, P(s, h), int(rad * W * 16), float(r.uniform(0.15, 0.8)), -1, cv2.LINE_AA, 4)
    for _ in range(16):                                                                           # a few larger ones stranded in the white behind the jaw and by the gills
        s = r.uniform(0.17, 0.33); h = LN(s) - r.uniform(0.004, 0.016); q = r.uniform(0.0008, 0.0026)
        for k in range(5): cv2.circle(spot, P(s + r.normal(0, q * 0.7), h + r.normal(0, q * 0.5)), int(q * r.uniform(0.4, 0.9) * W * 16), float(r.uniform(0.8, 1.6)), -1, cv2.LINE_AA, 4)
    spot = cv2.GaussianBlur(spot, (0, 0), 1.0); t = t + 0.055 * rub - 0.15 * spot
    # ---- marks ----
    def stroke(img, s, h, ang, L, w, v, bend=0.0, n=16):
        pts = []; a = ang
        for i in range(n): pts.append((s, h)); s += np.cos(a) * L / n; h += np.sin(a) * L / n; a += bend / n
        for i in range(n - 1): cv2.line(img, P(*pts[i]), P(*pts[i + 1]), float(v * np.sin(np.pi * (i + 0.8) / n) ** 0.5), max(1, int(round(w * W))), cv2.LINE_AA, 4)
    pale, dark = (np.zeros((HT, W), np.float32) for _ in range(2))
    for _ in range(95): s = r.beta(1.4, 3.0) * 0.80; h = LN(s) + r.random() ** 0.8 * 0.085; stroke(pale, s, h, r.normal(-0.1, 0.55) + (np.pi if r.random() < 0.5 else 0), r.gamma(2.0, 0.0080), r.choice([0.0003, 0.0003, 0.0006]), r.uniform(0.12, 0.60), r.normal(0, 0.5))
    for _ in range(3):                                                                            # rakes: three to five side by side, left by claws
        s, h, a, L = r.uniform(0.05, 0.46), 0, r.normal(-0.5, 0.5), r.uniform(0.016, 0.045); h = LN(s) + r.uniform(0.006, 0.050); m = r.integers(3, 6)
        for k in range(m): stroke(pale, s + k * r.uniform(0.0022, 0.0036) * np.sin(-a), h + k * r.uniform(0.0022, 0.0038) * np.cos(a), a + r.normal(0, 0.08), L * r.uniform(0.35, 1.0), 0.0003, r.uniform(0.25, 0.7), r.normal(0.2, 0.15))
    for s, h, a, L, b in ((0.040, 0.0040, -1.20, 0.0110, 0.5), (0.36, 0.034, 0.25, 0.050, -0.3)):      # old wounds: a broken, crooked white line in a darker one
        s += r.normal(0, 0.008); ang = a; x, y = s, h
        for k in range(9): ang = a + b * k / 9 + r.normal(0, 0.30); l_ = L / 9 * r.uniform(0.7, 1.4); stroke(dark, x, y, ang, l_ * 1.5, 0.0011, 0.55, 0, 6); stroke(pale, x, y, ang, l_ * 1.3, r.choice([0.0003, 0.0006, 0.0009]), r.uniform(0.3, 1.3), 0, 6); x += np.cos(ang) * l_; y += np.sin(ang) * l_
    for _ in range(60): s = r.uniform(0.05, 0.75); stroke(dark, s, LN(s) + r.random() * 0.080, r.normal(0, 0.6), r.gamma(2, 0.0065), 0.0004, r.uniform(0.25, 0.9), r.normal(0, 0.6))
    # folds of the skin: fanning back from the corner of the mouth, under the throat, behind the last gill and at the root of the fin
    for k in range(7): stroke(dark, 0.0985 + 0.0016 * k, -0.0165 - 0.0030 * k, -0.95 + 0.11 * k, 0.026 + 0.002 * k, 0.0003, 0.62 - 0.05 * k, 0.75)
    for k in range(16): stroke(dark, 0.105 + 0.0065 * k + r.normal(0, 0.001), -0.034 - 0.0012 * k + r.normal(0, 0.002), r.normal(-0.42, 0.07), r.uniform(0.016, 0.034), 0.0003, r.uniform(0.18, 0.42), r.normal(0.25, 0.2))
    for k in range(9): stroke(dark, 0.283 + 0.007 * k, -0.031 + 0.0035 * r.random(), r.normal(0.30, 0.14), r.uniform(0.012, 0.026), 0.0003, r.uniform(0.18, 0.40), -0.4)
    pale, dark = cv2.GaussianBlur(pale, (0, 0), 0.7), cv2.GaussianBlur(dark, (0, 0), 0.7); soft = cv2.GaussianBlur(pale, (0, 0), 3.0); mark = 0.5 + 0.30 * pale + 0.06 * soft - 0.30 * dark
    ll = np.exp(-((HH - (0.004 + 0.006 * np.sin(SS * 3.0))) / 0.0006) ** 2) * (SS > 0.17) * (SS < 0.79); t -= 0.014 * ll          # the lateral line, barely there
    return np.clip(np.stack([mark, 0.5 + d / 0.05, t], 2), 0, 1)                                      # OpenCV order: B, G, R

t0 = time.time(); img = np.concatenate([side(101), side(202)], 0); img = (img * 255 + 0.5).astype(np.uint8)
cv2.imwrite(f'{OUT}/skin.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 86, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]); print(img.shape, f'{time.time() - t0:.1f}s')
