// The head as a linkage in the sagittal plane (x forward, y up, body lengths).
//
// Braincase: lifts about the occiput. Hyomandibula: swings from the otic capsule and carries the jaw joint.
// Lower jaw: turns about the jaw joint. Upper jaw: also hangs from the jaw joint, and its front end is tied to
// the braincase by one midline ligament under the nasal capsules, which is what stops the protrusion.
// Order and timing of events from Tricas & McCosker 1984 (text and Fig. 6): eleven bites by one 3.5 m shark.
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rad = d => d * Math.PI / 180;
export const PHASES = ['Snout lifts, lower jaw drops', 'Full gape', 'Upper jaw swings out, lower jaw rises', 'Lower jaw closes', 'Jaws shut, snout still raised', 'Snout drops, upper jaw retracts'];
// Mean begin and end of each movement, seconds from the start of a 0.985 s bite. The text gives the durations
// (lower jaw drop 0.140, upper jaw 0.083, snout drop 0.405, first four movements 0.443); begin times are read off Fig. 6, to about 0.01 s.
export const FILM = { TL: 3.5, total: 0.985, lift: [0.02, 0.19], drop: [0.02, 0.16], protrude: [0.225, 0.308], elevate: [0.225, 0.443], snoutDrop: [0.58, 0.985] };
const U = k => FILM[k].map(t => t / FILM.total);
export const BITE_U = { lift: U('lift'), drop: U('drop'), protrude: U('protrude'), elevate: U('elevate'), snoutDrop: U('snoutDrop') };

// Jaw-closing muscle. Its volume is read off the sculpt; fibre length sets how that volume trades force for speed
// (cross-section = volume / fibre length). Fibre length is fitted to the published bite force of a 2.5 m shark.
export const BITE_REF = { TL: 2.5, back: 0.3 * 1000 * 9.81, big: { TL: 6.4, back: 1.8 * 1000 * 9.81 } };     // Wroe 2008, as reported
export function fibreLengthFit(meta, P) { const a = meta.adductor; return 2 * a.volume * P.muscleStress * 1000 * (a.armIn / a.armBack) * BITE_REF.TL ** 2 / BITE_REF.back; }
export function biteForce(meta, P, TL, lf) { const a = meta.adductor, F0 = 2 * (a.volume / lf) * P.muscleStress * 1000 * TL * TL; return { muscle: F0, front: F0 * a.armIn / a.armFront, back: F0 * a.armIn / a.armBack }; }

export function makeJaws(meta, P) {
  const J0 = meta.joint, H0 = meta.hyoTop, E = meta.ligSkull, S0 = meta.ligJaw, O = meta.occiput;
  const L0 = Math.hypot(E[0] - S0[0], E[1] - S0[1]);
  const rot = (p, c, a) => { const dx = p[0] - c[0], dy = p[1] - c[1], cs = Math.cos(a), sn = Math.sin(a); return [c[0] + cs * dx - sn * dy, c[1] + sn * dx + cs * dy]; };
  const about = (a, from, to) => { const cs = Math.cos(a), sn = Math.sin(a); return [cs, sn, to[0] - (cs * from[0] - sn * from[1]), to[1] - (sn * from[0] + cs * from[1])]; };
  const out = { L: [1, 0, 0, 0], U: [1, 0, 0, 0], H: [1, 0, 0, 0], hyo: [1, 0, 0, 0], hyd: [1, 0, 0, 0], ang: [0, 0, 0], gape: 0, lift: 0, protrude: 0, strain: 0, phase: -1, k: 1, grip: 0, prop: 0, up: 0.45, mid: [0, 0] };
  // the tips of the front teeth, above and below, with the mouth shut
  const TIPS = [[0.3530, -0.0310], [0.3488, -0.0222]], turn = (m, p) => [m[0] * p[0] - m[1] * p[1] + m[2], m[1] * p[0] + m[0] * p[1] + m[3]];
  // u runs 0 to 1 through one bite; rest is the slightly open cruising mouth
  // lower jaw: a flap in water, turned by an opener and the closing muscle
  const A = meta.adductor, REST = rad(6), lf = fibreLengthFit(meta, P);
  const dyn = { th: REST, om: 0, aO: 0, aC: 0, tOpen: null, tClose: null, t0: null, t1: null, force: 0 };
  const inertia = TL => (8.15e-5 + 2.1e-4) * TL ** 5, dragK = TL => 1.57e-4 * TL ** 5;
  const closer = (TL, om) => { const F0 = 2 * (A.volume / lf) * P.muscleStress * 1000 * TL * TL, v = -om * A.armIn * TL, vmax = P.fibreSpeed * lf * TL, x = v / vmax;
    return F0 * (x >= 0 ? Math.max(0, (1 - x) / (1 + 4 * x)) : Math.min(1.4, 1 - 1.6 * x)) * A.armIn * TL; };
  // one step of jaw dynamics; open and close are the commands to the two muscles (0 or 1), floor is the angle below which what is in her mouth does not let it close
  const stepJaw = (d, dt, TL, open, close, tOpenMax, floor = 0) => {
    d.aO += (open - d.aO) * dt / (open > d.aO ? 0.03 : 0.05); d.aC += (close - d.aC) * dt / (close > d.aC ? 0.03 : 0.05);
    const I = inertia(TL), top = REST + rad(P.gapeMax), lo = Math.max(REST * (1 - close), floor);
    let tq = tOpenMax * d.aO - closer(TL, d.om) * d.aC - dragK(TL) * d.om * Math.abs(d.om) - 0.02 * I * 900 * (d.th - REST) * (1 - Math.max(d.aO, d.aC));
    if (d.th > top) tq -= I * 4e5 * (d.th - top) + I * 900 * Math.max(d.om, 0);
    if (d.th < lo) { const kc = I * 4e5 * (lo - d.th); tq += kc - I * 900 * Math.min(d.om, 0); d.force = kc / (A.armBack * TL); } else d.force = 0;
    d.om += tq / I * dt; d.th += d.om * dt;
  };
  // opener strength: fitted so a 3.5 m shark reaches 90% of full gape in 0.14 s
  const openTime = (TL, tq) => { const d = { th: REST, om: 0, aO: 0, aC: 0 }; for (let t = 0; t < 1; t += 2.5e-4) { stepJaw(d, 2.5e-4, TL, 1, 0, tq); if (d.th >= REST + 0.9 * rad(P.gapeMax)) return t; } return 1; };
  const fitOpener = () => { let lo = 0.1, hi = 5e4; for (let i = 0; i < 40; i++) { const m = Math.sqrt(lo * hi); if (openTime(3.5, m) > 0.14) lo = m; else hi = m; } return Math.sqrt(lo * hi) / 3.5 ** 3; };
  let openK = fitOpener(), keyFit = '';
  out.closeTime = TL => { const d = { th: REST + rad(P.gapeMax), om: 0, aO: 0, aC: 0 }; for (let t = 0; t < 2; t += 2.5e-4) { stepJaw(d, 2.5e-4, TL, 0, 1, 0); if (d.th <= REST * 0.5) return t; } return 2; };
  out.openTime = TL => openTime(TL, openK * TL ** 3);
  out.fibre = () => fibreLengthFit(meta, P);
  out.dyn = dyn;
  // advance the jaw muscles by dt at bite fraction u. prop is what she has between her teeth: how far, in degrees, it keeps them apart. While
  // there is anything, the upper jaw stays out and the snout up, by a share of its full lift
  out.step = (u, dt, TL, prop = 0, up = 0.45) => {
    const prey = prop > 0; if (prey) out.up += (up - out.up) * Math.min(1, dt / 0.12); out.grip += ((prey ? 1 : 0) - out.grip) * Math.min(1, dt / (prey ? 0.05 : 0.16)); if (prey) out.prop += (prop - out.prop) * Math.min(1, dt / 0.06); else out.prop *= 1 - Math.min(1, dt / 0.16); const floor = out.prop > 0.05 ? rad(out.prop) - out.ang[1] : 0;
    const key = [P.gapeMax, P.muscleStress, P.fibreSpeed].join(); if (key !== keyFit) { keyFit = key; openK = fitOpener(); }
    const open = u > BITE_U.drop[0] && u < BITE_U.elevate[0] ? 1 : 0, close = u >= BITE_U.elevate[0] && u < 1 ? 1 : 0;
    if (open && dyn.t0 === null) { dyn.t0 = 0; dyn.tOpen = null; dyn.tClose = null; dyn.t1 = null; }
    if (!open && !close) { dyn.t0 = null; }
    const nsub = Math.max(1, Math.ceil(dt / 2.5e-4)), h = dt / nsub;
    for (let i = 0; i < nsub; i++) { stepJaw(dyn, h, TL, open, close, openK * TL ** 3, floor);
      if (dyn.t0 !== null) { dyn.t0 += h; if (dyn.tOpen === null && dyn.th >= REST + 0.9 * rad(P.gapeMax)) dyn.tOpen = dyn.t0;
        if (close) { if (dyn.t1 === null) dyn.t1 = 0; dyn.t1 += h; if (dyn.tClose === null && (dyn.th <= Math.max(REST * 0.5, floor) + 0.01)) dyn.tClose = dyn.t1; } } }
    return out.set(u, prey);
  };
  // With prey between the jaws the snout stays up as long as it did in the films, where every bite was on bait. With nothing there it comes
  // down while the lower jaw comes up, and they meet: that part is a guess
  const EMPTY = [0.32, 0.60].map(t => t / FILM.total);
  out.set = (u, prey = true) => {
    const B = prey ? BITE_U : { ...BITE_U, snoutDrop: EMPTY }, lift = Math.max(rad(P.snoutLift) * out.k * (ss(B.lift[0], B.lift[1], u) - ss(B.snoutDrop[0], B.snoutDrop[1], u)), out.grip * rad(P.snoutLift) * out.up);
    const drop = dyn.th;
    const pro = Math.max(ss(B.protrude[0], B.protrude[1], u) - ss(B.snoutDrop[0], B.snoutDrop[1], u), out.grip);       // retracts as the snout drops
    // swing the suspension forward and tip the upper jaw, as far as the ligament allows
    const Lmax = L0 * P.ligSlack, at = k => { const J = rot(J0, H0, rad(18) * k), S = rot(S0, J0, -rad(16) * k); return [J, [S[0] + J[0] - J0[0], S[1] + J[1] - J0[1]]]; };
    let k = pro; { const [, S] = at(k); if (Math.hypot(S[0] - E[0], S[1] - E[1]) > Lmax) { let lo = 0, hi = k; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, [, Sm] = at(m); if (Math.hypot(Sm[0] - E[0], Sm[1] - E[1]) > Lmax) hi = m; else lo = m; } k = lo; } }
    const [J, S] = at(k), ap = rad(16) * k;
    out.L = about(-drop, J0, J); out.U = about(-ap, J0, J); out.hyo = about(rad(18) * k, H0, H0);
    out.hyd = about(-0.55 * drop, J0, [J[0], J[1] - 0.006 * Math.sin(drop) / Math.sin(rad(40))]);
    out.H = about(lift, O, O); out.ang = [-drop, -ap, lift];
    out.gape = Math.max(0, drop - ap) * 180 / Math.PI; out.lift = lift * 180 / Math.PI; out.protrude = Math.hypot(S[0] - S0[0], S[1] - S0[1]);
    { const a = turn(out.H, turn(out.U, TIPS[0])), b = turn(out.H, turn(out.L, TIPS[1])); out.mid[0] = (a[0] + b[0]) / 2; out.mid[1] = (a[1] + b[1]) / 2; }      // halfway between them, wherever they are now
    out.strain = Math.hypot(S[0] - E[0], S[1] - E[1]) / L0; out.limited = k < pro - 1e-4;
    out.phase = u <= 0 || u >= 1 ? -1 : u < B.drop[1] ? 0 : u < B.elevate[0] ? 1 : u < B.protrude[1] ? 2 : u < B.elevate[1] ? 3 : u < B.snoutDrop[0] ? 4 : 5;
    return out;
  };
  return out.set(0);
}
