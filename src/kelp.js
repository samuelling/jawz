// Giant kelp on the reef's crest: fronds rooted in the rock, held up by their floats, trailing along the surface.
// Each is a chain that the water carries about and that she pushes aside, like the hanging kelp among the toys, only upside down.
import { DIM } from './dim.js';
import { BOWL } from './rock.js';
const { A } = DIM, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot;
export const JOINTS = 20, FRONDS = 7;
export class Forest {
  constructor(sim, rock, n = 15, r = Math.random) {
    this.sim = sim; const { P, N, C, count } = rock, at = this.at = [], good = []; for (let i = 0; i < count; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < -14.8 || N[i * 3 + 1] < 0.72 || C[i * 4 + 3] > 120) continue; const u = x - BOWL.at[0], v = z - BOWL.at[1], s = Math.sin(BOWL.az), c = Math.cos(BOWL.az); if (hyp(u / 1.25, v) < 7.2 || u * s + v * c > -1 && Math.abs(u * c - v * s) < 10) continue;                    // none round the hollow, nor on the side it is looked at from
      good.push([x, y, z]); }
    for (let t = 0; at.length < n && t < 4000; t++) { const q = good[r() * good.length | 0]; if (q && at.every(o => hyp(o[0] - q[0], o[2] - q[2]) > 2.3)) at.push(q); }
    at.sort((a, b) => hyp(b[0] - BOWL.at[0], b[2] - BOWL.at[1]) - hyp(a[0] - BOWL.at[0], a[2] - BOWL.at[1])); this.n = at.length; this.S = this.n * FRONDS; const M = this.S * JOINTS; this.p = new Float32Array(M * 3); this.o = new Float32Array(M * 3); this.root = []; this.grown = new Float32Array(this.S); this.t = 0; this.K = 0.5; this.f = [];
    for (let i = 0; i < this.S; i++) { const q = at[i / FRONDS | 0], a = r() * 6.283, d = 0.05 + 0.13 * r(), top = 13 + (i % FRONDS) * 0.85 + 1.5 * r(); this.root.push({ x: q[0] + Math.cos(a) * d, y: q[1] - 0.05, z: q[2] + Math.sin(a) * d, L: -q[1] / top * (1.0 + 0.10 * r()), k: r(), ox: Math.cos(a) * (0.03 + 0.075 * r()), oz: Math.sin(a) * (0.03 + 0.075 * r()), late: (i % FRONDS) * 0.05 }); for (let j = 0; j < JOINTS; j++) { const u = (i * JOINTS + j) * 3, h = Math.min(q[1] + j * this.root[i].L, -0.1), over = Math.max(0, q[1] + j * this.root[i].L); this.p[u] = this.o[u] = this.root[i].x + over * Math.cos(a) * 0.8 + 0.1 * j * Math.cos(a) * 0.2; this.p[u + 1] = this.o[u + 1] = h; this.p[u + 2] = this.o[u + 2] = this.root[i].z + over * Math.sin(a) * 0.8; } } this.size(0.55);
  }
  // K: how much forest there is, 0 to 1. Plants fill in one after another, and each frond has its own length
  size(K) { this.K = K; for (let i = 0; i < this.S; i++) { const t = (i / FRONDS | 0) / this.n * 0.78 + this.root[i].late; this.grown[i] = clamp((K - t) / 0.24, 0, 1); } }
  step(dt, near) {
    if (dt <= 0) return; dt = Math.min(dt, 1 / 30); this.t += dt; const { p, o, sim: S, root } = this, st = S.st, TL = S.P.TL, e = Math.exp(-dt * 2.4), f = this.f, hv = this.hv ??= [0, 0, 0];
    for (let q = 0; q < this.n; q++) { const R = this.at[q], w = f[q] ??= [new Float32Array(3), new Float32Array(3), new Float32Array(3), 0]; [-0.5, -5, -10.5].forEach((y, i) => { const v = S.water(clamp(R[0], -A, A), y, clamp(R[2], -A, A), hv); w[i].set(v); }); w[3] = S.sl.height(R[0], R[2], 24); }
    for (let i = 0; i < this.S; i++) {
      const g = this.grown[i]; if (g < 0.05) continue; const R = root[i], w = f[i / FRONDS | 0], n = 5 + Math.round(g * (JOINTS - 5)), yS = w[3] - 0.05, b = i * JOINTS * 3; p[b] = o[b] = R.x; p[b + 1] = o[b + 1] = R.y; p[b + 2] = o[b + 2] = R.z;
      for (let j = 1; j < n; j++) { const k = b + j * 3, y = p[k + 1], u = y > -5 ? clamp(-y / 5, 0, 1) : clamp((-y - 5) / 5.5, 0, 1), a = y > -5 ? w[0] : w[1], c = y > -5 ? w[1] : w[2], sw = 0.045 * Math.sin(this.t * 0.6 + R.k * 9 + j * 0.42), sx = sw * Math.cos(R.k * 20) + R.ox, sz = sw * Math.sin(R.k * 20) + R.oz, up = y > yS - 0.1 ? 0.6 * (yS - y) : 0.42; for (let m = 0; m < 3; m++) { const fl = a[m] + (c[m] - a[m]) * u + (m === 1 ? up : m ? sz : sx), v = (p[k + m] - o[k + m]) / dt, z = fl + (v - fl) * e; o[k + m] = p[k + m]; p[k + m] += clamp(z, -4, 4) * dt; } if (p[k + 1] > yS) p[k + 1] = yS; }
      for (let it = 0; it < 5; it++) for (let j = 1; j < n; j++) { const a = b + (j - 1) * 3, c = a + 3, dx = p[c] - p[a], dy = p[c + 1] - p[a + 1], dz = p[c + 2] - p[a + 2], l = hyp(dx, dy, dz) || 1e-6; if (l < R.L && it) continue; const m = (l - R.L) / l * (j === 1 ? 1 : 0.5); if (j > 1) { p[a] += dx * m; p[a + 1] += dy * m; p[a + 2] += dz * m; } p[c] -= dx * m; p[c + 1] -= dy * m; p[c + 2] -= dz * m; }
      // a stem is springy: slack in it makes bows and not corners
      for (let j = 1; j < n - 1; j++) { const c = b + j * 3; for (let m = 0; m < 3; m++) p[c + m] += 0.08 * ((p[c - 3 + m] + p[c + 3 + m]) / 2 - p[c + m]); }
      if (near && hyp(st.p[0] - R.x, st.p[2] - R.z) < TL * 0.75 + 5) for (let j = 1; j < n; j++) { const k = b + j * 3; if (hyp(p[k] - st.p[0], p[k + 1] - st.p[1], p[k + 2] - st.p[2]) > TL * 0.75 + 0.5) continue; const c = near([p[k], p[k + 1], p[k + 2]], 0.10); if (c.gap < 0) for (let m = 0; m < 3; m++) { p[k + m] -= c.n[m] * c.gap; o[k + m] += (p[k + m] - c.v[m] * dt * 0.35 - o[k + m]) * 0.5; } }
    }
  }
  // blades, floats and stems for the graphics card, following a smooth curve through the joints. near and far: arrays to fill, fine blades up to
  // 11 metres off. hung: the bunch among the toys, whose strands hang from a bar
  pack(cam, B, hung) {
    const N = { near: 0, far: 0, bulb: 0, stem: 0 }, q = [0, 0, 0], d = [0, 0, 0], put = (k, s, o) => { const [a, b] = B[k], i = N[k]; if (i * 4 + 4 > a.length) return; N[k]++; a[i * 4] = q[0]; a[i * 4 + 1] = q[1]; a[i * 4 + 2] = q[2]; a[i * 4 + 3] = s; b[i * 4] = d[0]; b[i * 4 + 1] = d[1]; b[i * 4 + 2] = d[2]; b[i * 4 + 3] = o; };
    // p: joints, o: where this strand begins in it, n: how many, id and own: its number and a number of its own, g: how far grown, size: of its blades
    const dress = (p, o, n, id, own, g, size, many, cut) => {
      const at = (j, u) => { const e = m => o + clamp(m, 0, n - 1) * 3, a = e(j - 1), b = e(j), c = e(j + 1), f = e(j + 2), u2 = u * u, u3 = u2 * u; let l = 0; for (let m = 0; m < 3; m++) { const A = p[a + m], P = p[b + m], C = p[c + m], D = p[f + m]; q[m] = 0.5 * (2 * P + (C - A) * u + (2 * A - 5 * P + 4 * C - D) * u2 + (3 * P - A - 3 * C + D) * u3); d[m] = 0.5 * (C - A + 2 * (2 * A - 5 * P + 4 * C - D) * u + 3 * (3 * P - A - 3 * C + D) * u2); l += d[m] * d[m]; } l = Math.sqrt(l) || 1; for (let m = 0; m < 3; m++) d[m] /= l; return l; };
      for (let j = 0; j < n - 1; j++) { at(j, 0); let x = q[0], y = q[1], z = q[2]; for (let k = 1; k <= cut; k++) { at(j, k / cut); const X = q[0], Y = q[1], Z = q[2], l = hyp(X - x, Y - y, Z - z) || 1e-6; d[0] = (X - x) / l; d[1] = (Y - y) / l; d[2] = (Z - z) / l; q[0] = x; q[1] = y; q[2] = z; put('stem', l, own); x = X; y = Y; z = Z; }
        if (j < 1) continue; for (let k = 0; k < many; k++) { const w = j * 60 + k * 60 / many, h1 = Math.abs(Math.sin(w * 12.9898 + id * 78.233) * 43758.5453) % 1, h2 = h1 * 97.31 % 1, h3 = h1 * 631.7 % 1, u = (k + 0.75 * h1) / many; at(j, clamp(u, 0, 0.99)); const s = size * (0.50 + 0.48 * h2) * clamp(0.35 + j * 0.2, 0, 1) * clamp((n - 0.6 - j - u) * 0.8, 0.22, 1) * (0.72 + 0.28 * g), ph = (h3 + own) % 1, z = hyp(q[0] - cam[0], q[1] - cam[1], q[2] - cam[2]); put(z < 11 ? 'near' : 'far', s, ph); if (z < 15) put('bulb', s, ph); } } };
    if (hung) { const J = hung.p.length / 3 / hung.n, P = this.hp = this.hp?.length === J * 3 ? this.hp : new Float32Array(J * 3), z = hyp(hung.at[0] - cam[0], cam[1], hung.at[1] - cam[2]); for (let i = 0; i < hung.n; i++) { for (let j = 0; j < J; j++) for (let m = 0; m < 3; m++) P[j * 3 + m] = hung.p[(i * J + J - 1 - j) * 3 + m]; dress(P, 0, J, 500 + i, (i * 0.37) % 1, 1, 0.62 + 0.20 * hung.k, z < 26 ? 3 : 2, z < 14 ? 5 : 3); } }
    for (let i = 0; i < this.S; i++) { const g = this.grown[i]; if (g < 0.05) continue; const R = this.root[i], dist = hyp(R.x - cam[0], Math.max(0, cam[1], -cam[1] + R.y - 3), R.z - cam[2]); dress(this.p, i * JOINTS * 3, 5 + Math.round(g * (JOINTS - 5)), i, R.k, g, 1, dist < 26 ? 5 : dist < 60 ? 4 : 3, dist < 14 ? 3 : dist < 40 ? 2 : 1); }
    return N;
  }
}
