// The body wave from muscle: an elastic column in water, bent by the red muscle through its tendons.
//
// Small-amplitude beam with Lighthill's reactive water loading, solved for the steady response at the
// tailbeat frequency:
//   -w^2 m H + (iw + U d/dx)[ ma (iw H + U H') ] + (EI* H'' - M)'' = 0,   free at both ends
// m: body mass per length. ma: added water mass per length, from the depth of body plus fins.
// EI*: bending stiffness with internal loss. M: bending moment from the muscle-tendon units, which act between
// the muscle (forward, deep) and where its tendons insert near the tail.
// Everything in SI for a shark of length TL. Returns the complex shape H(x) and what follows from it.

const C = (re = 0, im = 0) => ({ re, im });

// Solve A x = b for complex dense A (n x n, row-major re/im arrays), partial pivoting.
function csolve(Ar, Ai, br, bi, n) {
  for (let k = 0; k < n; k++) {
    let p = k, best = 0;
    for (let i = k; i < n; i++) { const v = Ar[i * n + k] ** 2 + Ai[i * n + k] ** 2; if (v > best) { best = v; p = i; } }
    if (p !== k) { for (let j = 0; j < n; j++) { let t = Ar[k * n + j]; Ar[k * n + j] = Ar[p * n + j]; Ar[p * n + j] = t; t = Ai[k * n + j]; Ai[k * n + j] = Ai[p * n + j]; Ai[p * n + j] = t; }
      let t = br[k]; br[k] = br[p]; br[p] = t; t = bi[k]; bi[k] = bi[p]; bi[p] = t; }
    const pr = Ar[k * n + k], pi = Ai[k * n + k], d = pr * pr + pi * pi;
    for (let i = k + 1; i < n; i++) {
      const ar = Ar[i * n + k], ai = Ai[i * n + k]; if (ar === 0 && ai === 0) continue;
      const fr = (ar * pr + ai * pi) / d, fi = (ai * pr - ar * pi) / d;
      for (let j = k; j < n; j++) { const xr = Ar[k * n + j], xi = Ai[k * n + j]; Ar[i * n + j] -= fr * xr - fi * xi; Ai[i * n + j] -= fr * xi + fi * xr; }
      br[i] -= fr * br[k] - fi * bi[k]; bi[i] -= fr * bi[k] + fi * br[k];
    }
  }
  const xr = new Float64Array(n), xi = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sr = br[i], si = bi[i];
    for (let j = i + 1; j < n; j++) { sr -= Ar[i * n + j] * xr[j] - Ai[i * n + j] * xi[j]; si -= Ar[i * n + j] * xi[j] + Ai[i * n + j] * xr[j]; }
    const pr = Ar[i * n + i], pi = Ai[i * n + i], d = pr * pr + pi * pi; xr[i] = (sr * pr + si * pi) / d; xi[i] = (si * pr - sr * pi) / d;
  }
  return [xr, xi];
}

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// opt: { TL, f, U, E (Pa), loss, M0 (N m), muscleAt, insertAt, actWave (body lengths per cycle of activation; Infinity = all at once), rho, rhoBody }
export function solveColumn(profile, opt) {
  const FIN = 0.86, n = profile.s.length, L = opt.TL, dx = L / (n - 1), w = 2 * Math.PI * opt.f, U = opt.U, rho = opt.rho || 1025;
  const m = new Float64Array(n), ma = new Float64Array(n), EI = new Float64Array(n), Mr = new Float64Array(n), Mi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = profile.halfWidth[i] * L, hd = 0.5 * Math.max(profile.bodyDepth[i], 0.004) * L, D = profile.solidDepth[i] * L, s = profile.s[i];
    m[i] = (opt.rhoBody || 1040) * Math.PI * a * hd * 0.95;
    ma[i] = rho * Math.PI * (D / 2) ** 2 * ss(0.0, 0.02, s) * ss(FIN + 0.02, FIN - 0.02, s);   // slender-body water load, body only
    EI[i] = opt.E * (Math.PI / 4) * hd * a ** 3;
    const env = ss(opt.muscleAt - 0.06, opt.muscleAt + 0.06, s) * ss(opt.insertAt + 0.04, opt.insertAt - 0.04, s);
    const ph = isFinite(opt.actWave) ? -2 * Math.PI * (s - opt.muscleAt) / opt.actWave : 0;
    Mr[i] = opt.M0 * env * Math.cos(ph); Mi[i] = opt.M0 * env * Math.sin(ph);
  }
  // the tail fin is a stiff plate on a keeled stalk: it does not bend more easily than the stalk that carries it
  { const ip = Math.round(0.84 * (n - 1)); for (let i = ip; i < n; i++) EI[i] = Math.max(EI[i], EI[ip] * (opt.finStiff || 1)); }
  { let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, EI[i]); for (let i = 0; i < n; i++) EI[i] = Math.max(EI[i], 1e-5 * mx); }   // the snout tip is not a hinge either
  // The tail fin is a wing, not a slender body: its water load is lift on a foil (the same foil the swimming core
  // uses) plus the small added mass of a plate moving broadside.
  const span = opt.tailSpan * L, S = span * span / opt.tailAR, chord = S / span, iF = Math.round(0.93 * (n - 1));
  const Veff = Math.sqrt(U * U + 0.5 * (w * (opt.foilHeave || 0)) ** 2);          // the foil also moves sideways about as fast as the shark swims
  const cF = 0.5 * rho * Math.max(Veff, 0.05) * S * (2 * Math.PI * opt.tailAR / (opt.tailAR + 2)) * 0.7;      // N per (m/s) of flow through the foil
  { const mfin = rho * Math.PI * (chord / 2) ** 2 * span, len = (1 - FIN) * L; for (let i = 0; i < n; i++) ma[i] += (mfin / len) * ss(FIN - 0.02, FIN + 0.02, profile.s[i]) * ss(1.0, 0.975, profile.s[i]); }
  // difference operators (second order, one-sided at the ends)
  const D1 = new Float64Array(n * n), D2 = new Float64Array(n * n);
  for (let i = 1; i < n - 1; i++) { D1[i * n + i - 1] = -0.5 / dx; D1[i * n + i + 1] = 0.5 / dx; D2[i * n + i - 1] = 1 / dx ** 2; D2[i * n + i] = -2 / dx ** 2; D2[i * n + i + 1] = 1 / dx ** 2; }
  D1[0] = -1.5 / dx; D1[1] = 2 / dx; D1[2] = -0.5 / dx; D1[(n - 1) * n + n - 1] = 1.5 / dx; D1[(n - 1) * n + n - 2] = -2 / dx; D1[(n - 1) * n + n - 3] = 0.5 / dx;
  D2[0] = 2 / dx ** 2; D2[1] = -5 / dx ** 2; D2[2] = 4 / dx ** 2; D2[3] = -1 / dx ** 2;
  { const r = (n - 1) * n; D2[r + n - 1] = 2 / dx ** 2; D2[r + n - 2] = -5 / dx ** 2; D2[r + n - 3] = 4 / dx ** 2; D2[r + n - 4] = -1 / dx ** 2; }
  const mul = (A, B) => { const R = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const a = A[i * n + k]; if (a === 0) continue; for (let j = 0; j < n; j++) R[i * n + j] += a * B[k * n + j]; } return R; };
  const scaleRows = (A, v) => { const R = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) R[i * n + j] = A[i * n + j] * v[i]; return R; };
  const K = scaleRows(D2, EI);                                      // EI H''  (real part; loss adds i*loss*K)
  const D2K = mul(D2, K), D1K = mul(D1, K);
  const maD1 = scaleRows(D1, ma), D1ma = mul(D1, (() => { const R = new Float64Array(n * n); for (let i = 0; i < n; i++) R[i * n + i] = ma[i]; return R; })()), D1maD1 = mul(D1, maD1);
  const Ar = new Float64Array(n * n), Ai = new Float64Array(n * n), br = new Float64Array(n), bi = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const o = i * n + j, I = i === j ? 1 : 0;
    // (iw + U D)(ma (iw + U D)) = -w^2 ma + iwU (ma D + D ma) + U^2 D ma D
    Ar[o] = -w * w * (m[i] + ma[i]) * I + U * U * D1maD1[o] + D2K[o];
    Ai[o] = w * U * (maD1[o] + D1ma[o]) + opt.loss * D2K[o];
  }
  // foil: a force -cF (h_t + U h_x) at the fin's centre of pressure, spread over three stations
  for (const [k, wt] of [[iF - 1, 0.25], [iF, 0.5], [iF + 1, 0.25]]) { Ai[k * n + iF] += wt * cF * w / dx; for (let j = 0; j < n; j++) Ar[k * n + j] += wt * cF * U * D1[iF * n + j] / dx; }
  for (let i = 0; i < n; i++) { let sr = 0, si = 0; for (let j = 0; j < n; j++) { sr += D2[i * n + j] * Mr[j]; si += D2[i * n + j] * Mi[j]; } br[i] = sr; bi[i] = si; }
  // free ends: no bending moment, no shear
  const setRow = (row, src, srcRow, rr, ri) => { for (let j = 0; j < n; j++) { Ar[row * n + j] = src[srcRow * n + j]; Ai[row * n + j] = opt.loss * src[srcRow * n + j]; } br[row] = rr; bi[row] = ri; };
  const dM = k => { let sr = 0, si = 0; for (let j = 0; j < n; j++) { sr += D1[k * n + j] * Mr[j]; si += D1[k * n + j] * Mi[j]; } return [sr, si]; };
  setRow(0, K, 0, Mr[0], Mi[0]); setRow(1, D1K, 0, ...dM(0)); setRow(n - 1, K, n - 1, Mr[n - 1], Mi[n - 1]); setRow(n - 2, D1K, n - 1, ...dM(n - 1));
  // scale rows so the pivoting compares like with like
  for (let i = 0; i < n; i++) { let mx = 0; for (let j = 0; j < n; j++) mx = Math.max(mx, Math.abs(Ar[i * n + j]), Math.abs(Ai[i * n + j])); if (mx > 0) { for (let j = 0; j < n; j++) { Ar[i * n + j] /= mx; Ai[i * n + j] /= mx; } br[i] /= mx; bi[i] /= mx; } }
  const [Hr, Hi] = csolve(Ar, Ai, br, bi, n);
  // what follows from the shape
  const amp = new Float64Array(n), ph = new Float64Array(n);
  for (let i = 0; i < n; i++) { amp[i] = Math.hypot(Hr[i], Hi[i]); ph[i] = Math.atan2(Hi[i], Hr[i]); }
  for (let i = 1; i < n; i++) { while (ph[i] - ph[i - 1] > Math.PI) ph[i] -= 2 * Math.PI; while (ph[i] - ph[i - 1] < -Math.PI) ph[i] += 2 * Math.PI; }
  const at = s => Math.min(n - 1, Math.max(0, Math.round(s * (n - 1))));
  const i0 = at(0.50), i1 = at(0.95), lag = ph[i0] - ph[i1];           // positive when the wave runs toward the tail
  const wavelength = lag !== 0 ? 2 * Math.PI * (profile.s[i1] - profile.s[i0]) / lag : Infinity;
  // mean muscle power: moment times rate of curvature
  let power = 0; for (let i = 1; i < n - 1; i++) { const kr = (Hr[i - 1] - 2 * Hr[i] + Hr[i + 1]) / dx ** 2, ki = (Hi[i - 1] - 2 * Hi[i] + Hi[i + 1]) / dx ** 2; power += 0.5 * w * (Mr[i] * ki - Mi[i] * kr) * dx; }
  // thrust: the forward part of the foil's lift, plus the slender-body term where the body ends
  const d1 = (v, k) => { let t = 0; for (let j = 0; j < n; j++) t += D1[k * n + j] * v[j]; return t; };
  const sr = d1(Hr, iF), si = d1(Hi, iF), wr = -w * Hi[iF] + U * sr, wi = w * Hr[iF] + U * si;
  const thrustFoil = -0.5 * cF * (wr * sr + wi * si);
  const ib = at(FIN - 0.03), br_ = d1(Hr, ib), bi_ = d1(Hi, ib), thrustBody = 0.25 * ma[ib] * ((w * amp[ib]) ** 2 - U * U * (br_ * br_ + bi_ * bi_));
  const thrust = thrustFoil + thrustBody, pitch = Math.hypot(sr, si), heave = amp[iF] / L;
  const pitchLag = Math.atan2(si, sr) - Math.atan2(Hi[iF], Hr[iF]);
  return { Hr, Hi, amp, ph, tail: amp[n - 1] / L, nose: amp[0] / L, mid: amp[at(0.38)] / L, minAmp: Math.min(...amp) / L, wavelength, power: Math.abs(power), thrust, thrustFoil, thrustBody, pitch, heave, pitchLag };
}

// Fit two things to the swimming data and report the rest as predictions.
//   muscle moment    <- the measured tail-tip amplitude (the model is linear, so this is a scale)
//   tendon insertion <- the measured body wavelength
// Stiffness and internal loss are guesses. Thrust, muscle power and the amplitude ahead of the tail are outputs.
export function fitColumn(profile, o) {
  const base = { loss: 0.2, muscleAt: 0.45, actWave: Infinity, finStiff: 1, ...o, M0: 1, foilHeave: 0.77 * o.tailAmp * o.TL };
  const run = ins => { const r = solveColumn(profile, { ...base, insertAt: ins }), k = o.tailAmp / r.tail; return { r, k, wl: r.wavelength > 0 && isFinite(r.wavelength) ? r.wavelength : 99 }; };
  let lo = 0.70, hi = 0.89, a = run(lo), b = run(hi), best = a, matched = (a.wl - o.wavelength) * (b.wl - o.wavelength) < 0;
  if (matched) for (let i = 0; i < 14; i++) { const mid = 0.5 * (lo + hi), m = run(mid); if ((m.wl - o.wavelength) * (a.wl - o.wavelength) > 0) { lo = mid; a = m; } else hi = mid; best = m; }
  else { best = Math.abs(a.wl - o.wavelength) < Math.abs(b.wl - o.wavelength) ? a : b; lo = hi = best === a ? lo : hi; }
  const { r, k } = best, n = profile.s.length;
  // rotate so the tail tip crosses zero going positive at phase 0, as the prescribed wave does
  const pt = Math.atan2(r.Hi[n - 1], r.Hr[n - 1]) + Math.PI / 2, c = Math.cos(-pt), s = Math.sin(-pt), q = k / o.TL;
  const Hr = Array.from(r.Hr, (v, i) => q * (v * c - r.Hi[i] * s)), Hi = Array.from(r.Hr, (v, i) => q * (v * s + r.Hi[i] * c));
  return { matched, insertAt: 0.5 * (lo + hi), M0: k, thrust: r.thrust * k * k, power: r.power * k * k, wavelength: r.wavelength, nose: r.nose * k, mid: r.mid * k, tail: r.tail * k,
    pitch: r.pitch * k, pitchLag: r.pitchLag, amp: Array.from(r.amp, v => v * q), Hr, Hi };
}

// The same body at another speed and tailbeat: anatomy (insertion) fixed, muscle moment rescaled to the tail amplitude.
export function runColumn(profile, o, insertAt) {
  const r = solveColumn(profile, { loss: 0.2, muscleAt: 0.45, actWave: Infinity, finStiff: 1, ...o, M0: 1, insertAt, foilHeave: 0.77 * o.tailAmp * o.TL }), k = o.tailAmp / r.tail, n = profile.s.length;
  const pt = Math.atan2(r.Hi[n - 1], r.Hr[n - 1]) + Math.PI / 2, c = Math.cos(-pt), s = Math.sin(-pt), q = k / o.TL;
  return { M0: k, thrust: r.thrust * k * k, power: r.power * k * k, Hr: Array.from(r.Hr, (v, i) => q * (v * c - r.Hi[i] * s)), Hi: Array.from(r.Hr, (v, i) => q * (v * s + r.Hi[i] * c)) };
}
