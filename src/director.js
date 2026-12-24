// Where to point the camera while she hunts or follows a scent. It cuts the way a film would: under her while she stalks, at the
// surface for the strike, back below for what comes after. Touch the picture and it lets go at once.
import { A } from './sim.js';
import { DECK } from './hunt.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot, SMOOTH = { climb: 1, trail: 1, bait: 1, splash: 1, chase: 1 };

export class Director {
  constructor(sim, cam) { Object.assign(this, { sim, cam, on: false, shot: '', t: 0, rate: 1, pour: null, linger: 0, side: 1, F: [0, 0, 0] }); }
  // soft: go to the first shot in one flight instead of cutting to it
  start(pour, soft) { this.on = true; this.soft = soft ? 5 : 0; if (!pour) this.shot = ''; this.pour = pour ? { ...pour, t: 0 } : null; }
  stop() { if (!this.on) return; this.on = false; this.rate = 1; this.linger = 0; this.cam.focus = null; this.cam.slow = 0; this.off?.(); }
  // what she is up to, in a film editor's terms
  get phase() { const s = this.sim, h = s.hunt; if (s.mode === 'leap') return ['stalk', 'rush', 'air'][s.leap.s]; if (h.state === 'air') return 'air'; if (h.held) return 'carry'; return { attack: 'rush', chase: 'chase', stalk: 'stalk', scent: 'trail', bait: 'bait', leave: 'after' }[h.state] || (h.scent.live && !h.on ? 'trail' : 'stalk'); }
  // seconds until she reaches the surface, or the seal
  get eta() { const s = this.sim, p = s.st.p, U = Math.max(s.st.U, 1.5), t = s.hunt.target; return s.mode !== 'leap' && s.hunt.state === 'attack' && t ? hyp(...s.hunt.mouth().map((v, i) => t.p[i] - v)) / U : Math.max(0, -p[1]) / U; }
  swing(az, rate, dt) { const w = this.cam.want; w.az += clamp(wrap(az - w.az), -rate * dt, rate * dt); }
  // a place beside the strike: inside the glass, clear of the raft, and side-on to the way she comes
  stand(F, D) {
    const R = this.sim.hunt.raft.p, v = this.sim.st.v, hv = hyp(v[0], v[2]); let best = 1e9, az = this.cam.az;
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.28318, x = Math.sin(a), z = Math.cos(a), out = Math.max(Math.abs(F[0] + x * D), Math.abs(F[2] + z * D)) - A + 3, t = clamp((R[0] - F[0]) * x + (R[2] - F[2]) * z, 0, D), q = hyp(F[0] + x * t - R[0], F[2] + z * t - R[2]) / (DECK * 1.6); const c = Math.abs(wrap(a - this.cam.az)) * 0.12 + (out > 0 ? 2 + out * 0.2 : 0) + 3 * Math.max(0, 1 - q) + (hv > 0.3 ? Math.abs(x * v[0] + z * v[2]) / hv * 0.6 : 0); if (c < best) { best = c; az = a; } } return az;
  }
  // the angle that keeps the eye a given depth under the waves
  under(F, D, dep, lo, hi) { const w = this.cam.want.az, sl = this.sim.sl, x = F[0] + Math.sin(w) * D, z = F[2] + Math.cos(w) * D, y = sl.height(F[0], F[2], 24), h = Math.max(Math.abs(x), Math.abs(z)) < A ? Math.min(y, sl.height(x, z, 24)) : y; return clamp(Math.asin(clamp((h - dep - F[1]) / D, -1, 1)), lo, hi); }
  step(dt) {
    if (!this.on) return; const { sim, cam } = this, h = sim.hunt, st = sim.st, p = st.p, f = st.f, ph = this.phase, w = cam.want, K = cam.aspect < 1 ? 1.4 : 1, was = this.shot; this.t += dt; let shot;
    const P = this.pour; if (P) { P.t += dt; shot = P.t < 2.3 ? 'splash' : 'cloud'; if (P.t > 8.5 || ph === 'bait') this.pour = null; }
    if (!this.pour) { if (ph === 'air') { shot = 'strike'; this.linger = 1.9; } else if (ph === 'rush') shot = was === 'strike' || this.eta < 2.3 ? 'strike' : 'climb'; else if (this.linger > 0 && was === 'strike') { this.linger -= dt; shot = 'strike'; } else shot = ph === 'carry' ? 'under' : ph === 'after' ? 'stalk' : ph; }
    const cut = shot !== was, fly = this.soft > 0 && (!cut || !was); this.soft = fly ? this.soft - dt * (cam.dist < 1.25 * w.dist ? 6 : 1) : 0; if (cut) { this.shot = shot; this.t = 0; this.side = wrap(cam.az - Math.atan2(-f[0], -f[2])) < 0 ? -1 : 1; } const hd = Math.atan2(-f[0], -f[2]); let az = w.az, el = w.el, dist = 12, focus = null, turn = 0.4, slow = 2.2, rate = 1;
    if (shot === 'stalk' || shot === 'climb') { const q = (h.target?.p ?? (h.on ? h.raft.p : null)), dx = q ? q[0] - p[0] : f[0], dz = q ? q[2] - p[2] : f[2]; if (hyp(dx, dz) > 5 || cut && was !== 'stalk') az = Math.atan2(-dx, -dz); const up = Math.atan2(-0.5 - p[1], Math.max(hyp(dx, dz), 3)); el = -clamp(up - 0.20, 0.25, shot === 'climb' ? 1.12 : 0.95); dist = shot === 'climb' ? 9.5 : 11.5; turn = 0.35; slow = 1.6; }     // from below and behind, so the seal she wants hangs over her nose
    else if (shot === 'strike') { // just above the waves, beside the place
      dist = 10.5; if (cut) { const e = this.eta, s = h.target, v = s?.v ?? st.v; this.F = sim.mode !== 'leap' && s && h.state === 'attack' ? [s.p[0] + v[0] * e, 1.3, s.p[2] + v[2] * e] : [p[0] + st.v[0] * e, 1.3, p[2] + st.v[2] * e]; az = this.stand(this.F, dist * K); }
      if (ph === 'air' || p[1] > -2) { const k = Math.min(1, dt * 5); this.F[0] += (p[0] - this.F[0]) * k; this.F[2] += (p[2] - this.F[2]) * k; this.F[1] += (clamp(p[1] * 0.75 + 0.8, 0.9, 5) - this.F[1]) * k; } focus = this.F; const x = this.F[0] + Math.sin(w.az) * dist * K, z = this.F[2] + Math.cos(w.az) * dist * K, y = Math.max(Math.abs(x) < A && Math.abs(z) < A ? sim.sl.height(x, z, 24) : 0, sim.sl.height(this.F[0], this.F[2], 24) - 1) + 1.5; el = Math.asin(clamp((y - this.F[1]) / (dist * K), -0.1, 0.6)); turn = 0; slow = 5;
      if (ph === 'air' || ph === 'rush' && this.eta < 0.5) rate = clamp(0.30 * Math.sqrt(9.81 / sim.g), 0.2, 1); }
    else if (shot === 'under') { az = hd + this.side * 1.35; el = 0.04; dist = 7.4; turn = 0.9; }
    else if (shot === 'chase') { el = 0.5; dist = 17; }
    else if (shot === 'trail') { az = hd + this.side * 0.6; dist = 12.5; el = this.under(p, dist * K, 1.2, -0.12, 0.42); turn = 0.55; slow = 1.8; }
    else if (shot === 'bait') { const b = h.bait?.p ?? p, dx = b[0] - p[0], dz = b[2] - p[2], d = hyp(dx, dz); focus = this.F = [0, 1, 2].map(i => p[i] * 0.55 + b[i] * 0.45); if (d > 1.5) { const a = Math.atan2(-dx, -dz); az = a + (wrap(cam.az - a) < 0 ? -1 : 1) * 1.3; } dist = clamp(d * 0.95 + 6.5, 8, 15); el = this.under(focus, dist * K, 1.1, -0.35, 0.3); turn = 0.5; slow = 1.8; }
    else if (shot === 'splash') { focus = [P.x, 0, P.z]; dist = Math.min(cam.want.dist / K, 26); el = Math.max(0.34, Math.min(w.el, 0.8)); slow = 3; }
    else if (shot === 'cloud') { focus = [P.x, sim.sl.height(P.x, P.z, 24) - 1.5, P.z]; dist = 8.5; el = this.under(focus, dist * K, 2.5, -0.5, 0.1); }
    cam.focus = focus; cam.slow = fly ? 0.95 : slow; this.rate = rate; w.dist = dist * K; w.el = fly && cam.dist > 90 ? Math.max(el, -0.1) : el; if (cut && !fly && !(SMOOTH[shot] && SMOOTH[was]) && !(shot === 'climb' && was === 'stalk')) cam.cut({ az, el, dist: dist * K }); else if (turn) this.swing(az, turn, dt * Math.min(3, Math.max(1, sim.rate)));
  }
}
