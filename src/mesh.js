// Loader for the compact meshes written by tools/sculpt.py: base64 of gzip, so any static host will serve them.
export async function loadMesh(url) {
  const txt = await (await fetch(url)).text(), raw = atob(txt), bin = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
  const buf = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const hl = new DataView(buf.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hl))), { n, m, lo, hi } = head;
  let o = 4 + hl;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Uint8Array(n * 4), idx = new Uint32Array(m), k3 = 3 * n;
  for (let a = 0; a < 3; a++) for (let i = 0; i < n; i++) { const j = a * n + i; pos[i * 3 + a] = lo[a] + (buf[o + j] | buf[o + k3 + j] << 8) / 65535 * (hi[a] - lo[a]); }
  o += 2 * k3;
  for (let i = 0; i < n; i++) {
    let x = (buf[o + i] << 24 >> 24) / 127, y = (buf[o + n + i] << 24 >> 24) / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const t = x; x = (1 - Math.abs(y)) * Math.sign(t || 1); y = (1 - Math.abs(t)) * Math.sign(y || 1); }
    const l = 1 / Math.hypot(x, y, z); nor[i * 3] = x * l; nor[i * 3 + 1] = y * l; nor[i * 3 + 2] = z * l;
  }
  o += 2 * n;
  for (let a = 0; a < 4; a++) for (let i = 0; i < n; i++) col[i * 4 + a] = buf[o + a * n + i];
  o += 4 * n;
  for (let i = 0, p = 0; i < m; i++) { const z = (buf[o + i] | buf[o + m + i] << 8 | buf[o + 2 * m + i] << 16 | buf[o + 3 * m + i] << 24) >>> 0; p += (z >>> 1) ^ -(z & 1); idx[i] = p; }
  return { pos, nor, col, idx };
}
