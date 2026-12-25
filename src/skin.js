// The shark's skin. Her shape and the broad painting come from files (tools/sculpt.py, tools/skin.py); everything finer than
// that is worked out here for each pixel, so it stays sharp however close the camera comes: the frayed line between grey
// and white, the pores of the electric sense, the slits of the gills and nostrils, the eye, the gums, the grain of the skin.
import { HEAD, WATER, CUT, LIT } from './glsl.js';

// One tile of fine detail, drawn once. R: pores (0 at the bottom of one). G: scales, as brightness. BA: slope of the scales.
export const GRAIN = HEAD + `in vec2 vUV; out vec4 o;
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
const float ND=80., NP=14.;
float scale(vec2 p){ vec2 c=floor(p), f=p-c; float h=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec3 r=h3(mod(c+g,ND)+7.); vec2 d=g+r.xy-f; h=max(h,(1.-dot(d,d)*1.5)*(.62+.55*r.z)); } return h; }
void main(){ vec2 p=vUV*ND; float e=.12, h=scale(p); vec2 g=vec2(scale(p+vec2(e,0))-scale(p-vec2(e,0)),scale(p+vec2(0,e))-scale(p-vec2(0,e)))/(2.*e);
  vec2 q=vUV*NP, c=floor(q), f=q-c; float dot_=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 k=vec2(i,j); vec3 r=h3(mod(c+k,NP)+91.); if(r.z<.14) continue; float R=.085+.075*fract(r.z*7.3), d=length(k+.5+(r.xy-.5)*.72-f); dot_=max(dot_,smoothstep(R,R*.35,d)); }
  o=vec4(1.-dot_,h,.5+g*.22); }`;

export const SHARK_F = HEAD + WATER + CUT + LIT + `
in vec3 vN; in vec3 vR; in vec3 vRN; in vec3 vF; in vec3 vUp; in vec4 vA; uniform int uKind; uniform sampler2D tK,tG;
uniform float uTL,uPeel,uNight,uSpd,uGone,uWear,uEye,uRoll,uGill,uOpen;
// ---- patterns laid on from the side, from above and from the front, blended by which way the skin faces ----
vec3 W; float OFF, SUNK=1., SPEC=1.;
vec4 tri(sampler2D t,vec3 p,float k){ return texture(t,p.xy*k+OFF)*W.z+texture(t,p.xz*k+.31)*W.y+texture(t,p.zy*k+.67)*W.x; }
// pores and freckles are little balls scattered in space that the skin cuts through, so they come out round whichever way it faces. Each ball stays inside its own cell, so one look-up finds it
vec3 hash3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float balls(vec3 p,float C,float lo,float hi,float px){ vec3 q=p/C+300., c=floor(q), r=hash3(c); float R=mix(lo,hi,fract(r.x*17.3+r.y*5.1)); float d=length(R+(1.-2.*R)*r-(q-c)); return smoothstep(R+px/C,max(R*.45-px/C,0.),d); }
// the same, but each one lights up on its own, fast, and fades
float spark(vec3 p,float C,float px){ vec3 q=p/C+300., c=floor(q), r=hash3(c); float R=mix(.030,.085,fract(r.x*17.3+r.y*5.1)), d=length(R+(1.-2.*R)*r-(q-c)), t=fract(r.z*7.7+uTime*(.30+.45*r.y)); return smoothstep(R+px/C,max(R*.3-px/C,0.),d)*smoothstep(0.,.04,t)*exp(-t*4.5); }
vec3 triS(sampler2D t,vec3 p,float k){ vec2 a=texture(t,p.xy*k+OFF).ba-.5, b=texture(t,p.xz*k+.31).ba-.5, c=texture(t,p.zy*k+.67).ba-.5; return W.z*vec3(a,0.)+W.y*vec3(b.x,0.,b.y)+W.x*vec3(0.,c.y,c.x); }
float line(float x,float w,float px){ return smoothstep(w+px,max(w-px,0.),abs(x))*min(1.,2.*w/px); }
// ---- the gills: five slits, each on its own curve (the same curves as in tools/sculpt.py) ----
const float GS[5]=float[5](.2060,.2265,.2450,.2590,.2700), GH[5]=float[5](.0375,.0420,.0445,.0450,.0445), GL[5]=float[5](-.0570,-.0555,-.0530,-.0465,-.0405), GB[5]=float[5](.0040,.0046,.0050,.0052,.0050), GW[5]=float[5](.0125,.0110,.0095,.0085,.0075);
// returns how open it is here; sl: slope of the flap where it curls in; sh: shade beside the slit
float gills(float s,float y,float px,out float sl,out float sh){ float op=0.; sl=0.; sh=0.; if(s<.17||s>.31||y<-.068||y>.052) return 0.;
  for(int i=0;i<5;i++){ float t=(y-GL[i])/(GH[i]-GL[i]), c=clamp(t,0.,1.), u=1.-c, x=s-(GS[i]+GB[i]*4.*c*u-GW[i]*pow(u,2.2)-.0025*c*c), w=smoothstep(-.03,.07,t)*smoothstep(1.04,.90,t); if(w<=0.||abs(x)>.02) continue;
    float wd=.00012+.00034*uGill*(.25+.75*sin(PI*c)); op=max(op,w*line(x-wd*.6,wd,px)); sl+=w*(x<0.?-.60*exp(x/.0013):.22*exp(-x/.0040)); sh=max(sh,w*(x<0.?.45*exp(x/.0007):.70*exp(-x/.0036))); } return op; }
// ---- the nostril: a round hole with a slit running down and forward from it, and a flap ----
float nostril(vec2 p,float px,out float sh){ vec2 a=vec2(.0350,-.0088), b=vec2(.0322,-.0186), e=b-a, q=p-a; float t=clamp(dot(q,e)/dot(e,e),0.,1.); vec2 c=a+e*t+vec2(-.0011,0.)*sin(PI*t); float d=length((p-c)*vec2(1.,.92)), r=mix(.00125,.00030,smoothstep(.02,.50,t)); sh=exp(-max(d-r,0.)/.0016); return smoothstep(r+px,max(r-px,0.),d)*min(1.,2.*r/px); }
// ---- light ----
// near the surface the sun comes through as a bright net. Red bends a little less than blue, so its lines have coloured edges
float NETK=.62;
vec3 beamRGB(vec3 X,float w){ float d=max(-X.y,0.), l=d/uSunW.y; vec2 q=top2(X,uSunW), e=uSunW.xz/uSunW.y*d*.0055; float s=shadeS(q,X.y,.03); vec3 c; if(vD<16.&&d<16.){ float r=caus(q-e,d,w), b=caus(q+e,d,w); c=vec3(r,.5*(r+b),b); } else c=vec3(caus(q,d,w)); c=mix(vec3(1),min(c,2.4),NETK*smoothstep(.02,.9,d));      // right under the surface nothing is in focus yet
  return uSunE*fade(l)*c*s*inside(q,.12)*raftS(q,d); }
vec3 white3(vec3 E,float k){ k*=exp(-vD*.055); return mix(E,vec3(1.10,1.,.86)*dot(E,vec3(.10,.50,.40)),k); }
// out in the air she is wet: a film of water runs back along her and mirrors the light in the roof
vec3 film(vec3 n,vec3 V,float occ){ vec2 q=vec2(vR.x*3.1+uTime*.55,atan(vR.y,abs(vR.z)+.004)*2.6), g=(texture(tN,q).ba-.5)*.62+(texture(tN,q*vec2(2.7,3.1)+.4).ba-.5)*.34; vec3 m=normalize(n+vF*g.x*.5+vUp*g.y), r=reflect(-V,m); float F=.036+.964*pow(1.-max(dot(m,V),0.),5.), l=dot(r,uSunA); return (uSunE*(3.6*smoothstep(.925,.992,l)+.55*smoothstep(.35,.95,l))+uSkyE*1.6*smoothstep(-.1,.7,r.y)+uGlowC*.5*smoothstep(.1,-.6,r.y))*F*occ; }
vec3 light(vec3 X,vec3 n,vec3 V,vec3 al,float ro,float occ,float thin){ float wl=abs(X.x)<A&&abs(X.z)<A?surf(X.xz).x:-99.; if(X.y>=wl){ float w_=dot(al,vec3(.3,.5,.2)), run=texture(tN,vec2(vR.x*1.7+uTime*.42,atan(vR.y,abs(vR.z)+.004)*3.4)).r; al*=mix(1.,.62,smoothstep(.10,.42,w_))*(.91+.18*run); vec3 E=uSunE*max(dot(n,uSunA),0.)*.40+uSkyE*(.55+.65*n.y)*occ+mix(vec3(dot(uGlowC,vec3(.2,.5,.3))),uGlowC,.38)*.72*(1.-n.y)*occ; return al*.86*E/PI+film(n,V,occ); }
  float w1=dot(n,uSunW), wr=w1*.5+.5; NETK=mix(.12,.70,smoothstep(.10,.85,w1)); vec3 b1=beamRGB(X+n*.02,vD*uPxL), b2=beamBack(X,.05), b3=beamSide(X), L2=vec3(-uSunW.x,uSunW.yz);
  vec3 D=b1*SUNK*(max(w1,0.)+max(-w1,0.)*thin*vec3(.42,.26,.20))+b2*max(dot(n,L2),0.)+b3*max(dot(n,uSunS),0.), Q=(ambient(X,n)+uSunE*fade(max(-X.y,0.)*1.5)*.13*wr*wr)*occ;
  float nv=max(dot(n,V),0.); vec3 lamp=uLampE*(nv*.85+.15)*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10)*mix(.4,1.,occ);
  vec3 back=vec3(exp(.070*min(wet(),14.)),1.,1.), E=white3(D+lamp,.72)*back+white3(Q,.45)*back;       // what is lit goes neutral close by; what lies in shade keeps the blue of the water
  float a=ro*ro; vec3 h=normalize(V+uSunW); float nh=max(dot(n,h),0.), G=a/(PI*pow(nh*nh*(a-1.)+1.,2.)), GL_=a/(PI*pow(nv*nv*(a-1.)+1.,2.));
  float sheen=pow(1.-nv,3.)*(.35+.65*max(n.y,0.));                                             // scales stand in rows and catch the light at a grazing angle
  return al*E/PI+((b1*max(w1,0.)*G+lamp*GL_*.5)*.0030*occ+(D*.010+Q*.055)*sheen/PI*1.6)*SPEC; }
// ---- the eye: a dark ball with a wide pupil, that can be rolled back until only the white shows ----
void eye(vec2 e,vec3 n){ float r=length(e), R=1.24; vec3 d=vec3(e,sqrt(max(R*R-r*r,.05)))/R; float a=uRoll*1.50-.05; vec3 ax=vec3(sin(a),.05,cos(a)); ax/=length(ax); float an=acos(clamp(dot(d,ax),-1.,1.)), li=asin(1./R)*.985, pu=li*.66;
  vec3 t1=normalize(cross(vec3(0,1,0),ax)), t2=cross(ax,t1); float ph=atan(dot(d,t2),dot(d,t1)), str=texture(tN,vec2(ph*.6366,an*.35)).g; float px=max(fwidth(an),.004);
  vec3 iris=mix(vec3(.007,.008,.011),vec3(.024,.027,.034),smoothstep(pu,li*.92,an)*(.35+1.0*str)); iris+=vec3(.012,.007,.003)*str; iris*=1.-.80*smoothstep(li*.80,li,an); vec3 al=mix(vec3(.0025,.0028,.0035),iris,smoothstep(pu-px,pu+px,an));
  float ve=smoothstep(.62,.80,texture(tN,vec2(ph*1.3,an*1.7)).r); vec3 scl=mix(vec3(.135,.128,.122),vec3(.125,.072,.066),ve*.5)*mix(.55,1.,smoothstep(li,li+.25,an)); al=mix(al,scl,smoothstep(li-px,li+px,an)); al*=1.-.85*smoothstep(.80,1.02,r);
  vec3 b=normalize(n+(-vF*e.x+vUp*e.y)*.75), V=toEye(); SPEC=.06; vec3 c=light(vX,b,V,al,.25,mix(1.,.45,smoothstep(.6,1.,r)*step(0.,e.y)),0.);
  // the wet front of it gives back a little of the bright water overhead
  vec3 rf=reflect(-V,b); float win=smoothstep(.84,.93,rf.y+.05*(texture(tN,rf.xz*.7+uTime*.02).r-.5)), up=smoothstep(.10,.98,rf.y), f=.024+.60*p5(1.-max(dot(b,V),0.)); vec3 W=skyAt(min(vX.y,0.)); c+=((W*(up*.55+win*2.6)+uDeep)*f+uSunE*fade(max(-vX.y,0.))*(pow(max(dot(rf,uSunW),0.),380.)*.75+pow(max(dot(rf,uSunW),0.),40.)*.02)+uLampE*pow(max(dot(b,V),0.),900.)*.035/(1.+vD*vD*.1))*(1.-smoothstep(.84,1.,r)); put(c,1.); }

float hs(float i){ return fract(sin(i*12.9898)*43758.5453); }
// one nick to every w of the edge, at most h deep
float nick(float t,float w,float h){ float i=floor(t/w), d=hs(i+3.)*h*hs(i+3.), b=d*(.45+.5*hs(i+9.)); return d*pow(max(1.-abs(t-(i+.3+.4*hs(i))*w)/max(b,1e-5),0.),.8); }
void main(){ cut(); float s=.42-vR.x, y=vR.y, az=abs(vR.z), raw=0.;
  if(uGone>0.){ float w=texture(tN,vR.xy*1.9+vR.z*1.3).r*.62+texture(tN,vR.xy*8.+vR.z*5.).g*.38, soft=.17*smoothstep(.0,-.07,y)+.16*exp(-pow((s-.20)/.07,2.))+.12*exp(-pow((s-.06)/.05,2.))-.12*smoothstep(.75,.95,s)-.10*smoothstep(.06,.10,az), k=w-soft+.06-uGone*1.55; if(k<0.||vA.g>.9&&uGone>.06) discard; raw=smoothstep(.075,.0,k); }
  if(uPeel>0.){ float e=s-(s<.56?.85*max(abs(vR.z)-.085,0.):0.)-uPeel*1.08+.04*(texture(tN,vR.xy*3.).r-.5); if(e<0.) discard; if(e<.010) { oC=vec4(vec3(.55,.9,1.)*(uSunE.g*.03+.03)*(1.-e/.010)*3.,1.); oG=vec4(vD-uD0,1,0,0); return; } }
  vec3 n=normalize(vN), V=toEye(); bool cap=vA.g>.9; vec2 ce=(vA.ra*2.-1.)/uEye; if(cap&&length(ce)<1.){ eye(ce,n); return; }
  vec3 Rn=normalize(vRN); W=pow(abs(Rn),vec3(4.)); W/=W.x+W.y+W.z; OFF=vR.z>0.?0.:.47;
  vec2 dsx=vec2(-dFdx(vR.x),dFdx(y)), dsy=vec2(-dFdy(vR.x),dFdy(y)); float px=.7*max(length(dsx),length(dsy)), fine=smoothstep(.0030,.0008,px);      // px: body lengths to a pixel
  // ---- the painted map, and the same a texel over for the slope of scars and creases ----
  vec2 mk=vec2(1.,-.5/.328), uv=vec2(s,(.168-y)/.328*.5+(vR.z>0.?0.:.5)); vec4 k=textureGrad(tK,uv,dsx*mk,dsy*mk); float te=.00045, side=smoothstep(.75,.35,abs(Rn.y)); vec2 km=(vec2(textureGrad(tK,uv+vec2(te,0.),dsx*mk,dsy*mk).b,textureGrad(tK,uv+vec2(0.,te*mk.y),dsx*mk,dsy*mk).b)-k.b)/te*side;
  float mark=(k.b-.5)*2.*side, pale=max(mark,0.)*uWear, crease=max(-mark,0.)*mix(.45,1.,uWear);
  // ---- which part of her this is ----
  bool fin=s>.215; float ed=fin&&!cap?vA.a:1., tr=fin&&!cap?vA.r:0., mouth=cap||fin?0.:vA.g/.85*.014;
  float n1=tri(tN,vR,5.3).r-.5, n2=tri(tN,vR,19.).g-.5, n3=tri(tN,vR,67.).g-.5;
  // the trailing edges of old fins are nicked and frayed: V-shaped nicks, most of them small, a few up to 4 cm deep in a grown one, and a fine fray. How deep the edge is cut depends only
  // on how far out along the fin one is, so that every nick is open to the edge and goes through both sides; the inner margin of the pectoral fin, which runs along the body, is left whole. ed is 1 two hundredths of a body length in from the edge
  if(tr>.3&&ed<.6){ float t=length(vR.yz)+(y<0.?1.7:0.)+(s>.62?3.1:0.)+(az<.02?0.:vR.z>0.?5.3:7.9), c=max(max(nick(t,.030,.0095),nick(t+.7,.0115,.0038)),.0016*smoothstep(.40,.75,texture(tN,vec2(t*19.,.61)).r)); if(az>.02&&s<.56) c*=smoothstep(.115,.150,az); if(ed*.02<uWear*c) discard; }
  // ---- grey above, white below ----
  // the line wanders in long lobes that lie along her, frays here and there, and keeps calm for long stretches between. Whatever depends on the station
  // alone is read from a coarse level of the noise: its fine grain would cut the line into towers
  float d=(k.g-.5)*.05; vec2 q=vec2(s+.35*y,y-.16*s); float rag=mix(.42,1.,smoothstep(.095,.150,s))*mix(.5,1.,smoothstep(.0,.03,s)), f1=texture(tN,q*vec2(9.,23.)+OFF).r-.5, f2=texture(tN,q*vec2(21.,52.)+OFF).g-.5, f3=texture(tN,vec2(s*4.4,y*8.6)+OFF).r-.5, f4=texture(tN,q*vec2(66.,104.)).g-.5;
  float calm=smoothstep(.40,.60,textureLod(tN,vec2(s*1.9+OFF,.37),4.).g*.65+textureLod(tN,vec2(s*4.7+OFF,.71),4.5).r*.35); float mid=smoothstep(0.,.018,az); rag*=mix(.16,1.10,calm)*mid; d+=rag*(.0100*f1+.0052*f2+.0165*f3+.0015*f4)+.018*mid*(textureLod(tN,vec2(s*2.7,.13)+OFF,4.5).r-.5)+.034*exp(-dot(vec2((s-.352)/.015,(y+.046)/.0085),vec2((s-.352)/.015,(y+.046)/.0085)))*step(az,.092)*step(s,.40);      // and the dark blot in the armpit of the fin
  float soft=mix(.0030,mix(.0032,.0014,calm),smoothstep(.080,.125,s)), wh=smoothstep(soft+px,-soft-px,d);
  float pec=smoothstep(.0005,.0060,az-.0845+.50*max(-.022-y,0.))*step(.235,s)*step(s,.43)*step(y,-.024);
  if(pec>0.){ float und=smoothstep(.15,-.25,Rn.y+.30*n1), tip=smoothstep(-.0035-px,.0035+px,az-.197+.30*(s-.33)+.030*f1+.016*f2)+smoothstep(.16+.55*f2,.06+.55*f2,ed)*smoothstep(.10,.16,az)*step(.01,tr); wh=mix(wh,und*(1.-min(tip,1.)),pec); }
  float t0=k.r+.10*n1*side+.17*n2+.10*n3*fine; t0=mix(.5+.24*n1+.20*n2+.10*n3*fine,t0,.35+.65*side);
  vec3 dark=vec3(.074,.077,.075)*(.25+1.50*t0); dark=mix(dark,dark*vec3(1.24,1.06,.80),smoothstep(-.02,.22,n1+.5*n2)*.32); dark*=1.-.22*smoothstep(.010,.075,y)*step(s,.8); vec3 light_=vec3(.66,.655,.62)*(.70+.60*t0); light_=mix(light_,light_*vec3(1.,.90,.84),smoothstep(.10,.28,n1)*.30); light_*=1.-.13*smoothstep(-.10,.25,n1+.5*n2)-.04*smoothstep(.10,.30,n2)*fine;
  vec3 al=mix(dark,light_,wh); float occ=mix(.30,1.,smoothstep(.08,.9,vA.b)), ro=.52; if(cap) occ=1.;
  // ---- specks, scars and creases ----
  { vec3 p=vR+vec3(n3,n2,-n3)*.0016; float sp=max(balls(p,.0125,.03,.10,px),.8*balls(mat3(.8,.6,0.,-.6,.8,0.,0.,0.,1.)*p+.21,.0085,.03,.085,px)); al*=1.-.42*sp*smoothstep(-.16,.10,n1+.5*n2)*(1.-.6*wh); }
  al=mix(al,mix(vec3(.34,.33,.31),vec3(.74,.71,.67),wh),min(pale*.85,.80)); al*=1.-.62*min(crease*1.2,1.); vec3 g=vec3(-km.x,km.y,0.)*.00030*mix(.3,1.,uWear);
  // ---- pores of the electric sense: over the snout, thickest below and beside the nostril, thinning toward the eye and the jaw ----
  float pm=smoothstep(.088,.066,s)*(1.-.75*smoothstep(.004,.020,y))*smoothstep(-.42,-.12,n1+.6*texture(tN,vR.xy*9.+OFF).r-.30)+.55*smoothstep(.060,.075,s)*smoothstep(.150,.110,s)*smoothstep(-.030,-.036,y)*step(.05,n1+.12);
  if(pm>.01&&!cap&&mouth<.0008){ float po=max(balls(vR,.0027,.14,.25,px),balls(mat3(.8,0.,.6,0.,1.,0.,-.6,0.,.8)*vR+.37,.0031,.12,.23,px))*pm*smoothstep(.0011,.0003,px); al*=1.-.80*po; }
  // ---- gills, nostril, the rim of the eye ----
  float sl,sh,op=gills(s,y,px,sl,sh); if(sh>0.&&az<.10){ float ga=abs(vX.x)<A&&abs(vX.z)<A?1.-.62*smoothstep(-.05,.15,vX.y-surf(vX.xz).x):.38; occ*=1.-.80*sh*ga; al*=1.-.30*sh; al=mix(al,mix(vec3(.010,.009,.009),vec3(.040,.013,.012),smoothstep(.45,1.,uGill)),op*ga); g.x-=sl*(.4+.6*ga); }      // out of the water the flaps lie shut
  if(s<.045&&s>.024&&y<0.){ float ns,no=nostril(vec2(s,y),px,ns); al*=1.-.45*ns*ns; al=mix(al,vec3(.010,.010,.011),no); occ*=1.-.55*ns; }
  { vec2 e=cap?ce:vec2((s-.050)/.0079,(y-.010)/.0078)/uEye; float r=length(e); al*=1.-.80*smoothstep(1.24,1.02,r)*(vA.g<.9&&!cap?0.:1.); occ*=1.-.35*smoothstep(1.9,1.0,r); if(uGone>0.) al=mix(al,vec3(.05,.012,.010),smoothstep(1.1,.8,r)); }
  // ---- lips, gums, and the hollow behind them, which runs from pale palate to dark throat ----
  if(mouth>.0004){ float lip=smoothstep(.0010,.0021,mouth+.0006*n2), dp=smoothstep(.0040,.0110,mouth), far=smoothstep(.088,.128,s); vec3 gum=mix(vec3(.60,.41,.375),vec3(.52,.31,.28),smoothstep(-.20,.30,n1+.35*n2))*(.78+.44*texture(tN,vec2(s*48.+n1,vR.z*48.)).r), th=mix(vec3(.50,.36,.33),vec3(.085,.026,.024),far)*(.80+.5*texture(tN,vec2(s*62.+n1*.5,vR.z*6.)).r*(1.-far)); al=mix(al*(1.-.22*smoothstep(.0002,.0011,mouth)),mix(gum,th,dp),lip); ro=mix(ro,.30,lip); SUNK=mix(1.,.28,lip); occ=mix(occ,mix(mix(.07,1.,smoothstep(.05,.9,vA.b)),mix(.66,.20,far),uOpen),lip); }
  // ---- fins: darker, thinner and a little see-through toward the edge ----
  al*=1.-.42*(1.-wh)*smoothstep(.30,.02,ed)*step(.24,s); float see=(1.-smoothstep(.10,.62,ed))*step(.24,s);
  // ---- the grain of the skin: scales too small to see one by one until the lens nearly touches her ----
  float gs=uTL*9., gf=smoothstep(.0016,.0002,px*uTL*.25)*(1.-step(.0012,mouth)); vec3 gr=triS(tG,vR,gs); g+=gr*.17*gf; al*=1.+.16*gf*(tri(tG,vR,gs).g-.62);
  g+=triS(tN,vR,33.)*.045*fine+triS(tN,vR,9.)*.035;                                               // and the skin itself is never quite flat
  vec3 Rr=normalize(cross(vF,vUp)), gw=vF*g.x+vUp*g.y+Rr*g.z; gw-=n*dot(gw,n); n=normalize(n-gw);
  if(uGone>0.){ float l=dot(al,vec3(.3,.6,.1)); al=mix(al,vec3(l)*vec3(.92,1.,.90)*.8+vec3(.030,.036,.028),min(1.,uGone*1.6+.35)); al=mix(al,mix(vec3(.36,.075,.060),vec3(.55,.40,.33),smoothstep(.15,.6,uGone)),raw*.85); ro=.7; }
  vec3 c=light(vX,n,V,al,ro,occ,see);
  // At night the water she shears lights her up: a sheen drawn out along the flow, strongest where her nose and the edges of her fins part it, and
  // single plankton that flash once as they are swept past
  if(uNight>0.){ vec3 p=vec3(vR.x+uTime*uSpd/uTL*.8,y,vR.z), q=vec3(p.x*.13,p.yz); float rim=pow(1.-max(dot(normalize(vN),V),0.),1.7), first=smoothstep(.16,.0,s)+.8*smoothstep(.86,1.,s), fl=tri(tN,q,8.).g*.55+tri(tN,q+.4,21.).b*.45, st=smoothstep(.46,.78,fl); st*=st;
    float sp=spark(p,.0125,px)+spark(mat3(.8,.6,0.,-.6,.8,0.,0.,0.,1.)*p+.27,.0082,px)*.7; float cutw=max(first*first,fin?smoothstep(.22,.02,ed)*smoothstep(.215,.30,s):0.); c+=vec3(.03,.34,1.)*uNight*smoothstep(.35,2.6,uSpd)*(.004+.05*cutw+(.012+.24*cutw)*st*(.35+rim)+.50*rim*rim*cutw+(.35+2.6*cutw)*sp)*smoothstep(-.2,.05,surf(vX.xz).x-vX.y); }
  put(c,1.); }`;
