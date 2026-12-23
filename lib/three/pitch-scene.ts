import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";
import type { Kit } from "@/lib/kits";
import { inflateJersey, type JerseyMesh } from "./jersey";
import { BEAM_FRAG, CROWD_FRAG, GRASS_FRAG, LAMP_FRAG, LED_FRAG, RING_FRAG, WORLD_VERT } from "./pitch-glsl";
import { createStage } from "./stage";

export type PitchState = {
  kit: Kit;
  slots: { x: number; y: number; id: string | null; number: number | null; warn: boolean }[];
  focus: number | null;
};
export type View = "tactical" | "broadcast";
export type PitchStage = {
  set: (s: PitchState) => void;
  view: (v: View) => void;
  /** Slot under a screen point (page coordinates), or null. Lights it up while dragging. */
  aim: (from: number, x: number, y: number) => number | null;
  drop: () => void;
  dispose: () => void;
};

const HALF = new Vector2(3.4, 5.25); // 68 × 105 m, 1 unit = 10 m
const LOOK: Record<Kit, { a: string; b: string; led: string; num: string; edge: string }> = {
  home: { a: "#e9e9ee", b: "#17171b", led: "#f5f5f7", num: "#ffffff", edge: "#050506" },
  away: { a: "#1f56c4", b: "#b9dc2c", led: "#d7ff3a", num: "#d7ff3a", edge: "#0a1d4d" },
  third: { a: "#232a86", b: "#0c0e24", led: "#8f96ff", num: "#ffffff", edge: "#0b0d22" },
};
const VIEWS: Record<View, { az: number; el: number; dist: number; y: number }> = {
  tactical: { az: 0, el: 0.92, dist: 21.6, y: 0.35 },
  broadcast: { az: 0.2, el: 0.42, dist: 20.4, y: 0.8 },
};
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Rounded-rectangle ring around the pitch, the same number of points at any offset. */
function ring(off: number): Vector2[] {
  const r = 0.9 + off;
  const hx = HALF.x + off - r;
  const hz = HALF.y + off - r;
  const out: Vector2[] = [];
  const corner = [[hx, hz, 0], [-hx, hz, 1], [-hx, -hz, 2], [hx, -hz, 3]] as const;
  corner.forEach(([cx, cz, q], n) => {
    for (let i = 0; i <= 8; i++) {
      const a = (q + i / 8) * (Math.PI / 2);
      out.push(new Vector2(cx + Math.cos(a) * r, cz + Math.sin(a) * r));
    }
    const next = corner[(n + 1) % 4];
    const a = ((q + 1) * Math.PI) / 2;
    const from = out[out.length - 1];
    const to = new Vector2(next[0] + Math.cos(a) * r, next[1] + Math.sin(a) * r);
    for (let i = 1; i < 12; i++) out.push(from.clone().lerp(to, i / 12));
  });
  out.push(out[0].clone());
  return out;
}
/** A band between two rings; u runs in `per` cells per unit of length. */
function band(o0: number, y0: number, o1: number, y1: number, per: number) {
  const a = ring(o0);
  const b = ring(o1);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let len = 0;
  const acc = a.map((p, i) => (i ? (len += (p.distanceTo(a[i - 1]) + b[i].distanceTo(b[i - 1])) / 2) : 0));
  const total = Math.round(len * per);
  a.forEach((p, i) => {
    const u = (acc[i] / len) * total;
    pos.push(p.x, y0, p.y, b[i].x, y1, b[i].y);
    uv.push(u, 0, u, 1);
    if (i < a.length - 1) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return { g, total };
}

function ledTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 64;
  const x = c.getContext("2d")!;
  x.fillStyle = "#000";
  x.fillRect(0, 0, 1024, 64);
  x.fillStyle = "#fff";
  x.font = `800 44px ${getComputedStyle(document.body).fontFamily}`;
  x.textBaseline = "middle";
  x.textAlign = "center";
  x.fillText("REVORFEST", 256, 35);
  x.fillText("#WEAREREVORFEST", 768, 35);
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function numberTexture(n: number, kit: Kit) {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 128;
  const x = c.getContext("2d")!;
  x.font = `800 112px ${getComputedStyle(document.body).fontFamily}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.lineJoin = "round";
  x.lineWidth = 14;
  x.strokeStyle = LOOK[kit].edge;
  x.strokeText(String(n), 80, 68, 150);
  x.fillStyle = LOOK[kit].num;
  x.fillText(String(n), 80, 68, 150);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Actor = { root: Group; shirt: Mesh; decal: Mesh; number: number; slot: number; scale: number };

/**
 * The stadium view. It never rebuilds on new data: players glide to their new spots.
 * `project` reports where every slot sits on screen, so the page can put real buttons there.
 */
export function mountPitch(
  host: HTMLElement,
  p: { state: PitchState; low?: boolean; project: (slot: number, x: number, y: number, depth: number) => void; onReady?: () => void; onFail?: () => void },
): PitchStage {
  let state = p.state;
  let view: View = "tactical";
  let wakeStage = () => {};
  let api: { sync: () => void; pick: (x: number, y: number) => Vector3 | null } | null = null;
  let aimed: number | null = null;
  let lifted: { slot: number; at: Vector3 } | null = null;

  const slotPos = (i: number) => {
    const s = state.slots[i];
    return new Vector3(((s.x - 50) / 50) * HALF.x * 0.92, 0, -((s.y - 50) / 50) * HALF.y * 0.93);
  };

  const stage = createStage(
    host,
    ({ renderer, canvas, wake }) => {
      wakeStage = wake;
      renderer.toneMapping = ACESFilmicToneMapping;
      canvas.style.cursor = "grab";
      const scene = new Scene();
      const camera = new PerspectiveCamera(25, 1, 0.1, 120);
      const junk: { dispose: () => void }[] = [];
      const keep = <T extends { dispose: () => void }>(x: T) => (junk.push(x), x);
      const uTime = { value: 0 };
      const uCam = { value: camera.position };
      const uH = { value: HALF };
      const cA = new Color(LOOK[state.kit].a);
      const cB = new Color(LOOK[state.kit].b);
      const cLed = new Color(LOOK[state.kit].led);

      const mat = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, extra: object = {}) => keep(new ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader, uniforms, ...extra }));
      const grass = new Mesh(keep(new PlaneGeometry(12, 16)), mat(GRASS_FRAG, { uGlow: { value: cLed }, uCam }));
      grass.rotation.x = -Math.PI / 2;
      scene.add(grass);

      const tier = (o0: number, y0: number, o1: number, y1: number, rows: number) => {
        const b = band(o0, y0, o1, y1, 9.5);
        keep(b.g);
        scene.add(new Mesh(b.g, mat(CROWD_FRAG, { uCam, uA: { value: cA }, uB: { value: cB }, uTime, uRows: { value: rows }, uH }, { side: 2 })));
      };
      tier(1.0, 0.22, 2.7, 1.45, 15);
      tier(2.95, 1.85, 4.9, 3.85, 19);
      const led = keep(ledTexture());
      for (const [o0, y0, o1, y1, per] of [[0.8, 0, 0.82, 0.3, 0.2], [2.86, 1.5, 2.88, 1.82, 0.2]] as const) {
        const b = band(o0, y0, o1, y1, per);
        keep(b.g);
        scene.add(new Mesh(b.g, mat(LED_FRAG, { uT: { value: led }, uTime, uA: { value: cLed }, uCam, uH }, { side: 2 })));
      }

      // goals
      const white = keep(new MeshStandardMaterial({ color: "#f4f4f6", roughness: 0.4 }));
      const net = keep(new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.1, wireframe: true, depthWrite: false }));
      for (const s of [-1, 1]) {
        const g = new Group();
        const bar = (w: number, h: number, x: number, y: number) => {
          const o = new Mesh(keep(new PlaneGeometry(w, h)), white);
          o.position.set(x, y, 0);
          g.add(o);
          const o2 = o.clone();
          o2.rotation.y = Math.PI;
          g.add(o2);
        };
        bar(0.03, 0.3, -0.37, 0.15);
        bar(0.03, 0.3, 0.37, 0.15);
        bar(0.77, 0.03, 0, 0.3);
        const n = new Mesh(keep(new PlaneGeometry(0.74, 0.42, 14, 8)), net);
        n.position.set(0, 0.15, s * 0.16);
        n.rotation.x = -s * 0.8;
        g.add(n);
        g.position.z = s * HALF.y;
        scene.add(g);
      }

      // floodlights
      const lampGeo = keep(new PlaneGeometry(4.2, 4.2));
      const beamGeo = keep(new PlaneGeometry(6.5, 10));
      beamGeo.translate(0, -5, 0);
      const glow = { transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, premultipliedAlpha: true };
      const lampMat = mat(LAMP_FRAG, {}, glow);
      const beamMat = mat(BEAM_FRAG, { uK: { value: 0.085 } }, glow);
      const lamps: { lamp: Mesh; beam: Mesh }[] = [];
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const at = new Vector3(sx * 7.6, 6.1, sz * 8.6);
          const lamp = new Mesh(lampGeo, lampMat);
          lamp.position.copy(at);
          const beam = new Mesh(beamGeo, beamMat);
          beam.position.copy(at);
          scene.add(lamp, beam);
          lamps.push({ lamp, beam });
        }
      scene.add(new HemisphereLight("#dfe8ff", "#1c4a2a", 1.25));
      for (const [x, z, k] of [[-5, 6, 2.3], [6, 4, 1.5], [0, -8, 1.3]] as const) {
        const l = new DirectionalLight("#fdfcff", k);
        l.position.set(x, 8, z);
        scene.add(l);
      }

      // slot rings
      const ringGeo = keep(new PlaneGeometry(1.15, 1.15));
      const rings = Array.from({ length: 11 }, () => {
        const m = mat(RING_FRAG, { uC: { value: new Color() }, uOn: { value: 1 }, uHot: { value: 0 }, uEmpty: { value: 0 }, uTime }, { transparent: true, depthWrite: false, premultipliedAlpha: true });
        const o = new Mesh(ringGeo, m);
        o.rotation.x = -Math.PI / 2;
        o.position.y = 0.012;
        o.renderOrder = 1;
        scene.add(o);
        return { o, m };
      });

      // shirts
      const actors = new Map<string, Actor>();
      const leaving: Actor[] = [];
      let shirt: { kit: Kit; mesh: JerseyMesh; mat: MeshStandardMaterial; decal: BufferGeometry } | null = null;
      let loading: Kit | null = null;
      let dead = false;
      let ready = false;

      const decalGeo = (j: JerseyMesh) => {
        const g = new PlaneGeometry(0.40, 0.32, 14, 10);
        const q = g.attributes.position;
        for (let i = 0; i < q.count; i++) {
          const x = q.getX(i);
          const y = q.getY(i) - 0.035;
          q.setXYZ(i, x, y, j.depth(x / 0.853 + 0.5, 0.5 - y) + 0.012);
        }
        g.computeVertexNormals();
        return g;
      };
      const dress = (a: Actor) => {
        if (!shirt) return;
        a.shirt.geometry = shirt.mesh.geometry;
        a.shirt.material = shirt.mat;
        a.decal.geometry = shirt.decal;
        const m = a.decal.material as MeshStandardMaterial;
        m.map?.dispose();
        m.map = numberTexture(a.number, shirt.kit);
        m.needsUpdate = true;
        a.root.visible = true;
      };
      const loadKit = async (kit: Kit) => {
        if (shirt?.kit === kit || loading === kit) return;
        loading = kit;
        try {
          await document.fonts?.ready;
          const mesh = await inflateJersey(kit);
          if (dead || loading !== kit) return void (mesh.geometry.dispose(), mesh.map.dispose());
          const old = shirt;
          shirt = { kit, mesh, mat: new MeshStandardMaterial({ map: mesh.map, alphaTest: 0.5, roughness: 0.62, metalness: 0.02 }), decal: decalGeo(mesh) };
          actors.forEach(dress);
          old?.mesh.geometry.dispose();
          old?.mesh.map.dispose();
          old?.mat.dispose();
          old?.decal.dispose();
          loading = null;
          wake();
          if (!ready) {
            ready = true;
            await renderer.compileAsync(scene, camera).catch(() => {});
            requestAnimationFrame(() => requestAnimationFrame(() => !dead && p.onReady?.()));
          }
        } catch {
          if (!dead && !ready) p.onFail?.();
        }
      };

      const sync = () => {
        const look = LOOK[state.kit];
        cA.set(look.a);
        cB.set(look.b);
        cLed.set(look.led);
        void loadKit(state.kit);
        const seen = new Set<string>();
        state.slots.forEach((s, i) => {
          if (!s.id) return;
          seen.add(s.id);
          let a = actors.get(s.id);
          if (!a) {
            const root = new Group();
            const body = new Mesh(undefined, white);
            const decal = new Mesh(undefined, new MeshStandardMaterial({ transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
            root.add(body, decal);
            root.visible = false;
            root.position.copy(slotPos(i));
            scene.add(root);
            a = { root, shirt: body, decal, number: s.number ?? 0, slot: i, scale: 0 };
            actors.set(s.id, a);
            dress(a);
          }
          a.slot = i;
          if (a.number !== (s.number ?? 0)) {
            a.number = s.number ?? 0;
            dress(a);
          }
        });
        for (const [id, a] of actors)
          if (!seen.has(id)) {
            actors.delete(id);
            leaving.push(a);
          }
        stir = 1.6;
        wake();
      };

      // camera
      const cam = { ...VIEWS[view], zoom: 1 };
      const goal = { ...VIEWS[view], zoom: 1 };
      let fit = 1;
      let stir = 5; // seconds of ambient motion left before the scene sleeps
      let shown = view;
      const touch = new Map<number, [number, number]>();
      let span = 0;
      const spread = () => {
        const [a, b] = [...touch.values()];
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
      };
      const down = (e: PointerEvent) => {
        touch.set(e.pointerId, [e.clientX, e.clientY]);
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = "grabbing";
        if (touch.size === 2) span = spread() / goal.zoom;
      };
      const move = (e: PointerEvent) => {
        const was = touch.get(e.pointerId);
        if (!was) return;
        touch.set(e.pointerId, [e.clientX, e.clientY]);
        if (touch.size === 1) {
          goal.az = clamp(goal.az - (e.clientX - was[0]) * 0.007, -1.25, 1.25);
          goal.el = clamp(goal.el + (e.clientY - was[1]) * 0.005, 0.3, 1.38);
        } else if (span) goal.zoom = clamp(spread() / span, 1, 2.2);
        stir = 4;
        wake();
      };
      const up = (e: PointerEvent) => {
        touch.delete(e.pointerId);
        span = 0;
        canvas.style.cursor = "grab";
      };
      const wheel = (e: WheelEvent) => {
        if (!e.ctrlKey && goal.zoom <= 1 && e.deltaY > 0) return; // let the page scroll past
        e.preventDefault();
        goal.zoom = clamp(goal.zoom * Math.exp(-e.deltaY * 0.0016), 1, 2.2);
        stir = 4;
        wake();
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      canvas.addEventListener("wheel", wheel, { passive: false });

      const ray = new Raycaster();
      const ground = new Plane(new Vector3(0, 1, 0), 0);
      const pick = (x: number, y: number) => {
        const r = canvas.getBoundingClientRect();
        ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
        return ray.ray.intersectPlane(ground, new Vector3());
      };
      api = { sync, pick };

      const v = new Vector3();
      const gold = new Color("#ffb648");
      let w = 1;
      let h = 1;
      sync();

      return {
        scene,
        camera,
        update(dt, t) {
          uTime.value = t;
          if (shown !== view) {
            shown = view;
            Object.assign(goal, VIEWS[view], { zoom: 1 });
            stir = 4;
          }
          stir -= dt;
          const k = 1 - Math.exp(-dt * 5);
          let busy = stir > 0 || touch.size > 0 || !!lifted;
          for (const key of ["az", "el", "dist", "y", "zoom"] as const) {
            const d = goal[key] - cam[key];
            cam[key] += d * k;
            if (Math.abs(d) > 0.001) busy = true;
          }
          const dist = (cam.dist * fit) / cam.zoom;
          camera.position.set(Math.sin(cam.az) * Math.cos(cam.el) * dist, Math.sin(cam.el) * dist, Math.cos(cam.az) * Math.cos(cam.el) * dist);
          camera.lookAt(0, cam.y, 0.1);
          camera.updateMatrixWorld();

          for (const { lamp, beam } of lamps) {
            lamp.quaternion.copy(camera.quaternion);
            beam.rotation.set(0, Math.atan2(camera.position.x - beam.position.x, camera.position.z - beam.position.z), 0);
            beam.rotateZ(Math.sign(beam.position.x) * -0.5);
          }

          rings.forEach(({ o, m }, i) => {
            const s = state.slots[i];
            const at = slotPos(i);
            o.position.x += (at.x - o.position.x) * (ready ? k : 1);
            o.position.z += (at.z - o.position.z) * (ready ? k : 1);
            const hot = state.focus === i || aimed === i;
            const u = m.uniforms;
            u.uEmpty.value = s.id && lifted?.slot !== i ? 0 : 1;
            u.uHot.value += ((hot ? 1 : 0) - u.uHot.value) * k;
            (u.uC.value as Color).copy(s.id && s.warn ? gold : s.id || hot ? cLed : white.color);
            if (hot) busy = true;
          });
          actors.forEach((a) => {
            const held = lifted?.slot === a.slot;
            const at = held ? lifted!.at : slotPos(a.slot);
            const r = a.root.position;
            const f = held ? 1 - Math.exp(-dt * 22) : k;
            r.x += (at.x - r.x) * f;
            r.z += (at.z - r.z) * f;
            const lift = held ? 0.95 : 0.56 + (state.focus === a.slot ? 0.12 : 0);
            r.y += (lift - r.y) * f;
            a.scale += (1 - a.scale) * k;
            // near and far players read at a similar size
            const size = 0.98 * Math.pow(camera.position.distanceTo(r) / dist, 0.55);
            a.root.scale.setScalar(a.scale * size);
            a.root.rotation.set(-Math.max(cam.el - 0.35, 0) * 0.62, Math.atan2(camera.position.x - r.x, camera.position.z - r.z) + Math.sin(t * 0.9 + a.slot * 1.7) * 0.10 * clamp(stir, 0, 1), 0, "YXZ");
            if (Math.abs(at.x - r.x) + Math.abs(at.z - r.z) > 0.004 || a.scale < 0.995) busy = true;
          });
          for (let i = leaving.length - 1; i >= 0; i--) {
            const a = leaving[i];
            a.scale += (0 - a.scale) * k * 1.6;
            a.root.scale.setScalar(Math.max(a.scale, 0.001));
            busy = true;
            if (a.scale < 0.03) {
              scene.remove(a.root);
              const m = a.decal.material as MeshStandardMaterial;
              m.map?.dispose();
              m.dispose();
              leaving.splice(i, 1);
            }
          }

          state.slots.forEach((s, i) => {
            const a = s.id ? actors.get(s.id) : null;
            v.copy(a ? a.root.position : rings[i].o.position);
            v.y = 0;
            const depth = camera.position.distanceTo(v);
            v.project(camera);
            p.project(i, ((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h, depth);
          });
          return busy;
        },
        resize(cw, ch) {
          w = cw;
          h = ch;
          fit = Math.max(1, 0.78 / camera.aspect);
          stir = Math.max(stir, 0.5);
        },
        dispose() {
          dead = true;
          canvas.removeEventListener("wheel", wheel);
          [...actors.values(), ...leaving].forEach((a) => {
            const m = a.decal.material as MeshStandardMaterial;
            m.map?.dispose();
            m.dispose();
          });
          if (shirt) {
            shirt.mesh.geometry.dispose();
            shirt.mesh.map.dispose();
            shirt.mat.dispose();
            shirt.decal.dispose();
          }
          junk.forEach((d) => d.dispose());
        },
      };
    },
    { low: p.low, maxDpr: 2, touchAction: "pan-y", onFail: p.onFail },
  );

  return {
    set(s) {
      state = s;
      api?.sync();
    },
    view(v) {
      view = v;
      wakeStage();
    },
    aim(from, x, y) {
      const at = api?.pick(x, y);
      if (!at) return null;
      lifted = { slot: from, at: new Vector3(clamp(at.x, -HALF.x, HALF.x), 0, clamp(at.z, -HALF.y, HALF.y)) };
      let best = 0.95;
      aimed = null;
      state.slots.forEach((_, i) => {
        const d = slotPos(i).distanceTo(lifted!.at);
        if (d < best) (best = d), (aimed = i);
      });
      wakeStage();
      return aimed;
    },
    drop() {
      lifted = null;
      aimed = null;
      wakeStage();
    },
    dispose: () => stage.dispose(),
  };
}
