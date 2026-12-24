// Loader for the compact meshes written by tools/sculpt.py: base64 of gzip, so any static host will serve them.
export const loadText = async url => (await fetch(url)).text();
export async function unpack(txt) { const raw = atob(txt), bin = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i); return new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export const loadMesh = async url => readMesh(await unpack(await loadText(url)));
export function readMesh(buf) {
  const hl = new DataView(buf.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hl))), { n, m, lo, hi } = head;
  let o = 4 + hl;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Uint8Array(n * 4), idx = new Uint32Array(m), k3 = 3 * n;
  for (let a = 0; a < 3; a++) for (let i = 0; i < n; i++) { const j = a * n + i; pos[i * 3 + a] = lo[a] + (buf[o + j] | buf[o + k3 + j] << 8) / 65535 * (hi[a] - lo[a]); }
  o += 2 * k3;
  const fine = head.nb === 16, n2 = 2 * n, low = fine ? (j => ((buf[o + j] | buf[o + n2 + j] << 8) << 16 >> 16) / 32767) : (j => (buf[o + j] << 24 >> 24) / 127);      // normals: two bytes, or four on the shark
  for (let i = 0; i < n; i++) {
    let x = low(i), y = low(n + i); const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const t = x; x = (1 - Math.abs(y)) * Math.sign(t || 1); y = (1 - Math.abs(t)) * Math.sign(y || 1); }
    const l = 1 / Math.hypot(x, y, z); nor[i * 3] = x * l; nor[i * 3 + 1] = y * l; nor[i * 3 + 2] = z * l;
  }
  o += fine ? 4 * n : 2 * n;
  for (let a = 0; a < 4; a++) for (let i = 0; i < n; i++) col[i * 4 + a] = buf[o + a * n + i];
  o += 4 * n;
  for (let i = 0, p = 0; i < m; i++) { const z = (buf[o + i] | buf[o + m + i] << 8 | buf[o + 2 * m + i] << 16 | buf[o + 3 * m + i] << 24) >>> 0; p += (z >>> 1) ^ -(z & 1); idx[i] = p; }
  let bone, wt; if (head.bones) { o += 4 * m; bone = new Uint8Array(n * 4); wt = new Uint8Array(n * 4); for (let a = 0; a < 4; a++) for (let i = 0; i < n; i++) { bone[i * 4 + a] = buf[o + a * n + i]; wt[i * 4 + a] = buf[o + (4 + a) * n + i]; } }      // for bodies with a skeleton: which bones, and how firmly
  return { pos, nor, col, idx, head, bone, wt };
}

// A coarser version for when she is small on screen: every vertex moves to one chosen vertex of its little cube, front and
// back sides kept apart so thin fins stay two-sided. It reuses the same vertices, so it is only a shorter list of triangles.
export function coarser({ pos, nor, idx }, h) {
  const n = pos.length / 3, map = new Uint32Array(n), pick = new Map(), q = 1 / h;
  for (let i = 0; i < n; i++) {
    const j = i * 3, k = (((pos[j] * q + 2048) | 0) * 4096 + ((pos[j + 1] * q + 2048) | 0)) * 32768 + ((pos[j + 2] * q + 2048) | 0) * 8 + (nor[j] > 0 ? 1 : 0) + (nor[j + 1] > 0 ? 2 : 0) + (nor[j + 2] > 0 ? 4 : 0);
    const g = pick.get(k); if (g === undefined) { pick.set(k, i); map[i] = i; } else map[i] = g;
  }
  const out = new Uint32Array(idx.length); let m = 0;
  for (let i = 0; i < idx.length; i += 3) { const a = map[idx[i]], b = map[idx[i + 1]], c = map[idx[i + 2]]; if (a !== b && b !== c && a !== c) { out[m++] = a; out[m++] = b; out[m++] = c; } }
  return out.slice(0, m);
}
