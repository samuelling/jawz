// Giant kelp on the reef's crest: fronds rooted in the rock, held up by their floats, trailing along the surface.
// Each is a chain that the water carries about and that she pushes aside, like the hanging kelp among the toys, only upside down.
import { DIM } from './dim.js';
import { BOWL } from './rock.js';
const { A } = DIM, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot;
export const JOINTS = 20, FRONDS = 4;
export class Forest {
  constructor(sim, rock, n = 15, r = Math.random) {
    this.sim = sim; const { P, N, C, count } = rock, at = this.at = [], good = []; for (let i = 0; i < count; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < -14.8 || N[i * 3 + 1] < 0.72 || C[i * 4 + 3] > 120) continue; const u = x - BOWL.at[0], v = z - BOWL.at[1], s = Math.sin(BOWL.az), c = Math.cos(BOWL.az); if (hyp(u / 1.25, v) < 7.2 || u * s + v * c > -1 && Math.abs(u * c - v * s) < 10) continue;                    // none round the hollow, nor on the side it is looked at from
      good.push([x, y, z]); }
    for (let t = 0; at.length < n && t < 4000; t++) { const q = good[r() * good.length | 0]; if (q && at.every(o => hyp(o[0] - q[0], o[2] - q[2]) > 2.3)) at.push(q); }
    at.sort((a, b) => hyp(b[0] - BOWL.at[0], b[2] - BOWL.at[1]) - hyp(a[0] - BOWL.at[0], a[2] - BOWL.at[1])); this.n = at.length; this.S = this.n * FRONDS; const M = this.S * JOINTS; this.p = new Float32Array(M * 3); this.o = new Float32Array(M * 3); this.root = []; this.grown = new Float32Array(this.S); this.t = 0; this.K = 0.5; this.f = [];
    for (let i = 0; i < this.S; i++) { const q = at[i / FRONDS | 0], a = r() * 6.283, d = 0.10 + 0.25 * r(), top = 14 + (i % FRONDS) * 1.2 + 1.5 * r(); this.root.push({ x: q[0] + Math.cos(a) * d, y: q[1] - 0.05, z: q[2] + Math.sin(a) * d, L: -q[1] / top * (1.0 + 0.10 * r()), k: r(), late: (i % FRONDS) * 0.09 }); for (let j = 0; j < JOINTS; j++) { const u = (i * JOINTS + j) * 3, h = Math.min(q[1] + j * this.root[i].L, -0.1), over = Math.max(0, q[1] + j * this.root[i].L); this.p[u] = this.o[u] = this.root[i].x + over * Math.cos(a) * 0.8 + 0.1 * j * Math.cos(a) * 0.2; this.p[u + 1] = this.o[u + 1] = h; this.p[u + 2] = this.o[u + 2] = this.root[i].z + over * Math.sin(a) * 0.8; } } this.size(0.55);
  }
  // K: how much forest there is, 0 to 1. Plants fill in one after another, and each frond has its own length
  size(K) { this.K = K; for (let i = 0; i < this.S; i++) { const t = (i / FRONDS | 0) / this.n * 0.78 + this.root[i].late; this.grown[i] = clamp((K - t) / 0.24, 0, 1); } }
  step(dt, near) {
    if (dt <= 0) return; dt = Math.min(dt, 1 / 30); this.t += dt; const { p, o, sim: S, root } = this, st = S.st, TL = S.P.TL, e = Math.exp(-dt * 2.4), f = this.f, hv = this.hv ??= [0, 0, 0];
    for (let q = 0; q < this.n; q++) { const R = this.at[q], w = f[q] ??= [new Float32Array(3), new Float32Array(3), new Float32Array(3), 0]; [-0.5, -5, -10.5].forEach((y, i) => { const v = S.water(clamp(R[0], -A, A), y, clamp(R[2], -A, A), hv); w[i].set(v); }); w[3] = S.sl.height(R[0], R[2], 24); }
    for (let i = 0; i < this.S; i++) {
      const g = this.grown[i]; if (g < 0.05) continue; const R = root[i], w = f[i / FRONDS | 0], n = 5 + Math.round(g * (JOINTS - 5)), yS = w[3] - 0.05, b = i * JOINTS * 3; p[b] = o[b] = R.x; p[b + 1] = o[b + 1] = R.y; p[b + 2] = o[b + 2] = R.z;
      for (let j = 1; j < n; j++) { const k = b + j * 3, y = p[k + 1], u = y > -5 ? clamp(-y / 5, 0, 1) : clamp((-y - 5) / 5.5, 0, 1), a = y > -5 ? w[0] : w[1], c = y > -5 ? w[1] : w[2], sw = 0.045 * Math.sin(this.t * 0.6 + R.k * 9 + j * 0.42), sx = sw * Math.cos(R.k * 20), sz = sw * Math.sin(R.k * 20), up = y > yS - 0.1 ? 0.6 * (yS - y) : 0.42; for (let m = 0; m < 3; m++) { const fl = a[m] + (c[m] - a[m]) * u + (m === 1 ? up : m ? sz : sx), v = (p[k + m] - o[k + m]) / dt, z = fl + (v - fl) * e; o[k + m] = p[k + m]; p[k + m] += clamp(z, -4, 4) * dt; } if (p[k + 1] > yS) p[k + 1] = yS; }
      for (let it = 0; it < 5; it++) for (let j = 1; j < n; j++) { const a = b + (j - 1) * 3, c = a + 3, dx = p[c] - p[a], dy = p[c + 1] - p[a + 1], dz = p[c + 2] - p[a + 2], l = hyp(dx, dy, dz) || 1e-6; if (l < R.L && it) continue; const m = (l - R.L) / l * (j === 1 ? 1 : 0.5); if (j > 1) { p[a] += dx * m; p[a + 1] += dy * m; p[a + 2] += dz * m; } p[c] -= dx * m; p[c + 1] -= dy * m; p[c + 2] -= dz * m; }
      if (near && hyp(st.p[0] - R.x, st.p[2] - R.z) < TL * 0.75 + 5) for (let j = 1; j < n; j++) { const k = b + j * 3; if (hyp(p[k] - st.p[0], p[k + 1] - st.p[1], p[k + 2] - st.p[2]) > TL * 0.75 + 0.5) continue; const c = near([p[k], p[k + 1], p[k + 2]], 0.10); if (c.gap < 0) for (let m = 0; m < 3; m++) { p[k + m] -= c.n[m] * c.gap; o[k + m] += (p[k + m] - c.v[m] * dt * 0.35 - o[k + m]) * 0.5; } }
    }
  }
  // blades and stems for the graphics card
  pack(kp, kd, sp, sd) {
    const { p } = this; let a = 0, b = 0; for (let i = 0; i < this.S; i++) { const g = this.grown[i]; if (g < 0.05) continue; const n = 5 + Math.round(g * (JOINTS - 5)), o = i * JOINTS * 3, L = this.root[i].L; for (let j = 0; j < n; j++) { const q = o + j * 3, e = j < n - 1 ? q : q - 3, dx = p[e + 3] - p[e], dy = p[e + 4] - p[e + 1], dz = p[e + 5] - p[e + 2], l = hyp(dx, dy, dz) || 1, ph = (i * 0.37 + j * 0.382) % 1; if (j < n - 1) { const s = b++ * 4; sp[s] = p[q]; sp[s + 1] = p[q + 1]; sp[s + 2] = p[q + 2]; sp[s + 3] = l; sd[s] = dx / l; sd[s + 1] = dy / l; sd[s + 2] = dz / l; sd[s + 3] = ph; } if (j < 2) continue; for (let h = 0; h < 2; h++) { const s = a++ * 4, t = h * 0.5; kp[s] = p[q] + dx * t; kp[s + 1] = p[q + 1] + dy * t; kp[s + 2] = p[q + 2] + dz * t; kp[s + 3] = (0.78 + 0.42 * ((i * 5 + j * 3 + h * 2) % 7) / 7) * (j < 4 ? 0.6 : 1) * (0.7 + 0.3 * g); kd[s] = dx / l; kd[s + 1] = dy / l; kd[s + 2] = dz / l; kd[s + 3] = (ph + h * 0.5 + 0.03 * j) % 1; } } } return [a, b];
  }
}
