// Draws the little reef: its rock first, then everything that lives on it.
import * as S from './reefgl.js';
import { VFULL } from './glsl.js';
import { coarser } from './mesh.js';
import { DIM } from './dim.js';
const { A, H } = DIM;
export class Reef {
  constructor(life, rock) { this.life = life; this.rock = rock; this.sim = life.sim; const G = this.G = life.G, { gl } = G, P = this.P = life.view.P; P.rock = G.program('rock', S.ROCK_V, S.ROCK_F); this.skin = G.target(1024, 1024, ['rgba8'], { mips: true, wrap: 'repeat', an: 8 }); this.pSkin = G.program('reefskin', VFULL, S.SKIN_F); const z = [[3, gl.FLOAT, false], [3, gl.FLOAT, false], [4, gl.UNSIGNED_BYTE, true]], M = G.mesh([{ data: rock.P, size: 3 }, { data: rock.N, size: 3 }, { data: rock.C, size: 4 }], rock.idx), d = { pos: rock.P, nor: rock.N, idx: rock.idx }; this.M = [M, G.lod(M, coarser(d, 1.1), z), G.lod(M, coarser(d, 2.4), z)]; this.lush = 0.6; }
  // things that are made once, on the graphics card
  make() { if (this.made) return; this.made = true; const { G } = this, { gl } = G; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); G.begin(this.skin); G.use(this.pSkin, {}); G.tri(); G.mipmap(this.skin.tex[0]); }
  // where bent rays should look for it: a ball round the crest and one round the foot
  get balls() { return [[3, -19, 32, 27], [2, -52, 33, 46]]; }
  draw(stage, base, eye, faces, uIn, look, flip) {
    const { G, P, M } = this, c = eye.uCam, D = Math.hypot(c[0] - 3, c[1] + 16, c[2] - 31), lv = D > 210 ? 1 : 0, o = { uLush: this.lush, tG: this.skin.tex[0] }; if (flip < 0) { for (const f of faces) if (f !== 5) { G.use(P.rock, base, eye, { uFace: f, uCell: [0, 0], uFlip: -1, uAir: false, ...o }); G.draw(M[2]); } return; }
    for (const f of faces) { G.use(P.rock, base, eye, { uFace: f, uCell: [0, 0], uFlip: 1, uAir: false, ...o }); G.draw(M[lv]); for (const cl of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (f === 5 || f && cl[f < 3 ? 0 : 1]) continue; G.use(P.rock, { uCell: cl }); G.draw(M[2]); } }
  }
}
