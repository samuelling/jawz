// From intention to muscle: a spinal rhythm generator and the reflexes that steer.
//
// The brain says where to go and how hard. The cord turns that into two alternating waves of activity, left and right,
// running from head to tail. Stretch feedback trims the drive so the tail sweeps as far as it should at any beat.
// Steering adds a steady pull to one side; the pectoral fins pitch and bank the animal like ailerons.
import { JOINTS, N_JOINTS } from './body.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export class Nerve {
  constructor(body, P) { this.b = body; this.P = P; this.g = new Float64Array(N_JOINTS); this.gb = new Float64Array(N_JOINTS); this.reset(); }
  reset() { this.phase = this.sway = 0; this.dead = false; this.f = this.P.fRest; this.drive = 0.02; this.amp = 0; this.I = this.J = this.Iy = this.Jy = this.Ib = this.Jb = this.bend = this.big = this.bst = this.side = this.tip = 0; this.burstOn = false; this.turn = 0; this.tight = 0; this.effort = 0; this.glide = 0; this.shake = 0; this.shT = 0; this.want = [1, 0, 0]; this.pTrim = 0.05; this.rollWant = 0; this.shape(); }
  // The command is a wave of activity running from head to tail. What the body makes of it depends on how stiff it is for the pace of the beat: near its own rhythm the body
  // turns an almost simultaneous pull into a running wave by itself, but at a slow beat it bends only as it is told, and the wave has to be in the command
  shape() {
    const P = this.P, N = N_JOINTS, wave = (where, spread, pull, lead, len, tp, tl) => { const re = [], im = []; for (let j = 0; j < N; j++) { const s = JOINTS[j], front = Math.max(0, 1 - s / 0.55), last = j === N - 1, a = last ? tp : Math.exp(-(((s - where) / spread) ** 2)) * (1 + (pull - 1) * front), q = -2 * Math.PI * (s - 0.25) / len + (last ? tl : lead * front); re.push(a * Math.cos(q)); im.push(a * Math.sin(q)); } return [re, im]; };
    this.fast = wave(P.where, P.spread, P.frontPull, P.frontLead, P.waveL, P.tailPull, P.tailLead); this.slow = wave(P.slowWhere, P.slowSpread, P.slowPull, P.slowLead, P.slowWave, P.slowTailPull, P.slowTailLead); this.ps = new Float64Array(N);
    for (let j = 0; j < N; j++) this.gb[j] = Math.exp(-(((JOINTS[j] - 0.50) / 0.24) ** 2)); this.fTop = P.fMax * (P.TL / 4) ** -0.6; this.fLow = P.fRest * (P.TL / 4) ** -0.6; this.blend();
  }
  // how stiff she is for the pace of the beat, against the weight of water she has to move: about 10 at rest, below 1 in a sprint
  blend() { const P = this.P, w = 2 * Math.PI * Math.max(this.f, 0.05) * P.TL, t = this.ease = clamp(Math.log(P.stiff * 1000 / (1025 * w * w) / 0.9) / Math.log(10), 0, 1); for (let j = 0; j < N_JOINTS; j++) { const re = this.fast[0][j] + (this.slow[0][j] - this.fast[0][j]) * t, im = this.fast[1][j] + (this.slow[1][j] - this.fast[1][j]) * t; this.g[j] = Math.hypot(re, im); this.ps[j] = Math.atan2(im, re); } }
  // no signal: every muscle slack, the fins folded, the body left to the water and its own weight
  limp(dt) { const { b } = this; this.f *= 1 - Math.min(1, dt); this.drive = this.turn = 0; b.beat = 0; b.tone = Math.max(0, b.tone - dt); for (let j = 0; j < N_JOINTS; j++) { b.actR[j] *= 1 - Math.min(1, dt * 3); b.actL[j] *= 1 - Math.min(1, dt * 3); b.bias[j] *= 1 - Math.min(1, dt * 3); } b.pecCmd[0] = b.pecCmd[1] = -0.12; return this.st = b.state(); }
  // activity on one side at hinge j: a burst about a third of the cycle long, and half of it at the tail root
  burst(j, side) { const x = Math.sin(this.phase + this.ps[j] + (side < 0 ? Math.PI : 0)); return j === N_JOINTS - 1 ? Math.max(0, x) : Math.max(0, (x - 0.12) / 0.88); }
  // the same anywhere along the body, for whoever wants to see it
  level(s, side) { let j = 0; while (j < N_JOINTS - 2 && JOINTS[j + 1] < s) j++; const t = clamp((s - JOINTS[j]) / (JOINTS[j + 1] - JOINTS[j]), 0, 1), top = 1.2, e = Math.min(1, (this.g[j] + (this.g[j + 1] - this.g[j]) * t) / top); return clamp((this.burst(j, side) * (1 - t) + this.burst(j + 1, side) * t) * this.drive * (0.25 + 0.75 * e) + Math.max(0, side * this.turn) * 0.5, 0, 1.2); }
  step(dt) {
    if (this.dead) return this.limp(dt); const { b, P } = this, st = b.state(), U = Math.max(st.U, 0.15), e = clamp(this.effort, 0, 1), swim = 1 - clamp(this.glide, 0, 1);
    this.bst += ((this.burstOn ? 1 : 0) - this.bst) * Math.min(1, dt / 0.4); const fT = (this.fLow + (this.fTop * (1 + (P.fBurst / P.fMax - 1) * this.bst) - this.fLow) * e ** 1.15) * swim; this.f += (fT - this.f) * Math.min(1, dt / P.tauF); this.phase += 2 * Math.PI * this.f * dt; b.beat = this.f; this.blend();
    // stretch feedback: sweep of the tail root about the trunk line, read out at the beat
    const k = N_JOINTS * 3, psi = 0.5 * b.phi[3] + 0.5 * b.phi[2], x = b.c[k], z = b.c[k + 2], lat = (z * Math.cos(psi) + x * Math.sin(psi)) / b.TL, w = Math.min(1, dt * Math.max(this.f, 0.15) * 1.6);
    this.I += (2 * lat * Math.sin(this.phase) - this.I) * w; this.J += (2 * lat * Math.cos(this.phase) - this.J) * w; this.amp = 2 * Math.hypot(this.I, this.J);
    const goal = P.ampl * 0.66 * swim * (1 + (P.slowSweep - 1) * this.ease) * (1 + (P.burstAmp - 1) * this.bst), err = (goal - this.amp) / Math.max(goal, 0.02), big = this.big; this.drive = clamp(this.drive * (1 + clamp(err, -1.2, 1.2) * dt * (0.9 + 2.2 * this.f) * (1 - big)), Math.max(0.004, 0.45 * big * e) * swim, 1 - 0.5 * big); if (swim < 0.5) this.drive *= 1 - Math.min(1, dt * 3);
    // steering, all in the animal's own frame
    const d = b.inv(this.want), hi = clamp((Math.abs(d[1]) - 0.5) / 0.25, 0, 1), side = Math.asin(clamp(d[2], -1, 1)), yaw0 = Math.atan2(d[2], d[0]), pit0 = Math.atan2(d[1], Math.hypot(d[0], d[2])), pit1 = Math.atan2(d[1], d[0]);
    // something well above or below is reached by pitching toward it, looping if need be; anything else by turning first
    const aside = Math.abs(d[2]) / Math.max(1e-6, Math.hypot(d[1], d[2])), hj = hi * (1 - (this.tip || 0) * clamp((aside - 0.45) / 0.35, 0, 1)), yawRaw = yaw0 + (side - yaw0) * hj + psi, pitErr = pit0 + (pit1 - pit0) * hj, upB = b.inv([0, 1, 0]), roll = -Math.atan2(upB[2], upB[1]), W = b.W;
    // her head sways with every beat; a copy of the motor rhythm predicts that sway and subtracts it, so she steers on the rest
    if (Math.abs(yawRaw) < 0.8) { this.Iy += (2 * yawRaw * Math.sin(this.phase) - this.Iy) * w * 0.7; this.Jy += (2 * yawRaw * Math.cos(this.phase) - this.Jy) * w * 0.7; } const sw = clamp(Math.hypot(this.Iy, this.Jy), 0, 0.16) / Math.max(Math.hypot(this.Iy, this.Jy), 1e-6), yawErr = yawRaw - (this.sway = (this.Iy * Math.sin(this.phase) + this.Jy * Math.cos(this.phase)) * sw);
    // turning: muscles on one side pull until stretch says the body has bent as far as asked
    const curl = b.phi[N_JOINTS - 1]; this.Ib += (2 * curl * Math.sin(this.phase) - this.Ib) * w * 0.7; this.Jb += (2 * curl * Math.cos(this.phase) - this.Jb) * w * 0.7; const cS = Math.min(1, 0.30 / Math.max(Math.hypot(this.Ib, this.Jb), 1e-6));
    this.bend += (curl - (this.Ib * Math.sin(this.phase) + this.Jb * Math.cos(this.phase)) * cS - this.bend) * Math.min(1, dt / 0.12); // small errors get a slight bend with the body still tensed; only a big one makes her let go and fold into the turn
    const ae = Math.max(0, Math.abs(yawErr) - 0.02), tg = this.tight, goBig = clamp((ae - 0.70 + 0.48 * tg) / 0.50, 0, 1); this.big += (goBig - this.big) * Math.min(1, dt / (goBig > this.big ? 0.10 : 0.25)); const ask = Math.sign(yawErr) * (Math.min(1, ae * P.turnGain * 1.2 * (1 + tg)) * (18 + 8 * tg) + this.big * Math.max(0, P.bendMax - 18 - 8 * tg) * (0.58 + 0.42 * tg)) * Math.PI / 180;      // in no hurry she comes round in a wider bend
    // how far the bend has come is felt only in a sprint or a big turn. At an easy pace this reflex, late as every reflex is, answered its own echo and
    // swung her head from side to side
    const feel = Math.max(this.big, 1 - this.ease / 0.08, 0); this.turn += (clamp((ask - this.bend) * 1.8 * feel + ask * (1.2 - 0.7 * feel), -1, 1) * P.turnMax - this.turn) * Math.min(1, dt / 0.15);
    b.tone += (1 - this.big - b.tone) * Math.min(1, dt / 0.15);                  // tensed to go straight, relaxed to bend
    // balance: flow along the body gives the angle of attack, the ear gives spin; the pectorals hold trim, then steer pitch and bank.
    // Everything scales with body lengths travelled, so the same reflex works at any size and speed.
    const vb = b.inv(st.v), fb = b.fl, alpha = Math.atan2(-(vb[1] - fb[4]), Math.max(vb[0] - fb[3], 0.2)), U2 = Math.max(U * U, 0.25), steep = Math.hypot(upB[1], upB[2]), hold = Math.max(0, upB[1]) * (P.sink / 0.015) * (P.TL / 4) / Math.max(U2, 0.5) / P.pec * b.gm / 9.81, aT = 0.061 * hold, dT = 0.069 * hold;
    const vh = Math.hypot(st.v[0], st.v[2]), path = Math.atan2(this.want[1], Math.hypot(this.want[0], this.want[2])) - Math.atan2(st.v[1], Math.max(vh, 0.05)); this.pTrim = clamp(this.pTrim + dt * 0.10 * U * clamp(path, -0.25, 0.25) * (Math.abs(pitErr) < 0.4 ? 1 : 0), -0.20, 0.20);
    const col = dT + P.agility * (1.7 * clamp(pitErr + aT + this.pTrim, -0.55, 0.55) - 0.36 * W[2] * b.TL / U) + 0.30 * clamp(alpha - aT, -0.3, 0.3);
    // the fins alone pull her up or down in a wide arc; her body bends far more sharply, but only sideways. So for a steep change of course she
    // rolls until the way she wants to go lies to one side, and bends into it
    const climb = Math.asin(clamp(this.want[1], -1, 1)) - Math.asin(clamp(st.f[1], -1, 1)), kU = Math.sqrt(P.TL / 4), tip = clamp((Math.abs(climb) - 0.40) / 0.45, 0, 1) * clamp((U / kU - 1.6) / 0.6, 0, 1); if (tip < 0.05) this.side = 0; else if (!this.side) this.side = Math.sign(Math.abs(d[2]) > 0.12 ? d[2] : -roll || 1); this.tip = tip;
    this.rollWant = clamp(yawErr * (0.08 + 0.15 * U), -0.65, 0.65) * clamp(steep * 1.6 - 0.35, 0, 1) * (1 - 0.8 * this.big * clamp((2.6 - U / kU) / 0.8, 0, 1));      // a slow tight turn is made flat: banked, it would drop her nose
    let rollErr = steep > 0.15 ? Math.atan2(Math.sin(this.rollWant - roll), Math.cos(this.rollWant - roll)) * clamp(steep * 1.5 - 0.15, 0, 1) : 0; if (tip) rollErr += (clamp(-this.side * Math.atan2(d[1], Math.max(0.02, d[2] * this.side)), -1.6, 1.6) - rollErr) * tip;
    // the same in a slow tight turn: tilt so that what she wants lies square to one side, or the bend would swing her nose down
    if (tg * this.big > 0.05) { const sd = Math.sign(yawErr) || 1; rollErr += (clamp(-sd * Math.atan2(d[1], Math.max(0.25, Math.abs(d[2]))), -0.8, 0.8) - rollErr) * tg * this.big; } const dif = clamp(P.agility * (0.85 * rollErr - 0.14 * W[0] * b.TL / U), -0.45 - 0.1 * tip, 0.45 + 0.1 * tip), lim = 0.55, c0 = clamp(col * (1 - 0.8 * tip), -lim, lim), room = lim + 0.05 - Math.abs(c0) * 0.55;
    // a stalled fin is all drag: hold each one just short of the angle where the flow lets go
    const cap = (v, i, f) => { const c = clamp(b.pec[i] - (f.al || 0), -lim, lim), w = U > 0.35 ? 0.33 : 2; return clamp(clamp(v, c - w, c + w), -lim, lim); }; b.pecCmd[0] = cap(c0 + clamp(dif, -room, room), 0, b.fins.pecL); b.pecCmd[1] = cap(c0 - clamp(dif, -room, room), 1, b.fins.pecR); this.alpha = alpha;
    this.shT += dt; const shk = this.shake * 0.55 * Math.sin(2 * Math.PI * 1.5 * (P.TL / 4) ** -0.6 * this.shT);            // tearing at a catch: both sides pulling hard in turn, far slower than a tailbeat
    for (let j = 0; j < N_JOINTS; j++) { b.actR[j] = this.burst(j, 1) * this.drive * this.g[j]; b.actL[j] = this.burst(j, -1) * this.drive * this.g[j]; b.bias[j] = (this.turn + shk) * this.gb[j]; }
    this.st = st; this.roll = roll; this.yawErr = yawErr; this.pitErr = pitErr; return st;
  }
}
