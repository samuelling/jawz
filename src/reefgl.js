// Shader text for the little reef: the rock and what grows, walks and swims on it.
import { HEAD, WATER, PLACE, CUT, LIT } from './glsl.js';
// light on something rough under water, with shade that was worked out beforehand: sky is how much of the bright water above it sees, sun whether the sun reaches it.
// glow is colour given back by pigments that turn blue light into red and green, as in strawberry anemones and many corals, which is why they stay bright at depth
export const LITR = `
vec3 litR(vec3 X,vec3 n,vec3 V,vec3 al,float ro,float sky,float sun,vec3 glow){ if(X.y>surf(clamp(X.xz,-A,A)).x) return lit(X,n,V,al,ro,sky,0.); vec3 b1=beamDown(X+n*.02,vD*uPxL+.01,.05)*sun, L2=vec3(-uSunW.x,uSunW.yz); float w1=max(dot(n,uSunW),0.), wr=dot(n,uSunW)*.5+.5; vec3 amb=ambient(X,n)*sky+uSunE*fade(max(-X.y,0.)*1.5)*.13*wr*wr*sky, E=b1*w1+beamBack(X,.08)*max(dot(n,L2),0.)*sky+beamSide(X)*max(dot(n,uSunS),0.)*sky*.7+amb;
  vec3 lamp=uLampE*max(dot(n,V)*.85+.15,0.)*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10)*mix(.5,1.,sky); E=near3(E+lamp); float a=ro*ro; vec3 h=normalize(V+uSunW); float nh=max(dot(n,h),0.), D=a/(PI*pow(nh*nh*(a-1.)+1.,2.)); return al*E/PI+b1*w1*D*.0026*sky+glow*(dot(b1*w1+amb,vec3(0.,.35,.65))*.24+lamp.b*.06); }
`;
// a leaf thin enough to glow when the light is behind it: both faces take what falls on either, and what comes through is warmer
export const LITT = `
vec3 litT(vec3 X,vec3 n,vec3 V,vec3 al,float sky,float sun){ vec3 b1=beamDown(X,vD*uPxL+.01,.05)*sun; float c=dot(n,uSunW)*(dot(n,V)<0.?-1.:1.), f=abs(c); vec3 amb=(ambient(X,vec3(0,1,0))*.60+ambient(X,vec3(0,-1,0))*.40)*sky+uSunE*fade(max(-X.y,0.)*1.5)*.055*sky; vec3 lamp=uLampE*(.35+.65*abs(dot(n,V)))*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10)*mix(.5,1.,sky);
  vec3 h=normalize(V+uSunW), th=mix(vec3(1.55,1.15,.42),vec3(1.),smoothstep(-.30,.30,c)); float nh=abs(dot(n,h)), D=.10/(PI*pow(nh*nh*(.10-1.)+1.,2.)); return al*(near3(b1*f*.85+amb)*th+near3(lamp))/PI+b1*f*D*.0030*sky*smoothstep(-.15,.25,c); }
`;
// a tile of reef skin, made once: R bare rock with cracks, G knobbly crust, B close-set polyps, A patches with lobed edges
export const SKIN_F = HEAD + `in vec2 vUV; out vec4 o;
vec2 h2(vec2 p,float n){ p=mod(p,n); p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
float gn(vec2 p,float n){ vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.); float a=dot(h2(i,n)*2.-1.,f), b=dot(h2(i+vec2(1,0),n)*2.-1.,f-vec2(1,0)), c=dot(h2(i+vec2(0,1),n)*2.-1.,f-vec2(0,1)), d=dot(h2(i+1.,n)*2.-1.,f-1.); return mix(mix(a,b,u.x),mix(c,d,u.x),u.y); }
float fb(vec2 u,float n,int k){ float s=0.,a=.5; for(int i=0;i<k;i++){ s+=a*gn(u*n,n); n*=2.; a*=.52; } return s; }
vec3 wo(vec2 u,float n,float j){ vec2 p=u*n, i=floor(p), f=p-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), q=h2(i+g,n); float d=length(g+.5+(q-.5)*j-f); if(d<a){ b=a; a=d; id=q.x; } else if(d<b) b=d; } return vec3(a,b,id); }
void main(){ vec2 u=vUV; vec2 w=u+.020*vec2(fb(u,6.,3),fb(u+.37,6.,3)); vec3 c1=wo(w,7.,.95), c2=wo(u+.013*vec2(fb(u,16.,2),fb(u+.6,16.,2)),23.,.95); float cr=smoothstep(.0,.11,c1.y-c1.x), cr2=smoothstep(.0,.14,c2.y-c2.x); float bil=1.-abs(fb(u,5.,6))*2.6; float rock=clamp(.22+.60*bil*bil+.75*fb(u+.2,14.,5),0.,1.)*mix(.42,1.,cr)*mix(.90,1.,cr2);
  vec3 k1=wo(u+.008*vec2(fb(u,20.,2),fb(u+.4,20.,2)),34.,.9), k2=wo(u+.5,72.,.9); float knob=sqrt(max(0.,1.-k1.x*k1.x*1.9))*.62+sqrt(max(0.,1.-k2.x*k2.x*1.9))*.26+.45*fb(u,48.,3); vec3 p1=wo(u+.25+.004*vec2(fb(u,30.,2),fb(u+.4,30.,2)),58.,.75); float r=p1.x*1.75, ring=sqrt(max(0.,1.-r*r))*(1.-.30*smoothstep(.30,.0,r));
  float lob=fb(u,3.,5)+.38*(.5-wo(u+.02*fb(u,9.,3),13.,.95).x)*.55; o=vec4(rock,clamp(knob,0.,1.),ring,clamp(.5+lob*1.05,0.,1.)); }`;
export const ROCK_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + `out vec3 vN; out vec4 vA; void main(){ vN=aNor; vA=aAttr; gl_Position=place(within(aPos)); }`;
export const ROCK_F = HEAD + WATER + CUT + LIT + LITR + `in vec3 vN; in vec4 vA; uniform sampler2D tG; uniform float uLush; uniform vec4 uWho[6];
vec4 tex3(sampler2D t,vec3 p,vec3 w,float k){ vec3 dx=dFdx(p)*k, dy=dFdy(p)*k; p*=k; return textureGrad(t,p.zy+.31,dx.zy,dy.zy)*w.x+textureGrad(t,p.xz,dx.xz,dy.xz)*w.y+textureGrad(t,p.xy+.77,dx.xy,dy.xy)*w.z; }
void main(){ cut(); vec3 n0=normalize(vN), V=toEye(), p=vX, w=pow(abs(n0),vec3(5.)); w/=w.x+w.y+w.z; float px=vD*uPxL; vec4 a=tex3(tN,p,w,.041), b=tex3(tN,p,w,.17), A1=tex3(tG,p,w,.115), B1=tex3(tG,p,w,.43);
  float open=vA.r, crack=vA.b, up=n0.y, D=-p.y, deep=smoothstep(17.,46.,D), sand=smoothstep(.36,.60,vA.a+.34*(b.r-.5)+.10*(A1.r-.5)), old=1.-sand;
  // who has the ground: brown and red turf where it is bright, pink crust between, sheets of tiny polyps and sponges on the steep and shaded sides, bare dark rock in the cracks
  vec4 C1=tex3(tG,p,w,1.31); float steep=smoothstep(.80,.25,up), m0=a.r*.40+A1.a*.40+b.r*.20;
  float turf=smoothstep(.40,.54,m0+.10*up-.05*steep)*smoothstep(.30,.65,open)*(.45+.55*uLush)*(1.-deep)*old, red=smoothstep(.52,.62,a.g*.45+A1.a*.30+b.g*.25);
  float s1=a.b*.30+B1.a*.40+b.g*.30, mt=smoothstep(.520-.070*steep-.03*uLush,.550-.070*steep-.03*uLush,s1)*smoothstep(.05,.3,crack)*old*(1.-turf*.75)*(1.-deep*.5);
  vec3 cq=floor(p*1.15+(b.rgb-.5)*2.4); float hue=fract(sin(dot(cq,vec3(12.9898,78.233,37.719)))*43758.5453);
  float fuzz=C1.r*.55+C1.g*.45, hh=mix(A1.r*.95+B1.r*.30,A1.r*.75+B1.g*.40,.6); hh=mix(hh,A1.r*.55+B1.b*.62+.25,mt); hh=mix(hh,hh*.55+fuzz*.55+.15,turf); hh=mix(hh,.30*b.g+.10*B1.r+.05*C1.r,sand);
  vec3 dx=dFdx(vX), dy=dFdy(vX), r1=cross(dy,n0), r2=cross(n0,dx); float det=dot(dx,r1), hs=hh*.050; vec3 gr=sign(det)*(dFdx(hs)*r1+dFdy(hs)*r2); vec3 n=normalize(abs(det)*n0-gr); n=normalize(mix(n0,n,exp(-px*12.)*.90+.08));
  float cav=smoothstep(.08,.60,hh);
  vec3 rock=mix(vec3(.022,.020,.019),vec3(.090,.080,.070),A1.r*.7+.3*b.r)*(.65+.55*B1.r), pk=mix(vec3(.120,.034,.062),vec3(.340,.150,.205),clamp(A1.r*.40+B1.g*.45+(b.r-.5)*.8,0.,1.)); vec3 al=mix(rock,pk,smoothstep(.10,.55,open)*(.35+.65*smoothstep(.30,.50,A1.r))*(1.-deep*.7)*.92);
  vec3 br=mix(mix(vec3(.030,.020,.006),vec3(.150,.098,.026),fuzz),mix(vec3(.050,.007,.012),vec3(.200,.040,.055),fuzz),red); br=mix(br,vec3(.105,.120,.030)*(.4+fuzz),smoothstep(.62,.72,b.r)*.6); al=mix(al,br,turf*.92);
  vec3 sp=hue<.40?mix(vec3(.170,.010,.026),vec3(.560,.060,.120),B1.b):hue<.58?mix(vec3(.200,.040,.006),vec3(.620,.180,.022),B1.b):hue<.72?mix(vec3(.150,.030,.090),vec3(.520,.190,.360),B1.b):hue<.84?mix(vec3(.170,.100,.010),vec3(.520,.360,.055),B1.b):mix(vec3(.110,.090,.120),vec3(.420,.380,.440),B1.b); sp=mix(sp,vec3(.72,.66,.68),smoothstep(.66,.80,C1.g*.7+b.g*.3)*step(hue,.72)*exp(-px*26.)*.7); al=mix(al,sp,mt*.96);
  vec3 sd=mix(vec3(.190,.158,.112),vec3(.285,.250,.195),b.r)*(.78+.34*b.g); sd=mix(sd,mix(vec3(.42,.38,.35),vec3(.22,.08,.10),step(.55,fract(b.r*9.))),smoothstep(.66,.78,C1.g*.6+b.g*.4)*.65); al=mix(al,sd,sand); al=mix(al,al*.5+vec3(.040,.038,.032),deep*.65*smoothstep(.1,.8,up)); al*=mix(mix(.38,1.08,cav),1.,sand*.7);
  // whoever walks here keeps the light off it: the sun behind the body, and a little of the sky all round
  float sky=mix(.07,1.,open)*mix(.40,1.,crack), sun=vA.g; for(int i=0;i<6;i++){ vec4 w=uWho[i]; if(w.w<=0.) continue; vec3 d=w.xyz-vX; float r=w.w, t=dot(d,uSunW), o=length(d-t*uSunW)/r; if(dot(d,d)>r*r*9.) continue; sky*=1.-.60*exp(-dot(d,d)/(r*r*.34)); sun*=1.-.85*smoothstep(.62,.26,o)*step(0.,t)*exp(-t/r*.25); }
  vec3 cr=litR(vX,n,V,al,.75,sky,sun,sp*mt*(hue<.72?.42:.10)*(.3+.7*B1.b)); put(cr,1.); }`;

// everything that grows on the rock or walks over it. Each stands on the surface: aInst place and size, aInst2 which way is out and how it is turned, aInst3 its colour and a number of its own, aInst4 shade, sun, and two for moving
export const LIFE_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr; layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2; layout(location=5) in vec4 aInst3; layout(location=6) in vec4 aInst4;` + WATER + PLACE + `uniform int uWhat; uniform vec3 uFlow; uniform vec4 uWho[6]; out vec3 vN; out vec4 vA; out vec4 vT; out vec2 vS; out vec3 vL;
void main(){ vec3 q=aPos, n=aNor; float g=aAttr.g, ph=aInst3.w*6.2832, k=0.; int m=int(aAttr.r*16.);
  if(uWhat==3){ k=floor(aAttr.a*12.); float w=aInst4.z*6.2832+k*2.4, go=aInst4.w; if(g>.055){ float s=q.x>0.?1.:-1.; q.x+=(.13*cos(w)*go)*g; q.y+=max(0.,sin(w))*.16*g*go; q.z+=.03*sin(w*.5+k)*g*go; } else if(m>=10&&aAttr.a>.01&&(k==4.||k==9.)){ float e=.5+.5*sin(uTime*3.1+k*1.7+ph); q.y+=mix(.02*sin(uTime*.7+ph+k),.09*e,step(1.5,go)); q.z-=step(1.5,go)*.05*e; } q.y+=.012*sin(uTime*1.1+ph); }
  else if(uWhat==1){ if(g>0.) q+=vec3(sin(uTime*1.1+aAttr.a*40.+ph),0.,cos(uTime*.9+aAttr.a*31.+ph))*.035*g; }
  else if(uWhat==2){ float an=atan(q.z,q.x); q.y+=.035*g*(sin(uTime*.5+an*2.+ph)+.6)*max(0.,g-.2); q.xz*=1.+.03*sin(uTime*.8+an*5.+ph)*g; }
  vec3 u=normalize(aInst2.xyz), a=normalize(cross(u,abs(u.z)<.9?vec3(0,0,1):vec3(1,0,0))), b=cross(a,u); float c=cos(aInst2.w), s=sin(aInst2.w); vec3 f=a*c+b*s, r=cross(f,u); vec3 X=aInst.xyz+(f*q.x+u*q.y+r*q.z)*aInst.w; vN=normalize(f*n.x+u*n.y+r*n.z);
  if(uWhat==0&&g>0.){ float fx=m==3?.55:m==4?.34:m==6?.95:.30; vec3 w=uFlow*1.3+.075*vec3(sin(uTime*1.15+aInst.x*.8+aInst.z*.6+g),.25*sin(uTime*1.7+ph),cos(uTime*.95+aInst.z*.9+g)); if(m<=1) w+=.05*vec3(sin(uTime*2.1+aAttr.a*30.+q.x*20.),0.,cos(uTime*1.8+aAttr.a*20.+q.z*20.)); X+=(w-u*dot(w,u)*.7)*fx*g*g*aInst.w; for(int i=0;i<6;i++){ vec3 d=X-uWho[i].xyz; float l=length(d), R=uWho[i].w; if(l<R) X+=(d-u*dot(d,u)*.6)/max(l,.02)*(R-l)*min(1.,g*1.6); } }      // whoever walks through it pushes it aside
  vA=aAttr; vT=aInst3; vS=aInst4.xy; vL=aPos*aInst.w+aInst3.w*7.; gl_Position=place(within(X)); if(aInst.w<=0.) gl_Position=vec4(2,2,2,1); }`;
export const LIFE_F = HEAD + WATER + CUT + LIT + LITR + LITT + `in vec3 vN; in vec4 vA; in vec4 vT; in vec2 vS; in vec3 vL; uniform int uWhat; uniform sampler2D tG;
void main(){ cut(); cutTop(); int m=int(vA.r*16.); vec3 n=normalize(vN), V=toEye(), t=vT.rgb; bool thin=m==6; if(dot(n,V)<0.&&(thin||m==4)) n=-n; float o=vA.b, a=vA.a, px=vD*uPxL; vec3 w=abs(n); vec2 uv=w.y>w.x&&w.y>w.z?vL.xz:w.x>w.z?vL.zy:vL.xy; float n1=nz(uv,2.3,px).r, n2=nz(uv,9.,px).g, seed=vT.w; vec3 al=t, gl=vec3(0); float ro=.55, thru=0.; bool leaf=false;
  if(m==0){ al=t*(.55+.55*o)*(.85+.3*n1); gl=t*.38; ro=.35; }
  else if(m==1){ al=mix(t,vec3(.96,.90,.92),.82); gl=t*.20+vec3(.05); ro=.3; }
  else if(m==2){ al=mix(t*(.60+.6*n2),mix(t,vec3(.95,.86,.93),.72),smoothstep(.30,1.,a)); gl=t*.10; }
  else if(m==3){ float p=smoothstep(.52,.68,nz(uv,16.,px).g*exp(-px*9.)+.28*(1.-exp(-px*9.))); al=mix(t*(.6+.6*n1),mix(t*1.5,vec3(.93,.84,.60),.55),p*.75); gl=t*.12*p; ro=.8; }
  else if(m==4){ al=mix(t*.72,min(t*1.15,vec3(.95)),smoothstep(.0,.9,a))*(.8+.3*n1); thru=.35; ro=.4; }
  else if(m==5){ float p=nz(uv,5.,px).g; al=t*(.45+.95*p*n1+.25*o)*mix(.35,1.,o); ro=.85; gl=t*.05; }
  else if(m==6){ leaf=true; float own=fract(vA.r*15.9375), e=abs(a*2.-1.), rib=nz(vec2(a*1.6+own*7.,vA.g*.22+seed),1.,px*2.).g; al=t*(.42+.42*n1+.34*rib)*(.68+.62*fract(seed*7.+own*5.))*mix(.45,1.25,vA.g)*mix(.86,1.16,smoothstep(.15,.95,e)); }
  else if(m==7){ al=t*.35*(.6+.8*n2); }
  else if(m==8){ al=mix(t*.55,t*1.25+.03,smoothstep(.1,1.,vA.g)); ro=.35; }
  else if(m==9){ float s=smoothstep(.40,.62,n1*.6+nz(uv,1.1,px).r*.4+.10*sin(a*9.)); al=mix(t,t*vec3(.45,.35,.38)+vec3(.10,.02,.0),s*.65)*(.75+.5*n2); gl=t*.05; ro=.6; }
  else if(m==10){ float s=smoothstep(.45,.65,n1); al=mix(t,t*.42,s*.7)*(.7+.6*n2)*mix(.6,1.,o); ro=.32; }
  else if(m==11){ al=vec3(.018,.016,.016); ro=.2; }
  else if(m==12){ al=vec3(.74,.70,.60)*(.75+.4*n1); }
  vec3 c=leaf?litT(vX,normalize(vN),V,al,vS.x*mix(.35,1.,o),vS.y):litR(vX,n,V,al,ro,vS.x*mix(.35,1.,o),vS.y,gl); if(thru>0.) c+=al*near3(beamDown(vX,.05,-1.)*vS.y*max(-dot(n,uSunW),0.)+skyAt(vX.y)*.35*vS.x)*thru/PI*vec3(1.35,1.1,.5); put(c,1.); }`;
// reef fish. aInst place and length, aInst2 which way it points and its roll, aInst3 which sort (0 orange, 1 slate blue, 2 slim and tawny) and a number of its own, aInst4 how hard it is swimming and where in its beat
export const RFISH_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr; layout(location=3) in vec4 aInst; layout(location=4) in vec4 aInst2; layout(location=5) in vec4 aInst3; layout(location=6) in vec4 aInst4;` + WATER + PLACE + `out vec3 vN; out vec3 vL; out vec3 vK; out float vG; void main(){ vec3 f=normalize(aInst2.xyz), r=normalize(cross(f,vec3(0,1,0))+vec3(1e-4,0,0)), u=cross(r,f); float b=aInst2.w; r=r*cos(b)+u*sin(b); u=cross(r,f); float L=aInst.w, s=.5-aPos.x; vec3 p=aPos; if(aInst3.x>1.5) p.y*=.46; else if(aInst3.x>.5) p.y*=.90; p.z+=sin(s*5.2-aInst4.y)*(.006+.075*s*s)*(.25+.9*aInst4.x); if(aAttr.g>.5&&abs(aPos.z)>.03) p.y+=.035*sin(aInst4.y*.7+aPos.z*20.); vN=normalize(f*aNor.x+u*aNor.y+r*aNor.z); vL=aPos; vK=vec3(aInst3.xy,aInst4.z); vG=aAttr.g; gl_Position=place(aInst.xyz+(f*p.x+u*p.y+r*p.z)*L); }`;
export const RFISH_F = HEAD + WATER + CUT + LIT + LITR + `in vec3 vN; in vec3 vL; in vec3 vK; in float vG; void main(){ cut(); cutTop(); vec3 n=normalize(vN), V=toEye(); if(vG>.5&&dot(n,V)<0.) n=-n; float sc=texture(tN,vL.xy*vec2(6.,7.)).g, ray=.5+.5*sin(atan(vL.y,vL.x+.1)*70.), fin=vG; vec3 al, gl=vec3(0); int k=int(vK.x+.5);
  if(k==0){ al=mix(vec3(.90,.150,.006),vec3(1.,.235,.014),smoothstep(-.1,.18,vL.y))*(.85+.25*sc); gl=vec3(.42,.050,.0); if(vK.y>.62){ float d=length(fract(vL.xy*vec2(9.,9.)+vK.y*5.)-.5); al=mix(al,vec3(.03,.22,.95),smoothstep(.24,.12,d)*step(.05,vL.x+vL.y)*(1.-fin*.4)); } }
  else if(k==1){ al=mix(vec3(.26,.32,.38),vec3(.050,.070,.105),smoothstep(-.10,.12,vL.y))*(.75+.5*sc); al=mix(al,vec3(.01),smoothstep(.62,.80,sc)*step(vL.x,-.02)*.7); }
  else { al=mix(vec3(.72,.55,.26),vec3(.60,.27,.06),smoothstep(-.08,.10,vL.y))*(.85+.3*sc); al=mix(al,vec3(.02),smoothstep(.06,.03,length((vL.xy-vec2(-.335,0.))*vec2(.8,1.)))); }
  if(fin>.5) al*=.75+.35*ray; float e=length(vL.xy-vec2(.375,k==2?.050:.045)); if(e<.034&&fin<.5) al=e<.020?vec3(.006):vec3(.55,.45,.20); vec3 r=reflect(-V,n); vec3 c=litR(vX,n,V,al,.38,vK.z,1.,gl*(e<.034?0.:1.)); if(k>0) c+=beamDown(vX,.05,-1.)*pow(max(dot(r,uSunW),0.),12.)*.10*(1.-fin); if(fin>.5) c+=al*near3(skyAt(vX.y)*.4)*.3; put(c,1.); }`;
export const FOREST_F = HEAD + WATER + CUT + LIT + LITR + `uniform bool uStem; in vec3 vN; in vec3 vL; void main(){ cut(); cutTop(); vec3 n=normalize(vN), V=toEye(); if(dot(n,V)<0.) n=-n; float g=texture(tN,vec2(vL.x*.9+vL.z,vL.y*2.6)).r, h=texture(tN,vec2(vL.x*.35+vL.z*.7,vL.y*9.)).g, age=fract(vL.z*3.17); vec3 al=uStem?vec3(.16,.11,.030):mix(vec3(.13,.070,.016),vec3(.42,.205,.045),.30*g+.55*age)*(.7+.5*h); if(!uStem&&vL.x<.085) al=vec3(.50,.33,.07);      // the float at the foot of each blade
  float px=vD*uPxL; vec3 c=litR(vX,n,V,al,.32,.85,1.,vec3(0.)); float th=max(-dot(n,uSunW),0.)*.75+.10; if(!uStem) c+=vec3(.60,.32,.060)*near3(beamDown(vX,.05,-1.)*th+skyAt(vX.y)*.30)*.36/PI*(.6+.6*h); put(c,1.); }`;
