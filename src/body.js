// The shark as a mechanical body in water.
//
// Eleven rigid links joined by ten sideways hinges, free to move and turn in three dimensions (16 degrees of
// freedom). Muscles pull on the hinges, tissue resists them, and water pushes on every link and fin. Nothing about
// the swimming is prescribed: the body wave, speed, turning, coasting, leaping and falling are what is left when the
// forces are added up. Frame: x forward, y up (dorsal), z to the animal's right. World: y up, still water at y = 0.
import META from '../assets/models.js';

export const RHO = 1025, G = 9.81, NU = 1.05e-6;
const PROF = META.shark.profile, FA = META.shark.finArea, NP = PROF.s.length;
export const JOINTS = [0.255, 0.335, 0.415, 0.490, 0.560, 0.625, 0.685, 0.740, 0.795, 0.858];
const NJ = JOINTS.length, NL = NJ + 1, ND = 6 + NJ, EDGE = [0, ...JOINTS, 1];
const lerpProf = (a, s) => { const x = Math.min(NP - 1.001, Math.max(0, s * (NP - 1))), i = x | 0; return a[i] + (a[i + 1] - a[i]) * (x - i); };
export const prof = { a: s => lerpProf(PROF.halfWidth, s), d: s => lerpProf(PROF.depth, s), solid: s => lerpProf(PROF.solid, s), area: s => lerpProf(PROF.area, s), top: s => lerpProf(PROF.top, s), bottom: s => lerpProf(PROF.bottom, s) };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Length to mass: fit to tagged sharks (Watanabe 2019); an independent 127-shark regression agrees within 8% (Tricas & McCosker 1984)
export const massOf = TL => { const LM = [[3.3, 323], [3.2, 294], [4.2, 671], [4.3, 721], [3.8, 496], [3.7, 457], [2.9, 218], [3.5, 386]]; let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (const [l, m] of LM) { const x = Math.log(l), y = Math.log(m); n++; sx += x; sy += y; xx += x * x; xy += x * y; } const b = (n * xy - sx * sy) / (n * xx - sx * sx); return Math.exp((sy - b * sx) / n) * TL ** b; };

export class Body {
  constructor(P) {
    this.P = P; this.q = new Float64Array(4); this.r = new Float64Array(3); this.V = new Float64Array(3); this.W = new Float64Array(3);
    this.th = new Float64Array(NJ); this.dth = new Float64Array(NJ); this.actL = new Float64Array(NJ); this.actR = new Float64Array(NJ); this.tau = new Float64Array(NJ); this.w0 = new Float64Array(NJ); this.bias = new Float64Array(NJ);
    this.pec = [0, 0]; this.pecCmd = [0, 0]; this.lag = [0, 0]; this.waterY = (x, z) => 0; this.gw = [0, -G, 0]; this.gm = G; this.flow = null; this.fl = new Float64Array(NL * 3);
    this.c = new Float64Array(NL * 3); this.dc = new Float64Array(NL * 3); this.phi = new Float64Array(NL); this.dphi = new Float64Array(NL); this.sub = new Float64Array(NL).fill(1); this.sub0 = new Float64Array(NL).fill(1);
    this.M = new Float64Array(ND * ND); this.Q = new Float64Array(ND); this.J = new Float64Array(3 * ND); this.WJ = new Float64Array(3 * ND); this.power = 0; this.tone = 1; this.beat = 0; this.splash = []; this.build(); this.reset();
  }
  build() {
    const P = this.P, L = this.TL = P.TL, m0 = this.mass = massOf(L) * (P.girth ** 2), N = 400; let A = 0; const lk = this.link = [];
    for (let i = 0; i < N; i++) A += prof.area((i + 0.5) / N) / N;
    const rhoB = m0 / (A * L ** 3), wet0 = { S: 0 };                                          // tissue density that puts the measured mass on the sculpted shape
    for (let i = 0; i < NL; i++) {
      const s0 = EDGE[i], s1 = EDGE[i + 1], n = 60, ds = (s1 - s0) / n; let m = 0, ms = 0, mss = 0, Ir = 0, az = 0, ay = 0, wet = 0, side = 0, top = 0, dep = 0, wid = 0, azs = 0;
      for (let k = 0; k < n; k++) {
        const s = s0 + (k + 0.5) * ds, ar = prof.area(s), a = prof.a(s) * P.girth, b = prof.d(s) / 2 * P.girth, bs = i === NL - 1 ? 0.012 : Math.max(b, prof.solid(s) / 2 * 0.85), dm = rhoB * ar * ds * L ** 3;
        m += dm; ms += dm * s; mss += dm * s * s; Ir += dm * (a * a + b * b) / 4 * L * L; const zz = RHO * Math.PI * bs * bs * ds * L ** 3; az += zz; azs += zz * s; ay += RHO * Math.PI * a * a * ds * L ** 3;
        wet += Math.PI * (a + b) * 1.02 * ds * L * L; side += 2 * bs * ds * L * L; top += 2 * a * ds * L * L; dep += b * ds; wid += a * ds;
      }
      const sc = ms / m; wet0.S += wet; lk.push({ s0, s1, len: (s1 - s0) * L, m, sc, e: i ? (sc - s0) * L : (sc - s1) * L, Iy: (mss - ms * ms / m) * L * L + Ir, Ix: Ir, az, ay, ax: 0.05 * m, wet, side, top, b: dep / (s1 - s0) * L, a: wid / (s1 - s0) * L, V: m / (RHO * (1 + P.sink)) });
    }
    // tail fin: added mass of a thin plate beating sideways
    const t = this.tail = { span: 0.2750 * L * P.tail, S: (FA.caudal - 0.0016) * L * L * P.tail ** 2 }; t.c = t.S / t.span; t.AR = t.span / t.c; const pl = RHO * Math.PI / 4 * t.c * t.c * t.span * t.AR / Math.sqrt(1 + t.AR * t.AR); lk[NL - 1].az = pl; lk[NL - 1].side = 0; t.x = -(0.900 - 0.858) * L;
    // fins as foils: link, position behind the link's joint (or ahead of the origin for the head link), out from the midline, height, area, aspect ratio, normal
    const fin = (li, s, z, y, S, AR, up, hand) => ({ li, x: (EDGE[li ? li : 1] - s) * L, z: z * L, y: y * L, S: S * L * L, AR, up, hand });
    const dihed = 17 * Math.PI / 180;
    this.fins = { pecR: fin(1, 0.300, 0.128, -0.068, FA.pectoral * 0.86 * P.pec, 2.9, dihed, 1), pecL: fin(1, 0.300, -0.128, -0.068, FA.pectoral * 0.86 * P.pec, 2.9, dihed, -1), dorsal: fin(3, 0.425, 0, 0.112, FA.dorsal * 0.90, 2.2, 0, 0), pelvic: fin(5, 0.580, 0, -0.062, FA.pelvic * 1.5, 1.6, 1, 2), rear: fin(7, 0.700, 0, 0, FA.dorsal2 * 1.8, 1.5, 0, 0), keel: fin(8, 0.790, 0, 0, 0.0055, 0.6, 1, 2), aft: fin(6, 0.665, 0, 0, 0.0260, 0.45, 1, 2) };     // aft: lift on the broad, flattened rear of the body
    this.finWet = 2 * (FA.dorsal + 2 * FA.pectoral + 2 * FA.pelvic + 2 * FA.dorsal2 + FA.caudal) * L * L; this.wet = wet0.S;
    // hinges: passive stiffness from the cross-section, muscle strength from its area and lever arm
    this.k = new Float64Array(NJ); this.cd = new Float64Array(NJ); this.Tmax = new Float64Array(NJ); this.arm = new Float64Array(NJ);
    for (let j = 0; j < NJ; j++) {
      const s = JOINTS[j], a = prof.a(s) * L * P.girth, b = prof.d(s) / 2 * L * P.girth, l = (lk[j].len * (j ? 0.5 : 0.25) + lk[j + 1].len * 0.5), I = Math.PI / 4 * a ** 3 * b; this.k[j] = P.stiff * 1000 * I / l * (1 + 5 * ss(0.72, 0.86, s)); this.arm[j] = a * (0.45 + 0.30 * ss(0.50, 0.75, s));
      // lamnid layout: force is made in the thick part of the body and carried back by tendons, so a hinge feels the muscle about 0.17 L ahead of it
      const sm = Math.max(Math.min(s, 0.42), s - 0.17), am = prof.a(sm) * L * P.girth, bm = prof.d(sm) / 2 * L * P.girth; this.Tmax[j] = P.stress * 1000 * 0.34 * Math.PI * am * bm * this.arm[j];
    }
    this.k[NJ - 1] = P.tailK * RHO * t.S * t.c * 1.0; for (let j = 0; j < NJ; j++) this.cd[j] = P.loss * this.k[j] / (2 * Math.PI); this.cd[NJ - 1] *= 0.6;
    this.Wsub = this.mass * G * P.sink / (1 + P.sink); const pS = this.fins.pecR.S * 2, CLa = 2 * Math.PI * 2.9 / 4.9, xcm = -(lk.reduce((t, l) => t + l.m * l.sc, 0) / m0 - EDGE[1]) * L, arm = this.fins.pecR.x + 0 - xcm; this.pecC = 0.5 * RHO * pS * CLa * Math.cos(dihed) * arm;          // pitching moment per radian of fin, at 1 m/s
    this.munk = 0.72 * lk.reduce((t, l) => t + l.ay, 0) * 0.9; this.Ipitch = lk.reduce((t, l) => t + (l.m + l.ay) * ((l.sc - EDGE[1]) * L + xcm) ** 2 + l.Iy, 0); this.pecL = 0.5 * RHO * pS * CLa * Math.cos(dihed);
  }
  reset(x = 0, y = -8, z = 0, U = 1) { this.q.set([0, 0, 0, 1]); this.r.set([x, y, z]); this.V.set([U, 0, 0]); this.W.fill(0); this.th.fill(0); this.dth.fill(0); this.actL.fill(0); this.actR.fill(0); this.bias.fill(0); this.lag = [0, 0]; this.pec = [0, 0]; this.sub.fill(1); this.sub0.fill(1); this.Rm = this.rot(); this.kin(); }
  rot() { const [x, y, z, w] = this.q; return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]; }
  toWorld(p, out = [0, 0, 0]) { const R = this.Rm; out[0] = this.r[0] + R[0] * p[0] + R[1] * p[1] + R[2] * p[2]; out[1] = this.r[1] + R[3] * p[0] + R[4] * p[1] + R[5] * p[2]; out[2] = this.r[2] + R[6] * p[0] + R[7] * p[1] + R[8] * p[2]; return out; }
  dir(v, out = [0, 0, 0]) { const R = this.Rm; out[0] = R[0] * v[0] + R[1] * v[1] + R[2] * v[2]; out[1] = R[3] * v[0] + R[4] * v[1] + R[5] * v[2]; out[2] = R[6] * v[0] + R[7] * v[1] + R[8] * v[2]; return out; }
  inv(v, out = [0, 0, 0]) { const R = this.Rm; out[0] = R[0] * v[0] + R[3] * v[1] + R[6] * v[2]; out[1] = R[1] * v[0] + R[4] * v[1] + R[7] * v[2]; out[2] = R[2] * v[0] + R[5] * v[1] + R[8] * v[2]; return out; }
  // hinge positions and their velocities in the head frame (origin at the first hinge)
  kin() {
    const { c, dc, phi, dphi, link } = this; phi[0] = 0; dphi[0] = 0; c[0] = c[1] = c[2] = dc[0] = dc[1] = dc[2] = 0; let x = 0, z = 0, dx = 0, dz = 0, a = 0, w = 0;
    for (let i = 1; i < NL; i++) { a += this.th[i - 1]; w += this.dth[i - 1]; phi[i] = a; dphi[i] = w; const k = i * 3; c[k] = x; c[k + 1] = 0; c[k + 2] = z; dc[k] = dx; dc[k + 1] = 0; dc[k + 2] = dz; const l = link[i].len, ca = Math.cos(a), sa = Math.sin(a); x -= ca * l; z += sa * l; dx += w * l * sa; dz += w * l * ca; }
  }
  step(dt) {
    const { link, c, dc, phi, dphi, M, Q, J, WJ, V, W, P } = this, R = this.Rm = this.rot(); M.fill(0); Q.fill(0); this.kin();
    for (let k = 0; k < 2; k++) this.pec[k] += clamp(this.pecCmd[k] - this.pec[k], -2.6 * dt, 2.6 * dt);
    const gw = this.gw, gm0 = this.gm = Math.hypot(gw[0], gw[1], gw[2]) || 1e-6, gB = [R[0] * gw[0] + R[3] * gw[1] + R[6] * gw[2], R[1] * gw[0] + R[4] * gw[1] + R[7] * gw[2], R[2] * gw[0] + R[5] * gw[1] + R[8] * gw[2]], up = [-gB[0] / gm0, -gB[1] / gm0, -gB[2] / gm0]; let _ = 0; this.drag = 0; this.thrust = 0; let speed = Math.hypot(V[0], V[1], V[2]);
    const aug = 1 + (P.swimDrag - 1) * clamp(this.beat / 0.2, 0, 1), Re = Math.max(1e5, speed * this.TL / NU), Cf = 0.075 / (Math.log10(Re) - 2) ** 2 * 1.15 * aug;
    const push = (i, px, py, pz, fx, fy, fz) => { Q[0] += fx; Q[1] += fy; Q[2] += fz; Q[3] += py * fz - pz * fy; Q[4] += pz * fx - px * fz; Q[5] += px * fy - py * fx; for (let j = 0; j < i; j++) { const k = (j + 1) * 3; Q[6 + j] += (pz - c[k + 2]) * fx - (px - c[k]) * fz; } };
    for (let i = 0; i < NL; i++) {
      const l = link[i], k = i * 3, ca = Math.cos(phi[i]), sa = Math.sin(phi[i]), e = i ? l.e : l.e, w = dphi[i];
      const px = c[k] - ca * e, pz = c[k + 2] + sa * e, vx = dc[k] + w * e * sa, vz = dc[k + 2] + w * e * ca;                       // link centre, relative
      // absolute velocity of the link centre, head frame, then link frame (f forward, y, r right)
      const ux = V[0] + W[1] * pz + vx, uy = V[1] + W[2] * px - W[0] * pz, uz = V[2] - W[1] * px + vz; const uf = ca * ux - sa * uz, ur = sa * ux + ca * uz;
      const wy0 = this.r[1] + R[3] * px + R[5] * pz, fk = i * 3, fl = this.fl; let rf = uf, rr = ur, ry = uy; if (this.flow) { const o = this.flow(this.r[0] + R[0] * px + R[2] * pz, wy0, this.r[2] + R[6] * px + R[8] * pz), a = R[0] * o[0] + R[3] * o[1] + R[6] * o[2], b_ = R[1] * o[0] + R[4] * o[1] + R[7] * o[2], c_ = R[2] * o[0] + R[5] * o[1] + R[8] * o[2]; fl[fk] = a; fl[fk + 1] = b_; fl[fk + 2] = c_; rf -= ca * a - sa * c_; ry -= b_; rr -= sa * a + ca * c_; }
      // how much of the link is under water
      const wy = this.r[1] + R[3] * px + R[5] * pz, wx = this.r[0] + R[0] * px + R[2] * pz, wz = this.r[2] + R[6] * px + R[8] * pz, lev = this.waterY(wx, wz), hb = Math.max(0.05, l.b * Math.abs(R[4]) + l.a * Math.abs(R[5]) + 0.25 * l.len * Math.abs(R[3])); const sb = clamp(0.5 - (wy - lev) / (2 * hb), 0, 1); this.sub[i] = sb;
      const mf = l.m + l.ax * sb, my = l.m + l.ay * sb, mr = l.m + l.az * sb, Wxx = ca * ca * mf + sa * sa * mr, Wzz = sa * sa * mf + ca * ca * mr, Wxz = ca * sa * (mr - mf);
      // bias acceleration: rotating frame plus the hinges already turning
      const cb = this.cb ??= new Float64Array(NL * 2); if (!i) { cb[0] = cb[1] = 0; } const abx = (i ? cb[k / 3 * 2] : 0) + w * w * e * ca, abz = (i ? cb[k / 3 * 2 + 1] : 0) - w * w * e * sa;
      if (i < NL - 1) { const ll = i ? l.len : 0; cb[(i + 1) * 2] = (i ? cb[i * 2] : 0) + w * w * ll * ca; cb[(i + 1) * 2 + 1] = (i ? cb[i * 2 + 1] : 0) - w * w * ll * sa; }
      const wpx = W[1] * pz, wpy = W[2] * px - W[0] * pz, wpz = -W[1] * px;                                                       // W x p with p.y = 0
      const ax = W[1] * V[2] - W[2] * V[1] + W[1] * wpz - W[2] * wpy + 2 * W[1] * vz + abx, ay = W[2] * V[0] - W[0] * V[2] + W[2] * wpx - W[0] * wpz + 2 * (W[2] * vx - W[0] * vz), az = W[0] * V[1] - W[1] * V[0] + W[0] * wpy - W[1] * wpx - 2 * W[1] * vx + abz;
      // Jacobian of the link centre
      const n = 6 + i; J.fill(0); J[0] = 1; J[ND + 1] = 1; J[2 * ND + 2] = 1; J[ND + 3] = -pz; J[4] = pz; J[2 * ND + 4] = -px; J[ND + 5] = px;
      for (let j = 0; j < i; j++) { const q = (j + 1) * 3; J[6 + j] = pz - c[q + 2]; J[2 * ND + 6 + j] = -(px - c[q]); }
      for (let a = 0; a < n; a++) { const x = J[a], y = J[ND + a], z = J[2 * ND + a]; WJ[a] = Wxx * x + Wxz * z; WJ[ND + a] = my * y; WJ[2 * ND + a] = Wxz * x + Wzz * z; }
      for (let a = 0; a < n; a++) { const x = J[a], y = J[ND + a], z = J[2 * ND + a]; if (x === 0 && y === 0 && z === 0) continue; for (let b = 0; b <= a; b++) M[a * ND + b] += x * WJ[b] + y * WJ[ND + b] + z * WJ[2 * ND + b]; }
      // rotation: roll and pitch shared by all links, yaw picks up the hinges
      const Ix = l.Ix * (1 + 0.15 * sb), Iy = l.Iy + l.az * sb * l.len * l.len / 12, Iz = l.Iy + l.ay * sb * l.len * l.len / 12, I00 = ca * ca * Ix + sa * sa * Iz, I22 = sa * sa * Ix + ca * ca * Iz, I02 = ca * sa * (Iz - Ix);
      M[3 * ND + 3] += I00; M[5 * ND + 3] += I02; M[5 * ND + 5] += I22; M[4 * ND + 4] += Iy; for (let j = 0; j < i; j++) { M[(6 + j) * ND + 4] += Iy; for (let q = 0; q <= j; q++) M[(6 + j) * ND + 6 + q] += Iy; }
      // forces: inertia bias, added-mass cross terms, weight, buoyancy
      const wl = [ca * W[0] - sa * W[2], W[1] + w, sa * W[0] + ca * W[2]], Af = l.ax * sb, Ay = l.ay * sb, Ar = l.az * sb, vl = [rf, ry, rr];
      const cx = [wl[1] * vl[2] - wl[2] * vl[1], wl[2] * vl[0] - wl[0] * vl[2], wl[0] * vl[1] - wl[1] * vl[0]], av = [Af * vl[0], Ay * vl[1], Ar * vl[2]], ca2 = [wl[1] * av[2] - wl[2] * av[1], wl[2] * av[0] - wl[0] * av[2], wl[0] * av[1] - wl[1] * av[0]];
      let ff = Af * cx[0] - ca2[0], fy = Ay * cx[1] - ca2[1], fr = Ar * cx[2] - ca2[2];
      const Fx0 = -(Wxx * ax + Wxz * az), Fy0 = -my * ay, Fz0 = -(Wxz * ax + Wzz * az), gm = l.m - RHO * l.V * sb;
      // skin friction along the link, pressure drag across it
      const vc = Math.hypot(ry, rr), vt = Math.hypot(vc, rf), qf = 0.5 * RHO * sb; const wetA = l.wet + this.finWet * l.wet / this.wet; ff -= qf * Cf * wetA * vt * rf; this.drag += qf * Cf * wetA * vt * rf * ca;
      fr -= qf * P.crossDrag * l.side * vc * rr; fy -= qf * P.crossDrag * 1.05 * l.top * vc * ry;
      // slamming: water picked up on the way in takes momentum, water shed on the way out does not give it back
      const ds = sb - this.sub0[i]; if (ds > 0) { ff -= l.ax * ds / dt * uf * 0.6; fy -= l.ay * ds / dt * uy; fr -= l.az * ds / dt * ur; } this.sub0[i] = sb;
      push(i, px, 0, pz, Fx0 + ca * ff + sa * fr + gm * gB[0], Fy0 + fy + gm * gB[1], Fz0 - sa * ff + ca * fr + gm * gB[2]);
      // glass walls and floor: a stiff, damped push on whichever side of the link reaches them
      if (this.box) { const Bx = this.box, hl = l.len / 2, vwx = R[0] * ux + R[1] * uy + R[2] * uz, vwy = R[3] * ux + R[4] * uy + R[5] * uz, vwz = R[6] * ux + R[7] * uy + R[8] * uz, ks = l.m * 900, cs = l.m * 26, ex = a => Math.abs(R[a * 3] * ca - R[a * 3 + 2] * sa) * hl + l.a * 0.9 * Math.abs(R[a * 3] * sa + R[a * 3 + 2] * ca) + l.b * 0.9 * Math.abs(R[a * 3 + 1]) + (i === 0 || i === NL - 1 ? 0.045 : 0.015) * this.TL; let gx = 0, gy = 0, gz = 0;
        const px_ = Math.abs(wx) + ex(0) - Bx.A, pz_ = Math.abs(wz) + ex(2) - Bx.A, py_ = -Bx.H - (wy - ex(1)); if (px_ > 0) { const s = Math.sign(wx); gx = -s * Math.max(0, ks * px_ + cs * vwx * s); } if (pz_ > 0) { const s = Math.sign(wz); gz = -s * Math.max(0, ks * pz_ + cs * vwz * s); } if (py_ > 0) gy = Math.max(0, ks * py_ - cs * vwy);
        if (gx || gy || gz) { this.touch = Math.max(this.touch || 0, Math.hypot(gx, gy, gz)); this.touchAt = [wx, wy, wz]; push(i, px, 0, pz, R[0] * gx + R[3] * gy + R[6] * gz, R[1] * gx + R[4] * gy + R[7] * gz, R[2] * gx + R[5] * gy + R[8] * gz); }
        // rock: the same push, along the way out of it, and some grip
        // and a dead whale afloat, which gives way a little and takes the push back. When her teeth are in it, her head is free of it
        const lean = (K, D, soft, grip) => { const n = K.grad(wx, wy, wz, this.rn ??= [0, 0, 0]), nb = [R[0] * n[0] + R[3] * n[1] + R[6] * n[2], R[1] * n[0] + R[4] * n[1] + R[7] * n[2], R[2] * n[0] + R[5] * n[1] + R[8] * n[2]], in_ = Math.abs(nb[0] * ca - nb[2] * sa) * hl + 0.9 * l.a * Math.abs(nb[0] * sa + nb[2] * ca) + 0.9 * l.b * Math.abs(nb[1]) + 0.012 * this.TL - D; if (in_ <= 0) return; const kv = K.v, ax = kv ? vwx - kv[0] : vwx, ay = kv ? vwy - kv[1] : vwy, az = kv ? vwz - kv[2] : vwz, vn = ax * n[0] + ay * n[1] + az * n[2], fN = Math.min(l.m * 400, Math.max(0, ks * soft * in_ - cs * vn)), tx = ax - vn * n[0], ty = ay - vn * n[1], tz = az - vn * n[2], q = -fN * grip / Math.max(0.05, Math.hypot(tx, ty, tz)), hx = fN * n[0] + q * tx, hy = fN * n[1] + q * ty, hz = fN * n[2] + q * tz; push(i, px, 0, pz, R[0] * hx + R[3] * hy + R[6] * hz, R[1] * hx + R[4] * hy + R[7] * hz, R[2] * hx + R[5] * hy + R[8] * hz); if (K.take) K.take(wx, wy, wz, hx * dt, hy * dt, hz * dt); else this.scrape = Math.max(this.scrape || 0, fN / l.m); };
        if (this.byRock) { const D = this.rock.d(wx, wy, wz); if (D < hl + l.b + 0.03 * this.TL) lean(this.rock, D, 0.5, this.limp ? 0.5 : 0.15); }
        if (this.hulk && !(this.hulk.held && i < NL * 0.28)) { const D = this.hulk.d(wx, wy, wz); if (D < hl + l.b + 0.03 * this.TL) lean(this.hulk, D, 0.35, 0.05); }
        if (this.raft) { const D = this.raft.d(wx, wy, wz); if (D < hl + l.b + 0.03 * this.TL) lean(this.raft, D, 0.35, 0.10); } }
      const bo = RHO * l.V * sb * this.gm, hb_ = P.cbUp * this.TL, xb = -P.cbAft * this.TL; Q[3] += bo * hb_ * up[2]; Q[4] += -bo * xb * up[2]; Q[5] += bo * (xb * up[1] - hb_ * up[0]);     // buoyancy sits a little above and behind the weight
      // gyroscopic terms and the Munk moment that turns a slender body broadside; flow leaving the tapering tail lets real bodies feel only part of it
      const Iw = [Ix * wl[0], Iy * wl[1], Iz * wl[2]], g0 = wl[1] * Iw[2] - wl[2] * Iw[1], g1 = wl[2] * Iw[0] - wl[0] * Iw[2], g2 = wl[0] * Iw[1] - wl[1] * Iw[0], mu0 = vl[1] * av[2] - vl[2] * av[1], mu1 = vl[2] * av[0] - vl[0] * av[2], mu2 = vl[0] * av[1] - vl[1] * av[0];
      const Tx = -(g0 + mu0 * 0.3), Ty = -(g1 + mu1 * 0.72), Tz = -(g2 + mu2 * 0.45), rollD = -0.5 * RHO * sb * 0.10 * l.wet * l.b * l.b * Math.abs(wl[0]) * wl[0];
      Q[3] += ca * (Tx + rollD) + sa * Tz; Q[4] += Ty; Q[5] += -sa * (Tx + rollD) + ca * Tz; for (let j = 0; j < i; j++) Q[6 + j] += Ty;
    }
    // ---- fins ----
    const foil = (f, inc, lagged) => {
      const i = f.li, k = i * 3, ca = Math.cos(phi[i]), sa = Math.sin(phi[i]), w = dphi[i], sb = this.sub[i]; if (sb <= 0) return 0;
      const px = c[k] + ca * f.x + sa * f.z, py = f.y, pz = c[k + 2] - sa * f.x + ca * f.z, rx = px - c[k], rz = pz - c[k + 2];
      const fl = this.fl, ux = V[0] + W[1] * pz - W[2] * py + dc[k] + w * rz - fl[k], uy = V[1] + W[2] * px - W[0] * pz - fl[k + 1], uz = V[2] + W[0] * py - W[1] * px + dc[k + 2] - w * rx - fl[k + 2];
      // chord and normal in the link frame; incidence turns the chord nose-up
      let nx, ny, nz, cx, cy, cz; const ci = Math.cos(inc), si = Math.sin(inc);
      if (f.hand === 0) { cx = ca; cy = 0; cz = -sa; nx = sa; ny = 0; nz = ca; } else { const d = f.hand === 2 ? 0 : f.up * f.hand, n0y = Math.cos(d), n0r = Math.sin(d); const cf = ci, cn = si, nf = -si, nn = ci; const cr = cn * n0r, nr = nn * n0r; cx = ca * cf + sa * cr; cy = cn * n0y; cz = -sa * cf + ca * cr; nx = ca * nf + sa * nr; ny = nn * n0y; nz = -sa * nf + ca * nr; }
      const vc = ux * cx + uy * cy + uz * cz; let vn = ux * nx + uy * ny + uz * nz; const v2 = vc * vc + vn * vn; if (v2 < 1e-6) return 0;
      const v = Math.sqrt(v2); let vne = vn; if (lagged) { const t2 = 2 * v / this.tail.c, z = this.lag; vne = 0.5 * vn + t2 * (0.165 * 0.0455 * z[0] + 0.335 * 0.3 * z[1]); z[0] += dt * (vn - 0.0455 * t2 * z[0]); z[1] += dt * (vn - 0.3 * t2 * z[1]); }
      const al = Math.atan2(-vne, vc), sA = Math.sin(al), cA = Math.cos(al), aa = Math.abs(al), sep = ss(0.36, 0.62, aa), CLa = 2 * Math.PI * f.AR / (f.AR + 2), CL0 = CLa * sA * cA, CL = CL0 * (1 - sep) + 1.05 * Math.sin(2 * al) * sep, CD = P.cd0 + CL0 * CL0 / (Math.PI * f.AR * 0.9) * (1 - sep) + 1.9 * sA * sA * sep;
      const q = 0.5 * RHO * f.S * v2 * sb, lc = q * CL * -vn / v - q * CD * vc / v, ln = q * CL * vc / v - q * CD * vn / v, fx = lc * cx + ln * nx, fy = lc * cy + ln * ny, fz = lc * cz + ln * nz; push(i, px, py, pz, fx, fy, fz); f.al = al; f.F = [fx, fy, fz]; f.p = [px, py, pz]; return fx;
    };
    const F = this.fins; foil(F.pecR, this.pec[1]); foil(F.pecL, this.pec[0]); foil(F.dorsal, 0); foil(F.pelvic, P.pelvicSet * Math.PI / 180); foil(F.rear, 0); foil(F.keel, 0); foil(F.aft, 0);
    const tl = this.tailFoil ??= { li: NL - 1, z: 0, y: 0, hand: 0, up: 0 }; tl.x = this.tail.x; tl.S = this.tail.S; tl.AR = this.tail.AR; this.thrust = foil(tl, 0, true);
    // ---- hinges: muscle, tissue, limits ----
    let pw = 0; const soft = 1 / clamp(this.beat, 0.3, 4);                          // tissue loses a set share of its stretch energy each cycle, fast or slow, so its damping falls as the beat quickens
    for (let j = 0; j < NJ; j++) {
      const a = this.actR[j] - this.actL[j], act = Math.max(this.actR[j], this.actL[j]), short = Math.sign(a) * this.dth[j] * this.arm[j] / (0.09 * this.TL), x = short / P.vmax; const fv = x >= 0 ? Math.max(0, (1 - x) / (1 + 3.3 * x)) : Math.min(1.45, 1 - 2.2 * x);   // Hill: a shortening muscle pulls less
      const T = a * this.Tmax[j] * fv + this.bias[j] * this.Tmax[j], kt = this.k[j] * (j === NJ - 1 ? 1 : P.slack + (1 - P.slack) * this.tone), kk = kt * (1 + P.cocon * act), kp = j === NJ - 1 ? this.k[j] : this.k[j] * P.slack, cdj = this.cd[j] * kt / this.k[j] * soft, th = this.th[j], lim = 0.34; const over = Math.abs(th) > lim ? (Math.abs(th) - lim) * Math.sign(th) : 0; this.tau[j] = T; this.w0[j] = T - (kk - kp) * th;
      Q[6 + j] += T - kk * (th + dt * this.dth[j]) - cdj * this.dth[j] - 6 * this.k[j] * over; M[(6 + j) * ND + 6 + j] += dt * cdj + dt * dt * (kk + (over ? 6 * this.k[j] : 0));
    }
    // ---- solve M u' = Q by Cholesky ----
    for (let a = 0; a < ND; a++) for (let b = 0; b <= a; b++) { let s = M[a * ND + b]; for (let k = 0; k < b; k++) s -= M[a * ND + k] * M[b * ND + k]; M[a * ND + b] = a === b ? Math.sqrt(Math.max(s, 1e-9)) : s / M[b * ND + b]; }
    for (let a = 0; a < ND; a++) { let s = Q[a]; for (let k = 0; k < a; k++) s -= M[a * ND + k] * Q[k]; Q[a] = s / M[a * ND + a]; }
    for (let a = ND - 1; a >= 0; a--) { let s = Q[a]; for (let k = a + 1; k < ND; k++) s -= M[k * ND + a] * Q[k]; Q[a] = s / M[a * ND + a]; }
    for (let a = 0; a < 3; a++) { V[a] += Q[a] * dt; W[a] += Q[3 + a] * dt; } for (let j = 0; j < NJ; j++) { pw += this.w0[j] * (this.dth[j] + 0.5 * Q[6 + j] * dt); this.dth[j] += Q[6 + j] * dt; this.th[j] += this.dth[j] * dt; }
    this.pw = pw; this.power += (pw - this.power) * Math.min(1, dt * 1.2);                          // muscle work at the mid-step speed, stiffening included
    const wv = this.dir(V); for (let a = 0; a < 3; a++) this.r[a] += wv[a] * dt; this.vw = wv;
    const q = this.q, hx = W[0] * dt / 2, hy = W[1] * dt / 2, hz = W[2] * dt / 2, x = q[0], y = q[1], z = q[2], w = q[3]; q[0] = x + w * hx + y * hz - z * hy; q[1] = y + w * hy + z * hx - x * hz; q[2] = z + w * hz + x * hy - y * hx; q[3] = w - x * hx - y * hy - z * hz; const n = 1 / Math.hypot(...q); for (let a = 0; a < 4; a++) q[a] *= n;
  }
  // centre of mass, its velocity, and the mean heading of the trunk, in the world
  state() {
    let m = 0, x = 0, z = 0, vx = 0, vz = 0; const { link, c, dc, phi, dphi } = this; this.Rm = this.rot(); this.kin();
    for (let i = 0; i < NL; i++) { const l = link[i], k = i * 3, ca = Math.cos(phi[i]), sa = Math.sin(phi[i]); m += l.m; x += l.m * (c[k] - ca * l.e); z += l.m * (c[k + 2] + sa * l.e); vx += l.m * (dc[k] + dphi[i] * l.e * sa); vz += l.m * (dc[k + 2] + dphi[i] * l.e * ca); }
    x /= m; z /= m; vx /= m; vz /= m; const V = this.V, W = this.W, p = this.toWorld([x, 0, z]), v = this.dir([V[0] + W[1] * z + vx, V[1] + W[2] * x - W[0] * z, V[2] - W[1] * x + vz]); const psi = 0.5 * phi[3] + 0.5 * phi[2]; const f = this.dir([Math.cos(psi), 0, -Math.sin(psi)]); return { p, v, f, U: Math.hypot(...v), up: [this.Rm[1], this.Rm[4], this.Rm[7]] };
  }
  // centreline for drawing and for the water solver: n stations from nose to tail tip, in the world:
  // out.p position, out.t tailward tangent, out.v velocity (xyz triples). Hinges are eased into a smooth curve.
  spine(n, out) {
    const { phi, dphi, dc, V, W, TL } = this, ds = TL / (n - 1); let j = 0; const A = this.sa ??= new Float64Array(256), B = this.sb ??= new Float64Array(256);
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1); while (j < NL - 1 && s >= EDGE[j + 1]) j++; const mid = (EDGE[j] + EDGE[j + 1]) / 2; let a = phi[j], w = dphi[j], u = -1, t = 0;
      if (s < mid && j > 0) { u = j - 1; t = 0.5 + (s - EDGE[j]) / (j === NL - 1 ? 0.044 : EDGE[j + 1] - EDGE[j]); } else if (s >= mid && j < NL - 1) { u = j; t = 0.5 + (s - EDGE[j + 1]) / (j + 1 === NL - 1 ? 0.044 : j === 0 ? 0.13 : EDGE[j + 1] - EDGE[j]); }
      if (u >= 0) { t = clamp(t, 0, 1); a = phi[u] + (phi[u + 1] - phi[u]) * t; w = dphi[u] + (dphi[u + 1] - dphi[u]) * t; } A[i] = a; B[i] = w;
    }
    const i0 = Math.round(EDGE[1] * (n - 1)), X = this.sx ??= new Float64Array(256), Z = this.sz ??= new Float64Array(256), vX = this.svx ??= new Float64Array(256), vZ = this.svz ??= new Float64Array(256); X[i0] = (EDGE[1] - i0 / (n - 1)) * TL; Z[i0] = vX[i0] = vZ[i0] = 0;
    for (let i = i0 + 1; i < n; i++) { const a = 0.5 * (A[i] + A[i - 1]), w = 0.5 * (B[i] + B[i - 1]), ca = Math.cos(a), sa = Math.sin(a); X[i] = X[i - 1] - ca * ds; Z[i] = Z[i - 1] + sa * ds; vX[i] = vX[i - 1] + w * sa * ds; vZ[i] = vZ[i - 1] + w * ca * ds; }
    for (let i = i0 - 1; i >= 0; i--) { const a = 0.5 * (A[i] + A[i + 1]), w = 0.5 * (B[i] + B[i + 1]), ca = Math.cos(a), sa = Math.sin(a); X[i] = X[i + 1] + ca * ds; Z[i] = Z[i + 1] - sa * ds; vX[i] = vX[i + 1] - w * sa * ds; vZ[i] = vZ[i + 1] - w * ca * ds; }
    this.Rm = this.rot(); const q = [0, 0, 0], o = [0, 0, 0];
    for (let i = 0; i < n; i++) { const k = i * 3; q[0] = X[i]; q[1] = 0; q[2] = Z[i]; this.toWorld(q, o); out.p[k] = o[0]; out.p[k + 1] = o[1]; out.p[k + 2] = o[2]; q[0] = -Math.cos(A[i]); q[2] = Math.sin(A[i]); this.dir(q, o); out.t[k] = o[0]; out.t[k + 1] = o[1]; out.t[k + 2] = o[2]; q[0] = V[0] + W[1] * Z[i] + vX[i]; q[1] = V[1] + W[2] * X[i] - W[0] * Z[i]; q[2] = V[2] - W[1] * X[i] + vZ[i]; this.dir(q, o); out.v[k] = o[0]; out.v[k + 1] = o[1]; out.v[k + 2] = o[2]; }
    return out;
  }
}
export const N_JOINTS = NJ, N_LINKS = NL;
