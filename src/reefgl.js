// Shader text for the little reef: the rock and what grows, walks and swims on it.
import { HEAD, WATER, PLACE, CUT, LIT } from './glsl.js';
// light on something rough under water, with shade that was worked out beforehand: sky is how much of the bright water above it sees, sun whether the sun reaches it.
// glow is colour given back by pigments that turn blue light into red and green, as in strawberry anemones and many corals, which is why they stay bright at depth
export const LITR = `
// a diver's lamp and a camera set for blue water: colours come back close by, and go again within a dozen metres
vec3 near3(vec3 E){ float k=.62*exp(-vD*.085); return mix(E,vec3(1.10,1.,.86)*dot(E,vec3(.10,.50,.40)),k)*vec3(exp(.17*min(vD,7.)),1.,1.); }
vec3 litR(vec3 X,vec3 n,vec3 V,vec3 al,float ro,float sky,float sun,vec3 glow){ if(X.y>surf(clamp(X.xz,-A,A)).x) return lit(X,n,V,al,ro,sky,0.); vec3 b1=beamDown(X+n*.02,vD*uPxL+.01,.05)*sun, L2=vec3(-uSunW.x,uSunW.yz); float w1=max(dot(n,uSunW),0.), wr=dot(n,uSunW)*.5+.5; vec3 amb=ambient(X,n)*sky+uSunE*fade(max(-X.y,0.)*1.5)*.13*wr*wr*sky, E=b1*w1+beamBack(X,.08)*max(dot(n,L2),0.)*sky+beamSide(X)*max(dot(n,uSunS),0.)*sky*.7+amb;
  vec3 lamp=uLampE*max(dot(n,V)*.85+.15,0.)*exp(-(uAbs+uSca*.3)*vD)/(1.+vD*vD*.10)*mix(.5,1.,sky); E=near3(E+lamp); float a=ro*ro; vec3 h=normalize(V+uSunW); float nh=max(dot(n,h),0.), D=a/(PI*pow(nh*nh*(a-1.)+1.,2.)); return al*E/PI+b1*w1*D*.0026*sky+glow*(dot(b1*w1+amb,vec3(0.,.35,.65))*.30+lamp.b*.12); }
`;
// a tile of reef skin, made once: R bare rock with cracks, G knobbly crust, B close-set polyps, A patches with lobed edges
export const SKIN_F = HEAD + `in vec2 vUV; out vec4 o;
vec2 h2(vec2 p,float n){ p=mod(p,n); p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
float gn(vec2 p,float n){ vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.); float a=dot(h2(i,n)*2.-1.,f), b=dot(h2(i+vec2(1,0),n)*2.-1.,f-vec2(1,0)), c=dot(h2(i+vec2(0,1),n)*2.-1.,f-vec2(0,1)), d=dot(h2(i+1.,n)*2.-1.,f-1.); return mix(mix(a,b,u.x),mix(c,d,u.x),u.y); }
float fb(vec2 u,float n,int k){ float s=0.,a=.5; for(int i=0;i<k;i++){ s+=a*gn(u*n,n); n*=2.; a*=.52; } return s; }
vec3 wo(vec2 u,float n,float j){ vec2 p=u*n, i=floor(p), f=p-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), q=h2(i+g,n); float d=length(g+.5+(q-.5)*j-f); if(d<a){ b=a; a=d; id=q.x; } else if(d<b) b=d; } return vec3(a,b,id); }
void main(){ vec2 u=vUV; vec2 w=u+.020*vec2(fb(u,6.,3),fb(u+.37,6.,3)); vec3 c1=wo(w,7.,.95), c2=wo(u+.013*vec2(fb(u,16.,2),fb(u+.6,16.,2)),23.,.95); float cr=smoothstep(.0,.11,c1.y-c1.x), cr2=smoothstep(.0,.14,c2.y-c2.x); float bil=1.-abs(fb(u,5.,6))*2.6; float rock=clamp(.16+.62*bil*bil+.55*fb(u+.2,18.,4),0.,1.)*mix(.30,1.,cr)*mix(.72,1.,cr2);
  vec3 k1=wo(u+.008*vec2(fb(u,20.,2),fb(u+.4,20.,2)),34.,.9), k2=wo(u+.5,72.,.9); float knob=sqrt(max(0.,1.-k1.x*k1.x*1.9))*.62+sqrt(max(0.,1.-k2.x*k2.x*1.9))*.26+.45*fb(u,48.,3); float ring=0.; vec3 p1=wo(u+.25,58.,.55); float r=p1.x*2.05; ring=smoothstep(1.,.62,r)*(1.-.75*smoothstep(.34,.12,r))*(.82+.18*sin(24.*atan(fract(u.y*58.)-.5,fract(u.x*58.)-.5)));
  float lob=fb(u,3.,5)+.38*(.5-wo(u+.02*fb(u,9.,3),13.,.95).x)*.55; o=vec4(rock,clamp(knob,0.,1.),ring,clamp(.5+lob*1.05,0.,1.)); }`;
export const ROCK_V = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAttr;` + WATER + PLACE + `out vec3 vN; out vec4 vA; void main(){ vN=aNor; vA=aAttr; gl_Position=place(within(aPos)); }`;
export const ROCK_F = HEAD + WATER + CUT + LIT + LITR + `in vec3 vN; in vec4 vA; uniform sampler2D tG; uniform float uLush;
vec4 tex3(sampler2D t,vec3 p,vec3 w,float k){ vec3 dx=dFdx(p)*k, dy=dFdy(p)*k; p*=k; return textureGrad(t,p.zy+.31,dx.zy,dy.zy)*w.x+textureGrad(t,p.xz,dx.xz,dy.xz)*w.y+textureGrad(t,p.xy+.77,dx.xy,dy.xy)*w.z; }
void main(){ cut(); vec3 n0=normalize(vN), V=toEye(), p=vX, w=pow(abs(n0),vec3(5.)); w/=w.x+w.y+w.z; float px=vD*uPxL; vec4 a=tex3(tN,p,w,.041), b=tex3(tN,p,w,.17), A1=tex3(tG,p,w,.115), B1=tex3(tG,p,w,.43);
  float open=vA.r, crack=vA.b, up=n0.y, D=-p.y, deep=smoothstep(17.,46.,D), sand=smoothstep(.36,.60,vA.a+.34*(b.r-.5)+.10*(A1.r-.5)), old=1.-sand;
  // who has the ground: bare rock, pink crust, brown turf, or in the shade sponges and sheets of tiny polyps
  float crust=smoothstep(.42,.56,a.r*.45+A1.a*.55+.10*up*open)*smoothstep(.08,.40,open)*(1.-deep*.75)*old, turf=smoothstep(.50,.62,b.r*.40+A1.a*.35+a.g*.25+.16*up-.06)*smoothstep(.35,.75,open)*(.30+.70*uLush)*(1.-deep)*old, dim=smoothstep(.85,.40,open)*smoothstep(.72,.15,up);
  float s1=a.b*.35+B1.a*.35+b.r*.30, mt=smoothstep(.555-.075*dim-.02*uLush,.585-.075*dim-.02*uLush,s1)*old*(1.-turf*.6); float hue=fract(a.g*3.1+a.r*2.3);
  float hh=mix(A1.r*.9+B1.r*.35,A1.g*.30+B1.g*.55+A1.r*.35,crust); hh=mix(hh,B1.g*.35+B1.b*.85+.55,mt); hh=mix(hh,hh*.6+b.g*.5+B1.r*.5,turf); hh=mix(hh,.35*b.g+.12*B1.r,sand);
  vec3 dx=dFdx(vX), dy=dFdy(vX), r1=cross(dy,n0), r2=cross(n0,dx); float det=dot(dx,r1), hs=hh*.052; vec3 gr=sign(det)*(dFdx(hs)*r1+dFdy(hs)*r2); vec3 n=normalize(abs(det)*n0-gr); n=normalize(mix(n0,n,exp(-px*14.)*.92+.06));
  float cav=smoothstep(.05,.55,hh);
  vec3 rock=mix(vec3(.052,.046,.042),vec3(.20,.180,.155),A1.r*.75+.25*b.r)*(.65+.55*B1.r), pk=mix(vec3(.34,.11,.18),vec3(.74,.43,.50),clamp(A1.g*.45+B1.g*.55+(b.r-.5)*.6,0.,1.)), br=mix(vec3(.070,.045,.016),vec3(.30,.185,.055),clamp(b.g*.6+B1.r*.5,0.,1.)); vec3 al=mix(rock,pk,crust*.92); al=mix(al,br,turf*.88);
  vec3 sp=hue<.40?mix(vec3(.62,.13,.020),vec3(.95,.38,.060),B1.b):hue<.62?mix(vec3(.60,.34,.020),vec3(.92,.70,.13),B1.b):hue<.82?mix(vec3(.46,.050,.10),vec3(.92,.30,.36),B1.b):mix(vec3(.36,.26,.42),vec3(.78,.70,.82),B1.b); al=mix(al,sp,mt*.95);
  vec3 sd=mix(vec3(.50,.43,.33),vec3(.70,.64,.54),b.r)*(.78+.34*b.g); sd=mix(sd,mix(vec3(.82,.76,.72),vec3(.55,.25,.30),step(.5,fract(b.r*9.))),smoothstep(.70,.80,b.g)*.55); al=mix(al,sd,sand); al=mix(al,al*.5+vec3(.080,.075,.064),deep*.65*smoothstep(.1,.8,up)); al*=mix(mix(.42,1.,cav),1.,sand*.7);
  float sky=mix(.07,1.,open)*mix(.40,1.,crack); vec3 cr=litR(vX,n,V,al,.75,sky,vA.g,sp*mt*(hue<.82&&hue>.62?.22:.09)*B1.b); put(cr,1.); }`;
