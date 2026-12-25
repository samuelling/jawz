// The small fish, drawn: bodies that bend as they swim, fins you can see through, scales that catch the light, eyes that look about.
// Bodies and side views are made by tools/fish.py; who goes where and why is in shoal.js.
import { HEAD, WATER, PLACE, CUT, LIT } from './glsl.js';
import { loadText, unpack, readMesh } from './mesh.js';

// aInst place and length, aInst2 which way it points and its roll, aInst3 a number of its own, bend, gape, how far the fins are spread,
// aInst4 where the tail is in its beat and how hard it beats, where the side fins are in their stroke and how far they swing
export const FISH_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr; layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2; layout(location=5) in vec4 aInst3; layout(location=6) in vec4 aInst4;` + WATER + PLACE + `
uniform vec3 uHinge; uniform vec2 uJawP; out vec3 vN; out vec3 vT; out vec3 vB; out vec3 vL; out vec4 vA; flat out vec2 vK;
void main(){ vec3 q=aPos, n=aNor; int part=int(aAttr.r*8.+.5); float t=aAttr.g, sg=q.z<0.?-1.:1., own=aInst3.x*6.2832; vL=vec3(aPos.xy,float(part)); vA=aAttr; vK=vec2(aInst3.x,aInst3.w);
  if(part==0){ if(t>0.){ float a=aInst3.z*.62*t, c=cos(a), s=sin(a); vec2 d=q.xy-uJawP; q.xy=uJawP+vec2(d.x*c+d.y*s,d.y*c-d.x*s)+vec2(.012,.0)*aInst3.z*t; } float g=smoothstep(.20,.27,q.x)*smoothstep(.37,.30,q.x); q.z*=1.+.045*g*(.5+.5*sin(uTime*5.3+own*3.)); }
  else if(part==2){ float f=1.-aInst3.w, h=aAttr.b*.16; q.y-=(q.y>0.?1.:-1.)*h*t*.62*f; q.x-=h*t*.42*f; q.z+=t*t*h*(.16*sin(uTime*3.1+own+aAttr.a*7.)+.55*aInst3.y*(aAttr.a-.3)); }
  else if(part==4){ vL.xy=vec2(mix(.255,.525,t),mix(.255,.180,aAttr.a)); vec3 d=q-vec3(uHinge.xy,uHinge.z*sg); float w=aInst4.w, ph=aInst4.z+(sg>0.?0.:.35), a=.10+w*(.62+.60*sin(ph-1.3*t)), tw=w*.75*cos(ph-.8*t), c=cos(a), s=sin(a); vec3 e=vec3(d.x*c,d.y*cos(tw),d.z*sg-d.x*s+d.y*sin(tw)*.6); e.x+=d.y*sin(tw)*.7; q=vec3(uHinge.xy,uHinge.z*sg)+vec3(e.xy,e.z*sg); n=normalize(vec3(s,-sin(tw)*.7,c*sg)); }
  else if(part==5){ vL.xy=vec2(mix(.255,.525,t),mix(-.200,-.255,aAttr.a)); float f=1.-aInst3.w; q.y+=t*.030*f; q.z*=1.-.45*t*f; q.y+=.006*t*sin(uTime*2.7+own); }
  // the wave that runs down the body, and the arc it holds in a turn
  float s=.5-q.x, amp=aInst4.y, k=5.6, env=.007+.021*s+.082*s*s*s, dv=.021+.246*s*s, ph=aInst4.x-k*s, b=aInst3.y, z0=amp*env*sin(ph)+b*(s-.36)*abs(s-.36)*1.25+b*.04*s, dz=amp*(dv*sin(ph)-k*env*cos(ph))+b*2.5*abs(s-.36)+b*.04; if(part==3){ float lag=t*t*.035*amp; z0-=lag*cos(ph)*1.2; }
  float l=inversesqrt(1.+dz*dz); vec3 T=vec3(l,0.,-dz*l), S=vec3(dz*l,0.,l); vec3 p=vec3(q.x,q.y,z0)+S*q.z, m=T*n.x+vec3(0,n.y,0)+S*n.z;
  vec3 f=normalize(aInst2.xyz), r=normalize(cross(f,vec3(0,1,0))+vec3(1e-4,0,0)), u=cross(r,f); float ro=aInst2.w; r=r*cos(ro)+u*sin(ro); u=cross(r,f); float L=aInst.w; vN=f*m.x+u*m.y+r*m.z; vT=f*T.x+r*T.z; vB=u; gl_Position=thin(within(aInst.xyz+(f*p.x+u*p.y+r*p.z)*L),vN,.005*L); }`;
export const FISH_F = HEAD + WATER + CUT + LIT + `in vec3 vN; in vec3 vT; in vec3 vB; in vec3 vL; in vec4 vA; flat in vec2 vK; uniform sampler2D tFA, tFB; uniform vec4 uTile; uniform int uIris; uniform float uNight, uFin;
// what the water looks like in a direction: bright overhead, dark below, and the sun's own beam
vec3 round_(vec3 d,float tight){ float y=min(vX.y,0.); vec3 up=skyAt(y)*1.25, side=skyAt(y)*.20+sideAt(vX)*.5+uDeep*2., dn=uDeep*2.+skyAt(y)*.05; vec3 e=mix(dn,side,smoothstep(-.75,.05,d.y)); return mix(e,up,smoothstep(.10,.92,d.y)); }
// daylight comes from above: a flank is lit softly, a back brightly, a belly hardly at all. The diver's lamp only lifts the shadows a little, and glints
vec3 litF(vec3 X,vec3 n,vec3 V,vec3 al,float lampK){ if(X.y>surf(clamp(X.xz,-A,A)).x) return lit(X,n,V,al,.4,1.,0.); vec3 b1=beamDown(X+n*.02,vD*uPxL+.008,.05), L2=vec3(-uSunW.x,uSunW.yz); float wr=dot(n,uSunW)*.5+.5; vec3 E=b1*max(dot(n,uSunW)*.92+.08,0.)+beamBack(X,.08)*max(dot(n,L2),0.)+beamSide(X)*max(dot(n,uSunS),0.)*.8+ambient(X,n)*mix(.42,1.22,n.y*.5+.5)+uSunE*fade(max(-X.y,0.)*1.5)*.16*wr*wr*wr;
  vec3 lamp=uLampE*lampK*(max(dot(n,V),0.)*.9+.1)*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10); return al*near3(E+lamp)/PI; }
void main(){ cut(); cutTop(); int part=int(vL.z+.5); vec3 n=normalize(vN), V=toEye(), X=vX; float px=vD*uPxL; if(dot(n,V)<0.) n=part>1?-n:normalize(n-V*dot(n,V)*1.05);
  if(part==1){ // the eye: a clear dome over a wide pupil. It looks about, a little at a time
    float a=vA.g*6.2832, r=vA.a, k=floor(uTime*1.15+vK.x*17.); vec2 g=vec2(fract(sin(k*12.9+vK.x*91.)*4375.5),fract(sin(k*7.3+vK.x*57.)*9137.1))-.5; vec2 e=vec2(cos(a),sin(a))*r-g*vec2(.16,.10); float d=length(e*vec2(.94,1.)), pw=clamp(px*60.,.03,.3);
    vec3 i0=uIris==0?vec3(.050,.060,.078):uIris==1?vec3(.21,.070,.018):uIris==2?vec3(.34,.165,.030):uIris==3?vec3(.030,.17,.20):uIris==4?vec3(.21,.026,.012):uIris==5?vec3(.16,.105,.028):uIris==6?vec3(.20,.060,.028):vec3(.27,.25,.18);
    float st=.72+.55*nz(vec2(a*2.1,d*.6+vK.x),.9,px*20.).g; vec3 al=mix(i0*st,i0*1.7+.05,smoothstep(.10,.0,abs(d-.52))*.75)*mix(.62,1.15,smoothstep(.6,-.7,e.y)); al=mix(vec3(.0022),al,smoothstep(.47-pw,.47+pw,d)); al*=1.-.80*smoothstep(.76,.96,d); vec3 h=reflect(-V,n); vec3 c=litF(X,n,V,al,.55); float F=.025+.60*p5(1.-max(dot(n,V),0.)); c+=near3(round_(h,1.))*(F*1.3+.05*smoothstep(.45,.80,h.y))+beamDown(X,.03,-1.)*pow(max(dot(h,uSunW),0.),420.)*.55+uLampE*pow(max(dot(n,V),0.),900.)*.02/(1.+vD*vD*.1); put(c,1.); return; }
  vec2 uv=uTile.xy+uTile.zw*vec2((.53-vL.x)/1.06,(.265-vL.y)/.53); vec4 S=texture(tFA,uv); vec2 B=texture(tFB,uv).rg; vec3 al=S.rgb; float sil=B.r;
  if(part>1){ if(S.a<.03) discard; float a=max(S.a,.44*smoothstep(.03,.15,S.a)); al*=mix(.80,1.,smoothstep(.10,.60,S.a)); if(part==2) a*=mix(1.,.9,vA.g); n=normalize(n+.35*(B.g-.5)*vT); vec3 E=litF(X,n,V,vec3(PI),.40)*.62+litF(X,-n,V,vec3(PI),.0)*.62*mix(vec3(1.),al,.5), c=mix(al*E/PI*1.12,litF(X,n,V,al,.42),smoothstep(.72,1.,S.a)); vec3 r=reflect(-V,n); c+=near3(round_(r,1.))*.05+beamDown(X,.05,-1.)*pow(max(dot(r,uSunW),0.),30.)*.05; c+=vec3(.03,.34,1.)*uNight*.010; put(c,clamp(a*uFin,0.,1.)); return; }
  // relief of scales, gill covers and lips, from the picture's own slope
  float fine=exp(-px*340.); vec2 e=vec2(1.)/vec2(textureSize(tFB,0)); float hx=texture(tFB,uv-vec2(e.x,0)).g-texture(tFB,uv+vec2(e.x,0)).g, hy=texture(tFB,uv-vec2(0,e.y)).g-texture(tFB,uv+vec2(0,e.y)).g; vec3 T=normalize(vT), U=normalize(vB); n=normalize(n-(T*hx+U*hy)*3.1*(.35+.65*fine)*smoothstep(.02,.35,length(vec2(dot(n,cross(T,U)),.05))));
  // each scale is a small mirror, set at its own slight angle, and all of them stand upright whatever the curve of the flank: that is how silver fish vanish, and why they flash when they roll
  float cell=nz(vL.xy+vK.x,31.,px*14.).g; vec3 m=normalize(mix(n,normalize(vec3(n.x,n.y*.25,n.z)+1e-4),.65*sil)+(cell-.5)*.22*U*fine+(cell-.5)*.10*T*fine); vec3 r=reflect(-V,m); float ndv=max(dot(n,V),0.), F=.03+.97*p5(1.-ndv);
  vec3 c=litF(X,n,V,al*(1.-.72*sil),.42); if(uIris==2||uIris==6) c+=al*al*.10*(skyAt(X.y).b*.5+uLampE.b*.05);      // orange that glows a little in blue light
 vec3 sun=beamDown(X,.05+px,.05); float sp=max(dot(r,uSunW),0.); vec3 film=.80+.20*cos(6.2832*(vec3(.02,.36,.70)+ndv*.85+cell*.35+vL.y*2.));
  vec3 mir=near3(round_(r,1.))*1.25+sun*(pow(sp,9.)*.34+pow(sp,60.)*1.1); c+=mir*sil*film*mix(vec3(1.),al*1.35,.45)*1.05+uLampE*sil*pow(max(dot(m,V),0.),7.)*.055*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10); vec3 rw=reflect(-V,n); c+=(near3(round_(rw,1.))*(F*.55+.045*smoothstep(.30,.95,rw.y))+sun*pow(max(dot(rw,uSunW),0.),26.)*.060)*(1.-.5*sil); { float g=max(dot(normalize(n+(cell-.5)*.55*U*fine+(fract(cell*7.3)-.5)*.40*T*fine),V),0.); c+=uLampE*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10)*(pow(g,140.)*(.030+.30*sil)+pow(ndv,40.)*.012); }
  c+=vec3(.03,.34,1.)*uNight*(.004+.030*pow(1.-ndv,2.)); put(c,1.); }`;

export class FishSet {
  static async load(G, base) {
    const { gl } = G, pic = async (n, srgb) => { const im = await createImageBitmap(await (await fetch(`${base}/${n}.webp`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); im.close?.(); return { t }; };
    const [m, a, b] = await Promise.all([loadText(`${base}/fish.mesh.txt`).then(unpack).then(readMesh), pic('fish', true), pic('fishb', false)]); return new FishSet(G, m, a, b);
  }
  constructor(G, m, tA, tB) {
    this.G = G; this.tA = tA; this.tB = tB; this.k = {}; const [cx, cy] = m.head.grid, { gl } = G;
    for (const k in m.head.kinds) { const q = m.head.kinds[k]; this.k[k] = { u: { uTile: [q.tile[0] / cx, q.tile[1] / cy, 1 / cx, 1 / cy], uIris: q.iris, uHinge: q.pec, uJawP: q.jaw }, lod: q.lod.map(([o, n, io, il, body]) => ({ o, n, idx: m.idx.subarray(io, io + il), body, geo: [m.pos.subarray(o * 3, (o + n) * 3), m.nor.subarray(o * 3, (o + n) * 3), m.col.subarray(o * 4, (o + n) * 4)], max: 0, i: 0, a: null, mesh: null })) }; }
    this.gl = gl;
  }
  // room for n of a kind at each grade of fineness
  room(l, n) { const max = Math.max(8, Math.ceil(n * 1.35)), a = [0, 1, 2, 3].map(() => new Float32Array(max * 4)); if (l.a) a.forEach((v, i) => v.set(l.a[i].subarray(0, l.i * 4))); if (l.mesh) { for (const b of l.mesh.bufs) this.gl.deleteBuffer(b); this.gl.deleteVertexArray(l.mesh.v); } l.a = a; l.max = max; l.mesh = this.G.mesh([{ data: l.geo[0], size: 3 }, { data: l.geo[1], size: 3 }, { data: l.geo[2], size: 4 }], new Uint16Array(l.idx), a.map(data => ({ data, size: 4, dynamic: true }))); }
  begin(cam, px) { this.cam = cam; this.px = px; for (const k in this.k) for (const l of this.k[k].lod) l.i = 0; }
  // one fish: where, how long, which way, roll, a number of its own, bend, gape, fins spread, tail phase and strength, side fin phase and swing
  put(k, x, y, z, L, fx, fy, fz, roll, own, bend, gape, open, tp, ta, pp, pa) {
    const c = this.cam, d = Math.hypot(x - c[0], y - c[1], z - c[2]), w = L / (Math.max(d - L * 0.4, 0.05) * this.px), l = this.k[k].lod[w > 95 ? 0 : w > 26 ? 1 : 2]; if (l.i >= l.max) this.room(l, l.i + 1); const j = l.i++ * 4, [a, b, e, f] = l.a; a[j] = x; a[j + 1] = y; a[j + 2] = z; a[j + 3] = L; b[j] = fx; b[j + 1] = fy; b[j + 2] = fz; b[j + 3] = roll; e[j] = own; e[j + 1] = bend; e[j + 2] = gape; e[j + 3] = open; f[j] = tp; f[j + 1] = ta; f[j + 2] = pp; f[j + 3] = pa;
  }
  end() { const { G } = this; for (const k in this.k) for (const l of this.k[k].lod) if (l.i) l.a.forEach((v, i) => G.refill(l.mesh, 3 + i, v.subarray(0, l.i * 4))); }
  // bodies are solid. Fins are laid over what is behind them, so they come after everything solid has been drawn
  draw(P, base, eye, w, night, fins, only) {
    const { G, gl } = this; G.use(P, base, eye, w, { tFA: this.tA, tFB: this.tB, uNight: night, uFin: 1 }); for (const k in this.k) { if (only && !only(k)) continue; const q = this.k[k]; let first = true; for (const l of q.lod) { if (!l.i) continue; if (first) { G.use(P, q.u); first = false; } gl.bindVertexArray(l.mesh.v); if (fins) { if (l.idx.length > l.body) gl.drawElementsInstanced(gl.TRIANGLES, l.idx.length - l.body, l.mesh.type, l.body * 2, l.i); } else gl.drawElementsInstanced(gl.TRIANGLES, l.body, l.mesh.type, 0, l.i); } } gl.bindVertexArray(null);
  }
}
