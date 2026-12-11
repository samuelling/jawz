// Load a .glb, or the same file as base64 text (name.glb.txt) where a host will not serve .glb.
const GLB_FIRST = /linglab\.org|github\.io|localhost|127\.0\.0\.1/.test(location.hostname);
const isGlb = b => b && b.byteLength > 12 && new Uint32Array(b.slice(0, 4))[0] === 0x46546c67;
async function binary(name) { try { const r = await fetch(`./assets/${name}.glb`); if (r.ok) { const b = await r.arrayBuffer(); if (isGlb(b)) return b; } } catch (e) { /* fall through */ } return null; }
async function text(name) {
  try { const r = await fetch(`./assets/${name}.glb.txt`); if (!r.ok) return null;
    const b = atob((await r.text()).trim()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return isGlb(u.buffer) ? u.buffer : null; } catch (e) { return null; }
}
export async function loadGLB(loader, name) {
  const buf = GLB_FIRST ? (await binary(name) || await text(name)) : (await text(name) || await binary(name));
  if (!buf) throw new Error(name + ' did not load');
  return loader.parseAsync(buf, './assets/');
}
