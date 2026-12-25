// Fur seals, drawn: a skinned body, bare black flippers, and a coat that is brown and plush when dry, black and sleek when wet.
import { HEAD, WATER, PLACE, CUT, LIT, DAY, BALLS } from './glsl.js';
import { loadMesh } from './mesh.js';
import { SealRig } from './sealrig.js';

export const SEAL_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr; layout(location=3) in vec4 aBone; layout(location=4) in vec4 aWt;` + WATER + PLACE + `
uniform sampler2D tRig; uniform int uSeal; uniform float uShell; uniform bool uHair; out vec3 vN; out vec3 vT; out vec3 vR; out vec4 vA; out float vH; flat out vec4 vS; flat out vec4 vK;
void main(){ vec4 a=vec4(0),b=vec4(0),c=vec4(0); for(int i=0;i<4;i++){ float w=aWt[i]; if(w<=0.) continue; int k=int(aBone[i]*255.+.5)*3; a+=w*texelFetch(tRig,ivec2(k,uSeal),0); b+=w*texelFetch(tRig,ivec2(k+1,uSeal),0); c+=w*texelFetch(tRig,ivec2(k+2,uSeal),0); }
  vec4 p=vec4(aPos,1); vec3 X=vec3(dot(a,p),dot(b,p),dot(c,p)), n=normalize(vec3(dot(a.xyz,aNor),dot(b.xyz,aNor),dot(c.xyz,aNor))), T=-normalize(vec3(a.x,b.x,c.x)); T=normalize(T-n*dot(T,n)); float L=length(vec3(a.y,b.y,c.y)); vS=texelFetch(tRig,ivec2(54,uSeal),0); vK=texelFetch(tRig,ivec2(55,uSeal),0);
  // where it lies on the planks its weight presses it flat
  if(vK.w>-900.){ float d=(dot(X,vK.xyz)-vK.w)/L, e=.5*(d+sqrt(d*d+.00016)), f=e-d; X+=vK.xyz*(f*L)+(n-vK.xyz*dot(n,vK.xyz))*(f*.55*L); }
  float s=.42-aPos.x, len=.0085*(1.-smoothstep(.0,.5,aAttr.r))*mix(.30,1.,smoothstep(.05,.22,s))*(aAttr.g>.1?0.:1.)*mix(1.,.62,vS.y); X+=(n*mix(.62,.40,vS.y)+T*.95)*(len*uShell*L);
  vN=n; vT=T; vR=aPos; vA=aAttr; vH=len>0.?uShell:0.; bool hair=aAttr.g>.7&&aAttr.g<.8; if(uShell>0.&&len<=0.) vH=-1.; if(hair) vH=uHair?0.:-1.; else if(uHair) vH=-1.; gl_Position=thin(within(X),n,.005); }`;
export const SEAL_F = HEAD + WATER + CUT + LIT + DAY + BALLS + `in vec3 vN; in vec3 vT; in vec3 vR; in vec4 vA; in float vH; flat in vec4 vS; flat in vec4 vK; uniform float uNight; uniform int uSeal;
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
void main(){ if(vH<0.) discard; cut(); vec3 n=normalize(vN), T=normalize(vT), V=toEye(), X=vX; bool air=uAir; if(dot(n,V)<0.) n=normalize(n-V*dot(n,V)*1.05); float wetK=vS.y, bare=vA.r, s=.42-vR.x, az=abs(vR.z), yc=mix(.012,-.008,smoothstep(.10,.32,s)), ph=atan(az,vR.y-yc), rr=length(vec2(az,vR.y-yc)), px=vD*uPxL; int kind=int(vA.g*4.+.5);
  vec2 sh=air?balls(X,n,uSeal):vec2(1); float up=air&&vK.w>-900.?dot(X,vK.xyz)-vK.w:9., occ=vA.b*sh.y*(up<2.?mix(.30,1.,smoothstep(0.,.16,up+.14*max(n.y,0.))):1.); float sun=sh.x*smoothstep(.05,.55,vA.b);
  if(kind==4){ // the eye: big, black and wet. The lid comes down over it
    vec2 e=(vA.rb-.5)*2.; float d=length(e), lid=mix(1.2,-1.1,vS.x); vec3 r=reflect(-V,n); if(e.y>lid-.18*e.x*e.x){ vec3 al=vec3(.050,.037,.027)*mix(1.,.5,wetK); put(air?al*(uSunE*max(dot(n,uSunA),0.)*.4*sun+uSkyE*.7*occ+uGlowC)/PI:dayW(X,n,V,al,.5,1.),1.); return; }
    vec3 al=mix(vec3(.0015),vec3(.050,.021,.009)*(.7+.6*texture(tN,vec2(atan(e.y,e.x)*.5,d*.2)).g),smoothstep(.40,.50,d)*smoothstep(1.,.72,d)); vec3 c; float F=.022+.978*p5(1.-max(dot(n,V),0.)); if(air) c=al*(uSunE*max(dot(n,uSunA),0.)*.4*sun+uSkyE*.8)/PI+uSkyE*(F*1.2+.012)*smoothstep(-.15,.75,r.y)+uSunE*pow(max(dot(r,uSunA),0.),500.)*1.5*sun; else c=dayW(X,n,V,al,.5,1.)+near3(round_(r,1.))*(F*1.2+.03*smoothstep(.3,.8,r.y))+uLampE*pow(max(dot(n,V),0.),700.)*.02/(1.+vD*vD*.1); put(c,1.); return; }
  if(kind==3){ vec3 al=mix(vec3(.10,.08,.06),vec3(.50,.44,.34),smoothstep(.4,.9,fract(vA.b*7.+vR.y*90.))); float a=clamp(.0011/max(px,1e-5),0.,1.)*.85; put(air?al*(uSunE*.22*sun+uSkyE*.8+uGlowC)/PI:dayW(X,n,V,al,.5,1.),a); return; }
  // the coat: patches, clumps that run from nose to tail, and grey tips
  float big=texture(tN,vec2(vR.x*1.7+vS.w*7.,ph*.42)).r, cl=texture(tN,vec2(vR.x*5.5+vS.w*3.,ph*rr*46.)).g, fi=texture(tN,vec2(vR.x*17.,ph*rr*170.+vS.z)).g; float pale=vA.a, tn=vS.z; vec3 back=mix(vec3(.058,.041,.028),vec3(.128,.098,.068),smoothstep(.2,.8,big*.7+tn*.3)), fr=mix(vec3(.225,.165,.100),vec3(.31,.245,.165),tn); vec3 al=mix(back,fr,clamp(pale*1.15+.35*(cl-.5),0.,1.)); al*=(.62+.80*cl)*(.80+.40*fi); al+=vec3(.060,.052,.042)*smoothstep(.55,.85,fi)*(1.-pale); vec3 wt=pow(al,vec3(1.28))*vec3(.42,.38,.35)*(.55+.9*cl); al=mix(al,wt,wetK);
  vec3 skin=vec3(.026,.023,.022)*(.65+.7*texture(tN,vR.xz*9.+vR.y*4.).g+.35*texture(tN,vR.xz*31.).r); al=mix(al,skin,smoothstep(.25,.65,bare+.25*(cl-.5))); float fur=1.-smoothstep(.25,.65,bare); if(kind==1){ al=vec3(.010,.009,.009); fur=0.; }
  float alpha=1.; if(vH>0.){ if(bare>.45) discard; float K=mix(430.,200.,wetK); vec3 g=vR*vec3(K*.55,K,K)+.6*(texture(tN,vR.xy*9.+vR.z*7.).rgb-.5); vec3 id=floor(g), f=fract(g)-.5; f+=(vec3(h3(id),h3(id+7.),h3(id+13.))-.5)*.5; float len=.45+.55*h3(id+3.), d=length(f), t=vH/len; float w=max(px*K*.7,.05); alpha=(1.-smoothstep(.62*(1.-t*t)-w,.62*(1.-t*t)+w,d))*step(t,1.); alpha*=mix(1.,.75,vH); if(alpha<.02) discard; al*=mix(.62,1.42,vH)*(.72+.56*h3(id+21.)); } else if(fur>.5) al*=.94;
  // light: hairs scatter it along a cone about themselves, so a coat shines in bands across the way it lies
  vec3 q=vec3(cl,fi,big)-.5; vec3 m=normalize(n+(q.x*.55+q.y*.35)*cross(n,T)*fur*mix(.7,1.1,wetK)+T*q.y*.25*fur), tt=normalize(T+n*(q.x*.55+q.y*.4)*fur); float ndv=max(dot(n,V),0.); vec3 c;
  if(air){ float nl=dot(m,uSunA), w=mix(.32,.10,wetK)*fur, dif=max(nl+w,0.)/(1.+w)*sun; vec3 E=uSunE*dif*.40+(uSkyE*(.55+.65*m.y)+uGlowC*1.6*(1.-m.y))*occ; vec3 h=normalize(V+uSunA); float th=dot(tt,h), sp=sqrt(max(1.-th*th,0.)), at=smoothstep(-.1,.4,dot(n,uSunA))*sun; c=al*E/PI; c+=uSunE*.40*at*fur*pow(sp,mix(26.,150.,wetK))*mix(al*.55+.006,vec3(.034)*(.15+1.7*smoothstep(.45,.8,cl)),wetK); vec3 sk=uSkyE*occ; float f3=pow(1.-ndv,3.); c+=sk*f3*fur*(al*1.1+.010)*mix(1.,.6,wetK); c+=uSunE*.40*sun*f3*pow(max(dot(-V,uSunA),0.),3.)*(al*2.+.02)*fur; vec3 r=reflect(-V,m); float gl=mix(.10,.62,wetK)*mix(1.,.8,fur); if(kind==1) gl=1.; float F=.02+.98*p5(1.-max(dot(m,V),0.)); c+=uSkyE*F*smoothstep(-.1,.8,r.y)*gl*occ+uSunE*pow(max(dot(r,uSunA),0.),mix(14.,70.,gl))*gl*mix(.012,.10,gl)*sun; }
  else { c=dayW(X,m,V,al,.42,occ); vec3 r=reflect(-V,m); float F=.02+.98*p5(1.-ndv); vec3 b=beamDown(X,.05+px,.05); float th=dot(tt,normalize(V+uSunW)), sp=sqrt(max(1.-th*th,0.)); c+=b*pow(sp,70.)*.018*max(dot(n,uSunW)*.8+.2,0.)*fur; c+=near3(round_(r,1.))*(F*.35+.020*smoothstep(.2,.9,r.y))*mix(1.,.7,fur); c+=near3(skyAt(X.y))*pow(1.-ndv,2.5)*(.018+al*.35)*fur; /* a film of air held in the underfur */ c+=vec3(.03,.34,1.)*uNight*.05*pow(1.-ndv,2.)*smoothstep(-.1,.05,surf(X.xz).x-X.y)*cl; }
  put(c,alpha); }`;

export class Seals {
  static async load(G, base) { return new Seals(G, await loadMesh(`${base}/seal.mesh.txt`)); }
  constructor(G, m, max = 12) {
    this.G = G; this.max = max; this.rig = new SealRig(m.head, m); this.data = new Float32Array(56 * 4 * max); this.tex = G.texture(56, max, 'rgba32f', { filter: 'nearest' }); this.n = 0; this.list = []; this.ball = new Float32Array(96 * 4);
    this.lod = m.head.lods.map(([o, n, io, il]) => G.mesh([{ data: m.pos.slice(o * 3, (o + n) * 3), size: 3 }, { data: m.nor.slice(o * 3, (o + n) * 3), size: 3 }, { data: m.col.slice(o * 4, (o + n) * 4), size: 4 }, { data: m.bone.slice(o * 4, (o + n) * 4), size: 4 }, { data: m.wt.slice(o * 4, (o + n) * 4), size: 4 }], new Uint16Array(m.idx.subarray(io, io + il))));
  }
  // see: where they should all be looking, if anything is worth it
  step(list, dt, see) { this.list = list.slice(0, this.max); this.n = this.list.length; for (const s of this.list) this.rig.step(s, dt, see); }
  // once a frame, before the first of them is drawn: bones to the graphics card, and how finely each needs drawing
  pack(cam, px) {
    const D = this.data; let nb = 0; this.what = this.list.map((s, i) => { if (!s.rig) return null; D.set(s.rig.out, i * 224); this.ball.set(s.rig.ball, i * 32); nb = (i + 1) * 8; const d = Math.max(0.1, Math.hypot(s.p[0] - cam[0], s.p[1] - cam[1], s.p[2] - cam[2]) - s.L * 0.4), w = s.L / (d * px); return { i, w, l: w > 420 ? 0 : w > 130 ? 1 : w > 34 ? 2 : 3 }; }).filter(Boolean); this.balls = nb; if (this.n) this.G.upload(this.tex, D); this.what.sort((a, b) => b.w - a.w); this.what.forEach((q, k) => { q.shells = q.w > 330 && k < 3 ? Math.min(12, 4 + (q.w / 110 | 0)) : 0; });
  }
  shade() { return { uBall: this.ball, uBalls: this.balls || 0 }; }
  draw(P, base, eye, w, night, plain) {
    if (!this.what?.length) return; const { G } = this, { gl } = G; G.use(P, base, eye, w, { tRig: this.tex, uNight: night, uShell: 0, uHair: false, ...this.shade() }); for (const q of this.what) { G.use(P, { uSeal: q.i }); G.draw(this.lod[q.l]); }
    if (plain) return; let on = false; for (const q of this.what) { if (!q.shells) continue; if (!on) { on = true; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } G.use(P, { uSeal: q.i }); const m = this.lod[q.l]; if (!q.l) { G.use(P, { uHair: true, uShell: 0 }); G.draw(m); G.use(P, { uHair: false }); } for (let k = 1; k <= q.shells; k++) { G.use(P, { uShell: k / q.shells }); G.draw(m); } } if (on) { gl.disable(gl.BLEND); gl.depthMask(true); }
  }
}
