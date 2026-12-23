import { Sim } from './sim.js';
import { View, TANK_Y } from './view.js';
const canvas = document.getElementById('c'), q = new URLSearchParams(location.search), test = q.has('test');
const sim = new Sim(), look = { day: 1, tint: 1, murk: 0.045, dust: 0.0035, exp: 1.0, bloom: 0.06, vig: 0.35, peel: 0, layers: { skeleton: true, muscle: true, nerves: true }, foam: 1 };
const opts = test ? { caus: 512, cgrid: 160, steps: 10, samples: 4 } : {};
const view = new View(canvas, opts); const cam = { az: 0.75, el: 0.05, dist: 48, fov: 35 * Math.PI / 180, tgt: [0, TANK_Y - 5.5, 0], pos: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1] };
function place() { const ce = Math.cos(cam.el), d = [Math.sin(cam.az) * ce, Math.sin(cam.el), Math.cos(cam.az) * ce]; for (let i = 0; i < 3; i++) { cam.pos[i] = cam.tgt[i] + d[i] * cam.dist; cam.fwd[i] = -d[i]; } cam.right = [Math.cos(cam.az), 0, -Math.sin(cam.az)]; const f = cam.fwd, r = cam.right; cam.up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; }
window.app = { sim, look, view, cam, place, draw(w, h, dt = 1 / 60) { canvas.width = w; canvas.height = h; view.size(w, h); place(); view.frame(sim.view(), cam, look, dt); view.G.gl.finish(); return canvas.toDataURL('image/jpeg', 0.92); } };
try { await view.load(new URL('../assets', import.meta.url).href); window.ready = true; } catch (e) { window.fail = String(e.message || e); console.error(e); }
if (!test) { let last = performance.now(); const loop = t => { const dt = Math.min(0.05, (t - last) / 1000); last = t; sim.step(dt); const s = Math.min(devicePixelRatio, 1.25); canvas.width = innerWidth * s; canvas.height = innerHeight * s; view.size(canvas.width, canvas.height); place(); view.frame(sim.view(), cam, look, dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
