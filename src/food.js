// What there is to feed her, and what she makes of it.
//
// e: MJ in a kilogram. W measured, T from food tables, G a guess. Young white sharks at the Monterey Bay Aquarium were fed mostly king salmon, Pacific
// mackerel and sablefish (Ezcurra 2012); from how they grew on it, that works out at 7.4. In the wild, young ones off Australia had eaten mostly fish, with regular helpings
// of rays and other things from the bottom, and the bigger the shark, the fattier her mix (Grainger 2020). At dead whales sharks went for the blubber
// first, and spat pieces out and came back (Fallows 2013). That she tires of one food, and is the better for a mix, is a guess about white sharks: animals
// of many kinds do, and aquarium sharks kept on too few kinds of fish fall ill for want of vitamins and minerals.
import { massOf } from './body.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, DAY = 86400;
// k: kilograms of one that is a meter long. sink: how fast it goes down, m/s; what is mostly fat stays up. draw: which model. like: how sharks in general take to it
export const FOODS = {
  mackerel: { e: 7.4, k: 9.6, sink: 0.19, draw: 'mack', like: 1.00, name: 'Mackerel', a: 'a mackerel', most: 1.35, say: 'Oily, and easy to come by.' },                                                              // W  the aquarium's mix
  salmon: { e: 7.5, k: 11.5, sink: 0.21, draw: 'salm', like: 1.08, name: 'Salmon', a: 'a salmon', say: 'Rich. The young white sharks kept at Monterey lived mostly on salmon, mackerel and sablefish.' },                               // T
  sablefish: { e: 8.2, k: 10.5, sink: 0.18, draw: 'sabl', like: 1.04, name: 'Sablefish', a: 'a sablefish', say: 'The oiliest fish on the list.' },                                                                        // T
  squid: { e: 4.9, k: 1.3, sink: 0.10, draw: 'squid', like: 0.92, name: 'Squid', a: 'a squid', say: 'Lean: two thirds of what mackerel gives, weight for weight.' },                                                  // W  Price 2024
  skate: { e: 4.0, k: 4.2, sink: 0.15, draw: 'skate', like: 0.96, name: 'Skate', a: 'a skate', glide: 0.30, say: 'Leaner still. In the wild, young ones take rays off the bottom.' },                  // T  rays 3 to 7
  tuna: { e: 6.0, k: 150, sink: 0.26, draw: 'tuna', like: 1.10, name: 'Tuna', a: 'a piece of tuna', whole: 2.5, wa: 'a whole tuna', say: 'Red meat, in pieces. Leaner than it looks.', wsay: 'A whole one, as much as three helpings. She takes it apart, tail first.' },                                                       // T
  blubber: { e: 27.9, k: 110, sink: -0.35, draw: 'blubber', like: 1.25, name: 'Blubber', a: 'a piece of blubber', from: 3.0, say: 'Whale. It floats, and gives nearly four times what fish does. Sharks at a dead whale go for it first.' }, // W  Semmens 2013
};
export const KINDS_ = Object.keys(FOODS), FISHY = ['mack', 'salm', 'sabl'];
const N = 12;                                                                 // how many helpings back her body reckons
// a helping is a sixth of what her stomach holds, whatever it is, so everything grows as she does
export const helping = (k, TL) => { const f = FOODS[k] ?? FOODS.mackerel, kg = massOf(TL) * 0.0167; return { kg, kind: k, name: k, L: Math.cbrt(kg / f.k) }; };
// from a certain size on a tuna goes in whole: three helpings, which she bites off one by one
export const isWhole = (k, TL) => !!FOODS[k]?.whole && TL >= FOODS[k].whole;
export const serving = (k, TL) => { const h = helping(k, TL); return isWhole(k, TL) ? { ...h, kg: h.kg * 3, L: Math.cbrt(h.kg * 3 / 20.3), left: 3 } : h; };
// what suits a shark of that length: a mackerel is soon only a mouthful, and blubber is for those old enough for whales and seals
export const fits = (k, TL) => { const f = FOODS[k]; return !!f && !(f.most && massOf(TL) * 0.0167 > f.most) && !(f.from && TL < f.from); };
export const menu = TL => KINDS_.filter(k => fits(k, TL));

export class Diet {
  constructor(s, r = Math.random) { this.s = s.diet = Diet.mend(s.diet, r); }
  static mend(d, r) { d ??= {}; d.taste ??= {}; d.sick ??= {}; d.last ??= []; d.met ??= {}; d.cond ??= 0.8; d.last = d.last.filter(k => FOODS[k]).slice(-N); for (const k of KINDS_) { d.taste[k] ??= +(FOODS[k].like + (r() + r() + r() - 1.5) * 0.36).toFixed(2); d.sick[k] ??= 0; d.met[k] ??= 0; } return d; }
  // how much she fancies it just now, 0 to 1 and a little over: her taste, less how often she has had it lately
  fancy(k) { const s = this.s; return FOODS[k] ? clamp(s.taste[k] * (1 - 0.74 * s.sick[k]), 0, 1.3) : 1; }
  // how likely she is to let it go again once it is in her mouth. Hunger makes up for a lot
  spits(k, want) { const w = this.fancy(k) * (0.55 + 0.75 * want); return w < 0.44 ? clamp((0.44 - w) * 3.2, 0, 0.85) : 0; }
  // she has eaten one
  had(k) { const s = this.s; if (!FOODS[k]) return 0; const fresh = !s.met[k], n = fresh ? 1 : 1 - s.sick[k]; s.met[k]++; for (const j of KINDS_) s.sick[j] = j === k ? s.sick[j] + (1 - s.sick[j]) * 0.17 : s.sick[j] * 0.90; s.last.push(k); if (s.last.length > N) s.last.shift(); return fresh ? 1.6 : n; }          // says how much of a treat it was
  // how many kinds the last dozen amounted to: 1 if they were all the same, 4 if there were four in equal parts
  get mix() { const L = this.s.last; if (!L.length) return 0; const n = {}; for (const k of L) n[k] = (n[k] || 0) + 1; return L.length ** 2 / Object.values(n).reduce((a, v) => a + v * v, 0); }
  live(you, keep) { const s = this.s; for (const k of KINDS_) s.sick[k] *= Math.exp(-you / (1.6 * DAY)); if (keep) { s.cond += (1 - s.cond) * (1 - Math.exp(-you / (3 * DAY))); return; } if (s.last.length >= 4) s.cond += (ss(0.9, 3.1, this.mix) - s.cond) * (1 - Math.exp(-you / (4 * DAY))); }
  // what it does for her: on one food alone she makes up to a quarter less of it
  get gain() { return 0.76 + 0.24 * ss(0, 0.6, this.s.cond); }
  get worst() { return KINDS_.reduce((a, k) => this.s.sick[k] > this.s.sick[a] ? k : a, 'mackerel'); }
  // what she likes best and least of what she has tried often enough to tell
  get best() { const L = KINDS_.filter(k => this.s.met[k] >= 2); return L.length < 2 ? null : L.reduce((a, k) => this.s.taste[k] > this.s.taste[a] ? k : a); }
  // in a few words, for the card's Feed section
  get word() { const m = this.mix, n = this.s.last.length; return n < 5 ? '' : m < 1.35 ? 'one-sided' : m < 2.2 ? 'a little samey' : 'mixed'; }
}
