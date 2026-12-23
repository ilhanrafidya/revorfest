import { BufferAttribute, BufferGeometry, CanvasTexture, SRGBColorSpace } from "three";
import type { Kit } from "@/lib/kits";
import { loadImage } from "./card-texture";

export type JerseyMesh = {
  geometry: BufferGeometry;
  map: CanvasTexture;
  /** surface height at a point of the shirt, for sticking the number on */
  depth: (u: number, v: number) => number;
};

/**
 * Turns the flat kit picture into a solid shirt: the further a point is from the outline,
 * the more it is pushed out, front and back. No model file, and it always matches the kit art.
 */
export async function inflateJersey(kit: Kit): Promise<JerseyMesh> {
  const img = await loadImage(`/kits/${kit}.png`);
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 600;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const k = Math.min(488 / img.width, 576 / img.height);
  ctx.drawImage(img, (512 - img.width * k) / 2, (600 - img.height * k) / 2, img.width * k, img.height * k);

  // distance to the outline on a small grid
  const W = 64;
  const H = 75;
  const small = document.createElement("canvas");
  small.width = W;
  small.height = H;
  const sx = small.getContext("2d")!;
  sx.drawImage(c, 0, 0, W, H);
  const a = sx.getImageData(0, 0, W, H).data;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && a[(y * W + x) * 4 + 3] > 120;
  const dist = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      let best = 99;
      for (let j = -16; j <= 16; j++)
        for (let i = -16; i <= 16; i++) {
          const d = i * i + j * j;
          if (d < best * best && !inside(x + i, y + j)) best = Math.sqrt(d);
        }
      dist[y * W + x] = Math.min(best, 16);
    }
  const at = (u: number, v: number) => {
    const x = Math.min(Math.max(u * W - 0.5, 0), W - 1.001);
    const y = Math.min(Math.max(v * H - 0.5, 0), H - 1.001);
    const i = Math.floor(x);
    const j = Math.floor(y);
    const g = (p: number, q: number) => dist[Math.min(q, H - 1) * W + Math.min(p, W - 1)];
    const fx = x - i;
    const fy = y - j;
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
  };
  const depth = (u: number, v: number) => {
    const d = Math.min(Math.max(at(u, v) - 0.9, 0) / 13, 1);
    const folds = 0.012 * Math.sin(u * 21 + v * 9) * Math.sin(v * 13 - u * 4) * d;
    return 0.19 * Math.sin((d * Math.PI) / 2) + folds; // meets at zero, so front and back close up
  };

  const NX = 44;
  const NY = 52;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i <= NX; i++) {
        const u = i / NX;
        const v = j / NY;
        pos.push((u - 0.5) * 0.853, 0.5 - v, side * depth(u, v));
        uv.push(u, 1 - v);
        if (i < NX && j < NY) {
          const q = start + j * (NX + 1) + i;
          if (side > 0) idx.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2);
          else idx.push(q, q + 1, q + NX + 1, q + 1, q + NX + 2, q + NX + 1);
        }
      }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { geometry, map, depth };
}
