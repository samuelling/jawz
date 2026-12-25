// Scent in moving water, and a shark's two nostrils.
//
// A bucket of chum becomes a few dozen parcels of juice. Each is carried by the same water that moves everything else (the slow
// current round the tank, the slosh, passing bodies), spreads faster the bigger it gets, and thins out until it falls below what
// a shark's nose can register. Where parcels overlap they add up. Nothing knows where the source is, least of all the shark.
import { DIM } from './dim.js';
const { A, H } = DIM, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, W = Math.PI / (2 * A);
export const BUCKET = { litres: 20, mol: 2.0, blood: 0.0065, bag: 0.0080, last: 280, hid: 0.0110 };       // scent in one bucket (mol) and blood in it (m3); then what a hung bag of fish leaks each half second (mol), and for how long (s)

// The current that keeps a big aquarium's water turning over: one slow gyre, with a few drifting eddies in it. It is built from a
// stream function that vanishes at the glass, so it never creates water and never flows through a wall.
export class Current {
  constructor(r = Math.random) { this.U = 0.32; this.t = 0; this.on = 1; this.go = 1; this.e = [[23, 0.055], [31, 0.06], [41, 0.06]].map(([L, u]) => ({ k: 2 * Math.PI / L, a: u * L / (2 * Math.PI), p: r() * 6.28, q: r() * 6.28, w: 0.012 + 0.02 * r(), s: 0.010 + 0.02 * r(), c: r() * 3 })); }
  step(dt) { this.t += dt; this.on += (this.go - this.on) * Math.min(1, dt / 4); }              // go: 1 running, 0 pumps off
  at(x, y, z, out) {
    const U = this.U * this.on; if (U < 1e-3) { out[0] = out[1] = out[2] = 0; return out; } const cx = Math.cos(W * x), sx = Math.sin(W * x), cz = Math.cos(W * z), sz = Math.sin(W * z), g = 0.62 + 0.38 * Math.exp(Math.min(y, 0) / 25); let S = 0, Sx = 0, Sz = 0;
    for (const e of this.e) { const a = Math.cos(e.c) * x + Math.sin(e.c) * z, b = -Math.sin(e.c) * x + Math.cos(e.c) * z, A1 = e.k * a + e.p + e.w * this.t, B1 = e.k * b + e.q - e.s * this.t, sa = Math.sin(A1), ca = Math.cos(A1), sb = Math.sin(B1), cb = Math.cos(B1), da = e.a * e.k * ca * sb, db = e.a * e.k * sa * cb; S += e.a * sa * sb; Sx += da * Math.cos(e.c) - db * Math.sin(e.c); Sz += da * Math.sin(e.c) + db * Math.cos(e.c); }
    const E = cx * cz, k = this.on; out[0] = g * (U * cx * sz + k * (-W * cx * sz * S + E * Sz)); out[2] = g * (-U * sx * cz - k * (-W * sx * cz * S + E * Sx)); out[1] = 0; return out;
  }
}

export class Scent {
  constructor(N = 1000, r = Math.random) { this.N = N; this.r = r; this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.s = new Float32Array(N); this.m = new Float32Array(N); this.b = new Float32Array(N); this.w = new Float32Array(N); this.age = new Float32Array(N); this.i = 0; this.live = 0; this.jobs = []; this.bits = []; this.spread = 0.020; }
  // one parcel: place, width, moles of scent, cubic metres of blood, sinking speed
  add(x, y, z, s, m, b, w = 0) { let i = this.i, n = 0; while (this.m[i] > 0 && n++ < 40) i = (i + 1) % this.N; if (n >= 40) { let lo = 1e9; for (let j = 0; j < this.N; j++) { const c = this.m[j] / this.s[j] ** 3; if (c < lo) { lo = c; i = j; } } } this.i = (i + 1) % this.N; this.p[i * 3] = this.o[i * 3] = x; this.p[i * 3 + 1] = this.o[i * 3 + 1] = y; this.p[i * 3 + 2] = this.o[i * 3 + 2] = z; this.s[i] = s; this.m[i] = m; this.b[i] = b; this.w[i] = w; this.age[i] = 0; this.live ||= 1; }
  // tip a bucket over the side: it goes in over two seconds, with a few loose pieces of fish. A net bag of fish is left hanging under a
  // moored float, so the current draws a real trail away from one fixed place
  pour(x, z, k = 1) { this.jobs.push({ x, z, k, t: 0, n: 0 }); this.bits.push({ bag: true, at: [x, z], p: [x, 0.4, z], v: [0, -1, 0], f: [1, 0, 0], sink: 0, L: 0.7, t: 0, left: 3, drip: 0, turn: 0 }); for (let i = 0; i < 3; i++) this.bits.push({ p: [x + (this.r() - 0.5) * 1.6, 0.6 + 0.3 * i, z + (this.r() - 0.5) * 1.6], v: [0, -1, 0], f: [this.r() - 0.5, 0, this.r() - 0.5], sink: i ? 0.035 + 0.05 * this.r() : 0, L: 0.30 + 0.12 * this.r(), t: 0, turn: this.r() * 6 }); while (this.bits.length > 24) this.bits.shift(); }
  // concentration at a point, mol per litre
  at(x, y, z) { const { p, s, m, N } = this; if (!this.live) return 0; let c = 0; for (let i = 0, j = 0; i < N; i++, j += 3) { if (m[i] <= 0) continue; const q = s[i], dx = p[j] - x, r2 = 12 * q * q; if (dx * dx > r2) continue; const dy = p[j + 1] - y, dz = p[j + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > r2) continue; c += m[i] / (15.7496 * q * q * q) * Math.exp(-0.5 * d2 / (q * q)); } return c * 1e-3; }
  step(dt, flow, top, stir) {
    const { p, s, m, w, age, N, r } = this; for (let k = this.jobs.length - 1; k >= 0; k--) { const J = this.jobs[k]; J.t += dt; while (J.n < 64 && J.n < J.t * 32) { J.n++; const u = r(), a = r() * 6.283, q = 1.1 * Math.sqrt(r()); this.add(J.x + Math.cos(a) * q, u < 0.25 ? -0.12 : -0.3 - 1.5 * r(), J.z + Math.sin(a) * q, 0.16 + 0.1 * r(), BUCKET.mol * J.k / 64, BUCKET.blood * J.k / 64, u < 0.25 ? -1 : u < 0.55 ? 0.03 + 0.06 * r() : 0.012 * r()); } if (J.n >= 64) this.jobs.splice(k, 1); }
    let n = 0; const K = this.spread;
    for (let i = 0, j = 0; i < N; i++, j += 3) { if (m[i] <= 0) continue; n++; age[i] += dt; const x = p[j], y = p[j + 1], z = p[j + 2]; const fo = flow(x, y, z), kk = K * Math.pow(Math.max(s[i], 0.1), 4 / 3) * (1 + stir(x, y, z)), j1 = Math.sqrt(1.2 * kk * dt), g = () => (r() + r() + r() - 1.5) * 1.6; p[j] = clamp(x + fo[0] * dt + g() * j1, -A + 0.1, A - 0.1); p[j + 2] = clamp(z + fo[2] * dt + g() * j1, -A + 0.1, A - 0.1); const t = top(x, z); p[j + 1] = w[i] < 0 ? t - 0.1 : clamp(y + (fo[1] - w[i] * Math.exp(-age[i] / 400)) * dt + g() * j1 * 0.5, -H + 0.2, t - 0.05); s[i] += kk / s[i] * dt * 0.8; if (s[i] > 7 || m[i] / (s[i] * s[i] * s[i]) < 4e-5) m[i] = 0; }
    this.live = n;
    // pieces of fish: they drop, float or settle, and leak
    for (let k = this.bits.length - 1; k >= 0; k--) { const b = this.bits[k], q = b.p, t = top(q[0], q[2]); b.t += dt; if (b.hid) { if (b.hid.kg < 0.12 * b.hid.kg0 || b.hid.lost) { this.bits.splice(k, 1); continue; } if ((b.drip -= dt) < 0) { b.drip = 0.5; this.add(q[0] + (r() - 0.5) * 0.3, q[1] + 0.25 * r(), q[2] + (r() - 0.5) * 0.3, 0.14 + 0.08 * r(), BUCKET.hid, 0, 0); } continue; }          // a fish tucked away in the reef leaks where it lies
      if (b.bag) { const fo = flow(b.at[0], -1.3, b.at[1]), a = Math.min(1, dt * 1.5); q[0] += (b.at[0] + clamp(fo[0] * 1.6, -0.9, 0.9) - q[0]) * a; q[2] += (b.at[1] + clamp(fo[2] * 1.6, -0.9, 0.9) - q[2]) * a; q[1] += (t - 1.35 - q[1]) * Math.min(1, dt * 2.5); b.top = t; if (b.t > BUCKET.last) { this.bits.splice(k, 1); continue; } if ((b.drip -= dt) < 0) { b.drip = 0.5; this.add(q[0], q[1], q[2], 0.13 + 0.06 * r(), BUCKET.bag * (0.4 + 0.2 * b.left), 1.6e-5, 0.006 * r()); } continue; }
      if (b.whole && !b.wet && q[1] <= t + 0.02) { b.wet = true; b.splash = [q[0], t, q[2]]; b.v[1] *= 0.25; }
      if (q[1] > t + 0.02) { b.v[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) q[i] += b.v[i] * dt; continue; } const fo = flow(q[0], Math.min(q[1], t), q[2]), vy = b.sink ? fo[1] - b.sink : (t - 0.10 - q[1]) * 4; b.v[1] += (vy - b.v[1]) * Math.min(1, dt * 3); b.v[0] += (fo[0] - b.v[0]) * Math.min(1, dt * 2); b.v[2] += (fo[2] - b.v[2]) * Math.min(1, dt * 2); for (let i = 0; i < 3; i++) q[i] += b.v[i] * dt; if (q[1] < -H + 0.15) { q[1] = -H + 0.15; b.v = [0, 0, 0]; } b.turn += dt * 0.25; if (b.t > 600) { this.bits.splice(k, 1); continue; } if (r() < dt * 0.25 && b.t < 200) this.add(q[0], q[1] + 0.1, q[2], 0.14, 0.0006, 6e-6, 0.004); }
  }
}

// Two nostrils. Each registers scent against what it has just got used to, so what counts is walking into a patch, not sitting in one.
export class Nose {
  constructor() { this.c = [0, 0]; this.bg = [0, 0]; this.on = [false, false]; this.t = [-99, -99]; this.last = -99; this.side = 0; this.lag = null; this.wait = 0; this.block = [false, false]; this.r = [0, 0]; }
  // thr: faintest concentration, mol per litre. Returns the side to turn to when a decision falls (-1 left, 1 right), otherwise 0
  step(dt, now, cL, cR, thr) {
    let out = 0; const c = [this.block[0] ? 0 : cL, this.block[1] ? 0 : cR]; for (let i = 0; i < 2; i++) { this.c[i] = c[i]; this.bg[i] += (c[i] - this.bg[i]) * Math.min(1, dt / 3.5); const r = this.r[i] = c[i] / (c[i] + thr + 1.6 * this.bg[i]), was = this.on[i]; this.on[i] = r > (was ? 0.27 : 0.42); if (this.on[i]) this.last = now; if (this.on[i] && !was) { this.t[i] = now; if (!this.wait) { this.wait = now; this.first = i; } } }
    // The first side to smell it wins if the other follows within about half a second. Together, or a second apart, says nothing. If the other never does, she turns to the side that did
    if (this.wait) { const o = 1 - this.first, gap = this.t[o] >= this.wait ? this.t[o] - this.wait : null; if (gap !== null) { this.lag = gap; out = gap >= 0.05 && gap <= 0.75 ? (this.first ? 1 : -1) : 0; this.wait = 0; } else if (now - this.wait > 1.25) { this.lag = null; out = this.first ? 1 : -1; this.wait = 0; } } if (out) this.side = out; return out;
  }
  get any() { return this.on[0] || this.on[1]; }
}
