// The little reef's household: who lives there, what they eat, and how their numbers go up and down.
//
// It runs on her clock, a week for every day of yours. Food comes from three places: sunlight and what the water brings in, which keep
// a thin reef going; what she drops, leaves and passes, which makes it rich; and, if it comes to that, her body. Animals that find
// food fill up and breed, those that find none waste away. While the page is open each one is a creature of its own that has to
// walk or swim to its dinner. While it is closed the same books are kept by numbers alone.
import { DIM } from './dim.js';
import { BOWL } from './rock.js';
const { A, H } = DIM, DAY = 86400, clamp = (x, a, b) => x < a ? a : x > b ? b : x, hyp = Math.hypot, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CLOCK = 7;
// kg: weight of a grown one. need, bite: food it uses, and the most it can eat, in a day of the reef's, as a share of its weight. nat: how many the
// reef keeps by itself, on sunlight and what drifts in. cap: how many there is room for. v: walking pace, metres a second. Sizes and appetites are rough figures for such animals, not measurements of these
export const KINDS = {
  crab: { kg: 0.35, need: 0.014, bite: 0.12, nat: 11, cap: 40, v: 0.16, one: 'crab' }, star: { kg: 0.09, need: 0.008, bite: 0.08, nat: 14, cap: 44, v: 0.035, one: 'star' }, urchin: { kg: 0.06, need: 0.010, bite: 0.04, nat: 42, cap: 110, v: 0.006, one: 'urchin' },
  gar: { kg: 0.45, need: 0.018, bite: 0.095, nat: 5, cap: 14, v: 0.7, one: 'orange fish' }, fish: { kg: 0.07, need: 0.026, bite: 0.135, nat: 36, cap: 100, v: 1.0, one: 'small fish' } };
const WALK = ['urchin', 'star', 'crab'], SWIM = ['gar', 'fish'], ALL = [...WALK, ...SWIM], RATE = CLOCK / DAY;
export const FRESH = () => ({ v: 1, t: 0, kelp: 0.55, turf: 0.5, coral: 0.45, fert: 0.15, rot: 0.1, n: { crab: 12, star: 15, urchin: 42, gar: 5, fish: 38 }, e: { crab: 0.6, star: 0.6, urchin: 0.6, gar: 0.6, fish: 0.6 }, jaws: [], body: null, given: 0, at: [...BOWL.at] });

export class Eco {
  constructor(sim, rock, r = Math.random, s = null) {
    this.sim = sim; this.rock = rock.net(); this.r = r; this.s = s ?? FRESH(); this.settle(); this.items = []; this.walk = []; this.swim = []; this.fl = []; this.mk = []; this.time = 0; this.ban = 0; this.plan(); this.crowd(true); if (this.s.body) this.lay(this.s.body);
  }
  static load(t) { try { const s = JSON.parse(t), f = FRESH(); if (!s || s.v !== 1 || !(s.n?.crab >= 0) || !(s.kelp >= 0)) return null; s.at ??= [3, 28]; for (const k in f) s[k] ??= f[k]; for (const k of ALL) { if (!(s.n[k] >= 0)) s.n[k] = f.n[k]; if (!(s.e[k] >= 0)) s.e[k] = 0.6; } return s; } catch { return null; } }
  save(now = Date.now()) { const s = this.s; s.last = now; for (const k of ALL) { const g = (k === 'gar' || k === 'fish' ? this.swim : this.walk).filter(q => q.k === k); if (g.length) s.e[k] = g.reduce((a, q) => a + q.e, 0) / g.length; } return JSON.stringify(s, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v); }
  // the rock has been moved and reshaped since the first reefs were kept: what lay on the old one goes along, and comes to rest on the new
  settle() { const s = this.s, dx = BOWL.at[0] - s.at[0], dz = BOWL.at[1] - s.at[1]; s.at = [...BOWL.at]; if (hyp(dx, dz) < 0.01) return; const lay = (p, r) => { for (let i = 0; i + 2 < p.length; i += 3) { p[i] = clamp(p[i] + dx, -A + 2, A - 2); p[i + 2] = clamp(p[i + 2] + dz, -A + 2, A - 2); const t = this.rock.top(p[i], p[i + 2]); if (Math.abs(t - BOWL.y) > 0.4 || p[i + 1] < t) p[i + 1] = Math.max(t, -H) + r; } }; if (s.body?.pose?.p) lay(s.body.pose.p, 0.07 * (s.body.L ?? 2)); for (const j of s.jaws) if (j.p) lay(j.p, 0.02); }
  // ---------------- where things can live ----------------
  plan() { const { P, N, C, count } = this.rock, top = this.top = [], nook = this.nook = [], shelf = this.shelf = []; for (let i = 0; i < count; i++) { const y = P[i * 3 + 1], ny = N[i * 3 + 1]; if (y < -27 || ny < 0.1) continue; const b = C[i * 4 + 2] / 255, sand = C[i * 4 + 3] / 255; if (y > -16 && ny > 0.55) top.push(i); if (b < 0.75 && y > -20) nook.push(i); if (ny > 0.7 && sand < 0.3 && y > -15) shelf.push(i); } }
  spot(k) { const L = k === 'urchin' ? this.nook : this.top; return L[this.r() * L.length | 0]; }
  // the right number of creatures of each kind: new ones start small, near their own; the hungriest go first
  crowd(all) {
    const { P } = this.rock, r = this.r; for (const k of ALL) { const list = SWIM.includes(k) ? this.swim : this.walk, mine = list.filter(q => q.k === k), want = Math.round(this.s.n[k]); let n = mine.length; while (n < want) { n++; const size = all ? 0.55 + 0.45 * r() : 0.35, e = clamp((all ? this.s.e[k] + (r() - 0.5) * 0.4 : 0.7), 0.05, 1), mum = !all && mine[r() * mine.length | 0]; if (list === this.walk) { const v = mum ? mum.a : this.spot(k), j = v * 3; list.push({ k, e, size, a: v, b: v, t: 0, len: 1, home: v, p: [P[j], P[j + 1], P[j + 2]], n: [0, 1, 0], f: [1, 0, 0], h: r() * 6.283, st: 'rest', wait: r() * 20, food: null, ph: r() * 6.283, go: 0, seed: r() }); } else { const v = this.spot(k), j = v * 3, up = k === 'gar' ? 0.5 + 0.9 * r() : 1.2 + 2.6 * r(), p = [P[j], P[j + 1] + up, P[j + 2]]; list.push({ k, e, size, home: v, up, p, v: [0.1, 0, 0], roll: 0, food: null, fl: null, ph: r() * 6.283, seed: r(), look: r(), dash: 0 }); } }
      while (n > want && mine.length) { n--; mine.sort((a, b) => b.e - a.e); const q = mine.pop(); list.splice(list.indexOf(q), 1); this.s.rot += KINDS[k].kg * q.size * 0.5; } }
  }
  // ---------------- the books ----------------
  // you: seconds of yours. open: the animals are out there feeding themselves; otherwise what they would have found is worked out here
  live(you, open = false) {
    const s = this.s; let left = you * CLOCK; while (left > 1e-9) { const dt = Math.min(left, 0.1 * DAY); left -= dt; const d = dt / DAY; s.t += dt; const plank = 0.55 + 0.45 * s.kelp;
      if (!open) { let mouths = 0; for (const k of ALL) mouths += s.n[k] * KINDS[k].kg * KINDS[k].bite * clamp(1.15 - s.e[k], 0, 1); for (const f of this.items) { const share = this.items.length ? 1 / this.items.length : 1, eat = Math.min(f.kg, (mouths * share * Math.min(1, f.kg / 0.3 + 0.2) + f.kg * 0.02) * d); this.bite(f, eat); const kg = eat / Math.max(1e-9, mouths); for (const k of ALL) s.e[k] = clamp(s.e[k] + kg * KINDS[k].bite * clamp(1.15 - s.e[k], 0, 1) / 0.25, 0, 1); } }
      const rot = Math.min(s.rot, (0.10 + 0.5 * s.rot) * d); s.rot -= rot; s.fert += rot * 0.10; s.fert *= Math.exp(-d / 9);
      for (const k of ALL) { const K = KINDS[k], env = Math.min(1.12, K.nat * (k === 'urchin' ? clamp(s.kelp * 1.5 + s.turf * 0.4, 0.22, 1.1) : k === 'fish' ? plank + 0.15 : 0.85 + 0.3 * s.turf) / Math.max(1, s.n[k])), crumbs = rot * (k === 'star' || k === 'crab' ? 1.2 : 0.3) / Math.max(1, s.n[k] * K.kg), net = (K.need * (env - 1) * d + crumbs * 0.25) / 0.25; s.e[k] = clamp(s.e[k] + net, 0, 1); const n = s.n[k], room = 1 - n / K.cap; s.n[k] = clamp(n + n * d * (0.055 * ss(0.5, 0.95, s.e[k]) * room - 0.050 * ss(0.28, 0.0, s.e[k])) - (k === 'urchin' ? n * d * 0.004 * (s.n.star / 20) : 0), k === 'gar' ? 2 : 5, K.cap); if (open) for (const q of k === 'gar' || k === 'fish' ? this.swim : this.walk) if (q.k === k) { q.e = clamp(q.e + net, 0, 1); q.size = Math.min(1, q.size + d * 0.016 * q.e); } }
      // kelp grows on sunlight and what is dissolved in the water. Urchins live on the pieces it sheds; when those run short they walk out and eat the plants themselves
      const drift = s.kelp * 0.9, want = s.n.urchin / KINDS.urchin.cap, out = this.ban = ss(0.05, 0.40, want - drift); s.kelp = clamp(s.kelp + d * (0.075 * s.kelp * (1 - s.kelp) * (0.35 + 0.65 * ss(0, 0.6, s.fert)) - 0.055 * out * want) + d * 0.002 * (1 - s.kelp), 0.02, 1); s.turf = clamp(s.turf + d * (0.05 * (ss(0, 0.8, s.fert) * 0.9 + 0.15 - s.turf) - 0.03 * out), 0.03, 1); s.coral = clamp(s.coral + d * 0.012 * ((0.25 + 0.75 * ss(0, 0.5, s.fert)) * (1 - 0.35 * ss(0.8, 1.6, s.fert)) - s.coral), 0.08, 1); }
    this.items = this.items.filter(f => f.body || f.kg > 0.002 * f.kg0 && !(f.bare > 90)); const b = s.body; if (b) this.waste(b, you * RATE);
  }
  // somebody eats some of it
  bite(f, kg) { kg = Math.min(kg, f.kg); f.kg -= kg; if (f.body) { f.body.kg = f.kg; } this.s.rot += kg * 0.05; return kg; }
  // flesh first, then the soft skeleton: a shark's is cartilage, and goes too. The jaws, hard with mineral, and the teeth stay
  waste(b, d) { if (b.kg < 0.02 * b.kg0) { b.kg = 0; b.bare = (b.bare ?? 0) + d; if (b.bare > 21) { const j = b.pose; this.s.jaws.push({ name: b.name, L: b.L, p: j.p.slice(0, 3), f: j.f, u: j.u, t: this.s.t }); if (this.s.jaws.length > 5) this.s.jaws.shift(); this.s.body = null; this.items = this.items.filter(f => f.body !== b); this.sim.events.push({ k: 'jaws', name: b.name }); } } }
  // about how many of your days until only the jaws are left: a steady appetite, and rot that takes a share of what there is
  eats(b) { return 5.9 * Math.log(1 + 0.17 * b.kg / 3) + 3; }
  // ---------------- things that come down to it ----------------
  // a dead fish, or part of one, comes to rest at p
  land(p, kg, L, kind = 'fish', f = [1, 0, 0]) { const v = this.rock.near(p[0], p[1], p[2], 2), it = { p: [...p], kg, kg0: kg, L, kind, f, v, t: 0, D: v < 0 ? null : this.rock.field([v], 26), who: 0, seed: this.r() }; if (v >= 0) { const j = v * 3; it.n = [this.rock.N[j], this.rock.N[j + 1], this.rock.N[j + 2]]; } else it.n = [0, 1, 0]; this.items.push(it); this.s.given += kg; if (this.items.length > 14) { const o = this.items.find(q => !q.body); if (o) { this.s.rot += o.kg; this.items.splice(this.items.indexOf(o), 1); } } return it; }
  // her body, once it has come to rest. pose: 13 points along her, which way she faces and which way is up for her
  lay(b) { this.items = this.items.filter(f => !f.body); this.s.body = b; const v = []; for (let i = 0; i < 13; i += 2) { const q = this.rock.near(b.pose.p[i * 3], b.pose.p[i * 3 + 1], b.pose.p[i * 3 + 2], 2); if (q >= 0) v.push(q); } this.items.push({ body: b, kind: 'body', p: b.pose.p.slice(18, 21), kg: b.kg, kg0: b.kg0, L: b.L, n: [0, 1, 0], f: b.pose.f, v: v[0] ?? -1, D: v.length ? this.rock.field(v, 34) : null, t: 0, who: 0, seed: 0.5 }); }
  // small stuff in the water: crumbs of a meal (0) or dung (1)
  crumb(p, kg, n, kind = 0, v = [0, 0, 0], sp = 0.12) { for (let i = 0; i < n; i++) { const g = () => (this.r() + this.r() - 1) * sp; this.fl.push({ p: [p[0] + g(), p[1] + g(), p[2] + g()], v: [v[0] + g(), v[1] + g(), v[2] + g()], kg: kg / n, kind, w: (kind ? 0.05 : 0.035) + 0.07 * this.r(), s: Math.cbrt(kg / n / 900) * (kind ? 1.5 : 1.7), t: 0, a: this.r() * 6.283, seed: this.r() }); } while (this.fl.length > 220) this.sink(this.fl.shift()); }
  // what falls out of her mouth, with a little blood
  spill(p, kg, v) { this.crumb(p, kg, Math.min(26, 4 + Math.round(12 * Math.cbrt(kg))), 0, [v[0] * 0.35, v[1] * 0.35, v[2] * 0.35], 0.10 + 0.10 * Math.cbrt(kg)); const s = 0.05 + 0.10 * Math.cbrt(kg); this.cloud(p, [v[0] * 0.3, v[1] * 0.3, v[2] * 0.3], s, s * s * 2.2e-4, 0); }
  // dung: a cloud that hangs, and flakes that sink
  dung(p, kg, v, L) { const s = 0.030 * L * (0.8 + 0.5 * this.r()); this.cloud(p, v, s, s * s * 6e-4, 1); this.crumb(p, kg, 2, 1, v, 0.02 * L); }
  // murk in the water: 0 blood, 1 dung
  cloud(p, v, s, b, kind) { this.mk.push({ p: [...p], o: [...p], v: [...v], s, b, kind, t: 0, k: this.r() }); if (this.mk.length > 90) this.mk.shift(); }
  sink(f) { if (f.kg > 0.12 && !f.kind) { this.land(f.p, f.kg, f.s * 2.2, 'scrap'); return; } this.s.rot += f.kg; if (f.kind) this.s.fert += f.kg * 0.35; }
  // what she passes while nobody is looking goes the same way
  waste_(kg) { this.s.rot += kg * 0.6; this.s.fert += kg * 0.4 * 0.35; }
  // ---------------- one step, page open ----------------
  // k: how much faster than usual they move, for a week that goes by in seconds
  step(dt, k = 1) {
    this.time += dt; const S = this.sim, R = this.rock, { P, N, at, adj, len } = R, r = this.r, she = S.st.p, sp = S.sp.p, live = S.look !== false, quick = k > 1; if ((this.beat = (this.beat ?? 0) - dt) < 0) { this.beat = 0.8; this.crowd(); } for (const f of this.items) { f.t += dt; f.who = 0; if (!quick) this.bite(f, f.kg * 0.02 * RATE * dt); if (f.kg < 0.12 * f.kg0) f.bare = (f.bare ?? 0) + dt; }
    for (let i = this.mk.length - 1; i >= 0; i--) { const c = this.mk[i], p = c.p, w = S.water(p[0], Math.min(p[1], 0), p[2], this.fo ??= [0, 0, 0]), g = Math.min(1, dt * 2.2); c.t += dt; for (let j = 0; j < 3; j++) { c.v[j] += (w[j] - (j === 1 ? 0.012 : 0) - c.v[j]) * g; p[j] += c.v[j] * dt; } p[1] = Math.min(p[1], -0.1); c.s += 0.020 * Math.pow(Math.max(c.s, 0.1), 1 / 3) * 1.3 * dt; c.b *= Math.exp(-dt / 30); if (c.t > 80 || c.s > 4) this.mk.splice(i, 1); }
    // loose food
    for (let i = this.fl.length - 1; i >= 0; i--) { const f = this.fl[i], p = f.p, w = S.water(p[0], Math.min(p[1], 0), p[2], this.fo ??= [0, 0, 0]), g = Math.min(1, dt * 3); f.t += dt; f.a += dt * 0.7; f.v[0] += (w[0] + 0.02 * Math.sin(f.a * 1.7) - f.v[0]) * g; f.v[1] += (w[1] - f.w - f.v[1]) * g; f.v[2] += (w[2] + 0.02 * Math.cos(f.a * 1.3) - f.v[2]) * g; for (let j = 0; j < 3; j++) p[j] += f.v[j] * dt; if (f.gone || p[1] < -H + 0.05 || p[1] < -8 && R.d(p[0], p[1], p[2]) < 0.35 && R.over(p[0], p[1], p[2]) < 0.03 || f.t > 260) { if (!f.gone) this.sink(f); this.fl.splice(i, 1); } }
    // walkers
    for (const q of this.walk) {
      const K = KINDS[q.k]; q.wait -= dt * k; q.go = 0; const f = q.food;
      if (q.st === 'eat') { if (!f || !this.items.includes(f) || f.kg < 0.004 * f.kg0 || q.e > 0.995) { q.st = 'rest'; q.food = null; q.wait = quick ? 0.5 : 6 + 30 * r(); q.back = true; } else { f.who++; if (!quick) q.e = Math.min(1, q.e + this.bite(f, K.kg * q.size * K.bite * 26 * RATE * dt) / (K.kg * q.size * 0.25)); q.munch = 1; } }
      else if (q.st === 'seek') { if (!f || !this.items.includes(f) || !f.D || f.D[q.a] > 1e8) { q.st = 'rest'; q.food = null; q.wait = 2; } else { const need = (f.body ? 0.10 * f.L : 0.30 * f.L) + 0.10 + 0.05 * q.seed; if (f.D[q.b] < need + (q.push ?? 0)) { q.push = 0; q.st = 'eat'; } else this.along(q, K.v * (0.75 + 0.5 * q.seed) * (0.5 + 0.5 * q.size) * k, dt, f.D); } }
      else if (q.wait < 0 || q.st === 'roam') {
        if (q.st === 'rest' && q.e < 0.97) { let best = null, bs = 0; for (const it of this.items) { if (!it.D || it.kg < 0.02 * it.kg0) continue; const D = it.D[q.a], far = 5 + 15 * Math.cbrt(it.kg); if (D > far || it.t * 0.22 * k < D * (0.5 + q.seed) && !it.body) continue; const s = (1.1 - q.e) * Math.cbrt(it.kg + 0.05) / (D + 2); if (s > bs) { bs = s; best = it; } } if (best && q.k !== 'urchin' || best && best.D[q.a] < 3) { q.food = best; q.st = 'seek'; q.push = r() * 0.16; q.b = q.a; q.t = 1; continue; } }
        const urge = q.k === 'urchin' ? 0.15 + this.ban : q.k === 'star' ? 0.8 : 0.35; if (q.st === 'rest') { q.wait = 2 + 5 * r(); if (r() < urge * (q.back ? 1.5 : 1)) { q.st = 'roam'; q.left = (q.k === 'crab' ? 0.8 + 3 * r() : q.k === 'star' ? 0.5 + r() : 0.1 + 0.4 * r()); q.back = false; } } else { const d = this.along(q, K.v * (0.35 + 0.4 * q.seed) * (0.5 + 0.5 * q.size) * k, dt, null); if ((q.left -= d) < 0) { q.st = 'rest'; q.wait = q.k === 'crab' ? 6 + 25 * r() : 2 + 6 * r(); } } }
      const a = q.a * 3, b = q.b * 3, u = q.t, g = Math.min(1, dt * (quick ? 20 : 7)); let dx = 0, dy = 0, dz = 0; { const x = P[a] + (P[b] - P[a]) * u, y = P[a + 1] + (P[b + 1] - P[a + 1]) * u, z = P[a + 2] + (P[b + 2] - P[a + 2]) * u; dx = x - q.p[0]; dy = y - q.p[1]; dz = z - q.p[2]; q.p[0] += dx * g; q.p[1] += dy * g; q.p[2] += dz * g; } const gn = Math.min(1, dt * 4); for (let j = 0; j < 3; j++) q.n[j] += (N[a + j] + (N[b + j] - N[a + j]) * u - q.n[j]) * gn; if (q.go > 0) { const l = hyp(dx, dy, dz); if (l > 1e-4) { const h = Math.min(1, dt * 5); q.f[0] += (dx / l - q.f[0]) * h; q.f[1] += (dy / l - q.f[1]) * h; q.f[2] += (dz / l - q.f[2]) * h; } q.ph += q.go * dt / (0.10 * q.size) * 1.6; } else if (q.st === 'eat') q.ph += dt * 1.2;
    }
    this.shoal(dt, k);
  }
  // walk along the net of the rock's surface, downhill in distance to a smell, or wandering. Says how far it got
  along(q, v, dt, D) {
    const { P, N, C, at, adj, len } = this.rock; let left = v * dt, done = 0; q.go = v; for (let g = 0; g < 6 && left > 0; g++) { const room = (1 - q.t) * q.len; if (left < room) { q.t += left / q.len; done += left; break; } left -= room; done += room; q.a = q.b; q.t = 0; let best = -1, bs = -1e9; const a = q.a, ja = a * 3; for (let i = at[a]; i < at[a + 1]; i++) { const b = adj[i], jb = b * 3; let s; if (D) s = -D[b]; else { const dx = P[jb] - P[ja], dz = P[jb + 2] - P[ja + 2], hx = P[q.home * 3] - P[ja], hz = P[q.home * 3 + 2] - P[ja + 2], far = hyp(hx, hz); if (P[jb + 1] < -22 || N[jb + 1] < 0) continue; s = (dx * Math.cos(q.h) + dz * Math.sin(q.h)) / (len[i] + 1e-3) + (far > 5 ? (dx * hx + dz * hz) / (far * len[i]) : 0) + 0.7 * this.r() - (q.k === 'urchin' ? C[b * 4 + 2] / 255 : 0) - C[b * 4 + 3] / 255 * (q.k === 'star' ? 0 : 0.5); } if (s > bs) { bs = s; best = b; q.nl = len[i]; } } if (best < 0) break; if (D && D[best] >= D[a]) break; if (!D) q.h += (this.r() - 0.5) * 0.9; q.b = best; q.len = q.nl; } return done;
  }
  // swimmers: each keeps over its own patch, darts at loose food, picks at whatever lies about, and dives for the rock when she comes close
  shoal(dt, k) {
    const S = this.sim, R = this.rock, { P } = R, she = S.st.p, sv = S.st.v, U = S.st.U, r = this.r, TL = S.P.TL, on = S.shown !== false; const c = S.water(BOWL.at[0] - 3, -11, BOWL.at[1] - 1, this.fc ??= [0, 0, 0]).slice(), cu = hyp(c[0], c[2]) || 1e-3;
    for (const q of this.swim) {
      const K = KINDS[q.k], p = q.p, v = q.v, j = q.home * 3, L = (q.k === 'gar' ? 0.27 : 0.15) * (0.45 + 0.55 * q.size); let gx, gy, gz, want = 0.10; q.look -= dt; q.ph += dt; const dx = p[0] - she[0], dy = p[1] - she[1], dz = p[2] - she[2], ds = hyp(dx, dy, dz) - TL * 0.4, coming = ds < 5 && -(dx * sv[0] + dy * sv[1] + dz * sv[2]) < 0; const scare = on && !S.n.dead && ds < 1.2 + 0.9 * U + 0.5 * TL ? 1 - ds / (1.2 + 0.9 * U + 0.5 * TL) : 0;
      if (scare > 0) { q.fl = null; q.food = null; gx = P[j] - p[0] + dx * 0.4; gy = P[j + 1] + 0.12 - p[1]; gz = P[j + 2] - p[2] + dz * 0.4; want = 0.5 + 2.2 * scare; q.dash = 1; }
      else {
        if (q.look < 0) { q.look = 0.35 + 0.5 * r(); q.fl = null; if (q.e < 0.99) { let bd = 49; for (const f of this.fl) { if (f.gone || p[1] < f.p[1] - 7) continue; const d = (f.p[0] - p[0]) ** 2 + (f.p[1] - p[1]) ** 2 + (f.p[2] - p[2]) ** 2 + (f.by && f.by !== q ? 6 : 0); if (d < bd) { bd = d; q.fl = f; } } if (q.fl) q.fl.by = q; } if (!q.fl && !(q.food && this.items.includes(q.food)) || q.e > 0.99) { q.food = null; if (q.e < 0.9 && r() < 0.3) { let bs = 0; for (const it of this.items) { if (it.kg < 0.03 * it.kg0) continue; const d = hyp(it.p[0] - p[0], it.p[1] - p[1], it.p[2] - p[2]); if (d > 7 + 8 * Math.cbrt(it.kg)) continue; const s = r() * Math.cbrt(it.kg + 0.05) / (d + 3); if (s > bs) { bs = s; q.food = it; } } if (q.food) q.off = [(r() - 0.5), 0.1 + 0.35 * r(), (r() - 0.5)]; } } }
        if (q.fl && !q.fl.gone) { const f = q.fl; gx = f.p[0] - p[0]; gy = f.p[1] - p[1]; gz = f.p[2] - p[2]; const d = hyp(gx, gy, gz); want = 0.35 + 0.7 * Math.min(1, d); if (d < 0.05 + 0.45 * L) { f.gone = true; q.fl = null; q.look = 0.1; q.e = Math.min(1, q.e + f.kg / (K.kg * q.size * 0.25)); this.s.given += f.kg; } }
        else if (q.food) { const f = q.food; f.who++; const o = q.off, w = f.body ? f.L * 0.8 : f.L * 0.7, s = Math.sin(q.ph * (1.7 + q.seed)) > 0.55; let c0 = f.p; if (f.body) { const i = 1 + (q.seed * 10.9 | 0); c0 = f.body.pose.p.slice(i * 3, i * 3 + 3); } gx = c0[0] + o[0] * (s ? 0.10 : 0.45) * (f.body ? 1.2 : w * 2) - p[0]; gy = c0[1] + (s ? 0.05 : 0.12 + o[1] * 0.6) + (f.body ? 0.08 * f.L : 0) - p[1]; gz = c0[2] + o[2] * (s ? 0.10 : 0.45) * (f.body ? 1.2 : w * 2) - p[2]; want = s ? 0.5 : 0.22; if (s && k === 1 && hyp(gx, gy, gz) < 0.35 + (f.body ? 0.05 * f.L : 0)) q.e = Math.min(1, q.e + this.bite(f, K.kg * q.size * K.bite * 40 * RATE * dt) / (K.kg * q.size * 0.25)); }
        else { const w = q.ph * (0.25 + 0.2 * q.seed), a = q.k === 'gar' ? 0.7 : 1.1; gx = P[j] + a * Math.sin(w + q.seed * 9) - p[0]; gy = P[j + 1] + q.up + 0.25 * Math.sin(w * 1.3) - p[1]; gz = P[j + 2] + a * Math.cos(w * 0.8 + q.seed * 5) - p[2]; want = 0.08 + 0.35 * Math.min(1, hyp(gx, gy, gz) / 2); }
      }
      const l = hyp(gx, gy, gz) || 1e-3, w = S.water(p[0], p[1], p[2], this.fs ??= [0, 0, 0]), sp = Math.min(want, l * 2) * Math.min(3, k), g = Math.min(1, dt * (scare > 0 ? 9 : 3.2)); v[0] += (gx / l * sp + w[0] * 0.25 - v[0]) * g; v[1] += (gy / l * sp - v[1]) * g; v[2] += (gz / l * sp + w[2] * 0.25 - v[2]) * g; const d = R.d(p[0], p[1], p[2]); if (d < 0.5) { const o = R.over(p[0], p[1], p[2], this.on_ ??= [0, 1, 0]), m = 0.10 + L * 0.4; if (o < m) { const n = this.on_, e = (m - o) * 6; for (let i = 0; i < 3; i++) v[i] += n[i] * e * Math.min(1, dt * 12); if (o < 0.04) for (let i = 0; i < 3; i++) p[i] += n[i] * (0.04 - o); } } if (p[1] > -1) v[1] -= dt * 4; for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
      // which way it points: along its swimming, or into the current when it hangs in place
      const vx = v[0] - w[0] * 0.6, vz = v[2] - w[2] * 0.6, vh = hyp(vx, vz), fx = vh > 0.10 ? vx / vh : -c[0] / cu, fz = vh > 0.10 ? vz / vh : -c[2] / cu; q.f ??= [fx, 0, fz]; const t = Math.min(1, dt * (vh > 0.5 ? 9 : 3)); q.f[0] += (fx - q.f[0]) * t; q.f[2] += (fz - q.f[2]) * t; q.f[1] += (clamp(v[1] / Math.max(0.35, vh) * 0.7, -0.8, 0.8) - q.f[1]) * t; q.U = hyp(v[0], v[1], v[2]);
    }
  }
  // ---------------- in words ----------------
  get count() { const n = {}; for (const k of ALL) n[k] = Math.round(this.s.n[k]); return n; }
  // how well it is doing altogether, 0 to 1
  get rich() { const s = this.s; let a = 0; for (const k of ALL) a += s.n[k] / KINDS[k].cap; return clamp(a / ALL.length * 0.6 + s.kelp * 0.2 + s.coral * 0.2, 0, 1); }
  away(now = Date.now()) { const s = this.s, you = clamp((now - (s.last ?? now)) / 1000, 0, 400 * DAY); this.live(you); s.last = now; this.crowd(); return you; }
}
