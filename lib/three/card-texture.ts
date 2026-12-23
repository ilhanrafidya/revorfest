import { FINISH_LABEL, type Finish } from "@/lib/card-finish";

/** Everything the card prints. Same numbers as the 2D card. */
export type CardFace = {
  name: string;
  number: number;
  positions: string[];
  finish: Finish;
  scope: string;
  rating: string;
  stats: [string, string][];
  badges: { icon: string; text: string; tone: "violet" | "gold" | "red" | "boot" | "teal" }[];
  season?: string;
  /** Wrapped: its own colour and words */
  tone?: string;
  /** what is engraved in the material, for a card with a tone */
  motif?: "net" | "flow" | "rays" | "lanes";
  sub?: string;
  edition?: string;
  /** two short lines, top right */
  top?: [string, string];
};

export const CARD_W = 300;
export const CARD_H = 520;
const S = 3;
/** Photo porthole, in card units from the top-left corner. */
export const HUB = { x: 150, y: 172, r: 74 };

type Pass = "color" | "number" | "height" | "metal";
const INK: Record<Finish, { hi: string; top: string; low: string; mute: string; line: string }> = {
  default: { hi: "var", top: "#f5f5f7", low: "#f5f5f7", mute: "rgba(245,245,247,.62)", line: "rgba(255,255,255,.16)" },
  gold: { hi: "#1c1202", top: "#1c1202", low: "#ffe9bd", mute: "rgba(247,214,150,.78)", line: "rgba(221,177,104,.38)" },
  violet: { hi: "#ffffff", top: "#ffffff", low: "#f1ecff", mute: "rgba(212,200,255,.74)", line: "rgba(167,139,250,.38)" },
  weak: { hi: "#ff5a4d", top: "#ece7e7", low: "#ece7e7", mute: "rgba(236,222,222,.60)", line: "rgba(255,90,77,.30)" },
};
const TONE = {
  violet: ["rgba(139,92,246,.30)", "#dcd2ff"],
  gold: ["rgba(221,177,104,.24)", "#f6d594"],
  red: ["rgba(255,69,58,.24)", "#ff8d84"],
  boot: ["rgba(10,9,6,.72)", "#ffd479"],
  teal: ["rgba(23,180,141,.26)", "#8ff0d6"],
} as const;
const ICON: Record<string, string> = {
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z",
  cleat: "M3 15.5V8h5l1 3.2c3.6.5 7.4 1.6 10 3.2.9.6.6 2.1-.5 2.1H3zM6 17v2M10 17v2M14 17v2M18 17v2",
  assist: "M4 17c4-1 6-5 8-10M12 7l-3 1M12 7l1 3M21 17a3 3 0 1 1-6 0a3 3 0 0 1 6 0",
  trophy: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6",
  sad: "M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0M9 10h.01M15 10h.01M9 16c1.6-1.5 4.4-1.5 6 0",
};

function font(): string {
  // next/font renames Inter, so read the real family from the page
  return getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
}

type TextOpts = { size: number; weight?: number; color: string; align?: CanvasTextAlign; track?: number; max?: number; metal?: boolean; flat?: boolean };

function paint(ctx: CanvasRenderingContext2D, c: CardFace, pass: Pass, accent: string, family: string) {
  const ink = INK[c.finish];
  const hi = c.tone ? "#ffffff" : ink.hi === "var" ? accent : ink.hi;
  const label = { ...FINISH_LABEL[c.finish], ...(c.edition ? { edition: c.edition } : {}), ...(c.top ? { top: c.top } : {}) };
  const solid = pass !== "color";
  const chan = pass === "number" ? "#f00" : pass === "height" ? "#0f0" : "#00f";

  const text = (s: string, x: number, y: number, o: TextOpts) => {
    if (pass === "number") return;
    if (pass === "metal" && !o.metal) return;
    if (pass === "height" && o.flat) return;
    let size = o.size;
    const set = () => (ctx.font = `${o.weight ?? 700} ${size}px ${family}`);
    const width = () => ctx.measureText(s).width + (o.track ?? 0) * Math.max(s.length - 1, 0);
    set();
    if (o.max) while (width() > o.max && size > 9) (size -= 0.5), set();
    ctx.fillStyle = solid ? chan : o.color;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    const w = width();
    let px = o.align === "center" ? x - w / 2 : o.align === "right" ? x - w : x;
    if (!o.track) return void ctx.fillText(s, px, y);
    // letterSpacing isn't in every Safari, so track by hand
    for (const ch of s) {
      ctx.fillText(ch, px, y);
      px += ctx.measureText(ch).width + o.track;
    }
  };

  if (pass === "number") {
    if (!c.number) return;
    ctx.fillStyle = "#f00";
    ctx.font = `800 176px ${family}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    const n = String(c.number);
    ctx.save();
    ctx.translate(CARD_W + 4, 126);
    ctx.scale(0.94, 1);
    ctx.fillText(n, 0, 0);
    ctx.restore();
    return;
  }

  text(c.rating, 22, 66, { size: 54, weight: 800, color: hi, track: -2.6, metal: c.finish !== "gold" });
  text(c.positions[0] ?? "", 24, 86, { size: 14, weight: 800, color: ink.top, track: 2 });
  if (label.top) {
    text(label.top[0], CARD_W - 24, 34, { size: 11, weight: 800, color: ink.top, align: "right", track: 1.4 });
    text(label.top[1], CARD_W - 24, 48, { size: 11, weight: 800, color: ink.top, align: "right", track: 1.4 });
  } else {
    if (c.number) text(`#${c.number}`, CARD_W - 24, 44, { size: 24, weight: 800, color: ink.top, align: "right", track: -0.6 });
    text("REVORFEST", CARD_W - 24, 59, { size: 10, weight: 700, color: ink.mute, align: "right", track: 1.4, flat: true });
  }

  // ring around the photo
  {
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, HUB.r + 2.2, 0, Math.PI * 2);
    ctx.lineWidth = 4.4;
    ctx.strokeStyle = solid ? chan : c.finish === "gold" ? "#ffdf9e" : c.finish === "violet" ? "#cdbdff" : c.finish === "weak" ? "#8d8587" : accent;
    ctx.stroke();
  }

  text(c.name.toUpperCase(), CARD_W / 2, 290, { size: 32, weight: 800, color: c.finish === "gold" ? "#ffe6b0" : ink.low, align: "center", track: -0.6, max: 250, metal: true });
  const sub = c.sub ? c.sub : label.top ? [`#${c.number}`, c.season ?? c.positions.join(" · ")].join(" · ") : c.positions.join(" · ");
  text(sub, CARD_W / 2, c.sub ? 312 : 309, { size: c.sub ? 17 : 12, weight: c.sub ? 700 : 600, color: c.sub ? accent : ink.mute, align: "center", flat: true, max: 250 });

  if (pass === "color") {
    ctx.fillStyle = ink.line;
    ctx.fillRect(26, 326, CARD_W - 52, 1);
  }
  c.stats.slice(0, 6).forEach(([k, v], i) => {
    const x = 62 + (i % 3) * 88;
    const y = 360 + Math.floor(i / 3) * 48;
    text(v, x, y, { size: 24, weight: 700, color: ink.low, align: "center", track: -0.6, max: 80 });
    text(k, x, y + 14, { size: 10, weight: 600, color: ink.mute, align: "center", track: 1.1, flat: true });
  });

  // badges, wrapped and centred, two rows at most
  if (pass === "color") {
    ctx.font = `600 11px ${family}`;
    const rows: { w: number; items: { w: number; b: CardFace["badges"][number] }[] }[] = [{ w: 0, items: [] }];
    for (const b of c.badges) {
      const w = ctx.measureText(b.text).width + 32;
      let row = rows[rows.length - 1];
      if (row.items.length && row.w + w + 6 > 250) rows.push((row = { w: 0, items: [] }));
      row.items.push({ w, b });
      row.w += w + (row.items.length > 1 ? 6 : 0);
    }
    const shown = rows.slice(0, 2).filter((r) => r.items.length);
    shown.forEach((r, i) => {
      let x = CARD_W / 2 - r.w / 2;
      const y = (shown.length === 1 ? 444 : 434) + i * 25;
      for (const { w, b } of r.items) {
        const [bg, fg] = TONE[b.tone];
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(x, y, w, 21, 10.5);
        ctx.fill();
        ctx.save();
        ctx.translate(x + 8, y + 4);
        ctx.scale(13 / 24, 13 / 24);
        ctx.strokeStyle = fg;
        ctx.lineWidth = 2.2;
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.stroke(new Path2D(ICON[b.icon] ?? ICON.trophy));
        ctx.restore();
        ctx.fillStyle = fg;
        ctx.font = `600 11px ${family}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(b.text, x + 25, y + 14.5);
        x += w + 6;
      }
    });
  }
  text(c.scope.toUpperCase(), 26, 501, { size: 10, weight: 600, color: ink.mute, track: 1.3, flat: true });
  text(label.edition, CARD_W - 26, 501, { size: 10, weight: 600, color: ink.mute, align: "right", track: 1.3, flat: true });
}

function surface() {
  const el = document.createElement("canvas");
  el.width = CARD_W * S;
  el.height = CARD_H * S;
  return { el, ctx: el.getContext("2d")! };
}

/** Draws the printed layer and its material mask (R: big number, G: relief, B: metallic ink). */
export function drawFace(c: CardFace, accent: string, into?: { front: HTMLCanvasElement; mask: HTMLCanvasElement }) {
  const f = into ? { el: into.front, ctx: into.front.getContext("2d")! } : surface();
  const k = into ? { el: into.mask, ctx: into.mask.getContext("2d")! } : surface();
  const family = font();
  f.ctx.setTransform(S, 0, 0, S, 0, 0);
  f.ctx.clearRect(0, 0, CARD_W, CARD_H);
  paint(f.ctx, c, "color", accent, family);
  k.ctx.setTransform(S, 0, 0, S, 0, 0);
  k.ctx.globalCompositeOperation = "source-over";
  k.ctx.fillStyle = "#000";
  k.ctx.fillRect(0, 0, CARD_W, CARD_H);
  k.ctx.globalCompositeOperation = "lighter";
  for (const p of ["number", "height", "metal"] as const) paint(k.ctx, c, p, accent, family);
  return { front: f.el, mask: k.el };
}

/** Player photo, or initials when there is none. */
export async function drawPhoto(src: string | null, name: string, finish: Finish, accent: string): Promise<HTMLCanvasElement> {
  const el = document.createElement("canvas");
  el.width = el.height = 512;
  const ctx = el.getContext("2d")!;
  const bg = { default: ["#23262e", "#0d0f14"], gold: ["#5a4115", "#1d1405"], violet: ["#3b2380", "#120733"], weak: ["#3a2a2b", "#120c0d"] }[finish];
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, bg[0]);
  g.addColorStop(1, bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const img = src ? await loadImage(src).catch(() => null) : null;
  if (img) {
    const s = Math.max(512 / img.width, 512 / img.height);
    ctx.drawImage(img, (512 - img.width * s) / 2, (512 - img.height * s) / 2, img.width * s, img.height * s);
  } else {
    ctx.fillStyle = finish === "gold" ? "#f2cf8a" : finish === "violet" ? "#c4b5fd" : finish === "weak" ? "#ff6b61" : accent;
    ctx.font = `700 190px ${font()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name.slice(0, 2).toUpperCase(), 256, 270);
  }
  return el;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });
}
