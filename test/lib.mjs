import { Body, JOINTS } from '../src/body.js'; import { Nerve } from '../src/nerve.js'; import { defaults } from '../src/params.js';
export const make = (o = {}) => { const P = { ...defaults(), ...o }, b = new Body(P), n = new Nerve(b, P); return { P, b, n }; };
export const DT = 1 / 720;
// keep the animal level and at one depth, to study propulsion alone
export const level = b => { b.V[1] = 0; b.W[0] = b.W[2] = 0; const y = Math.atan2(2 * (b.q[3] * b.q[1] + b.q[0] * b.q[2]), 1 - 2 * (b.q[1] ** 2 + b.q[0] ** 2)); b.q[0] = b.q[2] = 0; b.q[1] = Math.sin(y / 2); b.q[3] = Math.cos(y / 2); };
// swim straight at a given effort, then measure over whole beats
export function cruise(o, effort, T = 30, meas = 8, flat = false, DT_ = DT) { const DT = DT_;
  const { P, b, n } = make(o); b.reset(0, -20, 0, o.U0 ?? 1.2); n.effort = effort; n.burstOn = !!o.burst; n.want = [1, 0, 0]; const N = Math.round(T / DT), N1 = Math.round((T - meas) / DT); let x0, t0, pw = 0, th = 0, dr = 0, c = 0; const S = 33, out = { p: new Float64Array(S * 3), t: new Float64Array(S * 3), v: new Float64Array(S * 3) }, C = Array.from({ length: S }, () => [0, 0, 0]); let ph0, drv = 0, yaw = [9, -9], us = 0;
  for (let i = 0; i < N; i++) {
    const st = n.step(DT); b.step(DT); if (flat) level(b); if (!isFinite(b.r[0])) return { bad: i * DT };
    if (i === N1) { x0 = [...st.p]; t0 = i * DT; ph0 = n.phase; }
    if (i >= N1 && i % 4 === 0) { c++; pw += b.pw; th += b.thrust; dr += b.drag; drv += n.drive; us += st.U; b.spine(S, out); const fx = st.f[0], fz = st.f[2], h = Math.hypot(fx, fz); /* lateral about the mean path (x axis) */ for (let k = 0; k < S; k++) { const y = out.p[k * 3 + 2] - st.p[2]; C[k][0] += y * Math.sin(n.phase); C[k][1] += y * Math.cos(n.phase); C[k][2] += y; } }
  }
  const st = b.state(), T1 = N * DT - t0, U = Math.hypot(st.p[0] - x0[0], st.p[1] - x0[1], st.p[2] - x0[2]) / T1, f = (n.phase - ph0) / (2 * Math.PI) / T1, A = C.map(q => 2 * Math.hypot(q[0] / c, q[1] / c) / P.TL), ph = C.map(q => Math.atan2(q[1], q[0])); let un = [ph[0]]; for (let k = 1; k < S; k++) { let d = ph[k] - ph[k - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; un.push(un[k - 1] + d); }
  const lam = 2 * Math.PI * (0.94 - 0.5) / Math.abs(un[30] - un[16]);
  return { U, f, stride: U / f / P.TL, amp: A, tail: A[32], root: A[27], nose: A[0], mid: A[12], lam, power: pw / c, thrust: th / c, drag: dr / c, drive: drv / c, y: st.p[1], pitch: Math.asin(st.f[1]) * 57.3, roll: n.roll * 57.3, mass: b.mass, St: f * 2 * A[32] * P.TL / U, eta: (dr / c) * U / Math.max(pw / c, 1e-6), pec: b.pec.map(v => (v * 57.3).toFixed(1)).join('/') };
}
export const show = r => r.bad !== undefined ? `BLEW UP at ${r.bad.toFixed(2)} s` : `U ${r.U.toFixed(2)} m/s  f ${r.f.toFixed(2)} Hz  stride ${r.stride.toFixed(2)} L  tail ${(200 * r.tail).toFixed(1)}% L p-p  root ${(200 * r.root).toFixed(1)}  mid ${(200 * r.mid).toFixed(1)}  nose ${(200 * r.nose).toFixed(1)}  wave ${r.lam.toFixed(2)} L  St ${r.St.toFixed(2)}  T ${r.thrust.toFixed(0)} D ${r.drag.toFixed(0)} N  P ${r.power.toFixed(0)} W (${(r.power / r.mass).toFixed(2)} W/kg)  eta ${r.eta.toFixed(2)}  drive ${r.drive.toFixed(3)}  depth ${(-r.y).toFixed(1)}  pitch ${r.pitch.toFixed(1)}  pec ${r.pec}`;
