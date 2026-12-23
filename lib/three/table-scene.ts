import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  PCFShadowMap, Path, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, SRGBColorSpace, Scene, ShaderMaterial, Shape, SpotLight, TorusGeometry, Vector2, Vector3,
} from "three";
import type { Kit } from "@/lib/kits";
import { clothMaterial, loadCloth, loadShirt, type Cloth, type ShirtShape } from "./shirt";
import { createStage } from "./stage";
import { studioLight } from "./studio";
import { tickerMaterial, tickerTexture } from "./ticker";

export type TableState = { kit: Kit; focus: number | null; slots: { x: number; y: number; id: string | null; number: number | null; gk?: boolean; warn: boolean }[] };
export type View = "board" | "low";
export type TableStage = { set: (s: TableState) => void; view: (v: View) => void; aim: (from: number, x: number, y: number) => number | null; drop: () => void; hold: (v: boolean) => void; dispose: () => void };

const PW = 3.4, PH = 5.25; // half pitch
const FW = 3.72, FH = 5.57; // half playing surface
const OW = 3.98, OH = 5.83; // half slab
const TALL = 1.36; // a shirt, collar to hem
const INK: Record<Kit, { tint: string; led: string }> = {
  home: { tint: "#141518", led: "#ffffff" },
  away: { tint: "#0e1526", led: "#d7ff3a" },
  third: { tint: "#111223", led: "#aeb3ff" },
};
const VIEWS: Record<View, { az: number; el: number; dist: number; y: number }> = {
  board: { az: 0, el: 1.13, dist: 27.4, y: -0.1 },
  low: { az: -0.3, el: 0.72, dist: 30, y: 0 },
};
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const fontOf = () => getComputedStyle(document.body).fontFamily;

function rrect<T extends Shape | Path>(s: T, w: number, h: number, r: number): T {
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Surface maps: colour, and a combined roughness (G) / metalness (B) map so the lines are real metal inlay. */
function surface(tint: string) {
  const K = 210, W = Math.round(FW * 2 * K), H = Math.round(FH * 2 * K);
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return [c, c.getContext("2d")!] as const; };
  const [col, a] = mk(); const [orm, b] = mk(); const [emi, e] = mk();
  a.fillStyle = tint; a.fillRect(0, 0, W, H);
  b.fillStyle = "rgb(0,120,0)"; b.fillRect(0, 0, W, H);
  e.fillStyle = "#000"; e.fillRect(0, 0, W, H);
  // mowing bands: barely a colour change, mostly a different sheen
  const band = (PH * 2 * K) / 12, oy = (FH - PH) * K;
  for (let i = -1; i < 13; i++) if (i & 1) { a.fillStyle = "rgba(255,255,255,.022)"; a.fillRect(0, oy + i * band, W, band); b.fillStyle = "rgb(0,92,0)"; b.fillRect(0, oy + i * band, W, band); }
  // a fine grain keeps large dark areas alive
  const g = document.createElement("canvas"); g.width = g.height = 256; const gx = g.getContext("2d")!; const d = gx.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const n = Math.random() * 255; d.data.set([n, n, n, 9], i); } gx.putImageData(d, 0, 0);
  a.fillStyle = a.createPattern(g, "repeat")!; a.fillRect(0, 0, W, H);
  const lines = (x: CanvasRenderingContext2D, style: string, w: number) => {
    x.save(); x.translate(W / 2, H / 2); x.scale(K, K); x.strokeStyle = x.fillStyle = style; x.lineWidth = w;
    x.strokeRect(-PW, -PH, PW * 2, PH * 2);
    x.beginPath(); x.moveTo(-PW, 0); x.lineTo(PW, 0); x.stroke();
    x.beginPath(); x.arc(0, 0, 0.915, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 0.045, 0, 7); x.fill();
    for (const s of [-1, 1]) {
      x.save(); x.scale(1, s);
      x.strokeRect(-2.016, PH - 1.65, 4.032, 1.65); x.strokeRect(-0.916, PH - 0.55, 1.832, 0.55); x.strokeRect(-0.366, PH, 0.732, 0.16);
      x.beginPath(); x.arc(0, PH - 1.1, 0.035, 0, 7); x.fill();
      const t = Math.asin(0.55 / 0.915); x.beginPath(); x.arc(0, PH - 1.1, 0.915, -Math.PI + t, -t); x.stroke();
      for (const c of [-1, 1]) { x.beginPath(); x.arc(c * PW, PH, 0.11, c > 0 ? Math.PI : -Math.PI / 2, c > 0 ? Math.PI * 1.5 : 0); x.stroke(); }
      x.restore();
    }
    x.restore();
  };
  lines(a, "#c8cbd3", 0.026); lines(b, "rgb(0,70,235)", 0.026); lines(e, "#4a4d55", 0.026);
  const tex = (c: HTMLCanvasElement, s = false) => { const t = new CanvasTexture(c); t.anisotropy = 16; if (s) t.colorSpace = SRGBColorSpace; return t; };
  return { map: tex(col, true), orm: tex(orm), emi: tex(emi, true) };
}

/** The glass rail that carries the running text. */
function rail(w: number, h: number, r: number, y0: number, y1: number, tile: number, lean: number) {
  const out = rrect(new Shape(), w + lean, h, r).getSpacedPoints(260); // the long sides lean out, so their words can be read from above
  const pts = rrect(new Shape(), w, h, r).getSpacedPoints(260); const pos: number[] = [], uv: number[] = [], idx: number[] = []; let len = 0;
  const acc = pts.map((p, i) => (i ? (len += p.distanceTo(pts[i - 1])) : 0)); const reps = Math.round(len / tile);
  pts.forEach((p, i) => { const u = (acc[i] / len) * reps; pos.push(p.x, y0, -p.y, out[i].x, y1, -out[i].y); uv.push(u, 0, u, 1); if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } });
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * The tactics table: a dark metal board with inlaid lines, one lamp, and the club shirts standing on it.
 * The words run on a glass rail round the edge.
 */
export function mountTable(host: HTMLElement, p: { state: TableState; low?: boolean; project: (slot: number, x: number, y: number, depth: number, r: number) => void; onReady?: () => void; onFail?: () => void }): TableStage {
  let state = p.state, view: View = "board", aimed: number | null = null; let lifted: { slot: number; at: Vector3 } | null = null;
  let wakeStage = () => {}; let api: { sync: () => void; pick: (x: number, y: number) => Vector3 | null } | null = null;
  const slotPos = (i: number) => new Vector3(((state.slots[i].x - 50) / 50) * PW * 0.93, 0, clamp(-((state.slots[i].y - 46) / 42) * PH * 0.9, -PH * 0.93, PH * 0.9)); // lines pulled a little apart, so shirts and names keep clear of each other

  const stage = createStage(host, ({ renderer, canvas, wake }) => {
    wakeStage = wake; canvas.style.cursor = "grab";
    renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.type = PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 120); const junk: { dispose: () => void }[] = []; const keep = <T extends { dispose: () => void }>(x: T) => (junk.push(x), x);
    const env = keep(studioLight(renderer, "#8fa4d8")); scene.environment = env.map; scene.environmentIntensity = 0.34;

    // one lamp above the table
    const lamp = new SpotLight("#fff4e6", 1500, 44, 0.46, 1, 2); lamp.position.set(-3.4, 14, 2.6); lamp.target.position.set(0.2, 0, -0.7); lamp.castShadow = true;
    lamp.shadow.mapSize.setScalar(p.low ? 1024 : 2048); lamp.shadow.radius = 7; lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.012; lamp.shadow.camera.near = 6; lamp.shadow.camera.far = 28; scene.add(lamp, lamp.target);

    const metal = keep(new MeshPhysicalMaterial({ color: "#2b2d33", metalness: 1, roughness: 0.36 }));
    const trim = keep(new MeshPhysicalMaterial({ color: "#b9bcc6", metalness: 1, roughness: 0.2 }));
    const add = (g: BufferGeometry, m: MeshStandardMaterial | ShaderMaterial, cast = false, receive = false) => { const o = new Mesh(keep(g), m); o.castShadow = cast; o.receiveShadow = receive; scene.add(o); return o; };

    // slab
    const slab = new ExtrudeGeometry(rrect(new Shape(), OW, OH, 0.62), { depth: 0.42, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 4, curveSegments: 20 }); slab.rotateX(-Math.PI / 2); slab.translate(0, -0.56, 0);
    add(slab, metal, true, true);
    // raised lip around the playing surface, with a bright chamfer
    const lipShape = rrect(new Shape(), OW - 0.02, OH - 0.02, 0.6); lipShape.holes.push(rrect(new Path(), FW, FH, 0.36));
    const lip = new ExtrudeGeometry(lipShape, { depth: 0.09, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 20 }); lip.rotateX(-Math.PI / 2); lip.translate(0, -0.05, 0);
    add(lip, metal, true, true);

    let maps = surface(INK[state.kit].tint); let mapsKit = state.kit;
    const top = keep(new MeshPhysicalMaterial({ map: maps.map, roughnessMap: maps.orm, metalnessMap: maps.orm, metalness: 1, roughness: 1, emissiveMap: maps.emi, emissive: new Color("#ffffff"), emissiveIntensity: 0.75, clearcoat: 0.18, clearcoatRoughness: 0.45 }));
    const field = add(new PlaneGeometry(FW * 2 + 0.03, FH * 2 + 0.03), top, false, true); field.rotation.x = -Math.PI / 2;

    // table
    const tc = document.createElement("canvas"); tc.width = tc.height = 256; const tx = tc.getContext("2d")!; const tg = tx.createRadialGradient(128, 128, 20, 128, 128, 126); tg.addColorStop(0, "#fff"); tg.addColorStop(0.45, "#bbb"); tg.addColorStop(1, "#000"); tx.fillStyle = tg; tx.fillRect(0, 0, 256, 256);
    const table = add(new PlaneGeometry(34, 34), keep(new MeshStandardMaterial({ color: "#121318", roughness: 0.55, metalness: 0.1, transparent: true, alphaMap: keep(new CanvasTexture(tc)) })), false, true); table.rotation.x = -Math.PI / 2; table.position.y = -0.61;

    // running text on glass
    const uT = { value: 0 }, led = new Color(INK[state.kit].led);
    const railMat = keep(tickerMaterial(keep(tickerTexture()), uT, led));
    const glass = add(rail(FW + 0.13, FH + 0.13, 0.47, 0.055, 0.60, 7.4, 0.3), railMat); glass.renderOrder = 5;

    // sockets for empty slots
    const ringG = keep(new TorusGeometry(0.42, 0.011, 8, 64)); const discG = keep(new CircleGeometry(0.42, 48));
    const socketM = keep(new MeshStandardMaterial({ color: "#000", roughness: 0.9, transparent: true, opacity: 0.42 }));
    const sockets = Array.from({ length: 11 }, () => { const g = new Group(); const r = new Mesh(ringG, trim); const d = new Mesh(discG, socketM); r.rotation.x = d.rotation.x = -Math.PI / 2; r.position.y = 0.006; d.position.y = 0.003; d.receiveShadow = true; g.add(r, d); scene.add(g); return g; });
    // where a held piece would land
    const target = new Mesh(keep(new TorusGeometry(0.5, 0.014, 8, 72)), keep(new MeshStandardMaterial({ color: "#000", emissive: led, emissiveIntensity: 1.6 }))); target.rotation.x = -Math.PI / 2; target.position.y = 0.01; target.visible = false; scene.add(target);

    // players: a steel base, and the shirt standing over it with its back to you (the team attacks away from the camera)
    const prof = [[0, 0], [0.335, 0], [0.352, 0.012], [0.352, 0.05], [0.338, 0.068], [0.30, 0.072], [0, 0.072]].map(([x, y]) => new Vector2(x, y));
    const baseG = keep(new LatheGeometry(prof, 64));
    const steel = keep(new MeshPhysicalMaterial({ color: "#a9adb8", metalness: 1, roughness: 0.24 })); const amber = keep(new MeshPhysicalMaterial({ color: "#ffa733", metalness: 1, roughness: 0.26, emissive: "#ff8a00", emissiveIntensity: 0.35 }));
    type Piece = { root: Group; base: Mesh; lean: Group; shirt: Group; back: MeshPhysicalMaterial; slot: number; key: string; born: number; vy: number; sway: number };
    const pieces = new Map<string, Piece>(); const leaving: Piece[] = [];
    let shape: ShirtShape | null = null, cloth: Cloth | null = null, clothKit: Kit | null = null, loading: Kit | null = null, dead = false, ready = false, stir = 4, clock = 0;
    const fronts = { team: clothMaterial(null, null), gk: clothMaterial(null, null) }; keep(fronts.team); keep(fronts.gk);
    const wear = (m: MeshPhysicalMaterial, t: CanvasTexture) => { m.map?.dispose(); m.map = t; m.needsUpdate = true; };
    const dress = (q: Piece) => { const s = state.slots[q.slot]; if (!cloth || !shape) return; const key = `${clothKit}-${s.number}-${!!s.gk}`;
      if (!q.shirt.children.length) { const a = new Mesh(shape.front, fronts.team), b = new Mesh(shape.back, q.back); a.castShadow = b.castShadow = true; q.shirt.add(a, b); }
      if (q.key !== key) { q.key = key; wear(q.back, cloth.back({ number: s.number, gk: s.gk })); (q.shirt.children[0] as Mesh).material = s.gk ? fronts.gk : fronts.team; }
      q.base.material = s.warn ? amber : steel; };
    const load = async (kit: Kit) => { if (clothKit === kit || loading === kit) return; loading = kit;
      try { const [g, c] = await Promise.all([shape ?? loadShirt(true), loadCloth(kit, p.low ? 256 : 384)]); if (dead) return void (shape ?? (keep(g.front), keep(g.back))); if (!shape) { shape = g; keep(g.front); keep(g.back); } if (loading !== kit) return; cloth = c; clothKit = kit; loading = null; wear(fronts.team, c.front()); wear(fronts.gk, c.front(true)); pieces.forEach(dress);
        if (!ready) { await renderer.compileAsync(scene, camera).catch(() => {}); ready = true; clock = 0; requestAnimationFrame(() => requestAnimationFrame(() => !dead && p.onReady?.())); } stir = 2; wake();
      } catch (e) { console.error(e); if (!dead) p.onFail?.(); } };
    const strip = (q: Piece) => { scene.remove(q.root); q.back.map?.dispose(); q.back.dispose(); };
    const sync = () => {
      led.set(INK[state.kit].led); if (mapsKit !== state.kit) { mapsKit = state.kit; const n = surface(INK[state.kit].tint); top.map = n.map; top.roughnessMap = top.metalnessMap = n.orm; top.emissiveMap = n.emi; Object.values(maps).forEach((t) => t.dispose()); maps = n; }
      void load(state.kit); const seen = new Set<string>();
      state.slots.forEach((s, i) => { if (!s.id) return; seen.add(s.id); let q = pieces.get(s.id);
        if (!q) { const root = new Group(), lean = new Group(), shirt = new Group(); const base = new Mesh(baseG, steel); base.castShadow = base.receiveShadow = true;
          shirt.scale.setScalar(TALL); shirt.position.y = TALL * 0.5; shirt.rotation.y = Math.PI; lean.position.y = 0.17; lean.add(shirt); root.add(base, lean); root.position.copy(slotPos(i)); root.position.y = 2.4; scene.add(root);
          q = { root, base, lean, shirt, back: clothMaterial(null, null), slot: i, key: "", born: ready ? clock : 0.25 + (i * 0.055), vy: 0, sway: 0 }; pieces.set(s.id, q); }
        q.slot = i; dress(q); });
      for (const [id, q] of pieces) if (!seen.has(id)) { pieces.delete(id); leaving.push(q); } stir = 2.2; wake(); };

    const cam = { ...VIEWS.board, zoom: 1 }, goal = { ...cam }; let fit = 1, shown: View = view, w = 1, h = 1, span = 0; const touch = new Map<number, [number, number]>();
    const spread = () => { const [a, b] = [...touch.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    canvas.addEventListener("pointerdown", (e) => { touch.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; if (touch.size === 2) span = spread() / goal.zoom; });
    canvas.addEventListener("pointermove", (e) => { const was = touch.get(e.pointerId); if (!was) return; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) { goal.az = clamp(goal.az - (e.clientX - was[0]) * 0.006, -1.1, 1.1); goal.el = clamp(goal.el + (e.clientY - was[1]) * 0.004, 0.42, 1.42); } else if (span) goal.zoom = clamp(spread() / span, 1, 2); stir = 3; wake(); });
    const up = (e: PointerEvent) => { touch.delete(e.pointerId); span = 0; canvas.style.cursor = "grab"; }; canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
    const ray = new Raycaster(), ground = new Plane(new Vector3(0, 1, 0), 0);
    api = { sync, pick(x, y) { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera); return ray.ray.intersectPlane(ground, new Vector3()); } };
    const v = new Vector3(), e1 = new Vector3(); sync();

    return {
      scene, camera,
      update(dt, t) {
        uT.value = t; if (ready) clock += dt; stir -= dt; const k = 1 - Math.exp(-dt * 6);
        if (shown !== view) { shown = view; Object.assign(goal, VIEWS[view], { zoom: 1 }); }
        for (const key of ["az", "el", "dist", "y", "zoom"] as const) cam[key] += (goal[key] - cam[key]) * (1 - Math.exp(-dt * 4));
        const dist = (cam.dist * fit) / cam.zoom; camera.position.set(Math.sin(cam.az) * Math.cos(cam.el) * dist, Math.sin(cam.el) * dist, Math.cos(cam.az) * Math.cos(cam.el) * dist); camera.lookAt(0, cam.y, 0.12); camera.updateMatrixWorld();
        pieces.forEach((q) => { const held = lifted?.slot === q.slot, at = held ? lifted!.at : slotPos(q.slot), r = q.root.position; const f = held ? 1 - Math.exp(-dt * 24) : k;
          q.root.visible = ready && clock >= q.born; if (!q.root.visible) return; const x0 = r.x, z0 = r.z;
          const far = Math.hypot(at.x - r.x, at.z - r.z); r.x += (at.x - r.x) * f; r.z += (at.z - r.z) * f;
          const lift = held ? 0.62 : state.focus === q.slot ? 0.26 : Math.min(far * 0.35, 0.32); // pieces hop when they travel
          const n = 4, hh = dt / n; for (let i = 0; i < n; i++) { q.vy += ((lift - r.y) * 210 - q.vy * 23) * hh; r.y += q.vy * hh; if (r.y < 0) { r.y = 0; q.vy *= -0.18; } }
          q.root.rotation.y = cam.az; // numbers always face you
          q.lean.rotation.x = -cam.el * 0.52; // and lean back towards you, the more the higher you look from
          const v0 = ((r.x - x0) * Math.cos(cam.az) - (r.z - z0) * Math.sin(cam.az)) / Math.max(dt, 0.004); q.sway += (clamp(-v0 * 0.055, -0.4, 0.4) - q.sway) * (1 - Math.exp(-dt * 9)); q.lean.rotation.z = q.sway; // cloth trails behind when it is carried
        });
        for (let i = leaving.length - 1; i >= 0; i--) { const q = leaving[i]; q.root.position.y += dt * 6; q.root.scale.multiplyScalar(1 - dt * 5); if (q.root.position.y > 2.4) { strip(q); leaving.splice(i, 1); } }
        sockets.forEach((g, i) => { const at = slotPos(i); g.position.x += (at.x - g.position.x) * k; g.position.z += (at.z - g.position.z) * k; g.visible = !state.slots[i].id || lifted?.slot === i; });
        target.visible = aimed !== null; if (aimed !== null) { const at = slotPos(aimed); target.position.x = at.x; target.position.z = at.z; }
        state.slots.forEach((s, i) => { const q = s.id ? pieces.get(s.id) : null; v.copy(q ? q.root.position : sockets[i].position); v.y = 0; const depth = camera.position.distanceTo(v);
          e1.set(Math.sin(cam.az), 0, Math.cos(cam.az)).multiplyScalar(0.46).add(v).project(camera); v.project(camera); p.project(i, ((e1.x + 1) / 2) * w, ((1 - e1.y) / 2) * h, depth, ((1 - e1.y) / 2) * h - ((1 - v.y) / 2) * h); });
        renderer.shadowMap.needsUpdate = stir > 0 || clock < 2.5 || !!lifted;
        return true; // the text keeps running while the board is on screen
      },
      resize(cw, ch) { w = cw; h = ch; fit = Math.max(1, 0.75 / camera.aspect) * 1.02; stir = Math.max(stir, 0.5); },
      dispose() { dead = true; [...pieces.values(), ...leaving].forEach(strip); fronts.team.map?.dispose(); fronts.gk.map?.dispose(); Object.values(maps).forEach((t) => t.dispose()); junk.forEach((d) => d.dispose()); },
    };
  }, { low: p.low, maxDpr: 2, shadows: true, touchAction: "pan-y", onFail: p.onFail });

  return {
    set(s) { state = s; api?.sync(); }, view(v) { view = v; wakeStage(); },
    aim(from, x, y) { const at = api?.pick(x, y); if (!at) return null; lifted = { slot: from, at: new Vector3(clamp(at.x, -PW, PW), 0, clamp(at.z, -PH, PH)) }; let best = 1; aimed = null; state.slots.forEach((_, i) => { const d = slotPos(i).distanceTo(lifted!.at); if (d < best) (best = d), (aimed = i); }); wakeStage(); return aimed; },
    drop() { lifted = null; aimed = null; wakeStage(); }, hold: (v) => stage.hold(v), dispose: () => stage.dispose(),
  };
}
