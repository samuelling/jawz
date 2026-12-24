// Draws the tank: waves, focused sunlight, the animal through glass and water, the hall, and the camera's response.
import { makeGL } from './gl.js';
import * as S from './glsl.js';
import { loadMesh, coarser } from './mesh.js';
const { A, H, RIM, GT, BASE, HC, HW, AP } = S.DIM, { SC, LT, NRIP } = S, NS = 49, NW = 1.333, TIR = 0.6593;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// matrices are column-major, tank to world
export const mulR = (R, v) => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
export const mulT = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
export const TANK_Y = H + BASE;                                  // height of the still water line above the hall floor
const FN = [null, [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
export function onFace(X, f, cam) { const n = FN[f], c = f === 5 ? 0 : A, Dc = Math.max(dot(cam, n) - c, 1e-3), Dx = Math.max(c - dot(X, n), 1e-3), a = mad(cam, n, -Dc), l = sub(mad(X, n, Dx), a), R = len(l); if (R < 1e-4) return a; let r = R * Dc / (Dc + Dx / NW); for (let i = 0; i < 5; i++) { const q = R - r, u = Math.hypot(r, Dc), v = Math.hypot(q, Dx); r -= (r / u - NW * q / v) / (Dc * Dc / u ** 3 + NW * Dx * Dx / v ** 3); r = Math.min(R, Math.max(0, r)); } return mad(a, l, r / R); }

export class View {
  constructor(canvas, o = {}) {
    this.canvas = canvas; this.o = { modes: 144, wave: 384, foam: 640, caus: 1024, cgrid: 256, fine: 512, steps: 16, samples: 4, vol: 0.5, ...o }; const G = this.G = makeGL(canvas), { gl } = G, N = this.o.modes, W = this.o.wave;
    this.tE = G.texture(N, N, 'rgba32f', { filter: 'nearest' }); this.wA = G.target(W, N, [G.full ? 'rgba32f' : 'rgba16f'], { filter: 'nearest' }); this.wB = G.target(W, W, ['rgba16f'], { wrap: 'mirror' });
    this.foam = [0, 1].map(() => G.target(this.o.foam, this.o.foam, ['rgba16f'], { wrap: 'mirror' })); const C = this.o.caus, F = this.o.fine; this.cA = G.target(C, C, ['rgba16f'], { mips: true, wrap: 'mirror' }); this.cB = G.target(C, C, ['rgba16f'], { wrap: 'mirror' }); this.dA = G.target(F, F, ['rgba16f'], { mips: true, wrap: 'repeat' }); this.dB = G.target(F, F, ['rgba16f'], { wrap: 'repeat' }); this.rip = G.target(384, 384, ['rgba16f'], { mips: true, wrap: 'repeat' }); this.rw = ripples(); this.sh = G.target(1024, 1024, ['r8'], { depth: 'texture' });
    this.noise = G.texture(512, 512, 'rgba8', { wrap: 'repeat', mips: true, data: noiseTex(512), an: 4 }); this.black = G.texture(1, 1, 'rgba8', { data: new Uint8Array([128, 0, 128, 255]) }); this.white = G.texture(1, 1, 'rgba8', { data: new Uint8Array([255, 255, 255, 255]) });
    const g = this.o.cgrid, idx = new Uint32Array((g - 1) * (g - 1) * 6); let k = 0; for (let j = 0; j < g - 1; j++) for (let i = 0; i < g - 1; i++) { const a = j * g + i; idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + g; idx[k++] = a + 1; idx[k++] = a + g + 1; idx[k++] = a + g; } this.grid = G.mesh([{ data: new Uint8Array(g * g), size: 1 }], idx);
    const P = this.P = {}, add = (n, v, f) => P[n] = G.program(n, v, f);
    add('waveA', S.VFULL, S.WAVE_A(N)); add('waveB', S.VFULL, S.WAVE_B(N)); add('foam', S.VFULL, S.FOAM); add('caus', S.CAUS_V, S.CAUS_F); add('blur', S.VFULL, S.BLUR_F); add('ripple', S.VFULL, S.RIPPLE); add('shadow', S.SHADOW_V(NS), S.SHADOW_F); add('shark', S.SHARK_V(NS), S.SHARK_F); add('bone', S.SHARK_V(NS), S.BONE_F); add('volume', S.VFULL, S.VOLUME); add('comp', S.VFULL, S.COMPOSITE); add('down', S.VFULL, S.POST_DOWN); add('up', S.VFULL, S.POST_UP); add('final', S.VFULL, S.FINAL); add('aa', S.VFULL, S.AA);
    this.m = {}; this.fi = 0; this.scale = 1; this.lite = 0; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); this.spP = new Float32Array(NS * 3); this.spT = new Float32Array(NS * 3);
  }
  async load(base, tick = () => {}) {
    const names = ['shark', 'teeth', 'skeleton', 'muscle', 'nerves'], G = this.G, { gl } = G; let done = 0;
    await Promise.all([...names.map(async n => { const d = await loadMesh(`${base}/${n}.mesh.txt`); const M = this.m[n] = G.mesh([{ data: d.pos, size: 3 }, { data: d.nor, size: 3 }, { data: d.col, size: 4 }], d.idx), z = [[3, gl.FLOAT, false], [3, gl.FLOAT, false], [4, gl.UNSIGNED_BYTE, true]]; M.lod = [M, ...[0.0045, 0.011].map(h => G.lod(M, coarser(d, h), z))]; tick(++done); }),
      (async () => { const im = await createImageBitmap(await (await fetch(`${base}/skin.jpg`)).blob()); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); this.skin = { t }; tick(++done); })()]);
    for (const k in this.P) G.finish(this.P[k]);
  }
  size(w, h) {
    w = Math.max(2, w | 0); h = Math.max(2, h | 0); if (this.w === w && this.h === h) return; const G = this.G; this.w = w; this.h = h; for (const k of ['L0', 'L1', 'vol', 'hdr', 'ldr', 'cl']) { G.free(this[k]); this[k] = null; } for (const t of this.bl || []) G.free(t);
    this.L0 = G.target(w, h, ['rgba16f', 'rgba16f'], { depth: true, samples: this.o.samples, filter: 'linear' }); this.L1 = G.target(w >> 1, h >> 1, ['rgba16f', 'rgba16f'], { depth: true }); this.vol = G.target(Math.ceil(w * this.o.vol), Math.ceil(h * this.o.vol), ['rgba16f'], { filter: 'nearest' }); this.cl = G.target(Math.max(2, w >> 1), Math.max(2, h >> 1), ['rgba16f', 'rgba16f']); this.hdr = G.target(w, h, ['rgba16f']); this.ldr = G.target(w, h, ['rgba8']); this.bl = []; let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 8; i++) { a = Math.ceil(a / 2); b = Math.ceil(b / 2); this.bl.push(G.target(a, b, ['r11'])); }
  }
  // everything the shaders need to know about the light, given the time of day (0 dark, 1 full sun) and the tank's pose
  light(look, tank) {
    const day = look.day, sR = nrm(look.sun ?? [0.30, 0.95, 0.12]), sA = nrm(mulT(tank.R, sR)), sinw = Math.hypot(sA[0], sA[2]) / NW, sW = nrm([sA[0] / NW, Math.sqrt(1 - sinw * sinw), sA[2] / NW]), sx = Math.sqrt(Math.max(0, 1 - (sA[1] ** 2 + sA[2] ** 2) / NW ** 2)), sS = nrm([Math.sign(sA[0]) * sx, sA[1] / NW, sA[2] / NW]);
    const nt = look.night || 0, e = 0.0090 + day ** 1.6, warm = (1 - Math.min(1, day * 1.4)) * (1 - nt * 1.35), kS = look.kS ?? 11, kY = look.kY ?? 1, sun = [kS * e, kS * (0.964 - 0.2 * warm) * e, kS * (0.873 - 0.42 * warm) * e], sky = [1.25 * e * kY, 1.75 * e * kY, 2.5 * e * kY], uAbs = (look.abs ?? [0.28, 0.058, 0.021]).map(v => v * look.tint), sca = look.murk;
    const top = [tank.p[0] + 0, 0, tank.p[2] + 0], t = (HC - TANK_Y) / sR[1], air = [0.085 * e + 0.0004, 0.095 * e + 0.0006, 0.115 * e + 0.0011];
    const g = [0, 1, 2].map(i => { const a = uAbs[i], b = sca, ex = Math.exp(-(a + 0.3 * b) * 6 * SC); return (sun[i] * 0.055 + sky[i] * 0.10) * b * ex / (a + 0.62 * b + 0.045 / SC) + 0.0002 + nt * (look.stirred || 0) * [0.0004, 0.0045, 0.013][i]; });
    const hu = this.life?.sim.hunt, rf = hu && !hu.bare ? hu.raft : null; return { uRaft: rf ? rf.p : [0, -900, 0], uRaftN: rf ? rf.n : [0, 1, 0], uDeck: rf ? 4.5 : 0.001, uSunR: sR, uSunA: sA, uSunW: sW, uSunS: sS, uSunE: sun, uSkyE: sky, uSideL: [0.045 * e, 0.06 * e, 0.075 * e], uAbs, uSca: sca, uDeep: [0.0002, 0.0007, 0.0012], uApC: [top[0] + sR[0] * t, top[2] + sR[2] * t], uAirE: air, uDust: look.dust, uGlow: g, uGlowC: g, uWet: this.life?.wet ?? 0, uLampE: [1, 0.96, 0.88].map(v => v * (look.lamp ?? 0)) };
  }
  // short waves: a random sea of them, repeating every LT metres. Longer ones carry most of the height, shorter ones most of the sparkle.
  lap(t, G) { const w = this.rw, dt = Math.min(0.1, Math.max(0, t - (w.t ?? t))); w.t = t; for (let i = 0; i < NRIP; i++) { const k = w.q[i]; w.u[i * 4 + 3] = (w.u[i * 4 + 3] - dt * Math.sqrt(G * k + 7.2e-5 * k ** 3)) % 6.28318531; } }
  // GPU time per pass, for tuning: set view.prof = {} and read it after a second or so
  mark(name) {
    const { gl } = this.G; if (!this.prof) return; const e = this.tq ??= gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!e) return; if (this.q1) { gl.endQuery(e.TIME_ELAPSED_EXT); this.q1 = null; } this.qs ??= [];
    this.qs = this.qs.filter(q => { if (!gl.getQueryParameter(q.q, gl.QUERY_RESULT_AVAILABLE)) return true; const v = gl.getQueryParameter(q.q, gl.QUERY_RESULT) / 1e6; this.prof[q.n] = this.prof[q.n] === undefined ? v : this.prof[q.n] * 0.9 + v * 0.1; gl.deleteQuery(q.q); return false; }); if (!name || this.qs.length > 80) return; const q = gl.createQuery(); gl.beginQuery(e.TIME_ELAPSED_EXT, q); this.q1 = q; this.qs.push({ n: name, q });
  }
  frame(st, cam, look, dt) {
    const { G, P } = this, { gl } = G, { use, begin, tri, draw } = G, t = st.time, sl = st.slosh; this.fi++;
    this.life?.reef?.make();
    // ---- waves ----
    this.mark('waves');
    G.upload(this.tE, sl.pack()); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    begin(this.wA); use(P.waveA, { tE: this.tE, uR: this.o.wave }); tri(); begin(this.wB); use(P.waveB, { tE: this.wA.tex[0], uR: this.o.wave }); tri(); const tH = this.wB.tex[0];
    this.foam.reverse(); begin(this.foam[0]); use(P.foam, { tX: this.foam[1].tex[0], tH, tN: this.noise, uDt: dt, uTime: t, uSrc: this.life?.src }); tri();
    // ---- light ----
    this.mark('caustics');
    const Lt = this.light(look, st.tank), C = this.o.caus, F = this.o.fine; this.lap(t, sl.G); begin(this.rip); use(P.ripple, { uRw: this.rw.u }); tri(); G.mipmap(this.rip.tex[0]);
    const net = (T, B, n, grid, wide, src, depths, rad, o) => { begin(T, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); depths.forEach((d, i) => { gl.colorMask(i === 0, i === 1, i === 2, i === 3); use(P.caus, Lt, { tH: src, uD: d, uG: this.o.cgrid, uTx: wide / n, uWide: wide, ...o }); draw(grid); }); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); begin(B); use(P.blur, { tX: T.tex[0], uStep: [1 / n, 0], uRad: rad }); tri(); begin(T); use(P.blur, { tX: B.tex[0], uStep: [0, 1 / n], uRad: rad }); tri(); G.mipmap(T.tex[0]); };
    if (!this.lite || !(this.fi & 1)) net(this.cA, this.cB, C, this.grid, 2 * A, tH, [9, 25, 50, H], [0.6, 0.7, 1.1, 1.8].map(v => v * C / 1024), { uTile: false }); if (!this.lite || this.fi & 1) net(this.dA, this.dB, F, this.grid, LT, this.rip.tex[0], [1.5, 4, 10, 26], [0.6, 0.6, 0.9, 2.2].map(v => v * F / 512), { uTile: true, uRip: this.rw.k });
    // ---- her pose ----
    this.mark('shadow');
    const sp = st.spine; for (let i = 0; i < NS * 3; i++) { this.spP[i] = sp.p[i]; this.spT[i] = sp.t[i]; } const TL = st.TL, mid = [sp.p[20 * 3], sp.p[20 * 3 + 1], sp.p[20 * 3 + 2]], BR = TL * 0.62, J = st.jaw;
    const rig = { uSpP: this.spP, uSpT: this.spT, uHd: st.up, uTL: TL, uGirth: st.girth, uJL: J.L, uJU: J.U, uJH: J.H, uJY: J.hyo, uJD: J.hyd, uJA: J.ang, uPec: st.pec, uPecB: st.pecB, uTailF: st.tailF, uBreath: st.breath, uBelly: st.belly ?? 0, uShrink: 0 };
    const sW = Lt.uSunW, sc = [mid[0] - sW[0] * mid[1] / sW[1], mid[2] - sW[2] * mid[1] / sW[1], TL * 0.72, 0]; begin(this.sh, true); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); use(P.shadow, rig, { uSunW: sW, uShC: sc }); if (look.shark !== false) draw(this.m.shark.lod[1]);
    // ---- the eye, in the tank's frame ----
    const R = st.tank.R, c = mulT(R, sub(cam.pos, st.tank.p)), rt = mulT(R, cam.right), up = mulT(R, cam.up), fw = mulT(R, cam.fwd), ty = Math.tan(cam.fov / 2), tx = ty * this.w / this.h; const inBox = Math.abs(c[0]) < A && Math.abs(c[2]) < A && c[1] > -H, uIn = inBox && c[1] < sl.height(c[0], c[2], 32); this.under = uIn;
    const row = (v, k) => [v[0] * k, v[1] * k, v[2] * k, -dot(c, v) * k], r0 = row(rt, 1 / tx), r1 = row(up, 1 / ty), r2 = row(fw, 1), VP = new Float32Array([r0[0], r1[0], 0, r2[0], r0[1], r1[1], 0, r2[1], r0[2], r1[2], 0, r2[2], r0[3], r1[3], 0, r2[3]]), D0 = len(sub(mid, c)), far = D0 + 60 * SC;
    const [hx, hy] = cam.shift; for (let i = 0; i < 4; i++) { VP[i * 4] += hx * VP[i * 4 + 3]; VP[i * 4 + 1] += hy * VP[i * 4 + 3]; }
    const eye = { uCam: c, uRt: rt.map(v => v * tx), uUp: up.map(v => v * ty), uFw: fw.map((v, i) => v - hx * rt[i] * tx - hy * up[i] * ty), uVP: VP, uD0: D0, uFar: far, uIn, uPx: 2 * ty / this.h, uRes: [this.w, this.h] };
    const base = { ...Lt, tH, tC: this.cA.tex[0], tD: this.dA.tex[0], tR: this.rip.tex[0], uRip: this.rw.k, uPxL: eye.uPx, tS: this.sh.depth, tN: this.noise, uShC: sc, uAmp: sl.amp, uSlope: Math.min(1.7, Math.max(0.22, 3.2 * Math.sqrt(sl.steep))), uTime: t, uTR: new Float32Array(R), uTP: st.tank.p, tF: this.foam[0].tex[0], uFoam: look.foam ?? 1, uNight: look.night || 0, uVis: this.life?.vis ?? new Float32Array(8) };
    // which pictures of her can be seen: straight through each face, and mirrored in the walls beyond it
    const faces = uIn ? [0] : [...(c[0] > A ? [1] : c[0] < -A ? [2] : []), ...(c[2] > A ? [3] : c[2] < -A ? [4] : []), ...(c[1] > -sl.amp ? [5] : [])], shots = [], cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], mg = BR + 0.5;
    const unf = (cl, y = 1) => [cl[0] ? 2 * A * cl[0] - mid[0] : mid[0], mid[1] * y, cl[1] ? 2 * A * cl[1] - mid[2] : mid[2]];
    const sees = (f, cl, flip) => { const Y = unf(cl, flip ? -1 : 1), e = f ? onFace(Y, f, c) : c, ax = f < 3 ? 2 : 0; if (f === 5) { if (Math.abs(e[0]) > A + mg || Math.abs(e[2]) > A + mg) return false; } else if (f && (Math.abs(e[ax]) > A + mg || e[1] < -H - mg || e[1] > mg + sl.amp)) return false; const d = nrm(sub(Y, e)), L = len(sub(Y, e)), sl_ = mg / Math.max(L, 1); if (dot(sub(Y, c), fw) < -mg && !f) return false;
      for (const [k, a] of [[0, 0], [1, 2]]) { if (!cl[k]) continue; if (Math.abs(d[a]) > TIR + sl_) return false; const q = mad(e, sub(Y, e), (A * cl[k] - e[a]) / (Y[a] - e[a])), o = a ? 0 : 2; if (!cl[1 - k] && Math.abs(q[o]) > A + mg) return false; if (!flip && q[1] > mg) return false; } return true; };
    for (const f of faces) for (const cl of cells) if (sees(f, cl, false)) shots.push({ f, cl }); const copies = []; for (const s of shots) { const u = unf(s.cl); if (s.f === 5 && copies.length < 6) copies.push(u); } if (!copies.length) copies.push(mid);
    const flips = []; if (c[1] < sl.amp + 0.5) for (const f of faces) if (f !== 5) for (const cl of cells) if (sees(f, cl, true)) flips.push({ f, cl }); const cp2 = []; for (const s of flips) { const u = unf(s.cl); if (cp2.length < 5) cp2.push(u); }
    const all = new Float32Array(48), list = [...copies.slice(0, 4).map(v => [...v, BR * 1.05]), ...cp2.slice(0, 3).map(v => [...v, BR * 1.05]), ...(this.life ? this.life.balls(c) : [])].slice(0, 12); list.forEach((v, i) => all.set(v, i * 4)); const big = this.life?.reef?.balls ?? [], cps = { uCopy: all, uNC: list.length, uBig: new Float32Array(big.length ? big.flat() : 8), uNB: big.length };
    // how many metres of her one pixel covers decides how finely she is drawn
    const grain = (o, k = 1) => { const u = unf(o.cl, o.flip ? -1 : 1), px = eye.uPx * Math.max(0.5, len(sub(u, c)) - TL * 0.55) * k / TL; return px > 0.0050 ? 2 : px > 0.0011 ? 1 : 0; };
    const animal = (o, air) => { if (look.shark === false) return; const lv = grain(o, o.flip ? 2 : 1), mm = n => this.m[n].lod[lv], w = { uFace: o.f, uCell: o.cl, uFlip: o.flip ? -1 : 1, uAir: !!air }, mat = { tK: this.skin, uPeel: look.peel, uTL: TL, uGlowK: look.peel > 0 ? 1 : 0, uShow: look.peel, uFire: st.fire, uTm: t, uNight: look.night || 0, uSpd: st.speed }; if (look.peel < 1) { use(P.shark, base, eye, rig, w, mat, { uKind: 0 }); draw(mm('shark')); } if (lv === 2 && !(look.peel > 0)) return; use(P.bone, base, eye, rig, w, mat, { uKind: 1 }); draw(mm('teeth')); if (look.peel > 0) { if (look.layers.skeleton) { use(P.bone, { uKind: 1 }); draw(mm('skeleton')); } if (look.layers.muscle) { use(P.bone, { uKind: 3 }); draw(mm('muscle')); } if (look.layers.nerves) { use(P.bone, { uKind: 2 }); draw(mm('nerves')); } } };
    this.mark('direct'); begin(this.L0, true); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); for (const s of shots) animal(s); if (!uIn && mid[1] > -BR - sl.amp) animal({ f: 0, cl: [0, 0] }, true); if (this.life) this.life.draw('direct', { base, eye, shots, faces, uIn, look }); G.resolve(this.L0); this.nShots = shots.length + flips.length;
    this.mark('mirror'); begin(this.L1, true); for (const s of flips) animal({ ...s, flip: true }); if (this.life && c[1] < sl.amp + 0.5) this.life.draw('mirror', { base, eye, shots: flips, faces: faces.filter(f => f !== 5), uIn, look });
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); this.mark('clouds'); const uCloud = !!this.life?.clouds(this.cl, this.L0.tex[1], { base, eye, faces }); gl.depthMask(false);
    // ---- light in the water, then the picture ----
    const lay = { tL0: this.L0.tex[0], tG0: this.L0.tex[1], tL1: this.L1.tex[0], tG1: this.L1.tex[1] };
    this.mark('volume'); begin(this.vol); use(P.volume, base, eye, cps, lay, { uSteps: this.lite > 1 ? Math.min(9, this.o.steps) : this.o.steps, uBlur: 0.3, uSeed: this.fi % 64 }); tri();
    this.mark('picture'); begin(this.hdr); use(P.comp, base, eye, cps, lay, { tV: this.vol.tex[0], uCloud, tK: this.cl.tex[0], tKG: this.cl.tex[1], tRf: this.life?.reef?.shade ?? this.white, tPour: this.life?.pTex ?? this.black, uPour: this.life?.pour ?? [0, 1, 1, 1], uPourOn: this.life?.pOn ?? 0 }); tri();
    this.mark('post'); let src = this.hdr; this.bl.forEach((b, i) => { begin(b); use(P.down, { tX: src.tex[0], uTx: [0.5 / src.w, 0.5 / src.h], uFirst: i ? 0 : look.bloomFrom ?? 0.0001 }); tri(); src = b; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bl.length - 1; i > 0; i--) { begin(this.bl[i - 1]); use(P.up, { tX: this.bl[i].tex[0], uTx: [1 / this.bl[i].w, 1 / this.bl[i].h], uK: 0.85 }); tri(); } gl.disable(gl.BLEND);
    begin(this.ldr); use(P.final, { tX: this.hdr.tex[0], tB: this.bl[0].tex[0], uExp: look.exp * (1 + 2.6 * (look.night || 0)) * (1 + 0.12 * (cam.inK || 0)), uBloom: look.bloom, uVig: look.vig, uTime: t, uRes: [this.w, this.h] }); tri(); begin(null); use(P.aa, { tX: this.ldr.tex[0], uTx: [1 / this.w, 1 / this.h], uTime: t }); tri(); this.mark(null);
  }
}

function ripples() {
  const u = new Float32Array(NRIP * 4), q = new Float32Array(NRIP), used = new Set(); let seed = 77, sum = 0; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < NRIP; i++) { let x, y, n = 0; do { const m = 5 * Math.pow(8.4, (i + r()) / NRIP), a = (r() + r() - 1) * 2.0 + (r() < 0.25 ? Math.PI : 0) + 0.7; x = Math.round(Math.cos(a) * m); y = Math.round(Math.sin(a) * m); } while (used.has(x + ',' + y) && n++ < 40); used.add(x + ',' + y); const m = Math.hypot(x, y) || 1, k = q[i] = m * 2 * Math.PI / LT, a = 1 / (k * Math.sqrt(1 + (k / 14) ** 2)); u[i * 4] = x; u[i * 4 + 1] = y; u[i * 4 + 2] = a; u[i * 4 + 3] = r() * 6.283; sum += (a * k) ** 2 / 2; }
  const g = Math.sqrt(0.0085 / sum); for (let i = 0; i < NRIP; i++) u[i * 4 + 2] *= g; return { u, q, k: 1 };                      // slopes average a little under 0.1
}

// tileable noise: R soft clouds, G fine grain, BA slope of a rippled height field
function noiseTex(n) {
  const r = (() => { let s = 1234567; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), out = new Uint8Array(n * n * 4), oct = (c, seed) => { const g = new Float32Array(c * c); for (let i = 0; i < c * c; i++) g[i] = r(); return g; }, samp = (g, c, x, y) => { const fx = x * c, fy = y * c, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = g[(j % c) * c + i % c], b = g[(j % c) * c + (i + 1) % c], d = g[((j + 1) % c) * c + i % c], e = g[((j + 1) % c) * c + (i + 1) % c]; return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v; };
  const A1 = [4, 8, 16, 32, 64, 128].map(c => [oct(c), c]), B1 = [32, 64, 128, 256].map(c => [oct(c), c]), h = new Float32Array(n * n), wv = Array.from({ length: 46 }, () => { const a = r() * 6.283, k = 3 + 26 * r() ** 1.5, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), q = Math.hypot(kx, ky) || 1; return [kx * 6.28318 / n, ky * 6.28318 / n, r() * 6.283, 1 / q ** 1.25]; });
  const cs = wv.map(([kx, ky, p]) => { const X = new Float32Array(n * 2), Y = new Float32Array(n * 2); for (let i = 0; i < n; i++) { X[i * 2] = Math.cos(kx * i + p); X[i * 2 + 1] = Math.sin(kx * i + p); Y[i * 2] = Math.cos(ky * i); Y[i * 2 + 1] = Math.sin(ky * i); } return [X, Y]; });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (let k = 0; k < wv.length; k++) v += wv[k][3] * (cs[k][0][i * 2] * cs[k][1][j * 2] - cs[k][0][i * 2 + 1] * cs[k][1][j * 2 + 1]); h[j * n + i] = v; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n; let a = 0, w = 0, am = 1; for (const [g, c] of A1) { a += am * samp(g, c, x, y); w += am; am *= 0.55; } let b = 0, wb = 0; am = 1; for (const [g, c] of B1) { b += am * samp(g, c, x, y); wb += am; am *= 0.8; } const o = (j * n + i) * 4, dx = h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n], dy = h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i], cl = v => Math.max(0, Math.min(255, v)); out[o] = cl(((a / w - 0.5) * 1.9 + 0.5) * 255); out[o + 1] = cl(((b / wb - 0.5) * 2.1 + 0.5) * 255); out[o + 2] = cl((dx * 1.6 + 0.5) * 255); out[o + 3] = cl((dy * 1.6 + 0.5) * 255); }
  return out;
}
