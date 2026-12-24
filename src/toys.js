// Things you can put in the water for her: fish to eat, a ball, a bell on a line, hanging kelp, a fish on a string.
//
// Each is a body of its own, with weight, float and drag, moved by the same water as everything else. When she runs into one,
// momentum passes between them, so what the ball does after she has nosed it comes out of the collision.
import { DIM } from './dim.js';
import { massOf } from './body.js';
const { A, H, RIM } = DIM, RHO = 1025, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const nrm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// what she is fed: a sixth of what her stomach holds at a time, so the fish grows as she does. Length follows weight as in any plump fish
export const fishFor = TL => { const kg = massOf(TL) * 0.0167; return { kg, name: kg < 1 ? 'mackerel' : kg < 6 ? 'salmon' : 'tuna' }; }, fishLen = kg => Math.cbrt(kg / 9.6);
const KN = 13;                                                                // joints in one strand of kelp

export class Toys {
  constructor(sim, r = Math.random) { this.sim = sim; this.r = r; this.fish = []; this.ball = this.kelp = this.line = null; this.bell = null; this.time = 0; }
  y(x, z) { return this.sim.sl.height(clamp(x, -A, A), clamp(z, -A, A), 40); }
  flow(p) { return this.sim.water(p[0], Math.min(p[1], 0), p[2], this.fo ??= [0, 0, 0]); }
  say(k, o) { this.sim.events.push({ k, ...o }); }
  // ---------------- food ----------------
  feed(x, z, f = fishFor(this.sim.P.TL), from) { const m = A - 1; x = clamp(x, -m, m); z = clamp(z, -m, m); const a = this.r() * 6.283, b = { kg: f.kg, name: f.name, L: fishLen(f.kg), p: from ?? [x, this.y(x, z) + 2.2, z], v: [0, -1.5, 0], f: nrm([Math.cos(a), -0.9, Math.sin(a)]), a, spin: (this.r() - 0.5) * 2, t: 0, wet: false, sink: 0.17 + 0.05 * this.r() }; this.fish.push(b); if (this.fish.length > 24) this.fish.shift(); return b; }
  fall(b, dt) {
    b.t += dt; if (b.held) { b.held += dt; return; } const { p, v } = b, y = this.y(p[0], p[2]);
    if (!b.wet) { v[1] -= Math.max(0.5, -this.sim.gw[1]) * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt; if (p[1] < y) { b.wet = true; b.in = this.time; this.sim.sl.poke(p[0], p[2], 0.8, v[1] * 0.10 * Math.cbrt(b.kg)); this.say('plop', { p: [p[0], y, p[2]], v: v[1], kg: b.kg, fish: b }); } return; }
    const w = this.flow(p), k = Math.min(1, dt * 1.6); v[0] += (w[0] - v[0]) * k; v[2] += (w[2] - v[2]) * k; v[1] += (w[1] - b.sink - v[1]) * Math.min(1, dt * 2.4); for (let i = 0; i < 3; i++) p[i] += v[i] * dt;                  // it plunges, slows, and then sinks at its own pace
    b.a += b.spin * dt * 0.35; const roll = 0.45 * Math.sin(b.t * 0.7 + b.a), q = nrm([Math.cos(b.a), clamp(v[1] * 0.35, -0.9, 0) - 0.12 + 0.10 * roll, Math.sin(b.a)]), e = Math.min(1, dt * 1.5); for (let i = 0; i < 3; i++) b.f[i] += (q[i] - b.f[i]) * e; if (p[1] < -H + 0.1) { p[1] = -H + 0.1; this.settle(b, dt); } else if (this.sim.rock && p[1] < -7 && this.sim.rock.d(p[0], p[1], p[2]) < 0.6) { const n = this.rn ??= [0, 1, 0], o = this.sim.rock.over(p[0], p[1], p[2], n), m = 0.045 * b.L; if (o < m) { for (let i = 0; i < 3; i++) p[i] += n[i] * (m - o); const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (vn < 0) for (let i = 0; i < 3; i++) v[i] -= n[i] * vn; const g = Math.exp(-dt * (n[1] > 0.55 ? 6 : 0.6)); v[0] *= g; v[1] *= g; v[2] *= g; if (n[1] > 0.45 || hyp(...v) < 0.05) this.settle(b, dt); } } for (const i of [0, 2]) p[i] = clamp(p[i], -A + 0.3, A - 0.3);          // it slides off anything steep, and lies where it is flat
  }
  // on the bottom: from here it belongs to the reef
  settle(b, dt) { b.floor = (b.floor ?? 0) + dt; if (b.floor > 0.6 && !b.gone && this.sim.eco) { b.gone = true; const f = nrm([b.f[0], 0, b.f[2]]); this.sim.eco.land(b.p, b.kg, b.L, 'fish', f); this.say('landed_', { fish: b }); } }
  // ---------------- her body as something to bump into ----------------
  near(q, r = 0) { return this.sim.near(q, r); }
  // two bodies meet: b.m is what the thing weighs with the water it drags, sh how much of her gets behind it
  bump(b, dt, e = 0.35) {
    if (hyp(b.p[0] - this.sim.st.p[0], b.p[1] - this.sim.st.p[1], b.p[2] - this.sim.st.p[2]) > this.sim.P.TL * 0.8 + b.r) return 0; const c = this.near(b.p, b.r); if (c.gap > 0) return 0; const S = this.sim, n = c.n, u = [b.v[0] - c.v[0], b.v[1] - c.v[1], b.v[2] - c.v[2]], vn = Math.max(-4, u[0] * n[0] + u[1] * n[1] + u[2] * n[2]), M = S.b.mass * 0.45; for (let i = 0; i < 3; i++) b.p[i] -= n[i] * c.gap * 0.7; if (vn >= 0) return 0;
    const J = -(1 + e) * vn / (1 / b.me + 1 / M), t = [u[0] - n[0] * vn, u[1] - n[1] * vn, u[2] - n[2] * vn]; for (let i = 0; i < 3; i++) b.v[i] += J / b.me * n[i] - t[i] * 0.10; const k = S.b.inv(n.map(x => -x * J / S.b.mass)); for (let i = 0; i < 3; i++) S.b.V[i] += k[i]; if (b.w) { const q = cross(n, t); for (let i = 0; i < 3; i++) b.w[i] += (q[i] / b.r * 0.6 - b.w[i]) * 0.5; } b.by = c.s; return -vn;
  }
  // ---------------- a ball ----------------
  // as light as an inflated fender, so it rides high, bobs, and pops up when it is pushed under
  toss(x, z, v = [0, 0, 0]) { const r = clamp(0.115 * this.sim.P.TL, 0.15, 0.5); this.ball = { p: [clamp(x, -A + 1, A - 1), this.y(x, z) + 1.6, clamp(z, -A + 1, A - 1)], v: [...v], w: [0.6, 0.2, 0.9], q: [0, 0, 0, 1], r, m: 130 * 4.18879 * r ** 3, me: 1, t: 0, hits: 0, air: true }; return this.ball; }
  roll(b, dt) {
    const g = this.sim.gw, y = this.y(b.p[0], b.p[2]), V = 4.18879 * b.r ** 3, t = clamp((y - b.p[1] + b.r) / (2 * b.r), 0, 1), s = t * t * (3 - 2 * t), w = this.flow(b.p), me = b.me = b.m + 0.5 * RHO * V * s, u = [w[0] - b.v[0], w[1] - b.v[1], w[2] - b.v[2]], sp = hyp(...u), cd = 0.5 * RHO * 0.47 * Math.PI * b.r * b.r * s * sp + RHO * V * s * 1.1; b.t += dt; b.s = s;
    for (let i = 0; i < 3; i++) { const F = b.m * g[i] - RHO * V * s * g[i] + cd * u[i]; b.v[i] += F / me * dt; } for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; for (const i of [0, 2]) if (Math.abs(b.p[i]) > A - b.r) { b.p[i] = Math.sign(b.p[i]) * (A - b.r); b.v[i] *= -0.45; }
    if (b.air && s > 0.02) { b.air = false; const v = hyp(...b.v); if (v > 1) this.say('plop', { p: [b.p[0], y, b.p[2]], v: -v, kg: 0.4 + 9 * b.r ** 2, ball: true }); } else if (s === 0 && b.v[1] > 0.6) b.air = true;
    const h = this.bump(b, dt); if (h > 0.04 && !(b.quiet > 0)) { b.quiet = 0.35; b.hits++; b.last = this.time; if (h > 0.15) this.say('bonk', { v: h, s: b.by, p: [...b.p] }); } b.quiet = (b.quiet ?? 0) - dt;
    const k = Math.exp(-dt * (0.15 + 1.3 * s)); for (let i = 0; i < 3; i++) b.w[i] *= k; const [x, Y, z, W] = b.q, [a, c, d] = b.w.map(v => v * dt / 2), q = [x + W * a + c * z - d * Y, Y + W * c + d * x - a * z, z + W * d + a * Y - c * x, W - a * x - c * Y - d * z], l = hyp(...q); b.q = q.map(v => v / l);
  }
  // ---------------- a bell ----------------
  // brass, on a line under a moored float. It rings when something knocks it, you or her
  hang(x, z) { const L = 1.15; this.bell = { at: [x, z], L, r: 0.13, p: [x, this.y(x, z) - L, z], v: [0, 0, 0], me: 5.5, m: 3.2, top: 0, rung: -99, t: 0 }; return this.bell; }
  swing(b, dt) {
    const g = this.sim.gw, w = this.flow(b.p), y = b.top = this.y(b.at[0], b.at[1]); b.t += dt; const u = [w[0] - b.v[0], w[1] - b.v[1], w[2] - b.v[2]], cd = 0.5 * RHO * 0.8 * Math.PI * b.r * b.r * hyp(...u) + 2.2; for (let i = 0; i < 3; i++) { b.v[i] += (b.m * g[i] * 0.88 + cd * u[i]) / b.me * dt; b.p[i] += b.v[i] * dt; }
    const h = this.bump(b, dt, 0.25); if (h > 0.10 && this.time - b.rung > 0.45) { b.rung = this.time; this.say('ring', { by: 'her', v: h }); }
    const d = [b.p[0] - b.at[0], b.p[1] - y, b.p[2] - b.at[1]], l = hyp(...d) || 1e-6, n = d.map(x => x / l); if (l > b.L) { const vn = b.v[0] * n[0] + b.v[1] * n[1] + b.v[2] * n[2]; for (let i = 0; i < 3; i++) { b.p[i] -= n[i] * (l - b.L); if (vn > 0) b.v[i] -= n[i] * vn; } }
  }
  ring(hard = 1) { const b = this.bell; if (!b) return; const a = this.r() * 6.283; b.v[0] += Math.cos(a) * 1.1 * hard; b.v[2] += Math.sin(a) * 1.1 * hard; b.rung = this.time; this.say('ring', { by: 'you', v: hard }); }
  // ---------------- kelp ----------------
  // strands hung from a bar at the surface, each a chain that the water and her body push about
  grow(x, z, yaw = this.r() * 3.14) {
    const k = clamp(this.sim.P.TL / 1.4, 1, 2.6), n = 11, seg = 0.30 * k, N = n * KN, c = Math.cos(yaw), s = Math.sin(yaw), K = this.kelp = { at: [clamp(x, -A + 5, A - 5), clamp(z, -A + 5, A - 5)], yaw, k, n, seg, w: 0.34 * k, p: new Float64Array(N * 3), o: new Float64Array(N * 3), root: [], t: 0, rub: 0, side: 1 }; const y = this.y(x, z);
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * K.w, b = (this.r() - 0.5) * 0.35 * k; K.root.push([a * c - b * s, a * s + b * c, 0.75 + 0.5 * this.r()]); for (let j = 0; j < KN; j++) { const q = (i * KN + j) * 3; K.p[q] = K.o[q] = K.at[0] + K.root[i][0]; K.p[q + 1] = K.o[q + 1] = y - 0.05 - j * seg * K.root[i][2] * 0.25; K.p[q + 2] = K.o[q + 2] = K.at[1] + K.root[i][1]; } } return K;
  }
  sway(K, dt) {
    const { p, o, n, seg } = K, S = this.sim, y = K.y = this.y(K.at[0], K.at[1]), st = S.st, TL = S.P.TL, near = hyp(st.p[0] - K.at[0], st.p[2] - K.at[1]) < TL * 0.8 + n * K.w / 2 + 1; K.t += dt; let rub = 0; const fA = [...this.flow([K.at[0], -0.5, K.at[1]])], fB = [...this.flow([K.at[0], -seg * KN, K.at[1]])];
    for (let i = 0; i < n; i++) { const R = K.root[i], L = seg * R[2]; for (let j = 0; j < KN; j++) { const q = (i * KN + j) * 3; if (!j) { p[q] = o[q] = K.at[0] + R[0]; p[q + 1] = o[q + 1] = y - 0.04; p[q + 2] = o[q + 2] = K.at[1] + R[1]; continue; } const u = j / KN, e = Math.exp(-dt * 3.2), sw = 0.05 * Math.sin(K.t * 0.8 + i * 1.7 + j * 0.45); for (let a = 0; a < 3; a++) { const f = fA[a] + (fB[a] - fA[a]) * u + (a === 1 ? -0.16 : a ? sw : -sw * 0.7), v = (p[q + a] - o[q + a]) / dt, w = f + (v - f) * e; o[q + a] = p[q + a]; p[q + a] += w * dt; } }
      for (let it = 0; it < 5; it++) for (let j = 1; j < KN; j++) { const a = (i * KN + j - 1) * 3, b = a + 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = hyp(dx, dy, dz) || 1e-6, m = (l - L) / l * (j === 1 ? 1 : 0.5); if (j > 1) { p[a] += dx * m; p[a + 1] += dy * m; p[a + 2] += dz * m; } p[b] -= dx * m; p[b + 1] -= dy * m; p[b + 2] -= dz * m; }
      for (let it = 0; it < 3; it++) for (let j = 1; j < KN - 1; j++) { const b = (i * KN + j) * 3; for (let a = 0; a < 3; a++) { const e = (p[b - 3 + a] + p[b + 3 + a]) / 2 - p[b + a]; p[b + a] += e * 0.36; if (j > 1) p[b - 3 + a] -= e * 0.12; p[b + 3 + a] -= e * 0.12; } }      // and it is springy: it bends in a curve and does not fold
      if (near) for (let j = 1; j < KN; j++) { const q = (i * KN + j) * 3, c = this.near([p[q], p[q + 1], p[q + 2]], 0.07 * K.k); if (c.gap < 0) { rub++; for (let a = 0; a < 3; a++) { p[q + a] -= c.n[a] * c.gap; o[q + a] += (p[q + a] - c.v[a] * dt * 0.35 - o[q + a]) * 0.5; } } } }                                 // it slides over her, and she drags it along a little
    K.rub += (Math.min(1, rub / 3) - K.rub) * Math.min(1, dt * 4);
  }
  // ---------------- a fish on a string ----------------
  dangle(q) { const f = fishFor(this.sim.P.TL), m = A - 1.2; if (!q) { this.line = null; return; } const g = [clamp(q[0], -m, m), clamp(q[1], -H + 1, 2.4), clamp(q[2], -m, m)], l = this.line ??= { p: [...g], v: [0, 0, 0], f: [1, 0, 0], kg: f.kg, name: f.name, L: fishLen(f.kg), gone: 0, t: 0, a: 0 }; l.goal = g; return l; }
  tug(l, dt) {
    l.t += dt; if (l.gone > 0) { l.gone -= dt; if (l.gone <= 0) { const f = fishFor(this.sim.P.TL); l.kg = f.kg; l.name = f.name; l.L = fishLen(f.kg); l.p = [...l.goal]; l.p[1] = Math.max(l.goal[1], this.y(l.goal[0], l.goal[2])) + 1.5; l.v = [0, 0, 0]; } return; }
    const d = [l.goal[0] - l.p[0], l.goal[1] - l.p[1], l.goal[2] - l.p[2]], D = hyp(...d) || 1e-6, want = Math.min(4.2, D * 3.2), k = Math.min(1, dt * 7); for (let i = 0; i < 3; i++) { l.v[i] += (d[i] / D * want - l.v[i]) * k; l.p[i] += l.v[i] * dt; } const s = hyp(...l.v); l.a += dt * 0.8; const q = s > 0.35 ? l.v.map(x => x / s) : [Math.cos(l.a) * 0.5, 0.75, Math.sin(l.a) * 0.5], e = Math.min(1, dt * 5); for (let i = 0; i < 3; i++) l.f[i] += (q[i] - l.f[i]) * e; l.f = nrm(l.f);
    const y = this.y(l.p[0], l.p[2]), up = l.p[1] > y; if (up !== l.up) { if (l.up !== undefined && s > 0.8) this.say('plop', { p: [l.p[0], y, l.p[2]], v: -s, kg: l.kg * 0.5, line: true }); l.up = up; }
  }
  // ---------------- one step of all of it ----------------
  step(dt) { this.time += dt; for (let i = this.fish.length - 1; i >= 0; i--) { const b = this.fish[i]; this.fall(b, dt); if (b.gone || b.floor > 40) this.fish.splice(i, 1); } if (this.ball) this.roll(this.ball, dt); if (this.bell) this.swing(this.bell, dt); if (this.kelp) this.sway(this.kelp, dt); if (this.line) this.tug(this.line, dt); }
  clear() { this.fish.length = 0; this.ball = this.kelp = this.line = null; }
}
export const KELP_JOINTS = KN;
