// Shader text. Everything is drawn in the tank's own frame: origin at the middle, y = 0 at the still water line.
import { DIM, SC } from './dim.js';
export { DIM, SC };
export const LT = DIM.A / 4, NRIP = 48;          // side of the repeating tile of ripples, and how many waves make it
const D = DIM, f1 = x => Number.isInteger(x) ? x + '.' : String(x);
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define PI 3.14159265
const float A=${f1(D.A)}, H=${f1(D.H)}, RIM=${f1(D.RIM)}, GT=${f1(D.GT)}, BASE=${f1(D.BASE)}, HC=${f1(D.HC)}, HW=${f1(D.HW)}, AP=${f1(D.AP)}, SC=${f1(SC)}, LT=${f1(LT)}, NW=1.333;
float p5(float x){ x=max(x,0.); return x*x*x*x*x; }
`;

// ---- the water surface, light under water, and how flat glass bends a view ----
export const WATER = `
uniform sampler2D tH, tC, tD, tR; uniform sampler2DShadow tS; uniform sampler2D tN;
uniform vec3 uCam, uSunA, uSunW, uSunS, uSunE, uSkyE, uSideL, uAbs, uDeep; uniform float uSca, uAmp, uTime; uniform vec4 uShC; uniform vec3 uGlowC; uniform vec3 uRaft, uRaftN; uniform float uDeck;
vec4 nz(vec2 q,float k,float px){ return textureLod(tN,q*k,log2(max(px*k*512.,1.))); }
vec4 surf(vec2 p){ vec4 s=textureLod(tH,(p+A)/(2.*A),0.); vec2 m=mod(p+A,4.*A); s.y*=m.x<2.*A?1.:-1.; s.z*=m.y<2.*A?1.:-1.; return s; }
vec3 foldP(vec3 p){ vec2 m=mod(p.xz+A,4.*A); p.xz=A-abs(m-2.*A); return p; }
vec3 foldS(vec3 p){ vec2 m=mod(p.xz+A,4.*A); return vec3(m.x<2.*A?1.:-1.,1.,m.y<2.*A?1.:-1.); }
// sunlight focused by the surface, d metres down: broad lenses made by the tank's waves times the fine net made by the ripples. w is how wide a patch to average.
float pick4(vec4 c,float k){ return k<1.?mix(c.r,c.g,k):k<2.?mix(c.g,c.b,k-1.):mix(c.b,c.a,min(k-2.,1.)); }
float caus(vec2 q,float d,float w){ float kb=d<25.?max(d-9.,0.)/16.:d<50.?1.+(d-25.)/25.:2.+(d-50.)/30., kf=d<4.?max(d-1.5,0.)/2.5:d<10.?1.+(d-4.)/6.:2.+(d-10.)/16.;
  float a=pick4(textureLod(tC,(q+A)/(2.*A),log2(max(w*1024./(2.*A),1.))),kb), l=log2(max(w*512./LT,1.)), b=pick4(textureLod(tD,q/LT+.5,l),kf), b2=pick4(textureLod(tD,mat2(.8,.6,-.6,.8)*q/(LT*1.31)+.17,l),kf); b=mix(b,b2,smoothstep(.35,.65,textureLod(tN,q*.021,2.).r)); return mix(1.,a,smoothstep(0.,9.,d))*mix(1.,b,smoothstep(0.,1.2,d)); }
float shade1(vec2 q,float y){ vec3 s=vec3((q-uShC.xy)/uShC.z*.5+.5,(RIM-y-.022)/(H+RIM)); if(any(lessThan(s.xy,vec2(.004)))||any(greaterThan(s.xy,vec2(.996)))) return 1.; return texture(tS,s); }
float shadeS(vec2 q,float y,float r){ if(any(greaterThan(abs(q-uShC.xy),vec2(uShC.z)))) return 1.; float a=0.; for(int i=0;i<6;i++){ float t=float(i)*2.4; a+=shade1(q+r*sqrt((float(i)+.5)/6.)*vec2(cos(t),sin(t)),y); } return a/6.; }
vec2 top2(vec3 X,vec3 s){ return X.xz-s.xz*(X.y/s.y); }
float raftS(vec2 q,float d){ vec2 g=abs(q-uRaft.xz); float w=.08+d*.045; vec2 e=smoothstep(uDeck+w,uDeck-w,g); return 1.-.96*e.x*e.y; }
float inside(vec2 q,float w){ vec2 e=smoothstep(A+w,A-w,abs(q)); return e.x*e.y; }
vec3 fade(float l){ return exp(-(uAbs+uSca*.30)*l); }
// sunlight that came in through the surface (with its focusing by the waves), once straight and once off a side wall, and through the side glass
vec3 beamDown(vec3 X,float w,float r){ float l=max(-X.y,0.)/uSunW.y; vec2 q=top2(X,uSunW); float c=caus(q,-X.y,w); float s=r<0.?shade1(q,X.y):shadeS(q,X.y,r); return uSunE*fade(l)*c*s*inside(q,.12)*raftS(q,-X.y); }
vec3 beamBack(vec3 X,float w){ float l=max(-X.y,0.)/uSunW.y; vec3 M=X; M.x=(uSunW.x>0.?-2.:2.)*A-X.x; vec2 q=top2(M,uSunW); return uSunE*fade(l)*caus(q,-X.y,w)*inside(q,.12)*.97; }
vec3 beamSide(vec3 X){ float w=uSunS.x>0.?A:-A, t=(w-X.x)/uSunS.x; vec3 e=X+uSunS*t; return uSunE*fade(t)*.17*smoothstep(1.,-7.,e.y)*smoothstep(A,A-5.,abs(e.z))*smoothstep(1.5,-3.5,-e.y*abs(uSunA.x)/uSunA.y-(AP-A)); }
vec3 skyAt(float y){ return uSkyE*exp(-(uAbs*1.15+uSca*.12)*max(-y,0.)*1.12); }
vec3 sideAt(vec3 X){ vec2 g=A-abs(X.xz); vec3 k=(uAbs+uSca*1.15)*1.3; return uSideL*(exp(-k*g.x)+exp(-k*g.y)); }
vec3 ambient(vec3 X,vec3 n){ vec3 dn=skyAt(X.y), up=dn*.10+skyAt(-H)*.30*exp(-(uAbs+uSca*1.15)*(X.y+H)*1.3)+uSunE*fade((H*2.+X.y)*1.03)*.16; return mix(up,dn,n.y*.5+.5)+sideAt(X)*.5+uDeep; }
const vec3 FN[6]=vec3[6](vec3(0),vec3(1,0,0),vec3(-1,0,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,1,0));
// where a point X in the water shows up on flat face f, seen from the camera in air: solve Snell's law for the crossing point
vec3 onFace(vec3 X,int f){ vec3 n=FN[f]; float c=f==5?0.:A, Dc=max(dot(uCam,n)-c,1e-3), Dx=max(c-dot(X,n),1e-3); vec3 a=uCam-n*Dc, l=X+n*Dx-a; float R=length(l); if(R<1e-4) return a; l/=R; float r=R*Dc/(Dc+Dx/NW);
  for(int i=0;i<5;i++){ float q=R-r, u=sqrt(r*r+Dc*Dc), v=sqrt(q*q+Dx*Dx); r-=(r/u-NW*q/v)/(Dc*Dc/(u*u*u)+NW*Dx*Dx/(v*v*v)); r=clamp(r,0.,R); } return a+l*r; }
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(4.*PI*k*sqrt(k)); }
`;

// ---- the hall around it ----
export const HALL = `
uniform mat3 uTR; uniform vec3 uTP, uSunR, uGlow, uAirE, uLamp; uniform vec2 uApC; uniform float uDust, uWet; uniform vec4 uVis[2];
float skylight(vec3 p){ float t=(HC-p.y)/uSunR.y; vec2 q=abs(p.xz+uSunR.xz*t-uApC); float w=.12+.0048*t; vec2 e=smoothstep(AP+w,AP-w,q); return e.x*e.y; }
vec2 slab(vec3 o,vec3 d,vec3 lo,vec3 hi){ vec3 i=1./d,a=(lo-o)*i,b=(hi-o)*i,c=min(a,b),e=max(a,b); return vec2(max(c.x,max(c.y,c.z)),min(e.x,min(e.y,e.z))); }
float panel(vec2 p,vec2 s,float px){ vec2 g=abs(fract(p/s)-.5)*s, e=.5*s-g; float w=max(.022,px*.7); float k=.022/w; return 1.-.55*min(1.,k*1.6)*(1.-smoothstep(0.,w*1.4,min(e.x,e.y))); }
float ties(vec2 p,vec2 s,float px){ vec2 g=abs(fract(p/s)-.5)*s-s*vec2(.29,.25); float r=length(g); float w=max(.05,px); return 1.-.6*min(1.,.05/w)*(1.-smoothstep(w*.8,w*1.5,r)); }
float hash(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
// a soft stand-in for the tank, for reflections and bounce light
vec3 tankLook(vec3 ow,vec3 dw,out float hit){ vec3 o=transpose(uTR)*(ow-uTP), d=transpose(uTR)*dw; vec2 s=slab(o,d,vec3(-A,-H,-A),vec3(A,.0,A)); float l=s.y-max(s.x,0.); hit=clamp(l*.45/SC,0.,1.)*step(0.,s.y); float y=o.y+d.y*max(s.x,0.); return uGlow*mix(.55,1.55,smoothstep(-H,0.,y)); }
vec3 shaft(vec3 o,vec3 d,float t1){ vec2 k=uSunR.xz/uSunR.y, q=o.xz-uApC+k*(HC-o.y), e=d.xz-k*d.y; vec2 i=1./(e+1e-6*sign(e)+1e-9), a=(-AP-q)*i, b=(AP-q)*i, lo=min(a,b), hi=max(a,b); float u=max(max(lo.x,lo.y),0.), v=min(min(hi.x,hi.y),t1); return uSunE*uDust*max(v-u,0.)*(hg(dot(d,uSunR),.62)*.8+.02); }
vec3 concrete(vec3 p,vec3 n,float px,out float rough){ vec2 q=abs(n.y)>.5?p.xz:abs(n.x)>.5?p.zy:p.xy; vec2 s=abs(n.y)>.5?vec2(3.6,3.6):vec2(3.6,1.8); float c=hash(floor(q/s)+n.xz*7.); float m=nz(q,.013,px).r*.6+nz(q,.061,px).g*.4;
  float al=.33*(1.+.13*(c-.5))*(.72+.56*m); al*=panel(q,s,px); if(abs(n.y)<.5) al*=ties(q,s,px)*(1.-.25*smoothstep(.45,.75,nz(q*vec2(1.,.12),.05,px).r)); rough=m; return vec3(1.,.985,.955)*al; }
vec3 hallLight(vec3 p,vec3 n){ // light arriving at a surface in the hall
  vec3 v=vec3(uApC.x,HC,uApC.y)-p; float r2=dot(v,v), r=sqrt(r2); v/=r; vec3 E=uSkyE*2.2*(4.*AP*AP)*max(dot(n,v),0.)*max(v.y,0.)/(PI*r2);
  vec3 q=transpose(uTR)*(p-uTP); vec2 g=max(abs(q.xz)-A,0.); float dr=length(g); vec3 to=normalize(vec3(-q.x,-H*.45-q.y,-q.z)*step(vec3(0),vec3(1))); vec3 nt=transpose(uTR)*n; float ff=n.y>.5?.5*(1.-dr/sqrt(dr*dr+H*H)):max(dot(nt,to),0.)*min(.5,2.*A*H/(PI*dot(q,q))); E+=uGlow*PI*ff*1.8;
  return E+uAirE; }
vec3 hall(vec3 o,vec3 d,float pxk,out float tH){
  vec3 i=1./d; float ty=(d.y<0.?-o.y:HC-o.y)*i.y, tx=((d.x>0.?HW:-HW)-o.x)*i.x, tz=((d.z>0.?HW:-HW)-o.z)*i.z, t=min(ty,min(tx,tz)); tH=t; vec3 p=o+d*t, n=t==ty?vec3(0,-sign(d.y),0):t==tx?vec3(-sign(d.x),0,0):vec3(0,0,-sign(d.z)); float px=pxk*t, rg; vec3 c;
  if(t==ty&&d.y>0.&&all(lessThan(abs(p.xz-uApC),vec2(AP)))){ float s=dot(d,uSunR); c=uSkyE*(2.3+1.2*s)+uSunE*1.9*smoothstep(.99985,.99994,s)*60.+uSunE*.5*pow(max(s,0.),90.); return c; }
  if(t==ty&&d.y>0.){ vec2 q=abs(p.xz-uApC)-AP; vec3 al=concrete(p,n,px,rg); vec2 rib=abs(fract(p.xz/42.)-.5)*42.; al*=.55+.45*smoothstep(1.8,3.,min(rib.x,rib.y)); float t2=(p.y-uTP.y)/uSunR.y; vec2 w=p.xz+uSunR.xz*t2-uTP.xz; float ca=caus(w*.8+uTime*.05,60.,1.)*inside(w*.80,2.5*SC); c=al*(hallLight(p,n)*1.0+uSunE*.045*ca)/PI; c+=uSkyE*.25*exp(-max(max(q.x,q.y),0.)*.6/SC); }
  else { vec3 al=concrete(p,n,px,rg); float sun=0.; if(n.y>.5||true){ sun=skylight(p)*max(dot(n,uSunR),0.); }
    vec3 through=vec3(1); if(sun>.001){ vec3 ol=transpose(uTR)*(p-uTP), dl=transpose(uTR)*uSunR; vec2 s=slab(ol,dl,vec3(-A-GT,-H-BASE,-A-GT),vec3(A+GT,.0,A+GT)); float l=max(s.y-max(s.x,0.),0.); through=exp(-(uAbs+.05)*l)*(l>0.?mix(1.,.22,smoothstep(0.,2.5*SC,l)):1.); if(s.x<.0&&s.y>0.) through=vec3(0); }
    vec3 E=hallLight(p,n)+uSunE*sun*through; if(n.y>.5){ vec2 g=abs((transpose(uTR)*(p-uTP)).xz)-A-GT; float gg=max(g.x,g.y); E*=1.-.75*exp(-max(gg,0.)*.45); for(int v=0;v<2;v++){ vec2 e=p.xz-uVis[v].xy; E*=1.-.62*exp(-dot(e,e)*(v==0?7.:12.)); } al*=mix(1.,.45,uWet*smoothstep(14.*SC,2.*SC,gg)*smoothstep(.35,.6,rg+.2)); }
    c=al*E/PI;
    if(n.y>.5){ float w=uWet*smoothstep(16.*SC,2.*SC,length(max(abs((transpose(uTR)*(p-uTP)).xz)-A,0.))); float f=(.035+.965*p5(1.-max(-d.y,0.)))*mix(.75-.45*rg,1.,w); vec3 r=reflect(d,n); r=normalize(r+.02*(vec3(rg,0,nz(p.xz,.09,px).g)-.5)*(1.-w)); float h; vec3 tk=tankLook(p,r,h); vec3 bg=(uAirE*.30+uSkyE*.02*exp(-abs(r.y)*2.))/PI; float ta=(HC-p.y)/max(r.y,1e-3); vec2 a=abs(p.xz+r.xz*ta-uApC); float wd=2.+ta*.05; bg+=uSkyE*2.3*smoothstep(AP+wd,AP-wd,a.x)*smoothstep(AP+wd,AP-wd,a.y); c+=f*mix(bg,tk,h); } }
  vec3 fog=uAirE*.22+uGlow*.05; float k=exp(-t*uDust*.9); return mix(fog,c,k)+shaft(o,d,t); }
`;

// ---- making the maps ----
export const VFULL = HEAD + `out vec2 vUV; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vUV=p*.5+.5; gl_Position=vec4(p,0,1); }`;
export const WAVE_A = N => HEAD + `uniform sampler2D tE; uniform float uR; out vec4 o; void main(){ float th=PI*gl_FragCoord.x/uR; int n=int(gl_FragCoord.y); vec2 w=vec2(cos(th),sin(th)), c=vec2(1,0); vec4 a=vec4(0); for(int m=0;m<${N};m++){ vec2 e=texelFetch(tE,ivec2(m,n),0).xy; a.x+=e.x*c.x; a.y-=e.x*float(m)*c.y; a.z+=e.y*c.x; c=vec2(c.x*w.x-c.y*w.y,c.x*w.y+c.y*w.x); } o=a; }`;
export const WAVE_B = N => HEAD + `uniform sampler2D tE; uniform float uR; out vec4 o; void main(){ float th=PI*gl_FragCoord.y/uR; int x=int(gl_FragCoord.x); vec2 w=vec2(cos(th),sin(th)), c=vec2(1,0); vec4 a=vec4(0); for(int n=0;n<${N};n++){ vec4 e=texelFetch(tE,ivec2(x,n),0); a.x+=e.x*c.x; a.y+=e.y*c.x; a.z-=e.x*float(n)*c.y; a.w+=e.z*c.x; c=vec2(c.x*w.x-c.y*w.y,c.x*w.y+c.y*w.x); } a.yz*=PI/(2.*A); o=a; }`;
export const CAUS_V = HEAD + `uniform sampler2D tH; uniform vec3 uSunA,uSunW; uniform float uD, uWide, uRip; uniform int uG; uniform bool uTile; out vec2 vU; void main(){ ivec2 g=ivec2(gl_VertexID%uG,gl_VertexID/uG); vec2 u=vec2(g)/float(uG-1); if(uTile) u=u*1.4-.2; vec2 p=(u-.5)*uWide; vec4 s=textureLod(tH,u,0.); if(uTile) s*=uRip; vec3 n=normalize(vec3(-s.y,1.,-s.z)), T=refract(-uSunA,n,1./NW); float t=(s.x+uD)/max(-T.y,.2); vec2 h=p+T.xz*t+uSunW.xz/uSunW.y*uD; vU=p; gl_Position=vec4(h/uWide*2.,0,1); }`;
export const CAUS_F = HEAD + `in vec2 vU; uniform float uTx; out vec4 o; void main(){ vec2 a=dFdx(vU), b=dFdy(vU); float J=abs(a.x*b.y-a.y*b.x)/(uTx*uTx); o=vec4(min(J,24.)); }`;
export const BLUR_F = HEAD + `in vec2 vUV; uniform sampler2D tX; uniform vec2 uStep; uniform vec4 uRad; out vec4 o; void main(){ vec4 s=vec4(0),w=vec4(0); for(int i=-4;i<=4;i++){ float k=float(i); vec4 g=exp(-.5*k*k/(uRad*uRad)); s+=g*texture(tX,vUV+uStep*k); w+=g; } o=s/w; }`;
// short waves the tank's own modes cannot reach: a repeating tile, each wave running at the speed its length and gravity give it
export const RIPPLE = HEAD + `in vec2 vUV; uniform vec4 uRw[${NRIP}]; out vec4 o; void main(){ vec2 p=vUV*6.28318531, g=vec2(0); float h=0.; for(int i=0;i<${NRIP};i++){ vec4 w=uRw[i]; float a=dot(w.xy,p)+w.w; h+=w.z*cos(a); g-=w.z*w.xy*sin(a); } o=vec4(h,g*6.28318531/LT,1); }`;

// ---- the view through glass and water ----
export const PATH = `
in vec2 vUV; uniform vec3 uRt,uUp,uFw; uniform bool uIn; uniform mat4 uVP; uniform sampler2D tL0,tG0,tL1,tG1; uniform float uD0,uPx; uniform vec4 uCopy[12]; uniform int uNC; uniform float uSlope; uniform vec2 uRes;
const float TIR=.6593;
// where a ray meets the waves. Strides are as long as the gap above or below allows for the steepest water about, with a least stride that grows.
float hitSurf(vec3 o,vec3 d,float tm,float sg,int N){ float a=uAmp+.02, dy=abs(d.y)<1e-4?1e-4:d.y; float ta=(-a-o.y)/dy, tb=(a-o.y)/dy, t=max(min(ta,tb),0.), t1=min(max(ta,tb),tm); if(t1<=t) return -1.;
  float k=1./(abs(d.y)+uSlope*length(d.xz)), m=(t1-t)*.0021, f=(o.y+d.y*t-surf(o.xz+d.xz*t).x)*sg; if(f<0.) return t>0.?t:-1.;
  for(int i=0;i<N;i++){ float u=min(t+max(f*k,m),t1), g=(o.y+d.y*u-surf(o.xz+d.xz*u).x)*sg; m*=1.55; if(g<0.){ for(int j=0;j<3;j++){ float q=t+(u-t)*f/(f-g), h=(o.y+d.y*q-surf(o.xz+d.xz*q).x)*sg; if(h<0.){u=q;g=h;} else {t=q;f=h;} } return t+(u-t)*f/(f-g); } if(u>=t1) return -1.; t=u; f=g; } return -1.; }
// how much of a ray a side wall sends back: everything past the critical angle, smoothly less inside it
float wallF(vec3 X,vec3 d){ vec3 R=foldP(X); float c=abs(abs(R.x)-A)<abs(abs(R.z)-A)?abs(d.x):abs(d.z), s2=NW*NW*(1.-c*c); if(s2>=1.) return 1.; float ct=sqrt(1.-s2), rs=(NW*c-ct)/(NW*c+ct), rp=(c-NW*ct)/(c+NW*ct); return min(1.,.5*(rs*rs+rp*rp)+.015); }
// follow a ray in water to its end: 0 floor, 1 out through a wall, 2 the surface. Side walls it meets at a shallow angle are perfect mirrors, so those are unfolded.
void seg(vec3 o,vec3 d,out float len,out int e){ vec2 c=floor((o.xz+A)/(2.*A)); len=1e4; e=0; if(d.y<-1e-4) len=(-H-o.y)/d.y;
  if(abs(d.x)>=TIR){ float t=(2.*A*c.x+(d.x>0.?A:-A)-o.x)/d.x; if(t<len){ len=t; e=1; } } if(abs(d.z)>=TIR){ float t=(2.*A*c.y+(d.z>0.?A:-A)-o.z)/d.z; if(t<len){ len=t; e=1; } }
  float s=hitSurf(o,d,min(len,1e4),-1.,14); if(s>=0.){ len=s; e=2; } len=min(len,200.*SC); }
// what an animal looks like along a bent ray: search a flat-water picture of it for the place this ray meets it. uCopy lists where to look, as balls.
vec4 seek1(vec3 o,vec3 d,float len,float t,sampler2D tc,sampler2D tg,int face,bool flip,out float s){ s=-1.; vec2 uv; vec3 S=vec3(0); float cv=0.;
  for(int i=0;i<5;i++){ vec3 X=o+d*t; if(flip) X.y=-X.y; vec3 P=face==0?uCam:onFace(X,face); vec4 c=uVP*vec4(face==0?X:P,1.); if(c.w<=0.) return vec4(0); uv=c.xy/c.w*.5+.5; if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))) return vec4(0); vec4 g=textureLod(tg,uv,0.); if(g.g<.2){ cv=0.; if(i==0){ t+=.35; continue; } break; } cv=g.g; float w=g.r/g.g+uD0-length(P-uCam); S=P+normalize(X-P)*w; if(flip) S.y=-S.y; t=dot(S-o,d); }
  if(cv<.2||t<0.||t>len+.3||length(o+d*t-S)>.45) return vec4(0); s=t; return textureLod(tc,uv,0.); }
vec4 seek(vec3 o,vec3 d,float len,sampler2D tc,sampler2D tg,int face,bool flip,out float s){ s=-1.; float b1=1.,b2=1.,t1=0.,t2=0.; for(int i=0;i<uNC;i++){ vec4 c=uCopy[i]; float u=clamp(dot(c.xyz-o,d),0.,len), q=length(o+d*u-c.xyz)/c.w; if(q<b1){ b2=b1; t2=t1; b1=q; t1=u; } else if(q<b2){ b2=q; t2=u; } }
  if(b1>=1.) return vec4(0); vec4 r=seek1(o,d,len,t1,tc,tg,face,flip,s); if(s<0.&&b2<1.) r=seek1(o,d,len,t2,tc,tg,face,flip,s); return r; }
vec3 ext(){ return uAbs+uSca*.62; }
struct Eye { int face; float tE; vec3 P,d,n; float F; vec3 pre,tint; bool solid; float px; };
`;

export const VOLUME = HEAD + WATER + PATH + `
out vec4 o; uniform float uSteps, uSeed, uBlur;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 march(vec3 a,vec3 d,float len,inout vec3 T,float N,float j){ vec3 c=ext(), sum=vec3(0); float ds=len/N; vec3 E=exp(-c*ds); for(float i=0.;i<N;i++){ vec3 X=a+d*(i+j)*ds, sg=foldS(X); X=foldP(X); vec3 dr=d*sg; float m1=dot(dr,uSunW), m2=dot(dr,vec3(-uSunW.x,uSunW.yz)), m3=dot(dr,uSunS);
    vec3 L=beamDown(X,uBlur,-1.)*(hg(m1,.72)*.75+.022)+beamBack(X,uBlur*1.5)*(hg(m2,.72)*.75+.022)+beamSide(X)*(hg(m3,.72)*.75+.022); L+=(skyAt(X.y)*1.25+sideAt(X)*.8+uDeep*2.)/(4.*PI); sum+=T*L*uSca*ds*exp(-c*ds*.5); T*=E; } return sum; }
void main(){ o=vec4(0,0,0,-1.); vec2 nd=vUV*2.-1.; vec3 ro=uCam, rd=normalize(uFw+nd.x*uRt+nd.y*uUp), P=ro, d=rd; int face=0; float tE=0.;
  if(!uIn){ vec3 i=1./rd, a=(vec3(-A,-H,-A)-ro)*i, b=(vec3(A,RIM,A)-ro)*i, lo=min(a,b), hi=max(a,b); float t0=max(lo.x,max(lo.y,lo.z)), t1=min(hi.x,min(hi.y,hi.z)); if(t1<max(t0,0.)) return; float tn=max(t0,0.); P=ro+rd*tn; vec3 n=vec3(0,1,0); if(t0>0.){ if(t0==lo.x) n=vec3(-sign(rd.x),0,0); else if(t0==lo.z) n=vec3(0,0,-sign(rd.z)); }
    if(t0>0.&&n.y<.5&&P.y<surf(P.xz).x){ face=n.x>.5?1:n.x<-.5?2:n.z>.5?3:4; tE=tn; d=refract(rd,n,1./NW); P-=n*.002; } else { float s=t0>0.&&P.y<surf(P.xz).x?0.:hitSurf(P,rd,t1-tn,1.,14); if(s<0.) return; P+=rd*s; tE=tn+s; vec4 w=surf(P.xz); vec3 q=normalize(vec3(-w.y,1.,-w.z)); if(dot(rd,q)>-.02) q=normalize(q-rd*(dot(rd,q)+.03)); d=refract(rd,q,1./NW); face=5; } }
  float len; int e; seg(P,d,len,e); float s=-1., cv=0., full=len; vec4 g=textureLod(tG0,vUV,0.); if(face<5){ if(g.g>.5&&g.b<.5*g.g){ float k=g.r/g.g+uD0-tE; if(k>0.&&k<len){ s=k; cv=1.; } } } else { vec4 q=seek(P,d,len,tL0,tG0,5,false,s); cv=q.a; } if(s>=0.&&cv>.5) len=s;
  float j=ign(gl_FragCoord.xy); vec3 T=vec3(1), sum=march(P,d,len,T,uSteps,j);
  if(e==2&&!(s>=0.&&cv>.5)){ vec3 X=P+d*len; vec4 w=surf(X.xz); vec3 n=normalize(vec3(-w.y,1.,-w.z)); float c=dot(d,n); if(c>0.){ float s2=NW*NW*(1.-c*c), F=1.; if(s2<1.){ float ct=sqrt(1.-s2), rs=(NW*c-ct)/(NW*c+ct), rp=(c-NW*ct)/(c+NW*ct); F=.5*(rs*rs+rp*rp); } vec3 r=d-2.*c*n; r.y=min(r.y,-.03); r=normalize(r); if(F>.04){ float l2; int e2; X.y-=.004; seg(X,r,l2,e2); T*=F; sum+=march(X,r,l2,T,max(uSteps*.45,4.),fract(j+.5)); } } }
  if(e==1&&!(s>=0.&&cv>.5)){ vec3 X=P+d*len; float F=wallF(X,d); if(F>.05){ float l2; int e2; X+=d*.003; seg(X,d,l2,e2); T*=F; sum+=march(X,d,l2,T,max(uSteps*.45,4.),fract(j+.5)); } }
  o=vec4(sum,s>=0.&&cv>.5?tE+len:1000.); }`;

// Water that went over the rim. Each side sheds a sheet that falls freely, so its shape is a parabola and what it carries at any
// height left the rim a known time ago: tPour holds that history, four sides by thirty-two places, one column per moment.
export const POUR = `
uniform sampler2D tPour; uniform vec4 uPour; uniform float uPourOn; const float QM=6.*pow(SC,1.5);
float flowAt(int k,float l,float tau){ return textureLod(tPour,vec2((uPour.x-.5-tau*uPour.y)/192.,(float(k)+.5+clamp(l,-1.,1.)*.484375)*.25),0.).r*QM; }
const mat2 TR=mat2(.8,.6,-.6,.8);
// noise for falling water: each strip of the sheet starts at a place of its own in the pattern, so it never repeats in bands
float h1(float i){ return fract(sin(i*12.9898)*43758.5453); }
float nzr(vec2 q,float k,float px){ float c=q.x*k*1.7, i=floor(c), f=c-i; f=f*f*(3.-2.*f); float a=nz(q+vec2(h1(i),h1(i+57.))/k,k,px).r, b=nz(q+vec2(h1(i+1.),h1(i+58.))/k,k,px).r; return .5+(mix(a,b,f)-.5)/sqrt(f*f+(1.-f)*(1.-f)); }
vec3 night1(float n){ return vec3(.03,.36,1.)*n; }
vec4 sheet(vec3 ro,vec3 rd,float t,int k,float glow){ vec3 p=ro+rd*t; bool ax=k<2; float X=((k&1)==0?1.:-1.)*(ax?p.x:p.z)-A-GT, l=ax?p.z:p.x, L=A+GT+X; if(X<0.||p.y<-H-BASE||p.y>RIM+.05||abs(l)>L) return vec4(0);
  float tau=X/uPour.w, q=flowAt(k,l/L,tau); if(q<.004*QM) return vec4(0); float u=2.*uPour.z*X, d=q/(uPour.w*sqrt(1.+u*u))/SC, te=uTime-tau, px=uPx*t, fall=clamp((RIM-p.y)/(RIM+H+BASE),0.,1.);
  // the pattern rides down with the water. Falling stretches it, and where it has been drawn out too far a finer pattern takes over
  float o=.72*log2(sqrt(1.+u*u)), oi=floor(o), of=smoothstep(0.,1.,o-oi), f0=exp2(oi), f2=f0*2.; vec2 r1=vec2(l+float(k)*3.7,te*1.5), r2=vec2(l+te*.07,te*1.9); float lf=1.+.20*oi, l2=1.+.20*(oi+1.);
float a=mix(nzr(r1*vec2(lf,f0)+3.1*oi,.12,px*.6),nzr(r1*vec2(l2,f2)+3.1*(oi+1.),.12,px*.6),of), b=mix(nzr(r2*vec2(lf,f0)+1.7*oi,.43,px),nzr(r2*vec2(l2,f2)+1.7*(oi+1.),.43,px),of), n=mix(.5,a*.60+b*.40,mix(1.,.42,smoothstep(50.,240.,t)));      // from far off the streaks blur into a veil
  float m=n+d*1.7-.38-.20*fall, cv=max(smoothstep(-.03,.26,m),smoothstep(-.42,.20,m)*.45*smoothstep(.05,.5,fall)), w=smoothstep(.0,.30,fall+(n-.5)*.35+.03);
  vec3 E=uSunE*skylight(uTR*p+uTP)*.30+uSkyE*1.2+uGlow*1.7*exp(-X*.20/SC)+uAirE, c=E/PI*mix(vec3(.26,.42,.46),vec3(.84,.91,.94),w)*(.30+.85*smoothstep(.02,.5,m)+.7*(b-.45))+uGlow*.35*(1.-w)+night1(glow*(.03+.34*smoothstep(.08,.75,m)*(.35+b))); return vec4(c,cv*mix(.70,.94,w)*smoothstep(.02,.12,q/QM*6.)); }
// lay the sheets over a colour, nearest last, for whatever lies nearer than tmax
vec3 poured(vec3 col,vec3 ro,vec3 rd,float tmax,float glow){ if(uPourOn<=0.) return col; vec4 hit[4]; float at[4]; for(int k=0;k<4;k++){ hit[k]=vec4(0); at[k]=-1.; float s=(k&1)==0?1.:-1., p=(k<2?ro.x:ro.z)*s-A-GT, q=(k<2?rd.x:rd.z)*s, c=uPour.z; float qa=c*q*q, qb=2.*c*p*q+rd.y, qc=c*p*p+ro.y-RIM, D=qb*qb-4.*qa*qc; if(D<=0.) continue; D=sqrt(D); float z=-.5*(qb+(qb<0.?-D:D)), t1=z/max(qa,1e-9), t2=qc/(abs(z)<1e-9?1e-9:z); if(qa<1e-8) t1=t2; for(int i=0;i<2;i++){ float t=i==0?max(t1,t2):min(t1,t2); if(t<=0.||t>=tmax) continue; vec4 h=sheet(ro,rd,t,k,glow); if(h.a>0.){ hit[k]=vec4(h.rgb*h.a+hit[k].rgb*(1.-h.a),1.-(1.-hit[k].a)*(1.-h.a)); at[k]=t; } } }
  for(int i=0;i<4;i++){ int b=-1; float f=-1.; for(int k=0;k<4;k++) if(at[k]>f){ f=at[k]; b=k; } if(b<0) break; col=col*(1.-hit[b].a)+hit[b].rgb; at[b]=-1.; } return col; }
// where it lands: white water running out across the floor
vec3 washed(vec3 col,vec3 p,float px,float glow){ if(uPourOn<=0.) return col; float xl=sqrt((RIM+H+BASE)/uPour.z), a=0.; for(int k=0;k<4;k++){ float s=(k&1)==0?1.:-1., X=(k<2?p.x:p.z)*s-A-GT, l=k<2?p.z:p.x, L=A+GT+max(X,.1); if(X<0.||abs(l)>L) continue; float r=abs(X-xl), q=flowAt(k,l/L,xl/uPour.w+r/(4.2*sqrt(SC)))/QM*6.; float n=nz(TR*p.xz-vec2(0,uTime*.3),.0137,px).r*.40+nz(p.zx*1.1+uTime*.21,.043,px).r*.35+nz(p.xz,.17,px).r*.25; a=max(a,smoothstep(.18,.75,q*.42*exp(-r*.30/SC)+(n-.5)*.9*step(.02,q))*smoothstep(.0,.25,q)); }
  vec3 E=uSunE*skylight(uTR*p+uTP)*.6+uSkyE*1.2+uGlow*1.3+uAirE; return mix(col,E/PI*.80+night1(glow*a*.22),a*.85); }
`;

export const COMPOSITE = HEAD + WATER + HALL + PATH + POUR + `
out vec4 o; uniform sampler2D tV, tF, tK, tKG; uniform float uFoam, uEdge, uNight, uRip; uniform bool uCloud;
vec3 glowS(vec4 w,float fo,float n){ float st=length(w.yz); return vec3(.03,.36,1.)*uNight*(1.3*smoothstep(.05,.6,fo)*n+.75*smoothstep(.55,1.15,st+(n-.6)*.35)*n*n+.035*smoothstep(.4,3.,abs(w.w)/sqrt(SC))*n); }
vec3 toW(vec3 p){ return uTR*p+uTP; } vec3 hallT(vec3 p,vec3 d,float px){ float t; return hall(toW(p),uTR*d,px,t); }
// up through the surface: the underside of the raft if it is in the way, otherwise the hall
vec3 above(vec3 p,vec3 d,float px){ float k=dot(d,uRaftN); if(k>.01){ vec3 q=uRaft-p; q.y-=.06; float t=dot(q,uRaftN)/k; vec3 h=p+d*t-uRaft; if(t>-.4&&max(abs(h.x),abs(h.z))<uDeck){ float g=abs(fract(h.z/(2.*uDeck/30.))-.5)*2.; return vec3(.40,.33,.24)*(.5+.5*smoothstep(1.,.88,g))*(uGlow*1.5+uSkyE*.02)*(.75+.5*textureLod(tN,h.xz*vec2(.11,1.7),1.).r); } } return hallT(p,d,px); }
vec4 volume(float dist){ vec2 z=vec2(textureSize(tV,0)), p=vUV*z-.5, f=fract(p); ivec2 b=ivec2(floor(p)); vec4 s=vec4(0); float w=0.; for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec4 v=texelFetch(tV,clamp(b+ivec2(x,y),ivec2(0),ivec2(z)-1),0); vec2 e=abs(vec2(x,y)-f); float k=exp(-dot(e,e)*.55)*(v.a<0.?1e-5:dist<0.?1.:1./(.02+pow(abs(v.a-dist)/(dist*.03+.12),2.))); s+=v*k; w+=k; } return s/max(w,1e-6); }
vec3 waterN(vec3 X,vec4 w,float px){ vec3 sg=foldS(X), R=foldP(X); vec2 g=textureLod(tR,R.xz/LT+.5,log2(max(px*384./LT,1.))).yz*uRip*sg.xz+(nz(R.xz+uTime*vec2(.10,.062),.37,px).ba-.5)*.05*exp(-px*20.)*sg.xz; return normalize(vec3(-w.y-g.x,1.,-w.z-g.y)); }
vec3 sand(vec3 X,vec3 d,float px){ vec3 R=foldP(X); vec2 q=R.xz; float n1=nz(q,.045,px).r, n2=nz(q,.31,px).r, n3=nz(q,1.9,px).g; vec2 g=(nz(q,.16,px).ba-.5)*.5+(nz(q,.9,px).ba-.5)*.25; vec3 n=normalize(vec3(g.x,1.,g.y)); vec3 al=mix(vec3(.50,.42,.31),vec3(.66,.60,.49),n1)*(.80+.28*n2)*(.86+.26*n3);
  vec3 E=beamDown(R,px*1.2,.055)*max(dot(n,uSunW),0.)+beamBack(R,px*2.)*max(dot(n,vec3(-uSunW.x,uSunW.yz)),0.)+beamSide(R)*max(dot(n,uSunS),0.)*.3+ambient(R,n)*.95; vec2 e=A-abs(q); E*=1.-.35*exp(-min(e.x,e.y)*1.1); return al*E/PI; }
vec4 outWall(vec3 X,vec3 d,float px){ vec3 R=foldP(X), sg=foldS(X-d*.01), dr=d*sg; vec3 n=abs(abs(R.x)-A)<abs(abs(R.z)-A)?vec3(sign(R.x),0,0):vec3(0,0,sign(R.z)); vec3 t=refract(dr,-n,NW); if(dot(t,t)<.5) return vec4(0,0,0,1); float F=wallF(X,d); vec2 lat=vec2(n.x!=0.?abs(R.z):abs(R.x),R.y); float seam=smoothstep(.30,.10,A-lat.x)+smoothstep(.30,.08,R.y+H); seam=min(seam,1.); return vec4(mix(hallT(R+n*GT,t,px)*(1.-F)*vec3(.94,.985,.975),vec3(.02,.05,.055),seam),F*(1.-seam)); }
// the cut edges of thick glass pipe light along their length: dim teal inside, bright where the faces meet
vec3 edgeGlass(vec3 p,vec3 d,vec3 n,float px){ float lat=abs(n.y)>.5?max(abs(p.x),abs(p.z)):abs(n.x)>.5?abs(p.z):abs(p.x), wet=smoothstep(.15,-.15,p.y), k=textureLod(tN,abs(n.y)>.5?p.xz*.02:vec2(p.y*.035,(p.x*1.3+p.z)*.9),1.).r, u=(lat-A)/GT, w=.018+px*.6; vec3 body=(uGlow*(.75+.55*wet)+uSkyE*.018+uSunE*.0012)*vec3(.55,1.15,1.0)*(.35+1.3*k)*(.45+.8*u*u); float ln=(exp(-pow(u*GT/w,2.))+exp(-pow((1.-u)*GT/w,2.)))*.018/w; vec3 hi=(uSkyE*.10+uSunE*.006+uGlow*.7)*vec3(.8,1.,.97); vec3 r=reflect(d,n); return body+hi*ln+hallT(p,r,px)*(.045+.955*p5(1.-abs(dot(d,n)))); }
// colour carried by a ray that is already in the water
vec3 inWater(vec3 P,vec3 d,int face,float tE,float px,float cov,float dist){ vec3 col=vec3(0), T=vec3(1), c=ext(); float len; int e; seg(P,d,len,e); float s=-1.; vec4 q=vec4(0);
  vec4 q0=texelFetch(tL0,ivec2(gl_FragCoord.xy),0); if(cov==0.) col+=q0.rgb;      // specks of plankton only add light
  if(face<5){ if(cov>0.&&dist>=tE-.02&&dist-tE<len+.08){ s=max(dist-tE,0.); q=q0; } } else { q=seek(P,d,len,tL0,tG0,5,false,s); if(s<0.){ vec2 u=vUV+surf(P.xz).yz*vec2(dot(uRt,uRt)>0.?.25:.25)*min(1.,6./tE)*.12; vec4 g=textureLod(tG0,u,0.); if(g.g>.05&&g.b>.5*g.g){ float w=g.r/g.g+uD0-tE; if(w>0.&&w<len){ s=w; q=textureLod(tL0,u,0.); } } } }
  if(s>=0.){ col+=q.rgb*exp(-c*s); T*=1.-q.a; } if(q.a<.995){ T*=exp(-c*len); vec3 X=P+d*len; float pw=px*(tE+len*.75);
    if(e==0) col+=T*sand(X,d,pw); else if(e==1){ vec4 w=outWall(X,d,px); col+=T*w.rgb; if(w.a>.03){ T*=w.a; float l2; int e2; X+=d*.003; seg(X,d,l2,e2); T*=exp(-c*l2); vec3 Y=X+d*l2; if(e2==0) col+=T*sand(Y,d,pw+px*l2); else if(e2==1) col+=T*outWall(Y,d,px*2.).rgb; else col+=T*uDeep; } }
    else { vec4 w=surf(X.xz); vec3 n=waterN(X,w,pw); float ci=max(dot(d,n),.0), s2=NW*NW*(1.-ci*ci), F=1.; if(s2<1.){ float ct=sqrt(1.-s2), rs=(NW*ci-ct)/(NW*ci+ct), rp=(ci-NW*ct)/(ci+NW*ct); F=.5*(rs*rs+rp*rp); vec3 t=refract(d,-n,NW); vec3 sg=foldS(X); if(dot(t,t)>.5){ t.y=max(t.y,.02); vec3 R=foldP(X); col+=T*(1.-F)*above(R,normalize(t*sg),px*1.6); } }
      float fo=textureLod(tF,(X.xz+A)/(2.*A),0.).r*uFoam; F=mix(F,.6,fo*.7); if(uNight>0.) col+=T*glowS(w,fo,nz(X.xz,.8,pw).g*1.4); if(F>.02){ vec3 r=d-2.*ci*n; r.y=min(r.y,-.03); r=normalize(r); X.y-=.004; T*=F; float l2,s3; int e2; seg(X,r,l2,e2); vec4 q2=seek(X,r,l2,tL1,tG1,face==5?0:face,true,s3); if(s3>=0.){ col+=T*q2.rgb*exp(-c*s3); T*=1.-q2.a; } T*=exp(-c*l2); vec3 Y=X+r*l2; if(e2==0) col+=T*sand(Y,r,pw+px*l2); else if(e2==1) col+=T*outWall(Y,r,px*2.).rgb; else col+=T*uDeep; } } }
  return col; }
// a cloud in the water: it covers what lies behind it, and only the part of the glowing water that lies behind it
vec3 cloudy(vec3 far,vec3 vol,float tE,vec2 uv){ if(!uCloud) return far+vol; vec4 k=textureLod(tK,uv,0.), g=textureLod(tKG,uv,0.); // her nose's view of it: a faint glow with contour lines, like a map, so whatever is inside still shows
  vec2 px=1./vec2(textureSize(tKG,0)); float s0=textureLod(tKG,uv+px*vec2(-1.7,-.6),0.).b, s1=textureLod(tKG,uv+px*vec2(.6,-1.7),0.).b, s2=textureLod(tKG,uv+px*vec2(-.6,1.7),0.).b, s3=textureLod(tKG,uv+px*vec2(1.7,.6),0.).b; g.b=.2*(g.b+s0+s1+s2+s3); float lv=log2(1.+g.b*14.)*1.6, wd=max(32.3/(1.+g.b*14.)*length(vec2(s1+s3-s0-s2,s2+s3-s0-s1))*.11,1e-3), ln=smoothstep(1.7,.4,abs(fract(lv+.5)-.5)/wd)*smoothstep(.02,.12,g.b)*min(1.,.30/wd), gl=1.-exp(-g.b*.55); vec3 hue=mix(vec3(1.,.36,.03),vec3(1.,.74,.22),clamp(lv*.16,0.,1.)), nose=hue*(gl*.11+ln*.34); float dim=1.-.12*gl; if(g.g<.001) return (far+vol)*dim+nose; vec3 c=ext(); float s=max(g.r/g.g-tE,0.); vec3 f=1.-exp(-c*1.6*s); return (vol*f+k.rgb*exp(-c*s)+(1.-min(k.a,1.))*(far+vol*(1.-f)))*dim+nose; }
float outline(vec3 lo,vec3 hi,vec3 ad){ vec3 k=ad.xyz*ad.yzx/sqrt(ad.xyz*ad.xyz+ad.yzx*ad.yzx), a=(hi.xyz-lo.yzx)*k, b=(hi.yzx-lo.xyz)*k, c=min(a,b); return min(c.x,min(c.y,c.z)); }
void main(){ vec2 nd=vUV*2.-1.; vec3 ro=uCam, rd=normalize(uFw+nd.x*uRt+nd.y*uUp); ivec2 fc=ivec2(gl_FragCoord.xy); vec4 a0=texelFetch(tL0,fc,0), g0=texelFetch(tG0,fc,0); float cov=clamp(g0.g,0.,1.), dist=cov>0.?g0.r/g0.g+uD0:1e6; vec3 col;
  bool top=cov>0.&&g0.b>.5*g0.g; float cA=top?0.:cov; if(top) a0=vec4(0);      // what was drawn as seen through flat water counts only for rays that go through the surface
  if(uIn){ col=cloudy(inWater(ro,rd,0,0.,uPx,cov,dist),volume(cov>.5?dist:1000.).rgb,0.,vUV); o=vec4(col,1); return; }
  vec3 inv=1./rd, a=(vec3(-A-GT,-H-BASE,-A-GT)-ro)*inv, b=(vec3(A+GT,RIM,A+GT)-ro)*inv, lo=min(a,b), hi=max(a,b); float t0=max(lo.x,max(lo.y,lo.z)), t1=min(hi.x,min(hi.y,hi.z)); vec3 oW=toW(ro), dW=uTR*rd;
  // how far inside the outline of the glass this ray passes, in pixels: the outline is blended rather than stepped
  vec3 ad=abs(rd)+1e-6; float sd=outline(lo,hi,ad);
  float tm=.5*(t0+t1), ca=t1<=0.?0.:t0<=0.?1.:clamp(sd/(uPx*tm)+.5,0.,1.); vec3 bg=vec3(0); float gl=uNight*1.5; if(ca<1.){ float th; bg=hall(oW,dW,uPx,th); vec3 fp=ro+rd*th; if(oW.y+dW.y*th<.05) bg=washed(bg,fp,uPx*th,gl); if(cA>0.&&dist<th){ bg=poured(bg*(1.-cA)+a0.rgb,ro,rd,dist,gl); } else bg=poured(bg,ro,rd,th,gl)*(1.-cA)+a0.rgb; if(ca<=0.){ o=vec4(bg,1); return; } } bool graze=t1<t0; if(graze) t0=t1=tm;
  vec3 n=vec3(0,1,0), pO=ro+rd*max(t0,0.); if(t0>0.){ if(graze){ vec3 e=abs(pO)-vec3(A+GT); n=e.x>e.z?vec3(-sign(rd.x),0,0):vec3(0,0,-sign(rd.z)); } else if(t0==lo.x) n=vec3(-sign(rd.x),0,0); else if(t0==lo.z) n=vec3(0,0,-sign(rd.z)); else n=vec3(0,-sign(rd.y),0); }
  float tE=max(t0,0.), tO=-1.; bool solid=false; float Fg=0.; vec3 refl=vec3(0), tint=vec3(1), eg=vec3(0); float ek=0.;
  if(t0>0.){ float lat=abs(n.x)>.5?abs(pO.z):abs(n.z)>.5?abs(pO.x):max(abs(pO.x),abs(pO.z));
    float rn=abs(dot(rd,n)), rs=abs(n.x)>.5?ad.z:ad.x, wl=uPx*t0*sqrt(rs*rs+rn*rn)/max(rn,1e-3), fa=clamp((lat-A)/wl+.5,0.,1.);
    if(abs(n.y)<.5&&pO.y<-H){ solid=true; float rg; vec3 pw=toW(pO), nw=uTR*n; vec3 al=vec3(.055,.058,.062)*(.8+.4*textureLod(tN,pO.xy*.1+pO.zz*.1,1.).r); col=al*(hallLight(pw,nw)+uSunE*skylight(pw)*max(dot(nw,uSunR),0.))/PI+uGlow*.10*smoothstep(-H-.35,-H,pO.y); }
    else if(graze&&pO.y>RIM-.03-uPx*t0*2.){ solid=true; col=uSkyE*.17+uSunE*.0085+uGlow*.68; } else if(graze||fa>=1.||n.y>.5&&lat>A){ solid=true; vec3 q=vec3(clamp(pO.x,-A-GT,A+GT),pO.y,clamp(pO.z,-A-GT,A+GT)); col=edgeGlass(q,rd,n,uPx); }
    else if(abs(n.y)<.5){ float ci=abs(dot(rd,n)); Fg=.045+.955*p5(1.-ci); refl=hallT(pO,reflect(rd,n),uPx); tint=vec3(.955,.99,.98); float rl=smoothstep(.03+uPx*max(t0,0.)*.9,.0,RIM-pO.y); refl=mix(refl,(uSkyE*.20+uSunE*.010+uGlow*.8),rl); Fg=max(Fg,rl*.8); if(fa>0.){ ek=fa; eg=edgeGlass(pO,rd,n,uPx); } } else if(n.y<-.5){ solid=true; col=vec3(.01); } }
  if(!solid){ vec3 a2=(vec3(-A,-H,-A)-ro)*inv, b2=(vec3(A,RIM,A)-ro)*inv, l2=min(a2,b2), h2=max(a2,b2); float u0=max(max(l2.x,max(l2.y,l2.z)),0.), u1=min(h2.x,min(h2.y,h2.z)); vec3 P=ro+rd*u0; tE=u0;
    vec3 qi=pO+rd*GT/max(abs(dot(rd,n)),.05); float ql=abs(n.x)>.5?abs(qi.z):abs(qi.x);
    bool wall=t0>0.&&abs(n.y)<.5; float cb=u0<=0.?1.:clamp(outline(l2,h2,ad)/(uPx*.5*(u0+u1))+.5,0.,1.); vec3 ec=vec3(0); bool he=false; if(cb<1.&&wall&&ql>A-uPx*t0*3.){ he=true; ec=edgeGlass(vec3(clamp(qi.x,-A-GT,A+GT),qi.y,clamp(qi.z,-A-GT,A+GT)),rd,n,uPx)*.8; } else if(cb<1.&&wall&&qi.y<-H+uPx*t0*3.){ he=true; ec=uGlow*.35; }
    if(he&&u1<=u0&&cb>0.){ u0=u1=.5*(u0+u1); P=ro+rd*u0; tE=u0; }
    if(he&&cb<=0.){ col=ec; if(ql>A){ tint=vec3(1); Fg*=.6; } } else
    if(wall&&P.y<surf(P.xz).x&&u1>=u0){ vec3 d=refract(rd,n,1./NW); int f=n.x>.5?1:n.x<-.5?2:n.z>.5?3:4; col=cloudy(inWater(P-n*.002,d,f,tE,uPx,top?-1.:cov,dist),volume(cov>.5&&!top&&dist>tE?dist:1000.).rgb,tE,vUV);
      vec4 wg=surf(P.xz); float dl=abs(P.y-wg.x); if(uNight>0.){ float gz=nz(vec2(P.x+P.z,P.y*1.3),.10,uPx*tE).r*.6+nz(vec2(P.x-P.z,P.y)+uTime*.21,.27,uPx*tE).r*.6; col+=vec3(.03,.36,1.)*uNight*smoothstep(.3,2.6,abs(wg.w)/sqrt(SC))*exp(min(P.y-wg.x,0.)*.9/SC)*smoothstep(.30,1.05,gz)*.12; } col+=(uSunE*.010+uSkyE*.06)*smoothstep(.016+uPx*tE*.9,.0,dl); }
    else { float s=u1>u0?(u0>0.&&P.y<surf(P.xz).x?0.:hitSurf(P,rd,u1-u0,1.,16)):-1.; if(s>=0.){ P+=rd*s; tE=u0+s; vec4 w=surf(P.xz); float pw=uPx*tE; vec3 q=waterN(P,w,pw); if(dot(rd,q)>-.02) q=normalize(q-rd*(dot(rd,q)+.03)); float ci=-dot(rd,q), F=.02+.98*p5(1.-ci); vec3 d=refract(rd,q,1./NW); vec3 rr=reflect(rd,q); rr.y=max(rr.y,.01); vec3 R=hallT(P,normalize(rr),uPx*2.5); vec3 V=cloudy(inWater(P-vec3(0,.004,0),d,5,tE,uPx,cov,dist),volume(-1.).rgb,tE,vUV+surf(P.xz).yz*min(1.,6./tE)*.03); col=mix(V,R,F);
        vec4 fo=textureLod(tF,(P.xz+A)/(2.*A),0.); float fz=nz(P.xz+fo.yz*1.8,.31,pw).r*.42+nz(P.xz+fo.yz*1.8,.97,pw).r*.34+nz(P.xz,2.9,pw).g*.34; float fr=min(fo.r,.8), fm=smoothstep(.90-fr*.85,1.36-fr*.78,fz)*uFoam; vec3 Ef=uSunE*max(dot(q,uSunA),0.)+uSkyE*1.3+uAirE; col=mix(col,Ef*mix(.18,.52,smoothstep(.3,1.,fz))/PI,clamp(fm*1.1,0.,.88)); if(uNight>0.) col+=glowS(w,fo.r,nz(P.xz,.8,pw).g*1.4); }
      else { tO=1e5; vec3 X=ro+rd*u1; col=hallT(ro+rd*max(t1,0.),rd,uPx)*(u1>u0&&X.y<RIM-.01?vec3(.95,.99,.98):vec3(1)); vec2 c2=abs(X.xz); float fw=.05+uPx*u1; vec3 hi2=uSkyE*.22+uSunE*.012+uGlow*1.4; if(X.y<RIM-.005){ col=mix(col,hi2,.55*smoothstep(A-fw,A-fw*.2,min(c2.x,c2.y))); col=mix(col,hi2,.5*smoothstep(RIM-fw,RIM-fw*.2,X.y)); } } }
    if(he) col=mix(ec,col,cb); col=mix(mix(col*tint,refl,Fg),eg,ek); }
  if(tO<0.) tO=tE-.02; if(cA>0.&&dist<tO) col=col*(1.-cA)+a0.rgb;
  float k=exp(-tE*uDust*.9); col=mix(uAirE*.22+uGlow*.05,col,k)+shaft(oW,dW,tE); col=poured(col,ro,rd,cA>0.&&dist<t0?dist:max(t0,0.),gl); o=vec4(ca<1.?mix(bg,col,ca):col,1); }`;

// ---- things that are drawn as meshes, each seen through whichever flat face the eye looks through ----
export const PLACE = `
uniform int uFace; uniform vec2 uCell; uniform float uFlip,uD0,uFar; uniform mat4 uVP; out vec3 vX; out vec3 vP; out float vD;
// nothing alive gets through the glass: whatever would poke out lies flat against it
vec3 within(vec3 X){ X.xz=clamp(X.xz,-A+.006,A-.006); X.y=max(X.y,-H+.006); return X; }
vec4 place(vec3 X){ vX=X; vec3 Y=X; if(uCell.x!=0.) Y.x=2.*A*uCell.x-Y.x; if(uCell.y!=0.) Y.z=2.*A*uCell.y-Y.z; Y.y*=uFlip; vec3 P=Y; if(uFace==0) vD=length(Y-uCam); else { P=onFace(Y,uFace); vD=length(P-uCam)+length(Y-P); } vP=P; vec4 c=uVP*vec4(P,1.); c.z=(2.*clamp(vD/uFar,0.,1.)-1.)*c.w; return c; }
`;
export const CUT = `
uniform int uFace; uniform vec2 uCell; uniform float uFlip,uD0; uniform bool uAir; in vec3 vX; in vec3 vP; in float vD; layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
void cut(){ float wl=abs(vX.x)<A&&abs(vX.z)<A?surf(vX.xz).x:-99.; if(uAir?vX.y<wl:vX.y>wl+.01) discard; if(uFlip<0.) return;
  if(uFace==5){ if(any(greaterThan(abs(vP.xz),vec2(A+uAmp*2.)))) discard; for(int k=0;k<2;k++){ float c=k==0?uCam.x:uCam.z, p=k==0?vP.x:vP.z, w=c>0.?A:-A; if(abs(c)>A&&abs(p)<A){ float t=(w-c)/(p-c); vec3 q=uCam+(vP-uCam)*t; if(q.y<surf(q.xz).x-.02) discard; } } }
  else if(uFace>0){ vec3 q=uFace<3?vP.zyx:vP; if(abs(q.x)>A||q.y<-H||q.y>surf(vP.xz).x+.01) discard; }
  vec3 Y=vX; if(uCell.x!=0.) Y.x=2.*A*uCell.x-Y.x; if(uCell.y!=0.) Y.z=2.*A*uCell.y-Y.z; vec3 e=uFace==0?uCam:vP;
  if(uCell.x!=0.){ float t=(A*uCell.x-e.x)/(Y.x-e.x); vec3 q=e+(Y-e)*t; if(abs(q.z)>A&&uCell.y==0.) discard; if(q.y>.1) discard; vec3 d=normalize(Y-e); if(abs(d.x)>.6593) discard; }
  if(uCell.y!=0.){ float t=(A*uCell.y-e.z)/(Y.z-e.z); vec3 q=e+(Y-e)*t; if(abs(q.x)>A&&uCell.x==0.) discard; if(q.y>.1) discard; vec3 d=normalize(Y-e); if(abs(d.z)>.6593) discard; } }
void put(vec3 c,float a){ oC=vec4(c*a,a); oG=vec4((vD-uD0)*a,a,uFace==5?a:0.,0); }
// small things seen through the top only count where the eye really looks through the top, not through wet glass in front of it
void cutTop(){ if(uFace!=5) return; { vec3 r=normalize(vP-uCam); if(r.y>-.05) discard; vec2 q=vP.xz-r.xz*surf(clamp(vP.xz,-A,A)).x/min(r.y,-.04)*-1.; if(any(greaterThan(abs(q),vec2(A)))) discard; } for(int k=0;k<2;k++){ float c=k==0?uCam.x:uCam.z, p=k==0?vP.x:vP.z, w=c>0.?A:-A; if(abs(c)<=A) continue; float t=(w-c)/(p-c); if(!(t>0.)) continue; vec3 q=uCam+(vP-uCam)*t; if(abs(k==0?q.z:q.x)<=A&&q.y<surf(q.xz).x+.02) discard; } }
// direction from the point back to the eye, in the real tank
vec3 toEye(){ vec3 Y=vX; if(uCell.x!=0.) Y.x=2.*A*uCell.x-Y.x; if(uCell.y!=0.) Y.z=2.*A*uCell.y-Y.z; Y.y*=uFlip; vec3 e=uFace==0?uCam:vP; vec3 v=normalize(e-Y); if(uCell.x!=0.) v.x=-v.x; if(uCell.y!=0.) v.z=-v.z; v.y*=uFlip; return v; }
`;
export const RIG = NS => `
uniform vec3 uSpP[${NS}], uSpT[${NS}]; uniform vec3 uHd; uniform float uTL, uGirth; uniform vec4 uJL,uJU,uJH,uJY,uJD; uniform vec3 uJA; uniform vec2 uPec, uPecB; uniform vec2 uTailF; uniform float uBreath;
const float X0=.42;
vec2 aff(vec4 b,vec2 p){ return vec2(b.x*p.x-b.y*p.y+b.z,b.y*p.x+b.x*p.y+b.w); }
vec2 trn(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
// bend a point of the resting animal along the living column; q is its (possibly jaw-moved) resting place, s its station
vec3 along(vec3 q,float s0,vec3 n0,out vec3 nw){ float s=clamp(s0,0.,1.), u=s*${(NS - 1).toFixed(1)}; int i=int(min(floor(u),${(NS - 2).toFixed(1)})); float k=u-float(i), h=uTL/${(NS - 1).toFixed(1)}, k2=k*k, k3=k2*k; vec3 a=uSpP[i], b=uSpP[i+1], m=uSpT[i]*h, n=uSpT[i+1]*h; vec3 p=(2.*k3-3.*k2+1.)*a+(k3-2.*k2+k)*m+(3.*k2-2.*k3)*b+(k3-k2)*n; vec3 f=-normalize(mix(uSpT[i],uSpT[i+1],k)), r=normalize(cross(f,uHd)), up=cross(r,f); nw=normalize(f*n0.x+up*n0.y+r*n0.z); return p+uTL*(f*(q.x-X0+s)+up*q.y+r*q.z); }
// fins that move: pectorals twist about their length and bend with load, the tail fin bows as it beats
void finMove(inout vec3 q,inout vec3 n,float s){ float z=abs(q.z), sg=q.z>0.?1.:-1.; float w=smoothstep(.068,.100,z)*step(.24,s)*step(s,.42)*step(q.y,-.030); if(w>0.){ float a=(sg>0.?uPec.y:uPec.x)*w, b=(sg>0.?uPecB.y:uPecB.x); vec3 ax=normalize(vec3(-.35,-.29,sg*.90)), o=vec3(X0-.300,-.055,sg*.075), v=q-o; float c=cos(-a*sg), t=sin(-a*sg); q=o+v*c+cross(ax,v)*t+ax*dot(ax,v)*(1.-c); n=n*c+cross(ax,n)*t+ax*dot(ax,n)*(1.-c); float d=max(z-.075,0.)*w; q.y+=b*d*d; n=normalize(n-vec3(0,0,sg*2.*b*d)); }
  float e=smoothstep(.86,1.,s)*step(.02,abs(q.y)); if(s>.85){ float d=max(abs(q.y)-.02,0.); q.z+=uTailF.x*d*d*6.+uTailF.y*max(s-.90,0.)*max(s-.90,0.)*8.; } }
`;
export const SHARK_V = NS => HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + RIG(NS) + `
uniform int uKind; out vec3 vN; out vec3 vR; out vec3 vRN; out vec4 vA; uniform float uShrink;
void main(){ vec3 q=aPos, n=aNor; float s=X0-aPos.x; vA=aAttr; vR=aPos; vRN=aNor;
  if(uKind==0){ float eye=step(.9,aAttr.g), wH=1.-smoothstep(.125,.21,s), wL=aAttr.r*(1.-eye), wU=aAttr.a*(1.-eye); vec2 p=q.xy, r=p+wL*(aff(uJL,p)-p)+wU*(aff(uJU,p)-p); r=mix(r,aff(uJH,r),wH); q.xy=r; n.xy=trn(n.xy,wL*uJA.x+wU*uJA.y+wH*uJA.z); float g=smoothstep(.185,.215,s)*smoothstep(.29,.27,s)*step(abs(q.y+.004),.05); q.z*=1.+uBreath*g*.05; finMove(q,n,s); q.xy-=n.xy*uShrink; q.z-=n.z*uShrink; }
  else if(uKind==1){ int id=int(aAttr.r*10.+.5); vec2 p=q.xy, r=id==1?aff(uJU,p):id==2?aff(uJL,p):id==3?aff(uJY,p):id==4?aff(uJD,p):p; float a=id==1?uJA.y:id==2?uJA.x:0.; if(id<5){ r=aff(uJH,r); a+=uJA.z; } q.xy=r; n.xy=trn(n.xy,a); if(id>5) finMove(q,n,s); }
  else if(uKind==2||uKind==3){ float wH=1.-smoothstep(.125,.21,s); q.xy=mix(q.xy,aff(uJH,q.xy),wH); n.xy=trn(n.xy,wH*uJA.z); }
  q.yz*=mix(1.,uGirth,smoothstep(.02,.2,s)*smoothstep(.95,.7,s)); vec3 X=along(q,s,n,vN); gl_Position=place(within(X)); }`;
// light on a solid thing, in water or in air
export const LIT = `
uniform vec3 uLampE; uniform float uPxL;
vec3 lit(vec3 X,vec3 n,vec3 V,vec3 al,float ro,float occ,float selfS){ float lw=max(dot(n,V)*.85+.15,0.); vec3 lamp=uLampE*lw*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10)*mix(.5,1.,occ); float wl=abs(X.x)<A&&abs(X.z)<A?surf(X.xz).x:-99.; 
  if(X.y<wl+.0){ vec3 b1=beamDown(X+n*.02,vD*uPxL,.03), b2=beamBack(X,.05), b3=beamSide(X); vec3 L2=vec3(-uSunW.x,uSunW.yz); float w1=dot(n,uSunW); vec3 E=b1*max(w1,0.)+b2*max(dot(n,L2),0.)+b3*max(dot(n,uSunS),0.)+ambient(X,n)*occ; float wr=dot(n,uSunW)*.5+.5; E+=uSunE*fade(max(-X.y,0.)*1.5)*.13*wr*wr*occ; E+=lamp; float a=ro*ro; vec3 h=normalize(V+uSunW); float nh=max(dot(n,h),0.), D=a/(PI*pow(nh*nh*(a-1.)+1.,2.)); float nv=max(dot(n,V),0.), DL=a/(PI*pow(nv*nv*(a-1.)+1.,2.)); return al*E/PI+(b1*max(w1,0.)*D+lamp*DL*.5)*.0105*.25*occ; }
  vec3 E=uSunE*max(dot(n,uSunA),0.)*.40+uSkyE*(.55+.65*n.y)*occ+uGlowC*1.6*(1.-n.y)*occ; float a=ro*ro*.25; vec3 h=normalize(V+uSunA); float nh=max(dot(n,h),0.), D=a/(PI*pow(nh*nh*(a-1.)+1.,2.)); float f=.02+.98*p5(1.-max(dot(n,V),0.)); vec3 r=reflect(-V,n); return al*E/PI+uSunE*max(dot(n,uSunA),0.)*D*.02*.12+uSkyE*f*smoothstep(.2,.95,r.y)*1.4; }
`;
export const SHARK_F = HEAD + WATER + CUT + LIT + `
in vec3 vN; in vec3 vR; in vec3 vRN; in vec4 vA; uniform sampler2D tK; uniform float uTL,uPeel,uNight,uSpd; uniform int uKind;
void main(){ cut(); float s=.42-vR.x; vec3 n=normalize(vN), V=toEye(); if(!gl_FrontFacing&&uKind==0&&vA.g>.9) discard; 
  if(uKind==0&&uPeel>0.){ float e=s-uPeel*1.08+.04*(texture(tN,vR.xy*3.).r-.5); if(e<0.) discard; if(e<.010) { oC=vec4(vec3(.55,.9,1.)*(uSunE.g*.03+.03)*(1.-e/.010)*3.,1.); oG=vec4(vD-uD0,1,0,0); return; } }
  vec3 al; float ro=.55, occ=mix(.35,1.,smoothstep(.1,.9,vA.b)); vec2 uv=vec2(s,(.168-vR.y)/.328*.5+(vR.z>0.?0.:.5)); vec2 ug=vec2(-1.,-.5/.328); vec4 k=textureGrad(tK,uv,dFdx(vR.xy)*ug,dFdy(vR.xy)*ug);
  if(vA.g>.9){ float p=smoothstep(.30,.75,vA.b); al=mix(vec3(.004,.005,.007),vec3(.012,.016,.024),p); ro=.12; vec3 c=lit(vX,n,V,al,ro,1.,0.); vec3 h=normalize(V+vec3(.1,.95,.2)); c+=(uSunE*.10+uSkyE*.5)*fade(max(-vX.y,0.))*pow(max(dot(n,h),0.),160.); put(c,1.); return; }
  float dor=smoothstep(.35,.85,abs(vRN.y)); vec3 tn=vec3(texture(tN,vR.xz*9.).r,texture(tN,vR.xz*37.).g,0.); float tone=mix(k.r,.5+.16*(tn.x-.5)+.07*(tn.y-.5),dor*.8);
  float pec=smoothstep(.070,.082,abs(vR.z)+max(-.030-vR.y,0.)*.25)*step(.235,s)*step(s,.43)*smoothstep(-.024,-.034,vR.y), wh=k.g; float under=smoothstep(.15,-.25,vRN.y+.25*(tn.x-.5)); wh=mix(wh,under*(1.-smoothstep(.190,.222,abs(vR.z)+.03*(tn.y-.5))),pec);
  vec3 dark=vec3(.128,.133,.139)*(.35+1.30*tone); dark=mix(dark,dark*vec3(1.22,1.05,.84),smoothstep(.45,.75,tn.x)*.35); vec3 pale=vec3(.70,.705,.68)*(.62+.76*k.r); al=mix(dark,pale,wh);
  if(vA.g>.1){ float g=smoothstep(.25,.33,vA.g); vec3 li=mix(vec3(.25,.055,.06),vec3(.60,.30,.29),smoothstep(.2,.9,vA.b)); al=mix(al,mix(li,vec3(.66,.36,.35),g),smoothstep(.08,.18,vA.g)*(1.-smoothstep(.72,.95,vA.b))); ro=.3; }
  vec3 dx=dFdx(vX), dy=dFdy(vX); float hh=(k.b*1.25+texture(tN,vR.xy*46.+vR.z*7.).g*.10)*.00062*uTL; vec3 r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1); vec3 gr=sign(det)*(dFdx(hh)*r1+dFdy(hh)*r2); vec3 nb=normalize(abs(det)*n-gr); n=normalize(mix(n,nb,.85));
  vec3 c=lit(vX,n,V,al,ro,occ,0.); if(uNight>0.){ float ad=uTime*uSpd/uTL, a=texture(tN,vec2(vR.x*2.6+ad*2.6,vR.y*7.+vR.z*3.)).g, b=texture(tN,vec2(vR.x*7.+ad*7.,vR.z*13.-vR.y*9.)+.37).g; float rim=pow(1.-max(dot(n,V),0.),1.6), f=smoothstep(.62,.95,a*.62+b*.55)*.8+.10; c+=vec3(.03,.34,1.)*uNight*smoothstep(.35,2.6,uSpd)*(f*(.25+1.1*rim)+.30*rim*rim)*1.05*smoothstep(-.2,.05,surf(vX.xz).x-vX.y); } put(c,1.); }`;
export const BONE_F = HEAD + WATER + CUT + LIT + `
in vec3 vN; in vec3 vR; in vec3 vRN; in vec4 vA; uniform int uKind; uniform float uTL,uPeel,uGlowK,uShow; uniform float uFire[34]; uniform float uTm;
void main(){ cut(); vec3 n=normalize(vN), V=toEye(); if(dot(n,V)<0.) n=-n; float s=.42-vR.x; vec3 c;
  if(uKind==1){ float tooth=step(.5,vA.g); vec3 al=mix(vec3(.58,.54,.42)*(.75+.5*texture(tN,vR.xy*14.).r),vec3(.86,.84,.77),tooth); c=lit(vX,n,V,al,mix(.6,.2,tooth),mix(.45,1.,vA.b),0.); c+=al*uGlowK*(uSkyE*.10+.02); if(tooth<.5&&uShow<=0.) discard; }
  else if(uKind==3){ if(uPeel<=0.) discard; float side=vA.b>.5?1.:0.; float w=fract(vR.x*62.+1.3*abs(fract(vA.g*2.5)-.5)); float ln=smoothstep(.06,.22,abs(w-.5)*2.); vec3 al=mix(vec3(.62,.50,.46),vec3(.36,.075,.07),ln); int k=int(clamp(s*16.,0.,16.)); float u=clamp(s*16.-float(k),0.,1.); int o=side>.5?17:0; float a=mix(uFire[min(k,15)+o],uFire[min(k+1,16)+o],u); if(vA.a<.75) a=0.; c=lit(vX,n,V,al,.35,.9,0.)+vec3(1.,.36,.10)*a*(.10+uSunE.g*.035)*(.35+.65*ln); }
  else { float ch=vA.r*16.; vec3 col=.55+.45*cos(6.283*(ch*.093+vec3(.62,.29,.0))); float sp=fract(vA.g*3.-uTm*1.6-ch*.37); float pulse=exp(-sp*9.); int k=int(clamp(s*16.,0.,15.)); float side=vA.b>.5?1.:0.; float a=uFire[k+(side>.5?17:0)]; if(ch>7.5&&ch<8.5) pulse=a*1.6; c=col*(.18+1.4*pulse)*(.25+uSunE.g*.05); }
  put(c,1.); }`;
export const SHADOW_V = NS => HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + RIG(NS) + `uniform vec3 uSunW; uniform vec4 uShC; void main(){ vec3 q=aPos, n=aNor, m; float s=X0-aPos.x; vec2 p=q.xy, r=p+aAttr.r*(aff(uJL,p)-p)+aAttr.a*(aff(uJU,p)-p); q.xy=mix(r,aff(uJH,r),1.-smoothstep(.125,.21,s)); finMove(q,n,s); q.yz*=mix(1.,uGirth,smoothstep(.02,.2,s)*smoothstep(.95,.7,s)); vec3 X=along(q,s,n,m); vec2 u=X.xz-uSunW.xz*(X.y/uSunW.y); gl_Position=vec4((u-uShC.xy)/uShC.z,(RIM-X.y)/(H+RIM)*2.-1.,1.); }`;
export const SHADOW_F = HEAD + `out vec4 o; void main(){ o=vec4(1); }`;
export const POST_DOWN = HEAD + `in vec2 vUV; uniform sampler2D tX; uniform vec2 uTx; uniform float uFirst; out vec4 o; vec3 g(vec2 d){ vec3 c=texture(tX,vUV+d*uTx).rgb; if(uFirst>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uFirst,0.)/max(l,1e-4); c=min(c,vec3(40.)); c/=1.+max(c.r,max(c.g,c.b))*.05; } return c; } void main(){ o=vec4((g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25,1); }`;
export const POST_UP = HEAD + `in vec2 vUV; uniform sampler2D tX; uniform vec2 uTx; uniform float uK; out vec4 o; void main(){ vec3 s=vec3(0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s+=texture(tX,vUV+vec2(x,y)*uTx).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(s/16.*uK,1); }`;
export const AA = HEAD + `in vec2 vUV; uniform sampler2D tX; uniform vec2 uTx; uniform float uTime; out vec4 o; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){ vec3 m=textureLod(tX,vUV,0.).rgb; float a=L(textureLod(tX,vUV+vec2(-1,-1)*uTx,0.).rgb), b=L(textureLod(tX,vUV+vec2(1,-1)*uTx,0.).rgb), c=L(textureLod(tX,vUV+vec2(-1,1)*uTx,0.).rgb), d=L(textureLod(tX,vUV+vec2(1,1)*uTx,0.).rgb), l=L(m), lo=min(l,min(min(a,b),min(c,d))), hi=max(l,max(max(a,b),max(c,d))); vec3 r=m;
  if(hi-lo>max(.035,hi*.10)){ vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float q=max((a+b+c+d)*.03125,1./128.), k=1./(min(abs(g.x),abs(g.y))+q); g=clamp(g*k,-8.,8.)*uTx; vec3 A=.5*(textureLod(tX,vUV+g*(1./3.-.5),0.).rgb+textureLod(tX,vUV+g*(2./3.-.5),0.).rgb), B=A*.5+.25*(textureLod(tX,vUV-g*.5,0.).rgb+textureLod(tX,vUV+g*.5,0.).rgb); float y=L(B); r=y<lo||y>hi?A:B; }
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uTime*7.13)*61.,vec2(.06711056,.00583715)))); r+=(n-.5)*(.011+.010*(1.-r)); o=vec4(r,1); }`;
export const FINAL = HEAD + `in vec2 vUV; uniform sampler2D tX,tB; uniform float uExp,uTime,uBloom,uVig; uniform vec2 uRes; out vec4 o;
// minimal AgX (after Troy Sobotka and Benjamin Wrensch): keeps saturated blues from turning purple as they brighten
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=max(M*v,1e-10); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.16)); v=l+1.32*(v-l); const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return clamp(I*v,0.,1.); }
void main(){ vec3 c=texture(tX,vUV).rgb; c=mix(c,texture(tB,vUV).rgb,uBloom); vec2 q=vUV-.5; c*=1.-uVig*dot(q,q)*1.4; float vb=max(c.b-c.g,0.); c.g+=vb*.26; c.r+=vb*.015; c=agx(c*uExp); o=vec4(c,1); }`;

// foam: made where the surface is steep or falling hard, carried by the slope, thinning with time. GB hold a slow drift so it does not sit still.
export const FOAM = HEAD + `in vec2 vUV; uniform sampler2D tX,tH,tN; uniform float uDt,uTime; uniform vec4 uSrc[6]; out vec4 o; void main(){ vec4 w=texture(tH,vUV); vec2 v=w.yz*-.35*uDt; vec4 p=texture(tX,vUV-v/(2.*A)); float st=length(w.yz), n=texture(tN,vUV*7.*SC+uTime*.01).r; float wall=smoothstep(.03,.0,min(min(vUV.x,1.-vUV.x),min(vUV.y,1.-vUV.y))); float mk=smoothstep(.95,1.5,st+.45*(n-.5))*1.2+smoothstep(1.6,4.,abs(w.w)/sqrt(SC))*wall*smoothstep(.4,.75,n)*1.3; for(int i=0;i<6;i++){ vec2 e=(vUV*2.-1.)*A-uSrc[i].xy; float r=uSrc[i].z; if(r>0.) mk+=uSrc[i].w*exp(-dot(e,e)/(r*r))*(.35+1.1*n); } float f=p.r*exp(-uDt*(.16+.30*smoothstep(.5,.1,p.r)))+mk*uDt*2.2; o=vec4(clamp(f,0.,1.1),p.gb+w.yz*uDt*.05,1); }`;

// ---- small living things and loose water ----
export const PEOPLE_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + `uniform mat3 uTR; uniform vec3 uTP; uniform vec4 uVis[2]; uniform vec4 uGaze; out vec3 vN; out vec3 vW; out vec4 vA; out vec3 vL;
vec3 ry(vec3 v,float a){ float c=cos(a),s=sin(a); return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z); } vec3 rx(vec3 v,float a){ float c=cos(a),s=sin(a); return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z); }
void main(){ int f=int(aAttr.g+.5); vec4 g=uVis[f]; vec3 p=aPos, n=aNor; float neck=f==0?1.52:.925; float w=smoothstep(neck-.02,neck+.05,p.y)*step(4.5,aAttr.r*10.); vec2 lk=f==0?uGaze.xy:uGaze.zw; vec3 q=p-vec3(0,neck,-.01); q=ry(rx(q,-lk.y),lk.x); vec3 m=ry(rx(n,-lk.y),lk.x); p=mix(p,q+vec3(0,neck,-.01),w); n=mix(n,m,w); vL=aPos; vec3 W=ry(p,g.z)+vec3(g.x,0,g.y); vW=W; vN=ry(n,g.z); vA=aAttr; gl_Position=place(transpose(uTR)*(W-uTP)); }`;
export const PEOPLE_F = HEAD + WATER + HALL + CUT + `in vec3 vN; in vec3 vW; in vec4 vA; in vec3 vL;
void main(){ cut(); int id=int(vA.r*10.+.5); bool kid=vA.g>.5; vec3 n=normalize(vN); vec3 al=id==1?(kid?vec3(.05,.07,.12):vec3(.035,.038,.045)):id==2?(kid?vec3(.42,.055,.04):vec3(.02)):id==3?(kid?vec3(.86,.52,.045):vec3(.105,.115,.13)):id==6?(kid?vec3(.09,.05,.03):vec3(.05,.035,.028)):vec3(.60,.40,.30); if(kid&&id==3) al*=mix(1.,.8,smoothstep(.012,.004,abs(vL.x))*step(0.,vL.z)*step(vL.y,.86));
  float occ=mix(.45,1.,vA.b); vec3 E=hallLight(vW,n)*occ+uSunE*skylight(vW)*max(dot(n,uSunR),0.); vec3 v=normalize(transpose(uTR)*vec3(0)+uTR*(uCam-vX)); float f=p5(1.-max(dot(n,v),0.)); float gl=kid&&id==3?.35:.08; vec3 r=reflect(-v,n); float h; vec3 t=tankLook(vW,r,h); put(al*E/PI+t*h*(.04+.6*f)*gl*2.,1.); }`;
// plankton: positions live in a texture and drift with the water: the slosh, the body pushing through, the rings her tail leaves behind
export const PLANK_U = (NM, NR) => HEAD + `in vec2 vUV; uniform sampler2D tP,tH; uniform float uDt,uTime,uAmp,uInit,uConc; uniform vec4 uBox; uniform vec4 uMode[${NM}]; uniform vec4 uSt[17]; uniform vec4 uSv[17]; uniform vec4 uRg[${NR}]; uniform vec4 uRi[${NR}]; out vec4 o;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy); if(uInit>0.){ vec2 q=vec2(c)+.5; o=vec4(uBox.xyz+(vec3(h1(q),h1(q*1.7+3.1),h1(q.yx*2.3+7.7))-.5)*uBox.w,0.); return; } vec4 s=texelFetch(tP,c,0); vec3 X=s.xyz, u=vec3(0); float sh=0.; vec2 th=PI*(X.xz/(2.*A)+.5); float y=min(X.y,.8);
  for(int i=0;i<${NM};i++){ vec4 m=uMode[i]; if(m.z==0.) continue; float C=m.z*exp(m.w*y)/m.w, cx=cos(m.x*th.x), cz=cos(m.y*th.y); vec3 v=vec3(-C*m.x*PI/(2.*A)*sin(m.x*th.x)*cz,m.w*C*cx*cz,-C*m.y*PI/(2.*A)*cx*sin(m.y*th.y)); u+=v; sh+=length(v)*m.w*.5; }
  for(int i=0;i<17;i++){ vec3 r=X-uSt[i].xyz; float a=uSt[i].w, d2=dot(r,r), d=sqrt(d2)+1e-4; if(d>3.) continue; vec3 v=uSv[i].xyz; float mu=uSv[i].w, e=1./pow(d2+a*a*.6,1.5); u+=(3.*dot(v,r)*r/(d2+a*a*.6)-v)*e*mu; float g=exp(-max(d-a,0.)/.07); u+=v*g*.55; sh+=length(v)*g*9.; if(d<a) X+=r/d*(a-d)*min(1.,uDt*20.); }
  for(int i=0;i<${NR};i++){ vec3 r=X-uRg[i].xyz, m=uRi[i].xyz; float D=uRg[i].w; if(D<=0.) continue; float d2=dot(r,r), q=1./(d2+D*D); if(d2>25.*D*D) continue; vec3 v=(m*(2.*D*D-d2)+3.*dot(m,r)*r)*q*q*sqrt(q)/(4.*PI); u+=v; sh+=length(v)/D*5.; }
  float k=h1(vec2(c)+.5); X+=clamp(u,vec3(-6),vec3(6))*uDt; X.y-=uDt*(.010+.02*k); X+=(vec3(h1(vec2(c)+uTime),h1(vec2(c)-uTime),h1(vec2(c.yx)+uTime*2.))-.5)*uDt*.10; X=uBox.xyz+(fract((X-uBox.xyz)/uBox.w+.5)-.5)*uBox.w; float tr=.22+1.9*k*k; float ex=smoothstep(tr,tr*2.6,sh)*step(h1(vec2(c)*1.31+floor(uTime*7.+k*9.)*.618),.30); float w=max(s.w*exp(-uDt*3.6),ex);
  // in the dark only the disturbed water is worth sampling, so idle ones are moved to where something is happening
  if(uConc>0.&&w<.04&&k<.62&&h1(vec2(c.yx)*.73+fract(uTime*.37)*91.)<uDt*uConc){ vec3 q=vec3(h1(vec2(c)*.37+uTime),h1(vec2(c)*.91-uTime),h1(vec2(c.yx)*.57+uTime*.7)); float a=6.2832*q.x, z=q.y*2.-1., rr=pow(q.z,.4); vec3 e=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z).xzy*rr; int i=int(h1(vec2(c)*1.17+uTime*1.3)*float(${NR}+17)); if(i<17) X=uSt[i].xyz+e*(uSt[i].w+.30); else if(uRg[i-17].w>0.) X=uRg[i-17].xyz+e*uRg[i-17].w*1.5; }
  if(uConc<0.&&h1(vec2(c.yx)*.73+fract(uTime*.37)*91.)<-uDt*uConc) X=uBox.xyz+(vec3(h1(vec2(c)*.37+uTime),h1(vec2(c)*.91-uTime),h1(vec2(c.yx)*.57+uTime*.7))-.5)*uBox.w;
  o=vec4(X,w); }`;
export const PLANK_V = HEAD + WATER + PLACE + `uniform sampler2D tP; uniform int uW; uniform float uPxH,uSize,uNight; out vec3 vC; out float vS; float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){ ivec2 c=ivec2(gl_VertexID%uW,gl_VertexID/uW); vec4 s=texelFetch(tP,c,0); gl_Position=place(s.xyz); float r=h1(float(gl_VertexID)); float gl=s.w*uNight, sz=mix(uSize*(.35+1.1*r*r*r),.012+.060*r*r*r,sqrt(gl)); float px=sz*uPxH/max(vD,.2); float k=min(px/1.6,1.); gl_PointSize=clamp(px,1.6,26.); vec3 b=beamDown(s.xyz,.03,-1.)*.32+skyAt(s.y)*.30+sideAt(s.xyz)*.2; float near=smoothstep(.25,.9,vD); vec3 at=exp(-(uAbs+uSca*.62)*(uFace==0?vD:max(vD-length(vP-uCam),0.))); vC=at*(b*(.16+.30*r)*k*k*(1.-gl)+vec3(.03,.38,1.)*gl*gl*(.3+1.7*r)*k*k*1.15)*near; vS=gl>.02?26.:px; if(uFace==5) vC*=smoothstep(.05,.20,uCam.y/max(length(vP-uCam),1e-3)); if(any(greaterThan(abs(s.xz),vec2(A-.03)))||s.y<-H+.03||s.y>surf(s.xz).x-.02) gl_Position=vec4(2,2,2,1); }`;
export const PLANK_F = HEAD + WATER + CUT + `in vec3 vC; in float vS; void main(){ cut(); cutTop(); vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); if(d>1.) discard; float a=vS<3.?1.-.5*d:exp(-d*2.6)-.07; oC=vec4(vC*max(a,0.),0.); oG=vec4(0); }`;
// drops in the air, drawn as short streaks along their motion
export const SPRAY_V = HEAD + `layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2;` + WATER + PLACE + `uniform vec3 uRt,uUp; uniform float uPxH,uShut; out vec2 vQ; out float vK; out float vPx; void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vec3 p=aInst.xyz, v=aInst2.xyz*uShut; float r=aInst.w; vec3 e=normalize(uCam-p), ax=v-e*dot(v,e); float l=length(ax); vec3 a=l>1e-4?ax/l:normalize(uUp), b=normalize(cross(e,a)); float d=length(p-uCam), mr=max(r,.7*d/uPxH); vK=min(r/mr,1.); vK*=vK; vPx=mr*uPxH/d; vQ=q; gl_Position=place(p+b*q.x*mr+a*q.y*(mr+l*.5)); vX=p; if(aInst2.w<=0.) gl_Position=vec4(2,2,2,1); }`;
export const SPRAY_F = HEAD + WATER + CUT + `in vec2 vQ; in float vK; in float vPx; uniform float uNight; void main(){ cut(); float d=dot(vQ,vQ); if(d>1.) discard; vec3 E=uSunE*.55+uSkyE*1.6; float big=smoothstep(1.5,5.,vPx);
  // far drops are specks of light; near ones are little lenses: clear in the middle, bright at the rim, with one glint
  float gl=exp(-dot(vQ-vec2(-.32,.42),vQ-vec2(-.32,.42))*14.), a=mix((1.-d)*.42,.08+.30*d*d*d+.85*gl,big)*vK; vec3 c=mix(E*.17,E*(.05+.05*vQ.y)+E*.55*gl+uSkyE*.12,big); put(c+vec3(.05,.4,.8)*uNight*.10,a); }`;
// a school of silver fish; flanks work like mirrors, so they flash when they turn
export const FISH_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2;` + WATER + PLACE + `out vec3 vN; out vec3 vL; out float vV; void main(){ vV=smoothstep(.6,3.,length(aInst2.xyz)); vec3 f=normalize(aInst2.xyz), r=normalize(cross(f,vec3(0,1,0))+vec3(1e-4,0,0)), u=cross(r,f); float b=aInst2.w; r=r*cos(b)+u*sin(b); u=cross(r,f); float L=aInst.w, s=.5-aPos.x; vec3 p=aPos; float w=sin(s*6.+uTime*17.+aInst.x*3.7+aInst.z*2.1)*(.015+.085*s*s); p.z+=w; vN=normalize(f*aNor.x+u*aNor.y+r*aNor.z); vL=aPos; gl_Position=place(aInst.xyz+(f*p.x+u*p.y+r*p.z)*L); }`;
export const FISH_F = HEAD + WATER + CUT + LIT + `in vec3 vN; in vec3 vL; in float vV; uniform float uNight; void main(){ cut(); cutTop(); vec3 n=normalize(vN), V=toEye(); float up=smoothstep(-.005,.05,vL.y), sc=texture(tN,vL.xy*7.).g; vec3 al=mix(vec3(.62,.66,.68),vec3(.022,.05,.055),up); vec3 r=reflect(-V,n); float dn=max(-vX.y,0.); vec3 env=mix(uDeep*3.+skyAt(vX.y)*.05,skyAt(vX.y)*1.2,smoothstep(-.3,.9,r.y))+beamDown(vX,.05,-1.)*pow(max(dot(r,uSunW),0.),10.)*1.9; vec3 c=al*mix(.55,.9,up)*lit(vX,n,V,vec3(1.),.4,1.,0.)+env*(1.-up)*(.40+.45*sc); if(length(vL.xy-vec2(.405,.012))<.016) c=vec3(.004); c+=vec3(.03,.34,1.)*uNight*(.03+.22*pow(1.-max(dot(n,V),0.),2.))*vV; put(c,1.); }`;
// seals: fore flippers row and sweep back, the spine follows the head round, everything riding on where each one is and which way it faces
export const SEAL_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr; layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2; layout(location=5) in vec4 aInst3; layout(location=6) in vec4 aInst4;` + WATER + PLACE + `out vec3 vN; out vec3 vR; out vec3 vRN; out vec4 vA; out float vWet;
void main(){ vec3 q=aPos, n=aNor; float s=.42-q.x, az=abs(q.z), sg=q.z>0.?1.:-1.; vR=aPos; vRN=aNor; vA=aAttr; vWet=aInst4.w; float w=smoothstep(.074,.115,az)*smoothstep(.25,.29,s)*step(s,.64);
  if(w>0.){ float a=aInst2.w, t=aInst3.w*1.15; vec3 v=vec3(q.x-.075,q.y+.040,az-.070), m=vec3(n.x,n.y,n.z*sg); float ct=cos(t*w), st=sin(t*w), ca=cos(a*w), sa=sin(a*w); v=vec3(v.x*ct-v.z*st,v.y,v.x*st+v.z*ct); m=vec3(m.x*ct-m.z*st,m.y,m.x*st+m.z*ct); v=vec3(v.x,v.y*ca+v.z*sa,v.z*ca-v.y*sa); m=vec3(m.x,m.y*ca+m.z*sa,m.z*ca-m.y*sa); q=vec3(v.x+.075,v.y-.040,(v.z+.070)*sg); n=vec3(m.x,m.y,m.z*sg); }
  float dx=q.x-.02, nk=smoothstep(.12,.42,q.x); vec2 k=aInst4.xy; q.z+=k.x*dx*dx*(.75+1.1*nk); q.y+=k.y*dx*dx*(.75+1.1*nk); n.x-=2.*dx*(k.x*n.z+k.y*n.y)*(.75+1.1*nk);
  vec3 f=aInst2.xyz, u=aInst3.xyz, r=cross(f,u); float L=aInst.w; vN=normalize(f*n.x+u*n.y+r*n.z); gl_Position=place(within(aInst.xyz+(f*q.x+u*q.y+r*q.z)*L)); if(L<=0.) gl_Position=vec4(2,2,2,1); }`;
export const SEAL_F = HEAD + WATER + CUT + LIT + `in vec3 vN; in vec3 vR; in vec3 vRN; in vec4 vA; in float vWet; uniform float uNight; void main(){ cut(); vec3 n=normalize(vN), V=toEye(); float belly=smoothstep(.25,-.55,vRN.y), a=texture(tN,vR.xy*vec2(3.,5.)+vR.z).r, b=texture(tN,vec2(vR.x*5.,vR.y*26.+vR.z*22.)).g; vec3 fur=mix(vec3(.040,.031,.025),vec3(.098,.074,.052),belly*.75)*(.55+.90*a)*(.75+.50*b); fur=mix(fur*2.1,fur,vWet); float fl=smoothstep(.09,.15,abs(vR.z))*step(.25,.42-vR.x)*step(.42-vR.x,.64); fur=mix(fur,vec3(.022,.019,.018),fl*.8); fur*=mix(.35,1.,smoothstep(.1,.9,vA.b));
  if(vA.g>.75){ put(lit(vX,n,V,vec3(.006,.005,.005),.10,1.,0.)+(uSunE*.02+uSkyE*.10)*pow(max(dot(n,normalize(V+vec3(.1,.95,.2))),0.),120.),1.); return; } n=normalize(n+.10*(vec3(a,b,a*b)-.35)*vWet); vec3 c=lit(vX,n,V,fur,mix(.75,.34,vWet),1.,0.); if(uNight>0.) c+=vec3(.03,.34,1.)*uNight*.16*pow(1.-max(dot(n,V),0.),2.)*smoothstep(-.1,.05,surf(vX.xz).x-vX.y)*b; put(c,1.); }`;
// stiff things that ride on the water: the raft and the decoy. Attribute r is what it is made of, g a shade, b how open to the light
export const PROP_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + `uniform vec3 uPos, uFd, uUd; out vec3 vN; out vec3 vR; out vec4 vA; void main(){ vec3 u=normalize(uUd), r=normalize(cross(uFd,u)), f=cross(u,r); vR=aPos; vA=aAttr; vN=f*aNor.x+u*aNor.y+r*aNor.z; gl_Position=place(uPos+f*aPos.x+u*aPos.y+r*aPos.z); }`;
export const PROP_F = HEAD + WATER + CUT + LIT + `in vec3 vN; in vec3 vR; in vec4 vA; void main(){ cut(); vec3 n=normalize(vN), V=toEye(); if(dot(n,V)<0.&&vA.r>.9) n=-n; int m=int(vA.r*10.+.5); float g=texture(tN,vec2(vR.x*.11,vR.z*1.7)+vA.g*7.).r, h=texture(tN,vec2(vR.x*.7,vR.z*9.)+vA.g*3.).g; vec3 al=m==0?mix(vec3(.50,.41,.30),vec3(.66,.60,.50),vA.g)*(.62+.5*g+.18*h):m==1?vec3(.62,.115,.03)*(.8+.4*g):m==2?vec3(.16,.17,.18):m==4?mix(vec3(.55,.60,.62),vec3(.045,.085,.115),smoothstep(-.02,.05,vR.y))*(.8+.4*g):m==5?mix(vec3(.42,.055,.05),vec3(.62,.22,.18),h):m==6?vec3(.10,.115,.085)*(.45+1.1*step(.32,abs(fract(vR.y*9.+vR.x*9.)-.5)+abs(fract(vR.y*9.-vR.x*9.)-.5))):vec3(.030,.027,.026)*(.8+.5*g); float wl=surf(vX.xz).x, wet=smoothstep(.35,.0,vX.y-wl); al*=mix(1.,.55,wet); put(lit(vX,n,V,al,mix(.8,.35,wet),mix(.3,1.,vA.b),0.),1.); }`;
// what a strike leaves in the water: a thin cloud that spreads and fades
export const MIST_V = HEAD + `layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2;` + WATER + PLACE + `uniform vec3 uRt,uUp; out vec2 vQ; out vec2 vK; void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vQ=q; vK=vec2(aInst2.w,fract(aInst.w*37.7+aInst2.x)); vec3 X=aInst.xyz+(normalize(uRt)*q.x+normalize(uUp)*q.y)*aInst.w; gl_Position=place(X); vX=aInst.xyz+vec3(0,.02,0); if(aInst2.w<=0.) gl_Position=vec4(2,2,2,1); }`;
export const MIST_F = HEAD + WATER + CUT + `in vec2 vQ; in vec2 vK; uniform float uNight; void main(){ float d=dot(vQ,vQ); if(d>1.) discard; if(vX.y<surf(vX.xz).x-.6) discard; float a1=vK.y*6.28; mat2 R=mat2(cos(a1),-sin(a1),sin(a1),cos(a1)); vec2 p=R*vQ; float n=texture(tN,p*.10+vK.y).r*.5+texture(tN,p*.31+vK.y*3.).r*.3+texture(tN,p*.9+vK.y*5.).g*.2, e=1.-d, a=smoothstep(.40,.72,n+.34*e-.17)*e*vK.x*.62; float lit_=clamp(.35+.55*(vQ.y*.5+.5)+1.3*(n-.5),.12,1.); vec3 E=uSunE*.20*lit_+uSkyE*(.55+.5*lit_); put(E*.80/PI+vec3(.03,.36,1.)*uNight*.10*n,min(a,.8)); }`;
// scent: the bloody part of it as an eye would see it, or all of it as her nose would, one shell per tenfold step above her threshold.
// These clouds go to a picture of their own, half size, with how far away they are, and fade out softly where something solid stands in them.
export const SCENT_V = HEAD + `layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2; layout(location=5) in vec4 aInst3;` + WATER + PLACE + `uniform vec3 uRt,uUp; uniform float uThr, uSee; out vec2 vQ; out vec4 vK; out vec3 vO; void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vQ=q; float s=aInst.w, c0=aInst2.x/(15.75*s*s*s)*1e-3/uThr, tau=aInst2.y/(6.2832*s*s)*14000.; float R=uSee>.5?s*sqrt(2.*log(max(c0*3.,1.001))):s*2.7; vK=vec4(uSee>.5?log(max(c0*3.,1.))/2.303:tau,fract(aInst2.z),R/s,s); vO=aInst.xyz-aInst3.xyz; vec3 X=aInst.xyz+(normalize(uRt)*q.x+normalize(uUp)*q.y)*R; X.y=min(X.y,surf(X.xz).x-.03); gl_Position=place(X); gl_Position.z=0.; if(aInst2.x<=0.||(uSee>.5?c0<.34:tau<.003)) gl_Position=vec4(2,2,2,1); }`;
export const SCENT_F = HEAD + WATER + CUT + `in vec2 vQ; in vec4 vK; in vec3 vO; uniform float uSee; uniform sampler2D tG0; uniform vec2 uKt; void main(){ float d=dot(vQ,vQ); if(d>1.) discard; cut(); vec4 g=textureLod(tG0,gl_FragCoord.xy*uKt,0.); float near=smoothstep(.2,.6+vK.w,vD); if(g.g>.3&&(uFace==5)==(g.b>.5*g.g)) near*=smoothstep(-.3*vK.w,.5*vK.w,g.r/g.g+uD0-vD); if(near<=0.&&uSee<.5) discard;
  // the wisps ride with the water that carries each parcel, so neighbours that have come the same way share them
  vec3 w=vX-vO; w+=(nz(w.zx+w.y,.11,.01).rgb-.5)*1.5; float n=nz(w.xz+w.y*vec2(.8,-.5),.16,.01).r*.45+nz(w.xy*1.1+w.z*vec2(.6,.7),.43,.01).r*.35+nz(w.zy*1.2+w.x*vec2(-.5,.4),1.1,.01).g*.20; n=smoothstep(.34,.72,n);
  if(uSee>.5){ float e=1.-d, a=e*e*(.82+.16*n)*(.030+.050*min(vK.x,3.)); oC=vec4(0); oG=vec4(0,0,a,0); return; }
  float ed=exp(-3.645), tau=vK.x*max(exp(-3.645*d)-ed,0.)/(1.-ed)*mix(.12+2.2*n*n,1.,smoothstep(1.2,4.,vK.w))*near, a=1.-exp(-tau); if(a<.002) discard; vec3 E=uSunE*fade(max(-vX.y,0.))*.45+skyAt(vX.y)*1.1; oC=vec4(E*mix(vec3(.30,.040,.030),vec3(.17,.012,.010),a)/PI*a,a); oG=vec4(vD*a,a,0,0); }`;
