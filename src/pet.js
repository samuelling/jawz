// A white shark of your own: what she eats and burns, how she grows, what she learns, and what holds her interest.
//
// Two halves. Pet keeps her books: food, fat, growth, memory. It is plain arithmetic, runs while the page is closed, and is what
// gets saved. Mind is what she does about it in the water: it reads the books, looks around, and tells her body where to go.
// Nothing here moves her. She still has to swim there on her own muscles.
import { massOf } from './body.js';
import { DIM } from './dim.js';
import { BOWL } from './rock.js';
import { Toys, fishFor } from './toys.js';
const { A, H } = DIM, DAY = 86400, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const CLOCK = 7;                                                       // she lives a week for every day of yours
// W measured in white sharks, R in a relative, G a guess
export const FACTS = {
  liver: 0.122,       // W  liver as a share of body weight; 8.2 to 16.2% in wild sharks (Pethybridge 2014)
  eLiver: 27.3,       // W  MJ in a kilogram of liver (Pethybridge 2014)
  eLean: 4.5,         // W  MJ in a kilogram of muscle (Pethybridge 2014)
  oil: 0.61,          // W  share of the liver that is oil, middle of 51.6 to 70.4% (Pethybridge 2014)
  eFish: 7.4,         // W  MJ in a kilogram of what young sharks were fed at the Monterey Bay Aquarium, from their growth and its share of the energy (Ezcurra 2012)
  used: 0.73,         // W  share of that energy she can use; 27% was lost (Ezcurra 2012)
  stomach: 0.10,      // R  share of body weight a mako's stomach holds (Stillwell & Kohler 1982)
  empty: 2 * DAY,     // G  time for a stomach to empty to a third
  dung: 0.22,         // G  wet dung from a kilogram of fish; the energy in it is part of the 27% above
  base: 1.44,         // W  watts per kilogram to the 0.79, swimming included, from the same aquarium sharks; the exponent as in Semmens 2013
  effort: 0.22,       // G  share of the energy muscle burns that comes out as work
  birth: 1.40,        // W  smallest free-swimming sharks measured 1.25 to 1.35 m (Tricas & McCosker 1984)
  grow: { f: [6.07, 0.159], m: [4.55, 0.196] },    // W  fastest she can lengthen: k (Lmax - L) a year, from the growth curve of sharks caught off Japan (Tanaka 2011)
  quick: 1.12,        // W  the aquarium's first shark went from 1.52 to 1.94 m in 198 days, a little faster than that curve. The two after her, which this was not set by, come out within 2 cm
  starve: 0.70,       // G  share of her flesh still there when hunger kills her
  dull: 4 * DAY,      // G  your days of nothing to do that put her two thirds of the way to giving up. Past half of it she picks at her food, near the end she will not touch it
  seals: 3.0,         // W  length at which mammals join the menu (Tricas & McCosker 1984)
};
const F = FACTS, invMass = m => { let a = 0.5, b = 8; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; massOf(c) < m ? a = c : b = c; } return (a + b) / 2; };
export const TOYS = ['ball', 'kelp', 'line', 'school', 'waves'];
// dung leaving her, d.kg of it over d.T seconds, from under the root of the tail. True once it is all out
export function letGo(S, d, dt) { d.t += dt; const k = Math.min(d.kg - d.out, d.kg * dt / d.T); if (k > 0) { d.out += k; d.acc = (d.acc ?? 0) + k; if ((d.n = (d.n ?? 0) - dt) < 0) { d.n = 0.07; const sp = S.sp, i = 28 * 3, R = S.b.Rm, L = S.P.TL, g = 0.055 * L * S.P.girth; S.eco?.dung([sp.p[i] - R[1] * g, sp.p[i + 1] - R[4] * g, sp.p[i + 2] - R[7] * g], d.acc, [sp.v[i] * 0.5, sp.v[i + 1] * 0.5 - 0.08, sp.v[i + 2] * 0.5], L); d.acc = 0; } } return d.t > d.T + 0.1; }

export class Pet {
  constructor(s) { this.s = s; }
  static born(name, sex = 'f', L = F.birth, now = Date.now()) { const M = massOf(L), [Lm, k] = F.grow[sex] ?? F.grow.f, age = L < 1.6 ? 0 : Math.log((Lm - F.birth) / Math.max(0.05, Lm - L)) / k * 365 * DAY; return new Pet({ v: 1, name, sex, L, lean: M * (1 - F.liver), liver: M * F.liver, gut: 0, gutE: 0, mind: 0.35, toys: Object.fromEntries(TOYS.map(k => [k, [0, 0]])), come: 0, push: 0, fright: 1, tame: 0, spot: null, age, start: age, L0: L, born: now, last: now, fed: 0, kg: 0, rang: 0, keep: false, dull: 0, ate: age, dead: null, bowel: 0, marks: [[0, L, Math.round(M * 10) / 10]] }); }
  get body() { return this.s.lean + this.s.liver; } get mass() { return this.body + this.s.gut; } get full() { return clamp(this.s.gut / (F.stomach * massOf(this.s.L)), 0, 1.2); } get fat() { return this.s.liver / this.body; }
  // how much she wants to eat, 0 to 1. A thin shark goes on a while longer, a fat one loses interest, and one that has had nothing to do for days goes off her food
  get appetite() { return this.s.dead ? 0 : clamp((0.97 + 0.12 * ss(0.08, 0.03, this.fat) - this.full) / 0.75, 0, 1) * (1 - ss(0.14, 0.21, this.fat)) * (this.off ? ss(0.45, 0.1, this.full) * (1 - ss(0.62, 0.92, this.s.dull)) : 1); }
  get off() { return this.s.dull > 0.5; } get empty() { return !this.s.dead && this.full < 0.3 && this.fat < 0.16; }
  get rest() { return F.base * this.body ** 0.79; }                            // watts, at her usual pace
  get weeks() { return Math.max(0, this.s.liver - 0.02 * this.body) * F.eLiver * 1e6 / this.rest / (7 * DAY); }           // how long her liver would last her, in her own weeks
  get flesh() { return this.s.lean / (massOf(this.s.L) * (1 - F.liver)); }        // 1 when nothing has been burnt; she dies at F.starve
  // how many of your days she would last from here with nothing to eat
  get lasts() { const s = this.s, M = massOf(s.L), E = Math.max(0, s.liver) * F.eLiver + Math.max(0, s.lean - F.starve * M * (1 - F.liver)) * F.eLean + s.gutE * F.used; return E * 1e6 / (this.rest * 0.93) / DAY / CLOCK; }
  get girth() { return Math.sqrt(this.body / massOf(this.s.L)); }
  // oil floats and flesh does not: what she weighs in water follows from how much oil she carries
  get sink() { const o = this.fat * F.oil, ref = F.liver * F.oil, lean = (1 - ref) / (1 / 1.015 / 1025 - ref / 915), rho = 1 / ((1 - o) / lean + o / 915); return clamp(rho / 1025 - 1, 0, 0.05); }
  fit(P) { P.TL = this.s.L; P.girth = this.girth; P.sink = this.sink; }
  eat(kg, e = F.eFish) { const s = this.s; s.ate = s.age; s.gut += kg; s.gutE += kg * e; s.fed++; s.kg += kg; }
  // time passes: seconds on your clock, and any extra watts of hard swimming
  live(you, extra = 0) {
    const s = this.s; if (s.dead) return; let left = you * CLOCK; while (left > 1e-9) { const dt = Math.min(left, 1800); left -= dt; s.age += dt; const q = 1 - Math.exp(-dt / F.empty), inn = s.gutE * q * F.used, out = (this.rest + extra) * dt / 1e6; s.bowel += s.gut * q * F.dung; if (s.bowel > 0.012 * this.body) { this.passed = (this.passed || 0) + s.bowel - 0.006 * this.body; s.bowel = 0.006 * this.body; } s.gut *= 1 - q; s.gutE *= 1 - q; if (s.gut < 1e-4) s.gut = s.gutE = 0; let net = inn - out; const M = massOf(s.L), r = this.fat;
      { const [Lm, kg] = F.grow[s.sex] ?? F.grow.f, top = massOf(s.L + Math.max(0.01, Lm - s.L) * kg * F.quick * dt / (365 * DAY)) * (1 - F.liver), room = Math.max(0, top - s.lean) * F.eLean, k = clamp(F.liver * F.eLiver / (F.liver * F.eLiver + (1 - F.liver) * F.eLean) + (F.liver - r) * 9, 0.05, 0.95);
        const g = Math.min(room, Math.max(net * (1 - k), room * ss(0.08, 0.125, r) * clamp((14 * DAY - (s.age - s.ate)) / (10 * DAY), 0, 1))); if (g > 0) { s.lean += g / F.eLean; net -= g; } }      // flesh no faster than she can lengthen. Between meals she builds it out of fat she has put by, for a week or two
      if (net > 0) s.liver += net / F.eLiver;                                              // what is left over is fat
      else { const k = ss(0.02, 0.06, r); s.liver = Math.max(0, s.liver + net * k / F.eLiver); s.lean += net * (1 - k) / F.eLean; }                                    // and when nothing comes in: fat first, then flesh
      const L = invMass(s.lean / (1 - F.liver)); if (L > s.L) s.L = L;                    // she only ever gets longer
      if (s.keep) { const want = F.stomach * M * 0.5 - s.gut; if (want > 0 && this.appetite > 0.45) { s.gut += want; s.gutE += want * F.eFish; s.ate = s.age; } }                              // a year with the keepers: they feed her
      else if (s.lean < F.starve * M * (1 - F.liver)) { s.dead = { age: s.age, unfed: s.age - s.ate, bored: s.dull > 0.6 && s.age - (s.shun ?? -1e12) < 60 * DAY, you: you - left / CLOCK }; return; } }          // and nobody else does
    { const t = s.mind > 0.2 ? 1500 * Math.log(s.mind / 0.2) : 0; if (s.keep) s.dull *= Math.exp(-you / DAY); else if (you > t) s.dull = 1 - (1 - s.dull) * Math.exp(-(you - t) / F.dull); }      // once the last bit of fun has worn off, the days begin to count. Food does not mend that; only play does
    s.mind *= Math.exp(-you / 1500); for (const k in s.toys) { const t = s.toys[k], out = this.out?.has(k); t[0] *= Math.exp(-you / (out ? 1500 : 420)); t[1] *= Math.exp(-you / (out ? 9e5 : 2 * DAY)); } const m = Math.exp(-you * CLOCK / (400 * DAY)); s.come *= m; s.push *= m; s.tame *= m;
    const g = s.marks.at(-1); if (s.L - g[1] > 0.02) s.marks.push([Math.round((s.age - s.start) / DAY), Math.round(s.L * 1000) / 1000, Math.round(this.body * 10) / 10]);
  }
  // how new a thing is to her: it wears off within minutes of play, and more slowly over days
  novel(k) { const t = this.s.toys[k]; return (1 - t[0]) * (1 - t[1]); }
  play(k, dt, amt = 1) { const s = this.s, t = s.toys[k], n = this.novel(k); s.mind += (1 - s.mind) * n * amt * dt / 75; s.dull *= Math.exp(-n * amt * dt / 80); t[0] += (1 - t[0]) * amt * dt / 85; t[1] += (1 - t[1]) * amt * dt / 1300; }
  thrill(a) { this.s.mind += (1 - this.s.mind) * a; }
  // learning, one lesson at a time: the surprise is what is learned (Rescorla & Wagner)
  learn(k, got) { const s = this.s; s[k] += got ? 0.27 * (1 - s[k]) : -0.07 * s[k]; }
  place(x, z) { const s = this.s; s.spot = s.spot ? [s.spot[0] + (x - s.spot[0]) * 0.3, s.spot[1] + (z - s.spot[1]) * 0.3] : [x, z]; }
  save(now = Date.now()) { this.s.last = now; const r = (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(7) : v; return JSON.stringify(this.s, r); }
  static load(t) { try { const s = JSON.parse(t); if (!s || s.v !== 1 || !(s.L > 0.5 && s.L < 8) || !(s.lean > 0) || !(s.liver >= 0)) return null; for (const k of TOYS) s.toys[k] ??= [0, 0]; s.dull ??= 0; s.ate ??= s.age; s.dead ??= null; s.bowel ??= 0; return new Pet(s); } catch { return null; } }
  // she lived on while you were gone. Says what changed
  away(now = Date.now()) { const s = this.s, you = clamp((now - s.last) / 1000, 0, 400 * DAY), a = { you, L: s.L, M: this.body, liver: s.liver, full: this.full }, was = s.last; this.live(you); s.last = now; if (s.dead && !s.dead.at) s.dead.at = was + s.dead.you * 1000; return { ...a, dL: s.L - a.L, dM: this.body - a.M, burnt: a.liver - s.liver, died: !!s.dead }; }
}

// what she does about it
export class Mind {
  constructor(sim, pet, r = Math.random) { this.sim = sim; this.pet = pet; this.r = r; this.toys = new Toys(sim, r); this.home = [BOWL.at[0] + 6, BOWL.at[1] + 2]; this.st = 'idle'; this.t = 0; this.out = { to: [0, 0, 0], e: 0.1, burst: false, free: false, steep: 0.6, tight: 0 }; this.past = 0; this.tick = 0; this.busyWith = null; this.called = -99; this.lap = null; this.rangAt = -99; this.pushed = -99; this.done = {}; this.school = null; this.g = 0; }
  get TL() { return this.sim.P.TL; } get busy() { return this.st !== 'idle'; } go(st, o = null) { if (this.st === 'idle') this.hd = undefined; this.pn = null; this.st = st; this.t = 0; this.past = 0; this.o = o; this.ph = 0; this.miss = 0; }
  idle() { this.go('idle'); this.sim.wayT = 0; this.busyWith = null; }
  // which way she is going, less the sway of each beat, which her cord already reckons with
  head(dt) { const f = this.sim.st.f, a = Math.atan2(f[2], f[0]) + (this.sim.n.sway || 0); this.hd = this.hd === undefined ? a : this.hd + wrap(a - this.hd) * Math.min(1, dt / 0.10); }
  // steer her mouth to a point. A body this long cannot turn on the spot: while the point lies inside the circle her mouth would draw, she swims on past, and comes round again
  make(q, e, o = {}) {
    const S = this.sim, st = S.st, p = st.p, TL = this.TL, U = st.U, m = S.hunt.mouth(), g = [q[0] - m[0], q[1] - m[1], q[2] - m[2]], d = hyp(...g) || 1e-4, out = this.out, hx = Math.cos(this.hd), hz = Math.sin(this.hd), x = g[0] * hx + g[2] * hz, y = Math.abs(g[2] * hx - g[0] * hz), gh = hyp(g[0], g[2]), X = (q[0] - p[0]) * hx + (q[2] - p[2]) * hz, Y = Math.abs((q[2] - p[2]) * hx - (q[0] - p[0]) * hz), R = TL * (0.46 + 0.07 * Math.max(0, U - 1)), Rm = hyp(R, 0.42 * TL) - 0.10 * TL;
    const can = X * X + (Y - R) ** 2 > Rm * Rm, up = Math.abs(g[1]), high = up > 1.7 * Math.max(gh - 0.2 * TL, 0) + 0.25 * TL, near = d < 1.25 * TL && x > 0 && y < 0.16 * TL + x; out.burst = !!o.burst; out.e = e; out.steep = o.steep ?? 0.9; out.tight = o.tight ?? 0.8; out.free = !!o.free && d < (o.reach ?? 1.6) * TL && !this.past;
    if (!this.past) { if (!near && (!can || high && gh < 1.5 * TL)) { this.past = 1; this.pt = 0; } } else { this.pt += 1 / 120; if (can && gh > (high ? 2.2 : 1.55) * TL || this.pt > 10) this.past = 0; }
    if (this.past) { const s = clamp((q[1] - p[1]) * 0.8 / TL, -0.75, 0.75); out.to = [p[0] + hx * 9, p[1] + s * 9, p[2] + hz * 9]; out.e = Math.min(e, 0.32); out.burst = out.free = false; out.tight = 0; }
    else { const k = near ? 1 : 1.5; out.to = [p[0] + g[0] / d * 9, p[1] + g[1] / d * 9 * k, p[2] + g[2] / d * 9]; if (near) out.e = Math.min(out.e, 0.5); } this.d = d; this.ahead = x / d; return d;
  }
  // round and round a point, at a distance R and a depth y
  round(c, R, y, e, dir = 1) { const p = this.sim.st.p, dx = p[0] - c[0], dz = p[2] - c[1], d = hyp(dx, dz) || 1e-3, a = Math.atan2(dz, dx), b = a + dir * (Math.PI / 2 + clamp((d - R) / (0.8 * R), -0.8, 1.35)), out = this.out; out.to = [p[0] + Math.cos(b) * 9, p[1] + clamp((y - p[1]) / this.TL * 0.8, -0.6, 0.6) * 9, p[2] + Math.sin(b) * 9]; out.e = e; out.burst = out.free = false; out.steep = 0.6; out.tight = 0.4; return d; }
  // down, underneath, and then straight up at it with everything she has. True once she is back in the water, or has given up
  pounce(q, v, dt) {
    const S = this.sim, p = S.st.p, U = S.st.U, TL = this.TL, out = this.out, deep = Math.max(2.8 * TL, 4.2), g0 = hyp(q[0] - p[0], q[2] - p[2]); this.g += dt; if (this.pn !== 'rise') { if (this.pn !== 'dive') { this.pn = 'dive'; this.g = 0; this.flew = false; }
      const a = Math.atan2(p[2] - q[2], p[0] - q[0]), t = [q[0] + Math.cos(a) * TL * 0.8, -deep * 1.06, q[2] + Math.sin(a) * TL * 0.8], d = [t[0] - p[0], t[1] - p[1], t[2] - p[2]], l = hyp(...d) || 1; out.to = [0, 1, 2].map(i => p[i] + d[i] / l * 9); out.e = 0.45; out.steep = 1.0; out.burst = out.free = false; if (p[1] < -deep * 0.84 && g0 < 1.9 * TL || this.g > 13) { this.pn = 'rise'; this.g = 0; } return false; }
    const m = S.hunt.mouth(), d0 = hyp(q[0] - m[0], q[1] - m[1], q[2] - m[2]), k = clamp(d0 / Math.max(U, 1.5), 0, 0.9), d = [q[0] + v[0] * k - m[0], q[1] + v[1] * k * 0.5 - m[1], q[2] + v[2] * k - m[2]], l = hyp(...d) || 1; out.free = out.burst = true; out.e = 1; out.steep = 1.6; out.tight = 0; if (!(this.flew = this.flew || S.b.sub[2] < 0.4)) out.to = [0, 1, 2].map(i => p[i] + d[i] / l * 9); else { const f = S.st.f; out.e = 0.3; out.to = [p[0] + f[0] * 9, p[1] + (S.st.v[1] > 0 ? 7 : -7), p[2] + f[2] * 9]; } this.d = d0; this.ahead = 1;
    if (this.g > 7 || this.flew && S.b.sub[1] > 0.7 && S.b.sub[5] > 0.7 && S.st.v[1] < 0.2 || !this.flew && this.g > 1.2 && m[1] > q[1] - 0.05 && S.st.v[1] < 0.3) { this.pn = null; this.past = 0; return true; } return false;
  }
  snap(d) { const S = this.sim; if (!S.biteT && this.ahead > 0.3 && d / Math.max(S.st.U, 0.7) < 0.42 * Math.sqrt(this.TL / 4) + 0.05) S.biteT = 1e-6; }
  reach() { return this.sim.P.reach * 0.9 * Math.sqrt(this.TL / 4); }
  gulp(b) { const S = this.sim, P = this.pet, T = this.toys, now = T.time; b.held = 1e-6; S.biteT = Math.max(S.biteT || 0, 0.24); this.mouthful = b; P.place(b.p[0], b.p[2]); P.thrill(0.05); if (now - this.rangAt < 45) { if (this.rangBy === 'you' || P.s.come < 0.3) P.learn('come', true); if (this.rangBy === 'her') P.learn('push', true); this.rangAt = -99; } this.owed = null; S.events.push({ k: 'got', fish: b, left: P.appetite }); }
  // ---------------- what she notices ----------------
  see() { const h = this.sim.hunt, m = h.mouth(); let b = null, bd = 1e9; for (const f of this.toys.fish) { if (f.held || !f.wet || f.floor) continue; const d = hyp(f.p[0] - m[0], f.p[1] - m[1], f.p[2] - m[2]), c = 0.8 * Math.exp(-(h.clear.c + 0.01) * d); if (c < 0.05 || d > 60 * f.L + 8) continue; if (d < bd) { bd = d; b = f; } } return b; }
  heard(x, z) { this.sound = { p: [x, z], t: this.toys.time }; }
  ring(by) { const P = this.pet, S = this.sim, T = this.toys, now = T.time; if (this.owed && now - this.owed.t > 12) P.learn(this.owed.k, false); this.owed = { k: by === 'you' ? 'come' : 'push', t: now }; this.rangAt = now; this.rangBy = by; if (by === 'her') { P.s.rang++; this.pushed = now; P.thrill(0.04); return; }
    const near = hyp(S.st.p[0] - T.bell.at[0], S.st.p[2] - T.bell.at[1]); if (P.s.come < 0.22 && P.s.fright > 0.45 && near < 14 && this.st !== 'eat') { P.s.fright *= 0.55; S.scare = 1.1; const d = [S.st.p[0] - T.bell.p[0], S.st.p[2] - T.bell.p[2]], l = hyp(...d) || 1, m = A - 4; S.way = [clamp(S.st.p[0] + d[0] / l * 9, -m, m), S.st.p[1] - 1.5, clamp(S.st.p[2] + d[1] / l * 9, -m, m)]; S.wayT = 5; S.pace = 0.3; this.go('idle'); S.events.push({ k: 'startled' }); return; }
    P.s.fright *= 0.7; if (this.r() < 0.25 + P.s.come * 1.3 && P.s.come > 0.2) { this.called = now; if (this.st !== 'eat') this.go('come'); S.events.push({ k: 'coming' }); } }
  // a hand on her side. New sharks bolt from it; with gentle repeats she lets you
  touch(p) { const P = this.pet, S = this.sim, now = this.toys.time; if (now - (this.felt ?? -9) < 1.2) return null; this.felt = now; if (this.r() > P.s.tame + 0.05) { P.s.tame += 0.13 * (1 - P.s.tame); S.scare = 0.8; const f = S.st.f, a = Math.atan2(f[2], f[0]) + (this.r() < 0.5 ? 0.8 : -0.8), m = A - 4; S.way = [clamp(S.st.p[0] + Math.cos(a) * 7, -m, m), clamp(S.st.p[1] - 1.2, -H + 2, -1.5), clamp(S.st.p[2] + Math.sin(a) * 7, -m, m)]; S.wayT = 4; S.pace = 0.25; this.go('idle'); S.events.push({ k: 'flinch' }); return 'flinch'; } P.s.tame += 0.05 * (1 - P.s.tame); P.thrill(0.10); P.s.dull *= 0.88; S.events.push({ k: 'petted' }); this.lean = 2.2; return 'petted'; }
  // ---------------- making up her mind, four times a second ----------------
  choose() {
    const S = this.sim, P = this.pet, T = this.toys, now = T.time, want = P.appetite, hungry = want > 0.35; if (S.mode !== 'roam' || S.scare > 0 || this.mouthful || P.s.dead) return; const eating = this.st === 'eat';
    if (want > (eating ? 0.02 : 0.08)) { const f = this.see(); if (f && (!eating || f !== this.o)) { this.go('eat', f); return; } } else if (!eating && P.off && P.empty && P.s.dull > 0.6 && this.see()) { if (P.s.age - (P.s.shun ?? -1e12) > DAY / 4) S.events.push({ k: 'shun' }); P.s.shun = P.s.age; } if (eating) return;
    if (T.line && !(T.line.gone > 0) && this.st !== 'line' && (P.novel('line') > 0.25 || hungry) && (hungry || P.s.mind < 0.93)) { const l = T.line.p, d = hyp(l[0] - S.st.p[0], l[1] - S.st.p[1], l[2] - S.st.p[2]); if (d < 30) { this.go('line'); return; } }
    if (this.st !== 'idle') return; if (now - this.called < 25 && now - this.called > 0) { this.go('come'); return; }
    if (hungry && T.bell && P.s.push > 0.3 && now - this.pushed > 14 + 30 * (1 - P.s.push) && this.r() < P.s.push * 0.22) { this.go('push'); return; }
    let best = null, bv = 0.42; for (const k of ['ball', 'kelp', 'school']) { if (!(k === 'school' ? this.chase : T[k])) continue; const v = P.novel(k) * (1 - 0.35 * want) * (k === this.busyWith ? 1.1 : 1); if (v > bv) { bv = v; best = k; } } if (best && this.t > 1.5 && P.s.mind < 0.97) { if (this.busyWith !== best) S.events.push({ k: 'notice', toy: best }); this.busyWith = best; this.go(best); return; }
    if (T.bell && P.s.come > 0.35 && hungry && now - this.pushed > 40 && this.r() < 0.012) { this.go('push'); return; }                                  // a thing that has meant food is worth a nudge
  }
  // ---------------- doing it ----------------
  lead(dt) {
    const S = this.sim, st = S.st, p = st.p, f = st.f, U = st.U, TL = this.TL, T = this.toys, P = this.pet, out = this.out, now = T.time; this.t += dt; this.head(dt); out.free = out.burst = false; out.tight = 0; out.steep = 0.6; const e = P.appetite;
    if (this.st === 'eat') { const b = this.o; if (!b || b.held || b.gone || !T.fish.includes(b) || b.floor || this.t > 45) { this.idle(); return out; } const h = 0.25 + 0.45 * ss(0.15, 0.9, e), lead = clamp((this.d ?? 3) / Math.max(U, 0.8), 0, 1.5), q = [b.p[0] + b.v[0] * lead, Math.min(b.p[1] + b.v[1] * lead, -0.12 * TL), b.p[2] + b.v[2] * lead], far = hyp(q[0] - p[0], q[2] - p[2]) > 3.2 * TL, d = this.make(q, this.past ? 0.3 : far ? h + 0.12 : h * 0.8, { burst: far && e > 0.55, free: true, steep: 1.1, tight: 1 }); this.snap(d); const g = hyp(...S.hunt.mouth().map((v, i) => v - b.p[i])); if (g < this.reach() && this.ahead > -0.2) { this.gulp(b); this.idle(); } return out; }
    if (this.st === 'line') { const l = T.line; if (!l || this.t > 60 || P.novel('line') < 0.12 && e < 0.3) { this.idle(); return out; } if (l.gone > 0) { this.round([l.goal[0], l.goal[2]], 2.2 * TL, clamp(l.goal[1], -12, -1.4 * TL), 0.12, this.side ??= 1); return out; } const y = T.y(l.p[0], l.p[2]), up = l.p[1] - y, w = Math.max(P.novel('line'), e), g0 = hyp(l.p[0] - p[0], l.p[2] - p[2]);
      if (up > 0.15 * TL || this.pn) { if (this.pounce(l.p, l.v, dt) || up < -0.1 && this.pn === 'dive') this.pn = null; if (this.pn === 'rise' && this.d / Math.max(U, 1) < 0.4 && !S.biteT) S.biteT = 1e-6; }       // held above the water: down, under it, and up
      else { const lead = clamp((this.d ?? 3) / Math.max(U, 1.2), 0, 0.8), d = this.make([0, 1, 2].map(i => l.p[i] + l.v[i] * lead * (i === 1 ? 0.5 : 1)), this.past ? 0.4 : 0.45 + 0.5 * w, { burst: w > 0.5 && g0 > 1.2 * TL, free: true, steep: 1.2, tight: 1, reach: 3 }); this.snap(d); }
      P.play('line', dt, 0.8); const g = hyp(...S.hunt.mouth().map((v, i) => v - l.p[i])); if (g < this.reach() * 1.15 && S.biteT) { const b = { kg: l.kg, name: l.name, L: l.L, p: l.p, v: [0, 0, 0], f: l.f, wet: true, t: 0 }; T.fish.push(b); l.gone = 3.2; l.p = [...l.p]; if (e > 0.02) { this.gulp(b); } else { b.sink = 0.2; b.a = 0; b.spin = 1; } P.thrill(0.10); S.events.push({ k: 'snatched', up: S.sp.p[1] }); } return out; }
    if (this.st === 'come' || this.st === 'push') { const b = T.bell; if (!b || this.t > 40) { this.idle(); return out; } const near = hyp(p[0] - b.p[0], p[2] - b.p[2]); if (this.st === 'come' && near < 3.2 * TL || this.ph === 1) { this.ph = 1; this.g += dt; this.round([b.at[0], b.at[1]], 1.7 * TL, b.p[1] - 0.25 * TL, 0.14, this.side ??= this.r() < 0.5 ? -1 : 1); if (this.g > 7 && e > 0.3 && P.s.come > 0.3 && this.r() < dt * 0.4) this.go('push'); if (this.g > 22) { this.g = 0; this.called = -99; this.idle(); } return out; } if (this.st === 'come') { this.g = 0; this.make([b.p[0], b.p[1] - 0.1, b.p[2]], 0.42 + 0.3 * e, { burst: near > 6 * TL && e > 0.5 }); return out; }
      this.make([b.p[0] + b.v[0] * 0.3, b.p[1], b.p[2] + b.v[2] * 0.3], 0.24, { free: true, tight: 1 }); if (now - b.rung < 0.2 && this.rangBy === 'her') { this.g = 0; this.idle(); this.called = -99; } return out; }
    if (this.st === 'ball') { const b = T.ball; if (!b || P.novel('ball') < 0.28 || this.t > 170) return this.tire('ball'); const near = hyp(p[0] - b.p[0], p[2] - b.p[2]); if (near < 5 * TL) P.play('ball', dt);
      if (!this.ph) { this.make([b.p[0], -1.1 * TL, b.p[2]], 0.38 + 0.25 * P.novel('ball')); if (near < 2.6 * TL) { this.ph = 'look'; this.g = 0; this.side = this.r() < 0.5 ? -1 : 1; this.laps = P.s.toys.ball[1] < 0.05 && !this.done.ball ? 1.25 : 0.45; } }                                  // the first time she goes round it before she touches it
      else if (this.ph === 'look') { this.round([b.p[0], b.p[2]], 1.45 * TL, -0.75 * TL, 0.16, this.side); if (near < 2.6 * TL) this.g += dt * U / (1.45 * TL * 6.283); if (this.g > this.laps || this.t > 40) { this.done.ball = true; this.start(b); } }
      else if (this.ph === 'nose') { this.g += dt; this.make([b.p[0] + b.v[0] * 0.35, b.p[1] - b.r * 0.9, b.p[2] + b.v[2] * 0.35], 0.34, { free: true, tight: 1, steep: 1.1, reach: 2.2 }); if (b.hits !== this.h0 || this.g > 14) { if (b.hits !== this.h0) P.thrill(0.05 * P.novel('ball')); this.ph = 'off'; this.g = 0; } }
      else if (this.ph === 'punt') { const up = this.pounce(b.p, b.v, dt); if (this.pn === 'rise' && this.d < 0.5 * TL && !S.biteT && this.r() < dt * 5) S.biteT = 1e-6; if (b.hits !== this.h0 && !this.got) { this.got = true; P.thrill(0.10 * P.novel('ball')); } if (up) { this.ph = 'off'; this.g = 0; } }
      else { this.g += dt; const l = hyp(f[0], f[2]) || 1; out.to = [p[0] + f[0] / l * 9, p[1] + clamp((-1.3 * TL - p[1]) / TL, -0.8, 0.8) * 7, p[2] + f[2] / l * 9]; out.e = 0.2; if (near > 2.6 * TL || this.g > 6) { this.side = this.r() < 0.5 ? -1 : 1; this.laps = 0.35; if (this.r() < 0.35) { this.ph = 'look'; this.g = 0; } else this.start(b); } } return out; }
    if (this.st === 'kelp') { const K = T.kelp; if (!K || P.novel('kelp') < 0.28 || this.t > 170) return this.tire('kelp'); const c = Math.cos(K.yaw), s = Math.sin(K.yaw), nx = -s, nz = c, dx = p[0] - K.at[0], dz = p[2] - K.at[1], off = dx * nx + dz * nz, near = hyp(dx, dz); if (near < 5 * TL) P.play('kelp', dt, 0.55 + 0.9 * K.rub);
      if (this.ph !== 'thru' && this.ph !== 'out') { this.ph = 'thru'; this.way1 = off > 0 ? -1 : 1; { const k = Math.floor(K.n * (0.2 + 0.6 * this.r())); this.lane = K.root[k][0] * c + K.root[k][1] * s; } this.deep = -(0.45 + 0.35 * this.r()) * Math.min(KD(K), 2.2 * TL); }
      const L = [K.at[0] + c * this.lane, this.deep, K.at[1] + s * this.lane]; if (this.ph === 'thru') { const d = this.make([L[0] + nx * this.way1 * 0.8 * TL, L[1], L[2] + nz * this.way1 * 0.8 * TL], near > 4 * TL ? 0.42 : 0.17, { tight: 0.9 }); if (off * this.way1 > 0.55 * TL || d < 0.4 * TL) { this.ph = 'out'; this.g = 0; } }                       // through the strands, slowly, so that they drag along her
      else { this.g += dt; const l = hyp(f[0], f[2]) || 1; out.to = [p[0] + f[0] / l * 9, p[1] + clamp((this.deep - p[1]) / TL, -0.5, 0.5) * 6, p[2] + f[2] / l * 9]; out.e = 0.16; if (near > 2.5 * TL || this.g > 7) this.ph = 0; } return out; }
    if (this.st === 'school') { const c = this.school; if (!c || !this.chase || P.novel('school') < 0.28 || this.t > 140) return this.tire('school'); const d = hyp(c[0] - p[0], c[1] - p[1], c[2] - p[2]); if (d < 9) P.play('school', dt, 1.1); if (this.ph !== 'by') { this.make(c, d > 12 ? 0.5 : 0.85, { burst: d < 11, steep: 1.0, R: 0.9 }); if (d < 1.6 * TL) { this.ph = 'by'; this.g = 0; } } else { this.g += dt; const l = hyp(f[0], f[2]) || 1; out.to = [p[0] + f[0] / l * 9, p[1] + clamp((c[1] - p[1]) / 6, -0.4, 0.4) * 8, p[2] + f[2] / l * 9]; out.e = 0.4; if (this.g > 3.2) this.ph = 0; } return out; }
    this.idle(); return out;
  }
  // a nudge or a rush from below, whichever takes her
  start(b) { this.h0 = b.hits; this.got = false; this.g = 0; this.past = 0; this.pn = null; this.ph = this.r() < 0.38 ? 'punt' : 'nose'; }
  tire(k) { this.sim.events.push({ k: 'tired', toy: k }); this.idle(); this.t = -6; return this.out; }
  // nothing in particular to do: how she idles is how she feels
  get mood() { const P = this.pet, w = P.appetite; return P.flesh < 0.93 && P.fat < 0.06 ? 'starving' : P.fat < 0.045 ? 'thin' : P.off && P.full < 0.6 ? 'off' : w > 0.5 ? 'hungry' : P.s.mind < 0.22 ? 'bored' : P.full > 0.8 ? 'full' : 'content'; }
  wander() {
    const S = this.sim, P = this.pet, TL = this.TL, r = this.r, p = S.st.p, m = A - 1.2 * TL - 1, H0 = this.home, mood = this.mood, now = this.toys.time, snd = this.sound && now - this.sound.t < 12 && P.appetite > 0.1 ? this.sound : null; let x, y, z, pace = 0.06, T = 18;
    if (snd) { x = snd.p[0]; z = snd.p[1]; y = -1.6 * TL; pace = 0.35; T = 5; }                                                       // something splashed: over she goes
    else if (mood === 'starving') { const B = BOWL.at, a = r() * 6.283; x = B[0] + Math.cos(a) * Math.min(3.4, 2 * TL); z = B[1] + Math.sin(a) * Math.min(2.2, 1.5 * TL); y = BOWL.y + 0.9 + 0.7 * TL; pace = 0; T = 14; }                                       // spent: she hangs low over the reef, barely moving
    else if (mood === 'hungry' || mood === 'thin') { const c = P.s.spot ?? H0, a = Math.atan2(p[2] - c[1], p[0] - c[0]) + (this.dir ??= r() < 0.5 ? -1 : 1) * (0.9 + 0.5 * r()), q = (2.2 + 2.2 * r()) * TL; x = c[0] + Math.cos(a) * q; z = c[1] + Math.sin(a) * q; y = -(0.8 + 0.7 * r()) * TL; pace = mood === 'hungry' ? 0.10 + 0.10 * r() : 0.04; T = 9; }                       // close to the top, where the last fish came from
    else if (mood === 'bored' || mood === 'off') { const l = this.lap ??= { a: r() * 6.283, i: 0 }; l.i ^= 1; const s = l.i ? 1 : -1; x = H0[0] + Math.cos(l.a) * 4.5 * TL * s; z = H0[1] + Math.sin(l.a) * 4.5 * TL * s; y = -2.2 * TL; pace = 0.09; T = 40; }                                       // the same lap, over and over
    else if (S.rock && r() < (mood === 'full' ? 0.55 : 0.62)) { this.lap = null; const B = BOWL.at, a = Math.atan2(p[2] - B[1], p[0] - B[0]) + (this.dir ??= r() < 0.5 ? -1 : 1) * (0.7 + 0.6 * r()), edge = r() < 0.45; if (r() < 0.12) this.dir *= -1; x = B[0] + Math.cos(a) * (edge ? 15 + 2 * TL : 3 + 8 * r()); z = B[1] + 2 + Math.sin(a) * (edge ? 11 + 1.6 * TL : 2 + 6 * r()); const top = S.rock.top(x, z); y = top > -20 ? top + 0.9 + (0.55 + 0.7 * r()) * TL : -(10 + 5 * r()); pace = mood === 'full' ? 0.0 : 0.02 + 0.10 * r() ** 2; T = 20; }      // along the reef, or out round its edge
    else { this.lap = null; const a = r() * 6.283, q = (mood === 'full' ? 4 : 9) * TL * Math.sqrt(r()) + 2; x = H0[0] + Math.cos(a) * q; z = H0[1] + Math.sin(a) * q; y = mood === 'full' ? -(3.5 + 1.5 * r()) * TL : -(1 + 3.6 * r() ** 1.3) * TL; pace = mood === 'full' ? 0.0 : 0.03 + 0.13 * r() ** 2; T = 16; }
    S.way = [clamp(x, -m, m), clamp(y, -H + TL, -0.6 * TL), clamp(z, -m, m)]; S.wayT = T; S.pace = pace;
  }
  // a new meal moves the last one along: within a minute of eating she lets go what is ready, in a cloud behind her
  relieve(dt) {
    const P = this.pet, S = this.sim, now = this.toys.time; if (this.owed && now - this.owed.t > 45) { P.learn(this.owed.k, false); this.owed = null; }          // a bell that brought no fish means a little less next time
    if (this.drop) { if (letGo(S, this.drop, dt)) this.drop = null; return; }
    if (P.s.dead || P.s.bowel < 0.0016 * P.body || now - (this.went ?? -99) < 45 || this.mouthful) return; const since = now - (this.meal ?? -999), p = since > 7 && since < 70 ? 0.07 : P.s.bowel > 0.0085 * P.body ? 0.01 : 0; if (this.r() < p * dt) { const kg = Math.min(P.s.bowel, 0.006 * P.body); P.s.bowel -= kg; this.went = now; this.drop = { t: 0, T: 1.3 + 1.1 * this.r(), kg, out: 0 }; S.events.push({ k: 'dung', kg }); }
  }
  // ---------------- one step ----------------
  step(dt) {
    const S = this.sim, T = this.toys; T.step(dt); const b = this.mouthful; if (b) { const m = S.hunt.mouth(), R = S.b.Rm, F_ = [R[0], R[3], R[6]], k = clamp((b.held - 0.25) / 0.5, 0, 1); for (let i = 0; i < 3; i++) { b.p[i] = m[i] + F_[i] * b.L * (0.12 - 0.55 * k); b.f[i] += (-F_[i] - b.f[i]) * Math.min(1, dt * 14); } if (b.held > 0.75) { b.gone = true; this.mouthful = null; const loss = b.kg * 0.05; this.pet.eat(b.kg - loss); this.meal = T.time; S.eco?.spill(S.hunt.mouth(), loss, S.st.v); S.events.push({ k: 'ate', fish: b.name, kg: b.kg }); if (this.pet.appetite < 0.02) S.events.push({ k: 'full' }); } }
    this.relieve(dt); if (this.lean > 0) this.lean -= dt; if (T.line) { const w = this.pet; if (this.st === 'line') w.out?.add('line'); } this.st === 'idle' && (this.t += dt); if ((this.tick -= dt) < 0) { this.tick = 0.25; this.choose(); this.pet.out = new Set(['ball', 'kelp', 'line'].filter(k => T[k])); if (this.chase) this.pet.out.add('school'); }
    if (S.sl.amp > 0.7 && S.mode === 'roam') this.pet.play('waves', dt, Math.min(1, S.sl.amp / 2)); if (this.sound && S.wayT > 6 && this.st === 'idle' && T.time - this.sound.t < 0.3) S.wayT = 0;
  }
}
const KD = K => K.seg * (12) * 0.9;
