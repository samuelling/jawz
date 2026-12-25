// Lessons. Two lit panels hang in the water, there is fish behind one of them, and she has to work out which. This is how sharks have been taught in
// laboratories, and what they have been taught: shapes (Fuss 2014), more against fewer (Kreuter 2021), and the switch, when the rule turns round
// (Fuss 2014, Daniel 2020). Nobody has done the faint bars with a shark that could choose; the contrast she can just see is what small sharks' eyes
// followed in a drum (Ryan 2016), and it is written nowhere on the page. You find it the way anybody would, from what she gets right and wrong.
//
// Nothing here is scripted. She starts with no idea and a lean to one side. Each choice is a draw: what her eyes make of the panels, through noise, and
// what the panels have been worth so far. Each fish, or none, moves that worth by a part of the surprise (Rescorla & Wagner).
export const TRIALS = 10, LAW = 7, RUN = 3;                                     // ten trials to a session; learned when seven or more are right three sessions running, the rule the laboratories use
export const LESSONS = { shape: 'Shapes', more: 'Dots', faint: 'Bars', turn: 'Switch' }, ORDER = ['shape', 'more', 'faint', 'turn'];
export const FORMS = ['square', 'triangle', 'circle', 'diamond', 'cross'], PAIRS = [[4, 1], [5, 2], [7, 4], [5, 3], [5, 4]], FAINT = [1, 2, 4, 8, 16, 32], BARS = { wide: 0.14, medium: 0.5, fine: 1.7 };          // bars in cycles to the degree, from where she makes up her mind
const { exp, log, sqrt, min, max, abs, floor, PI } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, sig = x => 1 / (1 + exp(-x)), sum = a => a.reduce((p, q) => p + q, 0);
// the normal curve added up, to four figures
export const phi = z => { const t = 1 / (1 + 0.2316419 * abs(z)), d = 0.3989423 * exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const blank = () => ({ ses: [], done: 0, n: 0, k: 0 });

export class Lessons {
  constructor(pet, r = Math.random) { this.pet = pet; this.r = r; const s = pet.s; s.learn ??= Lessons.start(r); }
  get s() { return this.pet.s.learn; }
  // what kind of pupil she is, settled the day she was born: how fast a surprise teaches her, how sharp she is with numbers, how little contrast she needs, how easily she lets go of a rule
  static start(r) { const u = (a, b) => a + (b - a) * r(), g = () => (r() + r() + r() - 1.5) * 1.2; return { v: 1, is: { a: 0.017 * 2.2 ** r(), w: u(0.26, 0.42), c: 1.3 * (2.9 / 1.3) ** r(), f: u(0.35, 0.65), flex: u(-0.04, 0.55), side: g() }, V: { shape: [0.5, 0.5], more: [0.5, 0.5], faint: [0.5, 0.5] }, good: 'square', bad: 'triangle', L: { shape: blank(), more: { ...blank(), tab: {} }, faint: { ...blank(), tab: {} }, turn: { ...blank(), runs: [] } }, now: null, bars: 'medium', log: [], met: 0 }; }
  // ---------------- what she can see ----------------
  // how likely she is to tell two panels apart at all, if she knew what to look for
  sees(q) { const m = this.s.is; if (q.les === 'shape' || q.les === 'turn') return 0.995; if (q.les === 'more') return phi(abs(log(q.hi / q.lo)) / (sqrt(2) * m.w)); return 0.5 + 0.5 * (1 - 2 ** -((q.c / Lessons.need(m, q.f)) ** 2.4)); }
  // the least contrast, in percent, that she gets right three times in four, for bars that fine
  static need(m, f) { const x = Math.log10(f / m.f), w = x < 0 ? 1.1 : 0.75; return min(100, m.c * 10 ** ((x / w) ** 2)); }
  // ---------------- one trial ----------------
  // which lesson comes next in line, and which are open
  open(k) { const L = this.s.L; return k === 'shape' || (k === 'turn' ? !!L.shape.done : !!L[ORDER[ORDER.indexOf(k) - 1]].done); }
  get next() { return ORDER.find(k => !this.s.L[k].done && this.open(k)) ?? 'turn'; }
  // the fish is behind the left panel or the right one, by chance, but never the same four times over
  deal(les) {
    const S = this.s, r = this.r, h = this.sides ??= []; let side = r() < 0.5 ? 0 : 1; if (h.length > 2 && h.at(-1) === side && h.at(-2) === side && h.at(-3) === side) side ^= 1; h.push(side); if (h.length > 6) h.shift(); const q = { les, side, seed: floor(r() * 1e6) }, L = S.L[les];
    if (les === 'shape' || les === 'turn') { q.good = S.good; q.bad = S.bad; if (les === 'shape' && L.done) { const o = FORMS.filter(f => f !== S.good); q.bad = o[floor(r() * o.length)]; } }
    else if (les === 'more') { const p = L.done ? PAIRS[floor(r() * PAIRS.length)] : L.ses.length < 2 || r() < 0.6 ? PAIRS[0] : PAIRS[1];[q.hi, q.lo] = p; q.even = r() < 0.5; }          // even: the same amount of black on both sides, so that only the number helps
    else { q.bars = S.bars; q.f = BARS[S.bars]; q.c = L.done ? FAINT[floor(r() * FAINT.length)] : [60, 45][floor(r() * 2)]; if (q.bars === 'fine' && !L.done) q.c = 80; } return this.q = q;
  }
  // she looks from one to the other and goes for one. care: how much she wants the fish, 0 to 1
  pick(q, care = 1) {
    const S = this.s, m = S.is, r = this.r, V = S.V[q.les === 'turn' ? 'shape' : q.les], ok = r() < this.sees(q), slip = 0.015 + 0.10 * (1 - care), lean = m.side * exp(-S.met / 60), d = (V[0] - V[1]) * (ok ? 1 : -1), z = 6 * d * (q.side ? -1 : 1) - lean; let left = r() < sig(z); if (r() < slip) left = r() < 0.5; const side = left ? 0 : 1; q.ok = ok; q.took = side; q.right = side === q.side; q.sure = clamp(abs(z) / 6, 0, 1); return side;
  }
  // and learns from what was behind it
  mark(q) {
    const S = this.s, L = S.L[q.les], V = S.V[q.les === 'turn' ? 'shape' : q.les], m = S.is, a = m.a * (q.les === 'more' ? 0.80 : q.les === 'faint' ? 1.5 : 1) * (1 + (q.les === 'turn' ? m.flex * L.runs.length : 0)), i = q.right === q.ok ? 0 : 1; V[i] += a * ((q.right ? 1 : 0) - V[i]); S.met++; L.n++; if (q.right) L.k++; const lev = q.les === 'more' ? `${q.hi}:${q.lo}` : q.les === 'faint' ? `${q.bars}:${q.c}` : q.les === 'turn' ? `${q.good}` : q.bad; if (L.tab && L.done) { const t = L.tab[lev] ??= [0, 0]; t[0]++; if (q.right) t[1]++; }
    S.log.push([+(this.pet.s.age / 86400).toFixed(1), q.les, lev, q.side, q.took, q.right ? 1 : 0]); if (S.log.length > 4000) S.log.splice(0, 500); const N = S.now && S.now.les === q.les ? S.now : S.now = { les: q.les, t: [] }; N.t.push(q.right ? 1 : 0); const out = { right: q.right, end: false }; if (N.t.length >= TRIALS) { out.end = true; out.got = sum(N.t); L.ses.push(out.got); if (L.ses.length > 400) L.ses.shift(); S.now = null; out.done = this.judge(q.les); } return out;
  }
  // has she learned it? Seven of ten, three sessions running
  judge(les) { const L = this.s.L[les], from = les === 'turn' ? L.from ?? 0 : 0, e = L.ses.slice(max(from, L.ses.length - RUN)); if (les !== 'turn' && L.done || e.length < RUN || e.some(x => x < LAW)) return false; if (les === 'turn') { L.runs.push(L.ses.length - from); L.from = L.ses.length; this.flip(); } L.done = L.ses.length; return true; }
  // the rule turns round
  flip() { const S = this.s;[S.good, S.bad] = [S.bad, S.good]; S.V.shape.reverse(); }
  begin(les) { if (les === 'turn' && this.s.L.turn.from === undefined) { this.s.L.turn.from = 0; this.flip(); } }
  // trials nobody watches
  run(les, n, care = 1) { this.begin(les); let got = 0, last = null; for (let i = 0; i < n; i++) { const q = this.deal(les); this.pick(q, care); const o = this.mark(q); if (o.right) got++; if (o.end) last = o; if (o.done) break; } return { got, last }; }
  // ---------------- what it adds up to ----------------
  // the curve that fits what she did best, among many: for bars, contrast against share right; for dots, the ratio
  static fitBars(pts) { let best = null; for (let i = 0; i <= 90; i++) { const a = 0.5 * 200 ** (i / 90); for (const b of [1.2, 1.7, 2.4, 3.4]) for (const s of [0.01, 0.04, 0.09]) { let l = 0; for (const [c, n, k] of pts) { const p = clamp(0.5 + (0.5 - s) * (1 - 2 ** -((c / a) ** b)), 0.01, 0.99); l += k * log(p) + (n - k) * log(1 - p); } if (!best || l > best.l) best = { l, a, b, s }; } } return best; }
  static fitDots(pts) { let best = null; for (let i = 0; i <= 100; i++) { const w = 0.08 * 20 ** (i / 100); for (const s of [0.01, 0.04, 0.09]) { let l = 0; for (const [q, n, k] of pts) { const p = clamp((1 - 2 * s) * phi(log(1 / q) / (sqrt(2) * w)) + s, 0.01, 0.99); l += k * log(p) + (n - k) * log(1 - p); } if (!best || l > best.l) best = { l, w, s }; } } best.q = exp(-0.6745 * sqrt(2) * best.w); return best; }
  points(les, bars = this.s.bars) { const t = this.s.L[les].tab, out = []; for (const k in t) { const [a, b] = k.split(':'); if (les === 'faint') { if (a === bars) out.push([+b, ...t[k]]); } else out.push([b / a, ...t[k]]); } return out.sort((p, q) => p[0] - q[0]); }
  result(les, bars) { const p = this.points(les, bars), n = sum(p.map(q => q[1])); if (n < 30) return null; return les === 'faint' ? { n, p, ...Lessons.fitBars(p) } : { n, p, ...Lessons.fitDots(p) }; }
  csv() { return ['day_of_life,lesson,level,fish_side,chosen_side,correct', ...this.s.log.map(l => [l[0], LESSONS[l[1]].toLowerCase(), l[2].replace(':', l[1] === 'faint' ? ' bars ' : ' vs ') + (l[1] === 'faint' ? '%' : ''), l[3] ? 'right' : 'left', l[4] ? 'right' : 'left', l[5]].join(','))].join('\n'); }
}

// ---------------- the slate: her results, drawn small ----------------
const N = (x, d = 0) => +x.toFixed(d);
// sessions one after another, with the line she has to stay above
function steps(L, w, h, from = 0) {
  const all = L.ses.slice(from), S = all.slice(-24), n = max(S.length, 8), x = i => 20 + (w - 30) * (i + 0.5) / n, y = v => h - 14 - (h - 24) * v / TRIALS, off = all.length - S.length; let t = `<path class="g" d="M20 ${y(5)}H${w - 8}"/><path class="g law" d="M20 ${y(LAW)}H${w - 8}"/><text x="16" y="${y(LAW) + 3}" text-anchor="end">7</text><text x="16" y="${y(10) + 3}" text-anchor="end">10</text><text x="16" y="${y(5) + 3}" text-anchor="end">5</text>`; if (S.length) t += `<path class="l" d="M${S.map((v, i) => `${N(x(i), 1)} ${N(y(v), 1)}`).join('L')}"/>` + S.map((v, i) => `<circle class="${v >= LAW ? 'on' : ''}" cx="${N(x(i), 1)}" cy="${N(y(v), 1)}" r="3"/>`).join(''); return t + `<text x="${w / 2 + 6}" y="${h - 2}" text-anchor="middle">${off ? `sessions ${off + 1} to ${all.length}` : 'session'}</text>`;
}
// share right against how hard it was, with the curve through it
function curve(R, les, w, h) {
  const x0 = 24, x1 = w - 10, X = les === 'faint' ? c => x0 + (x1 - x0) * (log(c / 0.7) / log(45 / 0.7)) : q => x0 + (x1 - x0) * (q - 0.15) / 0.75, y = p => h - 16 - (h - 26) * clamp((p - 0.38) / 0.62, 0, 1), f = les === 'faint' ? c => 0.5 + (0.5 - R.s) * (1 - 2 ** -((c / R.a) ** R.b)) : q => (1 - 2 * R.s) * phi(log(1 / q) / (sqrt(2) * R.w)) + R.s, a = les === 'faint' ? 0.8 : 0.17, b = les === 'faint' ? 42 : 0.89, at = les === 'faint' ? R.a : R.q, P = []; for (let i = 0; i <= 40; i++) { const u = les === 'faint' ? a * (b / a) ** (i / 40) : a + (b - a) * i / 40; P.push(`${N(X(u), 1)} ${N(y(f(u)), 1)}`); }
  let t = `<path class="g" d="M${x0} ${y(0.5)}H${x1}"/><path class="g law" d="M${x0} ${y(0.75)}H${N(X(clamp(at, a, b)), 1)}V${h - 16}"/>` + [[1, '100'], [0.75, '75'], [0.5, '50']].map(([p, s]) => `<text x="${x0 - 4}" y="${y(p) + 3}" text-anchor="end">${s}</text>`).join('') + `<path class="l" d="M${P.join('L')}"/>`; for (const [u, n, k] of R.p) { const p = k / n, e = sqrt(max(p * (1 - p), 0.02) / n); t += `<path class="e" d="M${N(X(u), 1)} ${N(y(min(1, p + e)), 1)}V${N(y(p - e), 1)}"/><circle class="on" cx="${N(X(u), 1)}" cy="${N(y(p), 1)}" r="${N(2 + min(2.4, sqrt(n) * 0.3), 1)}"/>`; }
  const ticks = les === 'faint' ? [1, 3, 10, 30].map(c => [c, c + '%']) : [[0.25, '4:1'], [0.4, '5:2'], [0.6, '5:3'], [0.8, '5:4']]; return t + ticks.map(([u, s]) => `<text x="${N(X(u), 1)}" y="${h - 4}" text-anchor="middle">${s}</text>`).join('');
}
export function slate(school, les, w = 224, h = 96) { const L = school.s.L[les], R = L.done && L.tab && school.result(les), svg = b => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${b}</svg>`; return svg(R ? curve(R, les, w, h) : steps(L, w, h, les !== 'turn' ? 0 : (L.from ?? 0) < L.ses.length ? L.from ?? 0 : L.ses.length - (L.runs.at(-1) ?? 0))); }
