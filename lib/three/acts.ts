import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from "three";
import type { Kit } from "@/lib/kits";
import { buildCard, SIZE, type Card3D } from "./card";
import { STUDIO } from "./card-glsl";
import type { CardFace } from "./card-texture";
import { football } from "./trophies";

/** Every award has its own entrance, told by what the award is for. */
export type ActName = "spin" | "fracture" | "stream" | "flashes" | "pass" | "volley" | "assemble";

export const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
export const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 4);
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type Pose = {
  pos?: [number, number, number];
  /** pitch, yaw, roll added to the viewer's own tilt */
  rot?: [number, number, number];
  lit: number;
  /** strength of the three beams, 0..1 */
  beams?: number;
  /** camera shake, 0..1 */
  shake?: number;
  /** is the winner's card on stage yet */
  show?: boolean;
};
type Ctx = { renderer: WebGLRenderer; root: Group; rig: Group; face: CardFace; photo: string | null; kit: Kit; low: boolean; count: number; uTime: { value: number }; warm: Color; deep: Color; floorY: number };
export type ActRun = { pose: (c: number, dt: number) => Pose; cards?: Card3D[]; dispose: () => void };
export type Act = {
  /** seconds until the winner is out, and until it is yours to touch */
  slam: number;
  done: number;
  /** when the counter runs, if the award has a number to count */
  count?: [number, number];
  start: (x: Ctx) => ActRun | Promise<ActRun>;
};

const glow = { transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true, side: DoubleSide };
const UV_V = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const bag = () => {
  const junk: { dispose: () => void }[] = [];
  return { keep: <T extends { dispose: () => void }>(x: T) => (junk.push(x), x), dispose: () => junk.forEach((d) => d.dispose()) };
};
const settle = (c: number, slam: number, done: number) => 1 + 0.5 * Math.pow(1 - ramp(c, slam, done), 2);

/** A football lit by the same studio as the cards. */
function ballMaterial() {
  return new ShaderMaterial({
    uniforms: { uFade: { value: 1 } },
    vertexColors: true,
    transparent: true,
    vertexShader: `varying vec3 vN,vP,vC; void main(){ vC=color; mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
      m=modelMatrix*instanceMatrix;
      #endif
      vec4 w=m*vec4(position,1.); vP=w.xyz; vN=mat3(m)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; varying vec3 vN,vP,vC; uniform float uFade; ${STUDIO}
      void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vP),R=reflect(-V,N); float f=pow(1.-max(dot(N,V),0.),4.); float d=.25+.75*max(dot(N,normalize(vec3(-.3,.8,.55))),0.);
        vec3 c=vC*d*1.25+studio(R,.22,vec3(.5,.7,1.))*(.10+.6*f); gl_FragColor=vec4(toSrgb(aces(c)),uFade); }`,
  });
}

/** POTW: a silhouette spins in out of the dark. */
const spin: Act = {
  slam: 3.1,
  done: 4.9,
  start: () => ({
    pose(c) {
      const w = ease(ramp(c, 0.7, 3.1));
      const slam = ramp(c, 3.1, 3.26);
      return { rot: [0, (1 - w) * Math.PI * 5, 0], pos: [0, (1 - w) * 0.25, -9 * (1 - w) + Math.sin(slam * Math.PI) * 0.5], lit: 0.012 + 0.075 * w * (1 - slam) + slam * settle(c, 3.1, 4.9) };
    },
    dispose() {},
  }),
};

/** The proud card gives nobody away: the name only shows once it has fallen apart. */
const MASKED: Partial<CardFace> & { finish: "default" } = { finish: "default", name: "?", rating: "?", positions: ["WHO"], number: 0, edition: "REVORFEST", top: undefined, sub: "Looking good, right?", stats: ["MP", "GOL", "AST", "MOTM", "TKL", "G+A/MP"].map((k) => [k, "?"]) };

/** Player of the Weak: looks like any proud card, turns red, cracks, and falls apart into what it really is. */
const fracture: Act = {
  slam: 4.3,
  done: 6.0,
  async start(x) {
    const { keep, dispose } = bag();
    const weak = await buildCard(x.renderer, x.face, x.photo, x.kit);
    const good = await buildCard(x.renderer, { ...x.face, ...MASKED }, null, x.kit, { fracture: weak.pattern });
    x.rig.add(weak.group, good.group);
    const [body, front, back] = good.group.children as Mesh[];
    front.position.z = 0.02;
    // loose shards
    const tri = keep(new BufferGeometry());
    tri.setAttribute("position", new BufferAttribute(new Float32Array([-0.5, -0.4, 0, 0.5, -0.3, 0, 0.05, 0.55, 0, -0.5, -0.4, 0, 0.05, 0.55, 0, 0.5, -0.3, 0]), 3));
    const n = x.low ? 26 : 54;
    const shardMat = keep(new ShaderMaterial({ side: DoubleSide, transparent: true, uniforms: { uA: { value: 1 } }, vertexShader: `varying float vL; varying vec3 vP; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vec3 N=normalize(mat3(modelMatrix*instanceMatrix)*vec3(0.,0.,1.)); vL=abs(N.z)*.5+pow(max(abs(dot(N,normalize(vec3(-.4,.7,.6)))),0.),6.); vP=position; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `precision highp float; varying float vL; varying vec3 vP; uniform float uA; void main(){ gl_FragColor=vec4(mix(vec3(.30,.03,.025),vec3(1.,.42,.30),vL*.75),uA); }` }));
    const shards = new InstancedMesh(tri, shardMat, n);
    shards.frustumCulled = false;
    shards.visible = false;
    x.rig.add(shards);
    const bits = Array.from({ length: n }, () => ({ x: (Math.random() - 0.5) * SIZE.x, y: (Math.random() - 0.5) * SIZE.y, s: 0.14 + Math.random() * 0.34, vx: (Math.random() - 0.5) * 2.4, vy: Math.random() * 1.6, vz: 0.8 + Math.random() * 2.6, r: new Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), at: Math.random() * 0.4 }));
    const o = new Object3D();
    const hits = [2.45, 3.05, 3.6, 4.05];
    const reach = [0.2, 0.44, 0.74, 1.05];
    return {
      cards: [weak, good],
      pose(c) {
        const up = ease(ramp(c, 0.3, 1.25));
        const red = inOut(ramp(c, 1.35, 2.5));
        let crack = 0;
        let jolt = 0;
        hits.forEach((h, i) => {
          if (c < h) return;
          const prev = i ? reach[i - 1] : 0;
          crack = prev + (reach[i] - prev) * ease((c - h) / 0.22);
          jolt = Math.max(jolt, Math.exp(-(c - h) * 9) * (0.45 + i * 0.2));
        });
        const off = ramp(c, 4.3, 5.0);
        good.fracture(red, crack, off);
        good.group.visible = off < 1;
        body.visible = back.visible = off <= 0;
        weak.group.visible = c >= 4.3; // never two cards in the same place
        shards.visible = off > 0 && c < 6.4;
        if (shards.visible) {
          bits.forEach((b, i) => {
            const t = Math.max(c - 4.3 - b.at, 0);
            o.position.set(b.x + b.vx * t, b.y + b.vy * t - 3.4 * t * t, 0.12 + b.vz * t);
            o.rotation.set(b.r.x * t, b.r.y * t, b.r.z);
            o.scale.setScalar(t > 0 ? b.s : 0.0001);
            o.updateMatrix();
            shards.setMatrixAt(i, o.matrix);
          });
          shards.instanceMatrix.needsUpdate = true;
          shardMat.uniforms.uA.value = 1 - ramp(c, 5.5, 6.3);
        }
        const nerves = red * (1 - ramp(c, 4.3, 4.6)) * 0.012;
        return {
          pos: [Math.sin(c * 71) * (nerves + jolt * 0.05), (1 - up) * -4.2 + Math.cos(c * 63) * nerves, 0],
          rot: [0, (1 - up) * -0.9 + Math.sin(c * 1.3) * 0.13 * (1 - red), Math.sin(c * 57) * jolt * 0.035],
          lit: (0.1 + 0.95 * up) * (1 - 0.35 * red) * (1 + 0.35 * ramp(c, 4.3, 4.4)),
          beams: 0.5 + 0.5 * red,
          shake: jolt * 0.55 + Math.exp(-Math.max(c - 4.3, 0) * 6) * (c >= 4.3 ? 1 : 0),
        };
      },
      dispose() {
        weak.dispose();
        good.dispose();
        shards.dispose();
        dispose();
      },
    };
  },
};

/** Ever-present: one card for every match played streams past and lands on the pile. */
const stream: Act = {
  slam: 3.7,
  done: 5.2,
  count: [0.5, 3.5],
  start(x) {
    const { keep, dispose } = bag();
    const n = Math.min(Math.max(x.count, 8), x.low ? 28 : 44);
    const mat = keep(new ShaderMaterial({ ...glow, uniforms: { uC: { value: x.deep }, uSize: { value: SIZE }, uOut: { value: 0 } }, vertexShader: `attribute float aA; varying float vA; varying vec2 vUv; void main(){ vUv=uv; vA=aA; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`, fragmentShader: `precision highp float; varying float vA; varying vec2 vUv; uniform vec3 uC; uniform vec2 uSize; uniform float uOut;
      void main(){ vec2 p=(vUv-.5)*uSize, q=abs(p)-uSize*.5+.24; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.24; float line=smoothstep(.035,.0,abs(d+.03)); float inner=exp(d*2.6)*step(d,0.)*.16; float bar=smoothstep(.02,.0,abs(p.y+.35)-.015)*step(abs(p.x),.9)*.35; float a=(line+inner+bar)*vA*(1.-uOut); gl_FragColor=vec4(uC*a,a*.6); }` }));
    const geo = keep(new PlaneGeometry(SIZE.x, SIZE.y));
    const mesh = new InstancedMesh(geo, mat, n);
    const alpha = new InstancedBufferAttribute(new Float32Array(n), 1);
    geo.setAttribute("aA", alpha);
    mesh.frustumCulled = false;
    x.root.add(mesh);
    const o = new Object3D();
    // the gaps shrink: a long season at speed
    const at = Array.from({ length: n }, (_, i) => 0.45 + 2.75 * (1 - Math.pow(1 - (i + 1) / n, 1.7)));
    const seed = at.map((_, i) => ((i * 0.618) % 1) - 0.5);
    return {
      pose(c) {
        const out = ramp(c, 3.7, 4.5);
        mat.uniforms.uOut.value = out;
        mesh.visible = out < 1;
        let thud = 0;
        for (let i = 0; i < n; i++) {
          const t = ease((c - at[i] + 0.55) / 0.75);
          const back = (n - i) * 0.035;
          o.position.set(seed[i] * 7 * (1 - t) + seed[i] * out * 5, (1 - t) * (2.5 - (i % 5)) + 0, -back - 0.1 - (1 - t) * -9 - out * 2);
          o.rotation.set((1 - t) * seed[i], (1 - t) * seed[i] * 3 + seed[i] * out, seed[i] * 0.05);
          o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
          alpha.setX(i, c > at[i] - 0.55 ? clamp01(t * 3) * (0.03 + 0.6 * Math.exp(-Math.max(c - at[i], 0) * 5)) : 0);
          if (c > at[i]) thud = Math.max(thud, Math.exp(-(c - at[i]) * 16));
        }
        mesh.instanceMatrix.needsUpdate = true;
        alpha.needsUpdate = true;
        const land = ease(ramp(c, 3.4, 3.8));
        return { show: c > 3.45, pos: [0, 0, 6 * (1 - land)], rot: [0.5 * (1 - land), 0, 0.12 * (1 - land)], lit: 0.05 + ramp(c, 3.6, 3.75) * settle(c, 3.7, 5.2), beams: 0.55, shake: thud * 0.1 + (c > 3.7 ? Math.exp(-(c - 3.7) * 7) : 0) };
      },
      dispose() {
        mesh.dispose();
        dispose();
      },
    };
  },
};

/** Mr. Man of the Match: a wall of photographers, one frozen pose per flash, face hidden until the last one. */
const flashes: Act = {
  slam: 3.6,
  done: 5.1,
  count: [0.5, 3.4],
  start(x) {
    const { keep, dispose } = bag();
    const at = [0.5, 0.95, 1.35, 1.7, 1.95, 2.2, 2.42, 2.6, 2.76, 2.9, 3.02, 3.13, 3.23, 3.32];
    const yaw = [0.45, -0.55, 1.15, -1.0, 0.1, 0.8, -0.35, -1.2, 0.55, -0.15, 1.0, -0.7, 0.3, 0].map((a) => Math.PI + a);
    const geo = keep(new PlaneGeometry(3.4, 3.4));
    const lamps = at.map((_, i) => {
      const m = new Mesh(geo, keep(new ShaderMaterial({ ...glow, depthTest: false, uniforms: { uK: { value: 0 } }, vertexShader: UV_V, fragmentShader: `precision highp float; varying vec2 vUv; uniform float uK; void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); float a=exp(-r*r*26.)*1.6+exp(-r*r*4.)*.32+exp(-abs(p.y)*46.)*exp(-p.x*p.x*4.)*.7+exp(-abs(p.x)*60.)*exp(-p.y*p.y*9.)*.35; a*=smoothstep(1.,.55,r)*uK; gl_FragColor=vec4(vec3(.86,.93,1.)*a,a*.5); }` })));
      const s = i % 2 ? 1 : -1;
      m.position.set(s * (1.5 + ((i * 0.37) % 1) * 1.1), -2.1 + ((i * 0.618) % 1) * 4.6, -2.2 - ((i * 0.27) % 1) * 1.5);
      m.scale.setScalar(0.7 + ((i * 0.43) % 1) * 0.8);
      x.root.add(m);
      return m;
    });
    return {
      pose(c) {
        let lit = 0.015;
        let k = -1;
        at.forEach((a, i) => {
          const v = c >= a ? Math.exp(-(c - a) * 8.5) : 0;
          (lamps[i].material as ShaderMaterial).uniforms.uK.value = v * (c < 3.6 ? 1 : 0.6);
          lit += v * 0.9;
          if (c >= a) k = i;
        });
        const slam = ramp(c, 3.6, 3.7);
        const turn = ease(ramp(c, 3.45, 4.0));
        const y = k < 0 ? Math.PI : yaw[k] + (c - at[k]) * 0.06;
        return { pos: [0, 0, 0], rot: [0, y + (Math.PI * 2 - y) * turn, 0], lit: Math.min(lit, 1.35) * (1 - slam) + slam * settle(c, 3.6, 5.1), beams: slam, shake: c > 3.6 ? Math.exp(-(c - 3.6) * 8) * 0.6 : 0 };
      },
      dispose,
    };
  },
};

/** Playmaker: the ball bends round the stage and finds the card. */
const pass: Act = {
  slam: 3.0,
  done: 4.8,
  count: [0.6, 2.9],
  start(x) {
    const { keep, dispose } = bag();
    const path = new CatmullRomCurve3([[-4.6, -2.4, 5], [-2.6, -1.7, 2.4], [-1.9, 0.4, -0.6], [-0.4, 2.3, -2.8], [1.9, 1.7, -2.4], [2.5, -0.5, -0.2], [1.6, -1.9, 1.9], [0.3, -1.1, 2.4], [0, 0, 0.45]].map(([a, b, d]) => new Vector3(a * 0.74, b, d)));
    const ballMat = keep(ballMaterial());
    const ball = new Mesh(keep(football(0.36, 16, "#0f7d62").geo), ballMat);
    const trail = new Mesh(keep(new TubeGeometry(path, 220, 0.045, 8)), keep(new ShaderMaterial({ ...glow, uniforms: { uHead: { value: 0 }, uC: { value: x.warm }, uOut: { value: 0 } }, vertexShader: UV_V, fragmentShader: `precision highp float; varying vec2 vUv; uniform float uHead,uOut; uniform vec3 uC; void main(){ float d=uHead-vUv.x; float a=step(0.,d)*(exp(-d*5.)*.95+.13)*(1.-uOut); gl_FragColor=vec4(mix(uC,vec3(1.),exp(-max(d,0.)*30.)*.8)*a,a*.6); }` })));
    x.root.add(ball, trail);
    const q = new Vector3();
    return {
      pose(c, dt) {
        const head = inOut(ramp(c, 0.4, 3.0)) * 0.55 + ramp(c, 0.4, 3.0) * 0.45;
        path.getPointAt(clamp01(head), q);
        ball.position.copy(q);
        ball.rotation.x += dt * 9;
        ball.rotation.y += dt * 5;
        const gone = ramp(c, 3.0, 3.12);
        ball.scale.setScalar(Math.max(1 - gone, 0.001));
        ball.visible = c > 0.35 && gone < 1;
        const u = (trail.material as ShaderMaterial).uniforms;
        u.uHead.value = head;
        u.uOut.value = ramp(c, 3.0, 3.9);
        trail.visible = u.uOut.value < 1;
        // struck from behind the shoulder: it spins round to face you
        const hit = ease(ramp(c, 3.0, 4.5));
        return { pos: [0, 0, c > 3 ? Math.sin(ramp(c, 3, 3.5) * Math.PI) * -0.9 : 0], rot: [0, Math.PI + hit * Math.PI * 3, 0], lit: 0.06 + 0.1 * ramp(c, 0.6, 1.6) + ramp(c, 3.0, 3.12) * settle(c, 3.0, 4.8), beams: 0.35 + 0.65 * ramp(c, 3, 3.2), shake: c > 3 ? Math.exp(-(c - 3) * 8) * 0.7 : 0 };
      },
      dispose,
    };
  },
};

/** Golden Boot: shot after shot into the net, then the card walks out of the goal. */
const volley: Act = {
  slam: 3.6,
  done: 5.2,
  count: [0.75, 3.1],
  start(x) {
    const { keep, dispose } = bag();
    const at = [0.75, 1.25, 1.62, 1.92, 2.16, 2.36, 2.54, 2.7];
    const aim = [[-0.9, 1.1], [1.0, 0.2], [-0.4, -0.7], [0.8, 1.4], [-1.1, 0.1], [0.3, 0.7], [1.1, -0.8], [-0.1, 1.2]];
    const uH = { value: at.map(() => new Vector4(0, 0, -99, 0)) };
    const net = new Mesh(
      keep(new PlaneGeometry(7.5, 7, 70, 64)),
      keep(new ShaderMaterial({ ...glow, uniforms: { uH, uT: { value: 0 }, uK: { value: 0 }, uC: { value: x.warm } }, vertexShader: `uniform vec4 uH[8]; uniform float uT; varying vec2 vP; varying float vZ; void main(){ vec3 p=position; float z=0.; for(int i=0;i<8;i++){ float t=uT-uH[i].z; if(t>0.){ float d=length(p.xy-uH[i].xy); z+=exp(-d*d*1.5)*exp(-t*2.6)*sin(min(t*9.,1.57)+max(t-.17,0.)*7.)*1.25; } } p.z-=z; p.x*=1.+.02*z; vP=position.xy; vZ=z; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`, fragmentShader: `precision highp float; varying vec2 vP; varying float vZ; uniform float uK; uniform vec3 uC; void main(){ vec2 g=abs(fract(vP*3.6)-.5); vec2 w=fwidth(vP*3.6); float l=max(1.-smoothstep(w.x*.6,w.x*1.7,.5-g.x),1.-smoothstep(w.y*.6,w.y*1.7,.5-g.y)); float a=l*(.40+abs(vZ)*1.1)*uK*smoothstep(4.6,1.2,length(vP)); gl_FragColor=vec4(mix(vec3(.8,.84,.95),uC,clamp(abs(vZ)*1.4,0.,1.))*a,a*.5); }` })),
    );
    net.position.set(0, 0.2, -1.5);
    x.root.add(net);
    const ballMat = keep(ballMaterial());
    const balls = new InstancedMesh(keep(football(0.34, 14, "#17171c").geo), ballMat, at.length);
    balls.frustumCulled = false;
    x.root.add(balls);
    const o = new Object3D();
    aim.forEach(([a, b], i) => uH.value[i].set(a, b, at[i], 0));
    return {
      pose(c) {
        const m = (net.material as ShaderMaterial).uniforms;
        m.uT.value = c;
        m.uK.value = ramp(c, 0.15, 0.6) * (1 - ramp(c, 3.4, 4.3));
        net.visible = c < 4.3;
        let jolt = 0;
        at.forEach((h, i) => {
          const [ax, ay] = aim[i];
          const t = clamp01((c - h + 0.42) / 0.42);
          const f = Math.max(c - h, 0);
          const from = i % 2 ? 2.6 : -2.6;
          o.position.set(from + (ax - from) * t + Math.sin(t * Math.PI) * from * 0.35, -2.2 + (ay + 2.4) * t + Math.sin(t * Math.PI) * 0.7 - f * f * 5 * (f > 0.15 ? 1 : 0), 9.5 - 11.2 * t - Math.sin(Math.min(f * 6, 1.57)) * 0.7);
          o.rotation.set(c * 11 + i, c * 6, 0);
          o.scale.setScalar(c < h - 0.42 || f > 0.8 ? 0.0001 : 1);
          o.updateMatrix();
          balls.setMatrixAt(i, o.matrix);
          if (c >= h) jolt = Math.max(jolt, Math.exp(-(c - h) * 11));
        });
        balls.instanceMatrix.needsUpdate = true;
        balls.visible = c < 3.6;
        const w = ease(ramp(c, 2.85, 3.75));
        const slam = ramp(c, 3.6, 3.75);
        return { show: c > 2.85, pos: [0, -0.3 * (1 - w), -4.5 * (1 - w)], rot: [0, (1 - w) * Math.PI, 0], lit: 0.03 + 0.1 * w + slam * settle(c, 3.6, 5.2), beams: 0.3 + 0.7 * slam, shake: jolt * 0.3 + (c > 3.6 ? Math.exp(-(c - 3.6) * 8) * 0.7 : 0) };
      },
      dispose() {
        balls.dispose();
        dispose();
      },
    };
  },
};

/** Player of the Season: a storm of violet facets finds its place and becomes the card. */
const assemble: Act = {
  slam: 4.5,
  done: 6.3,
  start(x) {
    const { keep, dispose } = bag();
    const cols = 6;
    const rows = 11;
    const w = SIZE.x / cols;
    const h = SIZE.y / rows;
    const n = cols * rows * 2;
    const tri = keep(new BufferGeometry());
    tri.setAttribute("position", new BufferAttribute(new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, -w / 2, h / 2, 0]), 3));
    const seed = new InstancedBufferAttribute(new Float32Array(n).map(() => Math.random()), 1);
    tri.setAttribute("aS", seed);
    const mat = keep(new ShaderMaterial({ side: DoubleSide, transparent: true, uniforms: { uFade: { value: 1 }, uTime: x.uTime, uHot: { value: 0 }, uSize: { value: SIZE } }, vertexShader: `attribute float aS; varying float vS; varying vec3 vN,vP,vL; void main(){ vS=aS; vL=(instanceMatrix*vec4(position,1.)).xyz; mat4 m=modelMatrix*instanceMatrix; vN=normalize(mat3(m)*vec3(0.,0.,1.)); vec4 q=m*vec4(position,1.); vP=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }`, fragmentShader: `precision highp float; varying float vS; varying vec3 vN,vP,vL; uniform float uFade,uTime,uHot; uniform vec2 uSize; ${STUDIO}
      void main(){ vec2 k=abs(vL.xy)-uSize*.5+.25; if(abs(vL.z-.06)<.004&&length(max(k,0.))-.25>0.) discard; vec3 V=normalize(cameraPosition-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N; vec3 R=reflect(-V,N); float ph=dot(N,vec3(1.3,.9,.4))+vS*.6+uTime*.05; vec3 sp=.5+.5*cos(6.28318*(ph+vec3(0.,.33,.67))); vec3 film=mix(vec3(.42,.16,1.),sp,.35);
        vec3 c=film*film*(.10+.22*vS)+film*studio(R,.10,vec3(.6,.35,1.))*.85+film*uHot*1.4; gl_FragColor=vec4(toSrgb(aces(c)),uFade); }` }));
    const mesh = new InstancedMesh(tri, mat, n);
    mesh.frustumCulled = false;
    x.rig.add(mesh);
    const parts = Array.from({ length: n }, (_, i) => {
      const cell = i >> 1;
      const cx = (cell % cols) - cols / 2 + 0.5;
      const cy = Math.floor(cell / cols) - rows / 2 + 0.5;
      const a = Math.random() * Math.PI * 2;
      const r = 1.7 + Math.random() * 2.3;
      const delay = 1.5 + 1.7 * clamp01(Math.hypot(cx / cols, cy / rows) * 0.9 + Math.random() * 0.35);
      return { home: new Vector3(cx * w, cy * h, 0.06), flip: i & 1, a, r, y: (Math.random() - 0.5) * 6.4, sp: 0.5 + Math.random() * 0.7, delay, axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), tw: 2 + Math.random() * 4 };
    });
    const from = new Vector3();
    const q = new Quaternion();
    const q0 = new Quaternion();
    const zf = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI);
    const id = new Quaternion();
    const m = new Matrix4();
    const one = new Vector3();
    return {
      pose(c) {
        const born = ramp(c, 0.2, 1.2);
        parts.forEach((b, i) => {
          const t = inOut(ramp(c, b.delay, b.delay + 1.0));
          const a = b.a + c * b.sp * (1.2 + 1.4 * ramp(c, 0.5, 2.5));
          from.set(Math.cos(a) * b.r, b.y + Math.sin(c * 0.8 + b.a) * 0.3, Math.sin(a) * b.r - 0.6).lerp(b.home, t);
          q.setFromAxisAngle(b.axis, b.tw * c * (1 - t)).slerp(id, t);
          q0.copy(q);
          if (b.flip) q0.multiply(zf);
          one.setScalar(born * (1 - 0.35 * (1 - t)));
          m.compose(from, q0, one);
          mesh.setMatrixAt(i, m);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mat.uniforms.uHot.value = ramp(c, 3.9, 4.5);
        mat.uniforms.uFade.value = 1 - ramp(c, 4.5, 4.85);
        mesh.visible = c < 4.85;
        const slam = ramp(c, 4.5, 4.62);
        return { show: c >= 4.42, pos: [0, 0, Math.sin(slam * Math.PI) * 0.35], rot: [0, 0.35 * (1 - ease(ramp(c, 2.6, 4.5))), 0], lit: 0.05 + slam * settle(c, 4.5, 6.3) * 1.05, beams: 0.35 + 0.35 * ramp(c, 3, 4.4) + 0.5 * slam, shake: c > 4.5 ? Math.exp(-(c - 4.5) * 6) : ramp(c, 3.9, 4.5) * 0.08 };
      },
      dispose() {
        mesh.dispose();
        dispose();
      },
    };
  },
};

export const ACTS: Record<ActName, Act> = { spin, fracture, stream, flashes, pass, volley, assemble };
