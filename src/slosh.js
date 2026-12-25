import { DIM } from './dim.js';
// Water in a square glass tank, as the sum of its natural modes.
//
// Any small motion of the surface is a mix of cosine shapes that fit between the walls, and each shape is an oscillator:
//   d2(eta)/dt2 = -G a eta + a (g_side . x) - damping,   a = k tanh(k h),   k = pi sqrt(m2 + n2) / L
// That is the exact linear solution for a tank of any depth: right period, right reflections, right flow underneath.
// Tilting or shoving the tank turns gravity sideways, which drives the odd modes. Shaking it up and down changes G in
// time, which is all it takes for Faraday's standing patterns to grow by themselves. calm switches on wave dampers, as tow tanks have.
// Added on top, as modelling: steep water loses energy faster, and a faint breeze keeps ripples alive. S is the size of the tank
// against the first one, 20 m wide: times stretch with its square root, heights in proportion.
// No crest stands higher than the glass, and no trough lays the whole reef bare: a metre short of the rim the surface flattens off, as waves
// that tall do by falling over. flat turns the sum of the modes into where the surface is, give says how much of its slope and speed is left there
const TOP = DIM.RIM - 1, LOW = -18; export const flat = h => h > TOP ? TOP + 1.2 * (1 - Math.exp((TOP - h) / 1.2)) : h < LOW ? LOW - 10 * (1 - Math.exp((h - LOW) / 10)) : h, give = h => h > TOP ? Math.exp((TOP - h) / 1.2) : h < LOW ? Math.exp((h - LOW) / 10) : 1;
export class Slosh {
  constructor(L = 100, h = 80, N = 144) {
    this.L = L; this.h = h; this.N = N; this.S = L / 20; this.sub = L > 60 ? 1 : 3; const M = this.M = N * N; this.e = new Float32Array(M); this.v = new Float32Array(M); this.tex = new Float32Array(M * 4); this.k = new Float32Array(M); this.a = new Float32Array(M); this.dmp = new Float32Array(M); this.wind = new Float32Array(M); this.X = new Float32Array(N); this.cm = new Float32Array(N); this.cn = new Float32Array(N);
    for (let m = 1; m < N; m += 2) this.X[m] = -4 * L / (m * m * Math.PI * Math.PI);                                                    // a level tilt, written in modes
    this.noise = new Float32Array(16384); for (let i = 0; i < 16384; i++) this.noise[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.28318 * Math.random());
    this.breeze = 1; this.calm = 0; this.still_ = 0; this.steep = 0; this.t = 0; this.amp = 0.2; this.G = 9.81; this.gm = new Float32Array(N); this.gn = new Float32Array(N);
    const Q = this.Q = 32, K = this.K = 28; this.ct = new Float32Array(Q * K); for (let i = 0; i < Q; i++) for (let m = 0; m < K; m++) this.ct[i * K + m] = Math.cos(m * Math.PI * i / (Q - 1)); this.g1 = new Float32Array(Q * K); this.g2 = new Float32Array(Q * K); this.H = new Float32Array(Q * Q); this.V = new Float32Array(Q * Q); this.over = new Float32Array(4 * Q); this.lost = 0; this.refill = 1 / 25; this.xe = new Float32Array(Q * Q); this.xv = new Float32Array(Q * Q); this.s1 = new Float32Array(Q * K); this.s2 = new Float32Array(Q * K); this.build(9.81);
  }
  build(G) { this.G = G;
    const { N, L, h } = this; let s2 = 0; for (let n = 0; n < N; n++) for (let m = 0; m < N; m++) { const i = n * N + m, k = this.k[i] = Math.PI / L * Math.hypot(m, n); this.a[i] = k * Math.tanh(k * h); this.dmp[i] = i ? 0.011 / Math.sqrt(this.S) + 0.020 * k ** 1.25 : 0; const k0 = L > 60 ? 0.62 : 1.7, kc = 0.72 * Math.PI * N / L, E = i ? Math.exp(-((k0 / k) ** 2) * 1.3) / (k ** 4 + 0.07 * k0 ** 4) * Math.exp(-((k / kc) ** 4)) : 0; this.wind[i] = E; s2 += E * k * k / 4; }
    for (let i = 1; i < this.M; i++) { const E = this.wind[i] * (L > 60 ? 0.0062 : 0.0105) / s2, w2 = G * this.a[i]; this.wind[i] = Math.sqrt(Math.max(0, 4 * this.dmp[i] * w2 * E)); }                  // set so the slopes average a little under 0.1
  }
  // g: effective gravity in the tank frame (x, y, z); y is negative when the water wants to stay in
  step(dt, g) {
    const { N, M, e, v, a, X, dmp, wind, noise } = this, G = -g[1], sub = this.sub, d = dt / sub, S0 = this.S; if (dt <= 0) return; const extra = (Math.max(0, this.steep - 0.035) * 9 + Math.max(0, this.steep - 0.12) * 40 + Math.max(0, (this.tall ?? 0) / S0 - 3.4) * 1.2) * Math.sqrt(G / 9.81 / S0) + 0.85 * (this.still_ += (this.calm - this.still_) * Math.min(1, dt / 1.5)), bz = this.breeze * Math.sqrt(d); let S = 0;
    for (let q = 0; q < sub; q++) {
      let r = (Math.random() * 16384) | 0; S = 0;
      for (let i = 1; i < M; i++) { const w = a[i]; v[i] += d * (-G * w * e[i]) + (bz ? wind[i] * bz * noise[(r + i) & 16383] : 0); v[i] *= Math.max(0, 1 - 2 * d * (dmp[i] + extra * (0.15 + 0.10 * this.k[i] * S0))); e[i] += d * v[i]; S += this.k[i] * this.k[i] * e[i] * e[i]; }
      for (let m = 1; m < N; m += 2) { v[m] += d * a[m] * g[0] * X[m]; v[m * N] += d * a[m * N] * g[2] * X[m]; }
      this.steep = S / 4;
    }
    this.t += dt; this.coarse();
  }
  // a 32 by 32 look at the surface, wall to wall: highest point, and where water runs up the glass
  coarse() {
    const { Q, K, ct, g1, g2, H, V, e, v, N } = this; g1.fill(0); g2.fill(0); let mx = 0, small = 0;
    for (let n = 0; n < K; n++) for (let i = 0; i < Q; i++) { let a = 0, b = 0; const o = n * N, c = i * K; for (let m = 0; m < K; m++) { a += e[o + m] * ct[c + m]; b += v[o + m] * ct[c + m]; } g1[i * K + n] = a; g2[i * K + n] = b; }
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { let a = 0, b = 0; for (let n = 0; n < K; n++) { a += g1[i * K + n] * ct[j * K + n]; b += g2[i * K + n] * ct[j * K + n]; } H[j * Q + i] = a; V[j * Q + i] = b; const q = Math.abs(a); if (q > mx) mx = q; }
    for (let n = 0; n < N; n += 3) for (let m = n < K ? K : 0; m < N; m += 3) small += e[n * N + m] ** 2; this.tall = mx + 3.5 * Math.sqrt(small * 9 / 4) + 0.02; this.amp = Math.min(this.tall, 10 - LOW + 0.5);
  }
  // Water standing higher than the glass runs over it, at the rate of flow over a weir: q = 0.385 sqrt(2 G) head^1.5 per metre
  // of rim. What leaves takes its height, its share of the motion and its volume with it; the tank is topped up again slowly.
  spill(dt, rim) {
    const { Q, K, ct, H, V, over, xe, xv, s1, s2, e, v, N, L } = this, c = 0.385 * Math.sqrt(2 * this.G), dx = L / (Q - 1); over.fill(0); if (e[0] < 0) e[0] *= 1 - dt * this.refill; let any = 0;
    for (let w = 0; w < 4; w++) for (let i = 0; i < Q; i++) { const a = w < 2 ? i * Q + (w ? 0 : Q - 1) : (w > 2 ? 0 : Q - 1) * Q + i, h = H[a] - rim; if (h <= 0.02 * this.S) continue; if (!any++) { xe.fill(0); xv.fill(0); } const q = c * h ** 1.5, dh = Math.min(q * dt / dx, 0.5 * h), f = dh / (h + 0.4 * this.S), b = a + (w < 2 ? (w ? 1 : -1) : (w > 2 ? Q : -Q)); over[w * Q + i] = dh * dx / dt; xe[a] += dh; xe[b] += dh * 0.5; xv[a] += V[a] * f; xv[b] += V[b] * f * 0.5; }
    if (!any) return 0; const E = i => i === 0 || i === Q - 1 ? 0.5 : 1; let vol = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const k = E(i) * E(j), a = j * Q + i; xe[a] *= k; xv[a] *= k; vol += xe[a] * dx * dx; }
    for (let j = 0; j < Q; j++) for (let m = 0; m < K; m++) { let a = 0, b = 0; for (let i = 0; i < Q; i++) { const x = ct[i * K + m]; a += xe[j * Q + i] * x; b += xv[j * Q + i] * x; } s1[j * K + m] = a; s2[j * K + m] = b; }
    const z = 1 / ((Q - 1) * (Q - 1)); for (let n = 0; n < K; n++) for (let m = 0; m < K; m++) { let a = 0, b = 0; for (let j = 0; j < Q; j++) { const x = ct[j * K + n]; a += s1[j * K + m] * x; b += s2[j * K + m] * x; } const g = z * (n ? 2 : 1) * (m ? 2 : 1), i = n * N + m; e[i] -= a * g; if (i) v[i] -= b * g; }
    this.lost += vol; return vol;
  }
  cosines(x, z, K) { const { L, cm, cn } = this, tx = Math.PI * (x / L + 0.5), tz = Math.PI * (z / L + 0.5), c = Math.cos(tx), d = Math.cos(tz); cm[0] = cn[0] = 1; cm[1] = c; cn[1] = d; for (let m = 2; m < K; m++) { cm[m] = 2 * c * cm[m - 1] - cm[m - 2]; cn[m] = 2 * d * cn[m - 1] - cn[m - 2]; } }
  // a round push on the surface: dv metres per second at the middle, radius R
  poke(x, z, R, dv, lift = 0) {
    const { N, L, v, e, gm, gn } = this; this.cosines(x, z, N); const c0 = Math.PI * R * R / (L * L), q = (Math.PI * R / L) ** 2 / 4; let K = N;
    for (let m = 0; m < N; m++) { const g = (m ? 2 : 1) * Math.exp(-m * m * q); if (g < 1e-4) { K = m; break; } gm[m] = this.cm[m] * g; gn[m] = this.cn[m] * g; }        // a round bump splits into one part for x and one for z
    for (let n = 0; n < K; n++) { const o = n * N, a = c0 * gn[n] * dv, b = c0 * gn[n] * lift; for (let m = n ? 0 : 1; m < K; m++) { v[o + m] += a * gm[m]; if (lift) e[o + m] += b * gm[m]; } }
  }
  height(x, z, K) { return flat(this.stand(x, z, K)); }
  stand(x, z, K = 24) { const { N, e } = this; this.cosines(x, z, K); let s = 0; for (let n = 0; n < K; n++) { let r = 0; const o = n * N; for (let m = 0; m < K; m++) r += e[o + m] * this.cm[m]; s += r * this.cn[n]; } return s; }
  rise(x, z, K = 16) { const { N, v } = this; this.cosines(x, z, K); let s = 0; for (let n = 0; n < K; n++) { let r = 0; const o = n * N; for (let m = 0; m < K; m++) r += v[o + m] * this.cm[m]; s += r * this.cn[n]; } return s; }
  // water velocity below the surface, from the same modes (tank frame)
  flow(x, y, z, out = [0, 0, 0], K = 9) {
    const { N, L, h, v, k } = this, tx = Math.PI * (x / L + 0.5), tz = Math.PI * (z / L + 0.5); y = Math.min(y, 0.5); let u = 0, w = 0, q = 0;
    for (let n = 0; n < K; n++) { const cz = Math.cos(n * tz), sz = Math.sin(n * tz); for (let m = 0; m < K; m++) { const i = n * N + m; if (!i || m + n > K) continue; const kk = k[i], sh = 1 - Math.exp(-2 * kk * h), up = Math.exp(kk * y), dn = Math.exp(-kk * (y + 2 * h)), C = v[i] * (up + dn) / (kk * sh), S = v[i] * (up - dn) / sh, cx = Math.cos(m * tx); u -= C * m * Math.PI / L * Math.sin(m * tx) * cz; q -= C * n * Math.PI / L * cx * sz; w += S * cx * cz; } }
    if (this.tall > TOP) w *= give(this.stand(x, z, 9)); out[0] = u; out[1] = w; out[2] = q; return out;
  }
  energy(G = 9.81) { let E = 0; for (let i = 1; i < this.M; i++) E += this.v[i] ** 2 / this.a[i] + G * this.e[i] ** 2; return E; }
  // state for the graphics card: height and rate per mode
  pack() { const { M, e, v, tex } = this; for (let i = 0, j = 0; i < M; i++, j += 4) { tex[j] = e[i]; tex[j + 1] = v[i]; } return tex; }
}
