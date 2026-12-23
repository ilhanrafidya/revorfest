import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
} from "three";
import type { Kit } from "@/lib/kits";
import { cue, cuesFor, hush, startShow } from "@/lib/sound";
import { ACTS, ease, ramp, type ActName, type ActRun } from "./acts";
import { buildCard, SIZE, type Card3D } from "./card";
import { fitCard } from "./card-scene";
import type { CardFace } from "./card-texture";
import { createStage } from "./stage";
import { createTilt, type Tilt } from "./tilt";

const TINT = { default: ["#dfe8ff", "#4d7cff"], gold: ["#ffe2ab", "#ff9d2e"], violet: ["#d9ccff", "#7c3aed"], weak: ["#ff8a78", "#ff1e10"] } as const;

const BEAM_V = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const BEAM_F = `precision highp float; varying vec2 vUv; uniform vec3 uC; uniform float uOn,uTime,uSeed;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ float y=1.-vUv.y; float w=mix(.05,.5,y); float x=abs(vUv.x-.5);
  float core=exp(-pow(x/(w*.42),2.)*2.2); float haze=.62+.38*n(vec2(vUv.x*5.+uSeed,y*4.-uTime*.22))*n(vec2(vUv.x*11.-uTime*.1,y*9.+uSeed))*2.2;
  float a=core*haze*smoothstep(1.,.25,y)*(.35+.65*smoothstep(0.,.06,y))*uOn; gl_FragColor=vec4(uC*a,a); }`;
const FLOOR_F = `precision highp float; varying vec2 vUv; uniform vec3 uC; uniform float uOn,uSlam;
void main(){ vec2 p=(vUv-.5)*vec2(1.,1.); float r=length(p*vec2(2.1,3.4)); float pool=exp(-r*r*3.2)*uOn;
  float ring=exp(-pow((length(p*vec2(2.1,2.1))-uSlam*1.25)*9.,2.))*(1.-uSlam)*step(.001,uSlam);
  vec3 c=vec3(.006,.006,.009)+uC*(pool*.20+ring*.55); float edge=smoothstep(1.05,.3,length(p)*2.); gl_FragColor=vec4(c*edge,edge*.80); }`;
const VEIL_F = `precision highp float; varying vec2 vUv; void main(){ float d=(1.-vUv.y)*8.; gl_FragColor=vec4(0.,0.,0.,mix(.52,1.,smoothstep(0.,1.15,d))); }`;
const DUST_V = `attribute vec4 aSeed; uniform float uTime,uPx,uBurst; varying float vA; varying float vHot;
void main(){ vec3 p=position; float s=aSeed.w;
  if(s<.5){ p.y+=mod(uTime*(.05+.12*aSeed.x)+aSeed.y*6.,6.)-3.; p.x+=sin(uTime*.3+aSeed.z*6.28)*.25; vA=.32*(.4+.6*aSeed.x)*(.6+.4*sin(uTime*2.+aSeed.z*20.)); vHot=0.; }
  else { float t=uBurst*2.6; vec3 v=normalize(aSeed.xyz-.5)*(1.6+5.2*fract(aSeed.x*7.31))*vec3(1.,.95,.6)+vec3(0.,1.5,.9); p=vec3(normalize(aSeed.xy-.5)*vec2(1.35,2.3),.1)+v*(1.-exp(-t*1.7))/1.7+vec3(0.,-1.15,0.)*t*t; vA=step(.0001,uBurst)*smoothstep(1.,.25,uBurst); vHot=1.; }
  vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*(s<.5?.030+.045*aSeed.y:.045+.075*aSeed.y)/-mv.z; }`;
const DUST_F = `precision highp float; uniform vec3 uC; varying float vA; varying float vHot; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,d); a*=a*vA; gl_FragColor=vec4(mix(uC,vec3(1.),vHot*.45)*a*(1.+vHot*1.6),a); }`;

export type Walkout = { skip: () => void; gyro: (on: boolean) => void; dispose: () => void };

/** The stage every award shares: beams, dust, a mirror floor and a camera. What happens on it is the act. */
export function mountWalkout(
  host: HTMLElement,
  p: {
    face: CardFace;
    photo: string | null;
    kit: Kit;
    act?: ActName;
    /** the number the award counts (goals, matches…) */
    count?: number;
    /** skip the show: the card is simply there */
    still?: boolean;
    /** 0..1 while the act counts up, null before and after */
    onCount?: (k: number | null) => void;
    low?: boolean; /** px kept free for the page's own text */ pad?: { top: number; bottom: number }; onReady?: () => void; onReveal?: () => void; onDone?: () => void; onFail?: () => void;
  },
): Walkout {
  const name = p.act ?? "spin";
  const act = ACTS[name];
  const [warm, deep] = p.face.tone ? [`#${new Color(p.face.tone).lerp(new Color("#ffffff"), 0.35).getHexString()}`, p.face.tone] : TINT[p.face.finish];
  let card: Card3D | null = null;
  let tilt: Tilt | null = null;
  let gone = false;
  let run: ActRun | null = null;
  let clock = p.still ? act.done + 3 : 0; // the show's own time: it waits for the card to be built
  let counted: number | null = null;
  let slammed = false;
  let finished = false;
  let wakeStage = () => {};
  // the sound runs on the show's own clock, so picture and sound can't drift apart
  let cues = p.still ? [] : cuesFor(name, p.count);
  let sounding = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.6, 80);
  const junk: { dispose: () => void }[] = [];
  const uTime = { value: 0 };

  const stage = createStage(
    host,
    ({ renderer, canvas, wake }) => {
      wakeStage = wake;
      tilt = createTilt(canvas, wake);
      const add = (g: BufferGeometry, m: ShaderMaterial) => {
        junk.push(g, m);
        return new Mesh<BufferGeometry, ShaderMaterial>(g, m);
      };
      const glow = { transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true };
      const beams = [-1, 0, 1].map((side) => {
        const m = add(
          new PlaneGeometry(5.2, 12),
          new ShaderMaterial({ ...glow, vertexShader: BEAM_V, fragmentShader: BEAM_F, uniforms: { uC: { value: new Color(side ? deep : warm) }, uOn: { value: 0 }, uTime, uSeed: { value: side * 3.7 + 9 } } }),
        );
        m.geometry.translate(0, -6, 0); // hinge at the lamp
        m.position.set(side * 3.1, 7.2, side ? -1.6 : -2.6);
        scene.add(m);
        return { m, side };
      });

      const floor = add(
        new PlaneGeometry(16, 12),
        new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: BEAM_V, fragmentShader: FLOOR_F, uniforms: { uC: { value: new Color(warm) }, uOn: { value: 0 }, uSlam: { value: 0 } } }),
      );
      floor.rotation.x = -Math.PI / 2;
      const floorY = -SIZE.y / 2 - 0.42;
      floor.position.set(0, floorY, -0.6);
      floor.renderOrder = 2;
      scene.add(floor);

      // the reflection fades out within a hand's width of the floor
      const veil = add(new PlaneGeometry(14, 8), new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, vertexShader: BEAM_V, fragmentShader: VEIL_F }));
      veil.position.set(0, floorY - 4, 0.9);
      veil.renderOrder = 1;
      scene.add(veil);

      const nDust = p.low ? 90 : 180;
      const nSpark = p.low ? 160 : 340;
      const pos = new Float32Array((nDust + nSpark) * 3);
      const seed = new Float32Array((nDust + nSpark) * 4);
      for (let i = 0; i < nDust + nSpark; i++) {
        pos.set([(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.6) * 5], i * 3);
        seed.set([Math.random(), Math.random(), Math.random(), i < nDust ? 0 : 1], i * 4);
      }
      const dustGeo = new BufferGeometry();
      dustGeo.setAttribute("position", new BufferAttribute(pos, 3));
      dustGeo.setAttribute("aSeed", new BufferAttribute(seed, 4));
      const dustMat = new ShaderMaterial({ ...glow, vertexShader: DUST_V, fragmentShader: DUST_F, uniforms: { uC: { value: new Color(warm) }, uTime, uPx: { value: 1000 }, uBurst: { value: 0 } } });
      junk.push(dustGeo, dustMat);
      const dust = new Points(dustGeo, dustMat);
      dust.frustumCulled = false;
      dust.renderOrder = 3;
      scene.add(dust);

      const rig = new Group(); // the card, plus its reflection under the floor
      scene.add(rig);
      const mirror = new Group();
      mirror.position.y = floorY * 2;
      mirror.scale.y = -1;
      scene.add(mirror);

      const root = new Group(); // props that don't move with the card
      scene.add(root);
      const build = async () => {
        const made = await act.start({ renderer, root, rig, face: p.face, photo: p.photo, kit: p.kit, low: !!p.low, count: p.count ?? 0, uTime, warm: new Color(warm), deep: new Color(deep), floorY });
        let c = made.cards?.[0];
        if (!c) {
          const own = await buildCard(renderer, p.face, p.photo, p.kit);
          const end = made.dispose;
          made.dispose = () => (own.dispose(), end());
          rig.add(own.group);
          c = own;
        }
        if (gone) return made.dispose();
        mirror.add(c.group.clone());
        run = made;
        card = c;
        await renderer.compileAsync(scene, camera).catch(() => {});
        if (gone) return;
        p.onReady?.();
        wake();
      };
      build().catch((e) => {
        console.error(e);
        if (!gone) p.onFail?.();
      });

      let far = 10;
      return {
        scene,
        camera,
        update(dt, t) {
          uTime.value = t;
          let moving = true;
          if (card) clock += dt;
          const c = clock;
          if (card && cues.length) {
            if (!sounding) sounding = (startShow(name), true);
            while (cues.length && c >= cues[0][0]) cue(cues.shift()![1], name);
          }
          const T = act;
          const on = ramp(c, 0.25, 0.95);
          const slam = ramp(c, T.slam, T.slam + 0.16);
          const after = ramp(c, T.slam, T.done);
          if (!slammed && card && c >= T.slam) {
            slammed = true;
            p.onReveal?.();
          }
          if (!finished && card && c >= T.done) {
            finished = true;
            p.onDone?.();
          }
          if (T.count && p.onCount && card) {
            const k = c < T.count[0] || c >= T.slam ? null : ramp(c, T.count[0], T.count[1]);
            if (k !== counted) p.onCount((counted = k));
          }

          const pose = run?.pose(c, dt);
          const lights = pose?.beams ?? 1;
          for (const { m, side } of beams) {
            m.rotation.z = side * (0.62 - 0.2 * ease(ramp(c, 0.3, T.slam))) + Math.sin(t * 0.5 + side * 2) * 0.035;
            m.material.uniforms.uOn.value = on * lights * (side ? 0.3 : 0.16 * ramp(c, 0.9, 1.8)) * (1 + slam * (1 - after) * 2.4 + slam * 0.55);
          }
          floor.material.uniforms.uOn.value = on * 0.5 * (0.4 + 0.6 * lights) + slam * 0.8;
          floor.material.uniforms.uSlam.value = after;
          dustMat.uniforms.uBurst.value = slam ? Math.min((c - T.slam) / 2.6, 1) : 0;

          if (card && pose) {
            moving = tilt!.step(dt, finished ? t : 0);
            const mine = ramp(c, T.slam, T.slam + 0.5); // how much the viewer's own tilt counts
            const [rx, ry, rz] = pose.rot ?? [0, 0, 0];
            rig.position.set(...(pose.pos ?? [0, 0, 0]));
            rig.rotation.set(rx + tilt!.pitch * mine, ry + tilt!.yaw * mine, rz);
            if (!run!.cards) card.group.visible = pose.show ?? true;
            const twin = mirror.children[0];
            twin.visible = pose.show ?? (!run!.cards || slam > 0);
            twin.position.copy(rig.position);
            twin.rotation.copy(rig.rotation);
            for (const x of run!.cards ?? [card]) {
              x.lit(pose.lit);
              x.flash(after);
              x.sync(camera, t);
            }
          }
          const knock = (pose?.shake ?? (slam ? Math.exp(-(c - T.slam) * 7) : 0)) * 0.07;
          camera.position.set(Math.sin(c * 47) * knock, 0.12 + Math.cos(c * 53) * knock, far * (1.12 - 0.12 * ease(ramp(c, 0, T.done))));
          camera.lookAt(0, -0.12, 0);
          camera.updateMatrixWorld();
          return moving || clock < act.done + 34; // dust and beams drift for a while, then the scene rests
        },
        resize(w, h) {
          const pad = p.pad ?? { top: 0, bottom: 0 };
          const free = Math.max(h - pad.top - pad.bottom, h * 0.4);
          far = fitCard(camera, 1.3, h / free);
          // slide the picture so the card sits in the free part of the screen
          camera.setViewOffset(w, h, 0, (pad.bottom - pad.top) / 2, w, h);
          const half = Math.tan((camera.fov * Math.PI) / 360) * far * camera.aspect;
          for (const b of beams) b.m.position.x = b.side * Math.min(3.1, half * 1.05);
          dustMat.uniforms.uPx.value = renderer.getPixelRatio() * h * 2;
        },
        dispose() {
          gone = true;
          tilt?.dispose();
          run?.dispose();
          junk.forEach((j) => j.dispose());
        },
      };
    },
    { low: p.low, maxDpr: 2, onFail: p.onFail },
  );

  return {
    skip() {
      if (clock < act.slam) {
        clock = act.slam;
        cues = cues.filter(([at]) => at >= act.slam);
        if (sounding) startShow(name); // cuts whatever was still building up
      }
      wakeStage();
    },
    gyro: (on) => tilt?.gyro(on),
    dispose: () => {
      cues = [];
      if (sounding) hush();
      stage.dispose();
    },
  };
}
