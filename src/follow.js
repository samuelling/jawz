// The camera that keeps her company. It swims alongside, keeps whatever she is after in the picture, and stays under the waves
// unless there is something to see above them. Drag and it leaves the angle to you for a while.
import { A } from './sim.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;

export class Follow {
  constructor(sim, cam) { Object.assign(this, { sim, cam, on: false, hold: 0, mul: 1, side: 1, F: null, w: 0, up: 0, auto: 4, size: null, pace: 0.9 }); }
  start(o = {}) { this.on = true; this.hold = 0; this.F = null; this.mul = 1; this.w = 0; this.pace = 0.9; Object.assign(this, o); }
  stop() { if (!this.on) return; this.on = false; this.cam.focus = null; this.cam.slow = 0; this.cam.hers = 0; }
  // the person took hold of the view
  hand() { if (!this.on) return; this.hold = 9; this.mul = clamp(this.cam.want.dist / this.auto, 0.12, 90); }
  // what else belongs in the picture, and how much it matters
  other() {
    const S = this.sim, m = S.pet, T = m?.toys; if (!T) return this.leapt > 0 ? { p: S.st.p, w: 0, air: true } : null;          // without a pet there is only her, and the air when she is in it
    const leap = m.pn === 'rise' || this.leapt > 0; if (leap && (T.line || m.st === 'ball')) { const q = T.line ? T.line.goal : T.ball?.p; if (q && (q[1] > 0.12 || S.sp.p[1] > 0.05)) return { p: [q[0], Math.max(0.1, q[1] * 0.7), q[2]], w: 0.5, air: true }; } if (T.line && !(T.line.gone > 1)) return { p: T.line.p, w: 0.5, air: T.line.p[1] > 0.12 }; if (m.st === 'eat' && m.o) return { p: m.o.p, w: 0.42 }; const f = T.fish.at(-1); if (f && f.t < 4 && !f.held) return { p: [f.p[0], Math.min(f.p[1], -0.3), f.p[2]], w: 0.4 };
    if (m.st === 'ball' && T.ball) return { p: T.ball.p, w: 0.40, air: m.pn === 'rise' && T.ball.p[1] > 0.6 }; if (m.st === 'kelp' && T.kelp) return { p: [T.kelp.at[0], S.st.p[1] * 0.8, T.kelp.at[1]], w: 0.28, wide: 0.5 * T.kelp.k }; if ((m.st === 'come' || m.st === 'push') && T.bell) return { p: T.bell.p, w: 0.45 }; if (m.st === 'school' && m.school) return { p: m.school, w: 0.35, wide: 2 }; return null;
  }
  step(dt) {
    if (!this.on) return; const { sim: S, cam } = this, st = S.st, p = st.p, f = st.f, TL = this.size ?? S.P.TL, w = cam.want, K = cam.aspect < 1 ? 1.35 : 1, o = this.other(), slow = this.fly > 0 ? this.pace : 3; if (this.fly > 0) this.fly -= dt;
    this.leapt = S.sp.p[1] > 0.08 ? 1.3 : Math.max(0, (this.leapt || 0) - dt); const sep = o ? hyp(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) : 0, far = sep > 14, ww = o && !far ? o.w * clamp((this.mul - 0.4) / 0.4, 0, 1) : 0;          // up close, only she matters
    this.w += (ww - this.w) * Math.min(1, dt * 1.6); if (o && !far) this.op = this.op ? this.op.map((v, i) => v + (o.p[i] - v) * Math.min(1, dt * 5)) : [...o.p]; else if (this.w < 0.02) this.op = null;
    const g = [0, 1, 2].map(i => p[i] + ((this.op?.[i] ?? p[i]) - p[i]) * this.w); this.F = this.F ? this.F.map((v, i) => v + (g[i] - v) * Math.min(1, dt * 9)) : g; const air = o?.air ? 1 : 0; this.up += (air - this.up) * Math.min(1, dt * 2.2);
    const on = this.w > 0.05 ? 1 : 0, dy = o ? Math.abs(o.p[1] - p[1]) * on : 0, need = Math.max((sep * on + 1.3 * TL + (o?.wide ?? 0)) / 1.32 * K, (dy + 0.8 * TL) / 0.56), auto = clamp(Math.max(1.62 * TL * K, far ? 0 : need), 1.6, 20); this.auto += (auto - this.auto) * Math.min(1, dt * (auto > this.auto ? 1.6 : 0.7)); if (this.hold > 0) this.hold -= dt; const dist = clamp(this.auto * this.mul, 0.26 * S.P.TL, 480); w.dist = dist; cam.slow = slow; cam.hers = clamp(1 - this.w * 4, 0, 1);
    if (dist > 45) { cam.focus = null; return; } cam.focus = this.F; if (this.hold > 0) return;
    // side on to the line between them, or else a little ahead of her, so that she comes toward you
    let az = w.az; const hd = Math.atan2(f[0], f[2]), face = this.mul < 0.6; if (o && sep > 0.8 * TL && !far && !face) { const a = Math.atan2(o.p[0] - p[0], o.p[2] - p[2]); az = a + (wrap(cam.az - a) < 0 ? -1 : 1) * 1.35; } else { const d = wrap(cam.az - hd); this.side = Math.abs(d) < 2.6 && Math.abs(d) > 0.2 ? Math.sign(d) : this.side; az = hd + this.side * 1.02; } const rate = face ? 1.05 : o ? 0.75 : 0.42; w.az += clamp(wrap(az - w.az), -rate * dt, rate * dt);
    const D = dist, x = this.F[0] + Math.sin(w.az) * D, z = this.F[2] + Math.cos(w.az) * D, in_ = Math.max(Math.abs(x), Math.abs(z)) < A, y0 = S.sl.height(clamp(this.F[0], -A, A), clamp(this.F[2], -A, A), 24), y = in_ ? Math.min(y0, S.sl.height(x, z, 24)) : y0, low = Math.asin(clamp((y - 0.45 - this.F[1]) / D, -1, 1)), above = Math.asin(clamp((Math.max(y0, in_ ? S.sl.height(x, z, 24) : y0) + 0.55 + 0.12 * D - this.F[1]) / D, -0.2, 0.6)), over = S.rock ? clamp((9 - S.rock.d(p[0], Math.max(p[1], -30), p[2])) / 6, 0, 1) : 0, el = this.up > 0.4 ? above : Math.min(low, -0.03 + 0.10 * Math.min(1, -p[1] / 9) + 0.17 * over); w.el += (el - w.el) * Math.min(1, dt * (this.up > 0.4 ? 3.2 : 1.5));          // with the reef under her she is seen from a little above, so that it shows
  }
}
