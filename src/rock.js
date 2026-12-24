// The rock under the little reef, as something solid: how far any point is from it, which way is out, and its surface as a net of
// points joined by edges, for whatever walks on it. tools/reef.py makes the two files it reads.
import { loadText, unpack, readMesh } from './mesh.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const BOWL = { at: [-14.5, 2.5], y: -12.9, a: 5.0, b: 3.7, az: 1.12 };                        // the sandy hollow on the crest: middle, depth, half length, half width, and from which side it is best looked at

export class Rock {
  static async load(base) { const [s, m] = await Promise.all(['reef.sdf.txt', 'reef.mesh.txt'].map(async n => unpack(await loadText(`${base}/${n}`)))); return new Rock(s, readMesh(m)); }
  constructor(sdf, mesh) {
    const hl = new DataView(sdf.buffer, sdf.byteOffset).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(sdf.subarray(4, 4 + hl))), [nx, ny, nz] = h.n, N = nx * ny * nz, g = this.g = new Float32Array(N); let v = 0; for (let i = 0; i < N; i++) { v = (v + (sdf[4 + hl + i] << 24 >> 24)) << 24 >> 24; g[i] = v / h.per; } Object.assign(this, { lo: h.lo, n: h.n, step: h.step, room: h.room ?? 0, nyz: ny * nz, nz, P: mesh.pos, N: mesh.nor, C: mesh.col, idx: mesh.idx, count: mesh.pos.length / 3 });
    const T = this.T = new Float32Array(nx * nz).fill(-1e3); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (let j = ny - 1; j > 0; j--) { const a = g[(i * ny + j) * nz + k], b = g[(i * ny + j - 1) * nz + k]; if (b < 0) { T[i * nz + k] = h.lo[1] + j - (a > 0 ? a / (a - b) : 0); break; } }                    // the highest rock in each column
    this.cells = new Map(); for (let i = 0; i < this.count; i++) { if (Math.max(Math.abs(this.P[i * 3]), Math.abs(this.P[i * 3 + 2])) > 49.95 && Math.max(Math.abs(this.N[i * 3]), Math.abs(this.N[i * 3 + 2])) > 0.99) continue; const k = this.key(this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]), c = this.cells.get(k); c ? c.push(i) : this.cells.set(k, [i]); }
  }
  key(x, y, z) { return ((x + 60) | 0) * 40000 + ((y + 90) | 0) * 200 + ((z + 60) | 0); }
  // metres from the rock: less than nothing inside it
  d(x, y, z) {
    const { lo, n, g, nz, nyz } = this, X = clamp(x - lo[0], 0, n[0] - 1.001), Y = clamp(y - lo[1], 0, n[1] - 1.001), Z = clamp(z - lo[2], 0, n[2] - 1.001), i = X | 0, j = Y | 0, k = Z | 0, u = X - i, v = Y - j, w = Z - k, o = i * nyz + j * nz + k, a = g[o] + (g[o + 1] - g[o]) * w, b = g[o + nz] + (g[o + nz + 1] - g[o + nz]) * w, p = o + nyz, c = g[p] + (g[p + 1] - g[p]) * w, e = g[p + nz] + (g[p + nz + 1] - g[p + nz]) * w, s = (a + (b - a) * v) * (1 - u) + (c + (e - c) * v) * u;
    const dx = x - lo[0] - X, dy = y - lo[1] - Y, dz = z - lo[2] - Z; return dx || dy || dz ? s + 0.8 * Math.hypot(dx, dy, dz) : s;
  }
  grad(x, y, z, o = [0, 0, 0]) { const e = 0.5; o[0] = this.d(x + e, y, z) - this.d(x - e, y, z); o[1] = this.d(x, y + e, z) - this.d(x, y - e, z); o[2] = this.d(x, y, z + e) - this.d(x, y, z - e); const l = Math.hypot(o[0], o[1], o[2]); if (l < 1e-6) { o[0] = o[2] = 0; o[1] = 1; } else { o[0] /= l; o[1] /= l; o[2] /= l; } return o; }
  // how high the rock comes at a place, from the drawn surface nearest that column; -1000 where there is none
  top(x, z) { const { lo, n, T, nz } = this, X = x - lo[0], Z = z - lo[2]; if (X < 0 || Z < 0 || X >= n[0] - 1 || Z >= n[2] - 1) return -1e3; const i = X | 0, k = Z | 0, u = X - i, w = Z - k, o = i * nz + k, q = [T[o], T[o + 1], T[o + nz], T[o + nz + 1]], m = Math.max(...q); if (m < -999) return -1e3; for (let j = 0; j < 4; j++) if (q[j] < -999) q[j] = -80; return (q[0] * (1 - w) + q[1] * w) * (1 - u) + (q[2] * (1 - w) + q[3] * w) * u; }
  // the drawn surface's point nearest to p, within reach, or -1
  near(x, y, z, r = 1) { let b = -1, bd = 1e9; const P = this.P; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) { const c = this.cells.get(this.key(x + i, y + j, z + k)); if (c) for (const q of c) { const d = (P[q * 3] - x) ** 2 + (P[q * 3 + 1] - y) ** 2 + (P[q * 3 + 2] - z) ** 2; if (d < bd) { bd = d; b = q; } } } return b; }
  // exact enough for small things: height above the flat patch round the nearest point. Hands back the patch's normal in o
  over(x, y, z, o) { const q = this.near(x, y, z); if (q < 0) return 9; const { P, N } = this, j = q * 3; if (o) { o[0] = N[j]; o[1] = N[j + 1]; o[2] = N[j + 2]; } return (x - P[j]) * N[j] + (y - P[j + 1]) * N[j + 1] + (z - P[j + 2]) * N[j + 2]; }
  // who is joined to whom: neighbours of point i are adj[at[i]] to adj[at[i + 1] - 1], len their distances
  net() { if (this.at) return this; const { idx, count, P } = this, seen = new Set(), pairs = []; for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = idx[i + e], b = idx[i + (e + 1) % 3], k = a < b ? a * 1e5 + b : b * 1e5 + a; if (a !== b && !seen.has(k)) { seen.add(k); pairs.push(a, b); } } const at = this.at = new Uint32Array(count + 1); for (const a of pairs) at[a + 1]++; for (let i = 0; i < count; i++) at[i + 1] += at[i]; const f = at.slice(), adj = this.adj = new Uint32Array(pairs.length), len = this.len = new Float32Array(pairs.length); for (let i = 0; i < pairs.length; i += 2) { const a = pairs[i], b = pairs[i + 1], l = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); adj[f[a]] = b; len[f[a]++] = l; adj[f[b]] = a; len[f[b]++] = l; } return this; }
  // how far every point is from the nearest of points vs by way of the surface, out to R metres: the map a smell draws for whoever follows it
  field(vs, R = 30) { this.net(); const { at, adj, len } = this, D = new Float32Array(this.count).fill(1e9), B = Array.from({ length: Math.ceil(R / 0.25) + 2 }, () => []); for (const v of vs) { D[v] = 0; B[0].push(v); } for (let b = 0; b < B.length; b++) for (let q = 0; q < B[b].length; q++) { const i = B[b][q], d = D[i]; if ((d / 0.25 | 0) !== b) continue; for (let k = at[i]; k < at[i + 1]; k++) { const j = adj[k], e = d + len[k]; if (e < D[j] && e < R) { D[j] = e; B[e / 0.25 | 0].push(j); } } } return D; }
}
