// Who and what stands round the tank in the hall: a railing with low lamps along it, and visitors in twos and threes, who shift their weight and follow her with their eyes.
// The hall itself, with the lamps on its walls and the gate somebody left open, is worked out in glsl.js. How the visitors were sculpted: tools/people.py.
import { DIM } from './dim.js';
import { HEAD, WATER, PLACE, CUT, HALL } from './glsl.js';
const { A, GT } = DIM, R = A + GT + 8, { sin, cos, PI } = Math;

export const CROWD_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr; layout(location=3) in vec4 aI; layout(location=4) in vec4 aJ;` + WATER + PLACE + `uniform mat3 uTR; uniform vec3 uTP, uLook; out vec3 vN; out vec3 vW; out vec4 vA; flat out vec4 vJ;
vec3 ry(vec3 v,float a){ float c=cos(a),s=sin(a); return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z); } vec3 rx(vec3 v,float a){ float c=cos(a),s=sin(a); return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z); }
void main(){ int id=int(aAttr.r*10.+.5); float sc=aI.w, sd=aJ.x, m=sd>.5?-1.:1.; vec3 p=aPos, n=aNor, o=vec3(0,1.52,aJ.z-.01); p.x*=m; n.x*=m;
  // the head turns to where she is, a little late and never quite steady
  float w=(id==5||id==6?1.:0.)*smoothstep(1.49,1.58,p.y), t=uTime*.33+sd*50.; vec3 to=uLook-vec3(aI.x,1.52*sc,aI.y); float a=atan(to.x,to.z)-aI.z; a=clamp(atan(sin(a),cos(a)),-1.05,1.05)*.85+.10*sin(t*.7)+.05*sin(t*1.9+1.); float up=clamp(atan(to.y,length(to.xz)),-.25,.8)*.8; vec3 q=(p-o)*(sc<.8?1.3:1.); q=ry(rx(q,-up),a); p=mix(p,q+o,w); n=mix(n,ry(rx(n,-up),a),w);
  // and the weight goes from one leg to the other
  p.x+=.020*sin(t)*smoothstep(.0,1.,p.y); p.z+=.010*sin(t*.73+2.)*smoothstep(.2,1.4,p.y); vec3 W=ry(p*sc,aI.z)+vec3(aI.x,0,aI.y); vW=W; vN=ry(n,aI.z); vA=aAttr; vJ=aJ; gl_Position=place(transpose(uTR)*(W-uTP)); }`;
// is the tank in between? What stands behind it is only seen through the water, and that is not worth drawing
const HID = `bool behind(){ vec2 s=slab(uCam,vX-uCam,vec3(-A-GT,-H-BASE,-A-GT),vec3(A+GT,.2,A+GT)); return s.x<s.y&&s.x>0.&&s.x<1.; }`;
export const CROWD_F = HEAD + WATER + HALL + CUT + HID + `in vec3 vN; in vec3 vW; in vec4 vA; flat in vec4 vJ;
vec3 cloth(float s){ int i=int(s*9.99); return i==0?vec3(.030,.045,.085):i==1?vec3(.034):i==2?vec3(.075,.080,.040):i==3?vec3(.200,.065,.030):i==4?vec3(.420,.380,.310):i==5?vec3(.020,.070,.050):i==6?vec3(.160,.165,.175):i==7?vec3(.360,.220,.040):i==8?vec3(.300,.030,.030):vec3(.070,.110,.190); }
void main(){ cut(); if(behind()) discard; int id=int(vA.r*10.+.5); vec3 n=normalize(vN); float s1=fract(vJ.x*17.3), s2=fract(vJ.x*7.9+.3), s3=fract(vJ.x*31.7); vec3 al=id==3?cloth(vJ.y):id==1?mix(vec3(.030,.040,.070),vec3(.070,.062,.050),step(.6,s1))*(.6+.8*s2):id==2?vec3(.03):id==6?(s2<.55?vec3(.035,.022,.016):s2<.8?vec3(.16,.095,.045):vec3(.24,.23,.22)):id==7?mix(vec3(.04,.05,.06),vec3(.10,.04,.03),s1):id==8?vec3(.02):mix(vec3(.60,.40,.30),vec3(.11,.060,.038),s3*s3);
  vec3 E=hallLight(vW,n)*mix(.45,1.,vA.b)+uSunE*skylight(vW)*max(dot(n,uSunR),0.)+railLamps(vW,n), v=normalize(uTR*(uCam-vX)), r=reflect(-v,n), c; float f=p5(1.-max(dot(n,v),0.)), h; vec3 t=tankLook(vW,r,h); c=al*E/PI+t*h*(.04+.6*f)*.16; if(id==8&&dot(n,vec3(-sin(vJ.w),0,-cos(vJ.w)))>.5) c=vec3(.20,.42,.75)*(.35+uGlow*1.4); put(c,1.); }`;

// rails and posts are thinner than a dot from afar: there they are drawn a dot wide, and fainter by as much
export const RAIL_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + `uniform mat3 uTR; uniform vec3 uTP; uniform float uPxL; out vec3 vN; out vec3 vW; out float vK; flat out int vM; void main(){ vec3 X=transpose(uTR)*(aPos-uTP); float w=aAttr.a*.1, d=length(X-uCam), l=max(w,d*uPxL*.62); vK=w/l; vM=int(aAttr.r*10.+.5); if(vM==1) vK*=vK; if(vM==2){ vK=1.; l=0.; } vN=aNor; vW=aPos+aNor*l; gl_Position=place(transpose(uTR)*(vW-uTP)); }`;
export const RAIL_F = HEAD + WATER + HALL + CUT + HID + `in vec3 vN; in vec3 vW; in float vK; flat in int vM; void main(){ cut(); if(behind()) discard; vec3 n=normalize(vN); if(vM==1){ put(vec3(1.,.66,.36)*26.,min(vK*1.2,1.)); return; } if(vM==2){ float r=dot(vN.xz,vN.xz); if(r>1.) discard; put(vec3(0),.62*exp(-r*4.)*(1.-r)); return; }
  vec3 E=hallLight(vW,n)+uSunE*skylight(vW)*max(dot(n,uSunR),0.)+railLamps(vW,n), v=normalize(uTR*(uCam-vX)), r=reflect(-v,n), t; float h; t=tankLook(vW,r,h); put(vec3(.075,.080,.085)*E/PI+t*h*.10+uSkyE*.02*max(r.y,0.),vK); }`;

// ---------------- who stands where ----------------
// groups along each side: how far along, then each one: which figure, along, back from the railing, turned by, how tall, what color
const P = (f, x, z, a = 0, s = 1, c = 0) => ({ f, x, z, a, s, c }), POCKETS = 0, POINTS = 1, FILMS = 2, RIDER = 3, LEANS = 4, LOOKS = 5;
const GROUPS = [
  [0, -21, [P(RIDER, 0, 1.7, 0.1, 1.04, 0.05), P(LOOKS, 0.85, 1.5, -0.15, 0.97, 0.45), P(POINTS, -0.75, 0.9, 0.2, 0.68, 0.85)]], [0, 4.6, [P(LEANS, 0, 0.45, 0.05, 1.02, 0.65), P(LEANS, 0.78, 0.47, -0.2, 0.96, 0.32)]], [0, 23, [P(FILMS, 0, 1.3, 0.1, 0.98, 0.95)]], [0, 38, [P(POCKETS, 0, 3.4, -0.2, 1.05, 0.15), P(LOOKS, 0.9, 3.8, -0.4, 0.95, 0.75)]],
  [1, -30, [P(POCKETS, 0, 1.6, 0.2, 1.03, 0.25), P(POINTS, 0.9, 1.3, 0.0, 0.97, 0.02), P(LOOKS, 1.7, 1.9, -0.25, 0.94, 0.55)]], [1, -6, [P(LEANS, 0, 0.45, 0.1, 1.0, 0.98)]], [1, 11, [P(LOOKS, 0, 0.8, 0.15, 0.66, 0.78), P(FILMS, 0.7, 1.4, 0, 1.0, 0.12)]], [1, 33, [P(RIDER, 0, 2.2, -0.1, 1.02, 0.35), P(LOOKS, -0.9, 2.0, 0.1, 0.96, 0.62), P(LOOKS, -1.5, 1.2, 0.3, 0.72, 0.9)]],
  [2, -24, [P(FILMS, 0, 1.5, 0, 1.01, 0.42), P(POCKETS, -1.0, 2.0, 0.3, 1.04, 0.05)]], [2, 14, [P(LEANS, 0, 0.45, 0, 0.98, 0.7), P(POINTS, 0.9, 0.9, -0.2, 0.7, 0.3)]], [2, 36, [P(LOOKS, 0, 6.0, 0.2, 0.97, 0.52)]],
  [3, -35, [P(LOOKS, 0, 1.2, 0, 0.96, 0.22), P(LEANS, 0.8, 0.45, 0, 1.03, 0.6)]], [3, 6, [P(POCKETS, 0, 2.8, 0, 1.0, 0.82), P(FILMS, 0.9, 2.4, -0.2, 0.95, 0.08), P(POINTS, -0.9, 2.2, 0.3, 1.02, 0.44)]], [3, 27, [P(RIDER, 0, 1.4, 0, 1.0, 0.17)]],
];
const NECK = [0, 0, 0, 0, 0.17, 0];                                            // how far forward the neck is of whoever leans

export class Hall {
  constructor(G, P_, crowd, few = false) {
    this.G = G; P_.crowd = G.program('crowd', CROWD_V, CROWD_F); P_.rail = G.program('rail', RAIL_V, RAIL_F); this.P = P_; const by = [[], [], [], [], [], []]; let k = 0;
    for (const [side, s, who] of GROUPS) { if (few && k % 2 && side > 1) { k++; continue; } k++; const t = side * PI / 2, c = cos(t), n = sin(t); for (const q of who) { const x = s + q.x, z = R + q.z, seed = (Math.abs(Math.sin(x * 12.9898 + side * 78.233 + z * 3.1)) * 43758.5453) % 1; by[q.f].push([x * c + z * n, -x * n + z * c, t + PI + q.a, q.s, seed, q.c, NECK[q.f], t + PI + q.a]); } }
    // each figure is a run of triangles of its own
    const runs = [0, 1, 2, 3, 4, 5].map(() => []), { idx, col } = crowd; for (let i = 0; i < idx.length; i += 3) runs[Math.round(col[idx[i] * 4 + 1] / 25.5)].push(idx[i], idx[i + 1], idx[i + 2]);
    this.who = runs.map((r, f) => { const n = by[f].length, a = new Float32Array(n * 4), b = new Float32Array(n * 4); by[f].forEach((v, i) => { a.set(v.slice(0, 4), i * 4); b.set(v.slice(4), i * 4); }); return { n, m: G.mesh([{ data: crowd.pos, size: 3 }, { data: crowd.nor, size: 3 }, { data: crowd.col, size: 4 }], new idx.constructor(r), [{ data: a, size: 4 }, { data: b, size: 4 }]) }; }); this.places = by.flat(); this.rail = this.fence();
  }
  // posts every two meters and a bit, two rails, and a lamp on every sixth post. Each stick is a line with four corners round it, which the shader pushes out as far as the stick is thick
  fence() {
    const p = [], n = [], c = [], ix = [], stick = (a, b, w, kind) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), u = d.map(v => v / l), e = Math.abs(u[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0], x = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], o = p.length / 3; for (const q of [a, b]) for (let i = 0; i < 4; i++) { const t = i * PI / 2 + PI / 4; p.push(...q); n.push(...[0, 1, 2].map(j => x[j] * cos(t) + e[j] * sin(t))); c.push(kind * 25.5, 0, 0, Math.min(255, w * 2550)); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push(o + i, o + j, o + i + 4, o + j, o + j + 4, o + i + 4); } ix.push(o + 4, o + 5, o + 6, o + 4, o + 6, o + 7); };
    for (const [x, z, , s] of this.places) { const o = p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + a * 0.62 * s, 0.006, z + b * 0.62 * s); n.push(a, 0, b); c.push(51, 0, 0, 0); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }          // a little shadow under each visitor
    const N = 48, at = (side, s) => { const t = side * PI / 2; return [s * cos(t) + R * sin(t), -s * sin(t) + R * cos(t)]; }; for (let side = 0; side < 4; side++) { for (let i = 0; i < N; i++) { const s = -R + 2 * R * i / N, [x, z] = at(side, s); stick([x, 0, z], [x, 1.06, z], 0.026, 0); if (i % 6 === 0) { stick([x, 1.06, z], [x, 1.20, z], 0.055, 1); stick([x, 1.20, z], [x, 1.225, z], 0.075, 0); } } for (const [y, w] of [[1.06, 0.032], [0.60, 0.014], [0.18, 0.014]]) for (let i = 0; i < N; i++) { const a = at(side, -R + 2 * R * i / N), b = at(side, -R + 2 * R * (i + 1) / N); stick([a[0], y, a[1]], [b[0], y, b[1]], w, 0); } }
    return this.G.mesh([{ data: new Float32Array(p), size: 3 }, { data: new Float32Array(n), size: 3 }, { data: new Uint8Array(c), size: 4 }], new Uint16Array(ix));
  }
  draw(base, eye, look) { const { G, P } = this, w = { uFace: 0, uCell: [0, 0], uFlip: 1, uAir: true, uLook: look }; for (const q of this.who) { if (!q.n) continue; G.use(P.crowd, base, eye, w); G.draw(q.m, q.n); } }
  // afterwards, over the rest: sticks that let through what is behind them
  sticks(base, eye) { const { G, P } = this; G.use(P.rail, base, eye, { uFace: 0, uCell: [0, 0], uFlip: 1, uAir: true }); G.draw(this.rail); }
}
export const RAILING = R;
