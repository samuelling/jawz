// Great white shark: reduced-order swimming core (interactive tier, v0.1)
// Kinematics are prescribed from shortfin mako data; speed, thrust, drag and
// power are emergent. Every parameter carries a provenance tag:
//   W = measured in white sharks   R = borrowed from a relative
//   M = modelling assumption       G = guess, no data found
export const RHO = 1025, G0 = 9.81, NU = 1.05e-6;

// Length-mass: log-log fit to the (TL, mass) pairs tabulated by Watanabe 2019,
// whose masses come from the Mollet & Cailliet 1996 allometry.
// Independent check: Tricas & McCosker 1984, 127 sharks, W(kg) = 3.8e-6 L(cm)^3.15.
export const massTricas = TL => 3.8e-6 * Math.pow(TL * 100, 3.15);
const LM = [[3.3, 323], [3.2, 294], [4.2, 671], [4.3, 721], [3.8, 496], [3.7, 457], [2.9, 218], [3.5, 386]];
export const LMFIT = (() => {
  let n = LM.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [l, m] of LM) { const x = Math.log(l), y = Math.log(m); sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return { a: Math.exp((sy - b * sx) / n), b };
})();
export const massFromTL = TL => LMFIT.a * Math.pow(TL, LMFIT.b);

export const PARAMS = [
  { k: 'TL', label: 'Total length', v: 4.0, min: 2.5, max: 6.0, step: 0.1, unit: 'm', src: 'W', note: 'Tagged sharks 2.9 to 4.3 m (Watanabe 2019). Mass follows the length-mass fit.' },
  { k: 'kDrag', label: 'Body drag coefficient k', v: 0.087, min: 0.04, max: 0.2, step: 0.001, unit: '', src: 'W', note: 'Drag = m k U^2 / L. Value used for white shark breach power (Johnston 2018).' },
  { k: 'fCruise', label: 'Cruise tailbeat', v: 0.36, min: 0.1, max: 1.2, step: 0.01, unit: 'Hz', src: 'W', note: 'Seven tagged sharks cruised at 0.27 to 0.47 Hz (Tokunaga 2026 preprint, from Watanabe 2019 tags).' },
  { k: 'fBreach', label: 'Breach tailbeat', v: 1.67, min: 0.8, max: 2.5, step: 0.01, unit: 'Hz', src: 'W', note: 'Dominant 0.83 to 1.67 Hz, peaks to 2.5 Hz (Semmens 2019).' },
  { k: 'tailPP', label: 'Tail excursion, peak to peak', v: 0.26, min: 0.05, max: 0.32, step: 0.002, unit: 'L', src: 'R', note: 'Mako tail-tip displacement is 12.94% L (Donley 2005); read as a half-amplitude, giving 26% L peak to peak, as in Tokunaga 2026 (preprint).' },
  { k: 'lambda', label: 'Body wavelength', v: 1.95, min: 1.2, max: 2.6, step: 0.05, unit: 'L', src: 'R', note: 'Mako: 1.8 to 2.1 L (Donley 2005).' },
  { k: 'env038', label: 'Amplitude at 0.38 L / tail', v: 0.103, min: 0.02, max: 0.4, step: 0.005, unit: '', src: 'R', note: 'Mako: 1.33% L at 0.38 L against 12.94% at the tail (Donley 2005).' },
  { k: 'tailAR', label: 'Caudal fin aspect ratio', v: 3.33, min: 2.5, max: 5, step: 0.01, unit: '', src: 'W', note: 'Mean for white sharks (Lingham-Soliar 2005).' },
  { k: 'tailSpan', label: 'Caudal fin span', v: 0.24, min: 0.15, max: 0.32, step: 0.005, unit: 'L', src: 'G', note: 'No published value in hand; the allometry paper would supply it.' },
  { k: 'alphaMax', label: 'Peak tail angle of attack', v: 12, min: 3, max: 25, step: 0.5, unit: 'deg', src: 'M', note: 'How hard the fin bites the water. Typical of efficient flapping foils; no lamnid measurement.' },
  { k: 'dragAug', label: 'Swimming drag multiplier', v: 4.1, min: 1, max: 8, step: 0.05, unit: 'x', src: 'F', note: 'Extra drag of a beating body over a rigid glide. Fitted once, so that the measured cruise tailbeat gives the measured stride (2.1 to 3.4 m per beat, Tokunaga 2026 preprint).' },
  { k: 'bodyWidth', label: 'Maximum body width', v: 0.187, min: 0.14, max: 0.22, step: 0.001, unit: 'L', src: 'W', note: 'Widest at 35% of length, 0.187 +/- 0.012 L, from drone images of 163 sharks (DiGiacomo 2026).' },
  { k: 'cd0', label: 'Tail profile drag', v: 0.012, min: 0.004, max: 0.04, step: 0.001, unit: '', src: 'G', note: 'Generic foil value.' },
  { k: 'negBuoy', label: 'Weight in water', v: 0.015, min: 0, max: 0.06, step: 0.001, unit: 'of weight', src: 'G', note: 'Varies with liver lipid (Del Raye 2013 shows the drift, not the absolute value).' },
  { k: 'pecSpan', label: 'Pectoral span, tip to tip', v: 0.45, min: 0.3, max: 0.6, step: 0.01, unit: 'L', src: 'G', note: 'Sets lift-induced drag when holding depth.' },
  { k: 'tauF', label: 'Rhythm response time', v: 0.6, min: 0.1, max: 3, step: 0.05, unit: 's', src: 'G', note: 'Placeholder for the spinal pattern generator; dogfish data give entrainment range, not dynamics.' },
  { k: 'pitchRate', label: 'Pitch rate limit', v: 12, min: 3, max: 40, step: 1, unit: 'deg/s', src: 'G', note: 'Breach pitch rises about 30 deg over 7 to 16 s (Semmens 2019), so the limit is rarely reached.' },
  { k: 'breachDepth', label: 'Breach start depth', v: 20, min: 5, max: 30, step: 1, unit: 'm', src: 'W', note: 'Breaches begin at up to 20 m (Semmens 2019).' },
  { k: 'exitAngle', label: 'Breach exit angle', v: 75, min: 30, max: 88, step: 1, unit: 'deg', src: 'W', note: 'About 75 deg from video (Johnston 2018).' },
  { k: 'holdDepth', label: 'Cruising depth', v: 8, min: 1, max: 60, step: 1, unit: 'm', src: 'W', note: 'Mean swimming depth 29 m near seal colonies (Watanabe 2019).' },
  { k: 'waveDrag', label: 'Near-surface drag penalty', v: 0.4, min: 0, max: 2, step: 0.05, unit: 'x at surface', src: 'G', note: 'Wave drag acts above about 2.5 body diameters (Watanabe 2019, citing Alexander). Size is a guess.' },
  { k: 'sealSpeed', label: 'Seal travel speed', v: 2.0, min: 0.5, max: 4, step: 0.1, unit: 'm/s', src: 'G', note: 'A young fur seal returning at the surface. No value retrieved yet.' },
  { k: 'captureRadius', label: 'Capture radius', v: 0.7, min: 0.2, max: 1.5, step: 0.05, unit: 'm', src: 'G', note: 'How close the snout must pass to the seal. Seals are seized with a lateral snap (Martin 2005); reach is a guess.' },
  { k: 'waterC', label: 'Water: beam attenuation', v: 0.2, min: 0.05, max: 0.8, step: 0.01, unit: '/m', src: 'G', note: 'How fast contrast fades with distance. Clear coastal water; turbid days are several times higher.' },
  { k: 'waterK', label: 'Water: light loss with depth', v: 0.08, min: 0.02, max: 0.3, step: 0.01, unit: '/m', src: 'G', note: 'Diffuse attenuation. Looking up, contrast fades at c minus K; looking down, at c plus K. That asymmetry favours the hunter below.' },
  { k: 'sharkAcuity', label: 'Shark acuity', v: 5, min: 1, max: 10, step: 0.5, unit: 'cyc/deg', src: 'W', note: 'Anatomical maximum from the retinas of two juvenile white sharks; 2.5 outside the central retina (Ryan 2021).' },
  { k: 'sharkWeber', label: 'Shark contrast threshold', v: 0.025, min: 0.005, max: 0.2, step: 0.005, unit: '', src: 'R', note: 'Benthic elasmobranchs detect contrasts below 2.5% (cited in Ryan 2021). Not measured in white sharks.' },
  { k: 'sharkKnee', label: 'Shark dim-light knee', v: -3.5, min: -6, max: -1, step: 0.1, unit: 'log daylight', src: 'G', note: 'Light level below which contrast sensitivity falls as the square root of light.' },
  { k: 'sealAcuity', label: 'Seal acuity', v: 6, min: 1, max: 15, step: 0.5, unit: 'cyc/deg', src: 'G', note: 'No value retrieved yet.' },
  { k: 'sealWeber', label: 'Seal contrast threshold', v: 0.03, min: 0.005, max: 0.2, step: 0.005, unit: '', src: 'G', note: 'No value retrieved yet.' },
  { k: 'sealKnee', label: 'Seal dim-light knee', v: -3.0, min: -6, max: -1, step: 0.1, unit: 'log daylight', src: 'G', note: 'As for the shark.' },
  { k: 'sharkContrast', label: 'Shark contrast from above', v: 0.4, min: 0.05, max: 1, step: 0.05, unit: '', src: 'G', note: 'A dark back over dark water. Countershading lowers it; no measurement in hand.' },
  { k: 'sealVigil', label: 'Seal downward glances', v: 0.7, min: 0.05, max: 10, step: 0.05, unit: '/s', src: 'F', note: 'How often the seal checks below. Fitted once, so that success at first light is 55% (Martin 2005).' },
  { k: 'sealReact', label: 'Seal reaction time', v: 0.25, min: 0.05, max: 1, step: 0.05, unit: 's', src: 'G', note: 'From seeing the shark to breaking away.' },
  { k: 'dodgeSpeed', label: 'Seal dodge speed', v: 4, min: 1, max: 8, step: 0.5, unit: 'm/s', src: 'G', note: 'Sideways burst once alarmed.' },
  { k: 'biteTime', label: 'Bite duration', v: 0.985, min: 0.75, max: 1.71, step: 0.005, unit: 's', src: 'W', note: 'Eleven filmed bites by one 3.5 m shark ran 0.75 to 1.71 s, mean 0.985 (Tricas & McCosker 1984). The start and end of each movement follow that film.' },
  { k: 'snoutLift', label: 'Snout lift', v: 35, min: 0, max: 45, step: 1, unit: 'deg', src: 'W', note: 'Pronounced lifts reached 30 to 40 degrees above the body axis; on small baits the lift was slight (Tricas & McCosker 1984).' },
  { k: 'muscleStress', label: 'Muscle stress at full effort', v: 250, min: 100, max: 400, step: 10, unit: 'kPa', src: 'M', note: 'Force per cross-section of active muscle. Typical of vertebrate muscle; not measured in white sharks.' },
  { k: 'fibreSpeed', label: 'Fastest fibre shortening', v: 6, min: 2, max: 12, step: 0.5, unit: 'L/s', src: 'G', note: 'Fibre lengths per second, unloaded. Sets how fast the jaw can close. Filmed bites on bait closed in about 0.22 s at 3.5 m, which is a ceiling on the fastest closure, not a measure of it.' },
  { k: 'bodyE', label: 'Body stiffness', v: 300, min: 50, max: 3000, step: 50, unit: 'kPa', src: 'G', note: 'Effective stiffness of the whole body in sideways bending. Unknown for sharks of this size.' },
  { k: 'bodyLoss', label: 'Internal loss', v: 0.2, min: 0.02, max: 1, step: 0.02, unit: '', src: 'G', note: 'Fraction of bending energy lost inside the body each cycle.' },
  { k: 'gapeMax', label: 'Lower jaw drop', v: 40, min: 10, max: 60, step: 1, unit: 'deg', src: 'G', note: 'Rotation of the lower jaw about the jaw joint.' },
  { k: 'ligSlack', label: 'Ligament slack', v: 2.2, min: 1, max: 4, step: 0.05, unit: 'x', src: 'G', note: 'How far the midline ligament lets the upper jaw travel, as a multiple of its resting span. The ligament is described for lamnids; its slack is not measured.' },
];
export const defaults = () => Object.fromEntries(PARAMS.map(p => [p.k, p.v]));

// Borrowed muscle timing, used for display (mako, Donley 2005)
export const MUSCLE = { emgOn: 84, emgOff: 205, rmLag: 0.08, strainAnt: 5.5, strainPost: 8.7 };

// |C(k)|, R.T. Jones approximation to Theodorsen's function
function theo(k) {
  const k2 = k * k, a = 0.0455, b = 0.3;
  const F = 1 - 0.165 * k2 / (k2 + a * a) - 0.335 * k2 / (k2 + b * b);
  const Gm = -(0.165 * a * k / (k2 + a * a) + 0.335 * b * k / (k2 + b * b));
  return Math.hypot(F, Gm);
}

// Body outline: half-depth and half-width (as fractions of the calibrated radius) along s = 0..1
export function profile(s) {
  const sm = 0.35, sp = 0.86, gp = 0.15;
  let g;
  if (s <= sm) g = Math.pow(Math.max(0, 1 - Math.pow((sm - s) / sm, 1.7)), 0.8);
  else if (s <= sp) g = 1 - (1 - gp) * Math.pow((s - sm) / (sp - sm), 1.1);
  else g = gp * (1 - 0.55 * (s - sp) / (1 - sp));
  // the peduncle is flattened top to bottom and keeled at the sides
  const ped = Math.max(0, Math.min(1, (s - 0.74) / 0.12));
  return { d: g * (1 - 0.35 * ped), w: g * (1 + 0.7 * ped) };
}

export class Shark {
  constructor(P) { this.P = P; this.reset(); }
  derive() {
    const P = this.P, TL = P.TL;
    this.m = massFromTL(TL);
    this.span = P.tailSpan * TL;
    this.S = this.span * this.span / P.tailAR;
    this.chord = this.S / this.span;
    this.CLa = 2 * Math.PI * P.tailAR / (P.tailAR + 2);
    this.a = 0.5 * P.tailPP * TL;
    this.envN = Math.log(Math.max(1e-3, (P.env038 - 0.02) / 0.98)) / Math.log(0.38);
    this.Wnet = this.m * G0 * P.negBuoy;
    // calibrate body radius so volume x tissue density matches the allometric mass
    let I = 0; const n = 200;
    for (let i = 0; i < n; i++) { const p = profile((i + 0.5) / n); I += p.d * p.w / n; }
    const vol = this.m / (RHO * (1 + P.negBuoy));
    this.Rw = 0.5 * P.bodyWidth * TL;                    // half-width, from drone morphometrics
    this.Rd = vol / (Math.PI * I * TL * this.Rw);       // half-depth, solved so volume matches mass
    this.diam = this.Rw + this.Rd;
  }
  reset() {
    this.derive();
    const P = this.P;
    Object.assign(this, { t: 0, U: 0.9, X: 0, Z: P.holdDepth, gam: 0, f: P.fCruise, phase: 0, mode: 'cruise', sub: '', air: false, vx: 0, vz: 0, fCmd: P.fCruise });
    this.avg = { T: 0, D: 0, P: 0 }; this.d = {}; this.holdZ = null; this.aim = null; this.work = 0; this.log = { exitU: null, exitAng: null, apex: 0, tLaunch: null, tExit: null, zLaunch: null };
  }
  clone() { const c = new Shark(this.P); for (const k of ['t', 'U', 'X', 'Z', 'gam', 'f', 'phase', 'mode', 'sub', 'fCmd', 'holdZ']) c[k] = this[k]; c.avg = { ...this.avg }; return c; }
  setMode(m) {
    this.mode = m; this.sub = '';
    if (m === 'breach') { this.sub = this.Z < (this.holdZ ?? this.P.breachDepth) - 0.5 && this.aim == null ? 'descend' : 'launch'; this.log = { exitU: null, exitAng: null, apex: 0, tLaunch: null, tExit: null, zLaunch: null }; }
    if (m === 'glide') this.sub = 'down';
  }
  lateral(s, phase) {
    const E = 0.02 + 0.98 * Math.pow(Math.max(0, s), this.envN);
    return this.a * (this.f / Math.max(this.f, 0.05)) * E * Math.sin(phase - 2 * Math.PI * s / this.P.lambda);
  }
  step(dt) {
    const P = this.P, D2R = Math.PI / 180;
    this.t += dt;
    if (this.air) {                                   // ballistic flight
      this.vz -= G0 * dt; this.X += this.vx * dt; this.Z -= this.vz * dt;
      this.gam = Math.atan2(this.vz, this.vx); this.U = Math.hypot(this.vx, this.vz);
      this.log.apex = Math.max(this.log.apex, -this.Z);
      this.phase += 2 * Math.PI * this.f * dt;
      if (this.Z > 0) { this.air = false; this.U *= 0.5; this.mode = 'cruise'; this.sub = ''; }
      this.d = { ...this.d, T: 0, D: 0, Pin: 0 };
      return;
    }
    // behaviour layer: what rhythm and heading are being asked for
    let fT = this.fCmd, gT = 0;
    if (this.mode === 'cruise') gT = Math.max(-0.35, Math.min(0.35, (this.Z - (this.holdZ ?? P.holdDepth)) * 0.06));
    else if (this.mode === 'glide') {
      if (this.sub === 'down') { fT = 0; gT = -14 * D2R; if (this.Z > Math.max(P.holdDepth + 35, 50)) this.sub = 'up'; }
      else { fT = P.fCruise; gT = 14 * D2R; if (this.Z < P.holdDepth + 1) this.mode = 'cruise'; }
    } else if (this.mode === 'breach') {
      if (this.sub === 'descend') { fT = P.fCruise; gT = -25 * D2R; if (this.Z >= P.breachDepth) this.sub = 'launch'; }
      else { if (this.log.tLaunch === null) { this.log.tLaunch = this.t; this.log.zLaunch = this.Z; } fT = P.fBreach; gT = this.aim ?? P.exitAngle * D2R; }
    }
    this.f += (fT - this.f) * Math.min(1, dt / P.tauF);
    const dg = gT - this.gam, lim = P.pitchRate * D2R * dt;
    this.gam += Math.max(-lim, Math.min(lim, dg));
    const w = 2 * Math.PI * this.f; this.phase += w * dt;

    // tail: a heaving, pitching lunate foil at the end of the body wave
    const U = Math.max(this.U, 0.05), a = this.a;
    const pt = this.phase - 2 * Math.PI / P.lambda;
    const hd = a * w * Math.cos(pt);
    const th0 = Math.max(0, Math.atan2(a * w, U) - P.alphaMax * D2R);
    const th = th0 * Math.cos(pt);
    const beta = Math.atan2(hd, U), alpha = beta - th;
    const Vr2 = U * U + hd * hd, q = 0.5 * RHO * Vr2 * this.S;
    const Ck = theo(w * this.chord / (2 * U));
    const N = q * this.CLa * Ck * Math.sin(alpha);
    const T = N * Math.sin(th) - q * P.cd0 * Math.cos(beta);
    const Pin = N * Math.cos(th) * hd; this.work += Math.max(0, Pin) * dt;

    // body: friction and form drag, a near-surface wave penalty, and lift-induced drag
    const surf = 1 + P.waveDrag * Math.exp(-Math.max(this.Z, 0) / (0.5 * 2.5 * this.diam));
    const aug = 1 + (P.dragAug - 1) * Math.min(1, this.f / 0.2);
    const Db = this.m * P.kDrag * U * U / P.TL * surf * aug;
    const L = this.Wnet * Math.cos(this.gam), b = P.pecSpan * P.TL;
    const Di = Math.min(this.Wnet, L * L / (0.5 * RHO * U * U * Math.PI * b * b * 0.8));
    const D = Db + Di;
    const acc = (T - D - this.Wnet * Math.sin(this.gam)) / (this.m * 1.05);
    this.U = Math.max(0.05, this.U + acc * dt);
    this.X += this.U * Math.cos(this.gam) * dt; this.Z -= this.U * Math.sin(this.gam) * dt;

    if (this.Z < 0) {                                 // centre of mass clears the surface
      this.air = true; this.vx = this.U * Math.cos(this.gam); this.vz = this.U * Math.sin(this.gam);
      this.log.exitU = this.U; this.log.exitAng = this.gam / D2R; this.log.tExit = this.t; this.log.apex = 0;
    }
    const kf = Math.min(1, dt * Math.max(this.f, 0.2));     // average over about one beat
    this.avg.T += (T - this.avg.T) * kf; this.avg.D += (D - this.avg.D) * kf; this.avg.P += (Pin - this.avg.P) * kf;
    this.d = {
      T: this.avg.T, D: this.avg.D, Pin: this.avg.P, theta: th, hd, pt, alpha,
      St: this.f * 2 * a / U, stride: this.f > 0.05 ? U / this.f / P.TL : NaN, Re: U * P.TL / NU,
      eta: this.avg.P > 1 ? this.avg.T * U / this.avg.P : NaN, Pm: this.avg.P / this.m,
    };
  }
}

// Field measurements the model is compared against (all from white sharks)
export const TARGETS = {
  cruise: { lo: 0.80, hi: 1.35, unit: 'm/s', ref: 'Watanabe 2019, modal speeds of 7 sharks' },
  breachSpeed: { lo: 4.8, hi: 6.5, unit: 'm/s', ref: 'Johnston 2018 (video mean 4.8); Semmens 2019 (tag max 6.5)' },
  breachTime: { lo: 7, hi: 16, unit: 's', ref: 'Semmens 2019, ascent duration' },
  apex: { lo: 0, hi: 3, unit: 'm', ref: 'Martin 2005, breaches clear the surface by up to about 3 m' },
};

// ---------- hunting layer (v0.3): both animals have eyes ----------
// The shark looks up at a dark silhouette against the bright surface and tracks
// it with noisy glimpses. The seal glances down at a dark back over dark water.
// Launch timing, aim, misses and dodges all follow from what each can see.
export const rng32 = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gauss = r => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
export const lightLevel = light => Math.pow(10, -2.4 * (1 - light));     // 0 = first light, 1 = full day, as a fraction of daylight
// Contrast threshold: a Weber floor in bright light, rising as 1/sqrt(L) in dim light, higher for targets near the acuity limit
const cThresh = (L, weber, kneeLog, theta, thetaC) => weber * Math.sqrt(1 + Math.pow(10, kneeLog) / L) * (1 + (thetaC / theta) ** 2);
const GLIMPSE = 0.1;                                                      // s between usable looks, about three frames at 30 Hz
export class Hunt {
  constructor(shark, rng = Math.random) { this.s = shark; this.rng = rng; this.light = 0.2; this.state = 'idle'; this.seal = null; this.n = 0; this.hits = 0; this.last = null; this.est = null; }
  mouth(s = this.s) { const r = 0.35 * s.P.TL; return { x: s.X + r * Math.cos(s.gam), z: s.Z - r * Math.sin(s.gam) }; }
  start() {
    const s = this.s, P = s.P;
    s.holdZ = P.breachDepth; s.aim = null; s.fCmd = P.fCruise; if (s.mode !== 'cruise') s.setMode('cruise');
    this.seal = { x: s.X - 45, v: P.sealSpeed * Math.max(0.8, 1 + 0.2 * gauss(this.rng)), dodge: 0, saw: null, caught: false, gone: false };
    this.state = 'patrol'; this.last = null; this.est = null; this.nObs = 0; this.tLook = s.t; this.strike = null; this.plan = null; this.detD = null;
  }
  sharkView() {                                         // the seal as the shark sees it
    const P = this.s.P, m = this.mouth(), dx = this.seal.x - m.x, d = Math.hypot(dx, m.z) || 0.01, up = Math.max(0, m.z) / d;
    const C = Math.exp(-(P.waterC - P.waterK * up) * d);
    const L = lightLevel(this.light) * Math.exp(-P.waterK * Math.max(0, m.z));
    const thC = 0.5 / P.sharkAcuity * Math.PI / 180, Ct = cThresh(L, P.sharkWeber, P.sharkKnee, 0.9 / d, thC);
    return { C, Ct, d, sigX: d * thC * Math.min(6, 0.3 + Ct / C) / Math.max(0.15, up) };
  }
  sealView() {                                          // the shark as the seal sees it
    const s = this.s, P = s.P, d = Math.hypot(s.X - this.seal.x, s.Z) || 0.01, down = Math.max(0, s.Z) / d;
    const C = P.sharkContrast * Math.exp(-(P.waterC + P.waterK * down) * d);
    const L = lightLevel(this.light) * 0.03;            // adapted to upwelling light, a few percent of what comes down
    return { C, Ct: cThresh(L, P.sealWeber, P.sealKnee, 1.2 / d, 0.5 / P.sealAcuity * Math.PI / 180), d };
  }
  predict() {                                           // rehearse the launch: how long until the mouth reaches the surface, and where
    const c = this.s.clone(), dt = 1 / 120; c.aim = c.P.exitAngle * Math.PI / 180; c.setMode('breach'); let g = 0;
    while (this.mouth(c).z > 0 && !c.air && g++ < 40 / dt) c.step(dt);
    return { T: c.t - this.s.t, dX: this.mouth(c).x - this.s.X };
  }
  step(dt) {
    const s = this.s, P = s.P, sl = this.seal, D2R = Math.PI / 180; if (!sl || this.state === 'idle') return;
    if (!sl.caught) sl.x += (sl.v + sl.dodge) * dt;
    if (this.state !== 'done' && !this.strike) {
      if (sl.saw === null) { const v = this.sealView(); if (this.rng() < P.sealVigil * dt * (1 - Math.exp(-((v.C / v.Ct) ** 3)))) sl.saw = s.t; }
      else if (!sl.dodge && s.t - sl.saw >= P.sealReact) sl.dodge = (this.rng() < 0.5 ? -1 : 1) * P.dodgeSpeed;
      if (s.t - this.tLook >= GLIMPSE) {                // one glimpse: a noisy fix on the seal, fed to a simple tracker
        this.tLook = s.t; const v = this.sharkView(), e = this.est;
        if (e) e.x += e.v * GLIMPSE;
        if (v.C >= v.Ct) {
          const z = sl.x + gauss(this.rng) * v.sigX;
          if (!e) { this.est = { x: z, v: P.sealSpeed }; this.detD = v.d; }
          else { const r = z - e.x; e.x += 0.3 * r; e.v += 0.05 * r / GLIMPSE; }
          this.nObs++;
        }
      }
    }
    const e = this.est;
    if (this.state === 'patrol') {
      if (e && Math.abs(s.Z - P.breachDepth) < 1.5) this.state = 'stalk';
      else if (sl.x - s.X > 40) { this.last = { aborted: true }; s.holdZ = null; this.state = 'idle'; }
    } else if (this.state === 'stalk') {
      if (!this.plan || s.t - this.tPlan > 1) { this.plan = this.predict(); this.tPlan = s.t; }
      if (this.nObs >= 8 && e.x + e.v * this.plan.T >= s.X + this.plan.dX) { this.w0 = s.work; s.aim = P.exitAngle * D2R; s.setMode('breach'); this.state = 'attack'; }
      else if (sl.x - s.X > 40 || sl.x - s.X < -70) { this.last = { aborted: true, fled: !!sl.dodge }; s.holdZ = null; this.state = 'idle'; }
    } else if (this.state === 'attack') {
      const m = this.mouth();
      if (!this.strike && (m.z <= 0 || s.air)) {          // the mouth reaches the surface
        const miss = Math.abs(m.x - sl.x), hit = miss < P.captureRadius;
        this.strike = { hit, miss, kJ: (s.work - this.w0) / 1000, lead: sl.saw === null ? null : s.t - sl.saw, detD: this.detD }; if (hit) sl.caught = true;
      }
      if (s.air) {
        this.n++; if (this.strike.hit) this.hits++;
        this.last = { ...this.strike, exitU: s.log.exitU, time: s.log.tExit - s.log.tLaunch };
        s.aim = null; s.holdZ = null; this.state = 'done';
      } else if (!this.strike && s.gam > 30 * D2R) {      // late in the climb: steer the mouth at where it believes the seal will be
        const tRem = m.z / Math.max(0.5, s.U * Math.sin(s.gam)), dx = e.x + e.v * tRem - m.x;
        s.aim = Math.max(0.6, Math.min(1.54, Math.atan2(m.z, Math.max(dx, 0.01))));
      }
    } else if (this.state === 'done' && !s.air && s.Z > 2) { if (sl.caught) sl.gone = true; this.state = 'idle'; }
  }
}
// Run many hunts without drawing them
export function manyHunts(P, light, n, seed = 1) {
  const s = new Shark({ ...P }), h = new Hunt(s, rng32(seed)); h.light = light; const dt = 1 / 120, out = []; let aborted = 0;
  s.Z = P.breachDepth; s.holdZ = P.breachDepth;
  for (let i = 0; i < n; i++) {
    h.start(); let g = 0;
    while (h.state !== 'idle' && g++ < 240 / dt) { s.step(dt); h.step(dt); }
    if (h.last && h.last.aborted) aborted++; else if (h.last) out.push(h.last);
  }
  const mean = (a, f) => a.length ? a.reduce((t, o) => t + f(o), 0) / a.length : NaN;
  const calm = out.filter(o => o.lead === null), seen = out.filter(o => o.lead !== null);
  return { n: out.length, aborted, success: mean(out, o => +o.hit), exitU: mean(out, o => o.exitU), time: mean(out, o => o.time), kJ: mean(out, o => o.kJ),
    sawFrac: seen.length / Math.max(1, out.length), lead: mean(seen, o => o.lead), calmHit: mean(calm, o => +o.hit), calmMiss: mean(calm, o => o.miss), detD: mean(out, o => o.detD) };
}
