// The gulls: do they come now and then, find somewhere to be, keep their feet where their feet should be, and leave when she comes up under them? On its own: node test/gulls.mjs
import fs from 'node:fs'; import { Gulls } from '../src/gulls.js'; import { unpack, readMesh } from '../src/mesh.js'; import { rng32 } from '../src/hunt.js'; import { Tank } from './lib.mjs';
const G = { texture: () => ({}), mesh: () => ({}), upload() {} }, mesh = readMesh(await unpack(fs.readFileSync(new URL('../assets/gull.mesh.txt', import.meta.url), 'latin1')));
export function gullTests(ok) {
  const roll = Math.random, S = { visits: 0, two: 0, sat: 0, secs: 0, bad: 0, seats: {}, feet: 0, float: 0, calls: 0 }; try {
    for (let k = 0; k < 2; k++) {
      Math.random = rng32(900 + k); const s = new Tank({}, { modes: 48, seed: 60 + k }); s.sl.breeze = 0.35; s.hunt.on = false; const g = new Gulls(G, mesh); let was = 0, dt = 1 / 30;
      for (let i = 0; i < 30 * 420; i++) {
        s.step(dt); s.events.length = 0; g.step(dt, s, null); for (const e of s.events) { if (e.k === 'gull') S.calls++; if (e.p && !e.p.every(isFinite)) S.bad++; } const L = g.list; if (L.length > was) { S.visits++; if (L.length > 1) S.two++; } was = L.length; if (L.some(q => q.st === 'sit')) S.sat += dt; S.secs += dt;
        for (const q of L) { if (!q.p.every(isFinite) || q.out && !q.out.every(isFinite)) S.bad++; if (q.st !== 'sit' || q.sit < 1) continue; if (!q.got) { q.got = 1; S.seats[q.seat.k] = (S.seats[q.seat.k] || 0) + 1; } const e = g.at(q.seat), d = Math.hypot(q.p[0] - e[0], q.p[1] - e[1], q.p[2] - e[2]); if (q.seat.k === 'water') S.float = Math.max(S.float, Math.abs(q.p[1] - s.sl.height(q.p[0], q.p[2], 24) - 0.05)); else S.feet = Math.max(S.feet, d); }
      }
    }
    // one that is riding the water, and she comes up under it
    let left = 0; for (let k = 0; k < 3; k++) { Math.random = rng32(50 + k); const s = new Tank({}, { modes: 48, seed: 5, still: true }); s.sl.breeze = 0; s.hunt.on = false; const g = new Gulls(G, mesh); g.next = 1e9; g.come(1); const q = g.list[0], run = T => { for (let i = 0; i < T * 30; i++) { s.step(1 / 30); s.events.length = 0; g.step(1 / 30, s, null); } }; g.seat = () => ({ k: 'water', x: s.st.p[0], z: s.st.p[2], p: [0, 0, 0] }); for (let i = 0; i < 90 && q.st !== 'sit'; i++) { const o = g.at; run(1); void o; } if (q.st !== 'sit') continue; run(2); s.b.reset(q.p[0], -1.2, q.p[2], 1.2); run(0.6); if (q.st === 'up' || q.st === 'out' || !g.list.length) left++; }
    S.left = left;
  } finally { Math.random = roll; }
  ok('gulls: visits in fourteen minutes', S.visits, 2, 14); ok('share of the time that one is there', S.sat / S.secs, 0.12, 0.7); ok('numbers gone wrong', S.bad, 0, 0); ok('kinds of places they sit', Object.keys(S.seats).length, 2, 3); ok('standing, how far off their mark', S.feet, 0, 0.12, 'm'); ok('riding the water, how far off it', S.float, 0, 0.25, 'm'); ok('calls', S.calls, 5, 2000); ok('she comes up under one: gone, of three', S.left, 3, 3);
  return S;
}
if (process.argv[1]?.endsWith('gulls.mjs')) { let bad = 0; console.log(gullTests((name, v, lo, hi, u = '') => { const pass = v >= lo && v <= hi; if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}: ${v.toFixed(3)} ${u} (expected ${lo} to ${hi})`); })); process.exit(bad ? 1 : 0); }
