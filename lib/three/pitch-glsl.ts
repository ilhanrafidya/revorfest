const HASH = /* glsl */ `
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 srgb(vec3 c){ return mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
`;
export const WORLD_VERT = /* glsl */ `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

/** Mown grass, painted lines and four floodlight pools. Units: 1 = 10 m. */
export const GRASS_FRAG = /* glsl */ `
precision highp float; varying vec3 vW; uniform vec3 uGlow; uniform vec3 uCam;
${HASH}
float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a,w+a,abs(d)); }
float seg(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
void main(){
  vec2 p=vW.xz; vec2 H=vec2(3.4,5.25); float W=.022;
  float inside=step(seg(p,H+vec2(.42,.45)),0.);
  float stripe=smoothstep(-.06,.06,sin((p.y+5.25)*3.14159/ .875)); float cross_=smoothstep(-.08,.08,sin((p.x+3.4)*3.14159/1.133));
  vec3 V=normalize(uCam-vW);
  float lean=.5+.5*dot(V.xz,vec2(0.,1.)); // blades bend away or towards you
  float mow=mix(1.-stripe,stripe,lean*.4+.3)*.8+cross_*.2;
  float n=vn(p*7.)*.5+vn(p*28.)*.3+vn(p*vec2(140.,60.))*.35*clamp(1.4-fwidth(p.x)*70.,0.,1.);
  vec3 g=mix(vec3(.008,.042,.020),vec3(.020,.088,.036),mow)*(.66+.6*n);
  g=mix(g,vec3(.012,.030,.018),1.-inside);
  float wear=smoothstep(1.1,.2,length((abs(p)-vec2(0.,4.9))*vec2(1.,1.6)))*.35+smoothstep(.9,.1,length(p))*.16; g=mix(g,vec3(.075,.095,.035),wear*(.4+.6*vn(p*5.)));
  vec2 q=vec2(p.x,abs(p.y));
  float L=line(seg(p,H),W);
  L=max(L,line(p.y,W)*step(abs(p.x),H.x)); L=max(L,line(length(p)-.915,W)); L=max(L,1.-smoothstep(.035,.05,length(p)));
  L=max(L,line(seg(q-vec2(0.,H.y-.825),vec2(2.016,.825)),W)*step(q.y,H.y+W)); L=max(L,line(seg(q-vec2(0.,H.y-.275),vec2(.916,.275)),W)*step(q.y,H.y+W));
  vec2 sp=q-vec2(0.,H.y-1.1); L=max(L,1.-smoothstep(.03,.045,length(sp))); L=max(L,line(length(sp)-.915,W)*step(q.y,H.y-1.65));
  vec2 c=abs(p)-H; L=max(L,line(length(c)-.12,W*.8)*step(c.x,0.)*step(c.y,0.));
  g=mix(g,vec3(.62,.68,.63)*(.8+.3*n),L*.82*inside);
  float pool=0.; for(int i=0;i<4;i++){ vec2 f=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*vec2(1.9,3.1); vec2 d=(p-f)*vec2(.42,.36); pool+=exp(-dot(d,d)*1.3); }
  g*=.26+1.0*pool; g+=uGlow*.012*pool;
  g*=1.-.55*smoothstep(3.2,6.6,length(p*vec2(1.25,.9)));
  gl_FragColor=vec4(srgb(aces(g*1.9)),1.);
}`;

/** The crowd: every seat is a cell, coloured in the kit, with phone flashes now and then. */
export const CROWD_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; varying vec3 vW; uniform vec3 uCam,uA,uB; uniform float uTime,uRows; uniform vec2 uH;
${HASH}
void main(){
  vec2 k=normalize(vW.xz/uH), e=normalize(uCam.xz/uH); float open=smoothstep(.10,.42,dot(k,e)); // cut the side you look over
  if(open>.5) discard;
  vec2 g=vec2(vUv.x,vUv.y*uRows), c=floor(g), f=fract(g)-.5; float r=h21(c), s=h21(c+7.7);
  float aisle=step(.93,fract(c.x/22.)*1.02);
  float hop=.10*sin(uTime*(2.+3.*s)+r*40.)*step(.72,s);
  float body=smoothstep(.36,.28,length((f-vec2(0.,-.18+hop))*vec2(1.,.72))), head=smoothstep(.20,.14,length(f-vec2(0.,.22+hop)));
  vec3 shirt=r<.42?uA:r<.60?uB:r<.76?vec3(.5):r<.9?vec3(.05,.055,.07):vec3(.22,.07,.06);
  vec3 col=vec3(.010,.011,.015); float full=step(.10,s)*(1.-aisle);
  col=mix(col,shirt*(.35+.5*s),body*full); col=mix(col,mix(vec3(.30,.18,.12),vec3(.55,.38,.28),r),head*full);
  vec3 avg=mix(vec3(.02),(uA*.42+uB*.2+.16)*.26,1.-aisle*.8); float lod=clamp(max(fwidth(g.x),fwidth(g.y))*1.25-.35,0.,1.); col=mix(col,avg*(.7+.6*vn(c*.35)),lod);
  float light=mix(.95,.16,smoothstep(.0,1.,vUv.y)); col*=light;
  float fl=step(.9965,h21(c+floor(uTime*3.+r*9.)))*full; col+=vec3(.9,.95,1.)*fl*2.2*smoothstep(.5,.0,length(f)*(1.-lod*.6));
  gl_FragColor=vec4(srgb(aces(col*1.6)),1.);
}`;

export const LED_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; varying vec3 vW; uniform sampler2D uT; uniform float uTime; uniform vec3 uA,uCam; uniform vec2 uH;
${HASH}
void main(){ vec2 k=normalize(vW.xz/uH), e=normalize(uCam.xz/uH); float open=smoothstep(.10,.42,dot(k,e)); if(open>.5) discard;
  float t=texture2D(uT,vec2(vUv.x-uTime*.012,vUv.y)).r; vec3 c=mix(uA*.05+.004,uA*1.05,t); gl_FragColor=vec4(srgb(aces(c*1.2)),1.); }`;

export const RING_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform vec3 uC; uniform float uOn,uHot,uEmpty,uTime;
void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); float a=atan(p.y,p.x);
  float ring=smoothstep(.075,.0,abs(r-.62)); float dash=mix(1.,smoothstep(.35,.5,abs(fract(a*1.2732+uTime*.06)-.5)*2.),uEmpty);
  float halo=exp(-pow((r-.62)*4.2,2.))*.34; float pulse=smoothstep(.10,.0,abs(r-(.62+.36*fract(uTime*.7))))*(1.-fract(uTime*.7))*uHot;
  float sh=smoothstep(.62,.0,r)*.62*(1.-uEmpty); // contact shadow
  float g=(ring*dash*mix(.95,.45,uEmpty)+halo*(1.-.7*uEmpty)+pulse)*uOn; vec3 c=uC*g*(1.+uHot*.8);
  gl_FragColor=vec4(c,max(sh*uOn,g*.35)); }`;

export const BEAM_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform float uK; void main(){ float y=1.-vUv.y; float x=abs(vUv.x-.5)/mix(.04,.46,y); float a=exp(-x*x*2.6)*pow(1.-y,1.6)*uK; gl_FragColor=vec4(vec3(.80,.88,1.)*a,a*.5); }`;
export const LAMP_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); float a=exp(-r*r*16.)*1.3+exp(-r*r*3.4)*.20; a+=exp(-abs(p.y)*34.)*exp(-p.x*p.x*5.)*.30; a*=smoothstep(1.,.6,r); gl_FragColor=vec4(vec3(.90,.95,1.)*a,a*.6); }`;
