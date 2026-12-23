import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import type { Kit } from "@/lib/kits";
import { loadImage } from "./card-texture";

/**
 * The club shirt. The shape was draped in Blender (cloth on an invisible body) and stored as a
 * small quantised file: 1 unit tall, centred, front towards +z. The cloth is the kit art itself.
 */
export type ShirtShape = { front: BufferGeometry; back: BufferGeometry };
const shapes = new Map<string, Promise<ArrayBuffer>>();

export async function loadShirt(low = false): Promise<ShirtShape> {
  const url = low ? "/jersey/shirt-low.bin" : "/jersey/shirt.bin";
  if (!shapes.has(url)) {
    const job = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`shirt ${r.status}`))));
    job.catch(() => shapes.delete(url));
    shapes.set(url, job);
  }
  const buf = await shapes.get(url)!;
  const head = new DataView(buf);
  const n = head.getUint32(4, true);
  const m = head.getUint32(8, true);
  const f = (i: number) => head.getFloat32(12 + i * 4, true);
  let at = 36;
  const q = new Uint16Array(buf, at, n * 3);
  at += n * 6;
  const nrm = new Int8Array(buf, at, n * 3);
  at += n * 3;
  const ex = new Uint8Array(buf, at, n * 3); // back?, occlusion, spare
  at += n * 3;
  const uv = new Uint16Array(buf, at, n * 2);
  at += n * 4;
  const idx = new Uint16Array(buf, at, m);

  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = f(k) + (q[i * 3 + k] / 65535) * f(3 + k);
    const ao = Math.min(0.2 + (ex[i * 3 + 1] / 255) * 1.12, 1);
    col.fill(ao, i * 3, i * 3 + 3);
  }
  const attr = {
    position: new BufferAttribute(pos, 3),
    normal: new BufferAttribute(new Int8Array(nrm), 3, true),
    uv: new BufferAttribute(new Uint16Array(uv), 2, true),
    color: new BufferAttribute(col, 3),
  };
  const side = (back: boolean) => {
    const g = new BufferGeometry();
    for (const [k, a] of Object.entries(attr)) g.setAttribute(k, a);
    const list: number[] = [];
    for (let i = 0; i < m; i += 3) if (!!ex[idx[i] * 3] === back) list.push(idx[i], idx[i + 1], idx[i + 2]);
    g.setIndex(list);
    return g;
  };
  return { front: side(false), back: side(true) };
}

const PRINT: Record<Kit, { ink: string; gk: string; gkInk: string }> = {
  home: { ink: "#0c0c0f", gk: "#1a1b20", gkInk: "#ffffff" },
  away: { ink: "#d7ff3a", gk: "#17181c", gkInk: "#d7ff3a" },
  third: { ink: "#e4e6ff", gk: "#c4c8d6", gkInk: "#0d0f1e" },
};

function toTexture(c: HTMLCanvasElement, aniso: number) {
  const t = new CanvasTexture(c);
  t.flipY = false; // the file counts v from the hem… and the canvas from the collar
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = aniso;
  return t;
}
const blank = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};

export type Cloth = {
  front: (gk?: boolean) => CanvasTexture;
  back: (p: { number: number | null; name?: string; gk?: boolean }) => CanvasTexture;
};

/** One kit's cloth, `size` px wide per side. Textures belong to the caller. */
export async function loadCloth(kit: Kit, size: number, aniso = 8): Promise<Cloth> {
  await document.fonts?.ready;
  const [front, back] = await Promise.all([loadImage(`/jersey/${kit}.webp`), loadImage(`/jersey/${kit}-back.webp`)]);
  const W = size;
  const H = Math.round((size * 520) / 440);
  const k = W / 440; // art pixels
  const ink = PRINT[kit];
  const font = getComputedStyle(document.body).fontFamily;
  const base = (img: HTMLImageElement, gk?: boolean) => {
    const [c, x] = blank(W, H);
    if (gk) {
      x.fillStyle = ink.gk;
      x.fillRect(0, 0, W, H);
    } else x.drawImage(img, 0, 0, W, H);
    // the canvas is read bottom up
    return [c, x] as const;
  };
  const flip = (c: HTMLCanvasElement) => {
    const [o, x] = blank(W, H);
    x.translate(0, H);
    x.scale(1, -1);
    x.drawImage(c, 0, 0);
    return toTexture(o, aniso);
  };
  return {
    front: (gk) => flip(base(front, gk)[0]),
    back({ number, name, gk }) {
      const [c, x] = base(back, gk);
      x.fillStyle = gk ? ink.gkInk : ink.ink;
      x.textAlign = "center";
      if (name) {
        let s = 30 * k;
        x.letterSpacing = `${2.5 * k}px`;
        do x.font = `800 ${s}px ${font}`;
        while (x.measureText(name.toUpperCase()).width > 172 * k && (s -= 1) > 8);
        x.fillText(name.toUpperCase(), 221 * k, 116 * k);
      }
      if (number != null) {
        const t = String(number);
        x.letterSpacing = `${-6 * k}px`;
        x.font = `800 ${(name ? 176 : 206) * k}px ${font}`;
        const b = x.measureText(t);
        x.save();
        x.translate(220 * k, (name ? 212 : 200) * k);
        x.scale(0.84, 1.08); // shirt numbers are narrow
        x.translate((b.actualBoundingBoxLeft - b.actualBoundingBoxRight) / 2, (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2);
        x.fillText(t, 0, 0);
        x.restore();
      }
      return flip(c);
    },
  };
}

/** Knit: a fine diagonal weave that only shows up close. */
export function weave(): CanvasTexture {
  const [c, x] = blank(32, 32);
  x.fillStyle = "#808080";
  x.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? "#b4b4b4" : "#5a5a5a";
      x.beginPath();
      x.ellipse(i * 8 + 4, j * 8 + 4, 3.4, 2.2, (i + j) % 2 ? 0.7 : -0.7, 0, 7);
      x.fill();
    }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(58, 68);
  t.anisotropy = 4;
  return t;
}

export function clothMaterial(map: CanvasTexture | null, knit: CanvasTexture | null) {
  return new MeshPhysicalMaterial({
    map,
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.68,
    metalness: 0,
    sheen: 0.12,
    sheenRoughness: 0.45,
    sheenColor: new Color("#8fa0c8"),
    ...(knit ? { bumpMap: knit, bumpScale: 0.55 } : {}),
  });
}

export function makeShirt(shape: ShirtShape, front: MeshPhysicalMaterial, back: MeshPhysicalMaterial) {
  const g = new Group();
  const a = new Mesh(shape.front, front);
  const b = new Mesh(shape.back, back);
  a.castShadow = b.castShadow = true;
  g.add(a, b);
  return g;
}
