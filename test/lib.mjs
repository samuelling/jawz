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

import fs from 'node:fs'; import { Sim } from '../src/sim.js'; import { unpack, readMesh } from '../src/mesh.js'; import { Rock } from '../src/rock.js'; import { Eco } from '../src/eco.js';
// the tank as it is on the page, with the reef's rock standing in it
const file = async n => unpack(fs.readFileSync(new URL(`../assets/${n}.txt`, import.meta.url), 'latin1')); export const ROCK = new Rock(await file('reef.sdf'), readMesh(await file('reef.mesh')));
export class Tank extends Sim { constructor(...a) { super(...a); this.rock = ROCK; } }
// n hunts of T seconds in flat water, without pictures. Every strike is recorded as it happens
export function hunts(n, T, seed = 1, over = {}) { const R = { strikes: [], launches: 0, off: 0, chases: [], snout: [], decoy: [], minutes: n * T / 60 }; for (let k = 0; k < n; k++) { const s = new Tank(over, { still: true, seed: seed + k, modes: 48 }); s.sl.breeze = 0; for (let i = 0; i < 60 * T; i++) { s.step(1 / 60); for (const e of s.events) { if (e.k === 'attack') R.launches++; if (e.k === 'brokeOff') R.off++; if (e.k === 'strike') (e.chase ? R.chases : R.strikes).push(e); if (e.k === 'landed') R.snout.push(e.nose); } s.events.length = 0; } } return R; }
// start her 28 m down the current from a bag that has been leaking for two and a half minutes, half a radian off course.
// c: numb (lateral line off), block (0 or 1: that nostril plugged), still (no current), none (no scent)
export function seek(c, n, seed = 1, limit = 180) {
  const R = { n, smelt: 0, found: 0, secs: [] }; for (let k = 0; k < n; k++) {
    const s = new Tank({ hear: 0 }, { still: true, seed: seed + k, modes: 48 }), h = s.hunt; s.sl.breeze = 0; h.on = false; h.seals.length = 0; if (c.numb) h.numb = true; if (c.block !== undefined) h.nose.block[c.block] = true; if (c.still) h.cur.on = h.cur.go = 0; const a = k * 2.1, x = 20 * Math.cos(a), z = 20 * Math.sin(a), run = (T, f) => { for (let i = 0; i < 60 * T; i++) { s.step(1 / 60); if (c.none) h.scent.m.fill(0); if (f?.()) break; s.events.length = 0; } s.events.length = 0; }; s.b.reset(-30, -40, -30, 1); s.way = [-30, -40, -30]; h.scent.pour(x, z); run(150);
    const q = [x, -1.3, z]; let gone = 0; const fl = () => c.still ? [-Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2] : s.water(q[0], -3, q[2], [0, 0, 0]); for (let g = 0; g < 400 && gone < 28; g++) { const f = fl(); q[0] += f[0]; q[2] += f[2]; gone += Math.hypot(f[0], f[2]); } const f = fl(), yaw = Math.atan2(f[2], -f[0]) + (k % 2 ? 0.5 : -0.5); s.b.reset(q[0], -4.5, q[2], 1.1); s.b.q.set([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]); s.st = s.b.state(); h.scent.bits = h.scent.bits.filter(b => b.bag); h.state = 'idle'; s.mode = 'roam'; s.way = [s.st.p[0] + s.st.f[0] * 30, -4.5, s.st.p[2] + s.st.f[2] * 30]; s.wayT = 60;
    let t0 = s.time, sm = null, ok = null; run(limit, () => { for (const e of s.events) { if (e.k === 'smell') sm ??= s.time; if (e.k === 'sawbait') ok ??= s.time; } return ok !== null; }); if (sm !== null) R.smelt++; if (ok !== null) { R.found++; R.secs.push(ok - (sm ?? t0)); } } return R; }

import { Pet, Mind } from '../src/pet.js'; import { rng32 } from '../src/hunt.js';
// a shark of your own, without a page: L metres long, with a share `full` of her stomach filled. run(seconds, each step) hands back what happened
export function keep({ L = 1.4, seed = 1, full = 0, sex = 'f' } = {}) {
  const sim = new Tank({}, { modes: 48, seed }), r = rng32(seed * 77 + 1), pet = Pet.born('Test', sex, L, 0); pet.s.gut = full * 0.1 * pet.body; pet.s.gutE = pet.s.gut * 7.4; sim.sl.breeze = 0; sim.sl.calm = 1; sim.hunt.strip(true); sim.hunt.on = false; sim.hunt.cur.go = sim.hunt.cur.on = 0.25; pet.fit(sim.P); sim.rebuild(); sim.b.reset(0, -2.1 * L, 22, 0.9); const mind = sim.pet = new Mind(sim, pet, r); sim.wayT = 0; mind.toys.hang(0, 24); mind.home = [0, 22]; sim.eco = new Eco(sim, ROCK, rng32(seed * 31 + 5));
  const run = (T, f) => { const log = []; for (let i = 0; i < T * 60; i++) { sim.step(1 / 60); pet.live(1 / 60); let stop = false; for (const e of sim.events) { log.push({ ...e, at: sim.time }); if (e.k === 'ring') mind.ring(e.by); if (e.k === 'plop' && e.fish) mind.heard(e.p[0], e.p[2]); if (e.k === 'reset') throw new Error('blew up'); } sim.events.length = 0; if (f?.(log, i / 60)) stop = true; if (stop) break; } return log; };
  const near = (a, b) => { const p = sim.st.p, u = r() * 6.283, q = (a + (b - a) * r()) * L; return mind.toys.feed(p[0] + Math.cos(u) * q, p[2] + Math.sin(u) * q); }; run(4); return { sim, pet, mind, run, near, r }; }
