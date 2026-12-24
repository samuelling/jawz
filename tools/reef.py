"""Grow the rock of the little reef: python3 tools/reef.py [assets]     (needs gcc, numpy, scipy, scikit-image, opencv, fast_simplification)

A drowned headland, the way land becomes a reef: a crest at 10 m that stands toward the -x glass, a long arm from it into the corner behind, and
spurs, gullies and benches that run down across the tank to boulders and sand. It starts as ridge lines with falling ground on both sides, is worn by
running water and sliding stones, gets broken into tilted blocks, ledges and cracks, with a window through one saddle and a sandy hollow on top, and
is then turned into triangles, thinned where it is deep and dark, and given baked shade. Toward +x and +z it comes down to the floor before it
reaches the glass. On the other two sides sand rests against the panes, and the cut faces there carry what the layers under the ground are drawn from.
Tank frame: x and z across, y up, 0 at the still water line. Metres.

Writes assets/reef.mesh.txt (drawn; same format as the other meshes) and assets/reef.sdf.txt (distance to the rock on a one-metre
grid, for everything that has to stay out of it, and how much room it takes from the water).
"""
import base64, ctypes as ct, gzip, json, os, subprocess, sys, tempfile, time
import cv2, numpy as np
from scipy import ndimage as ndi
from skimage import measure
import fast_simplification as fs
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'; SEED = int(os.environ.get('SEED', 14)); T0 = time.time(); log = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True)
BOWL = (-14.5, -12.9, 2.5, 5.0, 3.7)                                            # the sandy hollow on the crest: middle, half length, half width. The same numbers are in src/rock.js
# ridge lines: how steep the ground falls beside each, then places along it (x, z, height, how broad its back is). The crest stands toward the -x glass, and its spurs run out to +x
A0, A1, A2, S2 = (-23, 13.5, -15.0, 7.5), (-21, 1, -11.0, 8), (-22.5, -10, -14.6, 7), (-27, -29, -20.5, 7)
RIDGES = [(1.50, [A0, A1, A2, (-25.5, -19.5, -22.5, 5.5), S2]), (1.35, [A0, (-28, 23.5, -23, 6), (-35, 32, -39, 5), (-44, 37, -56, 4), (-52, 41, -68, 4)]), (1.35, [S2, (-31, -39, -30, 6), (-35, -52, -45, 5.5)]),
          (1.20, [A1, (-10, 3.5, -15.5, 7), (-4, 6, -23, 5.5), (4, 9.5, -32, 6), (12, 11, -45, 5), (22, 12.5, -58, 4), (32, 17, -71.5, 3), (39, 20, -79, 2)]),
          (1.20, [A0, (-14, 20, -28, 5), (-6, 27, -42, 4), (0, 34, -57, 3.5), (6, 41, -73, 3)]), (1.20, [A2, (-12, -15, -27, 5.5), (-2, -19, -37, 6.5), (8, -24, -51, 5), (18, -29, -66, 4), (26, -34, -78, 2)]),
          (1.25, [S2, (-17, -33, -36, 5.5), (-8, -38, -50, 4.5), (1, -44, -66, 4), (8, -49, -78, 3)]), (1.30, [(-4, 6, -23, 3), (4, -3, -40, 3.5), (13, -8, -55, 3), (22, -10, -69, 3)])]
KNOLLS = [(31, -29, -75.5, 8, 6), (38, 30, -76, 5, 7), (19, 40, -76.5, 6, 4), (41, -3, -77, 4, 5)]
CODE = r'''
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef float F; static unsigned char PM[1024]; static const F G3[16][3] = {{1,1,0},{-1,1,0},{1,-1,0},{-1,-1,0},{1,0,1},{-1,0,1},{1,0,-1},{-1,0,-1},{0,1,1},{0,-1,1},{0,1,-1},{0,-1,-1},{1,1,0},{0,-1,1},{-1,1,0},{0,-1,-1}};
static unsigned rs; static inline F rnd(void) { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (rs & 0xffffff) / 16777216.f; }
void seed(unsigned s) { rs = s * 2654435761u + 1; for (int i = 0; i < 256; i++) PM[i] = i; for (int i = 255; i > 0; i--) { int j = rnd() * (i + 1); unsigned char t = PM[i]; PM[i] = PM[j]; PM[j] = t; } for (int k = 1; k < 4; k++) memcpy(PM + 256 * k, PM, 256); }
static inline F q5(F t) { return t * t * t * (t * (t * 6 - 15) + 10); } static inline F cl(F x, F a, F b) { return x < a ? a : x > b ? b : x; } static inline F ss(F a, F b, F x) { F t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static F pn(F x, F y, F z, int s) { x += 37.2f + 11.3f * s; y += 91.7f + 5.1f * s; z += 13.4f + 7.7f * s; int xi = (int)floorf(x), yi = (int)floorf(y), zi = (int)floorf(z); F xf = x - xi, yf = y - yi, zf = z - zi, u = q5(xf), v = q5(yf), w = q5(zf), o = 0; xi &= 255; yi &= 255; zi &= 255;
  for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) for (int c = 0; c < 2; c++) { const F *g = G3[PM[PM[PM[xi + a] + yi + b] + zi + c] & 15]; o += (g[0] * (xf - a) + g[1] * (yf - b) + g[2] * (zf - c)) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); } return o; }
static F fbm(F x, F y, F z, int s, int n) { F a = 1, o = 0; for (int i = 0; i < n; i++) { o += a * pn(x, y, z, s + i); x *= 2.03f; y *= 2.03f; z *= 2.03f; a *= .5f; } return o; }
static inline F smx(F a, F b, F k) { F h = cl(.5f + .5f * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h); } static inline F smn(F a, F b, F k) { return -smx(-a, -b, k); }
// the lie of the land before anything wears it. seg: x z y w of both ends of each piece of ridge. h: the ground, r: the solid rock in it
void ground(int n, F lo, F cell, const F *seg, int ns, const F *kn, int nk, const F *B, F *h, F *r) {
#pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) { F X = lo + i * cell, Z = lo + j * cell, x = X + 3.2f * fbm(X / 17, 1.3f, Z / 17, 1, 3), z = Z + 3.2f * fbm(X / 17, 7.7f, Z / 17, 5, 3), y = -200;
    for (int k = 0; k < ns; k++) { const F *s = seg + k * 9; F dx = s[4] - s[0], dz = s[5] - s[1], t = cl(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - s[0] - dx * t, ez = z - s[1] - dz * t, d = sqrtf(ex * ex + ez * ez), w = s[3] + (s[7] - s[3]) * t, m = s[8] * (1 + .24f * pn(X / 13, 3.1f, Z / 13, 9)) * (1 + .62f * ss(.15f, .85f, -ex / (d + .3f)) * ss(-15, -25, x)), q = sqrtf(d * d + w * w) - w; y = smx(y, s[2] + (s[6] - s[2]) * t - m * (.74f * q + .26f * 20 * (1 - expf(-q / 20))), 2.2f); }
    for (int k = 0; k < nk; k++) { const F *s = kn + k * 5; F ex = (x - s[0]) / s[3], ez = (z - s[1]) / s[4]; y = smx(y, s[2] - 1.15f * (sqrtf(ex * ex + ez * ez + 1) - 1) * fminf(s[3], s[4]), 2.0f); }
    // by the panes at +x and +z it has to be down on the sand: there it is held under a slope that starts a few metres in, ragged, so that nothing runs straight along the wall. Toward the corner behind it may stay up
    F ed = smn(50 - X, 50 - fabsf(Z), 9) - 2.6f + 5.f * fbm(X / 14, 4.4f, Z / 14, 60, 3), eo = fmaxf(ed, 0), up = 38 * ss(8, -34, X + 5 * pn(Z / 11, 2.2f, X / 11, 62)) * ss(4, -26, Z); y = -smx(-y, -(-82.f + up + 1.20f * eo + .030f * eo * eo), 5.f);
    { F p = sqrtf((X - B[0]) * (X - B[0]) / (B[3] * B[3]) + (Z - B[2]) * (Z - B[2]) / (B[4] * B[4])); y = smx(y, B[1] + 1.0f - 3.2f * fmaxf(p - 1.35f, 0) * B[4], 1.4f); }                    // enough ground round the hollow on the crest to hold its sand
    F dep = cl((-12 - y) / 26, 0, 1); y += dep * (3.4f * fbm(X / 19, .7f, Z / 19, 20, 3) + 1.5f * fbm(X / 7, 2.2f, Z / 7, 30, 3)) + .45f * fbm(X / 5, 5.5f, Z / 5, 40, 3);
    { F tilt = .27f * X + .11f * Z + 5.f * fbm(X / 24, 8.8f, Z / 24, 70, 2), sp = 12.5f, q = (y + tilt) / sp, f = q - floorf(q), on = ss(-.25f, .30f, pn(X / 21, 6.6f, Z / 21, 75) + .10f) * ss(-13, -19, y), st = floorf(q) + (f < .42f ? f / .42f * .16f : .16f + (f - .42f) / .58f * .84f); y += on * .80f * (st * sp - tilt - y); }                    // steps: old shorelines and tilted beds, here and there, never all the way round
    r[i * n + j] = y; { F ez = fmaxf(fabsf(Z + 2) - 20, 0), ex = X + 14, d = sqrtf(ex * ex + ez * ez + 60); y = smx(y, fminf(-51.f - .68f * d + .0030f * d * d, -81.5f + .62f * eo) + 1.3f * fbm(X / 15, 2.9f, Z / 15, 50, 3), 2.5f); }                    // its own rubble and sand, at the slope loose ground keeps
    h[i * n + j] = y; } }
// drops that run downhill, take ground along where they are fast and leave it where they slow. dep: how much lies loose at each place
void rain(int n, F *h, F *dep, int drops, F cap, F ero, F depo, F inertia, F evap, int life, int rad, F minh, unsigned sd) {
  rs = sd * 7919u + 13; int R = 2 * rad + 1; F *br = malloc(R * R * sizeof(F)), sum = 0; for (int a = -rad; a <= rad; a++) for (int b = -rad; b <= rad; b++) { F w = fmaxf(0, rad + .5f - sqrtf(a * a + b * b)); br[(a + rad) * R + b + rad] = w; sum += w; } for (int i = 0; i < R * R; i++) br[i] /= sum;
  for (int q = 0; q < drops; q++) { F x = 1 + rnd() * (n - 3), z = 1 + rnd() * (n - 3), dx = 0, dz = 0, v = 1, w = 1, s = 0;
    for (int t = 0; t < life; t++) { int i = x, j = z; F u = x - i, k = z - j, *p = h + i * n + j, a = p[0], b = p[1], c = p[n], d = p[n + 1], gx = (c - a) * (1 - k) + (d - b) * k, gz = (b - a) * (1 - u) + (d - c) * u, h0 = (a * (1 - k) + b * k) * (1 - u) + (c * (1 - k) + d * k) * u; dx = dx * inertia - gx * (1 - inertia); dz = dz * inertia - gz * (1 - inertia); F l = sqrtf(dx * dx + dz * dz); if (l < 1e-5f) break; dx /= l; dz /= l; F X = x + dx, Z = z + dz; if (X < 1 || Z < 1 || X >= n - 2 || Z >= n - 2) break;
      int I = X, J = Z; F U = X - I, K = Z - J, *P = h + I * n + J, h1 = (P[0] * (1 - K) + P[1] * K) * (1 - U) + (P[n] * (1 - K) + P[n + 1] * K) * U, dh = h1 - h0, C = fmaxf(-dh, .01f) * v * w * cap;
      if (s > C || dh > 0) { F m = dh > 0 ? fminf(dh, s) : (s - C) * depo, g[4] = {(1 - u) * (1 - k), (1 - u) * k, u * (1 - k), u * k}; int at[4] = {0, 1, n, n + 1}; s -= m; for (int e = 0; e < 4; e++) { p[at[e]] += m * g[e]; dep[i * n + j + at[e]] += m * g[e]; } }
      else { F m = fminf((C - s) * ero, -dh); if (h0 < minh) m *= .2f; for (int e = -rad; e <= rad; e++) for (int f = -rad; f <= rad; f++) { int A = i + e, B = j + f; if (A < 0 || B < 0 || A >= n || B >= n) continue; F g = m * br[(e + rad) * R + f + rad]; h[A * n + B] -= g; F *D = dep + A * n + B; *D = fmaxf(0, *D - g); } s += m; }
      v = fminf(6, sqrtf(fmaxf(0, v * v - dh * 4))); w *= 1 - evap; x = X; z = Z; } }
  free(br); }
// loose ground steeper than tn slides until it is not; bare rock steeper than tr sheds a little
void slide(int n, F *h, F *dep, F tn, F tr, int it) { static const int DX[8] = {1,-1,0,0,1,1,-1,-1}, DZ[8] = {0,0,1,-1,1,-1,1,-1}; for (int q = 0; q < it; q++) for (int o = 0; o < n * n; o++) { int k = (o * 7919L + q * 104729L) % (n * n), i = k / n, j = k % n, b = -1; if (i < 1 || j < 1 || i >= n - 1 || j >= n - 1) continue; F best = 0, m; for (int e = 0; e < 8; e++) { int c = k + DX[e] * n + DZ[e]; F d = (h[k] - h[c]) / (e < 4 ? 1 : 1.4142f); if (d > best) { best = d; b = c; } } if (b < 0 || best <= (dep[k] > .02f ? tn : tr)) continue;
    m = (best - (dep[k] > .02f ? tn : tr)) * .30f; if (dep[k] > .02f) m = fminf(m, dep[k]); else m *= .25f; h[k] -= m; dep[k] = fmaxf(0, dep[k] - m); h[b] += m; dep[b] += m; } }
static F hs(const F *h, int n, F lo, F c, F x, F z) { F u = cl((x - lo) / c, 0, n - 1.001f), v = cl((z - lo) / c, 0, n - 1.001f); int i = u, j = v; u -= i; v -= j; const F *p = h + i * n + j; return (p[0] * (1 - v) + p[1] * v) * (1 - u) + (p[n] * (1 - v) + p[n + 1] * v) * u; }
static inline unsigned hsh(int x, int y, int z, int s) { unsigned h = (unsigned)x * 73856093u ^ (unsigned)y * 19349663u ^ (unsigned)z * 83492791u ^ (unsigned)s * 2971215073u; h ^= h >> 13; h *= 1274126177u; return h ^ h >> 16; }
// blocks: cells round scattered points. e: how far in from the crack that parts two of them, id: a number of the block's own
static void block(F x, F y, F z, int s, F *e, F *id) { int X = floorf(x), Y = floorf(y), Z = floorf(z); F a = 9, b = 9; unsigned who = 0; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) { unsigned q = hsh(X + i, Y + j, Z + k, s); F dx = X + i + .08f + .84f * (q & 1023) / 1023.f - x, dy = Y + j + .08f + .84f * (q >> 10 & 1023) / 1023.f - y, dz = Z + k + .08f + .84f * (q >> 20 & 1023) / 1023.f - z, d = dx * dx + dy * dy + dz * dz; if (d < a) { b = a; a = d; who = q; } else if (d < b) b = d; } *e = sqrtf(b) - sqrtf(a); *id = (hsh(who, who >> 7, s, 5) & 65535) / 65535.f; }
typedef struct { const F *h, *hb, *lo, *bw, *bo; int n, nb; F lo0, c; } Land;
static F rockAt(const Land *L, F x, F y, F z, F f, F bare, int fine) {
  const F *B = L->bw; F pr = sqrtf((x - B[0]) * (x - B[0]) / (B[3] * B[3]) + (z - B[2]) * (z - B[2]) / (B[4] * B[4])) + .20f * pn(x / 2.7f, 0, z / 2.7f, 81) + .09f * pn(x / 1.1f, 0, z / 1.1f, 82), calm = 1 - .93f * ss(1.02f, .72f, pr) * ss(-15.5f, -13.8f, y), R = bare * calm, wx = x + 1.2f * pn(x / 5, y / 5, z / 5, 50), wz = z + 1.2f * pn(x / 5, y / 5, z / 5, 51), yb = y + .25f * x - .17f * z + 1.6f * pn(x / 12, y / 12, z / 12, 52), e, id, d = 0;
  if (R > .02f) { F hi = ss(-34, -19, y), broken = ss(-.22f, .26f, pn(x / 15, y / 15, z / 15, 53) + .10f * hi), k; block(wx / 13.f, yb / 7.5f, wz / 13.f, 3, &e, &id); k = ss(0, .16f, e); d += (1 - .55f * hi) * (2.6f * (id - .5f) * k + 1.5f * ss(-.30f, .22f, pn(x / 10, y / 10, z / 10, 54)) * (k - .90f)); block(wx / 6.2f, yb / 3.9f, wz / 6.2f, 1, &e, &id); k = ss(0, .24f, e); d += (.25f + .75f * broken) * (1.15f * (id - .5f) * k + .80f * (k - .86f)); if (hi > .01f) { block(wx / 2.5f, yb / 1.6f, wz / 2.5f, 2, &e, &id); k = ss(0, .24f, e); d += hi * (.3f + .7f * broken) * (.58f * (id - .5f) * k + .34f * (k - .84f)); }
    d += 1.15f * pn(wx / 9.5f, y / 7.5f, wz / 9.5f, 60) + (.22f + .36f * broken) * pn(wx / 3.4f, y / 2.7f, wz / 3.4f, 61) + .15f * hi * pn(x / .85f, y / .7f, z / .85f, 63); }
  f -= R * d + (1 - R) * (.22f * pn(x / 6, .5f, z / 6, 64) + .05f * pn(x / 1.2f, y / 1.2f, z / 1.2f, 65));
  for (int b = 0; b < L->nb; b++) { const F *q = L->bo + b * 8; F dx = x - q[0], dy = y - q[1], dz = z - q[2], r = q[3]; if (dx * dx + dy * dy + dz * dz > r * r * 4.5f) continue; F c = q[5], s = q[6], u = (dx * c + dz * s) / r, w = (dz * c - dx * s) / (r * q[7]), v = (dy + .22f * dx) / (r * q[4]), m = powf(powf(fabsf(u), 2.9f) + powf(fabsf(v), 2.9f) + powf(fabsf(w), 2.9f), 1 / 2.9f); f = smn(f, (m - 1) * r * .85f - .16f * r * pn(x / r * 1.3f, y / r * 1.3f, z / r * 1.3f, 90) , .10f + .12f * r); }
  { F tx = x + 26.f, tz = z + 19.6f, a = tx * .96f - tz * .28f, c = tx * .28f + tz * .96f, t = sqrtf((c + .5f * sinf(a * .5f)) * (c + .5f * sinf(a * .5f)) / 5.3f + (y + 31.4f - .05f * a) * (y + 31.4f - .05f * a) / 4.4f + powf(fmaxf(fabsf(a) - 13, 0) / 2, 2)) - 1; f = smx(f, -t * 2.f + .25f * pn(x / 1.6f, y / 1.6f, z / 1.6f, 70), .6f); }                    // a window through the saddle between the crest and the second top
  if (pr < 1.7f) { F fl = B[1] + .12f * pn(x / 1.7f, z / 1.7f, 0, 80) + 2.f * powf(cl(pr - .45f, 0, 2), 2); f = smx(f, -fmaxf((pr - 1.08f) * B[4] * .75f, fl - y), .9f); }
  return fmaxf(f, fmaxf(fabsf(x), fabsf(z)) - 49.96f); }
void solid(int nx, int ny, int nz, const F *lo, F H, const F *h, const F *smooth, const F *bare, int n, F lo0, F c, const F *bw, const F *bo, int nb, F *vol) { Land L = {h, smooth, lo, bw, bo, n, nb, lo0, c};
#pragma omp parallel for schedule(dynamic, 2)
  for (int i = 0; i < nx; i++) for (int k = 0; k < nz; k++) { F x = lo[0] + i * H, z = lo[2] + k * H, g = hs(h, n, lo0, c, x, z), e = 1.2f, gx = (hs(smooth, n, lo0, c, x + e, z) - hs(smooth, n, lo0, c, x - e, z)) / (2 * e), gz = (hs(smooth, n, lo0, c, x, z + e) - hs(smooth, n, lo0, c, x, z - e)) / (2 * e), s = 1 / sqrtf(1 + gx * gx + gz * gz), b = hs(bare, n, lo0, c, x, z); for (int j = 0; j < ny; j++) { F y = lo[1] + j * H, f = (y - g) * s; vol[(i * ny + j) * nz + k] = f > 7 ? f : f < -7 ? fmaxf(f, fmaxf(fabsf(x), fabsf(z)) - 49.96f) : rockAt(&L, x, y, z, f, b, 1); } } }
// the same solid at any points asked for
void probe(int np, const F *P, const F *h, const F *smooth, const F *bare, int n, F lo0, F c, const F *bw, const F *bo, int nb, F *o) { Land L = {h, smooth, 0, bw, bo, n, nb, lo0, c};
#pragma omp parallel for schedule(static)
  for (int i = 0; i < np; i++) { F x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], e = 1.2f, gx = (hs(smooth, n, lo0, c, x + e, z) - hs(smooth, n, lo0, c, x - e, z)) / (2 * e), gz = (hs(smooth, n, lo0, c, x, z + e) - hs(smooth, n, lo0, c, x, z - e)) / (2 * e); o[i] = rockAt(&L, x, y, z, (y - hs(h, n, lo0, c, x, z)) / sqrtf(1 + gx * gx + gz * gz), hs(bare, n, lo0, c, x, z), 1); } }
static F vs(const F *v, const int *n, const F *lo, F H, F x, F y, F z) { F a = cl((x - lo[0]) / H, 0, n[0] - 1.001f), b = cl((y - lo[1]) / H, 0, n[1] - 1.001f), c = cl((z - lo[2]) / H, 0, n[2] - 1.001f); int i = a, j = b, k = c; a -= i; b -= j; c -= k; const F *p = v + (i * n[1] + j) * n[2] + k; int Y = n[2], X = n[1] * n[2]; F q = (p[0] * (1 - c) + p[1] * c) * (1 - b) + (p[Y] * (1 - c) + p[Y + 1] * c) * b, r = (p[X] * (1 - c) + p[X + 1] * c) * (1 - b) + (p[X + Y] * (1 - c) + p[X + Y + 1] * c) * b; return q * (1 - a) + r * a; }
// share of a ray from each point that gets away without meeting rock: 1 all, 0 none
void away(int np, const F *P, const F *d, F far, F start, int steps, const F *v, const int *n, const F *lo, F H, F *o) {
#pragma omp parallel for schedule(static)
  for (int i = 0; i < np; i++) { F s = 1; for (int q = 0; q < steps && s > 0; q++) { F t = start + far * powf(q / (F)(steps - 1), 1.7f), x = P[i * 3] + d[0] * t, y = P[i * 3 + 1] + d[1] * t, z = P[i * 3 + 2] + d[2] * t; if (y > -8 || fabsf(x) > 49.5f || fabsf(z) > 49.5f) break; s = fminf(s, cl(.5f + vs(v, n, lo, H, x, y, z) / (.10f * t + .12f), 0, 1)); } o[i] = s; } }
void pick(int np, const F *P, const F *v, const int *n, const F *lo, F H, F *o) { for (int i = 0; i < np; i++) o[i] = vs(v, n, lo, H, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
'''
tmp = tempfile.mkdtemp(); open(f'{tmp}/r.c', 'w').write(CODE); subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', f'{tmp}/r.so', f'{tmp}/r.c', '-lm'], check=True); L = ct.CDLL(f'{tmp}/r.so')
f4, i4, fl, it = (np.ctypeslib.ndpointer(np.float32, flags='C'), np.ctypeslib.ndpointer(np.int32, flags='C'), ct.c_float, ct.c_int)
L.seed.argtypes = [ct.c_uint]; L.ground.argtypes = [it, fl, fl, f4, it, f4, it, f4, f4, f4]; L.rain.argtypes = [it, f4, f4, it] + [fl] * 5 + [it, it, fl, ct.c_uint]; L.slide.argtypes = [it, f4, f4, fl, fl, it]; L.solid.argtypes = [it] * 3 + [f4, fl, f4, f4, f4, it, fl, fl, f4, f4, it, f4]; L.probe.argtypes = [it, f4, f4, f4, f4, it, fl, fl, f4, f4, it, f4]; L.away.argtypes = [it, f4, f4, fl, fl, it, f4, i4, f4, fl, f4]; L.pick.argtypes = [it, f4, f4, i4, f4, fl, f4]
a4 = lambda a: np.ascontiguousarray(a, np.float32); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)

# ---------------- the lie of the land ----------------
n, n0 = 401, 201; cell, c0 = 100 / (n - 1), 100 / (n0 - 1); seg = a4([[*a, *b, m] for m, r in RIDGES for a, b in zip(r[:-1], r[1:])]); kn = a4(KNOLLS); L.seed(SEED); h = np.zeros((n, n), np.float32); rock = h.copy(); L.ground(n, -50, cell, seg, len(seg), kn, len(kn), a4(BOWL), h, rock); h = np.maximum(h, -80.6)
ax = np.linspace(-50, 50, n); XX, ZZ = np.meshgrid(ax, ax, indexing='ij'); by = np.maximum(ss(10, 0, XX + 50) * ss(46, 30, ZZ), ss(10, 0, ZZ + 50) * ss(20, 4, XX)) * (h > -79.5); h = a4(h - 9 * by); cc = np.hypot(XX + 51, ZZ + 51); h = a4(np.maximum(h, -51 - .012 * cc ** 2 - .10 * cc)); fill = a4(np.maximum(40 * by ** 1.6, 30 * ss(22, 10, cc))); rock = np.minimum(rock, h - fill)
g = h[::2, ::2].copy() / c0; g0 = g.copy(); d = a4(fill[::2, ::2].copy() / c0); L.rain(n0, g, d, 9000, 1.5, .16, .25, .10, .012, 60, 3, -78 / c0, 5); L.slide(n0, g, d, .62, 2.6, 220)                    # gullies are cut on a coarse grid, so they come out wide; the finer shape rides on top
up = lambda a: cv2.warpAffine(a4(a * c0), np.float32([[cell / c0, 0, 0], [0, cell / c0, 0]]), (n, n), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)

loose = np.maximum(up(d), 0); w = np.clip(blur(loose, 3) / .5, 0, 1); h = h + up(g - g0); h = np.maximum(h * (1 - w) + blur(h, 4) * w, -80.6); low = np.minimum(50 - XX, 50 - ZZ + 60 * ss(-18, -34, XX)); h = a4(np.maximum(np.minimum(h, -81.2 + .30 * np.maximum(low, 0) + .05 * np.maximum(low, 0) ** 2), -80.6));  rock = np.minimum(rock, h - loose); rock = np.minimum(rock, h - .02); cover = h - rock; bare = 1 - ss(.10, .55, blur(cover, 1.5)); smooth = blur(h, 5); log('land; top', h.max().round(2), 'at the glass', h[0].max().round(1), h[-1].max().round(1), h[:, 0].max().round(1), h[:, -1].max().round(1))
at = lambda a, x, z: ndi.map_coordinates(a, [(np.atleast_1d(x) + 50) / cell, (np.atleast_1d(z) + 50) / cell], order=1, mode='nearest')
gx, gz = np.gradient(blur(h, 3), cell); steep = np.hypot(gx, gz); r2 = np.random.default_rng(5); bo = []                    # boulders: a few round the hollow, some lying in gullies and on benches, most at the foot, and a handful of great blocks among those
def drop(want, ok, size, k=60):
    got = 0
    for _ in range(want * k):
        x, z = r2.uniform(-48.5, 48.5, 2); y = float(at(h, x, z)[0]); r = size[0] + (size[1] - size[0]) * r2.uniform() ** 2.2
        if got >= want: break
        if ((x - BOWL[0]) / 6.4) ** 2 + ((z - BOWL[2]) / 5.1) ** 2 < 1 or max(abs(x), abs(z)) + r > 49.2 or not ok(x, y, z, float(at(steep, x, z)[0])) or any((x - b[0]) ** 2 + (z - b[2]) ** 2 < (.8 * (r + b[3])) ** 2 for b in bo): continue
        a = r2.uniform(0, 6.283); bo.append((x, y + r * r2.uniform(-.25, .22), z, r, r2.uniform(.62, .92), np.cos(a), np.sin(a), r2.uniform(.68, 1.0))); got += 1
drop(14, lambda x, y, z, s: y > -15.5 and s < .7, (.45, 1.2)); drop(8, lambda x, y, z, s: y < -58 and s < 1.0, (3.2, 5.2)); drop(70, lambda x, y, z, s: -60 < y < -17 and s < .85, (.6, 2.6)); drop(120, lambda x, y, z, s: y < -57 and at(cover, x, z)[0] > .15 or -79 < y < -66, (.6, 3.0)); bo = a4(bo); log('boulders', len(bo))

# ---------------- the rock as a solid, and its skin ----------------
H = 0.36; LO = np.array([-50.4, -82.0, -50.4]); N = np.round(np.array([100.8, 73.5, 100.8]) / H).astype(np.int32) + 1; vol = np.empty(N, np.float32); bw = a4(BOWL); L.solid(*map(int, N), a4(LO), H, h, smooth, bare, n, -50, cell, bw, bo, len(bo), vol); log('solid', N)
lab, k = ndi.label(vol < 0); keep = np.argmax(np.bincount(lab.ravel())[1:]) + 1; small = (lab > 0) & (lab != keep); vol[small] = np.abs(vol[small]) + 0.1; del lab, small; log('pieces', k)                    # no floating crumbs
room = float((vol[:, int((-80 - LO[1]) / H):, :] < 0).sum() * H ** 3); log('takes', round(room), 'cubic metres of the tank')
P, F, _, _ = measure.marching_cubes(vol, 0.0, spacing=(H, H, H)); P = P + LO; log('cubes', len(P), len(F)); F = F[(P[F][:, :, 1] > -80.9).any(1)]
fine = lambda y: 0.34 + 0.66 * ss(-36, -20, y)                                   # how much detail to keep at each depth, against the crest
CX, CZ = -17.0, 1.0; ys = np.linspace(-90, 0, 2000); Yw = np.cumsum(fine(ys)) * (ys[1] - ys[0])
def warp(P): f = fine(P[:, 1]); return np.stack([CX + (P[:, 0] - CX) * f, np.interp(P[:, 1], ys, Yw), CZ + (P[:, 2] - CZ) * f], 1)                    # shrink the deep part before thinning, so it loses more triangles
def unwarp(W): y = np.interp(W[:, 1], Yw, ys); f = fine(y); return np.stack([CX + (W[:, 0] - CX) / f, y, CZ + (W[:, 2] - CZ) / f], 1)
W, F = fs.simplify(warp(P).astype(np.float32), F.astype(np.int32), target_count=int(os.environ.get('TRIS', 84000)), agg=4); P = unwarp(W.astype(float)); q = P[:, [0, 2]]; P[:, [0, 2]] = np.where(np.abs(q) > 49.72, np.sign(q) * 49.96, q);                    # what thinning pushed a little off the panes goes back to them
used = np.unique(F); mp = np.full(len(P), -1); mp[used] = np.arange(len(used)); P, F = P[used], mp[F]; log('thinned', len(P), len(F))
# where the glass cuts the rock the cut gets corners of its own, close enough together to carry what lies under the ground there
def split(P, F, most):
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); ue, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); cut = (cnt == 2) & (np.linalg.norm(P[ue[:, 0]] - P[ue[:, 1]], axis=1) > most); mid = np.full(len(ue), -1); mid[cut] = len(P) + np.arange(cut.sum()); P = np.vstack([P, (P[ue[cut, 0]] + P[ue[cut, 1]]) / 2]); o = []
    for (a, b, c), (x, y, z) in zip(F, mid[inv.reshape(-1)].reshape(3, -1).T):
        for _ in range(3):                                                       # turn it until the split sides come first
            if x >= 0 and (z < 0 or y >= 0): break
            a, b, c, x, y, z = b, c, a, y, z, x
        o += [(a, b, c)] if x < 0 else [(a, x, c), (x, b, c)] if y < 0 else [(a, x, c), (x, y, c), (x, b, y)] if z < 0 else [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
    return P, np.array(o)
nf = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); nf /= np.maximum(np.linalg.norm(nf, axis=1, keepdims=True), 1e-9); isw = np.zeros(len(F), bool); PW, FW, NW, k = [], [], [], 0
for a in (0, 2):
    for s in (-1, 1):
        w = (P[F][:, :, a] * s > 49.95).all(1)
        if not w.any(): continue
        isw |= w; u, fw = np.unique(F[w], return_inverse=True); p, fw = P[u], fw.reshape(-1, 3)
        for _ in range(5): p, fw = split(p, fw, 4.0)
        PW.append(p); FW.append(fw + k); k += len(p); NW.append(np.tile(np.eye(3)[a] * s, (len(p), 1)))
F = F[~isw]; used = np.unique(F); mp = np.full(len(P), -1); mp[used] = np.arange(len(used)); P, F = P[used], mp[F]; PW, FW, NW = np.vstack(PW), np.vstack(FW), np.vstack(NW); log('cut faces', len(PW), len(FW))
def f_at(Q): o = np.empty(len(Q), np.float32); L.probe(len(Q), a4(Q), h, smooth, bare, n, -50, cell, bw, bo, len(bo), o); return o
def v_at(Q): o = np.empty(len(Q), np.float32); L.pick(len(Q), a4(Q), vol, N, a4(LO), H, o); return o
e = 0.12; NN = np.stack([f_at(P + np.eye(3)[i] * e) - f_at(P - np.eye(3)[i] * e) for i in range(3)], 1).astype(float); NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-9)
fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); vn = np.zeros_like(P); [np.add.at(vn, F[:, i], fn) for i in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
if (vn * NN).sum(1).mean() < 0: F = F[:, ::-1]; vn = -vn
wall = np.maximum(np.abs(P[:, 0]), np.abs(P[:, 2])) > 49.8; NN = np.where((((vn * NN).sum(1) > 0.2) & ~wall)[:, None], NN * 0.6 + vn * 0.4, vn); bad = ~(np.linalg.norm(NN, axis=1) > 1e-6) | ~np.isfinite(NN).all(1); NN[bad] = [0, 1, 0]; NN /= np.linalg.norm(NN, axis=1, keepdims=True); log('normals')

# ---------------- shade, and what lies loose ----------------
def away(Q, D, far, start): o = np.empty(len(Q), np.float32); L.away(len(Q), a4(np.clip(Q, [-48.8, -90, -48.8], [48.8, 0, 48.8])), a4(D), far, start, 26, vol, N, a4(LO), H, o); return o
sky = np.zeros(len(P)); w = 0; nr = 48
for i in range(nr): c = 1 - (i + 0.5) / nr * 0.93; a = i * 2.39996; D = np.array([np.sqrt(1 - c * c) * np.cos(a), c, np.sqrt(1 - c * c) * np.sin(a)]); cw = np.clip(NN @ D * 0.75 + 0.25, 0, 1); sky += away(P + NN * 0.25, D, 18, .45) * cw; w = w + cw
sky /= np.maximum(w, 1e-6); near = np.mean([np.clip(v_at(P + NN * q) / q, 0, 1) for q in (0.35, 0.8, 1.6)], 0); sd = np.array([0.30, 0.95, 0.12]); sd /= np.linalg.norm(sd); sw = np.array([sd[0] / 1.333, 0, sd[2] / 1.333]); sw[1] = np.sqrt(1 - sw @ sw); sun = np.mean([away(P + NN * 0.2, (sw + j) / np.linalg.norm(sw + j), 34, .45) for j in np.array([[0, 0, 0], [0.05, 0, 0], [-0.05, 0, 0], [0, 0, 0.05], [0, 0, -0.05]])], 0); log('shade', sky.mean(), sun.mean())
pr = np.sqrt(((P[:, 0] - BOWL[0]) / BOWL[3]) ** 2 + ((P[:, 2] - BOWL[2]) / BOWL[4]) ** 2); up_ = NN[:, 1]; rise = (P[:, 1] - at(h, P[:, 0], P[:, 2])) / np.sqrt(1 + at(steep, P[:, 0], P[:, 2]) ** 2)
sand = np.maximum.reduce([ss(1.25, 0.70, pr) * ss(-14.2, -13.4, P[:, 1]) * ss(0.70, 0.93, up_), ss(0.86, 0.97, up_) * np.maximum(ss(0.75, 0.45, near) * 0.8, ss(-19, -30, P[:, 1])), (1 - at(bare, P[:, 0], P[:, 2])) * ss(.45, .12, rise) * ss(.45, .72, up_)]); C = np.stack([sky, sun, near, sand], 1)
CW = np.stack([np.clip((at(h, PW[:, 0], PW[:, 2]) - PW[:, 1]) / 24, 0, 1), np.ones(len(PW)), np.zeros(len(PW)), np.clip(.5 + (PW[:, 1] - at(rock, PW[:, 0], PW[:, 2])) / 8, 0, 1)], 1)                    # on a cut face: how far under the ground, and how far above the solid rock
if len(PW): nw = np.cross(PW[FW[:, 1]] - PW[FW[:, 0]], PW[FW[:, 2]] - PW[FW[:, 0]]); FW = FW if (nw * NW[FW[:, 0]]).sum() > 0 else FW[:, ::-1]
F = np.vstack([F, FW + len(P)]); P, NN, C = np.vstack([P, PW]), np.vstack([NN, NW]), np.vstack([C, CW])
oct8 = lambda n: (lambda n: (lambda xy, neg: (xy.__setitem__(neg, (1 - np.abs(n[neg][:, 1::-1])) * np.where(n[neg][:, :2] >= 0, 1, -1)), np.clip(np.round(xy * 127), -127, 127).astype(np.int8))[1])(n[:, :2].copy(), n[:, 2] < 0))(n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9))
flat = F.reshape(-1); _, first = np.unique(flat, return_index=True); perm = flat[np.sort(first)]; seen = np.full(len(P), -1); seen[perm] = np.arange(len(perm)); P, NN, C, flat = P[perm], NN[perm], C[perm], seen[flat]
planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes(); lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16); dd = np.diff(np.concatenate([[0], flat])); zz = ((dd << 1) ^ (dd >> 63)).astype(np.uint32); head = json.dumps(dict(n=len(P), m=len(flat), lo=lo.tolist(), hi=hi.tolist())).encode(); head += b' ' * (-len(head) % 4)
blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + oct8(NN).T.tobytes() + np.clip(np.round(C * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz); t = base64.b64encode(gzip.compress(blob, 9, mtime=0)).decode(); open(f'{OUT}/reef.mesh.txt', 'w').write(t); log('mesh', len(P), 'verts', len(flat) // 3, 'tris', len(t), 'bytes', lo, hi)
# true distances for the physics: near the surface from the solid itself, farther off by counting cells. Past the glass it counts as going on, so nothing thinks the wall is a way out
inn = vol < 0; m = int(round((50.4 - 49.96) / H)) + 1; ed = np.pad(inn[m:-m, :, m:-m], ((m, m), (0, 0), (m, m)), mode='edge'); g3 = np.stack(np.gradient(vol, H), 0); sl = np.maximum(np.sqrt((g3 ** 2).sum(0)), 0.3); del g3; far = ndi.distance_transform_edt(~ed, sampling=H) - ndi.distance_transform_edt(ed, sampling=H); far -= np.sign(far) * H * 0.5; k = ss(0.4, 1.0, np.abs(far)); edge = np.zeros(vol.shape[0], bool); edge[:m + 2] = edge[-m - 2:] = True; k[edge] = 1; k[:, :, edge] = 1; dist = ndi.gaussian_filter((vol / sl * (1 - k) + far * k).astype(np.float32), 0.8)
lo2 = np.array([-50, -80, -50]); n2 = np.array([101, 73, 101]); q3 = np.stack(np.meshgrid(*[lo2[i] + 1.0 * np.arange(n2[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3); v = ndi.map_coordinates(dist, ((q3 - LO) / H).T, order=1, mode='nearest'); b = np.clip(np.round(v * 20), -127, 127).astype(np.int8)
head = json.dumps(dict(lo=lo2.tolist(), n=n2.tolist(), step=1.0, per=20, room=round(room))).encode(); head += b' ' * (-len(head) % 4); dl = np.diff(b.astype(np.int16), prepend=0).astype(np.int8); t = base64.b64encode(gzip.compress(np.uint32(len(head)).tobytes() + head + dl.tobytes(), 9, mtime=0)).decode(); open(f'{OUT}/reef.sdf.txt', 'w').write(t); log('distances', len(t), 'bytes; crest top', P[:, 1].max())
