// The eye: orbits the tank from far away, and falls in toward her as you zoom, straight through the glass.
import { mulR, mulT, onFace, TANK_Y } from './view.js';
import { A, H, RIM } from './sim.js';
import { DIM } from './dim.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, NW = 1.333;
export class Camera {
  constructor() { this.az = 0.72; this.el = 0.07; this.dist = 260; this.want = { az: 0.72, el: 0.07, dist: 260 }; this.tgt = [0, TANK_Y - H * 0.28, 0]; this.sh = null; this.pos = [0, 0, 0]; this.right = [1, 0, 0]; this.up = [0, 1, 0]; this.fwd = [0, 0, -1]; this.fov = 0.6; this.k = 1; this.wasIn = false; this.follow = 0; this.shake = 0; this.aspect = 1.6; this.chase = 0; this.shift = [0, 0]; this.off = [0, 0]; this.inK = 0; this.lift = 0; this.liftTo = 0; this.duck = 0; this.focus = null; this.hers = 0; this.least = 1.6; }
  spin(dx, dy) { this.want.az -= dx; this.want.el = clamp(this.want.el + dy, -1.2, 1.45); this.auto = 0; this.hand?.(); }
  zoom(f) { this.want.dist = clamp(this.want.dist * f, this.least, 480); this.auto = 0; this.hand?.(); }
  // jump there at once, as a film cuts from one camera to another
  cut(o) { this.go(o); for (const k of ['az', 'el', 'dist']) if (o[k] !== undefined) this[k] = o[k]; this.sh = null; this.fresh = true; }
  go(o) { Object.assign(this.want, o); if (o.az !== undefined) { const d = o.az - this.az; this.az += Math.round(d / 6.28318) * 6.28318; } }
  step(dt, sim, under) {
    const w = this.want, k = 1 - Math.exp(-dt * (this.slow || 6.5)); if (this.auto) w.az += this.auto * dt; this.az += (w.az - this.az) * k; this.el += (w.el - this.el) * k; this.dist *= Math.pow(w.dist / this.dist, k);
    // From close by, the eye goes round her the long way, never through her: from ahead it looks at her head, from beside her at her
    // middle, from behind at her tail
    const T = sim.tank, TL = sim.P.TL, hers = this.focus ? this.hers : 1; let p = this.focus ?? sim.st.p, lead = 0; this.least = hers > 0.5 ? 0.26 * TL : 0.5; { const n = hers * (1 - ss(0.7 * TL, 1.6 * TL, this.dist)); if (n > 0) { lead = n * sim.rate / 7; const f = mulR(T.R, sim.st.f), c = Math.cos(this.el), k = Math.sin(this.az) * c * f[0] + Math.sin(this.el) * f[1] + Math.cos(this.az) * c * f[2], s = k > 0 ? 0.42 - 0.32 * ss(0, 0.62, k) : 0.42 + 0.36 * ss(0, 0.8, -k), P = sim.sp.p, i = s * 44, j = Math.floor(i) * 3, t = i - Math.floor(i); p = [0, 1, 2].map(a => p[a] + (P[j + a] + (P[j + 3 + a] - P[j + a]) * t - p[a]) * n); } }
    const V = sim.st.v, q = mulR(T.R, lead ? p.map((x, i) => x + V[i] * lead) : p).map((v, i) => v + T.p[i]); if (!this.sh) this.sh = [...q]; const ks = 1 - Math.exp(-dt * 7); for (let i = 0; i < 3; i++) this.sh[i] += (q[i] - this.sh[i]) * ks;
    if (this.chase) { const f = mulR(T.R, sim.st.f), a = Math.atan2(-f[0], -f[2]), d = Math.atan2(Math.sin(a - this.az), Math.cos(a - this.az)); w.az = this.az + d * Math.min(1, dt * 1.7 * this.chase) / Math.max(k, 1e-3) * 1; const e = 0.16 - Math.asin(clamp(f[1], -1, 1)) * 0.45; w.el += (e - w.el) * Math.min(1, dt * 1.2); }
    this.lift += (this.liftTo - this.lift) * (1 - Math.exp(-dt * 2.2)); const near = 1 - ss(30, 130, this.dist), c = [T.p[0] * 0.6, TANK_Y - H * (0.28 + 0.10 * ss(150, 350, this.dist)) + this.lift, T.p[2] * 0.6]; for (let i = 0; i < 3; i++) this.tgt[i] = c[i] + (this.sh[i] - c[i]) * near;
    // over the rock instead of into it: the least extra height from which the view is clear, eased
    { const R = sim.rock; let need = 0; if (R && this.dist < 45) { const at = e => { const c = Math.cos(e), v = [Math.sin(this.az) * c, Math.sin(e), Math.cos(this.az) * c]; let bad = 0; for (const k of [1, 0.8, 0.6, 0.42]) { const q = mulT(T.R, this.tgt.map((x, i) => x + v[i] * this.dist * k - T.p[i])); if (q[1] < 0 && Math.max(Math.abs(q[0]), Math.abs(q[2])) < A && R.d(q[0], q[1], q[2]) < (k === 1 ? 0.55 : 0.18)) bad++; } return bad; }; for (let e = 0; e < 1.3; e += 0.07) { need = e; if (this.el + e > 1.45 || !at(this.el + e)) break; } } this.duck = (this.duck ?? 0) + (need - (this.duck ?? 0)) * (this.fresh ? 1 : 1 - Math.exp(-dt * (need > (this.duck ?? 0) ? 5 : 1.6))); }
    const el_ = Math.min(1.48, this.el + this.duck), ce = Math.cos(el_), d = [Math.sin(this.az) * ce, Math.sin(el_), Math.cos(this.az) * ce];
    // and never through it: what is left in the way brings the eye in front of it at once, and lets it back out slowly
    { const R = sim.rock, at = k => { const q = mulT(T.R, this.tgt.map((x, i) => x + d[i] * this.dist * k - T.p[i])); return q[1] < 0 && Math.max(Math.abs(q[0]), Math.abs(q[2])) < A ? R.d(q[0], q[1], q[2]) : 9; }; let arm = 1; if (R && this.dist < 45) { const r = at(0), m = Math.min(0.5, r * 0.4); if (r > 1) for (let k = 0.2; k < 1.01; k += 0.05) if (at(k) < m) { arm = Math.max(0.2, k - 0.07); break; } } this.arm = this.fresh ? arm : Math.min(arm, (this.arm ?? 1) + dt * 0.5); this.fresh = false; }
    for (let i = 0; i < 3; i++) { this.pos[i] = this.tgt[i] + d[i] * this.dist * this.arm; } const wall = Math.max(Math.abs(this.pos[0] - T.p[0]), Math.abs(this.pos[2] - T.p[2])) - A, floor = 0.35 + (DIM.BASE + 0.4) * (1 - ss(1.2, 5, wall)); if (this.pos[1] < floor) this.pos[1] = floor; const L = DIM.HW - 6; this.pos[0] = clamp(this.pos[0], -L, L); this.pos[2] = clamp(this.pos[2], -L, L); this.pos[1] = Math.min(this.pos[1], DIM.HC - 8);
    const f = this.tgt.map((v, i) => v - this.pos[i]), fl = Math.hypot(...f); this.fwd = f.map(v => v / fl); const F = this.fwd, h = Math.hypot(F[0], F[2]) || 1e-3; this.right = [-F[2] / h, 0, F[0] / h]; const r = this.right; this.up = [r[1] * F[2] - r[2] * F[1], r[2] * F[0] - r[0] * F[2], r[0] * F[1] - r[1] * F[0]];
    const wide_ = ss(14, 120, this.dist); for (let i = 0; i < 2; i++) this.shift[i] += (this.off[i] * (0.72 + 0.28 * wide_) - this.shift[i]) * Math.min(1, dt * 3); this.inK += ((under ? 1 : 0) - this.inK) * Math.min(1, dt * 1.5);
    // looking through a flat window magnifies by the index of water; ease the lens so crossing the glass does not jump
    if (under !== this.wasIn) { this.k *= under ? 1.27 : 1 / 1.27; this.wasIn = under; } this.k += (1 - this.k) * Math.min(1, dt * 1.6); const wide = 0.90, tele = 0.58, fv = (wide + (tele - wide) * ss(6, 130, this.dist)) * (this.aspect < 1 ? 1 + 0.55 * (1 - this.aspect) : 1); this.fov = 2 * Math.atan(Math.tan(fv / 2) / this.k);
  }
  // a pixel (0..1 across, 0..1 down) as a ray in the tank's frame
  ray(u, v, sim) { const ty = Math.tan(this.fov / 2), x = (u * 2 - 1 - this.shift[0]) * ty * this.aspect, y = (1 - v * 2 - this.shift[1]) * ty, d = this.fwd.map((f, i) => f + this.right[i] * x + this.up[i] * y), l = Math.hypot(...d), R = sim.tank.R; return { o: mulT(R, this.pos.map((p, i) => p - sim.tank.p[i])), d: mulT(R, d.map(k => k / l)) }; }
  // where a point in the tank shows up on screen, 0..1 across and down, when nothing bends the view on the way
  where(P, sim) { const T = sim.tank, d = mulR(T.R, P).map((v, i) => v + T.p[i] - this.pos[i]), z = d[0] * this.fwd[0] + d[1] * this.fwd[1] + d[2] * this.fwd[2]; if (z < 0.5) return null; const ty = Math.tan(this.fov / 2), x = (d[0] * this.right[0] + d[1] * this.right[1] + d[2] * this.right[2]) / (z * ty * this.aspect), y = (d[0] * this.up[0] + d[1] * this.up[1] + d[2] * this.up[2]) / (z * ty); return [(x + this.shift[0] + 1) / 2, (1 - y - this.shift[1]) / 2, z]; }
  // what a pixel touches: the hall, a glass wall (and the bent ray behind it), or the water surface
  pick(u, v, sim, under) { const ray = this.ray(u, v, sim), q = this.meets(ray, sim, under); q.ray = ray; return q; }
  meets({ o, d }, sim, under) {
    if (under) return { hit: 'water', P: o, d, t: 0 }; let t0 = -1e9, t1 = 1e9, ax = -1; const lo = [-A, -H, -A], hi = [A, RIM, A]; for (let i = 0; i < 3; i++) { const a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i], n = Math.min(a, b), f = Math.max(a, b); if (n > t0) { t0 = n; ax = i; } t1 = Math.min(t1, f); } if (t1 < Math.max(t0, 0)) return { hit: 'hall', o, d };
    const t = Math.max(t0, 0), P = o.map((x, i) => x + d[i] * t), bend = (n) => { const c = -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), e = 1 / NW, k = 1 - e * e * (1 - c * c); return d.map((x, i) => e * x + (e * c - Math.sqrt(Math.max(k, 0))) * n[i]); };
    if (t0 > 0 && ax !== 1 && P[1] < sim.sl.height(P[0], P[2], 16)) { const n = [0, 0, 0]; n[ax] = -Math.sign(d[ax]); return { hit: 'glass', P, d: bend(n), t, n }; }
    for (let s = t; s < t1; s += 0.25 + (s - t) * 0.03) { const Q = o.map((x, i) => x + d[i] * s); if (Q[1] < sim.sl.height(Q[0], Q[2], 12)) return { hit: 'surface', P: Q, d: bend([0, 1, 0]), t: s }; } return { hit: 'air', P, d, t };
  }
}
