// Sound. Everything heard was made by tools/sounds.py, out of bubbles, noise and a throat or two; here it is put where it belongs. There are two kinds of
// source, in the air and in the water, and an ear that is in one or the other: what is on the far side of the surface or the glass comes through dull and
// faint. Beds of sound follow the water that is really moving, single sounds come from where they happen, late if they are far off, and the hall answers.
import { DIM } from './dim.js';
import { RS } from './sim.js';
const { A, H, RIM, GT, BASE } = DIM, hyp = Math.hypot, clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, any = a => a[Math.random() * a.length | 0];
const BEDS = { lap: ['air', 2], wash: ['air', 2], patter: ['air', 2], pour: ['air', 1], hall: ['air', 2], deep: ['sea', 2], shrimp: ['sea', 2], fizz: ['sea', 1] };

export class Sound {
  constructor(base = 'assets') { this.on = false; this.base = base; this.bed = null; this.ear = { p: [0, 30, 160], r: [1, 0, 0], under: false }; this.live = 0; this.t = 0; this.fz = 0; this.fall = 0; this.side = 0; this.was = null; }
  // fetched once everything else is there, so that the first click finds it ready
  fetch() { return this.raw ??= Promise.all([fetch(`${this.base}/sounds.json`).then(r => r.json()), fetch(`${this.base}/sounds.mp3`).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); })]).catch(e => { console.warn('no sound', e); this.raw = null; }); }
  start() {
    if (this.cx) { this.cx.resume(); return; } if (navigator.audioSession) navigator.audioSession.type = 'ambient';          // on an iPhone: along with whatever else is playing, and quiet when the phone is
    const C = this.cx = new (window.AudioContext || window.webkitAudioContext)(), G = v => { const g = C.createGain(); g.gain.value = v; return g; }, F = (type, f) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; return b; };
    this.out = G(0); const lim = C.createDynamicsCompressor(); lim.threshold.value = -13; lim.knee.value = 10; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.22; this.out.connect(lim); lim.connect(C.destination);
    // the hall: it takes a moment to answer, and takes its time. High notes die first
    const sr = C.sampleRate, T = this.thrift ? 1.9 : 3.6, n = sr * T | 0, ir = C.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.55 - 0.47 * Math.sqrt(t); l += (Math.random() * 2 - 1 - l) * k; d[i] = l * Math.exp(-6.2 * t) * Math.min(1, i / (sr * 0.05)) / Math.sqrt(k); e += d[i] * d[i]; } e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; }
    const room = C.createConvolver(); room.normalize = false; room.buffer = ir; const late = C.createDelay(0.3); late.delayTime.value = 0.085; const back = this.back = G(0.5); room.connect(back); back.connect(this.out); late.connect(room);
    this.bus = {}; for (const [k, dull] of [['air', 430], ['sea', 340]]) { const b = this.bus[k] = { in: G(1), clear: G(k === 'air' ? 1 : 0), dull: G(0), lp: F('lowpass', dull), wet: G(k === 'air' ? 0.30 : 0.16) }; b.in.connect(b.clear); b.clear.connect(this.out); b.in.connect(b.lp); b.lp.connect(b.dull); b.dull.connect(this.out); b.clear.connect(b.wet); b.wet.connect(late); }
    this.fetch()?.then(async got => { if (!got) return; const [map, mp3] = got, buf = await new Promise((ok, no) => { const p = C.decodeAudioData(mp3.slice(0), ok, no); p?.catch?.(no); }); const d = buf.getChannelData(0); let i = 0; const m = Math.min(d.length, buf.sampleRate * 0.4); let top = 0; for (let j = 0; j < m; j++) if (Math.abs(d[j]) > top) { top = Math.abs(d[j]); i = j; } this.lag = i / buf.sampleRate - map.mark; this.map = map; this.buf = buf; this.beds(); }).catch(e => console.warn('no sound', e));          // a click at the very start says how much silence the packing has added
  }
  beds() {
    const C = this.cx; this.bed = {}; for (const k in BEDS) { const [bus, two] = BEDS[k], [a, b] = this.map.loops[k], n = this.thrift ? 1 : two, all = this.bed[k] = { g: C.createGain(), s: [], v: 0 }; all.g.gain.value = 0; all.g.connect(this.bus[bus].in);
      for (let i = 0; i < n; i++) { const s = C.createBufferSource(); s.buffer = this.buf; s.loop = true; s.loopStart = a + this.lag; s.loopEnd = b + this.lag; s.rate = i ? 0.93 : 1; s.playbackRate.value = s.rate; if (n > 1 && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = i ? 0.8 : -0.8; s.connect(p); p.connect(all.g); } else s.connect(all.g); s.start(0, a + this.lag + (b - a) * (i ? 0.5 : 0) + 0.01); all.s.push(s); } }
  }
  set(on) { this.on = on; if (on) this.start(); if (this.cx) this.out.gain.setTargetAtTime(on ? 0.85 : 0, this.cx.currentTime, 0.15); }
  // ---------------- one sound ----------------
  // k: which; p: where, in the tank's own frame; far: how many meters off it is half as loud; v: how loud; rate: higher or lower. Both: heard in the water and in the air
  shot(k, { p = null, far = 12, v = 1, rate = 1, sea = false, at = 0, take = null } = {}) {
    if (!this.on || !this.buf || this.cx.state !== 'running' || this.live > 22) return; const C = this.cx, E = this.ear, list = this.map.once[k], [a, l] = take === null ? any(list) : list[take % list.length]; let g = v, pan = 0, d = 0;
    if (p) { const q = [p[0] - E.p[0], p[1] - E.p[1], p[2] - E.p[2]]; d = hyp(...q); g /= 1 + (d / far) ** 1.3; pan = clamp((q[0] * E.r[0] + q[1] * E.r[1] + q[2] * E.r[2]) / Math.max(d, 1.5), -1, 1) * (E.under ? 0.5 : 0.85); at += Math.min(0.5, d / (sea ? 1480 : 343)); } if (!(g * (sea === E.under ? 1 : 0.2) > 0.012)) return;
    const s = C.createBufferSource(), G = C.createGain(); s.buffer = this.buf; s.playbackRate.value = rate * this.slow ** 0.7; G.gain.value = g; let o = s; o.connect(G); o = G; if (d > 45) { const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 14000 * Math.exp(-d / 120) + 900; o.connect(f); o = f; } if (C.createStereoPanner && Math.abs(pan) > 0.03) { const P = C.createStereoPanner(); P.pan.value = pan; o.connect(P); o = P; } o.connect(this.bus[sea ? 'sea' : 'air'].in); this.live++; s.onended = () => { this.live--; o.disconnect(); }; s.start(C.currentTime + at, a + this.lag, l);
  }
  slow = 1;
  // ---------------- what is always there ----------------
  step(dt, sim, life, ear) {
    this.slow = clamp(sim.rate, 0.2, 1.4); if (ear) this.ear = ear; const E = this.ear; if (!this.on || !this.bed) { this.was = E.under; return; } if (this.was !== null && this.was !== E.under) this.shot(E.under ? 'under' : 'over', { v: 0.8, sea: E.under }); this.was = E.under;
    this.push(sim); this.tail(sim, E); this.fz *= Math.exp(-dt * 0.9); { const L = sim.sl.lost; this.fall += ((L - (this.lost ?? L)) / Math.max(dt, 1e-3) - this.fall) * Math.min(1, dt * 3); this.lost = L; } if ((this.t -= dt) > 0) return; this.t = 0.05;
    const V = sim.sl.V, t = this.cx.currentTime, k = (q, v, c = 0.12) => q.setTargetAtTime(v, t, c), [x, y, z] = E.p, out = max(Math.abs(x), Math.abs(z)) - A - GT, bed = (n, v, c) => { const b = this.bed[n]; if (Math.abs(v - b.v) < 0.003 && v !== 0 || v === b.v) return; b.v = v; k(b.g.gain, v, c); }; let e = 0; for (let i = 0; i < V.length; i += 7) e += Math.abs(V[i]); e /= V.length / 7 * RS;
    // how far to the water, to the side of the tank, to the reef
    const top = hyp(max(0, max(Math.abs(x), Math.abs(z)) - A), y > 0 ? y : y * 0.6), near = 1 / (1 + (top / 24) ** 1.5), side = 1 / (1 + (max(0, out) / 16) ** 1.5) * (y < RIM && y > -H - BASE ? 1 : 0.4), surf = life.loud || 0, reef = hyp(x + 14, (y + 48) * 0.8, z - 2), q = this.slow ** 0.6;
    bed('lap', (0.85 * (1 - ss(0.5, 1.8, e)) + 0.25) * near); bed('wash', (0.05 + 1.15 * ss(0.12, 2.4, e) + min(0.7, surf * 0.10)) / (1 + (top / 70) ** 1.4)); bed('patter', min(1, (life.live || 0) / 5200) ** 0.8 * 1.1 / (1 + (top / 40) ** 1.4)); bed('pour', min(1.2, (max(0, this.fall) / 14) ** 0.6) / (1 + (max(0, out - 6) / 60) ** 1.4)); bed('hall', E.under ? 0.12 : 0.35 + 0.45 * (1 - near));
    bed('deep', 0.38); bed('shrimp', 0.14 + (1.0 + 0.5 * (life.eco?.dark || 0)) / (1 + (reef / 30) ** 2)); bed('fizz', min(0.9, this.fz * 0.02 + surf * 0.05)); for (const n in this.bed) for (const s of this.bed[n].s) { const r = s.rate * q; if (Math.abs(s.playbackRate.value - r) > 0.004) k(s.playbackRate, r, 0.1); }
    const { air, sea } = this.bus; k(air.clear.gain, E.under ? 0 : 1, 0.05); k(air.dull.gain, E.under ? 0.16 : 0, 0.05); k(sea.clear.gain, E.under ? 1 : 0, 0.05); k(sea.dull.gain, E.under ? 0 : out > 0 ? 0.55 * side : 0.10 + 0.25 * near, 0.08); k(this.back.gain, E.under ? 0.35 : 0.6, 0.2);
  }
  // each stroke of her tail pushes water, and close by that can be felt more than heard
  tail(sim, E) { const w = sim.b.dphi[10], s = Math.sign(w); if (s === this.side || Math.abs(w) < 0.2) return; this.side = s; const p = sim.st.p; if (p[1] > 0.4) return; const v = this.pushed || 0; this.pushed = 0; if (v > 0.25) this.shot('swish', { p, far: 5 + sim.P.TL, v: min(0.9, v * v * 0.030), rate: clamp(1.25 * (4 / sim.P.TL) ** 0.35 * (0.7 + 0.16 * v), 0.5, 2.2), sea: true }); }
  push(sim) { this.pushed = max(this.pushed || 0, Math.abs(sim.b.dphi[10]) * sim.P.TL * 0.4); }
  // ---------------- what happens ----------------
  happen(e, sim) {
    const p = e.p ?? sim.st.p, S = (k, o) => this.shot(k, { p, ...o }), both = (k, o, j = k, q = {}) => { S(k, o); S(j, { ...o, sea: true, ...q }); }, T = sim.P.TL, big = clamp((T / 4) ** 0.8, 0.35, 1.25);
    switch (e.k) {
      case 'leap': both('leap', { far: 60, v: 0.9 * big, rate: 1 / big ** 0.3 }, 'bubbles', { v: 0.5 }); this.fz += 30; break;
      case 'landed': both('breach', { far: 75, v: big, rate: 1 / big ** 0.4 }, 'boom', {}); this.fz += 60; break;
      case 'strike': both('splash', { far: 45, v: 0.9, rate: 0.85 }); if (e.hit || e.decoy) S('bite', { far: 25, v: 0.9, sea: true, take: 2 }); break;
      case 'bait': S('bite', { far: 18, v: 0.8, sea: true, take: 1 }); both('plop', { far: 18, v: 0.7 }); break;
      case 'got': S('bite', { far: 12, v: 0.75, sea: true, take: 0, rate: clamp((4 / T) ** 0.35, 0.8, 1.5) }); S('bubbles', { far: 9, v: 0.4, sea: true }); break;
      case 'snatched': S('bite', { far: 14, v: 0.8, sea: true, take: 0 }); if (p[1] > -1.5) both('plop', { far: 20, v: 0.8 }); break;
      case 'plop': { const m = Math.cbrt(max(0.02, e.kg ?? 0.3)), w = clamp(Math.abs(e.v ?? 2) / 4, 0.3, 1.4); if ((e.kg ?? 0) > 12) both('splash', { far: 34, v: clamp(0.35 + 0.12 * m, 0.4, 1) * w, rate: clamp(3.2 / m, 0.8, 1.25) }); else both('plop', { far: 14, v: clamp(0.30 + 0.28 * m, 0.25, 1) * w, rate: clamp(1.18 - 0.16 * m, 0.7, 1.3) }); if ((e.kg ?? 0) > 0.2) S('bubbles', { far: 8, v: 0.45, sea: true, at: 0.08 }); this.fz += 5 * m; break; }
      case 'pour': both('splash', { far: 22, v: 0.55, rate: 0.95 }); break;
      case 'crack': S('crack', { far: 5, v: 0.8, sea: true }); break;
      case 'thump': S('thump', { far: 2.2, v: 0.5, sea: true, rate: 0.95 + 0.1 * Math.random() }); break;
      case 'gull': S(e.sharp ? 'kek' : e.long ? 'mew' : 'yelp', { far: 26, v: 0.55 * (e.v ?? 1), rate: 0.94 + 0.13 * (e.seed ?? 0.5) }); break;
      case 'flap': S('flap', { far: 5, v: 0.5 * (e.v ?? 1), rate: 0.95 + 0.12 * Math.random() }); break;
      case 'bark': S(e.pup ? 'bleat' : 'bark', { far: 24, v: 0.5 * (e.v ?? 1), rate: e.rate ?? 1 }); break;
      case 'puff': S('puff', { far: 8, v: 0.45 * (e.v ?? 1), rate: e.rate ?? 1 }); break;
      case 'tap': this.shot('tap', { v: 0.9 }); this.shot('tap', { v: 0.7, sea: true, rate: 0.9 }); break;
      case 'ring': this.shot('bell', { p, far: 70, v: 0.75 * clamp(e.v ?? 1, 0.25, 1.2), sea: true, rate: 0.995 + 0.01 * Math.random() }); if (!this.ear.under) this.shot('bell', { p, far: 50, v: 0.22 * clamp(e.v ?? 1, 0.25, 1.2) }); break;
      case 'bonk': S('bonk', { far: 12, v: clamp(e.v / 2, 0.15, 1), sea: true }); if (p[1] > -2) S('plop', { far: 12, v: 0.3 * clamp(e.v / 2, 0.2, 1) }); break;
      case 'rammed': both('boom', { far: 45, v: 0.55 * e.v, rate: 1.8 }); S('bonk', { far: 30, v: 0.8 * e.v, sea: true, rate: 0.55 }); break;
      case 'clack': S('clack', { far: 16, v: 0.7 * (e.v ?? 1), sea: true }); break;
      case 'lit': S('clack', { far: 9, v: 0.18, sea: true, rate: 0.72 }); break;
      case 'ice': S('ice', { far: 14, v: 0.8, sea: true }); break;
      case 'snap': S('bite', { far: 10, v: 0.4, sea: true, take: 0, rate: 1.2 }); break;
      case 'crash': both('breach', { far: 95, v: 1.25, rate: 0.72 }, 'boom', {}); this.fz += 60; break;
      case 'tore': S('bite', { far: 20, v: 0.9, sea: true, take: 2, rate: 0.85 }); S('bubbles', { far: 12, v: 0.4, sea: true }); break;
      case 'latch': S('bite', { far: 20, v: 0.8, sea: true, take: 1 }); break;
      case 'mouth': S('bite', { far: 14, v: 0.35, sea: true, take: 0, rate: 0.9 }); break;
      case 'saw': S('bite', { far: 16, v: 0.42, sea: true, rate: 0.72 }); break;
      case 'spits': S('bubbles', { far: 9, v: 0.5, sea: true }); break;
    }
  }
}
const max = Math.max, min = Math.min;
