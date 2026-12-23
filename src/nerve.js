// From intention to muscle: a spinal rhythm generator and the reflexes that steer.
//
// The brain says where to go and how hard. The cord turns that into two alternating waves of activity, left and right,
// running from head to tail. Stretch feedback trims the drive so the tail sweeps as far as it should at any beat.
// Steering adds a steady pull to one side; the pectoral fins pitch and bank the animal like ailerons.
import { JOINTS, N_JOINTS } from './body.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export class Nerve {
  constructor(body, P) { this.b = body; this.P = P; this.g = new Float64Array(N_JOINTS); this.gb = new Float64Array(N_JOINTS); this.reset(); }
  reset() { this.phase = 0; this.f = this.P.fRest; this.drive = 0.02; this.amp = 0; this.I = this.J = this.Iy = this.Jy = this.Ib = this.Jb = this.bend = this.big = this.bst = 0; this.burstOn = false; this.turn = 0; this.effort = 0; this.glide = 0; this.want = [1, 0, 0]; this.pTrim = 0.05; this.rollWant = 0; this.shape(); }
  shape() { const P = this.P; for (let j = 0; j < N_JOINTS; j++) { const s = JOINTS[j]; this.g[j] = Math.exp(-(((s - P.where) / P.spread) ** 2)); this.gb[j] = Math.exp(-(((s - 0.50) / 0.24) ** 2)); } this.g[N_JOINTS - 1] = P.tailPull; this.fTop = P.fMax * (P.TL / 4) ** -0.6; this.fLow = P.fRest * (P.TL / 4) ** -0.6; }
  // activity on one side of the cord at body position s: a burst about a third of the cycle long
  burst(s, side) { const x = this.phase - 2 * Math.PI * (s - 0.25) / this.P.waveL + (side < 0 ? Math.PI : 0); return Math.max(0, (Math.sin(x) - 0.12) / 0.88); }
  level(s, side) { const P = this.P, e = Math.exp(-(((s - P.where) / (P.spread * 1.6)) ** 2)); return clamp(this.burst(s, side) * this.drive * (0.25 + 0.75 * e) + Math.max(0, side * this.turn) * 0.5, 0, 1.2); }
  step(dt) {
    const { b, P } = this, st = b.state(), U = Math.max(st.U, 0.15), e = clamp(this.effort, 0, 1), swim = 1 - clamp(this.glide, 0, 1);
    this.bst += ((this.burstOn ? 1 : 0) - this.bst) * Math.min(1, dt / 0.4); const fT = (this.fLow + (this.fTop * (1 + (P.fBurst / P.fMax - 1) * this.bst) - this.fLow) * e ** 1.15) * swim; this.f += (fT - this.f) * Math.min(1, dt / P.tauF); this.phase += 2 * Math.PI * this.f * dt; b.beat = this.f;
    // stretch feedback: sweep of the tail root about the trunk line, read out at the beat
    const k = N_JOINTS * 3, psi = 0.5 * b.phi[3] + 0.5 * b.phi[2], x = b.c[k], z = b.c[k + 2], lat = (z * Math.cos(psi) + x * Math.sin(psi)) / b.TL, w = Math.min(1, dt * Math.max(this.f, 0.15) * 1.6);
    this.I += (2 * lat * Math.sin(this.phase) - this.I) * w; this.J += (2 * lat * Math.cos(this.phase) - this.J) * w; this.amp = 2 * Math.hypot(this.I, this.J);
    const goal = P.ampl * 0.66 * swim * (1 + (P.burstAmp - 1) * this.bst), err = (goal - this.amp) / Math.max(goal, 0.02), big = this.big; this.drive = clamp(this.drive * (1 + clamp(err, -1.2, 1.2) * dt * (0.9 + 2.2 * this.f) * (1 - big)), Math.max(0.004, 0.45 * big * e) * swim, 1 - 0.5 * big); if (swim < 0.5) this.drive *= 1 - Math.min(1, dt * 3);
    // steering, all in the animal's own frame
    const d = b.inv(this.want), yawRaw = Math.atan2(d[2], d[0]) + psi, pitErr = Math.atan2(d[1], Math.hypot(d[0], d[2])), upB = b.inv([0, 1, 0]), roll = -Math.atan2(upB[2], upB[1]), W = b.W;
    // her head sways with every beat; a copy of the motor rhythm predicts that sway and subtracts it, so she steers on the rest
    if (Math.abs(yawRaw) < 0.8) { this.Iy += (2 * yawRaw * Math.sin(this.phase) - this.Iy) * w * 0.7; this.Jy += (2 * yawRaw * Math.cos(this.phase) - this.Jy) * w * 0.7; } const sw = clamp(Math.hypot(this.Iy, this.Jy), 0, 0.16) / Math.max(Math.hypot(this.Iy, this.Jy), 1e-6), yawErr = yawRaw - (this.Iy * Math.sin(this.phase) + this.Jy * Math.cos(this.phase)) * sw;
    // turning: muscles on one side pull until stretch says the body has bent as far as asked
    const curl = b.phi[N_JOINTS - 1]; this.Ib += (2 * curl * Math.sin(this.phase) - this.Ib) * w * 0.7; this.Jb += (2 * curl * Math.cos(this.phase) - this.Jb) * w * 0.7; const cS = Math.min(1, 0.30 / Math.max(Math.hypot(this.Ib, this.Jb), 1e-6));
    this.bend += (curl - (this.Ib * Math.sin(this.phase) + this.Jb * Math.cos(this.phase)) * cS - this.bend) * Math.min(1, dt / 0.12); // small errors get a slight bend with the body still tensed; only a big one makes her let go and fold into the turn
    const ae = Math.max(0, Math.abs(yawErr) - 0.02), goBig = clamp((ae - 0.70) / 0.50, 0, 1); this.big += (goBig - this.big) * Math.min(1, dt / (goBig > this.big ? 0.10 : 0.25)); const ask = Math.sign(yawErr) * (Math.min(1, ae * P.turnGain * 1.2) * 18 + this.big * Math.max(0, P.bendMax - 18)) * Math.PI / 180;
    this.turn += (clamp((ask - this.bend) * 1.8 + ask * 0.5, -1, 1) * P.turnMax - this.turn) * Math.min(1, dt / 0.15);
    b.tone += (1 - this.big - b.tone) * Math.min(1, dt / 0.15);                  // tensed to go straight, relaxed to bend
    // balance: flow along the body gives the angle of attack, the ear gives spin; the pectorals hold trim, then steer pitch and bank.
    // Everything scales with body lengths travelled, so the same reflex works at any size and speed.
    const vb = b.inv(st.v), fb = b.fl, alpha = Math.atan2(-(vb[1] - fb[4]), Math.max(vb[0] - fb[3], 0.2)), U2 = Math.max(U * U, 0.25), steep = Math.hypot(upB[1], upB[2]), hold = Math.max(0, upB[1]) * (P.sink / 0.015) * (P.TL / 4) / Math.max(U2, 0.5) / P.pec * b.gm / 9.81, aT = 0.061 * hold, dT = 0.069 * hold;
    const vh = Math.hypot(st.v[0], st.v[2]), path = Math.atan2(this.want[1], Math.hypot(this.want[0], this.want[2])) - Math.atan2(st.v[1], Math.max(vh, 0.05)); this.pTrim = clamp(this.pTrim + dt * 0.10 * U * clamp(path, -0.25, 0.25) * (Math.abs(pitErr) < 0.4 ? 1 : 0), -0.20, 0.20);
    const col = dT + P.agility * (1.7 * clamp(pitErr + aT + this.pTrim, -0.55, 0.55) - 0.36 * W[2] * b.TL / U) + 0.30 * clamp(alpha - aT, -0.3, 0.3);
    this.rollWant = clamp(yawErr * (0.08 + 0.15 * U), -0.65, 0.65) * clamp(steep * 1.6 - 0.35, 0, 1);
    const rollErr = steep > 0.15 ? Math.atan2(Math.sin(this.rollWant - roll), Math.cos(this.rollWant - roll)) * clamp(steep * 1.5 - 0.15, 0, 1) : 0, dif = clamp(P.agility * (0.85 * rollErr - 0.14 * W[0] * b.TL / U), -0.45, 0.45), lim = 0.55, c0 = clamp(col, -lim, lim), room = lim + 0.05 - Math.abs(c0) * 0.55;
    // a stalled fin is all drag: hold each one just short of the angle where the flow lets go
    const cap = (v, i, f) => { const c = clamp(b.pec[i] - (f.al || 0), -lim, lim), w = U > 0.35 ? 0.33 : 2; return clamp(clamp(v, c - w, c + w), -lim, lim); }; b.pecCmd[0] = cap(c0 + clamp(dif, -room, room), 0, b.fins.pecL); b.pecCmd[1] = cap(c0 - clamp(dif, -room, room), 1, b.fins.pecR); this.alpha = alpha;
    for (let j = 0; j < N_JOINTS; j++) { const s = JOINTS[j]; let r = this.burst(s, 1), l = this.burst(s, -1); if (j === N_JOINTS - 1) { const xx = this.phase - 2 * Math.PI * (s - 0.25) / P.waveL + P.tailLead; r = Math.max(0, Math.sin(xx)); l = Math.max(0, -Math.sin(xx)); } b.actR[j] = r * this.drive * this.g[j]; b.actL[j] = l * this.drive * this.g[j]; b.bias[j] = this.turn * this.gb[j]; }
    this.st = st; this.roll = roll; this.yawErr = yawErr; this.pitErr = pitErr; return st;
  }
}
