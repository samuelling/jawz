// The world inside the glass: her body and nerves, the water she moves through, and the tank that can be shoved and tipped.
// Everything runs in the tank's frame. Pushing the tank shows up there as gravity changing direction and strength.
import { Body, G as G0 } from './body.js';
import { Nerve } from './nerve.js';
import { Slosh } from './slosh.js';
import { defaults } from './params.js';
import { makeJaws } from './jaws.js';
import META from '../assets/models.js';
export const A = 10, H = 15.5, RIM = 4.2, BASE = 1.1, DT = 1 / 720, NS = 49;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, hyp = Math.hypot, nrm = v => { const l = hyp(...v) || 1; return v.map(x => x / l); };

export class Sim {
  constructor(over = {}) {
    const P = this.P = { ...defaults(), ...over }; P.muscleStress = P.stress; this.b = new Body(P); this.n = new Nerve(this.b, P); this.sl = new Slosh(2 * A, H, 96); this.jaws = makeJaws(META.shark, P); this.g = G0; this.time = 0; this.acc = 0; this.rate = 1;
    this.tank = { x: [0, 0], v: [0, 0], th: [0, 0], w: [0, 0], goal: null, hum: 0, lift: 0, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], p: [0, H + BASE, 0], a: [0, 0, 0] }; this.pv = null; this.bite = 0; this.mode = 'roam'; this.aim = [0, -7, 0]; this.sprint = 0; this.events = []; this.lure = null; this.way = [6, -6, -5]; this.wayT = 0; this.turnSide = 1; this.wind = 2; this.scare = 0; this.orb = { t: 0, a: Math.random() * 6, b: 0.6, side: 1, pace: 0.06, next: 30, cut: null };
    this.sp = { p: new Float64Array(NS * 3), t: new Float64Array(NS * 3), v: new Float64Array(NS * 3) }; this.fire = new Float32Array(34); this.pecB = [0, 0]; this.tailF = [0, 0]; const b = this.b; b.box = { A, H }; b.reset(-3, -6.5, 4, 1.2); this.fo = [0, 0, 0]; this.flowOn = true; this.wake = { rings: [], I: [0, 0, 0], p: [0, 0, 0], w: 0, sg: 0, t: 0 };
    b.waterY = (x, z) => Math.abs(x) < A && Math.abs(z) < A ? this.sl.height(x, z, 14) : -99; b.flow = (x, y, z) => this.sl.flow(clamp(x, -A, A), Math.max(y, -H), clamp(z, -A, A), this.fo, 5);
    this.n.effort = 0.12; this.b.spine(NS, this.sp); this.st = this.b.state();
  }
  rebuild() { const P = this.P; P.muscleStress = P.stress; this.b.build(); this.n.shape(); }
  setG(g) { this.g = g; this.sl.build(g); }
  // the tank as a heavy block on a springy bed: it follows a hand, and swings home when let go
  moveTank(dt) {
    const T = this.tank, go = T.goal, w = go ? 5.2 : 2.3, z = go ? 0.95 : 0.42; for (let i = 0; i < 2; i++) { const gx = go ? go.x[i] : 0, gt = go ? go.th[i] : 0; T.v[i] += dt * (w * w * (gx - T.x[i]) - 2 * z * w * T.v[i]); T.x[i] += dt * T.v[i]; T.w[i] += dt * (w * w * (gt - T.th[i]) - 2 * z * w * T.w[i]); T.th[i] += dt * T.w[i]; }
    const [a, c] = T.th, sa = Math.sin(a), ca = Math.cos(a), sc = Math.sin(c), cc = Math.cos(c), h = H + BASE;                       // tip toward x by a, then toward z by c
    T.R = [ca, -sa, 0, sa * cc, ca * cc, sc, -sa * sc, -ca * sc, cc]; const hum = T.hum ? T.hum.a * Math.sin(2 * Math.PI * T.hum.f * this.time) : 0; const L = A * (Math.abs(sa) + Math.abs(sc)); T.p = [T.x[0] + T.R[3] * h, T.R[4] * h + L + hum, T.x[1] + T.R[5] * h]; const v = this.pp ? T.p.map((x, i) => (x - this.pp[i]) / dt) : [0, 0, 0]; const acc = this.pv ? v.map((x, i) => (x - this.pv[i]) / dt) : [0, 0, 0]; this.pp = [...T.p]; this.pv = v; if (this.pw !== undefined) for (let i = 0; i < 3; i++) T.a[i] += (clamp(acc[i], -40, 40) - T.a[i]) * Math.min(1, dt / 0.02); this.pw = 1;
    const w3 = [-T.a[0], -this.g - T.a[1], -T.a[2]], R = T.R; this.gw = [R[0] * w3[0] + R[1] * w3[1] + R[2] * w3[2], R[3] * w3[0] + R[4] * w3[1] + R[5] * w3[2], R[6] * w3[0] + R[7] * w3[1] + R[8] * w3[2]]; if (this.gw[1] > -0.05 * this.g) this.gw[1] = -0.05 * this.g;
  }
  // where she means to go
  think(dt) {
    const { b, n, st, P } = this, p = st.p, f = st.f, TL = P.TL, U = st.U; let to = this.way, e = 0.12;
    if (this.mode === 'roam') { this.wayT -= dt; const o = this.orb;
      if (this.scare > 0) { e = 0.9; }                                                                      // bolting from a knock on the glass
      else { // an easy lap of the tank, drifting up and down, now and then cutting across to circle the other way
        const r = hyp(p[0], p[2]) || 1; o.t += dt; const lim = A - Math.max(2.6, TL * 0.72), R = lim * (0.80 + 0.17 * Math.sin(o.t * 0.071 + o.a)), y = -7.4 + 4.6 * Math.sin(o.t * 0.083 + o.b) + 1.2 * Math.sin(o.t * 0.21); e = o.pace; if (o.t > o.next) { o.next = o.t + 26 + 34 * Math.random(); o.pace = 0.02 + 0.16 * Math.random() ** 1.7; if (Math.random() < 0.6 && !o.cut) o.cut = { x: -p[0] / r * lim * 0.8, z: -p[2] / r * lim * 0.8 }; }
        const el = clamp((y - p[1]) * 0.09, -0.32, 0.30); let hx, hz; if (o.cut) { hx = o.cut.x - p[0]; hz = o.cut.z - p[2]; if (hyp(hx, hz) < TL * 0.9) { o.side *= -1; o.cut = null; } } else { const inn = clamp((r - R) / 2.4, -0.9, 1.3); hx = -p[2] / r * o.side - p[0] / r * inn; hz = p[0] / r * o.side - p[2] / r * inn; const lead = 0.16 * U; hx -= p[0] / r * lead; hz -= p[2] / r * lead; } const h = hyp(hx, hz) || 1; to = [p[0] + hx / h * 9 * Math.cos(el), p[1] + 9 * Math.sin(el), p[2] + hz / h * 9 * Math.cos(el)]; } }
    else if (this.mode === 'drive') { to = this.steer ? p.map((v, i) => v + this.steer[i]) : this.aim; e = this.sprint ? 1 : 0.38; }
    else if (this.mode === 'leap') { const L = this.leap; L.t += dt; L.T += dt;      // wind up in a circle along the floor, then sprint up the spiral and out through the surface
      const r = hyp(p[0], p[2]) || 1, up_ = L.s ? clamp((p[1] + 11) / 9, 0, 1) : 0, R = (A - Math.max(2.6, TL * 0.72)) * (1 - 0.45 * up_), side = L.side, inn = clamp((r - R) / 2.0, -1, 1.4), a = [-p[2] / r * side, p[0] / r * side]; let hz = [a[0] - p[0] / r * (inn * 0.8 + 0.25), a[1] - p[2] / r * (inn * 0.8 + 0.25)], el = 0;
      if (L.s === 0) { e = 1; el = clamp((-H + TL * 0.55 - p[1]) * 0.22, -0.6, 0.35); if (p[1] < -H + TL * 0.8 && U > 2.6) L.low += dt; n.burstOn = L.low > 0; if ((L.low > this.wind && U > 3.3) || L.low > this.wind + 5 || L.t > 22) { L.s = 1; L.t = 0; } }
      else if (L.s === 1) { e = 1; n.burstOn = true; el = p[1] > -4.5 ? 1.45 : 1.05; if (b.sub[2] < 0.3 && st.v[1] > 0.3) { L.s = 2; L.t = 0; L.U = U; this.events.push({ k: 'leap', U, el: Math.asin(f[1]) * 57.3 }); } else if (L.t > 11) { this.roam(); } }
      else { e = 0.3; n.burstOn = false; el = st.v[1] > 0 ? 1.2 : -0.9; hz = [f[0], f[2]]; L.top = Math.max(L.top ?? -99, p[1]); L.nose = Math.max(L.nose ?? -99, this.sp.p[1]); if (b.sub[1] > 0.7 && b.sub[5] > 0.7 && L.t > 0.5) { this.events.push({ k: 'landed', top: L.top, nose: L.nose }); this.roam(); } }
      const h = hyp(...hz) || 1; to = [p[0] + hz[0] / h * Math.cos(el) * 9, p[1] + Math.sin(el) * 9, p[2] + hz[1] / h * Math.cos(el) * 9]; }
    else if (this.mode === 'lure' && this.lure) { const q = this.lure; to = q.p; const d = hyp(to[0] - p[0], to[1] - p[1], to[2] - p[2]); e = d < 7 ? 0.9 : 0.45; if (d < TL * 0.85 && !this.biteT) this.biteT = 1e-6; if (d < TL * 0.42) { this.events.push({ k: 'bite', p: [...q.p] }); this.lure = null; this.roam(); } }
    const d = [to[0] - p[0], to[1] - p[1], to[2] - p[2]], D = hyp(...d) || 1; let w = d.map(v => v / D); const free = this.mode === 'leap'; if (this.scare > 0) this.scare -= dt; if (this.mode !== 'leap') n.burstOn = (this.mode === 'drive' && this.sprint > 0) || this.scare > 0;
    // near glass she picks the turn, left or right, whose curve stays clear and still ends up pointing the right way
    if (!free) { const m = TL * 0.40; w = this.steerClear(p, f, U, to, w, dt); const yb = p[1] + f[1] * (TL * 0.45 + U * 1.5); if (yb < -H + TL * 0.16) w[1] += clamp((-H + TL * 0.16 - yb) / 1.2, 0, 1.5); if (yb > -TL * 0.20 && this.mode !== 'lure') w[1] -= clamp((yb + TL * 0.20) / 1.0, 0, 1.2); w = nrm(w); const el = Math.asin(clamp(w[1], -1, 1)), mx = this.mode === 'roam' ? 0.5 : 0.95; if (Math.abs(el) > mx) { const h = hyp(w[0], w[2]) || 1, c = Math.cos(mx); w = [w[0] / h * c, Math.sin(mx) * Math.sign(el), w[2] / h * c]; } }
    n.want = w; n.effort += (e - n.effort) * Math.min(1, dt * 2.2);
  }
  steerClear(p, f, U, to, w, dt) {
    const TL = this.P.TL, h0 = Math.atan2(f[2], f[0]), k = this.pick ??= { t: 0, s: 1, a: 0 }, lim = A - TL * 0.36, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hw = hyp(w[0], w[2]), el = Math.asin(clamp(w[1], -1, 1)), aim = Math.atan2(w[2], w[0]);
    if ((k.t -= dt) <= 0) { k.t = 0.06; let best = 1e9, bs = 1, ba = 0; const v = Math.max(U, 0.7), om = Math.max(0.5, v / (0.62 * TL)), T = 1.4 + TL * 0.55 / v, N = 12, h = T / N;
      for (const s of [-1, 1]) for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; let x = p[0] + f[0] * TL * 0.12, z = p[2] + f[2] * TL * 0.12, pen = 0; for (let j = 0; j < N; j++) { const g = h0 + s * Math.min(a, om * (j + 0.5) * h); x += Math.cos(g) * v * h; z += Math.sin(g) * v * h; pen += Math.max(0, Math.abs(x) - lim) ** 2 + Math.max(0, Math.abs(z) - lim) ** 2; } const e = Math.abs(wrap(h0 + s * a - aim)), c = e * 1.0 + pen * 0.55 + a * 0.12 + (s !== k.s ? 0.22 : 0); if (c < best) { best = c; bs = s; ba = a; } } k.s = bs; k.a = ba; k.pen = best; const e = wrap(aim - h0); if (Math.abs(Math.abs(e) - ba) < 0.27 && Math.sign(e || 1) === bs) k.a = Math.abs(e); }
    const g = h0 + k.s * Math.min(k.a, 1.9), c = Math.cos(el); return [Math.cos(g) * c, w[1], Math.sin(g) * c]; }
  step(real) {
    const dt = Math.min(real, 0.05) * this.rate, { b, n, sl, P } = this; if (dt <= 0) return; this.time += dt; const fr = Math.max(1, Math.round(dt / (1 / 120))), h = dt / fr;
    for (let q = 0; q < fr; q++) { this.moveTank(h); this.think(h); this.acc += h; b.gw = this.gw; while (this.acc >= DT) { this.st = n.step(DT); b.step(DT); this.acc -= DT; if (!isFinite(b.r[0])) { b.reset(0, -7, 0, 1); n.reset(); this.events.push({ k: 'reset' }); } } sl.step(h, this.gw); this.spilt = (this.spilt || 0) * 0.98 + sl.spill(h, RIM); this.stir(h); this.shed(h); }
    // jaws: a slightly open cruising mouth, and one filmed bite when asked
    if (this.biteT) { this.biteT += dt / (P.biteTime * (P.TL / 3.5) ** 0.5); if (this.biteT >= 1) this.biteT = 0; } this.jaws.step(this.biteT || 0, Math.min(dt, 0.03), P.TL, false);
    b.spine(NS, this.sp); for (let k = 0; k < 17; k++) { this.fire[k] = n.level(k / 16, -1); this.fire[17 + k] = n.level(k / 16, 1); }
    const q = 0.5 * 1025 * this.st.U ** 2; for (let k = 0; k < 2; k++) { const F = b.fins[k ? 'pecR' : 'pecL'], L = F.F ? F.F[1] : 0; this.pecB[k] += (clamp(L / (b.mass * 9.81) * 14, -1.6, 1.6) - this.pecB[k]) * Math.min(1, dt / 0.08); } const tf = b.tailFoil?.F?.[2] ?? 0; this.tailF[0] += (clamp(-tf / (b.mass * 9.81) * 0.35, -0.35, 0.35) - this.tailF[0]) * Math.min(1, dt / 0.03);
  }
  // her wake: each half beat, the push her tail gave the water rolls up into one vortex ring carrying exactly that much momentum
  shed(dt) {
    const w = this.wake, { b, P } = this, t = b.tailFoil; if (t?.F && b.sub[10] > 0.5) { const F = b.dir(t.F), sg = Math.sign(t.F[2]) || 1, q = b.toWorld(t.p), m = Math.hypot(...t.F) * dt; if (sg !== w.sg && w.t > 0.12) { const I = Math.hypot(...w.I); if (I > 1.5 && w.w > 0) { w.rings.unshift({ p: w.p.map(v => v / w.w), I: [...w.I], R: 0.5 * b.tail.span, t: 0 }); if (w.rings.length > 20) w.rings.pop(); } w.I = [0, 0, 0]; w.p = [0, 0, 0]; w.w = 0; w.t = 0; w.sg = sg; } w.t += dt; for (let i = 0; i < 3; i++) { w.I[i] -= F[i] * dt; w.p[i] += q[i] * m; } w.w += m; }
    for (const r of w.rings) { r.t += dt; const I = Math.hypot(...r.I) || 1, G = I * Math.exp(-r.t / 6) / (1025 * Math.PI * r.R * r.R), u = G * 0.274 / r.R, f = this.fo2 ??= [0, 0, 0]; this.sl.flow(clamp(r.p[0], -A, A), Math.min(r.p[1], 0), clamp(r.p[2], -A, A), f, 4); for (let i = 0; i < 3; i++) r.p[i] += (r.I[i] / I * u + f[i]) * dt; r.R += dt * 0.03; if (r.t > 14) r.dead = 1; } if (w.rings.length && w.rings.at(-1).dead) w.rings.pop();
  }
  // her body lifting or parting the surface pushes the water about
  stir(dt) {
    const { b, sl, P } = this; for (let i = 0; i < b.sub.length; i += 2) { const k = i * 3, q = b.toWorld([b.c[k], 0, b.c[k + 2]]), l = b.link[i], y = sl.height(q[0], q[2], 12), d = y - q[1]; if (Math.abs(q[0]) > A || Math.abs(q[2]) > A || d > 1.3 || d < -0.8) continue; const vy = b.vw ? b.vw[1] : 0, V = l.m / 1025, R = 0.75 + 0.3 * P.TL / 4; const push = vy * V / (Math.PI * R * R * 0.9) * (1 - Math.abs(d) / 1.4) * dt * 9; if (Math.abs(push) > 1e-4) sl.poke(q[0], q[2], R, push); }
  }
  jump() { const p = this.st.p, f = this.st.f; this.mode = 'leap'; this.leap = { s: 0, t: 0, T: 0, low: 0, side: Math.sign(p[0] * f[2] - p[2] * f[0]) || 1 }; }
  roam() { this.mode = 'roam'; this.wayT = 0; this.sprint = 0; this.steer = null; const p = this.st.p, f = this.st.f; this.orb.side = Math.sign(p[0] * f[2] - p[2] * f[0]) || 1; this.orb.cut = null; }
  shove(dx, dz, tip = 0.5) { const T = this.tank; T.v[0] += dx * 5; T.v[1] += dz * 5; T.w[0] += dx * tip; T.w[1] += dz * tip; }
  // a knock on the glass: she bolts, and the pane shivers
  tap(p) { const q = this.st.p, d = q.map((v, i) => v - p[i]), D = hyp(...d); this.events.push({ k: 'tap', p }); if (this.mode === 'roam' && D < 9) { const m = A - Math.min(3.4, this.P.TL * 0.8); this.way = [clamp(q[0] + d[0] / D * 9, -m, m), clamp(q[1] + d[1] / D * 3, -H + 2, -2.5), clamp(q[2] + d[2] / D * 9, -m, m)]; this.wayT = 6; this.pace = 0.9; this.scare = 1.4; } }
  view() { const { b, P, sp } = this, R = b.Rm; return { time: this.time, slosh: this.sl, spine: sp, TL: P.TL, girth: P.girth, up: [R[1], R[4], R[7]], jaw: this.jaws, pec: b.pec, pecB: this.pecB, tailF: this.tailF, breath: Math.sin(this.time * 3.1), fire: this.fire, tank: this.tank, p: this.st.p, speed: this.st.U }; }
}
