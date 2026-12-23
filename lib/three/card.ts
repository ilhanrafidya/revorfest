import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from "three";
import type { Finish } from "@/lib/card-finish";
import type { Kit } from "@/lib/kits";
import { BACK_FRAG, BAKE_FRAG, BAKE_VERT, BODY_FRAG, BODY_VERT, CARD_VERT, FRONT_FRAG } from "./card-glsl";
import { CARD_H, CARD_W, HUB, drawFace, drawPhoto, loadImage, type CardFace } from "./card-texture";

const U = 100; // card pixels per world unit
export const SIZE = new Vector2(CARD_W / U, CARD_H / U);
const FINISH_ID: Record<Finish, number> = { default: 0, gold: 1, violet: 2, weak: 3 };
const KIT_LOOK: Record<Kit, { id: number; a: string; b: string; accent: string }> = {
  home: { id: 0, a: "#c9cad0", b: "#050506", accent: "#f5f5f7" },
  away: { id: 1, a: "#1d4fb0", b: "#0a1d4d", accent: "#d7ff3a" },
  third: { id: 2, a: "#0b0d22", b: "#2e3388", accent: "#8f96ff" },
};
/** Season awards other than the violet one: a dark ground with the award drawn into it. */
const MOTIF = {
  net: { id: 3, a: "#0c0a07", b: "#f0b548" }, // Golden Boot: the back of the net
  flow: { id: 4, a: "#0a3b34", b: "#7ff0d4" }, // Playmaker: passing lanes
  rays: { id: 5, a: "#0a1c4c", b: "#a9caff" }, // Man of the Match: floodlights
  lanes: { id: 6, a: "#3b1604", b: "#ffae5c" }, // Ever-present: laps of the track
} as const;
const METAL: Record<Finish, [string, string]> = {
  default: ["#8c8f98", "#5a80ff"],
  gold: ["#f0b65c", "#ff9e40"],
  violet: ["#a78bfa", "#8b5cf6"],
  weak: ["#5b5557", "#ff2a1a"],
};

function rounded(w: number, h: number, r: number) {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function faceUv(g: BufferGeometry) {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SIZE.x + 0.5, p.getY(i) / SIZE.y + 0.5);
  return g;
}
function tex(c: HTMLCanvasElement | HTMLImageElement, aniso: number, premul = false) {
  const t = new CanvasTexture(c as HTMLCanvasElement);
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = aniso;
  t.premultiplyAlpha = premul;
  return t;
}

export type Card3D = {
  group: Group;
  /** Call after moving the card, before rendering. */
  sync: (camera: PerspectiveCamera, t: number) => void;
  setFace: (f: CardFace) => void;
  /** 0 = unlit silhouette, 1 = fully lit. */
  lit: (v: number) => void;
  /** The baked pattern, so another card can crack along the same lines. */
  pattern: Texture;
  /** Drives the fracture of a card built with `fracture`. */
  fracture: (red: number, crack: number, breakUp: number) => void;
  /** 0..1 light sweep across the foil. */
  flash: (v: number) => void;
  dispose: () => void;
};

/** Builds one card. The pattern is baked once on the GPU; per frame it is a single shaded quad. */
export async function buildCard(renderer: WebGLRenderer, face: CardFace, photo: string | null, kit: Kit, opts: { fracture?: Texture } = {}): Promise<Card3D> {
  await document.fonts?.ready;
  const kitLook = KIT_LOOK[kit];
  const shade = (k: number) => `#${new Color(face.tone).multiplyScalar(k).getHexString()}`;
  const motif = face.motif ? MOTIF[face.motif] : null;
  const look = motif ? { ...motif, accent: face.tone ?? motif.b } : face.tone ? { id: 1, a: shade(0.42), b: shade(0.07), accent: face.tone } : kitLook;
  const accent = face.finish === "gold" ? "#ffd68a" : face.finish === "violet" ? "#a78bfa" : face.finish === "weak" ? "#ff453a" : look.accent;
  const [photoCanvas, crest] = await Promise.all([drawPhoto(photo, face.name, face.finish, accent), loadImage("/brand/crest.png").catch(() => null)]);
  const art = drawFace(face, accent);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const junk: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (junk.push(x), x);

  const tFront = keep(tex(art.front, aniso, true));
  const tMask = keep(tex(art.mask, aniso));
  const tPhoto = keep(tex(photoCanvas, aniso));
  const blank = document.createElement("canvas");
  blank.width = blank.height = 2;
  const tCrest = keep(tex(crest ?? blank, aniso));

  const FINISH = FINISH_ID[face.finish];
  const hub = new Vector2((HUB.x - CARD_W / 2) / U, (CARD_H / 2 - HUB.y) / U);

  // bake
  const rt = keep(new WebGLRenderTarget(720, 1248, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }));
  rt.texture.anisotropy = aniso;
  const bakeMat = new ShaderMaterial({
    vertexShader: BAKE_VERT,
    fragmentShader: BAKE_FRAG,
    defines: { FINISH },
    uniforms: { uSize: { value: SIZE }, uHub: { value: hub }, uKit: { value: look.id } },
    depthTest: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), bakeMat);
  quad.frustumCulled = false;
  const bakeScene = new Scene();
  bakeScene.add(quad);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(bakeScene, new OrthographicCamera());
  renderer.setRenderTarget(prev);
  bakeMat.dispose();
  quad.geometry.dispose();

  const rot = new Matrix3();
  const cam = new Vector3();
  const lit = { value: 1 };
  const [metal, rim] = motif ? [motif.b, motif.b] : METAL[face.finish];
  const shared = { uCam: { value: cam }, uRot: { value: rot }, uLit: lit, uSize: { value: SIZE } };
  const lin = (c: string) => ({ value: new Color(c) }); // three converts hex to linear

  const front = keep(
    new ShaderMaterial({
      vertexShader: CARD_VERT,
      fragmentShader: FRONT_FRAG,
      defines: { FINISH, ...(opts.fracture ? { FRACTURE: 1 } : {}) },
      uniforms: {
        ...shared,
        ...(opts.fracture ? { uShard: { value: opts.fracture }, uRed: { value: 0 }, uCrack: { value: 0 }, uBreak: { value: 0 } } : {}),
        uFront: { value: tFront as Texture },
        uMask: { value: tMask as Texture },
        uPhoto: { value: tPhoto as Texture },
        uBake: { value: rt.texture },
        uTime: { value: 0 },
        uHasPhoto: { value: photo ? 1 : 0 },
        uFlash: { value: 0 },
        uKit: { value: look.id },
        uHub: { value: hub },
        uHubR: { value: HUB.r / U },
        uA: lin(look.a),
        uB: lin(look.b),
        uAccent: lin(accent),
      },
    }),
  );
  const body = keep(new ShaderMaterial({ vertexShader: BODY_VERT, fragmentShader: BODY_FRAG, uniforms: { ...shared, uMetal: lin(metal), uRim: lin(rim) } }));
  const back = keep(
    new ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: BACK_FRAG, uniforms: { ...shared, uCrest: { value: tCrest as Texture }, uMetal: lin(metal), uA: lin(look.a), uRim: lin(rim) } }),
  );

  const T = 0.055; // thickness
  const B = 0.022; // bevel
  const shape = rounded(SIZE.x - B * 2, SIZE.y - B * 2, 0.24);
  const bodyGeo = keep(new ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelSize: B, bevelThickness: B, bevelSegments: 3, curveSegments: 14 }));
  bodyGeo.translate(0, 0, -T / 2);
  // The body is only a rim: its flat front and back sat a hair behind the printed faces, and Apple GPUs
  // then drew blocks of the wrong one. With nothing back there, nothing can show through.
  const rimOnly = bodyGeo.groups[1];
  bodyGeo.clearGroups();
  bodyGeo.setDrawRange(rimOnly.start, rimOnly.count);
  const faceShape = rounded(SIZE.x - B * 1.2, SIZE.y - B * 1.2, 0.25);
  const frontGeo = keep(faceUv(new ShapeGeometry(faceShape, 14)));
  const backGeo = keep(faceUv(new ShapeGeometry(faceShape, 14)));
  const zf = T / 2 + B + 0.004;
  frontGeo.translate(0, 0, zf);
  backGeo.rotateY(Math.PI);
  backGeo.translate(0, 0, -zf);

  const group = new Group();
  group.add(new Mesh(bodyGeo, body), new Mesh(frontGeo, front), new Mesh(backGeo, back));
  const inv = new Matrix4();

  return {
    group,
    sync(camera, t) {
      group.updateWorldMatrix(true, false);
      inv.copy(group.matrixWorld).invert();
      cam.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
      rot.setFromMatrix4(group.matrixWorld);
      const s = 1 / Math.hypot(rot.elements[0], rot.elements[1], rot.elements[2]);
      rot.multiplyScalar(s);
      front.uniforms.uTime.value = t;
    },
    setFace(f) {
      drawFace(f, accent, art);
      tFront.needsUpdate = true;
      tMask.needsUpdate = true;
    },
    lit: (v) => void (lit.value = v),
    pattern: rt.texture,
    fracture(red, crack, breakUp) {
      if (!opts.fracture) return;
      front.uniforms.uRed.value = red;
      front.uniforms.uCrack.value = crack;
      front.uniforms.uBreak.value = breakUp;
    },
    flash: (v) => void (front.uniforms.uFlash.value = v),
    dispose: () => junk.forEach((j) => j.dispose()),
  };
}
