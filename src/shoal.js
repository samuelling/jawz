// The lives of the reef's fish. Seven kinds of Californian rocky reef share the crest, and each goes about its own business.
//
//   blacksmith        by day a cloud of them hangs up in the water and picks out plankton, one snap at a time; at night each sleeps in its own crack
//                     (Bray, Miller & Geesey 1981), and what they pass there feeds the reef
//   señorita          goes from plant to plant picking small things off the kelp, cleans the blacksmiths, who line up for it and stand on their heads,
//                     and sleeps under the sand
//   garibaldi         keeps one patch of rock for years: a hole to hide in, ground to graze, and for a male a nest of red weed that he weeds and guards
//                     against all comers (Clarke 1970), though not against the young, who wear blue spots (Neal 1993)
//   opaleye           a band that wanders over the crest and stops to graze
//   sheephead         a black and red male and his females; they crack urchins, and so look after the kelp (Hamilton & Caselle 2015)
//   kelp bass         stands among the fronds, creeps up on small fish and mostly misses
//   bluebanded goby   thumb-long, sits on the rock, best of all under an urchin (Hartney & Grorud 2002), and moves in hops
//
// They all fear her, by how fast and how near she comes; the bold ones come out again first. How often and how fast they do things are choices made to
// look like such fish, not measurements of them.
import { DIM } from './dim.js';
import { BOWL } from './rock.js';
const { A, H } = DIM, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], nrm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dist = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// L: length of the smallest and largest grown one. row: gets about by rowing with its side fins, and keeps the tail for a hurry
export const WHO = {
  smith: { one: 'blacksmith', L: [0.17, 0.25] }, sen: { one: 'señorita', L: [0.17, 0.24], row: true }, gar: { one: 'garibaldi', L: [0.28, 0.35], row: true }, kid: { one: 'young garibaldi', L: [0.19, 0.21], row: true }, opal: { one: 'opaleye', L: [0.30, 0.42] },
  head: { one: 'male sheephead', L: [0.62, 0.70], row: true }, hen: { one: 'female sheephead', L: [0.38, 0.48], row: true }, bass: { one: 'kelp bass', L: [0.38, 0.50] }, goby: { one: 'bluebanded goby', L: [0.050, 0.064] } };

export class Lives {
  constructor(eco) { this.E = eco; this.R = eco.rock; this.r = eco.r; this.forest = null; this.t = 0; this.eye = null; this.spa = null; this.nextSpa = 12; this.news = []; this.clouds = [0, 1].map(i => ({ at: null, to: null, st: 'feed', t: 10 + 20 * i })); this.bands = [0, 1, 2].map(() => ({ t: 0, s: -1, at: null })); this.graze = { t: 0, at: null }; this.places(); }
  // ---------------- the ground they know ----------------
  places() {
    const { P, N, C, count } = this.R, c = this.c = [BOWL.at[0], BOWL.y, BOWL.at[1]], near = i => hyp(P[i * 3] - c[0], P[i * 3 + 2] - c[2]); this.turf = []; this.dens = []; this.faces = []; this.sand = [];
    for (let i = 0; i < count; i++) { const y = P[i * 3 + 1], ny = N[i * 3 + 1], q = near(i), s = C[i * 4 + 3], open = C[i * 4]; if (y < -26 || q > 26) continue; if (y > -19 && ny > 0.45 && s < 70 && q > 3.5) this.turf.push(i); if (C[i * 4 + 2] < 150 && y > -20 && ny > -0.3 && s < 90) this.dens.push(i); if (y > -20 && Math.abs(ny) < 0.55 && open > 60) this.faces.push(i); if (q < 3.4 && s > 200 && ny > 0.9) this.sand.push(i); }
    for (const k of ['dens', 'faces', 'sand']) if (!this[k].length) this[k] = this.turf; this.posts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.4, d = 3.2 + 3.6 * ((i * 5) % 9) / 9, x = clamp(c[0] + Math.cos(a) * d, -A + 4, A - 4), z = c[2] + Math.sin(a) * d, y = Math.min(-3.2, Math.max(this.R.top(x, z), c[1] - 3) + 2.0 + 1.7 * ((i * 7) % 9) / 9); if (this.R.d(x, y, z) > 1.3) this.posts.push([x, y, z]); } if (!this.posts.length) this.posts.push([c[0], c[1] + 4, c[2]]);
  }
  P(v, h = 0) { const { P, N } = this.R, j = v * 3; return [P[j] + N[j] * h, P[j + 1] + N[j + 1] * h, P[j + 2] + N[j + 2] * h]; }
  N(v) { const { N } = this.R, j = v * 3; return [N[j], N[j + 1], N[j + 2]]; }
  // one of a list, the nearer the likelier
  pick(L, p, far = 6) { let b = L[0], bs = 1e9; const { P } = this.R; for (let i = 0; i < 26; i++) { const v = L[this.r() * L.length | 0], j = v * 3, d = hyp(P[j] - p[0], P[j + 1] - p[1], P[j + 2] - p[2]), s = Math.max(d, far * 0.35) * (0.5 + this.r()); if (s < bs) { bs = s; b = v; } } return b; }
  // a place among the kelp, or above the crest where there is none
  frond(s = -1) { const F = this.forest, r = this.r; if (F) for (let t = 0; t < 12; t++) { const i = s >= 0 && t < 5 ? s + (r() * 3 | 0) : r() * F.S | 0; if (i >= F.S || !(F.grown[i] > 0.15)) continue; const n = 5 + Math.round(F.grown[i] * 15), j = 2 + (r() * (n - 3) | 0), k = (i * 20 + j) * 3; if (F.p[k + 1] < -0.9) return { s: i, k }; } return { s: -1, k: -1, p: [this.c[0] + (r() - 0.5) * 14, this.c[1] + 1.5 + 6 * r(), this.c[2] + (r() - 0.5) * 14] }; }
  leafAt(f) { return f.k >= 0 ? [this.forest.p[f.k], this.forest.p[f.k + 1], this.forest.p[f.k + 2]] : f.p; }
  // ---------------- arriving ----------------
  born(q) {
    const r = this.r; q.kin = q.k === 'fish' ? (q.seed < 0.80 ? 'smith' : 'sen') : q.k === 'gar' ? (q.size < 0.62 ? 'kid' : 'gar') : q.k === 'head' ? 'hen' : q.k; q.bold = r(); q.den = this.pick(q.k === 'goby' ? this.turf : this.dens, q.p, 4); q.act = 'idle'; q.t = r() * 2; q.f = nrm([r() - 0.5, 0, r() - 0.5]); q.v = [0, 0, 0]; q.slip = [0, 0, 0]; q.U = 0.1; q.on = false; q.g = [...q.p]; q.tp = r() * TAU; q.pp = r() * TAU; q.ta = q.pa = q.bend = q.gape = q.roll = 0; q.open = 0.7; q.n = 0; q.wait = 0; q.snap = -1; q.gr = r() < 0.66 ? 0 : 1; q.bd = r() * 3 | 0; q.o = this.ball(); if (q.k === 'gar') { q.home = this.pick(this.dens, q.p, 9); q.den = q.home; q.nest = this.pick(this.faces, this.P(q.home), 2); }
    if (q.k === 'goby') { q.at = q.den; q.p = this.P(q.at, 0.012); q.up = this.N(q.at); }
  }
  ball() { const r = this.r, a = r() * TAU, z = 2 * r() - 1, s = Math.sqrt(1 - z * z), d = Math.cbrt(r()); return [Math.cos(a) * s * d, z * d, Math.sin(a) * s * d]; }
  long(q) { const [a, b] = WHO[q.kin].L; return (a + (b - a) * q.seed * q.seed) * (q.k === 'goby' ? 1 : q.kin === 'kid' ? 0.35 + 0.65 * q.size / 0.62 : 0.45 + 0.55 * q.size); }
  // ---------------- swimming ----------------
  // toward g, at up to sp metres a second. face: which way to point once there. A fish sets off with a few beats, glides, beats again; it turns in quick
  // flicks and holds straight between them; the last few centimetres it sculls with its side fins, whichever way it points
  swim(q, g, sp, dt, face = null, o = 0) {
    const calm = sp <= 1.1; sp = calm ? sp * 0.6 : Math.min(sp, 10 * q.L);      // nobody is in a hurry without a reason, and in a hurry ten of its own lengths a second is the most
    const S = this.E.sim, R = this.R, p = q.p, L = q.L, tiny = L < 0.1, d = sub(g, p), l = hyp(d[0], d[1], d[2]) || 1e-6, w = S.water(p[0], Math.min(p[1], 0), p[2], this.w_ ??= [0, 0, 0]), rock = R.d(p[0], p[1], p[2]), want = Math.min(sp, l * 2.6), close = l < (o & 1 ? Math.max(0.35, 1.5 * L) : Math.max(0.22, 0.8 * L)) && sp < 1.2; let h = close && face ? face : l > 0.02 ? [d[0] / l, d[1] / l * 0.9, d[2] / l] : q.f;
    if (close && !face) h = this.up(p, q);
    // rock ahead: slide along it instead
    const room = (o & 1 ? 0.10 : 0.26) + 0.45 * L + 0.30 * q.U; if (rock < room && !(o & 1 && close)) { const n = R.grad(p[0], p[1], p[2], this.n_ ??= [0, 1, 0]), k = h[0] * n[0] + h[1] * n[1] + h[2] * n[2], e = clamp((room - rock) / room, 0, 1.6); if (k < 0.3) h = nrm(mad(mad(h, n, -Math.min(k, 0)), n, 0.35 + 1.3 * e)); }
    // turn
    { h = nrm(h); const f = q.f, fl = hyp(f[0], f[1], f[2]) || 1; f[0] /= fl; f[1] /= fl; f[2] /= fl; const c = clamp(f[0] * h[0] + f[1] * h[1] + f[2] * h[2], -1, 1), a = Math.acos(c); if (a > 0.30) q.turning = true; else if (a < 0.05) q.turning = false; const rate = (q.turning ? (tiny ? 14 : clamp(1.9 / Math.sqrt(L), 2.6, 7)) * (sp > 1 ? 1.9 : 1) : 1.1) * dt, k = Math.min(a, rate); if (k > 1e-4 && a > 1e-3) { let e = mad(h, f, -c), el = hyp(e[0], e[1], e[2]); if (el < 0.05) { e = [-f[2], 0, f[0]]; el = hyp(e[0], e[2]) || 1; } const s = Math.sin(k) / el, m = Math.cos(k), y0 = Math.atan2(f[2], f[0]); f[0] = f[0] * m + e[0] * s; f[1] = f[1] * m + e[1] * s; f[2] = f[2] * m + e[2] * s; const y1 = Math.atan2(f[2], f[0]), dy = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0)) / dt; q.yaw = dy * clamp(hyp(f[0], f[2]) * 1.6, 0, 1); } else q.yaw = 0; }
    // beat and glide
    const ahead = Math.max(0, (d[0] * q.f[0] + d[1] * q.f[1] + d[2] * q.f[2]) / l), go = close ? want * 0.35 * ahead : want * (0.25 + 0.75 * ahead); if (q.on) { q.U += (sp > 1.1 ? 16 : 5) * Math.max(go, 0.12) * dt; if (q.U > go * 1.28) q.on = false; } else { q.U *= Math.exp(-dt * (q.U > go * 1.6 ? 3.2 : 1.25)); if (q.U < go * 0.76 && go > 0.05) q.on = true; } q.U = Math.min(q.U, calm ? Math.max(0.9, q.U * (1 - 3 * dt)) : 10 * L);
    // scull
    const sc = close ? Math.min(0.32 * L + 0.10, l * 2.2) : 0, gs = Math.min(1, dt * 5); for (let i = 0; i < 3; i++) q.slip[i] += (d[i] / l * sc - q.slip[i]) * gs; const carry = o & 1 && close ? 0.15 : rock < 1 ? 0.45 : 0.72; for (let i = 0; i < 3; i++) { q.v[i] = q.f[i] * q.U + q.slip[i] + w[i] * carry; p[i] += q.v[i] * dt; }
    if (rock < 0.7 && !q.under) { const n = this.m_ ??= [0, 1, 0], h_ = R.over(p[0], p[1], p[2], n), m = o & 1 ? 0.10 * L + 0.01 : 0.03 + 0.24 * L; if (h_ < m) { const out = Math.min((m - h_) * Math.min(1, dt * 14), (1.2 + q.U) * dt); for (let i = 0; i < 3; i++) p[i] += n[i] * out; } } p[1] = Math.min(p[1], -0.35); p[0] = clamp(p[0], -A + 0.3, A - 0.3); p[2] = clamp(p[2], -A + 0.3, A - 0.3); q.far = l; return l;
  }
  // into the current, which is where the plankton comes from
  up(p, q) { const c = this.cur, l = hyp(c[0], c[2]); return l > 0.03 ? [-c[0] / l, 0.06 * Math.sin(q.ph * 0.7), -c[2] / l] : [q.f[0], 0, q.f[2]]; }
  // what the drawing needs: beats of tail and side fins, bend, bank, mouth, fins up or down
  pose(q, dt) {
    const L = q.L, bl = q.U / L, row = WHO[q.kin].row && bl < 2.6, hurry = bl > 3.4, e = k => Math.min(1, dt * k); q.tp += TAU * dt * (q.on ? clamp(bl / 0.62, 1.4, 14) : clamp(bl / 1.4, 0.5, 4)); q.ta += ((q.on && !row ? clamp(0.42 + 0.10 * bl, 0.45, 1.15) : row ? 0.09 + (q.turning ? 0.25 : 0) : 0.13) - q.ta) * e(9);
    q.pp += TAU * dt * (row ? clamp(1.1 + 0.85 * bl, 1.2, 4.2) : 2.1); q.pa += ((hurry ? 0.02 : row ? 0.95 : q.on && bl > 1.5 ? 0.12 : 0.62) - q.pa) * e(7); q.bend += (clamp((q.yaw || 0) * 0.085, -0.75, 0.75) - q.bend) * e(13); const roll = q.lie ?? clamp(-(q.yaw || 0) * 0.07, -0.5, 0.5); q.roll += (roll - q.roll) * e(q.lie !== undefined && q.lie !== null ? 3 : 6); q.open += ((q.show ? 1 : hurry ? 0.12 : 0.62 + 0.15 * Math.sin(q.ph * 0.8)) - q.open) * e(6); q.gape = q.snap > 0 ? Math.sin(Math.PI * clamp(q.snap / 0.17, 0, 1)) : 0; q.snap = Math.max(-1, q.snap - dt);
  }
  set(q, act, t = 1) { q.act = act; q.t = t; q.n = 0; q.lie = null; q.show = false; q.under = false; q.wait = 0; }
  bite_(q) { q.snap = 0.17; }
  // ---------------- a moment in all their lives ----------------
  step(dt, k = 1) {
    const E = this.E, S = E.sim, r = this.r, L = E.swim; dt *= Math.min(2.5, k); this.t += dt; this.cur = S.water(this.c[0] + 2, this.c[1] + 3, this.c[2], this.cu_ ??= [0, 0, 0]).slice(); const m = this.mean ??= [0.05, 0, 0.02]; for (const i of [0, 2]) m[i] += (this.cur[i] - m[i]) * Math.min(1, dt * 0.25); this.cur = [m[0] + 0.02, 0, m[2] + 0.01]; this.night = (E.dark ?? 0) > 0.55; let male = null, big = -1; for (const q of L) { if (q.act === undefined) this.born(q); q.L = this.long(q); if (q.k === 'gar') q.kin = q.size < 0.62 ? 'kid' : 'gar'; if (q.k === 'head' && q.size + q.seed * 0.01 > big) { big = q.size + q.seed * 0.01; male = q; } } for (const q of L) if (q.k === 'head') q.kin = q === male ? 'head' : 'hen'; this.male = male;
    this.drift(dt); if ((this.look = (this.look ?? 0) - dt) < 0) { this.look = 0.2; this.watch(); }
    const she = S.st.p, sv = S.st.v, U = S.st.U, TL = S.P.TL, fear = S.shown !== false && !S.n.dead;
    // on a phone, those too far from the eye to tell are moved every other frame, by twice as much
    const all = dt, I = this.eye; this.odd = !this.odd; let turn = this.odd; for (const q of L) {
      if (this.thrift && !(q.dread > 0) && !(I && hyp(q.p[0] - I[0], q.p[1] - I[1], q.p[2] - I[2]) < 9)) { turn = !turn; if (turn) { q.late = (q.late || 0) + all; continue; } } dt = all + (q.late || 0); q.late = 0;
      q.ph += dt; q.t -= dt; const p = q.p, dx = p[0] - she[0], dy = p[1] - she[1], dz = p[2] - she[2], ds = hyp(dx, dy, dz) - TL * 0.42, toward = -(dx * sv[0] + dy * sv[1] + dz * sv[2]) < 0, reach = (0.9 + 0.95 * U + 0.45 * TL) * (1.25 - 0.5 * q.bold) * (toward ? 1 : 0.6); q.dread = fear ? clamp(1 - ds / reach, 0, 1) : 0;
      if (q.dread > 0 && q.act !== 'hide' && !q.under) { this.set(q, 'hide', 0); q.fl = q.food = null; if (q.k !== 'gar' && q.k !== 'goby') q.den = this.pick(this.dens, p, 3); q.away = nrm([dx, Math.abs(dy) * 0.2, dz]); }
      if (q.k === 'goby') this.goby(q, dt, ds); else if (q.act === 'hide') this.hide(q, dt, ds, reach); else if (q.act === 'flee') { if (q.t < 0) this.set(q, 'idle', 0.3); this.swim(q, q.g, 1.7, dt); } else if (this.night && q.k !== 'bass') this.bed(q, dt); else if (q.under) this.rise(q, dt); else if (!this.meal(q, dt)) this[q.kin === 'kid' ? 'kid' : q.kin === 'hen' ? 'head' : q.kin](q, dt); this.pose(q, dt);
    }
    dt = all; this.apart(dt); if (this.news.length > 20) this.news.splice(0, 10);
  }
  // nobody swims through anybody
  apart(dt) { const L = this.E.swim, n = L.length, X = this.srt ??= []; X.length = 0; for (const q of L) if (q.k !== 'goby' && !q.under) X.push(q); X.sort((a, b) => a.p[0] - b.p[0]); for (let i = 0; i < X.length; i++) { const a = X[i]; for (let j = i + 1; j < X.length; j++) { const b = X[j], m = 0.30 * (a.L + b.L) + 0.02, dx = b.p[0] - a.p[0]; if (dx > m) break; const dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], d = hyp(dx, dy, dz); if (d > m || d < 1e-5) continue; const w = b.L * b.L / (a.L * a.L + b.L * b.L), k = (m - d) / d * Math.min(1, dt * 6); a.p[0] -= dx * k * w; a.p[1] -= dy * k * w; a.p[2] -= dz * k * w; b.p[0] += dx * k * (1 - w); b.p[1] += dy * k * (1 - w); b.p[2] += dz * k * (1 - w); } } }
  // the clouds and bands as wholes
  drift(dt) {
    const r = this.r; for (const c of this.clouds) { if (!c.at) { c.at = [...this.posts[r() * this.posts.length | 0]]; c.to = c.at; c.h = r() * TAU; } c.t -= dt; const d = dist(c.at, c.to); if (c.st === 'move') { const v = Math.min(0.40, d) * dt / (d || 1), y0 = this.R.top(c.at[0], c.at[2]) + 1.9; for (let i = 0; i < 3; i++) c.at[i] += (c.to[i] - c.at[i]) * v; if (c.at[1] < y0) c.at[1] += (y0 - c.at[1]) * Math.min(1, dt * 1.5); if (d < 0.6) { c.st = 'feed'; c.t = 25 + 45 * r(); c.to = [...c.at]; } } else { c.h += (r() - 0.5) * dt * 1.4; const e = [Math.cos(c.h) * 0.11, 0.05 * Math.sin(c.h * 1.7), Math.sin(c.h) * 0.11]; for (let i = 0; i < 3; i++) c.at[i] += (e[i] + (c.to[i] - c.at[i]) * 0.05) * dt; if (c.t < 0) { c.st = 'move'; let q = null; for (let t = 0; t < 8 && (!q || dist(q, c.at) < 4); t++) q = this.posts[r() * this.posts.length | 0]; c.to = [...q]; } } }
    for (const b of this.bands) if ((b.t -= dt) < 0) { b.t = 12 + 22 * r(); const f = r() < 0.72 ? this.frond() : { s: -1, k: -1 }; b.s = f.s; b.at = f.s >= 0 ? null : this.P(this.pick(this.turf, this.c, 8), 0.4); } const g = this.graze; if ((g.t -= dt) < 0) { g.t = 16 + 26 * r(); g.v = this.pick(this.turf, g.at ?? this.c, 9); g.at = this.P(g.v, 0.4); }
  }
  // who is where they should not be; who wants cleaning; who has come to look at us
  watch() {
    const L = this.E.swim, r = this.r; for (const q of L) { if (q.kin !== 'gar' || q.act === 'chase' || q.act === 'hide' || this.night) continue; const n = this.P(q.nest, 0.3); let b = null, bs = 0; for (const o of L) { if (o === q || o.under || o.kin === 'goby' || o.kin === 'kid' || o.act === 'hide' || o.act === 'flee') continue; const d = dist(o.p, n), w = o.kin === 'gar' ? 2.0 : o.kin === 'opal' ? 1.5 : o.k === 'head' ? 1.4 : o.kin === 'bass' ? 1.3 : 0.85; if (d < w && r() < (o.kin === 'smith' || o.kin === 'sen' ? 0.10 : 0.45)) { const s = w / (d + 0.3); if (s > bs) { bs = s; b = o; } } } if (b && q.e > 0.05) { this.set(q, 'chase', 1.3 + 1.4 * r()); q.o_ = b; q.say = r() < 0.4 ? 2 + 3 * r() | 0 : 0; q.sayT = 0.1; this.tell('chase', q, b); } }
    if (!this.spa && (this.nextSpa -= 0.2) < 0 && !this.night) { this.nextSpa = 6; const c = this.clouds.find(c => c.st === 'feed'), s = c && L.filter(q => q.kin === 'sen' && !['hide', 'flee'].includes(q.act) && !q.under && !q.fl).sort((a, b) => dist(a.p, c.at) - dist(b.p, c.at))[0]; if (s && dist(s.p, c.at) < 14) { const at = mad(c.at, this.ball(), 1.2), W = L.filter(q => q.kin === 'smith' && q.act === 'pick' && dist(q.p, at) < 5).sort((a, b) => dist(a.p, at) - dist(b.p, at)).slice(0, 5 + 6 * r() | 0); if (W.length > 3) { this.spa = { by: s, at, W, t: 16 + 16 * r(), i: 0 }; this.set(s, 'clean', 40); W.forEach((q, i) => { this.set(q, 'pose', 40); q.o = mad([0, 0, 0], this.ball(), 0.42); q.tip = (r() < 0.6 ? -1 : 1) * (0.55 + 0.55 * r()); q.side = (r() - 0.5) * 1.8; q.hd = r() * TAU; }); } } }
    if (this.spa && ((this.spa.t -= 0.2) < 0 || this.spa.by.act !== 'clean')) { const s = this.spa; for (const q of s.W) if (q.act === 'pose') this.set(q, 'idle', 0); if (s.by.act === 'clean') this.set(s.by, 'idle', 0); this.spa = null; this.nextSpa = 18 + 34 * r(); }
  }
  tell(what, a, b) { this.news.push({ what, a, b, t: this.t }); }
  spook(at, far, from) { for (const q of this.E.swim) { if (q === from || q.kin !== 'smith' && q.kin !== 'sen' || q.act === 'hide' || q.under) continue; const d = dist(q.p, at); if (d < far) { const u = nrm(mad(sub(q.p, at), this.ball(), 0.5)); q.startle = { in: d / 9, u }; } } }
  // ---------------- what they share ----------------
  hide(q, dt, ds, reach) {
    const r = this.r; if (q.k === 'opal' || q.k === 'head' || q.k === 'bass') { if (q.n === 0) { q.n = 1; q.g = mad(q.p, q.away, 7); q.g[1] = Math.min(q.g[1], q.p[1]) - 1.5; } this.swim(q, q.g, 0.7 + 2.2 * q.dread, dt); if (ds > reach * 1.5 && (q.wait += dt) > 1.5) this.set(q, 'idle', 0); return; }
    if (q.kin === 'sen' && q.n === 0) { q.n = 1; const f = this.frond(); if (f.s >= 0 && r() < 0.5) q.leaf = f; else q.leaf = null; } const g = q.leaf && q.kin === 'sen' ? this.leafAt(q.leaf) : this.P(q.den, 0.10 + 0.3 * q.L), N = this.N(q.den), l = this.swim(q, g, 0.6 + 2.4 * Math.max(q.dread, 0.25), dt, q.leaf ? null : nrm([N[0], N[1] * 0.4, N[2]]), 1);
    if (ds > reach * 1.35) { if ((q.wait += dt) > 0.8 + 5.5 * (1 - q.bold)) this.set(q, 'idle', 0); } else q.wait = 0; q.show = false;
  }
  // loose crumbs and whatever has come to rest on the reef
  meal(q, dt) {
    const E = this.E, r = this.r, p = q.p, K = this.K_[q.k]; if (!K.eats || q.act === 'clean' || q.act === 'pose' || q.act === 'chase' || q.act === 'crack') return false; q.see = (q.see ?? r()) - dt; if (q.see < 0) { q.see = 0.35 + 0.5 * r(); q.fl = null; if (q.e < 0.99) { let bd = 49; for (const f of E.fl) { if (f.gone || p[1] < f.p[1] - 7) continue; const d = (f.p[0] - p[0]) ** 2 + (f.p[1] - p[1]) ** 2 + (f.p[2] - p[2]) ** 2 + (f.by && f.by !== q ? 6 : 0); if (d < bd) { bd = d; q.fl = f; } } if (q.fl) q.fl.by = q; } if (!q.fl && !(q.food && E.items.includes(q.food)) || q.e > 0.99) { q.food = null; if (q.e < 0.9 && r() < 0.3) { let bs = 0; for (const it of E.items) { if (it.kg < 0.03 * it.kg0) continue; const d = dist(it.p, p); if (d > 7 + 8 * Math.cbrt(it.kg) || E.swim.reduce((n, o) => n + (o.food === it), 0) > 6 + 9 * it.L) continue; const s = r() * Math.cbrt(it.kg + 0.05) / (d + 3); if (s > bs) { bs = s; q.food = it; } } } } }
    if (q.fl && !q.fl.gone) { const f = q.fl; q.act = 'crumb'; if (this.swim(q, f.p, 0.8 + 0.5 * r(), dt) < 0.05 + 0.5 * q.L) { f.gone = true; q.fl = null; q.see = 0.1; this.bite_(q); q.e = Math.min(1, q.e + f.kg / (K.kg * q.size * 0.25)); E.s.given += f.kg; } return true; }
    if (q.food && this.feast(q, q.food, K, dt)) return true;
    if (q.act === 'crumb' || q.act === 'meal') this.set(q, 'idle', 0); return false;
  }
  // Only a few can eat at a big meal at a time. Each looks for a stretch where nobody else is, comes in slantwise from its own side, gets its teeth in and
  // tugs, backs off and comes again, and after some mouthfuls carries one away and makes room. Who finds no place goes round and waits, and in the end goes home
  feast(q, f, K, dt) {
    const r = this.r, E = this.E, L = q.L, s = q.seat; f.who++; if (q.act !== 'meal') { this.set(q, 'meal', 0); q.seat = null; q.tries = 0; return true; }
    if (s) {
      const [m, u] = this.seat(f, s), at = q.wait <= 0, l = this.swim(q, mad(m, u, 0.46 * L + (at ? 0 : s.back)), at ? 1.0 : 0.6, dt, [-u[0], -u[1], -u[2]], 1); if (!at) { q.wait -= dt; return true; } if (l > 0.05 + 0.10 * L) { if ((s.late += dt) > 6) q.seat = null; return true; }
      if (q.snap < -0.10) { this.bite_(q); s.n--; } q.yaw = 7 * Math.sin(this.t * 24 + q.seed * 40); q.e = Math.min(1, q.e + E.bite(f, K.kg * q.size * K.bite * 45 * this.rate * dt) / (K.kg * q.size * 0.25)); if (s.n > 0) return true; s.n = 2 + 3 * r() | 0; s.late = 0; if (--s.times > 0) { q.wait = 0.4 + 1.1 * r(); s.back = 0.08 + 0.3 * r(); return true; }
      q.seat = null; q.tries = 0; q.t = 2 + 4 * r(); q.g = mad(q.p, nrm([u[0] + r() - 0.5, 0.2 + 0.5 * r(), u[2] + r() - 0.5]), 0.7 + 1.1 * r()); q.pace = 0.6 + 0.5 * r(); if (r() < 0.3) { q.food = null; q.see = 15 + 25 * r(); } return true;
    }
    if (q.t < 0 || q.far < 0.15) { const c = f.p, a = Math.atan2(q.p[2] - c[2], q.p[0] - c[0]) + (q.seed < 0.5 ? 1 : -1) * (0.5 + 0.8 * r()), R = 0.45 + 0.5 * f.L + 0.9 * r() + 0.5 * L; q.t = 0.9 + 1.5 * r(); if (dist(q.p, c) < R + 1.4) { if (q.seat = this.place(q, f)) { q.wait = 0; return true; } if (++q.tries > 8) { q.food = null; q.see = 12 + 25 * r(); return false; } } q.g = [c[0] + Math.cos(a) * R, c[1] + 0.2 + 0.4 * L + 0.9 * r(), c[2] + Math.sin(a) * R]; q.pace = 0.4 + 0.6 * r(); }
    this.swim(q, q.g, q.pace, dt); return true;
  }
  // a point on something that lies there, s from 0 to 1 along it; which way it runs there; how thick it is
  axis(f, s) {
    const B = f.body?.pose?.p; if (!B) { const t = nrm(f.f); return [[0, 1, 2].map(i => f.p[i] + t[i] * (s - 0.5) * 0.8 * f.L + f.n[i] * 0.05 * f.L), t, f.L * (0.02 + 0.055 * Math.sin(Math.PI * clamp(0.1 + 0.85 * s, 0, 1)))]; }
    const x = clamp(s, 0, 0.999) * 12, i = x | 0, h = x - i, j = i * 3; return [[0, 1, 2].map(k => B[j + k] + (B[j + 3 + k] - B[j + k]) * h), nrm([B[j + 3] - B[j], B[j + 4] - B[j + 1], B[j + 5] - B[j + 2]]), f.L * (0.015 + 0.075 * Math.pow(Math.sin(Math.PI * clamp(0.07 + 0.88 * s, 0, 1)), 0.8)) * (0.65 + 0.35 * f.kg / f.kg0)];
  }
  // where a mouth goes, and which way the fish behind it lies. s.s: how far along the meal; side, e: from which side and how steeply; k: how much from ahead or behind
  seat(f, s) { const [c, t, w] = this.axis(f, s.s), h = hyp(t[0], t[2]) || 1, C = Math.cos(s.e), u = nrm([-t[2] / h * s.side * C + t[0] * s.k, Math.sin(s.e), t[0] / h * s.side * C + t[2] * s.k]); return [mad(c, u, w), u]; }
  place(q, f) {
    const r = this.r, O = []; for (const o of this.E.swim) if (o !== q && o.food === f && o.seat) { const [m, u] = this.seat(f, o.seat); O.push([o.L, mad(m, u, 0.46 * o.L)]); } if (O.length > 1 + 6 * f.L) return null;
    for (let i = 0; i < 6; i++) { const s = { s: 0.03 + 0.92 * r(), side: r() < 0.5 ? 1 : -1, e: 0.12 + 1.0 * r(), k: 0.9 * (r() - 0.5), n: 2 + 3 * r() | 0, times: 2 + 3 * r() | 0, back: 0.1, late: 0 }, [m, u] = this.seat(f, s); if (r() < 0.75 && (q.p[0] - m[0]) * u[0] + (q.p[2] - m[2]) * u[2] < 0) { s.side *= -1; } const [M, U] = this.seat(f, s), g = mad(M, U, 0.46 * q.L); if (O.some(([l, c]) => dist(c, g) < 0.36 * (l + q.L) + 0.03) || this.R.over(g[0], g[1], g[2]) < 0.16 * q.L) continue; return s; } return null;
  }
  bed(q, dt) {
    if (q.kin === 'sen') { if (q.under) return; if (q.act !== 'bed') { this.set(q, 'bed'); q.den = this.sand[this.r() * this.sand.length | 0]; } const g = this.P(q.den, 0), l = hyp(q.p[0] - g[0], q.p[2] - g[2]); if (l > 0.35) this.swim(q, mad(g, [0, 1, 0], 0.5), 0.6, dt); else { q.f = nrm([q.f[0], -1.4, q.f[2]]); q.U = 0.5; q.on = true; for (let i = 0; i < 3; i++) q.p[i] += q.f[i] * 0.5 * dt; if (q.p[1] < g[1] - 0.6 * q.L) { q.under = true; q.act = 'asleep'; q.p = this.P(q.den, -0.3); } } return; }
    if (q.act !== 'bed') this.set(q, 'bed'); const N = this.N(q.den); this.swim(q, this.P(q.den, 0.08 + 0.32 * q.L), 0.5, dt, nrm([N[2] + 0.1, 0.05, -N[0]]), 1); q.show = false;
  }
  rise(q, dt) { q.f = nrm([q.f[0] + 0.01, 1.2, q.f[2]]); q.U = 0.5; q.on = true; for (let i = 0; i < 3; i++) q.p[i] += q.f[i] * 0.5 * dt; if (q.p[1] > this.P(q.den)[1] + 0.35) { q.under = false; this.set(q, 'idle', 0); } }
  jump(q, dt) { const s = q.startle; if (!s) return false; s.in -= dt; if (s.in > 0) return false; if (!s.g) { s.g = mad(q.p, s.u, 1.1 + 0.9 * this.r()); s.t = 0.55 + 0.4 * this.r(); q.on = true; q.U = Math.max(q.U, 1.2); } s.t -= dt; if (s.t < 0) { q.startle = null; return false; } this.swim(q, s.g, 2.3, dt); return true; }
  // ---------------- each to its own ----------------
  smith(q, dt) {
    const r = this.r, c = this.clouds[q.gr]; if (this.jump(q, dt)) return;
    if (q.act === 'pose') { const s = this.spa; if (!s) return this.set(q, 'idle', 0); const g = [s.at[0] + q.o[0], s.at[1] + q.o[1] * 0.7, s.at[2] + q.o[2]], c_ = Math.cos(q.tip), l = this.swim(q, g, 0.8, dt, nrm([Math.cos(q.hd) * c_, Math.sin(q.tip), Math.sin(q.hd) * c_])); if (l < 0.3) { q.lie = q.side; q.show = true; } return; }
    const R = 0.35 + 1.15 * Math.cbrt(this.E.s.n.fish / 100), slot = [c.at[0] + q.o[0] * R * 1.5, c.at[1] + q.o[1] * R * 0.80, c.at[2] + q.o[2] * R * 1.35]; if (q.act !== 'pick') { this.set(q, 'pick', 0); }
    if (c.st === 'move' && dist(q.p, slot) > 1.0) { this.swim(q, slot, 0.8 + 0.3 * q.seed, dt); return; }
    if (q.wait > 0) { q.wait -= dt; this.swim(q, q.g, 0.2, dt); return; }                     // a snap, a breath, and on to the next
    if (q.t < 0) { q.t = 1.4; if (r() < 0.10) q.o = this.ball(); const e = mad(this.ball(), this.cur, -0.6), far = dist(q.p, slot), k = 0.18 + 0.42 * r(); q.g = [0, 1, 2].map(i => q.p[i] + e[i] * k + (slot[i] - q.p[i]) * clamp(far * 0.35, 0.10, 0.7)); q.pace = 0.35 + 0.55 * r(); }
    if (this.swim(q, q.g, q.pace, dt) < 0.05) { this.bite_(q); q.wait = r() < 0.45 ? 0.9 + 2.6 * r() : 0.08 + 0.5 * r(); q.t = 0; }
  }
  sen(q, dt) {
    const r = this.r, b = this.bands[q.bd]; if (this.jump(q, dt)) return;
    if (q.act === 'clean') { const s = this.spa; if (!s || s.by !== q) return this.set(q, 'idle', 0); const W = s.W.filter(w => w.act === 'pose'); if (!W.length) { s.t = -1; return; } if (q.wait <= 0) { q.wait = 0.9 + 1.4 * r(); s.i = r() * W.length | 0; } q.wait -= dt; const w = W[s.i % W.length], n = nrm([-w.f[2], 0.1, w.f[0]]), g = mad(mad(w.p, n, 0.32 * w.L), w.f, (Math.sin(q.ph * 1.3) * 0.25) * w.L), l = this.swim(q, g, 0.9, dt, nrm(sub(w.p, q.p)), 0); if (l < 0.10 && q.snap < -0.18) this.bite_(q); return; }
    if (q.act !== 'glean') { this.set(q, 'glean', 0); q.leaf = null; } if (!q.leaf && !q.spot || q.n <= 0 && q.t < 0 || q.t < -1.5) { q.n = 1 + (r() * 3 | 0); q.t = 6; if (b.s >= 0) { q.leaf = this.frond(b.s); q.spot = null; } else { q.spot = this.pick(this.turf, b.at ?? this.c, 3); q.leaf = null; } q.o = this.ball(); }
    const a = q.leaf ? mad(this.leafAt(q.leaf), q.o, 0.22) : this.P(q.spot, 0.36 * q.L + 0.02), to = q.leaf ? sub(this.leafAt(q.leaf), q.p) : sub(this.P(q.spot), q.p), l = this.swim(q, a, 0.45 + 0.45 * q.seed, dt, nrm([to[0] + 0.001, to[1], to[2]]), q.leaf ? 0 : 1); if (l < 0.12) { if (q.snap < -0.22 - 0.3 * q.seed) { this.bite_(q); if (--q.n <= 0) q.t = 0.1; } }
  }
  gar(q, dt) {
    const r = this.r, nest = this.P(q.nest, 0), h = this.P(q.home); if (q.act === 'chase') { const o = q.o_; if (q.say > 0 && (q.sayT -= dt) < 0) { q.say--; q.sayT = 0.15 + 0.05 * r(); this.E.sim.events.push({ k: 'thump', p: [...q.p] }); } if (q.t < 0 || !o || !this.E.swim.includes(o) || dist(q.p, nest) > 3.6 || o.act === 'hide') { this.set(q, 'idle', 0); return; } if (dist(q.p, o.p) < 0.9 && o.act !== 'flee') { this.set(o, 'flee', 0.9 + 0.8 * r()); const u = nrm(sub(o.p, nest)); o.g = mad(o.p, [u[0], Math.max(0.1, u[1]), u[2]], 3.2); o.on = true; } this.swim(q, o.p, 1.75, dt); return; }
    if (q.act === 'visit') { const e = this.eye; if (!e || q.t < 0) return this.set(q, 'idle', 0); const u = nrm(sub(q.p, e)), s = Math.sin(q.ph * 0.9), g = [e[0] + this.fw[0] * 1.15 + 0.25 * s * this.fw[2], e[1] + this.fw[1] * 1.15 + 0.06 * Math.sin(q.ph * 1.7), e[2] + this.fw[2] * 1.15 - 0.25 * s * this.fw[0]]; this.swim(q, g, 0.7, dt, q.t > 1.6 ? [-u[0], -u[1] * 0.6, -u[2]] : nrm([u[2], 0, -u[0]])); q.show = true; return; }
    if (q.act === 'weed') { // pull a strand of anything that is not red weed, take it off the premises, spit it out
      const n = this.N(q.nest); if (q.n < 4) { const l = this.swim(q, mad(nest, n, 0.40 * q.L), 0.6, dt, nrm([-n[0], -n[1] - 0.15, -n[2]]), 1); if (l < 0.10 && q.snap < -0.45) { this.bite_(q); q.n++; } if (q.t < -9) this.set(q, 'idle', 0); } else { if (q.n === 4) { q.n = 5; q.g = mad(nest, nrm([n[0] + r() - 0.5, 0.5, n[2] + r() - 0.5]), 1.5); } if (this.swim(q, q.g, 0.75, dt) < 0.2) { this.bite_(q); this.E.crumb(mad(q.p, q.f, 0.5 * q.L), 2e-6, 1, 1, [q.f[0] * 0.3, 0.05, q.f[2] * 0.3], 0.01); this.set(q, 'idle', 0); } } return; }
    if (q.act === 'peck') { const n = this.N(q.spot), l = this.swim(q, this.P(q.spot, 0.40 * q.L), 0.5, dt, nrm([-n[0] + 0.3 * q.f[0], -n[1], -n[2] + 0.3 * q.f[2]]), 1); if (l < 0.10 && q.snap < -0.35) { this.bite_(q); q.n++; } if (q.n > 3 || q.t < -6) this.set(q, 'idle', 0); return; }
    if (q.act !== 'round' || q.t < 0 || q.far < 0.16) { if (q.act === 'round' && q.wait > 0) { q.wait -= dt; this.swim(q, q.g, 0.15, dt); q.show = true; return; } const u = r(), e = this.eye; if (u < 0.17) return this.set(q, 'weed'); if (u < 0.36) { this.set(q, 'peck'); q.spot = this.pick(this.turf, h, 2); return; } if (e && u < 0.60 && dist(e, q.p) < 5.5 && this.t > (this.seen ?? 0)) { this.seen = this.t + 25 + 30 * r(); return this.set(q, 'visit', 4.5 + 3 * r()); } this.set(q, 'round', 11); const a = r() * TAU, d = 0.7 + 1.7 * r(), x = h[0] + Math.cos(a) * d, z = h[2] + Math.sin(a) * d; q.g = [x, Math.max(this.R.top(x, z), h[1] - 1.4) + 0.35 + 0.65 * r(), z]; q.pace = 0.30 + 0.30 * r(); q.wait = r() < 0.7 ? 1.5 + 4.5 * r() : 0; q.far = 9; }
    this.swim(q, q.g, q.pace, dt);
  }
  kid(q, dt) { const r = this.r, h = this.P(q.home); if (q.act !== 'dart' || q.t < 0) { this.set(q, 'dart', 0.9 + 1.8 * r()); const v = this.pick(this.turf, h, 1.2); q.g = this.P(v, 0.10 + 0.25 * r()); if (dist(q.g, h) > 1.7) q.g = mad(h, this.ball(), 0.7); q.pace = 0.3 + 0.8 * r() * r(); q.g[1] = Math.max(q.g[1], this.R.top(q.g[0], q.g[2]) + 0.08); } if (this.swim(q, q.g, q.pace, dt, null, 1) < 0.08 && q.snap < -0.5) this.bite_(q); }
  opal(q, dt) {
    const r = this.r, g = this.graze; if (!g.at) return; if (q.act !== 'browse' || q.t < 0 || dist(q.g, g.at) > 3.4) { this.set(q, 'browse', 5 + 7 * r()); q.spot = this.pick(this.turf, mad(g.at, this.ball(), 1.3), 1.4); q.g = this.P(q.spot, 0.36 * q.L); q.n = 0; } const n = this.N(q.spot), tug = 0.12 * Math.sin(q.ph * 7) * (q.snap > -0.2 ? 1 : 0.2); const l = this.swim(q, q.g, dist(q.p, q.g) > 1.5 ? 0.75 : 0.42, dt, nrm([q.f[0] * 0.9 - n[0] * 0.5, -0.95 + tug, q.f[2] * 0.9 - n[2] * 0.5]), 1); if (l < 0.13 && q.snap < -0.16 - 0.25 * r()) this.bite_(q); }
  head(q, dt) {
    const r = this.r, E = this.E, c = this.c; if (q.act === 'crack') { // an urchin: over it, nose down, and hit it until the shell gives
      const u = q.o_; if (!u || !E.walk.includes(u) || q.t < -22) return this.set(q, 'idle', 0); const n = nrm(u.n), l = this.swim(q, mad(u.p, n, 0.42 * q.L + (Math.sin(q.ph * 5) > 0.2 ? 0 : 0.10)), 0.8, dt, nrm([-n[0] + 0.35 * q.f[0], -n[1], -n[2] + 0.35 * q.f[2]]), 1); if (l < 0.22 && q.snap < -0.75) { this.bite_(q); q.n++; E.sim.events.push({ k: 'crack', p: [...u.p], n: q.n }); if (q.n > (q.kin === 'head' ? 4 : 6)) { E.broken(u); q.e = Math.min(1, q.e + 0.35); this.tell('crack', q, null); this.set(q, 'idle', 0); } } return; }
    if (q.act !== 'tour' || q.t < 0 || q.far < 0.9) { if (r() < 0.10 && q.e < 0.97 && E.s.n.urchin > 12) { const u = E.walk.filter(w => w.k === 'urchin' && w.p[1] > -24 && dist(w.p, q.p) < 13).sort(() => r() - 0.5)[0]; if (u) { this.set(q, 'crack', 0); q.o_ = u; return; } } this.set(q, 'tour', 34); const m = this.male, by = q.kin === 'hen' && m && r() < 0.55; q.an = (q.an ?? r() * TAU) + (q.seed < 0.5 ? 1 : -1) * (0.4 + 0.7 * r()); const d = 6 + 6.5 * r(), x = by ? m.p[0] + (r() - 0.5) * 5 : clamp(c[0] + Math.cos(q.an) * d, -A + 3, A - 3), z = by ? m.p[2] + (r() - 0.5) * 5 : c[2] + Math.sin(q.an) * d; q.g = [x, Math.min(-6, this.R.top(x, z) + 0.9 + 1.6 * r()), z]; q.pace = 0.42 + 0.25 * r(); q.far = 9; }
    this.swim(q, q.g, q.pace, dt);
  }
  bass(q, dt) {
    const r = this.r, E = this.E; if (q.act === 'strike') { const o = q.o_; q.on = true; if (o && E.swim.includes(o) && q.t > 0) { this.swim(q, mad(o.p, o.v, 0.10), 3.6, dt); if (dist(q.p, o.p) < 0.30) { this.bite_(q); if (r() < 0.22 && E.s.n[o.k] > 24) { E.taken(o); q.e = Math.min(1, q.e + 0.3); this.tell('caught', q, o); } this.set(q, 'lurk', 0); } } else this.set(q, 'lurk', 0); if (q.act === 'lurk') { q.leaf = this.frond(); q.t = 14 + 20 * r(); } return; }
    if (q.act === 'stalk') { const o = q.o_; if (!o || !E.swim.includes(o) || q.t < 0 || o.under) return this.set(q, 'lurk', 6); const d = dist(q.p, o.p); this.swim(q, o.p, d > 3.2 ? 0.55 : 0.30, dt); if (d < 1.9) { this.set(q, 'strike', 0.75); q.U = 1.8; this.spook(o.p, 3.4, q); this.tell('strike', q, o); } return; }
    if (q.act !== 'lurk') { this.set(q, 'lurk', 8 + 14 * r()); q.leaf = this.frond(); q.o = this.ball(); } if (q.t < 0) { if (r() < 0.5 && !this.night) { const L = E.swim.filter(o => (o.kin === 'smith' || o.kin === 'sen') && !o.under && dist(o.p, q.p) < 11); if (L.length) { this.set(q, 'stalk', 22); q.o_ = L[r() * L.length | 0]; return; } } q.t = 7 + 13 * r(); q.leaf = this.frond(); q.o = this.ball(); } this.swim(q, mad(this.leafAt(q.leaf), q.o, 0.6), 0.28, dt);
  }
  // sits, hops, sits; under an urchin's spines when anything large goes by
  goby(q, dt, ds) {
    const r = this.r, { P, N, at, adj } = this.R, E = this.E; q.U = 0; q.yaw = 0; if (q.act === 'hop') { q.n += dt / q.len; const u = Math.min(1, q.n), k = u * u * (3 - 2 * u), up = this.N(q.at); for (let i = 0; i < 3; i++) q.p[i] = q.a0[i] + (q.g[i] - q.a0[i]) * k + up[i] * 0.05 * Math.sin(Math.PI * u) * q.hi; q.U = 0.4; q.on = true; q.f = nrm(mad(sub(q.g, q.a0), up, 0.3 * (0.5 - u))); if (u >= 1) { this.set(q, 'sit', q.dread > 0 ? 3 : 1.2 + 7 * r() * r()); q.on = false; } return; }
    const go = (g, v, s = 1) => { this.set(q, 'hop'); q.a0 = [...q.p]; q.g = g; const d = dist(q.p, g); q.len = clamp(d / (1.1 * s), 0.12, 1.4); q.hi = clamp(d * 4, 0.2, 1.4); if (v !== undefined) q.at = v; }; if (q.act !== 'sit') this.set(q, 'sit', r() * 3); const big = q.dread > 0 || E.swim.some(o => o.L > 0.24 && dist(o.p, q.p) < 0.8 + 0.5 * o.L); q.open += 0;
    if (big) { q.show = false; if (q.hid === undefined || q.hid < this.t) { let b = null, bd = 1.6; for (const w of E.walk) if (w.k === 'urchin') { const d = dist(w.p, q.p); if (d < bd) { bd = d; b = w; } } if (b) { const n = nrm(b.n), a = q.seed * TAU, t = nrm([n[1] * Math.cos(a), 0, Math.sin(a) + 0.01]); go(mad(mad(b.p, n, 0.02), t, 0.05), undefined, 2.4); } else if (dist(q.p, this.P(q.den, 0.012)) > 0.1) go(this.P(q.den, 0.012), q.den, 2.4); q.hid = this.t + 2.5; } return; }
    q.show = Math.sin(q.ph * 0.9 + q.seed * 20) > 0.55; if (q.t < 0) { const v = q.at, a = at[v], m = at[v + 1] - a; if (!m) return; const b = adj[a + (r() * m | 0)], u = 0.12 + 0.5 * r(), j = v * 3, i = b * 3, g = [0, 1, 2].map(k => P[j + k] + (P[i + k] - P[j + k]) * u + N[j + k] * 0.012); if (dist(g, this.P(q.den)) > 1.6) { go(this.P(q.den, 0.012), q.den); return; } go(g, u > 0.5 ? b : v); if (r() < 0.5) this.bite_(q); }
  }
  // ---------------- in words ----------------
  says(q) {
    const g = { hide: q.wait > 0 ? 'peeping out to see if she is gone' : 'hiding from her', flee: 'being chased off', crumb: 'after a crumb', meal: q.food?.body ? `eating what is left of ${q.food.body.name}` : 'eating', bed: 'asleep in its crack', asleep: 'asleep under the sand', pose: 'holding still to be cleaned', clean: 'cleaning the blacksmiths', pick: 'picking plankton out of the water', glean: q.leaf?.s >= 0 ? 'picking small things off the kelp' : 'picking small things off the rock', chase: `chasing off ${q.o_ ? an(WHO[q.o_.kin].one) : 'an intruder'}`, visit: 'having a look at you', weed: 'weeding its nest', peck: 'grazing', round: 'doing the rounds of its patch', dart: 'keeping close to cover', browse: 'grazing with the band', crack: 'cracking open an urchin', tour: q.kin === 'head' ? 'making its rounds' : 'looking for something with a shell', lurk: 'waiting among the kelp', stalk: 'creeping up on a small fish', strike: 'striking', sit: q.show ? 'showing its fins' : 'sitting on the rock', hop: 'hopping to another spot' }[q.act] ?? 'on its way'; return g; }
}
export const an = w => (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
