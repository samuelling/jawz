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

const row = (light, P) => { const r = manyHunts(P, light, 300, 11); return `light ${light}: attacks=${r.n} (no launch ${r.aborted})  success=${(100 * r.success).toFixed(0)}%  seal saw shark=${(100 * r.sawFrac).toFixed(0)}% with ${f2(r.lead)} s warning  unaware-seal hit rate=${(100 * r.calmHit).toFixed(0)}% (miss ${f2(r.calmMiss)} m)  first sighting at ${f2(r.detD)} m  exit=${f2(r.exitU)} m/s`; };
if (process.argv[2] === 'fit') {
  let lo = 0.02, hi = 20; for (let i = 0; i < 9; i++) { const mid = Math.sqrt(lo * hi); (manyHunts({ ...defaults(), sealVigil: mid }, 0, 300, 11).success > 0.55 ? (lo = mid) : (hi = mid)); }
  console.log('fitted sealVigil for 55% at first light:', Math.sqrt(lo * hi).toFixed(2));
}
for (const light of [0, 0.25, 0.5, 0.75, 1]) console.log(row(light, defaults()));
console.log('murkier water (c = 0.3):'); for (const light of [0, 1]) console.log(row(light, { ...defaults(), waterC: 0.3 }));

// ---- muscle layers ----
{
  const meta = (await import('./assets/models.js')).default, { fitColumn } = await import('./src/column.js'), J = await import('./src/jaws.js');
  const P = defaults(), sh = new Shark(P); for (let i = 0; i < 240 * 120; i++) sh.step(1 / 240);
  const c = fitColumn(meta.shark.profile, { TL: P.TL, f: sh.f, U: sh.U, tailAmp: P.tailPP / 2, wavelength: P.lambda, E: P.bodyE * 1000, loss: P.bodyLoss, tailSpan: P.tailSpan, tailAR: P.tailAR });
  console.log(`\nbody wave from muscle (cruise, ${sh.U.toFixed(2)} m/s, ${sh.f.toFixed(2)} Hz): tendon insertion fitted at ${c.insertAt.toFixed(2)} L (${c.matched ? 'wavelength matched' : 'wavelength NOT matched'}), muscle moment ${c.M0.toFixed(0)} N m`);
  console.log(`  predicted: amplitude at 0.38 L ${(100 * c.mid).toFixed(2)}% L (mako ${(100 * P.env038 * P.tailPP / 2).toFixed(2)}%), nose ${(100 * c.nose).toFixed(1)}% L, thrust ${c.thrust.toFixed(0)} N (core needs ${sh.d.D.toFixed(0)} N), muscle power ${c.power.toFixed(0)} W (core tail power ${(sh.d.Pm * sh.m).toFixed(0)} W), tail pitch ${(c.pitch * 57.3).toFixed(0)} deg`);
  const jw = J.makeJaws(meta.shark, P), lf = jw.fibre();
  console.log(`jaw closer: muscle volume ${(meta.shark.adductor.volume * 2.5 ** 3 * 1e6).toFixed(0)} cm3 a side at 2.5 m; fibre length fitted to 0.3 t at the back teeth: ${(lf * 250).toFixed(1)} cm at 2.5 m (${(100 * lf / meta.shark.adductor.jawLength).toFixed(0)}% of jaw length)`);
  { const C2 = await import('./src/core.js'); console.log('length-mass check against Tricas & McCosker 1984 (127 sharks): ' + [2.5, 3.5, 4, 5, 6].map(L => `${L} m ${C2.massFromTL(L).toFixed(0)} vs ${C2.massTricas(L).toFixed(0)} kg`).join('; '));
    const film = J.FILM.elevate[1] - J.FILM.elevate[0], P2 = { ...P }; let best = null;
    for (let v = 2; v <= 8; v += 0.25) { P2.fibreSpeed = v; const t = J.makeJaws(meta.shark, P2).closeTime(3.5); if (!best || Math.abs(t - film) < Math.abs(best.t - film)) best = { v, t }; }
    console.log(`closing at 3.5 m: model ${jw.closeTime(3.5).toFixed(3)} s at ${P.fibreSpeed} L/s, film ${film.toFixed(3)} s (bait bites); a fibre speed of ${best.v} L/s would close in ${best.t.toFixed(3)} s; opening at 3.5 m ${jw.openTime(3.5).toFixed(3)} s (fitted to 0.140)`); }
  for (const TL of [2.5, 4, 6.4]) { const b = J.biteForce(meta.shark, P, TL, lf); console.log(`  ${TL} m: back teeth ${(b.back / 9810).toFixed(2)} t, front teeth ${(b.front / 9810).toFixed(2)} t; opens in ${jw.openTime(TL).toFixed(3)} s, closes in ${jw.closeTime(TL).toFixed(3)} s`); }
}
