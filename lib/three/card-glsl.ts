/** GLSL for the player card. Everything is procedural: no image assets, no HDRI. */

const NOISE = /* glsl */ `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

/** Studio lighting as a function of direction: softboxes, so reflections cost no texture reads. */
export const STUDIO = /* glsl */ `
float sbox(vec3 r, vec3 c, vec3 up, vec2 h, float s){
  float d=dot(r,c); if(d<=.02) return 0.;
  vec3 u=normalize(cross(up,c)), v=cross(c,u);
  vec2 q=abs(vec2(dot(r,u),dot(r,v))/d);
  vec2 e=smoothstep(h+s,h-s,q); return e.x*e.y;
}
vec3 studio(vec3 r, float ro, vec3 rim){
  float s=.05+ro*.75, k=1./(1.+ro*1.6);
  vec3 c=mix(vec3(.012,.013,.018),vec3(.085,.09,.115),smoothstep(-.5,1.,r.y));
  c+=vec3(1.,.96,.9)*4.2*k*sbox(r,normalize(vec3(-.25,.62,.74)),vec3(0,1,.2),vec2(.62,.10),s);
  c+=vec3(1.,.98,.95)*2.6*k*sbox(r,normalize(vec3(.62,.10,.78)),normalize(vec3(.35,1,0)),vec2(.07,.95),s);
  c+=rim*3.0*k*sbox(r,normalize(vec3(-.80,-.12,.58)),normalize(vec3(-.25,1,0)),vec2(.10,1.1),s);
  c+=vec3(.8,.85,1.)*.7*k*sbox(r,normalize(vec3(.05,-.72,.70)),vec3(0,1,0),vec2(.9,.12),s);
  return c;
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 toSrgb(vec3 c){ return mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 toLin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
`;

/** Runs once per card: writes the expensive pattern (cracks, facets, brushing, kit) to a texture. */
export const BAKE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform vec2 uSize; uniform vec2 uHub; uniform float uKit;
${NOISE}
// x: distance to the nearest crack, y: cell id
vec2 shards(vec2 p){
  vec2 n=floor(p),f=fract(p),mg,mr; float md=8.; vec2 id=vec2(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=h22(n+g),r=g+o-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;id=n+g;} }
  md=8.;
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),o=h22(n+g),r=g+o-f; if(dot(mr-r,mr-r)>1e-5) md=min(md,dot(.5*(mr+r),normalize(r-mr))); }
  return vec2(md,h21(id+3.7));
}
void main(){
  vec2 p=(vUv-.5)*uSize; vec4 o=vec4(0.);
#if FINISH==1
  vec2 q=p-uHub; float r=length(q), a=abs(atan(q.y,q.x)); // mirrored, so there is no seam
 
  float ring=vn(vec2(r*150.,a*2.2))*.55+vn(vec2(r*420.,a*5.))*.45;
  o=vec4(ring, vn(vec2(p.x*3.,p.y*260.)), fbm(p*2.2), 1.);
#elif FINISH==2
  // triangular facets, echoing the crest
  float s=2.6; vec2 t=mat2(.966,-.259,.259,.966)*p*s; vec2 k=vec2(t.x-t.y*.57735,t.y*1.1547); vec2 i=floor(k),f=fract(k);
  float up=step(f.x+f.y,1.); vec3 b=up>.5?vec3(f,1.-f.x-f.y):vec3(1.-f,f.x+f.y-1.);
  float e=min(b.x,min(b.y,b.z)); vec2 id=i+vec2(up*.37,up*.71);
  vec2 k2=k*3.; vec2 i2=floor(k2),f2=fract(k2); float u2=step(f2.x+f2.y,1.);
  o=vec4(e*3., h21(id*7.1), h21((i2+u2*.5)*3.3), h21(id*2.9+11.));
#elif FINISH==3
  vec2 w=p+.10*vec2(fbm(p*3.),fbm(p*3.+9.)); vec2 hub=vec2(.72,.95); float d=length(p-hub);
  vec2 c1=shards(w*.92+4.2), c2=shards(w*3.1+1.7);
  float near=smoothstep(2.1,.1,d);
  float e=min(c1.x, mix(1.,c2.x*.42,step(.38,near*h11(floor(c1.y*97.))+near*.45)));
  o=vec4(clamp(e*4.,0.,1.), c1.y, fbm(p*3.4), c2.y);
#else
  float pat=0.;
  if(uKit<.5){ pat=smoothstep(.03,.0,abs(p.x)-.52)*(1.-smoothstep(.0,.03,.18-abs(p.y-.62))); }
  else if(uKit<1.5){ vec2 w=p*mat2(.8,.6,-.6,.8); w+=.55*vec2(fbm(p*1.3+2.),fbm(p*1.3+8.));
    float v=1.-abs(2.*fbm(w*vec2(1.5,.62)+3.)-1.); float v2=1.-abs(2.*fbm(w*vec2(2.7,1.1)+13.)-1.);
    pat=smoothstep(.90,.985,v)+.55*smoothstep(.93,.99,v2); }
  else if(uKit>5.5){ float d=length(vec2(p.x,max(abs(p.y-uHub.y)-.45,0.))); float g=d*4.6; pat=smoothstep(.10,.045,abs(fract(g)-.5))*smoothstep(3.4,.8,d); }
  else if(uKit>4.5){ float a=atan(p.x,3.3-p.y), d=length(p-vec2(0.,3.3)); const float at[5]=float[5](-.62,-.27,.04,.33,.66);
    for(int i=0;i<5;i++) pat+=smoothstep(.13,.0,abs(a-at[i]))*(.42+.2*h11(float(i)+2.)); pat*=smoothstep(5.2,1.,d)*(.8+.4*vn(vec2(a*26.,d*.7))); }
  else if(uKit>3.5){ // passes across the pitch: long curves, some dashed, a player where they start and land
    #define WAVE(x) (.50*sin((x)*1.15+.55)+.16*sin((x)*2.5+2.1))
    float f=(p.y+WAVE(p.x))*2.5, n=floor(f+.5), w=fwidth(f); float ln=smoothstep(.030+w,.030,abs(f-n)); float odd=mod(n,2.);
    float dash=mix(1.,smoothstep(.02,.08,.32-abs(fract(p.x*4.+n*.37)-.5)),odd); pat=ln*dash*(.42+.4*(1.-odd));
    for(int k=0;k<9;k++){ float a=float(k); float x0=-1.25+2.5*fract(a*.618+.13), m=floor(-1.5+a*.95); vec2 c=vec2(x0,m/2.5-WAVE(x0)); float d=length(p-c);
      pat=mix(pat,0.,smoothstep(.115,.105,d)); pat=max(pat,smoothstep(.075,.062,d)); pat=max(pat,.7*smoothstep(.012,.004,abs(d-.108))); } }
  else if(uKit>2.5){ vec2 q=p-uHub; float r=length(q); q*=1.-.42*exp(-r*r*.9); q*=4.4; // the net gives where the ball hit it
    const vec2 hs=vec2(1.,1.7320508); vec2 h1=mod(q,hs)-hs*.5, h2=mod(q-hs*.5,hs)-hs*.5; vec2 g=dot(h1,h1)<dot(h2,h2)?h1:h2; g=abs(g); float d=.5-max(dot(g,hs*.5),g.x);
    pat=smoothstep(.085,.045,d); }
  else { float s=p.x*.86+p.y*.5; float b=h11(floor(s*4.5)+3.); pat=step(.52,b)*(.35+.65*h11(floor(s*4.5)+20.))*smoothstep(0.,.05,.5-abs(fract(s*4.5)-.5)); }
  o=vec4(clamp(pat,0.,1.), fbm(p*2.), .5+.25*(sin(p.x*170.)+sin(p.y*170.)), 1.);
#endif
  gl_FragColor=o;
}`;

export const BAKE_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export const CARD_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vP;
void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

export const FRONT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vP;
uniform sampler2D uFront,uMask,uPhoto,uBake;
uniform float uTime,uHasPhoto,uLit,uKit,uFlash; uniform vec3 uCam; uniform mat3 uRot; uniform vec2 uSize,uHub; uniform float uHubR;
uniform vec3 uA,uB,uAccent;
#ifdef FRACTURE
uniform sampler2D uShard; uniform float uRed,uCrack,uBreak;
#endif
${NOISE}
${STUDIO}
// flakes: wide lobes and soft edges, so they breathe with the light instead of blinking pixel by pixel
float glitter(vec2 p, float scale, vec3 H, float dens){
  vec2 q=p*scale, c=floor(q), f=fract(q)-.5; vec2 r=h22(c);
  float on=smoothstep(1.-dens,1.-dens*.4,h21(c+5.)); vec2 n=(h22(c+11.)-.5)*.7;
  float a=max(dot(normalize(vec3(n,1.)),H),0.);
  float w=fwidth(q.x), aa=clamp(1.5-w*2.6,0.,1.);
  return on*smoothstep(.34+w*.5,.0,length(f-(r-.5)*.3))*pow(a,42.)*aa;
}
vec3 spectrum(float t){ return .5+.5*cos(6.28318*(t+vec3(.0,.33,.67))); }
void main(){
  vec3 V=normalize(uCam-vP); vec2 slip=V.xy/max(V.z,.4);
  vec2 p=(vUv-.5)*uSize, uv=vUv;
  vec4 mk=texture2D(uMask,uv);
  float veil=smoothstep(1.35,.55,length((p-vec2(-1.05,2.1))*vec2(1.,1.15)))+.95*smoothstep(1.35,.45,length((p-vec2(1.0,2.2))*vec2(.85,1.5))); // quiet corners behind the text
  // engraved / raised ink: normal from the blurred height
  vec2 e=vec2(1.6)/vec2(900.,1560.);
  float hx=textureLod(uMask,uv+vec2(e.x,0.),1.4).g-textureLod(uMask,uv-vec2(e.x,0.),1.4).g;
  float hy=textureLod(uMask,uv+vec2(0.,e.y),1.4).g-textureLod(uMask,uv-vec2(0.,e.y),1.4).g;
  vec2 emb=-vec2(hx,hy)*.55;
  vec2 dome=p*vec2(.085,.075);           // hint of curvature so highlights travel across the card
  float d=.16; vec2 uvBack=uv-slip*d/uSize; float num=texture2D(uMask,uvBack).r;
  float edge=min(min(uSize.x*.5-abs(p.x),uSize.y*.5-abs(p.y)),1.);
  float frame=smoothstep(.115,.10,edge), groove=smoothstep(.135,.12,edge)-frame;
  float lac=smoothstep(.34,-.34,p.y);     // lower half: smoked lacquer, keeps the numbers readable
  vec3 N=normalize(vec3(dome+emb,1.)); vec3 R=uRot*reflect(-V,N); vec3 L=uRot*V; float ndv=max(dot(N,V),0.); float fr=pow(1.-ndv,5.);
  vec3 lightL=transpose(uRot)*normalize(vec3(-.3,.75,.6)); vec3 H=normalize(lightL+V);
  vec3 col, rim=vec3(.35,.5,1.);
#if FINISH==1
  rim=vec3(1.,.62,.25);
  vec4 b=texture2D(uBake,vUv); vec2 q=p-uHub; vec2 tn=normalize(vec2(-q.y,q.x)+1e-4);
  // brushed metal: micro-normals scatter only across the brushing direction
  vec2 bt=normalize(q+1e-4); float br=(b.r-.5);
  vec3 Na=normalize(vec3(dome+emb+bt*br*.34,1.)); vec3 Ra=uRot*reflect(-V,Na);
  vec3 T=vec3(tn,0.); float th=dot(T,H); float aniso=pow(sqrt(max(1.-th*th,0.)),46.);
  vec3 F0=mix(vec3(.95,.60,.22),vec3(1.,.77,.40),b.b);
  vec3 metal=F0*(studio(Ra,.34,rim)*.95+.16)+F0*aniso*(1.15+br*1.3);
  metal*=.72+.42*b.r; metal+=vec3(1.,.85,.55)*num*.55*(.35+aniso);
  metal*=mix(.62,1.,smoothstep(2.7,.5,length(q)));
  vec3 dark=vec3(.030,.018,.006)+F0*(b.g*.016)+vec3(.95,.62,.25)*num*.05;
  col=mix(metal,dark+studio(R,.12,rim)*(.035+.6*fr),lac*(1.-frame));
  vec3 fm=F0*(studio(uRot*reflect(-V,normalize(vec3(dome+(b.g-.5)*vec2(.02,.22),1.))),.18,rim)*1.15+.13);
  col=mix(col,fm,frame); col*=1.-.72*groove;
  col+=vec3(1.,.88,.6)*glitter(p,22.,H,.10)*1.1*(1.-lac)*(1.-min(veil,1.));
#elif FINISH==2
  rim=vec3(.62,.35,1.);
  vec4 b=texture2D(uBake,vUv), b2=texture2D(uBake,vUv-slip*.22/uSize);
  vec2 tilt=(vec2(b.g,b.a)-.5)*.42; vec3 Nf=normalize(vec3(dome+emb+tilt,1.)); vec3 Rf=uRot*reflect(-V,Nf);
  float ph=dot(p,vec2(.17,.23))+dot(Nf.xy,vec2(1.3,.9))+dot(slip,vec2(.75,.95))+b.g*.55;
  // thin film: hue follows the view angle, pulled back towards violet so it stays on brand
  vec3 sp=spectrum(ph+b2.b*.10), film=mix(vec3(.42,.16,1.),sp,.42); film=mix(film,vec3(dot(film,vec3(.3,.5,.2))),.06);
  float grat=pow(.5+.5*sin((p.x*.8+p.y*1.3)*9.+dot(slip,vec2(4.5,6.))+b.g*9.),3.);
  vec3 base=mix(vec3(.050,.018,.150),vec3(.020,.008,.070),smoothstep(1.5,-2.,p.y));
  float lum=(.10+.62*grat*(.35+.65*b.a)+.16*b2.b)*(1.-.72*min(veil,1.));
  col=base+film*film*lum*.62+film*studio(Rf,.22,rim)*.30*(1.-.92*min(veil,1.))+studio(R,.05,rim)*(.04+.7*fr);
  col+=film*smoothstep(.07,.0,b.r)*.38*(1.-.6*min(veil,1.));
  col+=mix(vec3(.8,.7,1.),sp,.5)*num*.30*(.4+grat);
  vec3 dark=vec3(.016,.007,.045)+film*(.035+.10*grat*smoothstep(.09,.0,b.r))+film*num*.05;
  col=mix(col,dark+studio(R,.10,rim)*(.04+.6*fr),lac*(1.-frame));
  col=mix(col,mix(vec3(.72,.62,1.),film,.55)*(studio(R,.16,rim)*1.1+.20+.35*grat),frame); col*=1.-.75*groove;
  col+=mix(vec3(1.),sp,.6)*glitter(p,22.,H,.11)*1.2*(1.-lac)*(1.-min(veil,1.));
#elif FINISH==3
  rim=vec3(1.,.16,.10);
  vec4 b=texture2D(uBake,uv); float cool=1.-.80*lac; float w=.050*mix(.45,1.,smoothstep(3.2,.4,length(p-vec2(.72,.95))));
  // look into the fracture: march a few steps under the surface
  float glow=0.; for(int i=1;i<=4;i++){ float z=float(i)*.045; vec4 s=texture2D(uBake,uv-slip*z/uSize); glow+=smoothstep(w*2.6,0.,s.r)*(1.-float(i)*.17); }
  float crack=smoothstep(w,w*.35,b.r), lip=smoothstep(w*3.2,w,b.r)*(1.-crack);
  float pulse=.62+.38*sin(uTime*1.7+b.g*5.); 
  vec2 tilt=(vec2(b.g,fract(b.g*7.3))-.5)*.26; vec3 Ns=normalize(vec3(dome+emb+tilt+(b.b-.5)*.10,1.)); vec3 Rs=uRot*reflect(-V,Ns);
  vec3 stone=mix(vec3(.030,.028,.032),vec3(.085,.072,.075),b.b*b.b*1.4);
  col=stone+studio(Rs,.30,rim)*(.080+.7*fr)*(1.-.65*min(veil,1.))+vec3(.5,.1,.08)*num*.16;
  col=mix(col,stone*.4+studio(R,.12,rim)*(.03+.5*fr),lac*.72*(1.-frame));
  col=mix(col,vec3(.42,.40,.42)*(studio(Rs,.26,rim)*.55+.07),frame*(1.-crack)); col*=1.-.6*groove;
  vec3 hot=mix(vec3(1.,.05,.03),vec3(1.,.42,.16),smoothstep(.5,2.4,glow));
  col=mix(col,vec3(.012,.0,.0)+hot*glow*pulse*.85*cool*uLit,crack*mix(1.,.55,lac));
  col+=lip*(studio(Rs,.1,rim)*.10+vec3(1.,.10,.06)*.085*pulse*cool*uLit);
  col+=vec3(1.,.08,.05)*.05*exp(-b.r*5.)*pulse*cool*uLit;
#else
  vec4 b=texture2D(uBake,vUv); float pat=texture2D(uBake,vUv-slip*.05/uSize).r;
  if(uKit>2.5) pat*=1.-.78*min(veil,1.); // the drawing steps back where the corners carry text
  vec3 body=mix(uA,uB,pat)*(.72+.5*b.g);
  if(uKit<.5){ rim=vec3(.8,.85,1.); body=mix(vec3(.46,.47,.50),vec3(.012),pat)*(.8+.3*b.g); }
  vec3 Nw=normalize(vec3(dome+emb+(b.b-.5)*vec2(.02,.02),1.)); vec3 Rw=uRot*reflect(-V,Nw);
  if(uKit>2.5) rim=uAccent*.85+.08;
  float sheen=pow(1.-ndv,2.5);
  col=body*(.34+studio(Rw,.62,rim)*.55)+uAccent*sheen*.10;
  if(uKit>2.5) col+=uB*pat*studio(Rw,.24,rim)*.55*(1.-.55*min(veil,1.));
  col+=mix(uAccent,vec3(1.),.4)*num*.055;
  vec3 dark=mix(uA,vec3(.02),.86)*.35+uAccent*num*.02;
  col=mix(col,dark,lac*(1.-frame));
  vec3 fm=mix(vec3(.62),uAccent,uKit>2.5?.82:.30)*(studio(uRot*reflect(-V,normalize(vec3(dome,1.))),.2,rim)*.75+.10);
  col=mix(col,fm,frame); col*=1.-.7*groove;
  col+=studio(R,.04,rim)*(.030+.75*fr);
#endif
  // porthole: the photo sits below the surface, so it slides behind its ring
  float pr=length(p-uHub), inside=smoothstep(uHubR+.006,uHubR-.006,pr);
  if(inside>0.){
    vec2 q=(p-uHub-slip*.10)/uHubR; vec3 ph=toLin(texture2D(uPhoto,q*.5*.94+.5).rgb);
#if FINISH==3
    float g=dot(ph,vec3(.3,.59,.11)); ph=mix(ph,vec3(g)*vec3(1.,.72,.70),.72);
#endif
    vec2 sh=(p-uHub)/uHubR; float wall=smoothstep(.80,1.02,length(sh-vec2(0.,-.06)-slip*.10));
    ph=ph*mix(1.,.28,wall)*1.02; ph+=studio(R,.03,rim)*(.018+.5*fr);
    col=mix(col,ph,inside);
  }
  vec4 f=texture2D(uFront,uv);
  if(f.a>.002){
    vec3 ink=toLin(f.rgb/max(f.a,.004));
    vec3 shiny=ink*(studio(R,.22,rim)*.60+.86);
    ink=mix(ink*(.94+.06*ndv),shiny,mk.b);
#if FINISH==2
    ink=mix(ink,ink*(.75+.6*spectrum(dot(p,vec2(.25,.3))+dot(slip,vec2(.9,1.1)))),mk.b*.55);
#endif
    col=mix(col,ink,f.a);
  }
#ifdef FRACTURE
  // the Weak reveal: the good card bleeds red, cracks in jerks, then drops off shard by shard
  { vec4 sh=texture2D(uShard,vUv); vec2 hit=p-vec2(.72,.95); float dh=length(hit), rnd=sh.g-.5;
    if(dh+rnd*1.1<uBreak*5.6-.7) discard;
    float bleed=smoothstep(.0,.55,uRed*1.9-.18*length(p-vec2(0.,-2.6))-.35*vn(p*2.3+3.)); float lum=dot(col,vec3(.3,.55,.15));
    col=mix(col,vec3(1.,.055,.03)*(lum*1.25+.035),bleed*.9);
    float reach=uCrack*4.7, on=smoothstep(reach,reach-.4,dh+rnd*.5)*step(.001,uCrack); float w=.055*mix(1.,.45,smoothstep(.3,3.2,dh));
    float ln=smoothstep(w,w*.3,sh.r)*on; col*=1.-.75*smoothstep(w*3.,w,sh.r)*on; col=mix(col,vec3(1.9,.34,.10)*(.7+.5*exp(-pow((dh-reach)*2.2,2.))),ln); }
#endif
  // reveal sweep used by the walkout
  float sw=dot(p,vec2(.45,.9)); col+=mix(uAccent,vec3(1.),.6)*uFlash*exp(-pow((sw-(uFlash*7.-3.4))*1.6,2.))*1.4;
  col*=mix(.02,1.,uLit); 
  gl_FragColor=vec4(toSrgb(aces(col*1.02)),1.);
}`;

/** Card body: bevelled edge and the plain back. */
export const BODY_FRAG = /* glsl */ `
precision highp float; varying vec3 vN; varying vec3 vP;
uniform vec3 uCam,uMetal,uRim; uniform mat3 uRot; uniform float uLit;
${STUDIO}
void main(){ vec3 V=normalize(uCam-vP), N=normalize(vN); vec3 R=uRot*reflect(-V,N); float f=pow(1.-max(dot(N,V),0.),5.);
  vec3 c=mix(uMetal,vec3(1.),f)*(studio(R,.14,uRim)*1.1+.09); gl_FragColor=vec4(toSrgb(aces(c*mix(.03,1.,uLit))),1.); }`;
export const BODY_VERT = /* glsl */ `varying vec3 vN; varying vec3 vP;
void main(){ vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

export const BACK_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; varying vec3 vP;
uniform sampler2D uCrest; uniform vec3 uCam,uMetal,uA,uRim; uniform mat3 uRot; uniform vec2 uSize; uniform float uLit;
${STUDIO}
void main(){ vec3 V=normalize(uCam-vP); vec2 p=(vUv-.5)*uSize; vec3 N=normalize(vec3(p*vec2(.08,.07),1.)); N.z=-N.z; N.x=-N.x;
  vec3 R=uRot*reflect(-V,N); float f=pow(1.-max(dot(N,V),0.),5.);
  float e=min(uSize.x*.5-abs(p.x),uSize.y*.5-abs(p.y)); float fr=smoothstep(.115,.10,e);
  vec2 t=vec2(p.x-p.y*.577,p.y*1.1547)*3.; vec2 q=fract(t); float tri=min(min(q.x,q.y),abs(q.x+q.y-1.)); float ln=smoothstep(.035,.0,tri);
  vec3 c=uA*.10+uMetal*ln*.05*(.4+2.*studio(R,.4,uRim)); c+=studio(R,.10,uRim)*(.045+.6*f);
  vec2 cq=p/1.75; vec4 cr=texture2D(uCrest,cq+.5); if(max(abs(cq.x),abs(cq.y))<.5) c=mix(c,toLin(cr.rgb)*(.55+studio(R,.3,uRim)*.5),cr.a);
  c=mix(c,uMetal*(studio(R,.18,uRim)+.1),fr); gl_FragColor=vec4(toSrgb(aces(c*mix(.03,1.,uLit))),1.); }`;
