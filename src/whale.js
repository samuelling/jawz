// A dead whale for a shark that is big enough: let fall into the tank, where it floats belly up. She comes to it, circles, bites into its flank, shakes until
// a piece comes away, swims off with it and comes back. What she has taken stays gone: every bite is a hollow in it. It is a young humpback, 8.6 m long;
// how it was sculpted is in tools/whale.py. How she goes about it follows what was seen at dead whales in False Bay (Fallows 2013): slowly, round it, mouthing it before
// she bites in earnest; the tail stock first and then along the body; 15 to 20 seconds of shaking her head from side to side, her eyes not rolled back; 20 kg at a time
// for one of 4.5 m; and now and then she spits a piece out and comes straight back for a better one.
import { DIM, RAFT } from './dim.js';
import { massOf } from './body.js';
import { HEAD, WATER, PLACE, CUT, LIT, DAY } from './glsl.js';
const { A } = DIM, { sin, cos, sqrt, max, min, abs, exp } = Math, hyp = Math.hypot, clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, nrm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const WHALE = { kg: 9400, meat: 2600, L: 8.6, from: 3.0, float: -0.52, bite: 0.024, bout: [13, 19] }, MAXB = 40;      // meat: what of it a shark would eat, mostly blubber. float: how far its middle lies under the surface, blown up with gas as it is
// balls along the body, back up: along, up, how thick
const BALLS = [[-3.75, 0.10, 0.17], [-3.0, 0.08, 0.30], [-2.2, 0.03, 0.46], [-1.2, -0.02, 0.68], [0, -0.08, 0.84], [1.2, -0.18, 0.86], [2.3, -0.24, 0.70], [3.3, -0.20, 0.44]];

export class Whale {
  // m: its mesh, for the places she can bite. s: what is left of one from before
  constructor(sim, m, x, z, s, r = Math.random) {
    this.sim = sim; this.r = r; this.t = 0; this.kg = s?.kg ?? WHALE.meat; this.b = s?.b?.map(q => [...q]) ?? []; this.yaw = s?.yaw ?? r() * 6.283; this.p = [x, WHALE.float, z]; this.at0 = [x, z]; this.v = [0, 0, 0]; this.w = 0; this.pitch = this.roll = 0; this.wp = this.wr = 0; this.st = s ? 'float' : 'fall'; if (!s) { this.p[1] = 7.5; this.pitch = 0.10 * (r() - 0.5); } this.day = s?.day ?? 0; this.ph = 'pick'; this.g = 0; this.eat = null; this.l = [0, 0, 0, 0, 0]; this.q = [0, 0, 0]; this.frame(); if (m) this.places(m);
  }
  save() { return { x: +this.p[0].toFixed(2), z: +this.p[2].toFixed(2), yaw: +this.yaw.toFixed(3), kg: +this.kg.toFixed(1), day: +this.day.toFixed(3), b: this.b.map(q => q.map(v => +v.toFixed(3))) }; }
  get ready() { return this.st === 'float' && this.kg > 20; }
  // the keepers take it out again, up through the roof
  lift() { this.st = 'up'; this.v = [0, 0, 0]; this.ph = 'pick'; this.sim.b.hulk = null; this.sim.n.shake = 0; }
  // what she has had of it while nobody was looking: n bites, and so much left
  graze(n, kg) { this.kg = kg; for (let i = 0; i < min(n, 14); i++) { const a = this.r() * 6.283, s = this.choose([this.p[0] + 6 * cos(a), -1, this.p[2] + 6 * sin(a)]); if (s) { const h = this.hollow(s.p, massOf(this.sim.P.TL) * WHALE.bite); h.b[3] = h.to; } } }
  hollow(s, kg) { const l = this.into(...this.at(s)), R = min(1.32 * Math.cbrt(kg / 930 * 3 / (2 * Math.PI * 0.85)), 0.92 * l[3]); let near = null, nd = 1e9; for (const b of this.b) { const d = hyp(b[0] - s[0], b[1] - s[1], b[2] - s[2]); if (d < nd) { nd = d; near = b; } } if (near && (this.b.length >= MAXB || nd < 0.35 * near[3])) return { b: near, from: near[3], to: min(near[3] * 1.12, 0.62) }; const b = [...s, R * (0.9 + 0.2 * this.r())]; this.b.push(b); return { b, from: 0.06, to: b[3] }; }
  // which way it lies: f to its head, u out of its back, which is down
  frame() { const c = cos(this.pitch), f = this.f = [cos(this.yaw) * c, sin(this.pitch), sin(this.yaw) * c], B = nrm([-f[0] * f[1], 1 - f[1] * f[1], -f[2] * f[1]]), s = cross(f, B), q = [0, 1, 2].map(i => B[i] * cos(this.roll) + s[i] * sin(this.roll)); this.u = q.map(v => -v); this.s = cross(f, this.u); }
  at(q) { const { p, f, u, s } = this; return [0, 1, 2].map(i => p[i] + f[i] * q[0] + u[i] * q[1] + s[i] * q[2]); }
  way(n) { const { f, u, s } = this; return [0, 1, 2].map(i => f[i] * n[0] + u[i] * n[1] + s[i] * n[2]); }
  // ---------------- the thing itself ----------------
  step(dt) {
    const S = this.sim, p = this.p, v = this.v, W = S.hunt.W; this.t += dt; if (this.st === 'up') { v[1] = min(v[1] + (p[1] < 3 ? 0.7 : 2.2) * dt, 11); p[1] += v[1] * dt; this.pitch += (0.16 - this.pitch) * dt * 0.5; this.roll *= exp(-dt); this.yaw += 0.05 * dt; this.frame(); if (p[1] > 90) S.whale = null; return; }
    if (this.st === 'fall') { v[1] -= W.g * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt; this.frame(); const y = W.height(p[0], p[2]); if (p[1] < y + 0.75) { this.st = 'float'; const k = clamp(-v[1] / 12, 0, 1.3); for (const x of [-2.4, 0, 2.2]) { const q = this.at([x, 0, 0]); S.sl.poke(q[0], q[2], 2.5, -0.95 * k * (x ? 0.8 : 1)); } S.events.push({ k: 'crash', p: [p[0], y, p[2]], v: v[1], f: [...this.f] }); v[1] *= 0.36; } return; }
    const h = (x, z) => { const q = this.at([x, 0, z]); return W.height(clamp(q[0], -A, A), clamp(q[2], -A, A)); }, a = h(3, 0), b = h(-3, 0), c = h(0, 1.2), d = h(0, -1.2), y = (a + b + c + d) / 4 + WHALE.float + 0.10 * (1 - this.kg / WHALE.meat), fl = W.flow(p[0], -0.8, p[2]);
    const up = this.lv === undefined ? 0 : (y - this.lv) / dt; this.lv = y; v[1] += max(-W.g, 8.5 * (y - p[1]) - 2.1 * (v[1] - up)) * dt; for (const [i, j] of [[0, 0], [2, 1]]) { v[i] += ((fl[i] - v[i]) * 0.5 - 0.03 * (p[i] - this.at0[j])) * dt; } for (let i = 0; i < 3; i++) p[i] += v[i] * dt; for (const i of [0, 2]) p[i] = clamp(p[i], -A + 5, A - 5);
    const ps = Math.atan2(a - b, 6), rs = Math.atan2(c - d, 2.4); this.wp += (5 * (ps - this.pitch) - 1.6 * this.wp) * dt; this.pitch += this.wp * dt; this.wr += (6 * (rs * 0.8 + 0.05 * sin(this.t * 0.31) - this.roll) - 1.2 * this.wr) * dt; this.roll += this.wr * dt; this.w *= exp(-dt * 0.35); this.yaw += this.w * dt; this.frame(); this.bump(); if (this.ph === 'hold') this.hang(dt);
  }
  // how far a place is outside its body, and which way is out, for whatever swims against it
  into(x, y, z) { const { p, f, u, s, l } = this, a = x - p[0], b = y - p[1], c = z - p[2]; l[0] = a * f[0] + b * f[1] + c * f[2]; l[1] = a * u[0] + b * u[1] + c * u[2]; l[2] = a * s[0] + b * s[1] + c * s[2]; let i = 0; while (i < BALLS.length - 2 && l[0] > BALLS[i + 1][0]) i++; const A0 = BALLS[i], B0 = BALLS[i + 1], w = B0[0] - A0[0], t = clamp((l[0] - A0[0]) / w, 0, 1), e = l[0] - A0[0] - w * t; l[1] -= A0[1] + (B0[1] - A0[1]) * t; l[0] = e || 1e-9; l[3] = A0[2] + (B0[2] - A0[2]) * t; l[4] = e ? 0 : (B0[2] - A0[2]) / w; return l; }
  d(x, y, z) { const l = this.into(x, y, z); return (hyp(l[0], l[1], l[2]) - l[3]) / sqrt(1 + l[4] * l[4]); }
  grad(x, y, z, o) { const l = this.into(x, y, z), h = hyp(l[0], l[1], l[2]) || 1, a = l[0] / h - l[4], b = l[1] / h, c = l[2] / h, k = 1 / (hyp(a, b, c) || 1), { f, u, s } = this; for (let i = 0; i < 3; i++) o[i] = (f[i] * a + u[i] * b + s[i] * c) * k; return o; }
  // what she pushed it with, link by link of her body
  take(x, y, z, a, b, c) { const q = this.q; q[0] = x; q[1] = y; q[2] = z; const J = [-a, -b, -c], m = 1 / WHALE.kg; for (let i = 0; i < 3; i++) this.v[i] += J[i] * m; this.push(q, J); }
  get held() { return this.ph === 'hold'; }
  // it is felt only when she is close to it
  bump() { const S = this.sim, st = S.st; S.b.hulk = this.st === 'float' && !S.parked && hyp(st.p[0] - this.p[0], st.p[1] - this.p[1], st.p[2] - this.p[2]) < 0.6 * S.P.TL + 5.2 ? this : null; }
  // an impulse at a place turns it as well
  push(q, J) { const e = sub(q, this.p); this.w += (e[0] * J[2] - e[2] * J[0]) / (WHALE.kg * 5.2); this.wr += clamp(-dot(cross(e, J), this.f) / (WHALE.kg * 0.6), -0.4, 0.4); }
  // ---------------- where to bite ----------------
  places(m) { const { pos, nor, col } = m, n = pos.length / 3, k = nor instanceof Float32Array ? 1 : nor instanceof Int8Array ? 1 / 127 : 1 / 32767; this.spots = []; for (let i = 0; i < n; i += 7) { if (col[i * 4] > 12) continue; const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], N = nrm([nor[i * 3] * k, nor[i * 3 + 1] * k, nor[i * 3 + 2] * k]); if (x < -3.45 || x > 1.35 || y < -0.15 || N[1] < -0.35 || abs(N[0]) > 0.75) continue; this.spots.push({ p: [x, y, z], n: N }); } }
  // on its side and not underneath, with room for a run at it, and as often as not next to where she has been at it before
  choose(m) {
    const TL = this.sim.P.TL; let best = null, bv = -1e9; for (let i = 0; i < 90; i++) { const q = this.spots[this.r() * this.spots.length | 0]; if (!q) return null; const w = this.at(q.p), n = this.way(q.n), h = hyp(n[0], n[2]); if (w[1] > -0.25 || w[1] < -0.45 - 0.16 * TL || h < 0.55) continue; const d = sub(m, w), l = hyp(d[0], d[2]) || 1, room = min((A - 0.9 * TL - w[0] * Math.sign(n[0])) / max(abs(n[0] / h), 0.05), (A - 0.9 * TL - w[2] * Math.sign(n[2])) / max(abs(n[2] / h), 0.05)) / TL; let near = 9; for (const b of this.b) near = min(near, hyp(b[0] - q.p[0], b[1] - q.p[1], b[2] - q.p[2]) / b[3]);
      const v = 1.2 * (n[0] * d[0] + n[2] * d[2]) / (h * l) + 1.6 * min(0, room - 2.8) + (near < 0.75 ? -1.5 : near < 2.2 ? 0.9 : 0) - 0.55 * abs(q.p[0] - min(-3.0 + 0.30 * this.b.length, 0.6)) + 0.4 * this.r(); if (v > bv) { bv = v; best = q; } } return best;
  }
  // ---------------- how she goes about it ----------------
  begin() { this.ph = 'pick'; this.g = 0; this.took = 0; this.taste = this.b.length ? 0 : 1; }
  // steers her for one moment. want: how hungry she is, 0 to 1. True while there is anything to do. In go, k is how eagerly she makes up for being too deep or too high
  lead(dt, out, want) {
    const S = this.sim, st = S.st, p = st.p, f = st.f, U = st.U, TL = S.P.TL, m = S.hunt.mouth(), go = (Q, e, k, mx) => { const g = sub(Q, m), l = hyp(g[0], g[2]) || 1, u = nrm([g[0] / l, clamp(k * g[1], -mx, mx), g[2] / l]); out.to = p.map((x, i) => x + u[i] * 9); out.e = e; }; this.g += dt; out.free = true; out.burst = false; out.tight = 0.7; out.steep = 1.0; if (this.st !== 'float') { this.ph = 'pick'; S.n.shake = 0; return false; }
    if (this.ph === 'pick') { if (!this.ready || want < 0.04) return false; this.g = 0; this.tries = 0; this.ph = 'round'; const a = p[0] - this.p[0], b = p[2] - this.p[2]; this.dir = a * f[2] - b * f[0] < 0 ? -1 : 1; }
    if (this.ph === 'round') { // round it, wide, until she is up at its depth. A dive or a climb takes her long: she has only her fins for it
      const a = p[0] - this.p[0], b = p[2] - this.p[2], r = hyp(a, b), R = 2.7 * TL + 0.6, k = Math.atan2(b, a) + this.dir * (Math.PI / 2 + clamp((r - R) / (0.8 * R), -0.8, 1.35)), y = -0.26 * TL - 0.2; out.to = [p[0] + cos(k) * 9, p[1] + clamp((y - m[1]) / TL * 1.3, -0.6, 0.75) * 9, p[2] + sin(k) * 9]; out.e = r > 2 * R ? 0.34 + 0.2 * want : 0.22 + 0.16 * want; out.free = false; out.steep = 0.75; out.tight = 0.3; if (r < 1.5 * R && m[1] > y - 0.28 * TL || this.g > 60) { this.site = this.choose(m); if (!this.site) return false; this.ph = 'swing'; this.g = 0; } return true; }
    const q = this.at(this.site.p), n = this.way(this.site.n), v = sub(q, m), d = hyp(...v) || 1e-6, c = dot(f, v) / d, h = nrm([n[0], 0, n[2]]), x = -dot(h, v), y = abs(v[0] * h[2] - v[2] * h[0]), again = () => { this.ph = this.tries++ > 1 ? 'pick' : 'swing'; this.g = 0; };
    if (this.ph === 'swing') { // well out to the side of it first: a body as long as hers needs a run
      const Q = [q[0] + h[0] * 3.3 * TL, -0.22 * TL - 0.05, q[2] + h[2] * 3.3 * TL], low = v[1]; for (const i of [0, 2]) Q[i] = clamp(Q[i], -A + 0.9 * TL, A - 0.9 * TL); if (this.under(p, Q)) Q[1] = -0.40 * TL - 1.7; go(Q, 0.24 + 0.16 * want, 1.5 / TL, 0.75); out.free = false; out.steep = 0.7; if (x > 2.0 * TL && y < 0.7 * x && low < 0.05 * TL + 0.042 * x || this.g > 34) { this.ph = 'close'; this.g = 0; } else if (this.g > 9 && x > 2.4 * TL) { this.ph = 'round'; this.g = 0; } return true; }
    if (this.ph === 'close') { // then in along a line: she steers for a point on it a little way ahead of her, which brings her onto it
      const X = max(0, x - 1.1 * TL); const Q = [q[0] + h[0] * X, q[1] - 0.10 * X, q[2] + h[2] * X]; go(Q, 0.21 + 0.09 * want, X ? 1.6 / TL : 1.2 / max(0.3, hyp(Q[0] - m[0], Q[2] - m[2])), 0.75); out.tight = 1; if (!S.biteT && c > 0.7 && d / max(U, 0.7) < 0.42 * sqrt(TL / 4) + 0.05) S.biteT = 1e-6;
      if (c > 0.5 && d < S.P.reach * 0.75 * sqrt(TL / 4) + 0.10) { this.ph = 'hold'; this.g = 0; this.hT = this.taste > 0 ? 0.9 : WHALE.bout[0] + (WHALE.bout[1] - WHALE.bout[0]) * this.r(); S.biteT = max(S.biteT || 0, 0.3); this.push(q, st.v.map(x => x * massOf(TL) * 0.4)); S.events.push({ k: this.taste > 0 ? 'mouth' : 'latch', p: q }); if (!(this.taste > 0)) { this.cut = this.hollow(this.site.p, massOf(TL) * WHALE.bite); this.cut.b[3] = this.cut.from; } } else if (this.g > 22 || x < 0.05 * TL || d < 0.9 * TL && c < 0.1) again(); return true; }
    if (this.ph === 'hold') { // hold on and shake, until the teeth have sawn a piece free
      const g = this.g, T = this.hT, u = (g / 3.1) % 1, on = this.taste > 0 ? 0 : ss(0, 0.08, u) * ss(0.70, 0.58, u); if (this.taste > 0) { S.n.shake = 0; S.prop = 17; S.snout = 0.7; if (g > T) { this.taste--; this.ph = 'away'; this.g = 0; this.off = 2.2; } return true; }
      { const c = this.cut, k = 0.42 * ss(0, 1.2, g) + 0.58 * g / T; if (c) c.b[3] = c.from + (c.to - c.from) * min(1, k); }      // her teeth work their way in
      S.n.shake = ss(0, 0.25, g) * ss(T, T - 0.3, g) * on; if (u < (this.u0 ?? 1) && g < T - 1) { S.events.push({ k: 'saw', p: q }); this.ooze(q, 2); } this.u0 = u; S.prop = 25 + 5 * on * sin(g * 11); S.snout = 1; out.to = [p[0] + f[0] * 9, p[1] + f[1] * 9 - 0.4, p[2] + f[2] * 9]; out.e = 0.30; if (g > T) this.tear(); return true; }
    { const l = hyp(f[0], f[2]) || 1, w = nrm([f[0] / l + n[0] * 1.6, 0, f[2] / l + n[2] * 1.6]); out.to = [p[0] + w[0] * 9, p[1] + clamp((-0.5 * TL - 0.4 - p[1]) / TL, -0.5, 0.5) * 6, p[2] + w[2] * 9]; out.e = 0.26; if (this.g > this.off) { this.ph = 'pick'; this.g = 0; } return true; }
  }
  // does the way from a to b lead through it?
  under(a, b) { const e = [b[0] - a[0], b[2] - a[2]], l2 = e[0] ** 2 + e[1] ** 2 || 1; for (const [x, , r] of BALLS) { const q = this.at([x, 0, 0]), t = clamp(((q[0] - a[0]) * e[0] + (q[2] - a[2]) * e[1]) / l2, 0, 1); if (hyp(a[0] + e[0] * t - q[0], a[2] + e[1] * t - q[2]) < r + 0.35 * this.sim.P.TL) return true; } return false; }
  // her teeth hold on where she bit: her head stays there, however the rest of her thrashes
  hang(dt) { const S = this.sim, m = S.maw(), q = this.at(this.site.p), n = this.way(this.site.n), d = [0, 1, 2].map(i => q[i] - n[i] * 0.002 * S.P.TL - m[i]), a = [0, 1, 2].map(i => clamp(46 * d[i] + 6 * (this.v[i] - S.st.v[i]), -26, 26) * dt), k = S.b.inv(a), M = massOf(S.P.TL); for (let i = 0; i < 3; i++) { S.b.V[i] += k[i]; this.v[i] -= a[i] * M / WHALE.kg; } this.push(q, a.map(x => -x * M * 0.5)); }
  tear() {
    const S = this.sim, kg = massOf(S.P.TL) * WHALE.bite, q = this.at(this.site.p); if (this.cut) this.cut.b[3] = this.cut.to; this.cut = null;
    this.kg = max(0, this.kg - kg * 1.4); S.n.shake = 0; this.ph = 'away'; this.g = 0; this.off = 3.2 + 2.6 * this.r(); this.took++; this.ooze(q, 6); S.events.push({ k: 'tore', p: q, kg, n: this.took }); this.eat?.(kg, q);
  }
  // a little blood and juice where she is at it
  ooze(q, n) { const C = this.sim.hunt.scent, r = this.r; for (let i = 0; i < n; i++) C.add(q[0] + (r() - 0.5) * 0.6, min(q[1], -0.15) + (r() - 0.5) * 0.4, q[2] + (r() - 0.5) * 0.6, 0.20 + 0.10 * r(), 0.0006, 2.4e-5, 0.012); }
  // a place for a gull: on the part that sticks out, its feet on the skin
  perch(x, z) { const w = x > 0.6 ? 0.93 - 0.10 * (x - 0.6) ** 2 * 0.4 : 0.93 - 0.16 * (0.6 - x) * 0.6, h = x > 0.6 ? 1.06 - 0.03 * (x - 0.9) ** 2 : 1.04 - 0.13 * (0.6 - x); return [x, -h * sqrt(max(0, 1 - (z / w) ** 2)), z]; }
  static clearSpot(S, x, z) { // near to where it was asked for, but clear of the raft, the bell, the kelp, the shallows and the glass
    const kelp = S.eco?.lives?.forest?.at ?? [], bell = S.pet?.toys?.bell?.at; let best = null; for (let i = 0; i < 260; i++) { const a = i * 2.39996, q = 1.3 * sqrt(i), X = x + cos(a) * q, Z = z + sin(a) * q; const m = A - 8 - max(abs(X), abs(Z)); if (m < 0) continue; let c = min(3, m); c = min(c, hyp(X - RAFT[0], Z - RAFT[1]) - 12); if (bell) c = min(c, hyp(X - bell[0], Z - bell[1]) - 7); for (const k of kelp) c = min(c, hyp(X - k[0], Z - k[2]) - 8.5); const v = min(c, 1.5) * 6 - q * 0.35; if (!best || v > best.v) best = { v, x: X, z: Z }; } return best ? [best.x, best.z] : [0, 22]; }
}

// ---------------- what it looks like ----------------
export const WHALE_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + `uniform vec3 uPos,uFd,uUd; uniform vec4 uB[${MAXB}]; uniform int uNB; out vec3 vN; out vec3 vR; out vec4 vA; void main(){ vec3 u=normalize(uUd), r=normalize(cross(uFd,u)), f=cross(u,r), p=aPos, n=normalize(aNor); float k=0.; for(int i=0;i<uNB;i++){ vec3 e=p-uB[i].xyz; float q=dot(e,e)/(uB[i].w*uB[i].w); if(q<1.) k=max(k,uB[i].w*.82*sqrt(1.-q)); } vR=aPos; vA=aAttr; vN=f*n.x+u*n.y+r*n.z; p-=n*k; gl_Position=thin(uPos+f*p.x+u*p.y+r*p.z,vN,.015); }`;
export const WHALE_F = HEAD + WATER + CUT + LIT + DAY + `in vec3 vN; in vec3 vR; in vec4 vA; uniform vec3 uFd,uUd; uniform vec4 uB[${MAXB}]; uniform int uNB; uniform float uNight, uOld;
float mid(float x){ return .30*pow(max((-1.3-x)/3.,0.),1.8)-.02*pow(max(x-2.6,0.),2.); }
void main(){ cut(); vec3 u=normalize(uUd), r=normalize(cross(uFd,u)), f=cross(u,r), n=normalize(vN), V=toEye(), X=vX; float px=vD*uPxL, fine=smoothstep(.02,.004,px); vec3 q=vR; int part=int(vA.r*10.+.5); float white=vA.g, folds=vA.a, wl=surf(X.xz).x;
  float y0=q.y-mid(q.x), ang=atan(q.z,-y0), R=length(vec2(y0,q.z)); vec2 s=part==0?vec2(q.x,ang*.8):q.xz; float n1=nz(s,.31,px).r, n2=nz(s*vec2(1.,1.4),1.3,px).g, n3=nz(s*vec2(.6,2.),.12,px).r;
  // skin: near black on the back, white and stained below, scratched, and coming away in patches now that it is dead
  float w=smoothstep(.30,.70,white+.34*(n1-.5)*mix(.35,1.,fine)+.24*(n2-.5)); vec3 al=mix(vec3(.021,.022,.025)*(.75+.6*n2),vec3(.62,.575,.53)*(.74+.40*n2)*(.80+.36*n1)*(X.y<wl?.80:1.),w); al=mix(al,vec3(.50,.40,.27),.50*w*smoothstep(.52,.85,n3)); al=mix(al,vec3(.50,.27,.23),.40*w*smoothstep(.56,.74,nz(s*vec2(.5,.9)+3.1,.55,px).b)); float sc=smoothstep(.70,.74,nz(vec2(q.x*.35+ang*.9,ang*2.6-q.x*.5),.9,px).g)*fine; al=mix(al,vec3(.24,.24,.25),sc*.34*(1.-w)); float peel=smoothstep(.60,.66,n1*.6+n3*.5)*uOld; al=mix(al,mix(vec3(.27,.235,.225),vec3(.46,.36,.33),n2),peel*.75);
  // the folds of the throat, which run back from the chin to the middle of the belly
  if(folds>.02){ float k=ang*7.4+.10*sin(q.x*3.+ang*4.), t=abs(fract(k)-.5)*2., g=smoothstep(.62,.98,t), fw=clamp(1.2-px*7.4*9./max(R,.3),0.,1.); vec3 T=normalize(vec3(0.,q.z,-y0)); float sl=(fract(k)<.5?-1.:1.)*smoothstep(.45,.8,t)*smoothstep(1.,.92,t); n=normalize(n+(u*T.y+r*T.z)*sl*.75*folds*fw); al*=1.-.55*g*folds*fw; al=mix(al,vec3(.40,.24,.21),g*folds*fw*.35*w); }
  if(part==0&&q.x>1.9){ float ml=.06-.10*smoothstep(4.2,2.4,q.x)-.22*smoothstep(2.6,2.0,q.x), z=abs(q.y-ml); al*=1.-.75*smoothstep(.030,.012,z)*step(q.x,4.28); float e=length(vec2(q.x-2.02,(q.y+.03)*1.35)); al=mix(al,vec3(.006),smoothstep(.055,.045,e)); al*=1.-.35*smoothstep(.13,.06,abs(e-.07)); }
  { vec2 c=floor(s*7.); float h=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5), b=length(fract(s*7.)-.5-.25*(vec2(h,fract(h*57.))-.5)); float k=smoothstep(.20,.13,b)*step(.90,h)*smoothstep(2.7,3.6,q.x)*fine; al=mix(al,vec3(.52,.50,.44)*(.6+.8*smoothstep(.02,.09,b)),k); }      // barnacles on the chin
  float ro=.30, occ=mix(.40,1.,vA.b), raw=0.; vec3 bowl=vec3(0); float dep=0., rim=9., br=.3, R_k=0.;
  for(int i=0;i<uNB;i++){ vec3 e=q-uB[i].xyz; float R_=uB[i].w, d=length(e); if(d>R_*1.35) continue; float a=atan(dot(e,vec3(.3,.8,.5)),dot(e,vec3(.9,-.3,.2))+.001), R2=R_*(1.+(.013*sin(a*13.+R_*90.)+.013*sin(a*21.+R_*410.))*fine+.26*(nz(q.xy*.9+q.zz*.6+R_*7.,.5,px).r-.5)+.10*(nz(q.xy*2.6+q.zz*1.9,.6,px).g-.5)*fine), k=d/R2; rim=min(rim,d-R2); if(k<1.){ float z=.82*R_*sqrt(1.-k*k); if(z>dep){ dep=z; bowl=e/R_; br=R_; R_k=fract(R_*37.); } } }
  if(dep>0.){ // inside a bite: a dark edge of skin, thick white blubber, and red meat where it goes deep
    float t=nz(q.yz*3.+q.x*2.,.8,px).g, st=nz(vec2(q.x*9.+q.y*2.,q.z*2.),1.,px).r, thick=.135+.05*(n1-.5); vec3 fat=mix(vec3(.60,.46,.39),vec3(.72,.62,.53),t)*(.80+.30*st); fat=mix(fat,vec3(.55,.20,.16),.55*smoothstep(.60,.80,st*.6+t*.4)); { float g=nz(vec2(atan(bowl.y,bowl.x+bowl.z)*1.5+R_k*3.,length(bowl)*.10),1.6,px).g; fat*=1.-.42*fine*smoothstep(.50,.72,g); fat=mix(fat,vec3(.60,.30,.25),.30*smoothstep(.62,.40,g)); } vec3 meat=mix(vec3(.105,.012,.012),vec3(.215,.036,.030),t)*(.8+.5*st); al=mix(vec3(.03),fat,smoothstep(.006,.016,dep)); al=mix(al,meat,smoothstep(thick-.02,thick+.03,dep)); vec3 bw=f*bowl.x+u*bowl.y+r*bowl.z; float c=sqrt(max(0.,1.-dot(bowl,bowl))); n=normalize(n*(.35+c)-bw*.95+(vec3(t,st,n2)-.5)*.35*fine); occ*=mix(.95,.42,c)*(1.-.35*smoothstep(-.2,.6,dot(bw,vec3(0,1,0)))); ro=.18; raw=1.; }
  else if(rim<.05){ float k=smoothstep(.05,.0,rim); al=mix(al,vec3(.33,.14,.115),.5*k); }
  if(dot(n,V)<0.) n=normalize(n-V*dot(n,V)*1.05); vec3 c; float wet=smoothstep(.55,.0,X.y-wl);
  if(X.y<wl){ c=dayW(X,n,V,al,.8,occ); vec3 rr=reflect(-V,n); float F=.03+.97*p5(1.-max(dot(n,V),0.)); c+=near3(round_(rr,1.))*F*.35+beamDown(X,.05,-1.)*pow(max(dot(rr,uSunW),0.),24.)*.05; if(raw>0.) c+=al*skyAt(X.y)*.35/PI; }
  else { vec3 E=uSunE*max(dot(n,uSunA)*.94+.06,0.)*.40+uSkyE*(.60+.65*n.y)*occ+uGlowC*.8*(1.-n.y)*occ, rr=reflect(-V,n); al*=mix(1.,.72,wet); c=al*E/PI; float F=.035+.965*p5(1.-max(dot(n,V),0.)); c+=(uSkyE*.55*smoothstep(-.1,.8,rr.y)+uGlowC*.3)*F+uSunE*pow(max(dot(rr,uSunA),0.),mix(40.,140.,wet))*(.015+.05*wet); }
  c+=vec3(.03,.34,1.)*uNight*.004; put(c,1.); }`;
// draws it through one face of the tank or in the air
export class WhaleSkin {
  constructor(G, P, m) { this.G = G; this.P = P; P.whale ??= G.program('whale', WHALE_V, WHALE_F); this.m = G.mesh([{ data: m.pos, size: 3 }, { data: m.nor, size: 3 }, { data: m.col, size: 4 }], m.idx); this.buf = new Float32Array(MAXB * 4); }
  draw(W, base, eye, w, night) { const { G, P } = this; this.buf.fill(0); W.b.forEach((b, i) => this.buf.set(b, i * 4)); G.use(P.whale, base, eye, w, { uPos: W.p, uFd: W.f, uUd: W.u, uB: this.buf, uNB: W.b.length, uNight: night, uOld: 0.35 + 0.65 * ss(0, 3, W.day) }); G.draw(this.m); }
}
