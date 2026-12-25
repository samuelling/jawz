// The world inside the glass: her body and nerves, the water she moves through, and the tank that can be shoved and tipped.
// Everything runs in the tank's frame. Pushing the tank shows up there as gravity changing direction and strength.
import { Body, G as G0, prof } from './body.js';
import { Nerve } from './nerve.js';
import { Slosh } from './slosh.js';
import { defaults } from './params.js';
import { makeJaws } from './jaws.js';
import { Hunt } from './hunt.js';
import META from '../assets/models.js';
import { DIM, SC, START } from './dim.js';
export const { A, H, RIM, BASE } = DIM, DT = 1 / 720, NS = 49, RS = Math.sqrt(SC);          // RS: how much slower everything the size of the tank happens
const X0 = 0.42;                                                              // where the model has the tip of her snout
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, hyp = Math.hypot, nrm = v => { const l = hyp(...v) || 1; return v.map(x => x / l); };

export class Sim {
  constructor(over = {}, o = {}) {
    const P = this.P = { ...defaults(), ...over }; P.muscleStress = P.stress; this.b = new Body(P); this.n = new Nerve(this.b, P); this.sl = new Slosh(2 * A, H, o.modes ?? 144); this.jaws = makeJaws(META.shark, P); this.g = G0; this.time = 0; this.acc = 0; this.rate = 1; this.still = !!o.still;
    this.tank = { x: [0, 0], v: [0, 0], th: [0, 0], w: [0, 0], goal: null, hum: 0, lift: 0, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], p: [0, H + BASE, 0], a: [0, 0, 0] }; this.pv = null; this.bite = 0; this.mode = 'roam'; this.aim = [0, -12, 0]; this.sprint = 0; this.events = []; this.way = [16, -20, -12]; this.wayT = 30; this.pace = 0.1; this.scare = 0; this.gw = [0, -G0, 0];
    this.sp = { p: new Float64Array(NS * 3), t: new Float64Array(NS * 3), v: new Float64Array(NS * 3) }; this.fire = new Float32Array(34); this.pecB = [0, 0]; this.tailF = [0, 0]; const b = this.b; b.box = { A, H }; b.reset(...START, 1.2); this.fo = [0, 0, 0]; this.flowOn = true; this.wake = { rings: [], I: [0, 0, 0], p: [0, 0, 0], w: 0, sg: 0, t: 0 };
    b.waterY = (x, z) => Math.abs(x) < A && Math.abs(z) < A ? b.r[1] < -14 - this.sl.amp ? 0 : this.sl.height(x, z, 40) : -199; b.flow = (x, y, z) => this.water(clamp(x, -A, A), Math.max(y, -H), clamp(z, -A, A), this.fo);
    this.n.effort = 0.12; this.b.spine(NS, this.sp); this.st = this.b.state(); this.hunt = new Hunt(this, o.seed); this.pet = null; this.whale = null;
  }
  // the reef's rock, once it has loaded: something solid for her, and for the water to go round
  set rock(r) { this.rock_ = this.b.rock = r; this.rn = [0, 0, 0]; } get rock() { return this.rock_; }
  // how far her middle is from the rock; far off nothing needs to ask again
  hem(p) { return this.rock ? this.rock.d(p[0], p[1], p[2]) : 99; }
  // move a place she means to go to out of the rock, with room to turn
  clear(w, m = 1.1 * this.P.TL) { const R = this.rock; if (!R) return w; for (let i = 0; i < 14; i++) { const d = R.d(w[0], w[1], w[2]); if (d > m || d > 6) break; const n = R.grad(w[0], w[1], w[2], this.rn), s = Math.min(1.5, m - d + 0.15); w[0] = clamp(w[0] + n[0] * s, -A + 3, A - 3); w[1] = Math.min(-0.6, w[1] + (n[1] + 0.35) * s); w[2] = clamp(w[2] + n[2] * s, -A + 3, A - 3); } return w; }
  // nearest place on her to a point: how far outside her skin it is, which way is out, how fast that part of her moves, and where along her it is
  near(q, r = 0) {
    const sp = this.sp, TL = this.P.TL, G = this.P.girth, R = this.b.Rm, U = [R[1], R[4], R[7]]; let best = 1e9, k = 0; for (let i = 0; i < 45; i++) { const j = i * 3, d = (q[0] - sp.p[j]) ** 2 + (q[1] - sp.p[j + 1]) ** 2 + (q[2] - sp.p[j + 2]) ** 2; if (d < best) { best = d; k = i; } }
    const j = k * 3, d = [q[0] - sp.p[j], q[1] - sp.p[j + 1], q[2] - sp.p[j + 2]], T = [sp.t[j], sp.t[j + 1], sp.t[j + 2]], along = d[0] * T[0] + d[1] * T[1] + d[2] * T[2]; const e = k === 0 || k === 44 ? d : [d[0] - T[0] * along, d[1] - T[1] * along, d[2] - T[2] * along], l = hyp(...e) || 1e-6, n = [e[0] / l, e[1] / l, e[2] / l], c = Math.abs(n[0] * U[0] + n[1] * U[1] + n[2] * U[2]), s = k / 48, a = Math.max(0.010, prof.a(s)) * TL * G, b = Math.max(0.010, prof.d(s) / 2) * TL * G; return { gap: l - r - hyp(a * Math.sqrt(1 - c * c), b * c), n, v: [sp.v[j], sp.v[j + 1], sp.v[j + 2]], s, k };
  }
  // how the water itself is moving at a point: the slosh, plus the slow current that goes round the tank
  water(x, y, z, out) { if (this.still) out[0] = out[1] = out[2] = 0; else this.sl.flow(x, y, z, out, 5); if (this.hunt) { const c = this.hunt.cur.at(x, y, z, this.fc ??= [0, 0, 0]); out[0] += c[0]; out[2] += c[2]; } if (this.rock && y < -7) { const d = this.rock.d(x, y, z); if (d < 2.4) { const n = this.rock.grad(x, y, z, this.rn), v = out[0] * n[0] + out[1] * n[1] + out[2] * n[2], k = clamp(1 - d / 2.4, 0, 1), s = 1 - 0.55 * k; for (let i = 0; i < 3; i++) out[i] = (out[i] - (v < 0 ? v * k * n[i] : 0)) * s; } } return out; }
  rebuild() { const P = this.P; P.muscleStress = P.stress; this.b.build(); this.n.shape(); }
  setG(g) { this.g = g; this.sl.build(g); }
  // the tank as a heavy block on a springy bed: it follows a hand, and swings home when let go
  moveTank(dt) {
    const T = this.tank, go = T.goal, w = (go ? 5.2 : 2.3) / RS, z = go ? 0.95 : 0.42; for (let i = 0; i < 2; i++) { const gx = go ? go.x[i] : 0, gt = go ? go.th[i] : 0; T.v[i] += dt * (w * w * (gx - T.x[i]) - 2 * z * w * T.v[i]); T.x[i] += dt * T.v[i]; T.w[i] += dt * (w * w * (gt - T.th[i]) - 2 * z * w * T.w[i]); T.th[i] += dt * T.w[i]; }
    const [a, c] = T.th, sa = Math.sin(a), ca = Math.cos(a), sc = Math.sin(c), cc = Math.cos(c), h = H + BASE;                       // tip toward x by a, then toward z by c
    T.R = [ca, -sa, 0, sa * cc, ca * cc, sc, -sa * sc, -ca * sc, cc]; const hum = T.hum ? T.hum.a * Math.sin(2 * Math.PI * T.hum.f * this.time) : 0; const L = A * (Math.abs(sa) + Math.abs(sc)); T.p = [T.x[0] + T.R[3] * h, T.R[4] * h + L + hum, T.x[1] + T.R[5] * h]; const v = this.pp ? T.p.map((x, i) => (x - this.pp[i]) / dt) : [0, 0, 0]; const acc = this.pv ? v.map((x, i) => (x - this.pv[i]) / dt) : [0, 0, 0]; this.pp = [...T.p]; this.pv = v; if (this.pw !== undefined) for (let i = 0; i < 3; i++) T.a[i] += (clamp(acc[i], -40, 40) - T.a[i]) * Math.min(1, dt / 0.02); this.pw = 1;
    const w3 = [-T.a[0], -this.g - T.a[1], -T.a[2]], R = T.R; this.gw = [R[0] * w3[0] + R[1] * w3[1] + R[2] * w3[2], R[3] * w3[0] + R[4] * w3[1] + R[5] * w3[2], R[6] * w3[0] + R[7] * w3[1] + R[8] * w3[2]]; if (this.gw[1] > -0.05 * this.g) this.gw[1] = -0.05 * this.g;
  }
  // which way the most open water lies at depth y, for a leap: clear of glass and reef for thirty metres, and rather straight on than about
  open(y) {
    const { p, f } = this.st, R = this.rock, h = this.hunt, W = !h.bare && h.over(p, 14) ? h.raft.p : null, l = hyp(f[0], f[2]) || 1; let best = -1e9, o = [f[0] / l, f[2] / l]; for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); let m = 5 * (c * f[0] + s * f[2]) / l; for (const q of [4, 9, 15, 22, 30]) { const x = p[0] + c * q, z = p[2] + s * q; m += clamp(Math.min(A - Math.max(Math.abs(x), Math.abs(z)), R ? R.d(x, y, z) : 99, W ? Math.max(Math.abs(x - W[0]), Math.abs(z - W[2])) - 7 : 99), -12, 9) * (q < 20 ? 1 : 0.5); } if (m > best) { best = m; o = [c, s]; } } return o;
  }
  // where she means to go
  think(dt) {
    if (this.n.dead || this.parked) return; const { b, n, st, P, hunt } = this, p = st.p, f = st.f, TL = P.TL, U = st.U, k4 = TL / 4, G = { to: this.way, e: 0.12, burst: false, free: false, steep: 0.5 }; let o = G;
    if (this.scare > 0) { this.scare -= dt; G.e = 0.9; G.burst = true; }                                       // bolting from a knock on the glass
    else if (this.mode === 'drive') { G.to = this.steer ? p.map((v, i) => v + this.steer[i]) : this.aim; G.e = this.sprint ? 1 : 0.38; G.burst = this.sprint > 0; G.steep = this.sprint ? 1.4 : 0.95; G.free = this.sprint > 0 && G.to[1] > p[1] + 2; }
    else if (this.mode === 'leap') { const L = this.leap; L.t += dt; L.T += dt;                              // sink to her starting depth, turn up, and sprint for the surface
      const low = P.lurk * Math.sqrt(k4); if (L.s === 0 && L.t > (L.look ?? 0)) { L.h = this.open(-low); L.look = L.t + 3; } L.h ??= this.open(-9); let el = 0;
      if (L.s === 0) { G.e = 0.5; G.steep = 0.8; el = clamp((-low - p[1]) * 0.12, -0.75, 0.6); if ((p[1] < -low * 0.93 || L.t > 40) && (hunt.bare || L.t > 60 || !hunt.over([p[0] + (L.h?.[0] ?? 0) * 5, 0, p[2] + (L.h?.[1] ?? 0) * 5], 3.5))) { L.s = 1; L.t = 0; L.h = null; } }
      else if (L.s === 1) { G.free = G.burst = true; G.e = 1; el = 1.33; if (b.sub[2] < 0.3 && st.v[1] > 0.3) { L.s = 2; L.t = 0; L.U = U; this.events.push({ k: 'leap', U, el: Math.asin(f[1]) * 57.3 }); } else if (L.t > 20) this.roam(); }
      else { G.free = true; G.e = 0.3; el = st.v[1] > 0 ? 1.2 : -0.9; L.top = Math.max(L.top ?? -99, p[1]); L.nose = Math.max(L.nose ?? -99, this.sp.p[1]); if (b.sub[1] > 0.7 && b.sub[5] > 0.7 && L.t > 0.5) { this.events.push({ k: 'landed', top: L.top, nose: L.nose }); this.roam(); } }
      const h = L.h ?? this.open(-9); G.to = [p[0] + h[0] * Math.cos(el) * 9, p[1] + Math.sin(el) * 9, p[2] + h[1] * Math.cos(el) * 9]; }
    else if (this.pet?.busy) o = this.pet.lead(dt); else if (hunt.busy) o = hunt.lead(dt);
    else { // nothing on her mind: an easy wander from place to place, drifting up and down
      const w = this.way; this.wayT -= dt; if (this.wayT <= 0 || hyp(w[0] - p[0], w[2] - p[2]) < (this.pet ? 1.3 * TL : 5)) if (this.pet) this.pet.wander(); else { const r = this.hunt.r, a = r() * 6.283; const ar = hunt.around; if (hunt.scent.live && ar && this.time - ar.t < 240) { const m = A - 4, a0 = Math.atan2(p[2] - ar.p[1], p[0] - ar.p[0]), q = 9 + 5 * r(), y = -2.2 - 2.6 * r(); ar.dir ??= r() < 0.5 ? -1 : 1; for (let i = 0; i < 9; i++) { const a1 = a0 + ar.dir * (0.95 + 0.5 * i); this.way = [clamp(ar.p[0] + Math.cos(a1) * q, -m, m), y, clamp(ar.p[1] + Math.sin(a1) * q, -m, m)]; if (hyp(this.way[0] - p[0], this.way[2] - p[2]) > 6) break; } this.wayT = 14; this.pace = 0.30; }        // something fell in here: she circles the place, a few metres down; by a wall, she goes round to the far side of it
        else { if (hunt.scent.live) { const q = A * 0.72 * Math.sqrt(r()), m = A - 7; this.way = [clamp(Math.cos(a) * q, -m, m), -3 - 22 * r(), clamp(Math.sin(a) * q, -m, m)]; } else if (hunt.on && hunt.seals.length) { const q = 6 + 15 * r(), R = hunt.raft.p; this.way = [R[0] + Math.cos(a) * q, -P.lurk * Math.sqrt(k4) * (0.72 + 0.36 * r()), R[2] + Math.sin(a) * q]; } else { const q = A * 0.7 * Math.sqrt(r()); this.way = [Math.cos(a) * q, -7 - 30 * r() ** 1.3, Math.sin(a) * q]; } this.wayT = 50; this.pace = 0.03 + 0.14 * r() ** 1.7; } }     // with seals about she loiters under their raft
      if (this.rock && this.cw !== w) { this.clear(w); this.cw = w; } const el = clamp((w[1] - p[1]) * 0.07, -0.32, 0.30), hx = w[0] - p[0], hz = w[2] - p[2], h = hyp(hx, hz) || 1, m = 0.35 * Math.sin(this.time * 0.09), c = Math.cos(m), s = Math.sin(m); G.e = this.pace; G.to = [p[0] + (hx * c - hz * s) / h * 9 * Math.cos(el), p[1] + 9 * Math.sin(el), p[2] + (hz * c + hx * s) / h * 9 * Math.cos(el)]; }
    const to = o.to, d = [to[0] - p[0], to[1] - p[1], to[2] - p[2]], D = hyp(...d) || 1; let w = d.map(v => v / D); n.burstOn = o.burst;
    // near glass she picks the turn, left or right, whose curve stays clear and still ends up pointing the right way
    if (!o.free) { w = this.steerClear(p, f, U, to, w, dt); const yb = p[1] + f[1] * (TL * 0.45 + U * 1.5); if (yb < -H + TL * 0.16) w[1] += clamp((-H + TL * 0.16 - yb) / 1.2, 0, 1.5); if (yb > -TL * 0.20) w[1] -= clamp((yb + TL * 0.20) / 1.0, 0, 1.2);
      if (!hunt.bare) { const lo = hunt.raft.p[1] - 1.3 - 0.24 * TL; for (const q of [0.3, 0.9, 1.6]) { const k = q * (TL + U * 0.7), y = p[1] + f[1] * k; if (y > lo && hunt.over([p[0] + f[0] * k, 0, p[2] + f[2] * k], 0.3 * TL + 0.4)) w[1] -= clamp((y - lo) / 1.2, 0, 1.3) * (1.15 - 0.4 * q); } }      // where the raft is, she goes under it
      if (this.rock && p[1] < -4) for (const k of [0.45, 1.0, 1.7]) { const q = k * TL + U * 0.6 * k, x = p[0] + f[0] * q, y = p[1] + f[1] * q, z = p[2] + f[2] * q, d = this.rock.d(x, y, z), m = 0.30 * TL + 0.35; if (d < m) { const n = this.rock.grad(x, y, z, this.rn), s = clamp((m - d) / m, 0, 1.6) / (0.6 + 0.4 * k); w[0] += n[0] * s; w[1] += (n[1] * 0.8 + 0.45) * s; w[2] += n[2] * s; } } w = nrm(w); const el = Math.asin(clamp(w[1], -1, 1)), mx = o.steep; if (Math.abs(el) > mx) { const h = hyp(w[0], w[2]) || 1, c = Math.cos(mx); w = [w[0] / h * c, Math.sin(mx) * Math.sign(el), w[2] / h * c]; } }
    n.want = w; n.tight += ((o.tight || 0) - n.tight) * Math.min(1, dt * 4); n.effort += (o.e - n.effort) * Math.min(1, dt * 2.2);
  }
  steerClear(p, f, U, to, w, dt) {
    const TL = this.P.TL, h0 = Math.atan2(f[2], f[0]), k = this.pick ??= { t: 0, s: 1, a: 0 }, lim = A - TL * 0.36, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hw = hyp(w[0], w[2]), rk = this.rock && p[1] < -5 && this.hem(p) < 6 ? this.rock : null, rm = 0.34 * TL + 0.35, el = Math.asin(clamp(w[1], -1, 1)), aim = Math.atan2(w[2], w[0]);
    if ((k.t -= dt) <= 0) { k.t = 0.06; let best = 1e9, bs = 1, ba = 0; const v = Math.max(U, 0.7), om = Math.max(0.5, v / (0.62 * TL)), T = 1.4 + TL * 0.55 / v, N = 12, h = T / N;
      for (const s of [-1, 1]) for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; let x = p[0] + f[0] * TL * 0.12, z = p[2] + f[2] * TL * 0.12, pen = 0; for (let j = 0; j < N; j++) { const g = h0 + s * Math.min(a, om * (j + 0.5) * h); x += Math.cos(g) * v * h; z += Math.sin(g) * v * h; pen += Math.max(0, Math.abs(x) - lim) ** 2 + Math.max(0, Math.abs(z) - lim) ** 2; if (rk && (j & 1)) { const y = p[1] + w[1] * v * h * (j + 1), d = rk.d(x, y, z); if (d < rm) pen += ((rm - d) / rm) ** 2 * 5 * TL; } } const e = Math.abs(wrap(h0 + s * a - aim)), c = e * 1.0 + pen * 0.55 + a * 0.12 + (s !== k.s ? 0.22 : 0); if (c < best) { best = c; bs = s; ba = a; } } k.s = bs; k.a = ba; k.pen = best; const e = wrap(aim - h0); if (Math.abs(Math.abs(e) - ba) < 0.27 && Math.sign(e || 1) === bs) k.a = Math.abs(e); }
    const g = h0 + k.s * Math.min(k.a, 1.9), c = Math.cos(el); return [Math.cos(g) * c, w[1], Math.sin(g) * c]; }
  step(real) {
    const dt = Math.min(real, 0.05) * this.rate, { b, n, sl, P } = this; if (dt <= 0) return; this.time += dt; const fr = Math.max(1, Math.round(dt / (1 / 120))), h = dt / fr;
    for (let q = 0; q < fr; q++) { this.moveTank(h); this.sway(); this.think(h); this.acc += h; b.gw = this.gw; b.byRock = this.rock && b.r[1] < -4 && this.hem(b.r) < 0.7 * P.TL + 0.3; b.raft = !this.hunt.bare && this.hunt.over(b.r, 0.7 * P.TL + 0.5) && b.r[1] > this.hunt.raft.p[1] - 1.5 - 0.7 * P.TL ? this.hunt.hull : null; if (this.parked) this.acc = 0; while (this.acc >= DT) { this.st = n.step(DT); b.step(DT); this.acc -= DT; if (!isFinite(b.r[0])) { b.reset(0, -7, 0, 1); n.reset(); this.events.push({ k: 'reset' }); } } if (!this.still) { sl.step(h, this.gw); this.spilt = (this.spilt || 0) * 0.98 + sl.spill(h, RIM); if (!this.parked) { this.stir(h); this.shed(h); } } if (!this.parked) this.b.spine(NS, this.sp); this.hunt.step(h); this.pet?.step(h); if (this.whale) this.whale.step(h); else b.hulk = null; }
    // jaws: a slightly open cruising mouth, and one filmed bite when asked
    if (this.biteT && !this.biting) this.jaws.k = this.pet && !this.hunt.busy ? 0.55 : 1; this.biting = !!this.biteT;          // the lift was slight on small baits (Tricas & McCosker 1984); how slight is a guess
    if (this.biteT) { this.biteT += dt / (P.biteTime * (P.TL / 3.5) ** 0.5); if (this.hunt.state === 'attack' && this.biteT > 0.22 && this.hunt.held === null) this.biteT = 0.22; if (this.biteT >= 1) this.biteT = 0; } this.jaws.step(this.biteT || 0, Math.min(dt, 0.03), P.TL, this.prop || 0, this.snout); this.prop = 0; this.snout = undefined;
    { const w = this.biteT > 0.02 && this.biteT < 0.72 && !(this.pet?.st === 'whale' || this.hunt.state === 'feast') ? 1 : 0; this.roll = (this.roll ?? 0) + (w - (this.roll ?? 0)) * Math.min(1, dt / (w ? 0.06 : 0.22)); }      // she rolls her eyes back as she strikes (Tricas & McCosker 1984)
    if (!this.parked) b.spine(NS, this.sp); for (let k = 0; k < 17; k++) { this.fire[k] = n.level(k / 16, -1); this.fire[17 + k] = n.level(k / 16, 1); }
    const q = 0.5 * 1025 * this.st.U ** 2; for (let k = 0; k < 2; k++) { const F = b.fins[k ? 'pecR' : 'pecL'], L = F.F ? F.F[1] : 0; this.pecB[k] += (clamp(L / (b.mass * 9.81) * 14, -1.6, 1.6) - this.pecB[k]) * Math.min(1, dt / 0.08); } const tf = b.tailFoil?.F?.[2] ?? 0; this.tailF[0] += (clamp(-tf / (b.mass * 9.81) * 0.35, -0.35, 0.35) - this.tailF[0]) * Math.min(1, dt / 0.03);
  }
  // the middle of her gape, between the front teeth: where whatever she holds is
  maw() { const [x, y] = this.jaws.mid, q = this.sp.p, L = this.P.TL, s = clamp(X0 - x, 0, 0.2) * 48, i = Math.floor(s) * 3, t = s - Math.floor(s), R = this.b.Rm; return [0, 1, 2].map(a => q[i + a] + (q[i + 3 + a] - q[i + a]) * t + R[1 + 3 * a] * y * L); }
  // water that speeds up pushes on whatever floats in it just as hard as on the water it displaces, so she is carried along with it
  sway() { if (this.still) return; const b = this.b, p = this.st.p, f = this.sl.flow(p[0], Math.min(p[1], 0), p[2], this.fw ??= [0, 0, 0], 5), o = this.fw0; if (o) { let w = 0; for (const x of b.sub) w += x; w /= b.sub.length; const d = b.inv([0, 1, 2].map(i => clamp(f[i] - o[i], -0.3, 0.3) * w)); for (let i = 0; i < 3; i++) b.V[i] += d[i]; } this.fw0 = [...f]; }
  // her wake: each half beat, the push her tail gave the water rolls up into one vortex ring carrying exactly that much momentum
  shed(dt) {
    const w = this.wake, { b, P } = this, t = b.tailFoil; if (t?.F && b.sub[10] > 0.5) { const F = b.dir(t.F), sg = Math.sign(t.F[2]) || 1, q = b.toWorld(t.p), m = Math.hypot(...t.F) * dt; if (sg !== w.sg && w.t > 0.12) { const I = Math.hypot(...w.I); if (I > 1.5 && w.w > 0) { w.rings.unshift({ p: w.p.map(v => v / w.w), I: [...w.I], R: 0.5 * b.tail.span, t: 0 }); if (w.rings.length > 20) w.rings.pop(); } w.I = [0, 0, 0]; w.p = [0, 0, 0]; w.w = 0; w.t = 0; w.sg = sg; } w.t += dt; for (let i = 0; i < 3; i++) { w.I[i] -= F[i] * dt; w.p[i] += q[i] * m; } w.w += m; }
    for (const r of w.rings) { r.t += dt; const I = Math.hypot(...r.I) || 1, G = I * Math.exp(-r.t / 6) / (1025 * Math.PI * r.R * r.R), u = G * 0.274 / r.R, f = this.fo2 ??= [0, 0, 0]; this.sl.flow(clamp(r.p[0], -A, A), Math.min(r.p[1], 0), clamp(r.p[2], -A, A), f, 4); for (let i = 0; i < 3; i++) r.p[i] += (r.I[i] / I * u + f[i]) * dt; r.R += dt * 0.03; if (r.t > 14) r.dead = 1; } if (w.rings.length && w.rings.at(-1).dead) w.rings.pop();
  }
  // her body lifting or parting the surface pushes the water about
  stir(dt) {
    const { b, sl, P } = this; if (b.r[1] < -6 - sl.amp) return; for (let i = 0; i < b.sub.length; i += 2) { const k = i * 3, q = b.toWorld([b.c[k], 0, b.c[k + 2]]), l = b.link[i], y = sl.height(q[0], q[2], 40), d = y - q[1]; if (Math.abs(q[0]) > A || Math.abs(q[2]) > A || d > 1.3 || d < -0.8) continue; const vy = b.vw ? b.vw[1] : 0, V = l.m / 1025, R = 1.0 + 0.4 * P.TL / 4; const push = vy * V / (Math.PI * R * R * 0.9) * (1 - Math.abs(d) / 1.4) * dt * 9; if (Math.abs(push) > 1e-4) sl.poke(q[0], q[2], R, push); }
  }
  jump() { this.hunt.quit(20); this.mode = 'leap'; this.leap = { s: 0, t: 0, T: 0 }; }
  roam() { this.mode = 'roam'; this.wayT = 0; this.sprint = 0; this.steer = null; }
  shove(dx, dz, tip = 0.5) { const T = this.tank, k = 5 * RS; T.v[0] += dx * k; T.v[1] += dz * k; T.w[0] += dx * tip / RS; T.w[1] += dz * tip / RS; }
  // a knock on the glass: she bolts, and the pane shivers
  tap(p) { const q = this.st.p, d = q.map((v, i) => v - p[i]), D = hyp(...d); this.events.push({ k: 'tap', p }); if (this.mode === 'roam' && D < 16) { this.hunt.quit(15); const m = A - Math.min(3.4, this.P.TL * 0.8); this.way = [clamp(q[0] + d[0] / D * 14, -m, m), clamp(q[1] + d[1] / D * 4, -H + 2, -2.5), clamp(q[2] + d[2] / D * 14, -m, m)]; this.wayT = 6; this.pace = 0.3; this.scare = 1.6; } }
  view() { const { b, P, sp } = this, R = b.Rm; return { time: this.time, slosh: this.sl, spine: sp, TL: P.TL, girth: P.girth, up: [R[1], R[4], R[7]], jaw: this.jaws, pec: b.pec, pecB: this.pecB, tailF: this.tailF, breath: Math.sin(this.time * 3.1), roll: this.roll ?? 0, fire: this.fire, hunt: this.hunt, tank: this.tank, p: this.st.p, speed: this.st.U, belly: this.belly ?? 0 }; }
}
