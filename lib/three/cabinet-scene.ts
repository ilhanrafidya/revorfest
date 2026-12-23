import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { abandoned, SHELVES, SLOT, type CabinetSlot, type SlotKind } from "@/lib/cabinet-meta";
import { createStage } from "./stage";
import { studioLight } from "./studio";
import { createTilt, type Tilt } from "./tilt";
import { engraving, plateGeometry, trophyParts, type TrophyPart } from "./trophies";

export type Focus = { kind: SlotKind; i: number } | null;
export type Cabinet = { focus: (f: Focus) => void; dispose: () => void };

const W = 10.6; // inside width
const D = 3.1;
const RAIL = 0.66; // the board you see from the front, with the names on it
const ROW = [3.5, 2.95, 2.4, 2.08, 2.08, 2.0]; // free height, top shelf first
const H = ROW.reduce((a, b) => a + b, 0) + RAIL * ROW.length;
const CROWN = 1.25;
const FOOT = 0.55;
const SIDE = 0.36;

const QUAD = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
/** Back wall of one shelf: velvet, washed by the strip light above and a pool behind each trophy. */
const WALL = `precision highp float; varying vec2 vUv; uniform vec3 uC; uniform vec3 uX; uniform vec3 uOn; uniform float uLit,uN,uA;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 p=vUv; float wash=exp(-(1.-p.y)*2.3)*(.75+.25*sin(p.x*3.14159)); float pool=0.;
  for(int i=0;i<3;i++){ if(float(i)>=uN) break; vec2 d=vec2((p.x-uX[i])*uA,p.y-.42)*vec2(1.,1.35); pool+=uOn[i]*exp(-dot(d,d)*4.2); }
  vec3 warm=vec3(1.,.83,.62); vec3 c=vec3(.006,.007,.013)+(warm*.045*wash+uC*(.045*wash+.27*pool))*uLit; c+=(h(gl_FragCoord.xy)-.5)*.004;
  c*=.55+.45*smoothstep(0.,.12,p.x)*smoothstep(1.,.88,p.x); gl_FragColor=vec4(pow(max(c,0.),vec3(.4545)),1.); }`;
const MOTE_V = `attribute vec3 aS; uniform float uTime,uPx; varying float vA; void main(){ vec3 p=position; p.y+=mod(uTime*(.04+.09*aS.x)+aS.y*20.,20.)-10.; p.x+=sin(uTime*.25+aS.z*6.28)*.5;
  vA=.5+.5*sin(uTime*1.4+aS.z*30.); vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*(.03+.05*aS.y)/-mv.z; }`;
const MOTE_F = `precision highp float; varying float vA; uniform float uA; void main(){ float a=smoothstep(.5,0.,length(gl_PointCoord-.5)); a*=a*vA*uA; gl_FragColor=vec4(vec3(1.,.9,.74)*a,a); }`;

type Spot = { x: number; y: number; z: number; s: number; yaw: number };
type Slot = { kind: SlotKind; items: CabinetSlot["items"]; x: number; w: number; y: number; h: number; spots: Spot[] };

/** Copies stand in two staggered rows; the newest is front and centre. */
function stand(kind: SlotKind, n: number, x: number, w: number, y: number, h: number): Spot[] {
  const wide = kind === "potw" || kind === "weak" ? 2.45 : 1.78; // cups need room for their handles
  const s = Math.min((h - 0.3) / 3.02, kind === "pots" ? 1.04 : 0.92);
  const per = Math.max(1, Math.floor((w - 0.3) / (wide * s)));
  const front = n <= per ? n : Math.min(per, Math.ceil(n / 2));
  const back = Math.min(n - front, front === per ? per - 1 || 1 : front);
  const pitch = Math.min(wide * s, (w - 0.3) / Math.max(front, 1)) * (n <= per ? 1.06 : 1);
  const line = (k: number, z: number, scale: number) =>
    Array.from({ length: k }, (_, i) => i)
      .sort((a, b) => Math.abs(a - (k - 1) / 2) - Math.abs(b - (k - 1) / 2))
      .map((i) => ({ x: x + (i - (k - 1) / 2) * pitch, y, z, s: s * scale, yaw: -(i - (k - 1) / 2) * 0.05 }));
  return back > 0 ? [...line(front, 0.62, 1), ...line(back, -0.72, 1)] : line(front, 0.1, 1);
}

/** A trophy cabinet: one shelf per class of award, every trophy the player really has, and dust when there are none. */
export function mountCabinet(
  host: HTMLElement,
  p: {
    name: string;
    slots: CabinetSlot[];
    low?: boolean;
    /** px the page covers: around the whole cabinet, and around one trophy */
    pad: { top: number; bottom: number; panel: number };
    /** a tap on a slot: which trophy, or -1 for an empty space */
    onPick: (kind: SlotKind, i: number) => void;
    onReady?: () => void;
    onFail?: () => void;
  },
): Cabinet {
  const by = new Map(p.slots.map((s) => [s.kind, s.items]));
  const empty = abandoned(p.slots);
  let at: Focus = null;
  let apply: (f: Focus) => void = () => {};

  const stage = createStage(
    host,
    ({ renderer, canvas, wake }) => {
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      const tilt: Tilt = createTilt(canvas, wake, { snap: 0.0001, maxPitch: 0.3 });
      const scene = new Scene();
      const camera = new PerspectiveCamera(22, 1, 0.5, 120);
      const env = studioLight(renderer, "#7a5cff");
      scene.environment = env.map;
      const junk: { dispose: () => void }[] = [env];
      const keep = <T extends { dispose: () => void }>(o: T) => (junk.push(o), o);
      const sun = new DirectionalLight("#fff0da", 1.1);
      sun.position.set(3, 14, 12);
      scene.add(sun, sun.target);
      const room = new Group();
      room.position.y = -(H - CROWN + FOOT) / 2 + (FOOT - CROWN) / 2 + 0.05; // the middle of the cabinet sits at y = 0
      scene.add(room);
      const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
      const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: MeshPhysicalMaterial | MeshStandardMaterial | MeshBasicMaterial) => {
        const o = new Mesh(keep(new BoxGeometry(w, h, d)), m);
        o.position.set(x, y, z);
        room.add(o);
        return o;
      };

      /* ── the furniture ── */
      const lacquer = keep(new MeshPhysicalMaterial({ color: empty ? "#17151a" : "#0e0d13", metalness: 0.1, roughness: empty ? 0.75 : 0.34, clearcoat: empty ? 0.1 : 1, clearcoatRoughness: 0.12 }));
      const brass = keep(new MeshPhysicalMaterial({ color: empty ? "#6f5a3a" : "#d9a659", metalness: 1, roughness: empty ? 0.6 : 0.26 }));
      const inner = keep(new MeshStandardMaterial({ color: empty ? "#1a181c" : "#14131c", roughness: 0.92, envMapIntensity: 0.32, envMap: env.map }));
      const Z = D / 2;
      for (const s of [-1, 1]) {
        box(SIDE, H + 0.1, D + 0.2, s * (W / 2 + SIDE / 2), H / 2, 0, lacquer);
        box(0.05, H + 0.1, 0.05, s * (W / 2 + 0.03), H / 2, Z + 0.1, brass);
        box(0.03, H, D, s * (W / 2 - 0.005), H / 2, 0, inner); // lined with the same velvet as the back
      }
      // foot and crown
      box(W + 2 * SIDE + 0.3, FOOT, D + 0.45, 0, -FOOT / 2, 0, lacquer);
      box(W + 2 * SIDE + 0.34, 0.06, D + 0.49, 0, -0.02, 0, brass);
      box(W + 2 * SIDE + 0.12, CROWN * 0.72, D + 0.3, 0, H + CROWN * 0.36, 0, lacquer);
      box(W + 2 * SIDE + 0.42, CROWN * 0.2, D + 0.6, 0, H + CROWN * 0.82, 0, lacquer);
      box(W + 2 * SIDE + 0.46, 0.05, D + 0.64, 0, H + CROWN * 0.72, 0, brass);
      box(W + 2 * SIDE + 0.16, 0.05, D + 0.34, 0, H + 0.03, 0, brass);
      const prints: MeshBasicMaterial[] = [];
      const print = (w: number, h: number, x: number, y: number, z: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void, px = 170) => {
        const c = document.createElement("canvas");
        c.width = Math.round(w * px);
        c.height = Math.round(h * px);
        draw(c.getContext("2d")!, c.width, c.height);
        const t = keep(new CanvasTexture(c));
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
        const m = keep(new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
        prints.push(m);
        const o = new Mesh(keep(new PlaneGeometry(w, h)), m);
        o.position.set(x, y, z);
        room.add(o);
        return o;
      };
      print(W, CROWN * 0.62, 0, H + CROWN * 0.37, D / 2 + 0.16, (x, w, h) => {
        x.textAlign = "center";
        x.textBaseline = "middle";
        const g = x.createLinearGradient(0, h * 0.2, 0, h * 0.8);
        g.addColorStop(0, empty ? "#8d7a5c" : "#ffe6b4");
        g.addColorStop(1, empty ? "#54472f" : "#c08a3e");
        x.fillStyle = g;
        let size = h * 0.66;
        const text = p.name.toUpperCase();
        x.letterSpacing = `${size * 0.05}px`;
        do x.font = `800 ${size}px ${font}`;
        while (x.measureText(text).width > w * 0.86 && (size -= 4) > 20);
        x.fillText(text, w / 2, h / 2);
      });

      /* ── shelves, walls, names ── */
      const slots: Slot[] = [];
      const leds: MeshBasicMaterial[] = [];
      const walls: ShaderMaterial[] = [];
      let top = H;
      SHELVES.forEach((kinds, r) => {
        const y = top - ROW[r]; // where the trophies stand
        const w = W / kinds.length;
        const lit = empty ? (r === 3 ? 0.5 : 0.22) : 1;
        const c = new Color(SLOT[kinds[0]].tone);
        const wall = keep(
          new ShaderMaterial({
            vertexShader: QUAD,
            fragmentShader: WALL,
            uniforms: {
              uC: { value: c },
              uX: { value: new Vector3(...[0, 1, 2].map((k) => (k + 0.5) / kinds.length)) },
              uOn: { value: new Vector3(...[0, 1, 2].map((k) => (kinds[k] && by.get(kinds[k])?.length ? 1 : 0.12))) },
              uN: { value: kinds.length },
              uA: { value: W / ROW[r] },
              uLit: { value: lit },
            },
          }),
        );
        walls.push(wall);
        const back = new Mesh(keep(new PlaneGeometry(W, ROW[r])), wall);
        back.position.set(0, y + ROW[r] / 2, -Z);
        room.add(back);
        box(W, RAIL, D, 0, y - RAIL / 2, 0, inner);
        box(W, RAIL, 0.08, 0, y - RAIL / 2, Z + 0.06, lacquer);
        box(W, 0.035, 0.05, 0, y + 0.002, Z + 0.1, brass);
        // strip light, tucked under the board above
        const led = keep(new MeshBasicMaterial({ color: new Color("#ffdcae").multiplyScalar(empty ? 0.5 : 2.2), toneMapped: false }));
        leds.push(led);
        box(W - 0.3, 0.035, 0.06, 0, top - 0.03, Z - 0.12, led);
        print(W, RAIL, 0, y - RAIL / 2, Z + 0.115, (x, pw, ph) => {
          x.textBaseline = "middle";
          kinds.forEach((kind, k) => {
            const n = by.get(kind)?.length ?? 0;
            const cx = ((k + 0.5) / kinds.length) * pw;
            const size = ph * (kinds.length === 3 ? 0.42 : 0.44);
            const name = SLOT[kind].label;
            x.font = `600 ${size}px ${font}`;
            const a = x.measureText(name).width;
            const num = n ? `×${n}` : "";
            x.font = `800 ${size * 1.12}px ${font}`;
            const b = num ? x.measureText(num).width + size * 0.42 : 0;
            const sx = cx - (a + b) / 2;
            x.textAlign = "left";
            x.font = `600 ${size}px ${font}`;
            x.fillStyle = n ? "rgba(245,240,232,.92)" : "rgba(245,240,232,.42)";
            x.fillText(name, sx, ph * 0.52);
            if (num) {
              x.font = `800 ${size * 1.12}px ${font}`;
              x.fillStyle = SLOT[kind].tone;
              x.fillText(num, sx + a + size * 0.42, ph * 0.52);
            }
          });
        });
        kinds.forEach((kind, k) => {
          const items = by.get(kind) ?? [];
          const x = -W / 2 + (k + 0.5) * w;
          slots.push({ kind, items, x, w, y, h: ROW[r], spots: stand(kind, items.length, x, w, y, ROW[r]) });
        });
        top = y - RAIL;
      });

      /* ── the trophies ── */
      const M = new Matrix4();
      const Q = new Quaternion();
      const UP = new Vector3(0, 1, 0);
      const parts = new Map<SlotKind, { part: TrophyPart[]; meshes: InstancedMesh[] }>();
      const place = (s: Slot, i: number, size: number) => {
        const q = s.spots[i];
        M.compose(new Vector3(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.yaw), new Vector3().setScalar(q.s * size));
        parts.get(s.kind)!.meshes.forEach((m) => {
          m.setMatrixAt(i, M);
          m.instanceMatrix.needsUpdate = true;
        });
      };
      const shadowTex = keep(softDot());
      const shadowMat = keep(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, color: "#000000", opacity: 0.85 }));
      const total = slots.reduce((n, s) => n + s.spots.length, 0);
      if (total) {
        const blobs = new InstancedMesh(keep(new PlaneGeometry(2.7, 2.7).rotateX(-Math.PI / 2)), shadowMat, total);
        let k = 0;
        for (const s of slots) for (const q of s.spots) blobs.setMatrixAt(k++, M.compose(new Vector3(q.x, q.y + 0.012, q.z), Q.identity(), new Vector3().setScalar(q.s)));
        blobs.renderOrder = 1;
        room.add(blobs);
        keep(blobs);
      }
      for (const s of slots) {
        if (!s.spots.length) continue;
        const part = trophyParts(s.kind);
        const meshes = part.map(({ geo, mat }) => {
          keep(geo);
          keep(mat);
          const m = keep(new InstancedMesh(geo, mat, s.spots.length));
          m.frustumCulled = false;
          room.add(m);
          return m;
        });
        parts.set(s.kind, { part, meshes });
        s.spots.forEach((_, i) => place(s, i, 1));
      }

      /* ── nobody has been here for a while ── */
      let spider: { o: Group; thread: Mesh; home: Vector3; drop: number } | null = null;
      if (empty) {
        const web = keep(cobweb());
        const webMat = keep(new MeshBasicMaterial({ map: web, transparent: true, depthWrite: false, side: 2, color: "#e4e6ec", opacity: 0.95, toneMapped: false }));
        const webGeo = keep(new PlaneGeometry(1, 1).translate(0.5, -0.5, 0));
        const hang = (row: number, side: 1 | -1, size: number, z: number, turn = 0.35, roll = 0) => {
          const s = slots.find((q) => SHELVES[row].includes(q.kind))!;
          const o = new Mesh(webGeo, webMat);
          o.position.set((-side * W) / 2 + side * 0.01, s.y + s.h, z);
          o.scale.set(side * size, size, 1);
          o.rotation.set(0, side * turn, side * roll);
          o.renderOrder = 4;
          room.add(o);
        };
        hang(0, 1, 3.1, Z - 0.1);
        hang(0, -1, 2.1, Z - 0.5, 0.6);
        hang(1, -1, 2.7, Z - 0.1);
        hang(2, 1, 1.9, 0.2, 0.5);
        hang(3, -1, 1.6, Z - 0.2);
        hang(4, 1, 1.9, Z - 0.1);
        hang(5, -1, 1.7, 0.3, 0.5);
        // dust lies on every board
        const dust = keep(dustTexture());
        const dustMat = keep(new MeshStandardMaterial({ map: dust, transparent: true, depthWrite: false, roughness: 1, color: "#b9b3a8" }));
        const lay = keep(new PlaneGeometry(W, D).rotateX(-Math.PI / 2));
        const seen = new Set<number>();
        for (const s of slots) {
          if (seen.has(s.y)) continue;
          seen.add(s.y);
          const o = new Mesh(lay, dustMat);
          o.position.set(0, s.y + 0.02, 0);
          o.renderOrder = 2;
          room.add(o);
        }
        // the tenant
        const o = new Group();
        const fur = keep(new MeshPhysicalMaterial({ color: "#16131a", roughness: 0.5, clearcoat: 0.5 }));
        const add = (g: BufferGeometry, m: MeshPhysicalMaterial | MeshBasicMaterial, f: (x: Mesh) => void) => {
          const x = new Mesh(keep(g), m);
          f(x);
          o.add(x);
        };
        add(new SphereGeometry(0.2, 24, 18), fur, (x) => x.scale.set(1, 1.18, 1));
        add(new SphereGeometry(0.125, 20, 14), fur, (x) => x.position.set(0, -0.27, 0.02));
        const eye = keep(new MeshBasicMaterial({ color: "#ffffff" }));
        const pupil = keep(new MeshBasicMaterial({ color: "#000000" }));
        for (const s of [-1, 1]) {
          add(new SphereGeometry(0.05, 14, 10), eye, (x) => x.position.set(s * 0.055, -0.27, 0.12));
          add(new SphereGeometry(0.024, 10, 8), pupil, (x) => x.position.set(s * 0.05, -0.285, 0.165));
          for (let k = 0; k < 4; k++)
            add(new TorusGeometry(0.19, 0.016, 6, 16, Math.PI * 0.95), fur, (x) => {
              x.position.set(s * 0.24, 0.1 - k * 0.1, 0);
              x.rotation.set(0, s * (k - 1.5) * 0.35, s * (0.35 - k * 0.42) + (s < 0 ? 0 : 0));
            });
        }
        o.renderOrder = 5;
        o.scale.setScalar(1.35);
        const row0 = slots.find((q) => q.kind === "pots")!;
        const home = new Vector3(1.6, row0.y + row0.h, 0.7);
        const thread = new Mesh(keep(new BoxGeometry(0.012, 1, 0.012).translate(0, -0.5, 0)), keep(new MeshBasicMaterial({ color: "#aeb2bd", transparent: true, opacity: 0.7 })));
        thread.position.copy(home);
        room.add(o, thread);
        spider = { o, thread, home, drop: 1.5 };
      }
      const nMotes = empty ? 130 : 46;
      const pos = new Float32Array(nMotes * 3);
      const seed = new Float32Array(nMotes * 3);
      for (let i = 0; i < nMotes; i++) {
        pos.set([(Math.random() - 0.5) * W, 0, (Math.random() - 0.3) * D], i * 3);
        seed.set([Math.random(), Math.random(), Math.random()], i * 3);
      }
      const moteGeo = keep(new BufferGeometry());
      moteGeo.setAttribute("position", new BufferAttribute(pos, 3));
      moteGeo.setAttribute("aS", new BufferAttribute(seed, 3));
      const uTime = { value: 0 };
      const uPx = { value: 1000 };
      const motes = new Points(moteGeo, keep(new ShaderMaterial({ vertexShader: MOTE_V, fragmentShader: MOTE_F, uniforms: { uTime, uPx, uA: { value: empty ? 0.5 : 0.28 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true })));
      motes.frustumCulled = false;
      motes.renderOrder = 6;
      scene.add(motes);

      /* ── the one in your hands ── */
      type Hero = { o: Group; mats: MeshPhysicalMaterial[]; plate: MeshStandardMaterial; pos: Vector3; to: Vector3; turn: number; leaving: boolean };
      const heroes: Hero[] = []; // the one you look at is last; the others are on their way out
      const heroMats = new Map<SlotKind, MeshPhysicalMaterial[]>();
      const plateGeo = keep(plateGeometry(0.815));
      let held: { s: Slot; spot: number; i: number } | null = null;
      const lamp = new SpotLight("#fff2df", 0, 30, 0.35, 0.8, 1.6);
      room.add(lamp, lamp.target);
      let yaw0 = 0;
      let zoom = 0; // 0 = whole cabinet, 1 = one trophy
      let zoomTo = 0;
      const eye = new Vector3();
      const look = new Vector3();
      const anchor = new Vector3(); // where a trophy is held up: the middle of its slot, in front of the shelf
      const aim = new Vector3(); // the camera's own, smoothed copy
      let size = 1;
      let sizeTo = 1;
      let span = 4; // how far off screen a trophy waits
      // taken trophies leave a gap on the shelf; gaps open and close softly
      const gaps = new Map<string, { s: Slot; i: number; v: number; to: number }>();
      const gap = (s: Slot, i: number, to: number) => {
        const k = `${s.kind}${i}`;
        const g = gaps.get(k) ?? { s, i, v: 1, to };
        g.to = to;
        gaps.set(k, g);
        return g;
      };

      const drop = (h: Hero) => {
        room.remove(h.o);
        h.plate.map?.dispose();
        h.plate.dispose();
        heroes.splice(heroes.indexOf(h), 1);
      };
      apply = (f) => {
        const was = held;
        yaw0 = tilt.yaw;
        zoomTo = f ? 1 : 0;
        if (!f) {
          // back to its place on the shelf
          const h = heroes.at(-1);
          if (was && h) {
            const q = was.s.spots[was.spot];
            h.to.set(q.x, q.y, q.z);
          }
          return wake();
        }
        const s = slots.find((q) => q.kind === f.kind)!;
        const spot = Math.min(f.i, s.spots.length - 1); // more wins than room on the shelf: the last one stands for the rest
        const q = s.spots[spot];
        const { part } = parts.get(f.kind)!;
        const mats =
          heroMats.get(f.kind) ??
          part.map(({ mat }) => {
            const m = keep(mat.clone());
            m.envMap = env.map; // lit as before while the room goes dark
            return m;
          });
        heroMats.set(f.kind, mats);
        const o = new Group();
        part.forEach(({ geo }, k) => o.add(new Mesh(geo, mats[k])));
        const plate = new MeshStandardMaterial({ map: engraving([p.name, s.items[f.i].plaque], f.kind), metalness: 0.75, roughness: 0.34, envMap: env.map });
        const label = new Mesh(plateGeo, plate);
        label.position.y = 0.33;
        o.add(label);
        o.scale.setScalar(q.s);
        room.add(o);
        anchor.set(s.x, q.y + 0.1 * q.s, Z + 0.75 * q.s);
        sizeTo = q.s;

        const next = was && zoom > 0.25 && was.s === s;
        const dir = next && f.i < was.i ? -1 : 1;
        for (const h of heroes) {
          if (h.leaving) continue;
          h.leaving = true;
          if (next) h.to.set(anchor.x - dir * span * q.s, anchor.y, anchor.z);
          else drop(h);
        }
        const from = next ? new Vector3(anchor.x + dir * span * q.s, anchor.y, anchor.z) : new Vector3(q.x, q.y, q.z);
        if (was) gap(was.s, was.spot, 1);
        const g = gap(s, spot, 0);
        if (!next) g.v = 0; // it is this very one that moves
        heroes.push({ o, mats, plate, pos: from, to: anchor.clone(), turn: next ? 0 : q.yaw, leaving: false });
        held = { s, spot, i: f.i };
        if (zoom < 0.05) {
          aim.copy(anchor);
          size = sizeTo;
        }
        lamp.position.set(anchor.x + 2.4 * q.s, q.y + 5 * q.s, Z + 7 * q.s);
        lamp.target.position.set(anchor.x, q.y + 1.5 * q.s, anchor.z);
        lamp.color.set(SLOT[f.kind].tone).lerp(new Color("#fff2df"), 0.7);
        wake();
      };

      /* ── taps ── */
      const ray = new Raycaster();
      let press: { x: number; y: number; t: number } | null = null;
      const down = (e: PointerEvent) => (press = { x: e.clientX, y: e.clientY, t: e.timeStamp });
      const up = (e: PointerEvent) => {
        const q = press;
        press = null;
        if (!q || zoomTo || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 9 || e.timeStamp - q.t > 600) return;
        const b = canvas.getBoundingClientRect();
        ray.setFromCamera(new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
        // where the finger meets the plane the trophies stand on
        const o = ray.ray.origin;
        const d = ray.ray.direction;
        const t = (room.position.z + 0.5 - o.z) / d.z;
        const x = o.x + d.x * t;
        const y = o.y + d.y * t - room.position.y;
        const s = slots.find((k) => Math.abs(x - k.x) <= k.w / 2 && y >= k.y - RAIL && y <= k.y + k.h);
        if (!s) return;
        let best = -1;
        let near = 1e9;
        s.spots.forEach((k, i) => {
          const far = Math.abs(k.x - x) + (k.z < 0 ? 0.35 : 0);
          if (far < near) [near, best] = [far, i];
        });
        if (best < 0 && spider) spider.drop = 0.35; // it heard you
        p.onPick(s.kind, best);
        wake();
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointerup", up);

      let far0 = 60;
      let vw = 1;
      let vh = 1;
      const tan = () => Math.tan((camera.fov * Math.PI) / 360);
      return {
        scene,
        camera,
        update(dt, t) {
          uTime.value = t;
          const turning = tilt.step(dt, t);
          const k = 1 - Math.exp(-dt * 5.2);
          zoom += (zoomTo - zoom) * k;
          if (Math.abs(zoomTo - zoom) < 0.0008) zoom = zoomTo;
          const e = zoom * zoom * (3 - 2 * zoom);
          let busy = zoom !== zoomTo;

          const slide = 1 - Math.exp(-dt * 6.2);
          for (const h of [...heroes]) {
            h.pos.lerp(h.to, slide);
            const off = (h.pos.x - anchor.x) / (span * sizeTo);
            const mine = !h.leaving && zoomTo;
            const goal = mine ? tilt.yaw - yaw0 : 0;
            h.turn += (goal - h.turn) * (1 - Math.exp(-dt * (mine ? 30 : 6)));
            h.o.position.copy(h.pos);
            h.o.rotation.y = h.turn + (heroes.length > 1 || Math.abs(off) > 0.02 ? off * 0.9 : 0) * e; // it swings round as it slides past
            const left = h.pos.distanceTo(h.to);
            if (left > 0.004) busy = true;
            if (h.leaving && left < 0.4) drop(h);
          }
          if (!zoomTo && held && zoom < 0.02) {
            place(held.s, held.spot, 1);
            gaps.delete(`${held.s.kind}${held.spot}`);
            [...heroes].forEach(drop);
            held = null;
          }
          for (const [key, g] of gaps) {
            g.v += (g.to - g.v) * (1 - Math.exp(-dt * 7));
            if (Math.abs(g.to - g.v) < 0.004) g.v = g.to;
            else busy = true;
            place(g.s, g.i, g.v);
            if (g.v === 1 && g.to === 1) gaps.delete(key);
          }

          // the cabinet itself stands still; only a trophy you hold can be turned
          aim.lerp(anchor, k);
          size += (sizeTo - size) * k;
          const free = Math.max(vh - p.pad.panel - p.pad.top, vh * 0.4);
          const close = Math.max((3.5 * size * (vh / free)) / 2 / tan(), (3.35 * size) / 2 / tan() / camera.aspect) + size;
          span = (vw / vh) * tan() * (close / size) + 1.5;
          look.set((aim.x + room.position.x) * e, (aim.y + 1.4 * size + room.position.y) * e, aim.z * e);
          const dist = far0 * Math.pow(close / far0, e); // even speed all the way in
          eye.set(look.x, look.y + (1 - e) * 0.4 + e * size * (0.75 - tilt.pitch * 5), look.z + dist);
          camera.position.copy(eye);
          if (Math.abs(camera.near / dist - 0.25) > 0.05) (camera.near = dist * 0.25), camera.updateProjectionMatrix(); // finer depth, nothing flickers
          camera.lookAt(look);
          camera.setViewOffset(vw, vh, 0, (p.pad.bottom + (p.pad.panel - p.pad.bottom) * e - p.pad.top) / 2, vw, vh);

          for (const m of prints) m.opacity = 1 - Math.min(e * 1.6, 1); // the panel says it now
          const dim = 1 - 0.78 * e;
          scene.environmentIntensity = (empty ? 0.62 : 0.95) * dim;
          sun.intensity = (empty ? 0.8 : 1.1) * dim;
          lamp.intensity = 260 * size * size * e;
          leds.forEach((m, r) => {
            const base = empty ? (r === 3 ? 0.9 * (Math.sin(t * 31) * Math.sin(t * 7.3) > 0.55 ? 0.25 : 1) : 0.3) : 2.2;
            m.color.set("#ffdcae").multiplyScalar(base * (1 - 0.7 * e));
          });
          walls.forEach((m, r) => (m.uniforms.uLit.value = (empty ? (r === 3 ? leds[3].color.r * 0.9 : 0.55) : 1) * (1 - 0.6 * e)));
          if (spider) {
            spider.drop += (1.55 + Math.sin(t * 0.55) * 0.35 - spider.drop) * (1 - Math.exp(-dt * 0.9));
            const sway = Math.sin(t * 1.1) * 0.07;
            spider.o.position.set(spider.home.x + Math.sin(sway) * spider.drop, spider.home.y - spider.drop, spider.home.z);
            spider.o.rotation.set(0, Math.sin(t * 0.4) * 0.5, sway);
            spider.thread.scale.y = spider.drop - 0.2;
            spider.thread.rotation.z = sway;
          }
          return busy || (zoomTo > 0 && turning) || (empty ? t < 90 : t < 24); // a while of drifting dust, then it rests
        },
        resize(w, h) {
          vw = w;
          vh = h;
          const tall = (H + CROWN + FOOT + 0.7) * (h / Math.max(h - p.pad.top - p.pad.bottom, h * 0.5));
          far0 = Math.max(tall / 2 / tan(), (W + 2 * SIDE + 0.75) / 2 / tan() / (w / h)) + D / 2;
          uPx.value = renderer.getPixelRatio() * h * 2.4;
        },
        dispose() {
          [...heroes].forEach(drop);
          tilt.dispose();
          canvas.removeEventListener("pointerdown", down);
          canvas.removeEventListener("pointerup", up);
          junk.forEach((d) => d.dispose());
        },
      };
    },
    { low: p.low, maxDpr: 2, onReady: p.onReady, onFail: p.onFail },
  );
  return {
    focus(f) {
      if (f?.kind === at?.kind && f?.i === at?.i) return;
      at = f;
      apply(f);
    },
    dispose: () => stage.dispose(),
  };
}

function sheet(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function softDot() {
  const [c, x] = sheet(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.55, "rgba(255,255,255,.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** A corner web: spokes from the corner, threads sagging between them, a few of them torn. */
function cobweb() {
  const S = 1024;
  const [c, x] = sheet(S, S);
  x.strokeStyle = "rgba(255,255,255,.85)";
  x.lineCap = "round";
  const spokes = [0.02, 0.24, 0.47, 0.73, 1.0, 1.27, 1.55].map((a, i) => ({ a, r: S * (0.96 - 0.1 * ((i * 37) % 5) * 0.4) }));
  const at = (s: { a: number }, r: number) => [Math.cos(s.a) * r, Math.sin(s.a) * r] as const;
  for (const s of spokes) {
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(...at(s, s.r));
    x.stroke();
  }
  for (let k = 1; k < 13; k++)
    for (let i = 0; i < spokes.length - 1; i++) {
      if ((k * 7 + i * 5) % 17 === 0) continue;
      const r = S * 0.07 * k * (1 + 0.012 * ((i * 13 + k) % 4));
      if (r > spokes[i].r || r > spokes[i + 1].r) continue;
      const [ax, ay] = at(spokes[i], r);
      const [bx, by] = at(spokes[i + 1], r);
      x.lineWidth = 3.4 + (k % 3) * 0.8;
      x.globalAlpha = 0.6 + 0.35 * (((k * i) % 3) / 2);
      x.beginPath();
      x.moveTo(ax, ay);
      x.quadraticCurveTo(((ax + bx) / 2) * 0.86, ((ay + by) / 2) * 0.86, bx, by);
      x.stroke();
    }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function dustTexture() {
  const [c, x] = sheet(1024, 300);
  x.fillStyle = "rgba(190,184,172,.42)";
  x.fillRect(0, 0, 1024, 300);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = `rgba(${200 + Math.random() * 40},${195 + Math.random() * 40},${180 + Math.random() * 40},${Math.random() * 0.5})`;
    x.beginPath();
    x.arc(Math.random() * 1024, Math.random() * 300, Math.random() * 2.4, 0, 7);
    x.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
