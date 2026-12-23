"""Paint the shark's flank: assets/skin.jpg, both sides stacked, 1 texel = 1/3072 body length.
R = tone (0.5 is neutral), G = white belly mask with its ragged edge, B = relief. s runs 0..1, height -0.16..0.168."""
import sys, time
import cv2, numpy as np
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'; W = 3072; HLO, HHI = -0.160, 0.168; HT = int((HHI - HLO) * W)
px = lambda s: s * W; py = lambda h: (HHI - h) * W
rng = np.random.default_rng(11)

def noise(cell_s, cell_h, seed):
    r = np.random.default_rng(seed); w, h = max(2, int(1 / cell_s) + 2), max(2, int((HHI - HLO) / cell_h) + 2)
    n = cv2.resize(r.random((h, w)).astype(np.float32), (W, HT), interpolation=cv2.INTER_CUBIC); return (n - n.mean()) / n.std()

def fbm(c, seed, o=5, stretch=1.0, gain=0.55):
    a, t, tot = 1.0, np.zeros((HT, W), np.float32), 0
    for i in range(o): t += a * noise(c * stretch / 2 ** i, c / 2 ** i, seed + i); tot += a * a; a *= gain
    return t / np.sqrt(tot)

S = (np.arange(W) + 0.5) / W; Hh = HHI - (np.arange(HT) + 0.5) / W; SS, HH = np.meshgrid(S, Hh)
LINE = np.array([(0, -0.0035), (0.03, -0.0050), (0.06, -0.0075), (0.0925, -0.0100), (0.12, -0.0060), (0.155, -0.0020), (0.19, -0.0010), (0.215, -0.0040), (0.24, -0.0210), (0.256, -0.0340), (0.30, -0.0350), (0.35, -0.0295), (0.44, -0.0270), (0.55, -0.0245), (0.64, -0.0140), (0.745, -0.0045), (0.80, -0.0010), (1.0, -0.001)])
from scipy.interpolate import PchipInterpolator
LN = PchipInterpolator(*LINE.T)

def side(seed):
    r = np.random.default_rng(seed); ln = LN(S)[None, :]
    big, mid, fine, hair = fbm(0.080, seed), fbm(0.018, seed + 20), fbm(0.0045, seed + 40, 4), fbm(0.0016, seed + 60, 2)
    # ---- where dark back meets white belly: calm on the head, torn along the flank ----
    rag = 0.35 + 0.65 * np.clip((S - 0.16) / 0.08, 0, 1) - 0.25 * np.clip((S - 0.70) / 0.08, 0, 1); d = HH - ln + rag * (0.0036 * fbm(0.030, seed + 80, 5, 1.0, 0.7) + 0.0016 * fine)
    white = np.clip(0.5 - d / 0.0016, 0, 1)
    near = np.exp(-(d / 0.0085) ** 2) * rag; isl = fbm(0.0058, seed + 90, 3)                       # islands of each colour stranded in the other
    white = np.clip(white - np.clip((isl - 1.35) * 5, 0, 1) * near * (d < 0), 0, 1); white = np.clip(white + np.clip((-isl - 1.65) * 5, 0, 1) * near * (d > 0), 0, 1)
    # lower tail lobe: a freckled white patch at its root; the rest of the tail is dark
    tail = np.clip((SS - 0.802 + 0.10 * (HH + 0.012)) / 0.004, 0, 1); patch = np.clip(1.35 - np.hypot((SS - 0.826 + 0.55 * (HH + 0.03)) / 0.018, (HH + 0.030) / 0.019) + 0.30 * isl, 0, 1); patch = np.clip((patch - 0.35) * 6, 0, 1) * (HH < -0.008)
    white = white * (1 - tail) + patch * tail
    # ---- tone ----
    t = 0.5 + 0.050 * big + 0.036 * mid + 0.022 * fine + 0.012 * hair; t += 0.030 * np.clip(HH / 0.08, -1, 1)
    t -= 0.10 * np.clip((HH - 0.115) / 0.05, 0, 1) * (SS < 0.6) + 0.05 * tail                      # fin tips and tail run darker
    streak = fbm(0.0030, seed + 120, 3, 9.0); t += 0.013 * streak
    rel = 0.5 + 0.030 * mid + 0.040 * fine + 0.045 * hair + 0.020 * streak
    tone, relief = (t * 255 * 8).astype(np.float32), rel.astype(np.float32)
    ov, dk, gr, bump = (np.zeros((HT, W), np.float32) for _ in range(4))
    P = lambda s, h: (int(round(px(s) * 16)), int(round(py(h) * 16)))
    def stroke(img, s, h, ang, L, w, v, bend=0.0, n=14):
        pts = []; a = ang
        for i in range(n): pts.append((s, h)); s += np.cos(a) * L / n; h += np.sin(a) * L / n; a += bend / n
        for i in range(n - 1): cv2.line(img, P(*pts[i]), P(*pts[i + 1]), float(v * np.sin(np.pi * (i + 0.8) / n) ** 0.6), max(1, int(round(w * W))), cv2.LINE_AA, 4)
    # scratches: old, pale, mostly on head, gill region and back; a few raked in parallel by seals
    for _ in range(190):
        s = r.beta(1.4, 3.2) * 0.80; h = LN(s) + r.random() ** 0.8 * 0.085; stroke(ov, s, h, r.normal(-0.1, 0.55) + (np.pi if r.random() < 0.5 else 0), r.gamma(2.0, 0.0085), r.choice([0.0003, 0.0005, 0.0008]), r.uniform(0.10, 0.55), r.normal(0, 0.5))
    for _ in range(9):
        s, h, a, L = r.uniform(0.04, 0.50), r.uniform(0.0, 0.055), r.normal(-0.5, 0.5), r.uniform(0.018, 0.055); m = r.integers(3, 6)
        for k in range(m): stroke(ov, s + k * 0.0032 * np.sin(-a), h + k * 0.0034 * np.cos(a), a + r.normal(0, 0.04), L * r.uniform(0.6, 1.0), 0.0006, r.uniform(0.35, 0.8), 0.25)
    for _ in range(26): s = r.uniform(0.10, 0.75); stroke(gr, s, LN(s) + r.random() * 0.075, r.normal(0, 0.5), r.gamma(2, 0.008), 0.0006, r.uniform(0.3, 0.8), r.normal(0, 0.6))
    # freckles down the flank
    for _ in range(620):
        s = 0.13 + 0.66 * r.random(); h = LN(s) + (r.random() ** 1.3) * 0.085 - 0.004; rad = r.gamma(2.2, 0.00042); cv2.circle(dk, P(s, h), int(rad * W * 16), float(r.uniform(0.15, 0.75)), -1, cv2.LINE_AA, 4)
    # pores of the electric sense: loose rows over the snout, under the eye and along the lip
    for _ in range(620):
        s = 0.004 + 0.074 * r.random() ** 0.85; h = r.uniform(-0.020, 0.030) * np.clip(s / 0.030, 0.25, 1); 
        if np.hypot(s - 0.050, h - 0.010) < 0.0085: continue
        cv2.circle(dk, P(s, h), int(r.uniform(0.00030, 0.00060) * W * 16), float(r.uniform(0.45, 0.95)), -1, cv2.LINE_AA, 4); cv2.circle(bump, P(s, h), int(0.0006 * W * 16), -0.6, -1, cv2.LINE_AA, 4)
    # soft folds: behind the mouth corner, between the gills, at the pectoral root
    for k in range(9): stroke(bump, 0.099 + 0.0018 * k, -0.011 - 0.0022 * k, -1.25 + 0.10 * k, 0.020 + 0.001 * k, 0.0006, -0.45, 0.9)
    for s0 in (0.206, 0.2265, 0.245, 0.259, 0.270):
        for k in range(7): stroke(bump, s0 - 0.003 - 0.0021 * k + r.normal(0, 0.0006), 0.036 - 0.004 * r.random(), -1.52 + r.normal(0, 0.05), 0.070, 0.0005, -0.30, 0.12)
        stroke(gr, s0 + 0.0015, 0.040, -1.55, 0.085, 0.0022, 0.55, 0.10)
    for k in range(12): stroke(bump, 0.262 + 0.006 * k, -0.034 + 0.002 * r.random(), r.normal(0.25, 0.15), 0.030, 0.0005, -0.35, -0.4)
    ll = np.exp(-((HH - (0.004 + 0.006 * np.sin(SS * 3.0))) / 0.0006) ** 2) * (SS > 0.17) * (SS < 0.79); ll *= 0.55 + 0.45 * np.sin(SS * 2 * np.pi * 170)
    ov, dk, gr, bump = (cv2.GaussianBlur(v, (0, 0), 0.8) for v in (ov, dk, gr, bump)); soft = cv2.GaussianBlur(ov, (0, 0), 3.0)
    t = t + 0.20 * ov + 0.05 * soft - 0.17 * dk * (1 - 0.45 * white) - 0.13 * gr - 0.030 * ll; white = np.clip(white - 0.55 * dk * white, 0, 1)
    rel = rel - 0.20 * ov + 0.10 * dk + 0.26 * bump - 0.05 * ll
    return np.clip(np.stack([rel, white, t], 2), 0, 1)                                               # OpenCV order: B, G, R

t0 = time.time(); img = np.concatenate([side(101), side(202)], 0); img = (img * 255 + 0.5).astype(np.uint8)
cv2.imwrite(f'{OUT}/skin.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 88, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]); print(img.shape, f'{time.time() - t0:.1f}s')
