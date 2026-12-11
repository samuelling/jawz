// The head as a linkage in the sagittal plane (x forward, y up, body lengths).
//
// Braincase: lifts about the occiput. Hyomandibula: swings from the otic capsule and carries the jaw joint.
// Lower jaw: turns about the jaw joint. Upper jaw: also hangs from the jaw joint, and its front end is tied to
// the braincase by one midline ligament under the nasal capsules, which is what stops the protrusion.
// Order of events from Tricas & McCosker 1984; the split of time between them is a guess.
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rad = d => d * Math.PI / 180;
export const PHASES = ['Snout lifts', 'Lower jaw drops', 'Upper jaw swings out', 'Lower jaw closes', 'Snout drops'];

export function makeJaws(meta, P) {
  const J0 = meta.joint, H0 = meta.hyoTop, E = meta.ligSkull, S0 = meta.ligJaw, O = meta.occiput;
  const L0 = Math.hypot(E[0] - S0[0], E[1] - S0[1]);
  const rot = (p, c, a) => { const dx = p[0] - c[0], dy = p[1] - c[1], cs = Math.cos(a), sn = Math.sin(a); return [c[0] + cs * dx - sn * dy, c[1] + sn * dx + cs * dy]; };
  const about = (a, from, to) => { const cs = Math.cos(a), sn = Math.sin(a); return [cs, sn, to[0] - (cs * from[0] - sn * from[1]), to[1] - (sn * from[0] + cs * from[1])]; };
  const out = { L: [1, 0, 0, 0], U: [1, 0, 0, 0], H: [1, 0, 0, 0], hyo: [1, 0, 0, 0], hyd: [1, 0, 0, 0], ang: [0, 0, 0], gape: 0, lift: 0, protrude: 0, strain: 0, phase: -1 };
  // u runs 0 to 1 through one bite; rest is the slightly open cruising mouth
  out.set = u => {
    const lift = rad(P.snoutLift) * (ss(0.0, 0.30, u) - ss(0.76, 1.0, u));
    const drop = rad(2.5) + rad(P.gapeMax) * (ss(0.05, 0.40, u) - ss(0.52, 0.80, u));
    const pro = ss(0.32, 0.58, u) - ss(0.80, 1.0, u);
    // swing the suspension forward and tip the upper jaw, as far as the ligament allows
    const Lmax = L0 * P.ligSlack, at = k => { const J = rot(J0, H0, rad(18) * k), S = rot(S0, J0, -rad(16) * k); return [J, [S[0] + J[0] - J0[0], S[1] + J[1] - J0[1]]]; };
    let k = pro; { const [, S] = at(k); if (Math.hypot(S[0] - E[0], S[1] - E[1]) > Lmax) { let lo = 0, hi = k; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, [, Sm] = at(m); if (Math.hypot(Sm[0] - E[0], Sm[1] - E[1]) > Lmax) hi = m; else lo = m; } k = lo; } }
    const [J, S] = at(k), ap = rad(16) * k;
    out.L = about(-drop, J0, J); out.U = about(-ap, J0, J); out.hyo = about(rad(18) * k, H0, H0);
    out.hyd = about(-0.55 * drop, J0, [J[0], J[1] - 0.006 * Math.sin(drop) / Math.sin(rad(40))]);
    out.H = about(lift, O, O); out.ang = [-drop, -ap, lift];
    out.gape = (drop + ap) * 180 / Math.PI; out.lift = lift * 180 / Math.PI; out.protrude = Math.hypot(S[0] - S0[0], S[1] - S0[1]);
    out.strain = Math.hypot(S[0] - E[0], S[1] - E[1]) / L0; out.limited = k < pro - 1e-4;
    out.phase = u <= 0 || u >= 1 ? -1 : u < 0.18 ? 0 : u < 0.36 ? 1 : u < 0.58 ? 2 : u < 0.80 ? 3 : 4;
    return out;
  };
  return out.set(0);
}
