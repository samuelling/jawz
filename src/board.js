// Her school desk: two lit panels on lines, a start some way off, and how she goes about a trial.
//
// It goes the way it goes in the laboratories (Kreuter 2021 and others): she swims out to the start, the panels light up, she comes in, looks from one to
// the other, and swims at the one she means. Behind the right one there is a piece of fish. What she makes of the pictures is in lessons.js; this is only
// the swimming, and none of that is scripted either: she has to turn, line up, and get there on her own muscles.
import { DIM, RAFT } from './dim.js';
import { helping } from './food.js';
import { Lessons, FORMS, TRIALS } from './lessons.js';
const { A } = DIM, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export class Board {
  constructor(mind, lessons, les) { this.m = mind; this.sim = mind.sim; this.L = lessons; this.les = les; this.k = 0; this.up = true; this.ph = 'back'; this.g = 0; this.rest = 0; this.q = null; this.show = [null, null]; this.miss = 0; this.time = 0; this.place(); lessons.begin(les); }
  // where it hangs: clear water in front for her run, and behind for her to swim on into. Of sixteen ways to turn it and a few places near home, the roomiest
  place() {
    const S = this.sim, TL = S.P.TL, H = this.m.home; this.W = clamp(0.52 * TL, 0.75, 1.8); this.D = Math.max(1.9 * this.W, 0.95 * TL); this.y = -(1.1 * TL + 0.6 * this.W); this.R0 = clamp(5 * TL, 7, 17); let best = null; const y = this.y - 0.3 * TL;
    best = roomy(S, H, y, 2.4 * TL, this.R0 + 1.6 * TL, this.D / 2 + this.W * 0.6);
    this.n = best.n; this.R = best.R; this.at = [best.c[0], this.y, best.c[1]]; this.room = best.room; this.pan = [-1, 1].map(s => ({ p: [this.at[0] + this.R[0] * s * this.D / 2, this.y, this.at[2] + this.R[2] * s * this.D / 2], f: [...this.n], u: [0, 1, 0], lit: 0, s, a: 0, w: 0, top: 0 }));
  }
  // ---------------- the thing itself ----------------
  step(dt) {
    this.time += dt; this.k = clamp(this.k + (this.up ? dt : -dt) / 2.6, 0, 1); const k = this.k * this.k * (3 - 2 * this.k), S = this.sim, TL = S.P.TL;
    for (let i = 0; i < 2; i++) { const q = this.pan[i], x = this.at[0] + this.R[0] * q.s * this.D / 2, z = this.at[2] + this.R[2] * q.s * this.D / 2; q.top = S.sl.height(x, z, 30); const want = this.show[i] && this.lightOn && !(this.dark === i || this.dark === 2) ? 1 : 0; q.lit += (want - q.lit) * Math.min(1, dt * (want ? 7 : 10));
      // it hangs like a sign, and swings when she shoves it or the water does
      q.w += (-7.5 * q.a - 1.5 * q.w) * dt; if (hyp(S.st.p[0] - x, S.st.p[2] - z) < 1.1 * TL + this.W) { const c = S.near([q.p[0], q.p[1], q.p[2]], 0.12 * this.W); if (c.gap < 0) { const d = c.n[0] * this.n[0] + c.n[2] * this.n[2], v = (c.v[0] * this.n[0] + c.v[2] * this.n[2]); q.w += (v / this.W * 0.9 - q.w) * Math.min(1, dt * 9) * 0.8; q.a += clamp(-c.gap, 0, 0.3) * Math.sign(-d || 1) * dt * -2; if (!q.hit || this.time - q.hit > 2) S.events.push({ k: 'clack', p: [...q.p], v: 0.4 }); q.hit = this.time; } } q.a = clamp(q.a + q.w * dt, -0.9, 0.9);
      const y = -0.6 + (this.y + 0.6) * k + (1 - k) * 3.2, h = this.W * 0.5 + 0.25, sa = Math.sin(q.a), ca = Math.cos(q.a); q.p = [x + this.n[0] * sa * h, y + q.top + h * (1 - ca), z + this.n[2] * sa * h]; q.f = [this.n[0] * ca, sa, this.n[2] * ca]; q.u = [-this.n[0] * sa, ca, -this.n[2] * sa]; }
    if (this.rest > 0) this.rest -= dt; return !(this.k <= 0 && !this.up);
  }
  get ready() { return this.up && this.k > 0.98 && !(this.rest > 0); }
  // what is on each panel for a trial
  pictures(q) {
    const r = seeded(q.seed), out = [null, null]; for (let i = 0; i < 2; i++) { const good = i === q.side; if (q.les === 'shape' || q.les === 'turn') out[i] = { kind: 1, arg: [FORMS.indexOf(good ? q.good : q.bad), 0, 0, 0] }; else if (q.les === 'more') { const n = good ? q.hi : q.lo, b = 0.24 * (q.even ? Math.sqrt(q.lo / n) * 1.12 : 0.80 + 0.45 * r()); out[i] = { kind: 2, arg: [n, 0, 0, 0], dots: scatter(n, clamp(b, 0.10, 0.40), r) }; } else out[i] = good ? { kind: 3, arg: [q.c / 100, this.across(q.f), r() * 6.283, 0] } : { kind: 4, arg: [0, 0, 0, 0] }; } return out;
  }
  // bars across the panel, for bars that fine from where she makes up her mind
  across(cpd) { return cpd * 2 * Math.atan(this.W * 0.47 / (this.D2)) * 57.296; } get D2() { return 2.1 * this.sim.P.TL; }
  // ---------------- a trial, as she swims it ----------------
  // how far out in front of the panels her mouth is, and how far to one side
  where() { const M = this.sim.hunt.mouth(), x = M[0] - this.at[0], z = M[2] - this.at[2]; return [x * this.n[0] + z * this.n[2], x * this.R[0] + z * this.R[2]]; }
  go(ph) { this.ph = ph; this.g = 0; this.m.past = 0; }
  enter() { this.dark = 2; this.lightOn = false; this.go(this.where()[0] > this.R0 * 0.72 ? 'turn' : 'back'); }
  lead(dt) {
    const m = this.m, S = this.sim, st = S.st, p = st.p, f = st.f, TL = m.TL, out = m.out, n = this.n, R = this.R, at = this.at, P = m.pet, want = P.appetite; this.g += dt; const [s, x] = this.where(), face = -(f[0] * n[0] + f[2] * n[2]) / (hyp(f[0], f[2]) || 1), spot = (a, b, y = this.y) => [at[0] + n[0] * a + R[0] * b, y, at[2] + n[2] * a + R[2] * b];
    if (!this.ready) { m.round([at[0] + n[0] * this.R0 * 0.8, at[2] + n[2] * this.R0 * 0.8], 1.8 * TL, this.y, 0.14, 1); return out; }
    switch (this.ph) {
      case 'back': { this.side_ ??= x < 0 ? -1 : 1; const wide = s < 1.2 * TL; m.make(wide ? spot(1.6 * TL, this.side_ * (this.D / 2 + this.W + 1.3 * TL)) : spot(this.R0 + 0.5 * TL, this.side_ * 0.7 * TL), 0.34 + 0.12 * want, { tight: 0.6 }); if (s > this.R0 * 0.94) { this.side_ = undefined; this.go('turn'); } else if (this.g > 45) this.go('turn'); break; }          // out round the end of the pair, never between them
      case 'turn': { m.make(spot(0.6 * TL, 0), 0.26, { tight: 0.9 }); if (face > 0.80 && s > 2.9 * TL && Math.abs(x) < 0.34 * s) { this.deal(); this.go('look'); } else if (this.g > 16 || s < 2.7 * TL) { this.miss++; this.go('back'); } break; }
      case 'look': { const sw = (this.unsure ?? 0.6) * Math.sin(this.g * 2.3 + (this.q.seed % 7)) * this.D * 0.55 * ss(this.R0, 3.2 * TL, s); m.make(spot(0.4 * TL, sw), 0.24 + 0.10 * want, { tight: 0.9 }); if (s < this.D2 + st.U * 0.12) { if (face < 0.6) { this.miss++; this.dim(); this.go('back'); break; } this.L.pick(this.q, 0.35 + 0.65 * ss(0.05, 0.5, want)); this.unsure = 1.1 - this.q.sure; this.go('go'); } else if (this.g > 25) { this.dim(); this.go('back'); } break; }          // she swings her head from one to the other, the more so the less she knows
      case 'go': { const q = this.pan[this.q.took]; m.make([q.p[0] + n[0] * 0.05 * TL, q.p[1], q.p[2] + n[2] * 0.05 * TL], 0.26, { tight: 1 }); const M = S.hunt.mouth(), d = hyp(M[0] - q.p[0], M[1] - q.p[1], M[2] - q.p[2]); if (d < 0.42 * TL + 0.1 || s < 0.30 * TL) this.settle(); else if (this.g > 12) { this.dim(); this.go('back'); } break; }
      default: { const o = this.q?.took ? 1 : -1, l = hyp(f[0], f[2]) || 1, h = Math.atan2(-n[2] * 0.75 + R[2] * o * 0.95, -n[0] * 0.75 + R[0] * o * 0.95); void l; out.to = [p[0] + Math.cos(h) * 9, p[1] + clamp((this.y - p[1]) / TL, -0.6, 0.6) * 6, p[2] + Math.sin(h) * 9]; out.e = 0.24; out.tight = 1; if (this.g > 1.1 + 0.9 * TL / Math.max(st.U, 0.6)) { this.dim(); if (this.over) { this.over = null; this.rest = 9; } this.go('back'); } } }
    return out;
  }
  deal() { this.q = this.L.deal(this.les); this.show = this.pictures(this.q); this.dark = -1; this.lightOn = true; this.sim.events.push({ k: 'lit', p: [...this.at] }); }
  dim() { this.lightOn = false; }
  // she is there. The right one gives up its fish and stays lit; the wrong one goes dark, and so does the other
  settle() {
    const S = this.sim, q = this.q, o = this.L.mark(q), P = this.m.pet, T = this.m.toys, pan = this.pan[q.took], TL = S.P.TL, n = this.n, R = this.R, s = pan.s; q.done = o; this.dark = o.right ? 1 - q.took : 2; P.thrill(o.right ? 0.06 : 0.03); P.s.dull *= 0.93; S.events.push({ k: 'clack', p: [...pan.p], v: o.right ? 1 : 0.5 });
    if (o.right) { const h = helping(T.portion.kind, TL), kg = h.kg * 0.25; T.feed(0, 0, { ...h, kg, L: h.L * Math.cbrt(0.25) }, [pan.p[0] + R[0] * s * (0.62 * this.W + 0.18 * TL) - n[0] * 0.55 * TL, pan.p[1] - 0.05 * TL, pan.p[2] + R[2] * s * (0.62 * this.W + 0.18 * TL) - n[2] * 0.55 * TL]).sure = true; }
    S.events.push({ k: 'trial', right: o.right, les: q.les, q }); if (o.end) { this.over = o; S.events.push({ k: 'session', les: q.les, got: o.got, done: o.done }); } this.go('past');
  }
  // the keepers do the rest of this session while you look elsewhere. Says how it went
  finish(care = 0.8) { const N = this.L.s.now, left = N && N.les === this.les ? TRIALS - N.t.length : TRIALS, was = N && N.les === this.les ? N.t.reduce((a, b) => a + b, 0) : 0, P = this.m.pet, h = this.m.toys.portion; const o = this.L.run(this.les, left, care); for (let i = 0; i < o.got; i++) if (P.appetite > 0.01) P.eat(h.kg * 0.25); this.dim(); this.go('back'); this.rest = 4; return { got: o.got + was, done: !!o.last?.done }; }
}
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// n round dots of about one size, none touching, inside the panel
function scatter(n, r, rnd) { for (let shrink = 1; ; shrink *= 0.94) { const out = []; let ok = true; for (let i = 0; i < n && ok; i++) { ok = false; for (let k = 0; k < 90; k++) { const q = r * shrink * (0.86 + 0.28 * rnd()), m = 0.90 - q, x = (rnd() * 2 - 1) * m, y = (rnd() * 2 - 1) * m; if (out.every(d => hyp(d[0] - x, d[1] - y) > d[2] + q + 0.07)) { out.push([x, y, q]); ok = true; break; } } } if (ok) return out; } }
// the roomiest straight lane at depth y near a place: back behind its middle and fore in front of it, half as wide as given, and out of the kelp if it can be. Of sixteen ways to turn it and a few places
export function roomy(S, H, y, back, fore, half) {
  const TL = S.P.TL, weed = S.eco?.lives?.forest?.at ?? []; let best = null; for (const [dx, dz] of [[0, 0], [-7, -7], [7, -9], [0, -14], [-14, -12], [12, -20], [-6, -22]]) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, n = [Math.cos(a), 0, Math.sin(a)], R = [n[2], 0, -n[0]], c = [H[0] + dx, H[1] + dz]; let room = 9, bell = 9, leaf = 2.4; for (let s = -back; s <= fore; s += 0.9 * TL + 0.4) for (const w of [-1, 0, 1]) { const x = c[0] + n[0] * s + R[0] * w * half, z = c[1] + n[2] * s + R[2] * w * half; room = Math.min(room, A - Math.max(Math.abs(x), Math.abs(z)) - 1.0 * TL, S.hem([x, y, z]) - 0.5 * TL, hyp(x - RAFT[0], z - RAFT[1]) - 5 - TL); bell = Math.min(bell, hyp(x - H[0], z - H[1]) - 0.7 * TL); for (const q of weed) leaf = Math.min(leaf, hyp(x - q[0], z - q[2])); } const v = Math.min(room, 3) * 1.4 + Math.min(bell, 1.5) + leaf - hyp(dx, dz) * 0.05; if (!best || v > best.v) best = { v, n, R, c, room }; } return best;
}
