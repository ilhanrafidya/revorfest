import { ACESFilmicToneMapping, AdditiveBlending, Color, Group, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SpotLight, type MeshPhysicalMaterial } from "three";
import { createStage } from "./stage";
import { studioLight } from "./studio";
import { createTilt, type Tilt } from "./tilt";
import { buildTrophy, type TrophyKind } from "./trophies";

export type TrophyItem = { kind: TrophyKind; plaque: [string, string] };
export type TrophyStage = { go: (i: number) => void; dispose: () => void };

const GAP = 4.1;
const QUAD = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
/** Smoked glass: hides most of the mirrored trophy, catches a pool of light. */
const GLASS = `precision highp float; varying vec2 vUv; uniform vec3 uC; void main(){ vec2 p=(vUv-.5)*vec2(30.,44.); float r=length(p*vec2(.62,1.)); float pool=exp(-r*r*.22);
  float fade=smoothstep(.0,.55,abs(p.y)/7.); vec3 c=vec3(.006,.006,.010)+uC*pool*.07; gl_FragColor=vec4(c,mix(.80,1.,fade)); }`;
const CONE = `precision highp float; varying vec2 vUv; uniform vec3 uC; void main(){ float y=1.-vUv.y; float x=abs(vUv.x-.5)/mix(.07,.42,y); float a=exp(-x*x*2.4)*smoothstep(1.,.1,y)*.13; gl_FragColor=vec4(uC*a,a); }`;

/** A row of trophies on dark glass: swipe between them, turn the one in front, pinch to look closer. */
export function mountTrophies(
  host: HTMLElement,
  p: { items: TrophyItem[]; start?: number; low?: boolean; pad?: { top: number; bottom: number }; onReady?: () => void; onFail?: () => void },
): TrophyStage {
  let index = p.start ?? 0;
  let x = index * GAP;
  let yaw0 = 0; // each trophy starts face-on
  let zoom = 1;
  let zoomTo = 1;
  let tilt: Tilt | null = null;
  let wakeStage = () => {};

  const stage = createStage(
    host,
    ({ renderer, canvas, wake }) => {
      wakeStage = wake;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.type = PCFShadowMap;
      tilt = createTilt(canvas, wake, { snap: 0.0001, maxPitch: 0.22 });
      const scene = new Scene();
      const camera = new PerspectiveCamera(27, 1, 0.1, 80);
      const env = studioLight(renderer, "#7a5cff");
      scene.environment = env.map;
      const junk: { dispose: () => void }[] = [env];

      const key = new SpotLight("#fff1dc", 160, 22, 0.42, 0.7, 2);
      key.position.set(2.2, 8, 4.5);
      key.castShadow = !p.low;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0004;
      key.shadow.radius = 5;
      scene.add(key, key.target);

      const spots = p.items.map((it, i) => {
        const t = buildTrophy(it.kind, it.plaque);
        junk.push(t);
        const holder = new Group();
        holder.position.x = i * GAP;
        holder.add(t.group);
        t.group.traverse((o) => (o as Mesh).isMesh && !p.low && ((o as Mesh).receiveShadow = true));
        const twin = t.group.clone();
        twin.traverse((o) => (o.castShadow = o.receiveShadow = false));
        const mirror = new Group();
        mirror.scale.y = -1;
        mirror.add(twin);
        holder.add(mirror);
        const tint = new Color(it.kind === "potw" || it.kind === "boot" ? "#ffcf8a" : "#a78bfa");
        const cone = new Mesh(new PlaneGeometry(5, 7.5), new ShaderMaterial({ vertexShader: QUAD, fragmentShader: CONE, uniforms: { uC: { value: tint } }, transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true }));
        cone.position.set(0, 3.7, -1.1);
        holder.add(cone);
        junk.push(cone.geometry, cone.material);
        scene.add(holder);
        return { front: t.group, twin };
      });

      const glass = new Mesh(new PlaneGeometry(30, 44), new ShaderMaterial({ vertexShader: QUAD, fragmentShader: GLASS, uniforms: { uC: { value: new Color("#c9b8ff") } }, transparent: true }));
      glass.rotation.x = -Math.PI / 2;
      glass.renderOrder = 1;
      scene.add(glass);
      junk.push(glass.geometry, glass.material);

      // pinch and wheel
      const touch = new Map<number, [number, number]>();
      let span = 0;
      const spread = () => {
        const [a, b] = [...touch.values()];
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
      };
      const set = (z: number) => {
        zoomTo = Math.min(Math.max(z, 1), 2.4);
        wake();
      };
      const down = (e: PointerEvent) => {
        touch.set(e.pointerId, [e.clientX, e.clientY]);
        if (touch.size === 2) span = spread() / zoomTo;
      };
      const move = (e: PointerEvent) => {
        if (!touch.has(e.pointerId)) return;
        touch.set(e.pointerId, [e.clientX, e.clientY]);
        if (touch.size === 2 && span) set(spread() / span);
      };
      const up = (e: PointerEvent) => {
        touch.delete(e.pointerId);
        span = 0;
      };
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        set(zoomTo * Math.exp(-e.deltaY * 0.0014));
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      canvas.addEventListener("wheel", wheel, { passive: false });

      let far = 9;
      return {
        scene,
        camera,
        update(dt, t) {
          const moving = tilt!.step(dt, t);
          const k = 1 - Math.exp(-dt * 6.5);
          x += (index * GAP - x) * k;
          zoom += (zoomTo - zoom) * k;
          spots.forEach((s, i) => {
            const on = i === index;
            const goal = on ? tilt!.yaw - yaw0 + 0.1 : 0.1;
            s.front.rotation.y += (goal - s.front.rotation.y) * (on ? 1 - Math.exp(-dt * 40) : k);
            s.twin.rotation.y = s.front.rotation.y;
          });
          key.position.x = x + 2.2;
          key.target.position.set(x, 1.4, 0);
          glass.position.x = x;
          const look = 1.42 + (zoom - 1) * 0.55;
          camera.position.set(x, look + 0.75 - tilt!.pitch * 4.2, far / zoom);
          camera.lookAt(x, look, 0);
          return moving || Math.abs(index * GAP - x) > 0.002 || Math.abs(zoomTo - zoom) > 0.002;
        },
        resize(w, h) {
          const pad = p.pad ?? { top: 0, bottom: 0 };
          const free = Math.max(h - pad.top - pad.bottom, h * 0.4);
          const tan = Math.tan((camera.fov * Math.PI) / 360);
          far = Math.max((3.75 * (h / free)) / 2 / tan, 3.0 / 2 / tan / camera.aspect);
          camera.setViewOffset(w, h, 0, (pad.bottom - pad.top) / 2, w, h);
        },
        dispose() {
          tilt?.dispose();
          canvas.removeEventListener("wheel", wheel);
          junk.forEach((d) => d.dispose());
        },
      };
    },
    { low: p.low, maxDpr: 2, shadows: !p.low, onReady: p.onReady, onFail: p.onFail },
  );
  return {
    go(i) {
      yaw0 = tilt?.yaw ?? 0;
      index = Math.min(Math.max(i, 0), p.items.length - 1);
      zoomTo = 1;
      wakeStage();
    },
    dispose: () => stage.dispose(),
  };
}
