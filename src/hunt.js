// Seals at the surface, a shark in the dark below, and what each can see of the other.
//
// Nothing here is a scripted scene. The seals leave their raft in small parties, swim a loop and come home, glancing down now
// and then. She loiters beneath, picks one out against the bright surface, works out where it will be by the time she could
// reach it, and goes. Her body has to deliver: the run-up, the speed at the surface and the height of the breach come from the
// same muscles and water as the rest of her swimming. If a seal sees her in time it jinks, and a turning seal beats a rising shark.
import { DIM, RAFT } from './dim.js';
import { Current, Scent, Nose } from './scent.js';
const { A, H } = DIM, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], nrm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng32 = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const DECK = 4.5, FREE = 0.55, THICK = 0.90;                         // half the width of the raft, how high its deck floats, and how far its floats reach below the boards
// Contrast needed to see something: a constant fraction in bright light, rising as light fades or the thing shrinks toward the acuity limit
const cThresh = (L, weber, knee, theta, fine) => weber * Math.sqrt(1 + Math.pow(10, knee) / L) * (1 + (fine / theta) ** 2), GLIMPSE = 0.1, DEG = Math.PI / 180;

// A fur seal as a self-propelled body: thrust along its axis, drag, weight and float, and a limit on how fast it can turn.
class Seal {
  constructor(L, r) { this.L = L; this.r = r; this.p = [0, 1, 0]; this.v = [0, 0, 0]; this.f = [1, 0, 0]; this.u = [0, 1, 0]; this.st = 'deck'; this.t = 0; this.ph = r() * 6.28; this.rate = 0.7; this.flap = 0; this.tuck = 0; this.bend = [0, 0]; this.alarm = 0; this.saw = -1; this.limp = 0; this.eaten = 0; this.gait = 'under'; this.gt = r(); this.slot = [0, 0]; this.jink = null; this.sub = 0; this.spot = [0, 0]; this.nod = r() * 9; }
  move(dt, want, eff, wmax, W) {
    const { p, v, f, L } = this, y = W.height(p[0], p[2]), s = this.sub = clamp(0.5 - (p[1] - y) / (0.30 * L), 0, 1), fl = W.flow(p[0], Math.min(p[1], y), p[2]), g = W.g;
    // turn toward where it means to go; out of the water it can only follow its own path
    const aim = s > 0.1 ? want : nrm(v), c = clamp(dot(f, aim), -1, 1), ang = Math.acos(c), top = wmax * (0.25 + 0.75 * s) * dt; let k = ang < 1e-4 ? 0 : Math.min(1, top / ang); const f0 = [...f]; let n = [f[0] + (aim[0] - f[0]) * k, f[1] + (aim[1] - f[1]) * k, f[2] + (aim[2] - f[2]) * k]; if (c < -0.98) n = mad(f, cross(f, this.u), top); this.f = nrm(n);
    const F = this.f, w = sub(v, fl), a = dot(w, F), lat = mad(w, F, -a), sp = hyp(...w), turn = sub(F, f0).map(x => x / dt); this.rate += ((0.45 + 2.1 * eff) - this.rate) * Math.min(1, dt * 4); this.ph += this.rate * 6.283 * dt; const beat = Math.max(0, Math.sin(this.ph)), T = 9.5 * eff * (0.45 + 1.7 * beat) * s, kd = 0.35 * s, kl = (2.0 + 3.0 * sp / L) * s;
    for (let i = 0; i < 3; i++) v[i] += dt * (F[i] * (T - kd * Math.abs(a) * a) - kl * lat[i] * Math.min(1, 1 / (kl * dt + 1)) - (i === 1 ? g * (1 - 1.03 * s) + 1.2 * s * (1 - s) * 4 * w[1] : 0)); for (let i = 0; i < 3; i++) p[i] += v[i] * dt; const m = A - 0.7; for (const i of [0, 2]) if (Math.abs(p[i]) > m) { p[i] = Math.sign(p[i]) * m; v[i] *= -0.3; } if (p[1] < -H + 0.4) { p[1] = -H + 0.4; v[1] = Math.abs(v[1]) * 0.3; }
    // roll into the turn, and let the back follow the head round
    const right = cross(F, this.u), side = dot(turn, right), nose = dot(turn, this.u); let up = mad([0, 1, 0], right, clamp(side * 0.25, -0.9, 0.9)); up = mad(up, F, -dot(up, F)); const ul = Math.min(1, dt * 7); if (hyp(...up) > 0.15) { up = nrm(up); this.u = nrm([0, 1, 2].map(i => this.u[i] + (up[i] - this.u[i]) * ul)); } this.u = nrm(mad(this.u, F, -dot(this.u, F)));
    this.bend[0] += (clamp(side * 0.16, -0.7, 0.7) - this.bend[0]) * Math.min(1, dt * 9); this.bend[1] += (clamp(nose * 0.16, -0.7, 0.7) + 0.10 * Math.sin(this.ph - 1) * ss(0, 0.4, eff) - this.bend[1]) * Math.min(1, dt * 9);
    this.flap += ((s > 0.15 ? (0.25 + 0.75 * ss(0, 0.5, eff)) * (0.45 - 1.25 * beat * beat + 0.35 * Math.sin(this.ph + 2.4)) : 0.1) - this.flap) * Math.min(1, dt * 14); this.tuck += ((s > 0.15 ? 0.35 + 0.65 * (1 - beat) * ss(0.8, 2.5, sp) : 1) - this.tuck) * Math.min(1, dt * 8);
    return s;
  }
}

// The raft as a thing to run into: a box of boards and floats, 9 m square and 0.9 m deep. It gives way like the few tonnes it weighs, heaves and tilts, and rights itself
class Hull {
  constructor(hunt) { this.h = hunt; this.r = hunt.raft; this.still(); }
  still() { this.y = this.vy = this.j = this.hush = 0; this.a = [0, 0]; this.w = [0, 0]; }
  get v() { return this.r.v; }
  into(x, y, z) { const R = this.r; return [x - R.p[0], y - this.h.deckY(x, z) + THICK / 2, z - R.p[2]]; }
  // how far a point is from it (less than nothing inside), and which way is out
  d(x, y, z) { const q = this.into(x, y, z), a = Math.abs(q[0]) - DECK, b = Math.abs(q[1]) - THICK / 2, c = Math.abs(q[2]) - DECK; return hyp(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0); }
  grad(x, y, z, o) { const q = this.into(x, y, z), e = [Math.abs(q[0]) - DECK, Math.abs(q[1]) - THICK / 2, Math.abs(q[2]) - DECK], m = Math.max(...e), i = e.indexOf(m), g = q.map((v, k) => (v < 0 ? -1 : 1) * (m > 0 ? Math.max(e[k], 0) : k === i ? 1 : 0)), n = this.r.n, w = nrm([g[0] + g[1] * n[0], g[1] * n[1] - (g[0] * n[0] + g[2] * n[2]) / n[1], g[2] + g[1] * n[2]]); o[0] = w[0]; o[1] = w[1]; o[2] = w[2]; return o; }
  // a push of a, b, c (newton seconds) that it gave to something at x, y, z comes back on it
  take(x, y, z, a, b, c) { const R = this.r, M = 5200, I = 35000; this.j += hyp(a, b, c); this.at = [x, y, z]; R.v[0] -= a / M; R.v[2] -= c / M; this.vy -= b / M; this.w[0] += (x - R.p[0]) * b / I; this.w[1] += (z - R.p[2]) * b / I; }
  settle(dt, g) { const k = 3.3 * g, c = 0.45 * Math.sqrt(k), f = (x, v) => v + (-k * x - c * v) * dt; this.vy = f(this.y, this.vy); this.y = clamp(this.y + this.vy * dt, -0.5, 0.5); for (let i = 0; i < 2; i++) { this.w[i] = f(this.a[i], this.w[i]); this.a[i] = clamp(this.a[i] + this.w[i] * dt, -0.2, 0.2); }
    const was = this.jw ?? 0; this.jw = this.j *= Math.exp(-dt / 0.12); if ((this.hush -= dt) < 0 && this.j > 350 && this.j < was) { this.hush = 1.5; this.h.sim.events.push({ k: 'rammed', p: this.at, v: clamp(this.j / 1800, 0.25, 1) }); } }
  // something round, r in radius, is kept out of it
  fend(p, v, r, e = 0.3) { const D = this.d(p[0], p[1], p[2]); if (D >= r) return 0; const n = this.grad(p[0], p[1], p[2], [0, 0, 0]), V = this.r.v, vn = (v[0] - V[0]) * n[0] + (v[1] - V[1]) * n[1] + (v[2] - V[2]) * n[2]; for (let i = 0; i < 3; i++) { p[i] += n[i] * (r - D); if (vn < 0) v[i] -= n[i] * vn * (1 + e); } return Math.max(0, -vn); }
  // the nearest place beside it for something that would come down on it
  beside(x, z, m = 0.8) { const R = this.r, q = [x - R.p[0], z - R.p[2]], W = DECK + m; if (this.h.bare || Math.abs(q[0]) > W || Math.abs(q[1]) > W) return [x, z]; let best = 1e9, o = [x, z]; for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const t = R.p[i * 2] + s * W, d = Math.abs(t - (i ? z : x)); if (Math.abs(t) < A - 0.5 && d < best) { best = d; o = i ? [x, t] : [t, z]; } } return o; }
}

export class Hunt {
  constructor(sim, seed) {
    this.sim = sim; this.r = seed === undefined ? Math.random : rng32(seed); this.on = true; this.n = 0; this.hits = 0; this.log = []; this.light = 1; this.clear = { c: 0.030, K: 0.016 };           // beam and downward loss of the light that carries furthest
    this.raft = { p: [RAFT[0], FREE, RAFT[1]], v: [0, 0, 0], n: [0, 1, 0], w: [0, 0, 0], home: [...RAFT], a: [0, 0, 0] }; this.hull = new Hull(this); this.seals = []; this.party = null; this.next = 5; this.state = 'idle'; this.rest = 6; this.est = null; this.target = null; this.held = null; this.decoy = null; this.trust = 1; this.own = { U: 4.4, tau: 1.9 }; this.out = { to: [0, 0, 0], e: 0.1 }; this.W = { g: 9.81, height: (x, z) => sim.sl.height(x, z, 40), flow: (x, y, z) => sim.water(x, y, z, this.fo ??= [0, 0, 0]) }; this.cur = new Current(this.r); this.scent = new Scent(720, this.r); this.nose = new Nose(); this.keen = 1; this.numb = false; this.sn = 0; this.bait = null;
    for (let i = 0; i < 8; i++) this.add(i);
  }
  // the raft and its seals can be taken out, and put back
  // a whole tuna over the side, ahead of her. She hears it go in, and takes it apart in three bites
  tuna(x, z, L) { [x, z] = this.hull.beside(x, z); const b = { whole: true, left: 3, p: [x, 2.4, z], v: [0, -1, 0], f: [this.r() - 0.5, 0, this.r() - 0.5], sink: 0.07, L, t: 0, turn: this.r() * 6, wet: false }; this.scent.bits.push(b); if (this.state !== 'idle') this.quit(0); this.bait = b; this.state = 'bait'; this.tt = 0; this.away = 0; this.cool = 0; return b; }
  strip(bare) { this.bare = bare; this.hull.still(); this.seals.length = 0; this.party = this.target = this.held = this.est = this.decoy = null; this.state = 'idle'; this.sim.n.shake = 0; this.next = 5; this.scent.m.fill(0); this.scent.live = 0; this.scent.bits.length = this.scent.jobs.length = 0; this.around = null; if (!bare) for (let i = 0; i < 8; i++) this.add(i); }
  gauss() { let u = 0; while (u === 0) u = this.r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.28318 * this.r()); }
  add(i = this.seals.length, far = false) {
    const s = new Seal(1.15 + 0.45 * this.r() ** 1.5, this.r), a = i * 2.4, q = 1.0 + 0.95 * Math.sqrt(i + 0.3); s.spot = [Math.cos(a) * Math.min(q, 3.4), Math.sin(a) * Math.min(q, 3.4)]; s.t = 0;
    if (far) { const e = this.r() * 6.283; s.p = [Math.cos(e) * (A - 6), -7, Math.sin(e) * (A - 6)]; s.f = nrm([this.raft.p[0] - s.p[0], 0.05, this.raft.p[2] - s.p[2]]); s.v = s.f.map(x => x * 2); s.st = 'swim'; s.home = true; s.sub = 1; } else { s.p = [this.raft.p[0] + s.spot[0], FREE + 0.12 * s.L, this.raft.p[2] + s.spot[1]]; const e = this.r() * 6.283; s.f = [Math.cos(e), 0, Math.sin(e)]; } this.seals.push(s); return s;
  }
  get wet() { return this.seals.filter(s => s.st === 'swim' || s.st === 'leap'); }
  // ---------------- raft and seals ----------------
  float(dt) {
    const R = this.raft, W = this.W, q = DECK * 0.8, y = (a, b) => W.height(clamp(R.p[0] + a, -A, A), clamp(R.p[2] + b, -A, A)), h = [y(q, 0), y(-q, 0), y(0, q), y(0, -q)], m = (h[0] + h[1] + h[2] + h[3]) / 4 + FREE, sx = (h[0] - h[1]) / (2 * q), sz = (h[2] - h[3]) / (2 * q), fl = W.flow(R.p[0], 0, R.p[2]), g = W.g;
    for (const i of [0, 2]) { const a = -0.05 * (R.p[i] - R.home[i / 2]) - 0.9 * (R.v[i] - fl[i]); R.a[i] += (a - R.a[i]) * Math.min(1, dt * 8); R.v[i] += a * dt; R.p[i] = clamp(R.p[i] + R.v[i] * dt, -A + DECK + 1, A - DECK - 1); }
    // it goes up, down and over with the water, and what lag there is it makes up
    const K = this.hull, y0 = R.p[1], v0 = R.v[1], k = Math.min(1, dt * 9), go = clamp(m - (R.m ?? m), -40 * dt, 40 * dt) * 0.92; R.m = m; R.p[1] -= K.y; R.p[1] += go + (m - R.p[1] - go) * k; K.settle(dt, g); R.p[1] += K.y; R.v[1] = (R.p[1] - y0) / dt; R.a[1] += (clamp((R.v[1] - v0) / dt, -g, 30) - R.a[1]) * Math.min(1, dt * 8); const t = nrm([-sx, 1, -sz]), t0 = R.t ?? t; R.t = t; let n = R.lie ?? R.n; n = nrm(n.map((v, i) => { const w = clamp(t[i] - t0[i], -3 * dt, 3 * dt) * 0.9; return v + w + (t[i] - v - w) * Math.min(1, dt * 6); })); R.lie = n; R.n = nrm([n[0] + K.a[0], n[1], n[2] + K.a[1]]);
  }
  deckY(x, z) { const R = this.raft; return R.p[1] - ((x - R.p[0]) * R.n[0] + (z - R.p[2]) * R.n[2]) / R.n[1]; }
  over(p, m = 0) { const R = this.raft; return Math.abs(p[0] - R.p[0]) < DECK + m && Math.abs(p[2] - R.p[2]) < DECK + m; }
  // how much water there is at a place
  deep(x, z) { const R = this.sim.rock; return R ? Math.min(H, -R.top(x, z)) : H; }
  // two to four of them slip off the same side and swim a loop together
  leave(k) {
    const on = this.seals.filter(s => s.st === 'deck'); if (!on.length) return false; k = Math.min(on.length, k ?? 2 + (this.r() * 2.4 | 0)); const R = this.raft, far = 25 + 13 * this.r(), to = a => [R.p[0] + Math.cos(a) * far, R.p[2] + Math.sin(a) * far], side = this.r() < 0.5 ? -1 : 1, turn = 0.9 + 0.7 * this.r(); let a = 0, w; for (let i = 0; i < 24; i++) { a = this.r() * 6.283; w = [to(a), to(a + side * turn)]; if (w.every(q => this.deep(q[0], q[1]) > 30 && Math.max(Math.abs(q[0]), Math.abs(q[1])) < A - 4 + i * 0.5)) break; } w = w.map(q => q.map(v => clamp(v, -A + 4, A - 4)));                    // their way leads over deep water, not over the reef
    const d = [Math.cos(a), Math.sin(a)]; on.sort((s, q) => (q.p[0] * d[0] + q.p[2] * d[1]) - (s.p[0] * d[0] + s.p[2] * d[1]));
    this.party = { p: [R.p[0] + d[0] * 9, R.p[2] + d[1] * 9], v: [d[0] * 2, d[1] * 2], way: [...w, [0, 0]], i: 0, t: 0, pace: this.sim.P.sealSpeed * (0.9 + 0.2 * this.r()), hold: 0, n: k };
    on.slice(0, k).forEach((s, i) => { s.st = 'go'; s.t = -0.5 * i - 0.3 * this.r(); s.dir = d; s.slot = [-1.7 * i - 0.5 * this.r(), (i % 2 ? 1 : -1) * (0.7 + 0.8 * this.r()) * (i ? 1 : 0)]; s.home = false; s.alarm = 0; s.saw = -1; }); return true;
  }
  herd(dt) {
    const Q = this.party; if (!Q) { if (this.on && (this.next -= dt) < 0) { this.next = 3 + 5 * this.r(); this.leave(); } return; }
    Q.t += dt; const g = Q.way[Q.i], R = this.raft, tx = g[0] + (Q.i === 2 ? R.p[0] : 0) - Q.p[0], tz = g[1] + (Q.i === 2 ? R.p[2] : 0) - Q.p[1], d = hyp(tx, tz), c = Math.atan2(Q.v[1], Q.v[0]), e = Math.atan2(tz, tx), da = Math.atan2(Math.sin(e - c), Math.cos(e - c)), a = c + clamp(da, -0.8 * dt, 0.8 * dt); const go = Q.hold > 0 ? 0.12 : 1; Q.hold -= dt; Q.v = [Math.cos(a) * Q.pace * go, Math.sin(a) * Q.pace * go]; Q.p[0] += Q.v[0] * dt; Q.p[1] += Q.v[1] * dt;
    if (d < 5) { if (Q.i < 2) { Q.i++; if (Q.i === 2 || this.r() < 0.4) Q.hold = 7 + 11 * this.r(); } else this.party = null; } if (!this.seals.some(s => (s.st === 'swim' || s.st === 'go' || s.st === 'leap') && !s.home)) { this.party = null; this.next = 2 + 5 * this.r(); }
  }
  // one seal, one moment
  live(s, dt) {
    const R = this.raft, r = this.r, W = this.W, P = this.sim.P; s.t += dt; s.nod += dt; if (s.alarm > 0) s.alarm -= dt;
    if (s.st === 'deck' || s.st === 'go') {                                // resting, or shuffling to the edge. On a steep enough deck it slides whether it likes it or not
      const n = R.n, gw = this.sim.gw, ga = [gw[0] - R.a[0], gw[1] - R.a[1], gw[2] - R.a[2]], gn = dot(ga, n), gt = mad(ga, n, -gn), gl = hyp(...gt), mu = s.st === 'go' ? 0.05 : 0.38, N = Math.max(0, -gn); s.dv ??= [0, 0]; const vl = hyp(...s.dv), mv = vl > 0.05 || gl > mu * N; for (let i = 0; i < 2; i++) { const j = i * 2; s.dv[i] += dt * (mv ? gt[j] - (vl > 1e-3 ? s.dv[i] / vl : 0) * mu * N * 0.8 : -s.dv[i] * 8); if (s.st === 'go' && s.t > 0) s.dv[i] += (s.dir[i] * 2.6 * (s.face ?? 0) - s.dv[i]) * dt * 3.2; } if (!mv && s.st !== 'go') s.dv = [0, 0];
      s.rel ??= [s.p[0] - R.p[0], s.p[2] - R.p[2]]; s.rel[0] += s.dv[0] * dt; s.rel[1] += s.dv[1] * dt; s.p[0] = R.p[0] + s.rel[0]; s.p[2] = R.p[2] + s.rel[1]; s.p[1] = this.deckY(s.p[0], s.p[2]) + 0.115 * s.L; s.v = [R.v[0] + s.dv[0], R.v[1], R.v[2] + s.dv[1]]; if (s.st === 'go' && s.t > 0) { const a0 = Math.atan2(s.f[2], s.f[0]), e = Math.atan2(s.dir[1], s.dir[0]) - a0, w = Math.atan2(Math.sin(e), Math.cos(e)), a = a0 + clamp(w * 3.4, -2.3, 2.3) * dt; s.f = [Math.cos(a), 0, Math.sin(a)]; s.face = Math.max(0, Math.cos(w)) ** 2; }
      // (it turns first, a step at a time, and then goes.) It lies the way the deck lies; one that has just come flying over the edge settles onto it in a third of a second
      const lie = dot(s.u, n); s.u = lie > 0.9985 ? [...n] : nrm(s.u.map((x, i) => x + (n[i] - x) * (1 - Math.exp(-11 * dt)))); s.f = nrm(mad(s.f, s.u, -dot(s.f, s.u))); s.n = n; s.flap += (0.30 - s.flap) * dt * 5; s.tuck += (0.55 - s.tuck) * dt * 5; s.bend[0] += (0.25 * Math.sin(s.nod * 0.31 + s.L * 40) - s.bend[0]) * dt * 2; s.bend[1] += (0.22 + 0.10 * Math.sin(s.nod * 0.5) - s.bend[1]) * dt * 3; s.sub = 0;
      if (!this.over(s.p, 0.15)) { s.v[1] += s.st === 'go' ? 1.3 : 0.2; s.st = 'swim'; if (!this.party || s.dir === undefined) s.home = true; s.gait = 'under'; s.gt = 0.8; s.rel = null; s.dv = null; } return; }
    if (s.st === 'held' || s.st === 'gone') return; const free = s.p, top = W.height(free[0], free[2]);
    // landing on the raft
    const h = s.p[1] - this.deckY(s.p[0], s.p[2]), h0 = s.h0 ?? h; s.h0 = h;
    if (s.v[1] - R.v[1] < 1.2 && this.over(s.p, -0.1) && h < 0.13 * s.L && Math.max(h, h0) > -0.05) { s.st = 'deck'; s.out = null; s.h0 = undefined; s.home = false; s.t = 0; s.rel = [s.p[0] - R.p[0], s.p[2] - R.p[2]]; s.dv = [s.v[0] * 0.5, s.v[2] * 0.5]; s.alarm = 0; s.saw = -1; s.jink = null; return; }
    let want, eff = 0.2, wmax = 1.9; const Q = this.party, sk = this.sim.st, m = this.mouth(), to = sub(s.p, m), d = hyp(...to);
    if (s.limp > 0) { s.limp -= dt; s.move(dt, s.f, 0, 0.3, W); this.bump(s); return; }
    if (s.alarm > 0 || s.home || !Q) { const back = [R.p[0] - s.p[0], 0, R.p[2] - s.p[2]], bl = hyp(back[0], back[2]) || 1; let dir = [back[0] / bl, 0, back[2] / bl]; eff = s.alarm > 0 ? 0.8 : 0.16; wmax = s.alarm > 0 ? 5 : 2.2; if (bl < 7 && s.alarm <= 0) eff = 0.5;
      if (Math.max(Math.abs(back[0]), Math.abs(back[2])) < DECK + 5.6) { const c = this.climb(s, dt, top); want = c.want; eff = c.eff; wmax = 7; } else { s.out = null; dir[1] = this.bob(s, dt, top, s.alarm > 0 ? 1 : 0.6); want = nrm(dir); } }
    else { const h = Math.atan2(Q.v[1], Q.v[0]), c = Math.cos(h), z = Math.sin(h), gx = Q.p[0] + s.slot[0] * c - s.slot[1] * z + Q.v[0] * 1.4 - s.p[0], gz = Q.p[1] + s.slot[0] * z + s.slot[1] * c + Q.v[1] * 1.4 - s.p[2], gl = hyp(gx, gz) || 1; eff = clamp(0.14 + (gl - 2.8) * 0.06, 0.05, 0.6); want = [gx / gl, this.bob(s, dt, top, 0.75), gz / gl]; if (Q.hold > 0) { eff = clamp((gl - 1) * 0.05, 0.015, 0.4); if (eff < 0.1) { s.gait = 'under'; s.gt = 0.5; const w = s.nod * 0.5 + s.L * 9; want = [Math.cos(w), clamp(0.55 - (s.p[1] - top) * 3, -0.3, 0.8), Math.sin(w)]; wmax = 0.9; } } want = nrm(want); if (s.gait === 'jump') eff = Math.max(eff, 0.55); }     // now and then the party stops to float and look about
    // it has seen her: get out of the line of her rush, then double back past her tail
    if (s.jink) { const vh = nrm(sk.v), U = sk.U, ahead = dot(to, vh); s.jink.t += dt; if (s.jink.t > P.sealReact) { if (d < 11 && ahead > -1 && U > 1.6) { let e = mad(to, vh, -ahead); const el = hyp(...e); if (el < 0.15 || !s.jink.e) { const q = nrm(cross(vh, [0.3, 1, 0.2])), a = r() * 6.283; s.jink.e = nrm(mad(q.map(x => x * Math.cos(a)), cross(vh, q), Math.sin(a))); } if (el > 0.5) s.jink.e = nrm(mad(s.jink.e, e, 0.10)); e = s.jink.e; if (s.p[1] > top - 0.5 && e[1] > -0.1) e = nrm([e[0], -0.15, e[2]]); want = d < 3.2 ? nrm(mad(e, vh, -0.8)) : e; eff = 1; wmax = 8; } else if (s.jink.t > 2.5) { s.jink = null; } } }
    s.move(dt, want, eff, wmax, W); this.bump(s);
    // the water she shoves ahead of her reaches its whiskers a moment before she does
    if (!s.jink && s.alarm <= 0 && s.sub > 0.3 && sk.U > 2.5 && d < P.sealFeel * sk.U / 4.5 * P.TL / 4 && dot(sk.v, to) > 0.8 * sk.U * d) this.startle(s);
    // looking down. Each glance succeeds or fails on contrast, distance and light
    if (s.saw < 0 && s.sub > 0.3 && this.state !== 'idle') { const v = this.sealView(s); if (r() < P.sealVigil * dt * (1 - Math.exp(-((v.C / v.Ct) ** 3)))) { s.saw = this.sim.time; if (v.d < 30 && dot(sk.v, to) > 0 && sk.U > 1.5) { this.startle(s); } else s.saw = -1; } }
  }
  // out of the water: from a few metres off and two metres down it turns up in one long curve, comes out steeply a little way short of the edge, and flies over it.
  // The curve is a quarter-round of 4.1 m that ends at 64 degrees, and the speed is what it takes to rise 1.15 m, whatever the gravity
  climb(s, dt, top) {
    const R = this.raft, x = s.p[0] - R.p[0], z = s.p[2] - R.p[2], c = s.out ??= { run: false, t: 0 }; c.t += dt; if (c.n === undefined) { c.a = Math.abs(x) > Math.abs(z) ? 0 : 2; c.n = Math.sign(c.a ? z : x) || 1; if (Math.abs(R.p[c.a] + c.n * (DECK + 7)) > A - 1) c.n = -c.n;
      // it makes for a free place, clear of those that lie there and of those that are coming up beside it
      const i = 2 - c.a, at = o => c.n * (DECK - 0.9) - (o.p[c.a] - R.p[c.a]), room = k => { let m = 9; for (const o of this.seals) if (o !== s) { if (o.st === 'deck' || o.st === 'go') m = Math.min(m, hyp(o.p[i] - R.p[i] - k, at(o))); else if (o.out?.k !== undefined && o.out.a === c.a && o.out.n === c.n) m = Math.min(m, Math.abs(o.out.k - k)); } return m; }, k0 = clamp(c.a ? x : z, -3.4, 3.4); let far = -1; for (let j = 0; j < 9 && far < 1.4; j++) { const k = clamp(k0 + (j % 2 ? 0.8 : -0.8) * Math.ceil(j / 2), -3.6, 3.6), m = room(k); if (m > far) { far = m; c.k = k; } } }
    const off = (c.a ? z : x) * c.n - DECK, al = (c.a ? x : z) - c.k, dep = top - s.p[1], put = (o, y, t) => nrm(c.a ? [t, y, o * c.n] : [o * c.n, y, t]), into = -s.f[c.a] * c.n;
    if (!c.run && off > (into > 0.3 ? 3.7 : 4.4) && off < 6.8 && Math.abs(al) < 1.6 && dep > 1.3) { c.run = true; c.t = 0; }
    if (!c.run) { const o = 4.8 - off; return { want: put(o, clamp((off < 0.9 && dep < 1.9 ? -1.2 : dep - 2.2) * 0.8, -0.8 * Math.abs(o) - 0.5, 0.8 * Math.abs(o) + 0.5), -al), eff: s.alarm > 0 ? 0.95 : 0.45 }; }
    const q = off - 0.9, bend = o => clamp(0.90 - o / 4.1, 0, 0.90), low = 4.1 * (Math.sqrt(1 - bend(q) ** 2) - 0.436), e = Math.asin(bend(q - 0.35)) + clamp((dep - low) * 0.4, -0.35, 0.35), V = Math.min(6.2, Math.sqrt(2.3 * this.W.g) / 0.9);
    if (c.t > 4 || off < 0 && dep > 0.35) s.out = null;      // too low or too late: out and round again
    return { want: put(-Math.cos(e), Math.sin(e), clamp(-al * 0.25, -0.4, 0.4)), eff: clamp(0.0372 * V * V + (V - hyp(...s.v)) * 0.35, 0.15, 1.35) };
  }
  // the raft is solid. What swims against its side is stopped there, and what comes up below it stays below
  bump(s) {
    const R = this.raft, r = 0.13 * s.L, W = DECK + r; if (!this.over(s.p, 1)) return; const hc = s.p[1] - this.deckY(s.p[0], s.p[2]);
    for (const a of hc < -0.1 ? [0.40, 0] : [0]) { const x = s.p[0] + s.f[0] * a * s.L - R.p[0], z = s.p[2] + s.f[2] * a * s.L - R.p[2], ex = W - Math.abs(x), ez = W - Math.abs(z), h = s.p[1] + s.f[1] * a * s.L - this.deckY(x + R.p[0], z + R.p[2]), dn = h + THICK + r; if (ex <= 0 || ez <= 0 || h > -0.05 || dn <= 0) continue;
      const i = ex < ez ? 0 : 2, e = Math.min(ex, ez), g = Math.sign(i ? z : x) || 1; if (e < dn) { s.p[i] += g * e; const w = (s.v[i] - R.v[i]) * g; if (w < 0) s.v[i] -= g * w; } else { s.p[1] -= dn; if (s.v[1] > R.v[1]) s.v[1] = R.v[1]; } }
  }
  startle(s) { s.jink = { t: 0, e: null }; s.alarm = 14; s.saw = this.sim.time; }
  // up for air, then under again: a fast seal leaps clear, a slow one just rolls its back out
  bob(s, dt, top, go) { s.gt -= dt; const dpt = top - s.p[1]; if (s.gait === 'under') { if (s.gt < 0 && dpt > 0.35) { s.gait = 'jump'; s.gt = 1.1; } return clamp((0.75 - dpt) * -1.1, -0.7, 0.35); } if (s.gt < 0 || s.sub < 0.15) { if (s.gait === 'jump') { s.gait = 'under'; s.gt = 0.9 + 1.5 * this.r(); } } return 0.72 * go; }
  // ---------------- what they see ----------------
  mouth() { const sp = this.sim.sp.p, k = 6, R = this.sim.b.Rm, L = this.sim.P.TL; return [sp[k] - R[1] * 0.030 * L, sp[k + 1] - R[4] * 0.030 * L, sp[k + 2] - R[7] * 0.030 * L]; }
  lum() { return Math.max(Math.pow(10, -2.4 * (1 - clamp(this.light, 0, 1))), 1e-5); }
  sharkView(q) { const P = this.sim.P, w = this.clear, m = this.mouth(), to = sub(q, m), d = hyp(...to) || 0.01, up = Math.max(0, to[1]) / d, C = 0.9 * Math.exp(-(w.c - w.K * up) * d), L = this.lum() * Math.exp(-w.K * Math.max(0, -m[1])), fine = 0.5 / P.sharkAcuity * DEG, Ct = cThresh(L, P.sharkWeber, P.sharkKnee, 0.45 / d, fine); return { C, Ct, d, sig: d * fine * Math.min(6, 0.3 + Ct / C) / Math.max(0.25, up) }; }
  sealView(s) { const P = this.sim.P, w = this.clear, to = sub(this.sim.st.p, s.p), d = hyp(...to) || 0.01, down = Math.max(0, -to[1]) / d, C = P.sharkContrast * Math.exp(-(w.c + w.K * down) * d); return { C, Ct: cThresh(this.lum() * 0.03, P.sealWeber, P.sealKnee, 0.3 * P.TL / d, 0.5 / P.sealAcuity * DEG), d }; }
  // ---------------- her side of it ----------------
  // distance covered t seconds into a sprint that starts at speed U0, as she has learned it from her own past sprints
  run(t, U0) { const { U, tau } = this.own; return U * t - (U - U0) * tau * (1 - Math.exp(-t / tau)); }
  meet(m, U0, e, lag = 0) { let t = 0.1; for (; t < 16; t += 0.1) { const q = [e.p[0] + e.v[0] * t, -0.3, e.p[1] + e.v[1] * t], d = hyp(q[0] - m[0], q[1] - m[1], q[2] - m[2]); if (this.run(Math.max(0, t - lag), U0) + Math.min(t, lag) * U0 >= d) return { t, q, d, el: Math.asin(clamp((q[1] - m[1]) / d, -1, 1)) }; } return null; }
  // pick one out: near, under way, and preferably on its own
  choose() {
    const m = this.sim.st.p, c = [], D0 = this.sim.P.lurk * Math.sqrt(this.sim.P.TL / 4), low = q => this.deep(q.p[0], q.p[2]) < D0 + 4; for (const s of this.wet) { if (s.alarm > 0 || this.over(s.p, 5) || low(s)) continue;                    // over the reef there is no dark to come up from
      const v = this.sharkView(s.p); if (v.C < v.Ct) continue; let near = 1e9; for (const q of this.wet) if (q !== s) near = Math.min(near, hyp(q.p[0] - s.p[0], q.p[2] - s.p[2])); c.push([hyp(s.p[0] - m[0], s.p[2] - m[2]) - Math.min(near, 5) * 1.5, s]); }
    const D = this.decoy; if (D && !D.bit && this.trust > 0.32 && !low(D)) c.push([hyp(D.p[0] - m[0], D.p[2] - m[2]) - 14, D]); c.sort((a, b) => a[0] - b[0]); return c.length ? c[0][1] : null;
  }
  look(dt) {                                                             // ten glimpses a second, each a noisy fix, fed to a simple tracker
    const s = this.target; if (!s) return; this.gl = (this.gl ?? 0) - dt; if (this.gl > 0) return; this.gl += GLIMPSE; const v = this.sharkView(s.p), e = this.est; if (e) { e.p[0] += e.v[0] * GLIMPSE; e.p[1] += e.v[1] * GLIMPSE; e.age += GLIMPSE; } if (v.C < v.Ct) return; const z = [s.p[0] + this.gauss() * v.sig, s.p[2] + this.gauss() * v.sig]; if (!e) { this.est = { p: z, v: [0, 0], n: 1, age: 0 }; return; } const a = Math.max(0.3, 1 / (e.n + 1)), b = Math.max(0.055, a * a / 2); for (let i = 0; i < 2; i++) { const q = z[i] - e.p[i]; e.p[i] += a * q; e.v[i] += b * q / GLIMPSE; } e.n++; e.age = 0;
  }
  get busy() { return this.state !== 'idle'; }
  quit(rest) { if (this.state === 'feast' && this.sim.whale) this.sim.whale.ph = 'pick'; this.state = 'idle'; this.rest = rest ?? 4 + 6 * this.r(); this.target = null; this.est = null; this.T = null; this.sim.n.shake = 0; this.sim.roam(); }
  // where to steer, and how hard
  lead(dt) {
    const S = this.sim, P = S.P, st = S.st, p = st.p, f = st.f, U = st.U, k4 = P.TL / 4, m = this.mouth(), D0 = P.lurk * Math.sqrt(k4), out = this.out, s = this.target; this.tt += dt; out.free = false; out.burst = false; out.steep = 0.6; out.tight = 0;
    if (this.state === 'scent') return this.sniff(dt, out);
    if (this.state === 'feast') { const w = S.whale; if (!w?.lead(dt, out, clamp(1.1 - (w?.took ?? 0) * 0.19, 0, 1))) { S.n.shake = 0; this.full = 140; this.keen = 0.05; this.quit(5); S.events.push({ k: 'sated' }); } return out; }
    if (this.state === 'bait') { const b = this.bait; if (!b || !this.scent.bits.includes(b) || this.tt > 60) { this.state = 'scent'; this.nose.last = S.time; this.tt = 0; return out; } const g = sub(b.p, m), d = hyp(...g), l = hyp(f[0], f[2]) || 1, ahead = dot(g, f); out.steep = 0.9; out.tight = 1; this.cool = (this.cool ?? 0) - dt; if (!(this.away > 0) && this.cool < 0 && d < 3.5 && ahead < d * 0.45) { this.away = 7.5; this.cool = 17; } if (this.away > 0) { this.away -= dt; out.to = [p[0] + f[0] / l * 9, p[1] + clamp((b.p[1] - 0.2 - p[1]) * 2.2, -6, 6), p[2] + f[2] / l * 9]; out.e = 0.26; return out; } out.to = mad(p, g, 9 / (d || 1)); out.to[1] += g[1] * 9 / (d || 1) * 0.8; out.e = d > 5 ? 0.30 : 0.22; out.free = b.p[1] > -1.2 && d < 6;       // too close to turn onto it: swim on and come round again
      if (b.hid) { out.free = d < 1.4 * P.TL; out.steep = 1.2; if (d < P.reach * 1.15 * Math.sqrt(k4) + 0.10) { this.scent.bits.splice(this.scent.bits.indexOf(b), 1); this.state = 'idle'; this.bait = null; const t = S.pet?.toys?.hid?.t ?? 0; S.pet?.found?.(b.hid); S.events.push({ k: 'found', it: b.hid, t }); return out; } }
      if (d / Math.max(U, 0.8) < 0.42 && !S.biteT) S.biteT = 1e-6; if (d < P.reach * 0.9 * Math.sqrt(k4)) { const left = b.bag || b.whole ? --b.left : 0; if (left <= 0) this.scent.bits.splice(this.scent.bits.indexOf(b), 1); else { this.away = b.whole ? 5 : 7.5; this.cool = 17; if (b.whole) { b.v = [S.st.v[0] * 0.4, 0.1, S.st.v[2] * 0.4]; b.turn += 1; } } S.biteT = Math.max(S.biteT || 0, 0.24); this.keen = 1; this.fed = (this.fed ?? 0) + 1; for (let i = 0; i < 5; i++) this.scent.add(b.p[0], b.p[1], b.p[2], 0.2, 0.004, 3e-5, 0.01); S.events.push(b.whole ? { k: left ? 'bitten' : 'got', left } : { k: 'bait', bag: !!b.bag }); this.tt = 0; if (left <= 0) { if (b.whole) this.quit(4); else { this.state = 'scent'; this.nose.last = S.time; } } } return out; }
    if (this.state === 'stalk') {
      if (!s || s.alarm > 0 && this.tt > 1 || (s.st && s.st !== 'swim' && s.st !== 'leap') || s.bit) { const q = this.choose(); if (q && this.tt < 90) { this.target = q; this.est = null; } else { this.quit(2 + 3 * this.r()); return out; } } if (this.tt > 90) { this.quit(6); return out; } this.look(dt); const e = this.est; if (!e || !this.target) { out.to = [p[0] + f[0] * 9, -D0, p[2] + f[2] * 9]; out.e = 0.15; return out; }
      // wait where a climb of about 70 degrees would bring her up under the seal
      const T = D0 / (this.own.U * 0.78), q = [e.p[0] + e.v[0] * T, e.p[1] + e.v[1] * T], sv = hyp(...e.v), h = sv > 0.6 ? [e.v[0] / sv, e.v[1] / sv] : [f[0], f[2]], back = D0 * 0.32, to = S.clear([clamp(q[0] - h[0] * back, -A + 8, A - 8), -D0, clamp(q[1] - h[1] * back, -A + 8, A - 8)]), dx = to[0] - p[0], dz = to[2] - p[2], dh = hyp(dx, dz); out.to = dh > 5 ? to : [p[0] + f[0] * 6 + dx, -D0, p[2] + f[2] * 6 + dz]; out.e = clamp(0.10 + dh * 0.022, 0.12, 0.50);
      const M = this.meet(m, U, e, 2.0); if (!M || e.n < 12 || e.age > 0.35) return out; const g = nrm(sub(M.q, m)); if (-m[1] > D0 * 0.62 && M.el > 1.0 - 0.22 * ss(6, 26, this.tt) && M.el < 1.50 && (g[0] * f[0] + g[2] * f[2]) > 0.55 * hyp(g[0], g[2]) * hyp(f[0], f[2]) && f[1] > -0.35 && Math.max(Math.abs(M.q[0]), Math.abs(M.q[2])) < A - 6 && !this.over([M.q[0], 0, M.q[2]], 5) && this.deep(M.q[0], M.q[2]) > D0 * 0.9 && this.r() < dt * 3) { this.state = 'attack'; this.tt = 0; this.vs = null; this.plan = M; this.from = -p[1]; this.gape = 0; S.events.push({ k: 'attack', s, t: M.t }); }
      return out;
    }
    if (this.state === 'attack') {
      out.free = true; out.burst = true; out.e = 1; const e = this.est, top = this.W.height(s.p[0], s.p[2]), gap = hyp(...sub(s.p, m)); if (this.tt < 60 && !(this.lock > 0)) this.look(dt); const far = this.meet(m, Math.max(U, 0.5), e, 0) ?? { t: 9, q: [e.p[0], 0, e.p[1]], d: 30 }, near = clamp((16 - gap) / 8, 0, 1), tg = gap / Math.max(U, 2), t = far.t + (tg - far.t) * near, M = { t, q: [e.p[0] + e.v[0] * t, top - 0.25, e.p[1] + e.v[1] * t], d: far.d }; if (gap < 5) M.q[1] = s.p[1] + clamp(s.v?.[1] ?? 0, -1.5, 1.5) * tg * 0.7; const g = nrm(sub(M.q, m)), vh = nrm(st.v), vs = this.vs ??= [...st.v]; for (let i = 0; i < 3; i++) vs[i] += (st.v[i] - vs[i]) * Math.min(1, dt / 0.45); const w = nrm(mad(g, sub(g, nrm(vs)), clamp(U / 3, 0, 1) * 0.6)); if (gap > 1.6 || !this.wantL) this.wantL = w; out.to = mad(p, this.wantL, 9);
      if (gap / Math.max(U, 1) < 0.42 && !S.biteT) S.biteT = 1e-6;
      this.reach(s, m, dt); if (this.state !== 'attack') return out;
      const passed = m[1] > top + 0.35 || dot(sub(s.p, m), vh) < -0.7 && m[1] > -4; if (passed) { this.struck(false, this.best); return out; } if (this.tt > 15 || this.tt > 4.5 && gap > 15 && out.to[1] - p[1] < 2.6 || (s.st && s.st !== 'swim') || s.alarm > 0 && M.d > 15 && this.miss(s, m, M) > 6) { S.events.push({ k: 'brokeOff' }); this.log.push({ off: true }); this.quit(3 + 3 * this.r()); } return out;
    }
    if (this.state === 'air') { // carried out of the water by her own speed: nothing to push against until she lands
      out.free = true; out.e = 0.25; out.steep = 1.5; out.to = mad(p, nrm([f[0], st.v[1] > 0 ? 1.0 : -0.8, f[2]]), 9); this.high = Math.max(this.high ?? -9, S.sp.p[1]); if (this.tt > 0.6 && S.b.sub[1] > 0.7 && S.b.sub[5] > 0.7) { S.events.push({ k: 'landed', nose: this.high }); this.state = this.held ? 'carry' : s && !s.bit && s.st === 'swim' && hyp(...sub(s.p, m)) < 9 ? 'chase' : 'leave'; this.tt = 0; this.high = -9; } if (this.tt > 6) { this.state = this.held ? 'carry' : 'leave'; this.tt = 0; } return out; }
    if (this.state === 'chase') { // it slipped her: a few seconds of tail-chasing at the surface, which mostly favours the seal
      out.burst = true; out.e = 1; out.steep = 1.1; out.tight = 1; const lead = clamp(hyp(...sub(s.p, m)) / Math.max(U, 2), 0, 1), q = mad(s.p, s.v, lead); out.to = q; out.free = true; if (hyp(...sub(s.p, m)) / Math.max(U, 1) < 0.42 && !S.biteT) S.biteT = 1e-6; this.reach(s, m, dt); if (this.state !== 'chase') return out; if (this.tt > P.persist || s.st !== 'swim') { this.quit(5 + 6 * this.r()); S.events.push({ k: 'gaveUp' }); } return out; }
    if (this.state === 'carry') { // down out of the light, a few hard shakes of the head, then swallow
      const a = p[1] > -9 * k4; if (this.tt < 7 && a) { const l = hyp(f[0], f[2]) || 1; out.to = [p[0] + f[0] / l * 9, p[1] - 6, p[2] + f[2] / l * 9]; out.e = 0.45; this.shk = 0; } else { out.to = [p[0] + f[0] * 9, p[1] - 0.5, p[2] + f[2] * 9]; out.e = 0.14; if (this.feed(dt)) this.quit(9 + 8 * this.r()); } return out; }
    if (this.state === 'leave') { const l = hyp(f[0], f[2]) || 1; out.to = [p[0] + f[0] / l * 9, p[1] - 5, p[2] + f[2] / l * 9]; out.e = 0.3; if (this.tt > 5) this.quit(); return out; } return out;
  }
  miss(s, m, M) { return hyp(M.q[0] - s.p[0] - s.v[0] * M.t, M.q[2] - s.p[2] - s.v[2] * M.t); }
  // is anything between the jaws? The seal is a rod six tenths of its length, and she can snap sideways a little
  reach(s, m, dt) {
    const L = s.L ?? 1.4, q = sub(m, s.p), a = clamp(dot(q, s.f), -0.3 * L, 0.3 * L), d = hyp(...mad(q, s.f, -a)), P = this.sim.P; this.best = Math.min(this.best ?? 99, d); const cl = this.pd === undefined ? 0 : (this.pd - d) / dt; this.pd = d; this.lock = d < 1.6 && cl > 0 && d / cl < 0.25 ? 1 : 0; if (d > P.reach * Math.sqrt(P.TL / 4)) return; this.struck(true, d);
  }
  struck(hit, d) {
    const S = this.sim, s = this.target, st = S.st, was = this.state; const rec = { hit, miss: d, U: st.U, el: Math.asin(clamp(nrm(st.v)[1], -1, 1)) / DEG, from: this.from, time: was === 'attack' ? this.tt : null, lead: s.jink ? S.time - s.saw : null, decoy: !!s.tow, chase: was === 'chase' }; if (was === 'attack') { this.n += s.tow ? 0 : 1; this.log.push(rec); this.own.U += (clamp(st.U, 1, 12) - this.own.U) * 0.25; } this.lock = 0; this.best = 99; this.wantL = null;
    if (hit) { if (!s.tow) this.hits++; this.held = s; s.st = s.tow ? undefined : 'held'; s.bit = !!s.tow; s.jink = null; s.hold = 0; s.hf = [...s.f]; s.hu = [...s.u]; s.hp = [...s.p]; S.biteT = Math.max(S.biteT || 0, 0.24); if (!s.tow) for (let i = 0; i < 12; i++) this.scent.add(s.p[0] + (this.r() - 0.5) * 0.7, Math.min(s.p[1], -0.1) - 0.5 * this.r(), s.p[2] + (this.r() - 0.5) * 0.7, 0.16 + 0.12 * this.r(), 0.0008, 3e-5, 0.01); }
    for (const q of this.wet) if (q !== s && hyp(...sub(q.p, s.p)) < 22) { q.alarm = 12 + 6 * this.r(); } if (!hit && !s.tow) s.alarm = 14; S.events.push({ k: 'strike', ...rec }); this.state = S.mode === 'drive' ? 'idle' : 'air'; this.tt = 0; this.shk = 0; this.high = -9;
  }
  // shake, then swallow in gulps. True once it is gone
  feed(dt) {
    const h = this.held, S = this.sim; if (!h) return true; this.shk = (this.shk || 0) + dt; S.n.shake = !h.bit && this.shk < 2.6 ? ss(0, 0.3, this.shk) * ss(2.6, 2.2, this.shk) : 0; if (h.bit) { if (this.shk > 0.8) this.drop(); return false; } if (this.shk < 3.0) return false; const g = this.shk - 3.0;
    if (!S.biteT && h.eaten < 1 && g > (this.gulp ?? 0) * 1.35) { S.biteT = 0.02; this.gulp = (this.gulp ?? 0) + 1; } h.eaten = clamp(h.eaten + (S.biteT > 0.12 && S.biteT < 0.6 ? dt * 0.62 : 0), 0, 1); if (h.eaten < 1) return false; h.st = 'gone'; this.seals.splice(this.seals.indexOf(h), 1); this.held = null; this.gulp = 0; this.shk = 0; S.events.push({ k: 'ate' }); this.later = 14; this.keen = Math.min(this.keen, 0.05); return true;       // her own spill does not send her round in circles
  }
  // ---------------- following her nose ----------------
  chum(x, z) { [x, z] = this.hull.beside(x, z); this.scent.pour(x, z); this.keen = 1; this.poured = this.sim.time; this.hear(x, z); }
  // a run of low splashes carries: she comes over for a look, and does not pin down exactly where it was
  hear(x, z) { const S = this.sim, p = S.st.p, d = hyp(x - p[0], z - p[2]); if (d > S.P.hear) return; const a = this.r() * 6.283, q = 3 + 5 * this.r() + d * 0.08; this.around = { p: [x, z], t: S.time }; if (S.mode !== 'roam' || this.state !== 'idle') return;                          // busy: she will look into it when she is done
     S.way = [clamp(x + Math.cos(a) * q, -A + 6, A - 6), -4 - 2 * this.r(), clamp(z + Math.sin(a) * q, -A + 6, A - 6)]; S.wayT = 60; S.pace = 0.46; S.events.push({ k: 'heard', d }); }
  smell(dt) {
    const S = this.sim, N = this.nose, sc = this.scent, L = S.P.TL, sp = S.sp.p, R = S.b.Rm, k = 0.0345 * 48, i = Math.floor(k), u = k - i, h = this.nares ??= [[0, 0, 0], [0, 0, 0]]; for (let q = 0; q < 2; q++) for (let j = 0; j < 3; j++) h[q][j] = sp[i * 3 + j] * (1 - u) + sp[(i + 1) * 3 + j] * u + R[j * 3 + 2] * (q ? 1 : -1) * S.P.nares * 0.5 * L - R[j * 3 + 1] * 0.012 * L;
    const wet = h[0][1] < 0.2, t = N.step(dt, S.time, wet ? sc.at(...h[0]) : 0, wet ? sc.at(...h[1]) : 0, Math.pow(10, S.P.smell)); if (t) { this.lean = t * 1.05; this.leanT = S.time; if (this.state === 'scent' && !this.told) { this.told = true; S.events.push({ k: 'side', side: t, lag: N.lag }); } } if (N.any) { const y = S.st.p[1]; this.yc = this.yc === undefined || this.state !== 'scent' ? y : this.yc + (y - this.yc) * Math.min(1, dt * 0.6); this.at = [...S.st.p]; }
  }
  // a piece of fish close enough to make out
  spot(m) { let b = null, bd = 6.5; for (const q of this.scent.bits) { const d = hyp(...sub(q.p, m)); if (q.hid && d > 1.3 + 0.65 * this.sim.P.TL) continue; if (d < bd && 0.8 * Math.exp(-(this.clear.c + 0.01) * d) > cThresh(this.lum() * 0.3, this.sim.P.sharkWeber, this.sim.P.sharkKnee, q.L / d, 0.5 / this.sim.P.sharkAcuity * DEG)) { bd = d; b = q; } } return b; }
  sniff(dt, out) {
    const S = this.sim, st = S.st, p = st.p, f = st.f, N = this.nose, now = S.time, since = now - N.last, fl = S.water(p[0], p[1], p[2], [0, 0, 0]), fs = this.numb ? 0 : hyp(fl[0], fl[2]), up = fs > 0.03 ? Math.atan2(-fl[2], -fl[0]) : null, h = Math.atan2(f[2], f[0]), m = this.mouth(); out.steep = 0.7; out.e = 0.24; out.tight = since < 2.4 ? 0.3 : 0.7; const go = (a, el) => { out.to = [p[0] + Math.cos(a) * Math.cos(el) * 9, p[1] + Math.sin(el) * 9, p[2] + Math.sin(a) * Math.cos(el) * 9]; return out; };
    this.bait = this.spot(m); if (this.bait) { this.state = 'bait'; this.tt = 0; S.events.push({ k: 'sawbait' }); return go(h, 0); }
    if (this.on && -p[1] > 12 && now - (this.peek ?? -9) > 2) { this.peek = now; const s = this.choose(); if (s && !s.tow && hyp(s.p[0] - p[0], s.p[2] - p[2]) < 24 && this.r() < 0.35) { this.target = s; this.est = null; this.state = 'stalk'; this.tt = 0; this.gl = 0; S.events.push({ k: 'stalk', by: 'nose' }); return go(h, 0); } }
    const lean = (this.lean ?? 0) * Math.exp(-(now - (this.leanT ?? -9)) / 1.1), low = this.scent.bits.some(q => q.hid), dy = low ? (this.yc ?? p[1]) - 0.5 - p[1] : (this.yc ?? p[1]) * (since < 7 ? 1 : 0.4) - 3 * (since < 7 ? 0 : 0.6) - p[1], strong = N.c[0] + N.c[1] > 60 * Math.pow(10, S.P.smell); this.phase_ = since < 2.4 ? 'on' : since < 7 ? 'turn' : since < 36 ? 'cast' : 'back'; const slow = this.wob = (this.wob ?? 0) + dt;
    if (since < 2.4) { this.castT = 0; return go((up ?? h) + lean + (strong ? 0.9 * Math.sin(slow * 0.9) : 0), clamp(0.10 + dy * 0.05, -0.2, 0.32)); }                  // in it: up the current, leaning to the side that smelt it first
    if (since < 7) return go(h + (N.side || 1) * 1.4, clamp(dy * 0.12, -0.35, 0.35));                                                                                      // just lost it: a tight turn back
    if (since < 36 || up === null && since < 60) { this.castT += dt; const leg = 5 + this.castT * 0.22; if (up === null) return go(h + (N.side || 1) * clamp(1.5 - this.castT * 0.035, 0.35, 1.5), clamp(dy * 0.1 + 0.15 * Math.sin(slow * 0.5), -0.35, 0.35)); this.zig ??= 1; if ((this.zigT = (this.zigT ?? leg) - dt) < 0) { this.zigT = leg; this.zig *= -1; } return go(up + this.zig * 1.45, clamp(dy * 0.10 + 0.18 * Math.sin(slow * 0.55), -0.35, 0.45)); }                    // casting across the current, wider each time
    if (up !== null && since < 78) { this.castT = 0; return go(up + Math.PI + 0.7 * Math.sin(slow * 0.35), clamp(dy * 0.08 + 0.2 * Math.sin(slow * 0.4), -0.35, 0.35)); }     // back down the current to try again
    this.keen *= 0.8; S.events.push({ k: 'lostscent', keen: this.keen }); this.quit(6); return go(h, 0);
  }
  drop() { const h = this.held, S = this.sim; this.held = null; if (h.tow) { h.bit = true; h.loose = 0; this.trust += -0.3 * this.trust; S.events.push({ k: 'spat', trust: this.trust }); } this.shk = 0; if (S.mode !== 'drive') this.quit(6 + 5 * this.r()); }
  // the catch rides in her jaws: crosswise at first, then turned head first and swallowed
  carry(dt) {
    const s = this.held; if (!s) return; const S = this.sim, R = S.b.Rm, L = S.P.TL, F = [R[0], R[3], R[6]], U = [R[1], R[4], R[7]], r = [R[2], R[5], R[8]], m = S.maw(), Ls = s.L ?? 1.4; s.hold += dt; S.prop = s.tow ? 9 : (s.eaten || 0) < 0.55 ? 29 - 9 * ss(0.05, 0.4, s.eaten || 0) : 0; const e = ss(0.0, 1.0, (s.eaten || 0) * 5), kick = Math.exp(-s.hold / 1.6) * Math.sin(s.hold * 17), a = nrm([0, 1, 2].map(i => r[i] * (1 - e) - F[i] * e * 1.0 + F[i] * 0.25 * (1 - e) * kick + U[i] * 0.12 * kick)), side = e, at = 0.10 - 0.42 * side + 0.95 * (s.eaten || 0) * side, k = Math.min(1, s.hold / 0.18);
    const q = [0, 1, 2].map(i => m[i] + a[i] * Ls * at * (1 - e) + F[i] * (s.tow ? 0 : 0.04 * Ls / 1.4) + a[i] * Ls * e * (at)); for (let i = 0; i < 3; i++) { s.p[i] = s.hp[i] + (q[i] - s.hp[i]) * k; } if (k < 1) for (let i = 0; i < 3; i++) s.hp[i] += S.st.v[i] * dt; s.f = nrm([0, 1, 2].map(i => s.hf[i] * (1 - k) + a[i] * k)); let u = mad(U, s.f, -dot(U, s.f)); s.u = nrm(u); s.v = [...S.st.v]; s.ph += dt * 9 * Math.exp(-s.hold / 2); s.flap += (0.6 * Math.sin(s.ph * 2) * Math.exp(-s.hold / 2) - s.flap) * Math.min(1, dt * 10); s.tuck += (0.8 - s.tuck) * Math.min(1, dt * 5); if (s.bend) { s.bend[0] += (0.35 * Math.sin(s.ph * 1.3) * Math.exp(-s.hold / 2) - s.bend[0]) * Math.min(1, dt * 8); s.bend[1] += (-0.25 * (1 - e) - s.bend[1]) * Math.min(1, dt * 4); }
    if (!s.tow && s.hold < 9 && m[1] < 0.2) { if ((this.drip = (this.drip ?? 0) - dt) < 0) { this.drip = 0.12; this.scent.add(m[0], Math.min(m[1], -0.1), m[2], 0.16, 0.0006, 4.6e-5, 0.01); } }
  }
  // ---------------- the decoy: a seal-shaped board on a line, towed wherever you like ----------------
  tow(x, z) { if (x === null) { this.decoy = null; return; } const D = this.decoy ??= { p: [clamp(x, -A + 4, A - 4), 0, clamp(z, -A + 4, A - 4)], v: [0, 0, 0], f: [1, 0, 0], u: [0, 1, 0], L: 1.4, tow: [x, z], bit: false, sub: 1 }; D.tow = [clamp(x, -A + 3, A - 3), clamp(z, -A + 3, A - 3)]; }
  drag(dt) { const D = this.decoy; if (!D || this.held === D) return; const y = this.W.height(D.p[0], D.p[2]); if (D.loose !== undefined) { D.loose += dt; if (D.loose > 7) { this.decoy = null; return; } } const dx = D.tow[0] - D.p[0], dz = D.tow[1] - D.p[2], d = hyp(dx, dz), want = D.loose !== undefined ? 0 : clamp(d * 0.9, 0, 2.0); for (const [i, q] of [[0, dx], [2, dz]]) D.v[i] += ((d > 0.05 ? q / d * want : 0) - D.v[i]) * Math.min(1, dt * 2.2); D.v[1] += (30 * (y - 0.02 - D.p[1]) - 7 * D.v[1]) * dt; for (let i = 0; i < 3; i++) D.p[i] += D.v[i] * dt; const sp = hyp(D.v[0], D.v[2]); if (sp > 0.15) { const k = Math.min(1, dt * 4); D.f = nrm([D.f[0] + (D.v[0] / sp - D.f[0]) * k, 0, D.f[2] + (D.v[2] / sp - D.f[2]) * k]); } }
  // ---------------- one step of everything ----------------
  step(dt) {
    const S = this.sim; this.W.g = Math.max(0.3, -S.gw[1]); if (!this.bare) { this.float(dt); this.herd(dt); for (let i = this.seals.length - 1; i >= 0; i--) this.live(this.seals[i], dt); } this.drag(dt); this.carry(dt); this.cur.step(dt); this.sn += dt; if (this.sn > 1 / 61) { const q = this.sn; this.sn = 0; if (this.scent.live || this.scent.jobs.length || this.scent.bits.length) this.scent.step(q, this.W.flow, (x, z) => this.sim.still ? 0 : this.sim.sl.height(x, z, 12), (x, y, z) => { const b = S.st.p, d2 = (x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2; return (d2 < 9 ? S.st.U * 14 * Math.exp(-d2 / 3) : 0) + Math.min(3.5, S.sl.amp * 1.5); }); for (const b of this.scent.bits) if (b.splash) { S.sl.poke(b.splash[0], b.splash[2], 0.9, -0.5); S.events.push({ k: 'plop', p: b.splash, v: -6, kg: 20 }); b.splash = null; } this.smell(q); } this.keen = Math.min(1, this.keen + dt / 400); this.trust = Math.min(1, this.trust + dt / 240);
    if (!this.bare && this.seals.length < 8 && (this.later = (this.later ?? 14) - dt) < 0) { this.later = 14; this.add(this.seals.length, true); }
    if (this.state === 'idle' && S.mode === 'roam' && this.nose.any && this.keen > 0.3 && !(S.scare > 0)) { this.state = 'scent'; this.tt = 0; this.castT = 0; this.zigT = undefined; this.told = false; S.events.push({ k: 'smell', side: this.nose.side, depth: -S.st.p[1] }); }
    if (this.full > 0) this.full -= dt; if (this.state === 'idle' && this.on && !S.pet && S.mode === 'roam' && S.whale?.ready && !(this.full > 0)) { this.state = 'feast'; this.tt = 0; S.whale.begin(); S.whale.eat = null; S.events.push({ k: 'feast' }); }
    if (this.state === 'idle' && this.on && S.mode === 'roam') { this.rest -= dt; if (this.rest < 0) { const s = this.choose(); if (s) { this.target = s; this.est = null; this.state = 'stalk'; this.tt = 0; this.gl = 0; S.events.push({ k: 'stalk' }); } else this.rest = 0.7; } }
    // steered by hand, she still takes whatever swims into her mouth
    if (S.mode === 'drive' && !this.held) { const m = this.mouth(); let b = null, bd = 2.6; for (const s of this.wet) { const d = hyp(...sub(s.p, m)); if (d < 12 && s.alarm <= 0 && S.st.U > 1.4 && this.r() < dt * 0.5) this.startle(s); if (d < bd) { bd = d; b = s; } } if (this.decoy && !this.decoy.bit) { const d = hyp(...sub(this.decoy.p, m)); if (d < bd) { bd = d; b = this.decoy; } } if (b) { if (!S.biteT && bd / Math.max(S.st.U, 1) < 0.45) S.biteT = 1e-6; this.target = b; this.best = 99; this.reach(b, m, dt); } } else if (S.mode === 'drive') { this.tt += dt; if (this.tt > 3) this.feed(dt); }
  }
}
