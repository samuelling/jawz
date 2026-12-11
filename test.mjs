import { Shark, defaults, massFromTL, LMFIT, TARGETS, manyHunts } from './src/core.js';
const dt = 1 / 240;
function steady(over, f, T = 150) {
  const s = new Shark({ ...defaults(), ...over }); s.fCmd = f; s.P.holdDepth = 30; s.Z = 30;
  for (let i = 0; i < T / dt; i++) s.step(dt);
  return s;
}
function breach(over) {
  const s = new Shark({ ...defaults(), ...over }); s.P.holdDepth = 20; s.Z = 20; s.fCmd = s.P.fCruise;
  for (let i = 0; i < 60 / dt; i++) s.step(dt);
  const U0 = s.U; s.setMode('breach');
  let guard = 0; while (!s.air && guard++ < 60 / dt) s.step(dt);
  const exit = { ...s.log }; while (s.air) s.step(dt);
  return { U0, exitU: exit.exitU, ang: exit.exitAng, time: exit.tExit - exit.tLaunch, apex: s.log.apex };
}
const f2 = x => (x == null || Number.isNaN(x)) ? 'n/a' : x.toFixed(2);
console.log('length-mass fit: M =', LMFIT.a.toFixed(2), '* TL^', LMFIT.b.toFixed(3), ' -> 4.0 m:', massFromTL(4).toFixed(0), 'kg');
let lo = 1, hi = 8; for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; (steady({ dragAug: mid }, 0.36, 90).U > 2.9 * 0.36 ? (lo = mid) : (hi = mid)); }
console.log('fitted dragAug for a 2.9 m stride at 0.36 Hz:', ((lo + hi) / 2).toFixed(2));
const FIT = { dragAug: +((lo + hi) / 2).toFixed(2) };
for (const [name, over] of [['fitted, 4.0 m', FIT], ['fitted, 3.0 m', { ...FIT, TL: 3 }], ['fitted, 5.0 m', { ...FIT, TL: 5 }], ['no augmentation', { dragAug: 1 }]]) {
  console.log('\n== ' + name + ' ==');
  for (const f of [0.3, 0.4, 0.6, 0.83, 1.2, 1.67]) {
    const s = steady(over, f);
    console.log(`f=${f} Hz  U=${f2(s.U)} m/s  St=${f2(s.d.St)}  stride=${f2(s.d.stride)} L  thrust=${f2(s.d.T)} N  P=${f2(s.d.Pm)} W/kg  eta=${f2(s.d.eta)}`);
  }
  const b = breach(over);
  console.log(`breach: from ${f2(b.U0)} m/s, exit ${f2(b.exitU)} m/s at ${f2(b.ang)} deg after ${f2(b.time)} s, apex ${f2(b.apex)} m above surface`);
}
const g = new Shark({ ...defaults(), ...FIT }); g.P.holdDepth = 10; g.Z = 10; for (let i = 0; i < 40 / dt; i++) g.step(dt); g.setMode('glide');
let gu = 0, n = 0; for (let i = 0; i < 25 / dt; i++) { g.step(dt); if (g.sub === 'down' && g.t > 55) { gu += g.U; n++; } }
console.log('depth/width', f2(g.Rd / g.Rw), 'half-width', f2(g.Rw), 'half-depth', f2(g.Rd));
console.log('\nglide descent speed', f2(gu / Math.max(n, 1)), 'm/s at 14 deg; body diameter', f2(g.diam), 'm; mass', g.m.toFixed(0), 'kg');
console.log('targets', JSON.stringify(TARGETS));

for (const light of [0, 0.5, 1]) {
  const r = manyHunts(defaults(), light, 300, 7);
  console.log(`hunts at light ${light}: n=${r.n} success=${(100 * r.success).toFixed(0)}%  aim-only hit rate=${(100 * r.aimHit).toFixed(0)}%  mean miss when seal is unaware=${f2(r.calmMiss)} m  exit=${f2(r.exitU)} m/s  ascent=${f2(r.time)} s  tail work=${f2(r.kJ)} kJ`);
}
