import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";

export type TrophyKind = "pots" | "boot" | "assist" | "potw";

/** Every trophy is about 3 units tall, standing on y = 0. */
export function buildTrophy(kind: TrophyKind, plaque: [string, string]): { group: Group; dispose: () => void } {
  const group = new Group();
  const junk = new Set<{ dispose: () => void }>();
  const add = (g: BufferGeometry, m: Material, at?: (o: Mesh) => void, to: Group = group) => {
    const o = new Mesh(g, m);
    o.castShadow = true;
    at?.(o);
    to.add(o);
    junk.add(g).add(m);
    return o;
  };

  const gold = new MeshPhysicalMaterial({ color: "#ffbf5e", metalness: 1, roughness: 0.17, clearcoat: 0.4, clearcoatRoughness: 0.1 });
  const satin = new MeshPhysicalMaterial({ color: "#e0a24a", metalness: 1, roughness: 0.42 });
  const silver = new MeshPhysicalMaterial({ color: "#d9d8e6", metalness: 1, roughness: 0.13, clearcoat: 0.4 });
  const violet = new MeshPhysicalMaterial({ color: "#6d32f0", metalness: 0.85, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 });
  const black = new MeshPhysicalMaterial({ color: "#0a0a0e", metalness: 0.2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05 });

  // plinth, shared by all four
  const lathe = (pts: [number, number][], seg = 72) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg);
  add(lathe([[0, 0], [0.86, 0], [0.88, 0.02], [0.88, 0.1], [0.86, 0.12], [0.8, 0.13], [0.8, 0.5], [0.78, 0.53], [0, 0.53]]), black);
  const trim = kind === "pots" || kind === "assist" ? silver : gold;
  add(new TorusGeometry(0.805, 0.016, 10, 72), trim, (o) => (o.rotation.x = Math.PI / 2, o.position.y = 0.135));
  add(new TorusGeometry(0.785, 0.014, 10, 72), trim, (o) => (o.rotation.x = Math.PI / 2, o.position.y = 0.525));
  // engraved plate, bent around the front of the plinth
  const plate = new CylinderGeometry(0.812, 0.812, 0.26, 40, 1, true, -0.62, 1.24);
  const label = engraving(plaque, kind);
  junk.add(label);
  add(plate, new MeshStandardMaterial({ map: label, metalness: 0.75, roughness: 0.34 }), (o) => (o.position.y = 0.33));

  if (kind === "potw") {
    // a classic two-handled cup
    add(
      lathe([[0, 0.53], [0.5, 0.53], [0.5, 0.58], [0.34, 0.63], [0.16, 0.74], [0.1, 0.92], [0.1, 1.06], [0.17, 1.12], [0.17, 1.17], [0.1, 1.22], [0.13, 1.28], [0.38, 1.4], [0.6, 1.62], [0.72, 1.95], [0.76, 2.35], [0.8, 2.72], [0.85, 2.78], [0.85, 2.82], [0.79, 2.82], [0.74, 2.7], [0.7, 2.35], [0.64, 1.98], [0.5, 1.68], [0.3, 1.5], [0, 1.46]], 96),
      gold,
    );
    for (let i = 0; i < 24; i++) {
      // gadroons around the bowl
      const a = (i / 24) * Math.PI * 2;
      const c = new CatmullRomCurve3([[0.2, 1.3], [0.42, 1.41], [0.62, 1.62], [0.735, 1.93], [0.752, 2.05]].map(([r, y]) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)));
      add(new TubeGeometry(c, 14, 0.024, 6), satin);
    }
    add(new TorusGeometry(0.775, 0.022, 10, 96), satin, (o) => (o.rotation.x = Math.PI / 2, o.position.y = 2.28));
    for (const s of [-1, 1]) {
      const c = new CatmullRomCurve3([[0.77, 2.56], [1.02, 2.72], [1.28, 2.56], [1.3, 2.2], [1.08, 1.88], [0.86, 1.78], [0.68, 1.8]].map(([x, y]) => new Vector3(s * x, y, 0)));
      add(taper(c, 60, (t) => 0.05 + 0.03 * Math.sin(t * Math.PI)), gold);
      add(new SphereGeometry(0.065, 20, 14), gold, (o) => o.position.set(s * 0.68, 1.8, 0));
      add(new SphereGeometry(0.07, 20, 14), gold, (o) => o.position.set(s * 0.8, 2.57, 0));
    }
    const star = new ExtrudeGeometry(starShape(0.27, 0.115), { depth: 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.022, bevelSegments: 3 });
    add(star, gold, (o) => (o.position.set(0, 2.5 - 0.42, 0.755), (o.rotation.x = -0.09)));
  } else if (kind === "pots") {
    // three ribbons twist up and hold a crown-cut crystal
    add(lathe([[0, 0.53], [0.52, 0.53], [0.52, 0.57], [0.4, 0.63], [0.2, 0.7], [0, 0.72]], 72), silver);
    for (let k = 0; k < 3; k++) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const a = k * 2.094 + t * 3.5;
        const r = 0.34 - 0.24 * Math.sin(Math.min(t * 1.35, 1) * Math.PI) + 0.4 * Math.pow(t, 2.6);
        pts.push(new Vector3(Math.cos(a) * r, 0.62 + t * 1.75, Math.sin(a) * r));
      }
      add(taper(new CatmullRomCurve3(pts), 120, (t) => 0.085 * (1 - t * 0.66) + 0.012, 0.42), k ? silver : violet);
    }
    const gem = new IcosahedronGeometry(0.62, 1);
    const p = gem.attributes.position;
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = v.clone().normalize();
      const k = 1 + 0.2 * Math.max(n.y, 0) - 0.13 * Math.abs(Math.sin(Math.atan2(n.z, n.x) * 3)) * (1 - Math.abs(n.y));
      p.setXYZ(i, v.x * k * 0.92, v.y * (n.y > 0 ? 1.18 : 1.05) * k, v.z * k * 0.92);
    }
    gem.computeVertexNormals();
    const crystal = new MeshPhysicalMaterial({ color: "#7a3cff", metalness: 0.35, roughness: 0.03, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 420], emissive: new Color("#4a12c8"), emissiveIntensity: 0.16 });
    add(gem, crystal, (o) => (o.position.y = 2.42));
    // crown points around it
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const tall = i % 3 === 0;
      const c = new CatmullRomCurve3([new Vector3(Math.cos(a) * 0.5, 2.14, Math.sin(a) * 0.5), new Vector3(Math.cos(a) * 0.72, 2.4, Math.sin(a) * 0.72), new Vector3(Math.cos(a) * 0.84, tall ? 2.95 : 2.7, Math.sin(a) * 0.84)]);
      add(taper(c, 20, (t) => 0.042 * (1 - t) + 0.006), silver);
      add(new SphereGeometry(tall ? 0.05 : 0.034, 18, 12), tall ? violet : silver, (o) => o.position.set(Math.cos(a) * 0.84, tall ? 2.97 : 2.715, Math.sin(a) * 0.84));
    }
    add(new TorusGeometry(0.53, 0.032, 12, 72), silver, (o) => (o.rotation.x = Math.PI / 2, o.position.y = 2.13));
  } else if (kind === "assist") {
    // the pass: a ribbon sweeps up and delivers the ball
    const path = new CatmullRomCurve3([[-0.42, 0.56, 0.1], [-0.62, 0.9, 0.16], [-0.5, 1.35, 0.1], [0.05, 1.62, -0.06], [0.52, 1.5, -0.12], [0.62, 1.22, 0.02], [0.34, 1.06, 0.16], [0.02, 1.3, 0.14], [0.0, 1.75, 0.04], [0.06, 1.98, 0]].map(([x, y, z]) => new Vector3(x, y, z)));
    add(taper(path, 200, (t) => 0.17 - 0.115 * t, 0.42), silver);
    const inner = new CatmullRomCurve3(path.getPoints(60).map((q, i) => new Vector3(q.x * 0.98, q.y + 0.012, q.z + 0.075 - 0.035 * (i / 60))));
    add(taper(inner, 160, (t) => 0.036 - 0.018 * t), violet);
    add(lathe([[0, 0.53], [0.5, 0.53], [0.5, 0.57], [0.3, 0.62], [0, 0.64]], 72), silver);
    const { geo } = football(0.5, 30);
    add(geo, new MeshPhysicalMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.08 }), (o) => (o.position.set(0.06, 2.46, 0), o.rotation.set(0.35, 0.3, 0.1)));
    for (const [r, rx, rz] of [[0.72, 1.25, 0.35], [0.8, 1.7, -0.28]] as const) add(new TorusGeometry(r, 0.012, 8, 120, Math.PI * 1.45), violet, (o) => (o.position.set(0.06, 2.46, 0), o.rotation.set(rx, 0, rz)));
  } else {
    // Golden Boot
    add(lathe([[0, 0.53], [0.56, 0.53], [0.56, 0.57], [0.4, 0.62], [0.13, 0.72], [0.075, 0.9], [0.07, 1.25], [0.12, 1.42], [0.2, 1.56], [0, 1.6]], 72), satin);
    const boot = new Group();
    boot.position.set(0.02, 1.43, 0);
    boot.rotation.set(0, -0.3, 0.13);
    boot.scale.setScalar(1.12);
    group.add(boot);
    makeBoot(boot, add, gold, satin, black);
  }
  return { group, dispose: () => junk.forEach((d) => d.dispose()) };
}

/** A tube whose radius changes along the way; `flat` squashes it into a ribbon. */
function taper(curve: CatmullRomCurve3, seg: number, r: (t: number) => number, flat = 1): BufferGeometry {
  const R = 14;
  const f = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [];
  const idx: number[] = [];
  const c = new Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, c);
    const N = f.normals[i];
    const B = f.binormals[i];
    for (let j = 0; j <= R; j++) {
      const a = (j / R) * Math.PI * 2;
      const x = Math.cos(a) * r(t);
      const y = Math.sin(a) * r(t) * flat;
      pos.push(c.x + N.x * x + B.x * y, c.y + N.y * x + B.y * y, c.z + N.z * x + B.z * y);
      if (i < seg && j < R) {
        const k = i * (R + 1) + j;
        idx.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function starShape(R: number, r: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r : R;
    if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  return s;
}

/** Truncated-icosahedron panels pressed into a sphere: 12 dark pentagons, 20 light hexagons. */
export function football(R: number, detail: number, patch = "#4b1fc0") {
  const g = new IcosahedronGeometry(1, detail);
  const p = (1 + Math.sqrt(5)) / 2;
  const pent: Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-p, p]) pent.push(new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a));
  pent.forEach((v) => v.normalize());
  const hex: Vector3[] = [];
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++)
        if (pent[i].dot(pent[j]) > 0.4 && pent[j].dot(pent[k]) > 0.4 && pent[i].dot(pent[k]) > 0.4) hex.push(pent[i].clone().add(pent[j]).add(pent[k]).normalize());
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const v = new Vector3();
  const dark = new Color(patch);
  const light = new Color("#e9e6f5");
  const seam = new Color("#15101f");
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let a = -9, b = -9, isPent = false;
    pent.forEach((q) => { const d = Math.acos(Math.min(v.dot(q), 1)) * -1 - 0.053; if (d > a) { b = a; a = d; isPent = true; } else if (d > b) b = d; });
    hex.forEach((q) => { const d = -Math.acos(Math.min(v.dot(q), 1)); if (d > a) { b = a; a = d; isPent = false; } else if (d > b) b = d; });
    const e = Math.min((a - b) / 0.075, 1);
    const puff = 1 - Math.pow(1 - e, 2.4);
    v.multiplyScalar(R * (0.965 + 0.035 * puff));
    pos.setXYZ(i, v.x, v.y, v.z);
    c.copy(isPent ? dark : light).lerp(seam, e < 0.22 ? 1 - e / 0.22 : 0);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(col, 3));
  // smooth normals across the split vertices of the icosphere
  const sum = new Map<string, Vector3>();
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    if (!sum.has(k)) sum.set(k, new Vector3());
    sum.get(k)!.add(v.fromBufferAttribute(n, i));
  }
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(key(i))!;
    v.copy(s).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return { geo: g };
}

type Add = (g: BufferGeometry, m: Material, at?: (o: Mesh) => void, to?: Group) => Mesh;

/** A low-cut boot, lofted from cross-sections between heel and toe. */
function makeBoot(to: Group, add: Add, gold: Material, satin: Material, dark: Material) {
  // monotone cubic through the keys: smooth, and it never overshoots
  const lerpKeys = (k: [number, number][], t: number) => {
    let i = 0;
    while (i < k.length - 2 && t > k[i + 1][0]) i++;
    const slope = (j: number) => (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]);
    const tan = (j: number) => {
      if (j === 0) return slope(0);
      if (j === k.length - 1) return slope(j - 1);
      const a = slope(j - 1);
      const b = slope(j);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const h = k[i + 1][0] - k[i][0];
    const u = Math.min(Math.max((t - k[i][0]) / h, 0), 1);
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h * tan(i) + (3 * u2 - 2 * u3) * k[i + 1][1] + (u3 - u2) * h * tan(i + 1);
  };
  const L = 2.15;
  const top: [number, number][] = [[0, 0.5], [0.05, 0.84], [0.14, 0.95], [0.27, 0.86], [0.38, 0.9], [0.46, 0.8], [0.62, 0.54], [0.8, 0.38], [0.92, 0.3], [0.975, 0.22], [1, 0.12]];
  const bottom: [number, number][] = [[0, 0.16], [0.06, 0.03], [0.3, 0.05], [0.45, 0.09], [0.62, 0.03], [0.85, 0.03], [0.97, 0.07], [1, 0.115]];
  const wide: [number, number][] = [[0, 0.03], [0.04, 0.17], [0.14, 0.24], [0.35, 0.23], [0.5, 0.25], [0.7, 0.32], [0.85, 0.3], [0.94, 0.225], [0.98, 0.14], [1, 0.0]];
  const lean = (t: number) => 0.07 * Math.sin(t * Math.PI * 1.3 - 0.5); // feet aren't straight
  const point = (t: number, a: number, grow = 0) => {
    const y0 = lerpKeys(bottom, t) - grow * 0.3;
    const y1 = lerpKeys(top, t) + grow;
    const w = lerpKeys(wide, t) + grow;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const h = (y1 - y0) / 2;
    // flat underneath, narrow on top
    const pow = sa < 0 ? 0.55 : 0.86;
    const pinch = sa > 0 ? 1 - 0.42 * sa * Math.min((y1 - y0) / 0.8, 1) : 1;
    return new Vector3((t - 0.42) * L, y0 + h + Math.sign(sa) * Math.pow(Math.abs(sa), pow) * h, Math.sign(ca) * Math.pow(Math.abs(ca), 0.85) * w * pinch + lean(t));
  };
  const loft = (t0: number, t1: number, a0: number, a1: number, S: number, R: number, grow = 0) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= S; i++)
      for (let j = 0; j <= R; j++) {
        const q = point(t0 + ((t1 - t0) * i) / S, a0 + ((a1 - a0) * j) / R, grow);
        pos.push(q.x, q.y, q.z);
        if (i < S && j < R) {
          const k = i * (R + 1) + j;
          idx.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1);
        }
      }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  (gold as MeshPhysicalMaterial).side = 2;
  add(loft(0.001, 0.999, -Math.PI / 2, Math.PI * 1.5, 120, 56), gold, undefined, to);
  // sole plate and heel counter sit slightly proud of the upper
  add(loft(0.012, 0.985, -Math.PI * 0.93, -Math.PI * 0.07, 110, 30, 0.016), satin, undefined, to);
  add(loft(0.004, 0.17, -0.55, Math.PI + 0.55, 30, 40, 0.012), satin, undefined, to);
  // collar opening
  const rim: Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const t = 0.245 + 0.165 * Math.cos(a);
    const q = point(t, Math.PI / 2);
    rim.push(new Vector3(q.x, q.y + 0.012, lean(t) + 0.105 * Math.sin(a)));
  }
  const loop = new CatmullRomCurve3(rim.slice(0, -1), true);
  add(new TubeGeometry(loop, 90, 0.026, 10, true), satin, undefined, to);
  const hole = new Shape(loop.getPoints(48).map((q) => new Vector2(q.x, q.z)));
  const lid = new ExtrudeGeometry(hole, { depth: 0.002, bevelEnabled: false });
  const lp = lid.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i);
    const z = lp.getY(i);
    lp.setXYZ(i, x, point(x / L + 0.42, Math.PI / 2).y + 0.008, z);
  }
  lid.computeVertexNormals();
  (dark as MeshPhysicalMaterial).side = 2;
  add(lid, dark, undefined, to);
  // laces
  for (let i = 0; i < 6; i++) {
    const t = 0.455 + i * 0.043;
    const c = new CatmullRomCurve3([-0.62, -0.32, 0, 0.32, 0.62].map((d) => point(t + Math.abs(d) * 0.012, Math.PI / 2 + d * 1.15, 0.018)));
    add(new TubeGeometry(c, 20, 0.0185, 8), satin, undefined, to);
  }
  // three stripes of stitching along the instep
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const c = new CatmullRomCurve3([0.16, 0.42, 0.68, 0.94].map((u) => point(0.52 + i * 0.075 - u * 0.09, s > 0 ? u * 1.05 : Math.PI - u * 1.05, 0.004)));
      add(new TubeGeometry(c, 22, 0.011, 6), satin, undefined, to);
    }
  // studs
  for (const [t, z] of [[0.1, 0.13], [0.1, -0.13], [0.2, 0.13], [0.2, -0.13], [0.6, 0.2], [0.6, -0.2], [0.73, 0.23], [0.73, -0.22], [0.86, 0.15], [0.86, -0.14]] as const) {
    const y = lerpKeys(bottom, t);
    add(new CylinderGeometry(0.052, 0.03, 0.15, 18), satin, (o) => o.position.set((t - 0.42) * L, y - 0.07, z + lean(t)), to);
  }
}

function engraving([a, b]: [string, string], kind: TrophyKind): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 264;
  const x = c.getContext("2d")!;
  const cool = kind === "pots" || kind === "assist";
  x.fillStyle = cool ? "#b9b6cb" : "#c8923f";
  x.fillRect(0, 0, 1024, 264);
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(${i % 2 ? "255,255,255" : "0,0,0"},${0.05 * Math.random()})`;
    x.fillRect(0, Math.random() * 264, 1024, 1 + Math.random() * 2);
  }
  x.strokeStyle = "rgba(0,0,0,.35)";
  x.lineWidth = 4;
  x.strokeRect(16, 16, 992, 232);
  x.fillStyle = cool ? "#14101f" : "#221403";
  x.textAlign = "center";
  const f = getComputedStyle(document.body).fontFamily;
  const fit = (s: string, y: number, size: number, w: number) => {
    do x.font = `${w} ${size}px ${f}`;
    while (x.measureText(s).width > 900 && (size -= 4) > 20);
    x.fillText(s, 512, y);
  };
  fit(a.toUpperCase(), 136, 104, 800);
  fit(b.toUpperCase(), 208, 52, 600);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
