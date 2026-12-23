import { AdditiveBlending, CanvasTexture, DoubleSide, RepeatWrapping, ShaderMaterial, type Color } from "three";

const fontOf = () => getComputedStyle(document.body).fontFamily;

/** The words that run round the glass: the club, then the hashtag. */
export function tickerTexture() {
  const W = 2048;
  const c = document.createElement("canvas"); c.width = W; c.height = 128; const x = c.getContext("2d")!;
  x.fillStyle = "#000"; x.fillRect(0, 0, W, 128); x.fillStyle = "#fff"; x.textBaseline = "alphabetic"; x.textAlign = "left";
  const words = ["REVORFEST", "#WEAREREVORFEST"];
  let size = 84; const set = () => { x.font = `800 ${size}px ${fontOf()}`; x.letterSpacing = `${size * 0.1}px`; return words.map((w) => x.measureText(w).width); };
  let w = set(); while (w[0] + w[1] > W - 250) { size -= 2; w = set(); }
  const gap = (W - w[0] - w[1]) / 2; let u = gap / 2;
  words.forEach((t, i) => { x.fillText(t, u, 94); u += w[i] + gap / 2; const q = (u - size * 0.05) % W; for (const o of [0, W]) { x.beginPath(); x.moveTo(q - 16 - o, 50); x.lineTo(q + 16 - o, 50); x.lineTo(q - o, 80); x.fill(); } u += gap / 2; });
  const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.anisotropy = 16; return t;
}

/** Smoked glass with the words glowing in it. Runs clockwise, readable from both sides. */
export function tickerMaterial(map: CanvasTexture, uT: { value: number }, color: Color) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
    uniforms: { uM: { value: map }, uT, uC: { value: color } },
    vertexShader: `varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
    fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vN,vV; uniform sampler2D uM; uniform float uT; uniform vec3 uC;
      void main(){ float d=gl_FrontFacing?1.:-1.; float u=vUv.x*d-uT*.035*d; float t=texture2D(uM,vec2(u,vUv.y)).r; float glow=textureLod(uM,vec2(u,vUv.y),4.5).r;
        float f=1.-abs(dot(normalize(vN),normalize(vV))); float rim=smoothstep(.945,.985,vUv.y); float base=smoothstep(.10,.0,vUv.y);
        vec3 c=mix(vec3(1.),uC,.30)*t*.92+uC*glow*.10+vec3(.72,.78,.9)*(.016+.05*f*f+rim*.34+base*.05); gl_FragColor=vec4(c,0.); }`,
  });
}
