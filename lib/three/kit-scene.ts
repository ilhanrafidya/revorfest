import {
  ACESFilmicToneMapping,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  CanvasTexture,
  Raycaster,
  Scene,
  TorusGeometry,
  Vector2,
  type Object3D,
} from "three";
import { KIT_ORDER, type Kit } from "@/lib/kits";
import { clothMaterial, loadCloth, loadShirt, weave } from "./shirt";
import { createStage } from "./stage";
import { studioLight } from "./studio";
import { tickerMaterial, tickerTexture } from "./ticker";
import { createTilt } from "./tilt";

export type KitStage = { wear: (k: Kit) => void; dispose: () => void };
const LED: Record<Kit, string> = { home: "#ffffff", away: "#d7ff3a", third: "#aeb3ff" };
const PLACE = {
  front: { x: 0, z: 0, s: 1.62, dim: 1, yaw: 0 },
  left: { x: -1.28, z: -1.5, s: 1.3, dim: 0.26, yaw: 0.5 },
  right: { x: 1.28, z: -1.5, s: 1.3, dim: 0.26, yaw: -0.5 },
};

/** The three club shirts. The one in front turns with your finger; the others wait behind it. */
export function mountKits(
  host: HTMLElement,
  p: { kit: Kit; player: { name: string; number: number | null } | null; low?: boolean; onPick: (k: Kit) => void; onReady?: () => void; onFail?: () => void },
): KitStage {
  let kit = p.kit;
  let turnTo: (k: Kit) => void = () => {};
  const stage = createStage(
    host,
    ({ renderer, canvas, wake }) => {
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      const scene = new Scene();
      const camera = new PerspectiveCamera(20, 1, 0.5, 40);
      const junk: { dispose: () => void }[] = [];
      const keep = <T extends { dispose: () => void }>(x: T) => (junk.push(x), x);
      const env = keep(studioLight(renderer, "#8fa4d8"));
      scene.environment = env.map;
      scene.environmentIntensity = 0.42;
      const key = new DirectionalLight("#fff3e2", 2.6);
      key.position.set(-3, 5, 5);
      const rim = new DirectionalLight("#9db4ff", 1.7);
      rim.position.set(4, 2, -4);
      scene.add(key, rim);
      const tilt = createTilt(canvas, wake, { snap: Math.PI, maxPitch: 0.16 });

      // what it stands over: a dark disc with a steel edge, and the words on a ring of glass
      const FLOOR = -1.02;
      const disc = new Mesh(keep(new CylinderGeometry(0.98, 1.0, 0.09, 96)), keep(new MeshPhysicalMaterial({ color: "#101116", metalness: 0.6, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.2 })));
      disc.position.y = FLOOR - 0.05;
      const edge = new Mesh(keep(new TorusGeometry(0.985, 0.011, 8, 120)), keep(new MeshPhysicalMaterial({ color: "#b9bcc6", metalness: 1, roughness: 0.2 })));
      edge.rotation.x = Math.PI / 2;
      edge.position.y = FLOOR;
      const uT = { value: 0 };
      const led = new Color(LED[kit]);
      const ring = new Mesh(keep(new CylinderGeometry(1.2, 1.2, 0.17, 120, 1, true)), keep(tickerMaterial(keep(tickerTexture()), uT, led)));
      ring.position.y = FLOOR + 0.12;
      ring.renderOrder = 5;
      const dot = document.createElement("canvas");
      dot.width = dot.height = 128;
      const x = dot.getContext("2d")!;
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(0,0,0,.9)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      const shade = new Mesh(keep(new PlaneGeometry(1.5, 0.9)), keep(new MeshBasicMaterial({ map: keep(new CanvasTexture(dot)), transparent: true, depthWrite: false })));
      shade.rotation.x = -Math.PI / 2;
      shade.position.y = FLOOR + 0.002;
      scene.add(disc, edge, ring, shade);

      type Rail = { kit: Kit; root: Group; mats: MeshPhysicalMaterial[]; dim: number; yaw: number };
      const rails: Rail[] = [];
      const spot = (k: Kit) => {
        const n = KIT_ORDER.length;
        const d = (KIT_ORDER.indexOf(k) - KIT_ORDER.indexOf(kit) + n) % n;
        return d === 0 ? PLACE.front : d === 1 ? PLACE.right : PLACE.left;
      };
      let gone = false;
      let spin = 0; // extra turn while a new shirt comes forward
      let settle = 0;
      const size = p.low ? 512 : 896;
      (async () => {
        const [shape, ...cloth] = await Promise.all([loadShirt(!!p.low), ...KIT_ORDER.map((k) => loadCloth(k, size))]);
        if (gone) return;
        keep(shape.front);
        keep(shape.back);
        const knit = p.low ? null : keep(weave());
        KIT_ORDER.forEach((k, i) => {
          const a = keep(clothMaterial(keep(cloth[i].front()), knit));
          const b = keep(clothMaterial(keep(cloth[i].back({ number: p.player?.number ?? null, name: p.player?.name ?? "Revorfest" })), knit));
          const root = new Group();
          root.add(new Mesh(shape.front, a), new Mesh(shape.back, b));
          const at = spot(k);
          root.position.set(at.x, 0, at.z);
          root.scale.setScalar(at.s);
          root.userData.kit = k;
          scene.add(root);
          rails.push({ kit: k, root, mats: [a, b], dim: at.dim, yaw: at.yaw });
        });
        await renderer.compileAsync(scene, camera).catch(() => {});
        if (gone) return;
        settle = 1.5;
        wake();
        requestAnimationFrame(() => requestAnimationFrame(() => !gone && p.onReady?.()));
      })().catch((e) => {
        console.error(e);
        if (!gone) p.onFail?.();
      });

      turnTo = () => {
        spin = Math.PI * 2;
        settle = 2.2;
        const half = Math.round(tilt.yaw / Math.PI); // a new shirt always arrives showing its front
        if (half % 2) tilt.spin(half > 0 ? -0.5 : 0.5);
        wake();
      };

      const ray = new Raycaster();
      let press: { x: number; y: number; t: number } | null = null;
      const down = (e: PointerEvent) => (press = { x: e.clientX, y: e.clientY, t: e.timeStamp });
      const up = (e: PointerEvent) => {
        const q = press;
        press = null;
        if (!q || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 8 || e.timeStamp - q.t > 500) return;
        const b = canvas.getBoundingClientRect();
        ray.setFromCamera(new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
        let o: Object3D | null = ray.intersectObjects(rails.map((r) => r.root), true)[0]?.object ?? null;
        while (o && !o.userData.kit) o = o.parent;
        if (!o) return;
        if (o.userData.kit === kit) tilt.spin(0.5); // turn it round
        else p.onPick(o.userData.kit as Kit);
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointerup", up);

      return {
        scene,
        camera,
        update(dt, t) {
          uT.value = t * 1.6;
          settle -= dt;
          tilt.step(dt, t);
          const k = 1 - Math.exp(-dt * 5);
          spin *= 1 - k;
          led.lerp(new Color(LED[kit]), k);
          for (const r of rails) {
            const at = spot(r.kit);
            const front = at === PLACE.front;
            r.root.position.x += (at.x - r.root.position.x) * k;
            r.root.position.z += (at.z - r.root.position.z) * k;
            r.root.position.y = front ? Math.sin(t * 1.1) * 0.014 : 0;
            r.root.scale.setScalar(r.root.scale.x + (at.s - r.root.scale.x) * k);
            r.dim += (at.dim - r.dim) * k;
            r.yaw += (at.yaw - r.yaw) * k;
            r.root.rotation.set(front ? tilt.pitch : 0, r.yaw + (front ? tilt.yaw - spin : 0), 0);
            for (const m of r.mats) m.color.setScalar(r.dim);
          }
          return true; // the words keep running while this is on screen
        },
        resize(w, h) {
          const tan = Math.tan((camera.fov * Math.PI) / 360);
          const d = Math.max(2.42 / 2 / tan, 2.72 / 2 / tan / (w / h));
          camera.position.set(0, 0.5, d);
          camera.lookAt(0, -0.14, 0);
        },
        dispose() {
          gone = true;
          tilt.dispose();
          canvas.removeEventListener("pointerdown", down);
          canvas.removeEventListener("pointerup", up);
          junk.forEach((j) => j.dispose());
        },
      };
    },
    { low: p.low, maxDpr: 2, touchAction: "pan-y", onFail: p.onFail },
  );
  return {
    wear(k) {
      if (k === kit) return;
      kit = k;
      turnTo(k);
      stage.wake();
    },
    dispose: () => stage.dispose(),
  };
}
