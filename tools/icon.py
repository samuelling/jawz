"""The app icon, from one picture of her (tools/shots.py takes it): crop, drop the drifting specks, lift the contrast. icon.py picture.jpg x0 y0 width"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]); x0, y0, w = map(int, sys.argv[2:5]); a = im[y0:y0 + w, x0:x0 + w].copy()
bg = cv2.medianBlur(a, 41); d = a.astype(int).sum(2) - bg.astype(int).sum(2); n, lab, st, _ = cv2.connectedComponentsWithStats((d > 24).astype(np.uint8)); blue = cv2.cvtColor(bg, cv2.COLOR_BGR2HSV)[..., 1] > 170
m = np.zeros(d.shape, np.uint8)
for i in range(1, n):
    x, y, bw, bh, area = st[i]
    if area < 900 and max(bw, bh) < 46 and blue[max(0, y - 12):y + bh + 12, max(0, x - 12):x + bw + 12].mean() > 0.97: m[lab == i] = 1
a = cv2.inpaint(a, cv2.dilate(m, np.ones((9, 9), np.uint8)), 7, cv2.INPAINT_TELEA); a = cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_LANCZOS4)
f = np.clip((a.astype(np.float32) / 255 - 0.03) * 1.24, 0, 1) ** 0.94; yy, xx = np.mgrid[0:1024, 0:1024] / 1023.
f *= (1 - 0.42 * np.clip(np.hypot(xx - .52, yy - .42) - .38, 0, 1) ** 1.2)[..., None]
o = np.clip(f * 255 + np.random.default_rng(1).normal(0, .5, f.shape), 0, 255).astype(np.uint8); cv2.imwrite('assets/icon-1024.png', o) if '--full' in sys.argv else None
for n in (512, 192, 180): cv2.imwrite(f'assets/icon-{n}.png', cv2.resize(o, (n, n), interpolation=cv2.INTER_AREA))
cv2.imwrite('/tmp/icon1024.png', o)
