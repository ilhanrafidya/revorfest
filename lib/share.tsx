import "server-only";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { db } from "./db";

// Instagram story canvas.
export const STORY = { width: 1080, height: 1920 } as const;
export const C = {
  bg: "#050505",
  chalk: "#F5F5F7",
  mute: "#86868B",
  dim: "#6E6E73",
  volt: "#D7FF3A",
  gold: "#DDB168",
  goldHi: "#F2CF8A",
  red: "#FF453A",
};

/** Fetches a file from our own /public as a data URI (Satori needs inline images). */
export async function asset(req: Request, path: string) {
  // Per-deployment URLs sit behind Vercel auth (they'd return an HTML login page), so prefer the public production domain.
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const bases = [prod ? `https://${prod}` : null, req.url].filter(Boolean) as string[];
  for (const base of bases) {
    try {
      const res = await fetch(new URL(path, base));
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !type.startsWith("image/")) continue;
      return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
    } catch {
      /* try next */
    }
  }
  return null;
}

export async function remoteImage(url: string | null) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/") || type.includes("webp")) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Player avatar as a data URI (JPEG/PNG only — Satori can't decode WebP). */
export async function avatarData(playerId: string | null) {
  if (!playerId) return null;
  const [r] = (await db()`SELECT avatar_b64, avatar_type FROM players WHERE id = ${playerId}`) as {
    avatar_b64: string | null;
    avatar_type: string | null;
  }[];
  return r?.avatar_b64 && r.avatar_type && r.avatar_type !== "image/webp" ? `data:${r.avatar_type};base64,${r.avatar_b64}` : null;
}

/** Avatar by player slug (for places that only carry Linked players). */
export async function avatarBySlug(slug: string | null) {
  if (!slug) return null;
  const [r] = (await db()`SELECT id FROM players WHERE slug = ${slug}`) as { id: string }[];
  return r ? avatarData(r.id) : null;
}

/** A score like "3 — 5": big digits with a short rounded bar between them (never touching). */
export function Score({ gf, ga, size = 300, color = C.chalk, fade }: { gf: number; ga: number; size?: number; color?: string; fade?: string }) {
  const digit = (v: number) => (
    <div
      style={{
        display: "flex",
        fontSize: size,
        fontWeight: 900,
        letterSpacing: -Math.round(size * 0.05),
        lineHeight: 1,
        color: fade ? "transparent" : color,
        backgroundImage: fade ? `linear-gradient(180deg, ${color} 0%, ${color} 55%, ${fade} 100%)` : undefined,
        backgroundClip: fade ? "text" : undefined,
      }}
    >
      {String(v)}
    </div>
  );
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {digit(gf)}
      <div style={{ display: "flex", width: Math.round(size * 0.28), height: Math.round(size * 0.07), borderRadius: 99, background: "rgba(255,255,255,0.28)", margin: `0 ${Math.round(size * 0.16)}px` }} />
      {digit(ga)}
    </div>
  );
}

/** Small round avatar or initials — for lists. */
export function Mini({ src, name, size = 76, ring = "rgba(255,255,255,0.15)" }: { src: string | null; name: string; size?: number; ring?: string }) {
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: size, overflow: "hidden", border: `3px solid ${ring}`, background: "#1C1C1F", alignItems: "center", justifyContent: "center", fontSize: size * 0.36, fontWeight: 800, color: C.mute }}>
      {src ? <img src={src} width={size} height={size} alt="" style={{ objectFit: "cover" }} /> : name.slice(0, 2).toUpperCase()}
    </div>
  );
}

/**
 * Each award has its own art direction so stories are recognisable at a glance in an IG feed.
 * Everything is a full-canvas SVG painted under the content.
 */
export type Art =
  | "pots" | "potw" | "boot" | "playmaker" | "hattrick" | "maestro" | "milestone" | "weak"
  | "gotw" | "aotw" | "notw" | "match" | "rival" | "pitch" | "night" | "plain";

const W = 1080;
const H = 1920;

function svg(body: string) {
  return `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`).toString("base64")}`;
}

function rays(color: string, n: number, opacity: number, cx = 540, cy = -120) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * (i + 0.5)) / n;
    const b = a + Math.PI / (n * 2.6);
    const r = 2600;
    out += `<polygon points="${cx},${cy} ${cx + Math.cos(a) * r},${cy + Math.sin(a) * r} ${cx + Math.cos(b) * r},${cy + Math.sin(b) * r}" fill="${color}" opacity="${opacity}"/>`;
  }
  return `<defs><radialGradient id="fade" cx="50%" cy="0%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="m"><rect width="${W}" height="${H}" fill="url(#fade)"/></mask></defs><g mask="url(#m)">${out}</g>`;
}


const pitch = (o: number) =>
  `<g fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="3"><rect x="60" y="60" width="960" height="1800" rx="10"/><line x1="60" y1="960" x2="1020" y2="960"/><circle cx="540" cy="960" r="170"/><rect x="290" y="60" width="500" height="260"/><rect x="290" y="1600" width="500" height="260"/><rect x="420" y="60" width="240" height="100"/><rect x="420" y="1760" width="240" height="100"/></g>`;

const frame = (color: string, o: number, inset = 40, r = 44, w = 2) =>
  `<rect x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}" rx="${r}" fill="none" stroke="${color}" stroke-opacity="${o}" stroke-width="${w}"/>`;

/** Kept deliberately quiet: one hairline frame + at most one faint motif per award. */
function artLayer(art: Art, accent: string): string | null {
  const GOLD = "#DDB168";
  const VIOLET = "#A78BFA"; // season awards
  switch (art) {
    case "pots":
      return svg(rays(VIOLET, 16, 0.04) + frame(VIOLET, 0.6, 36, 46, 2.5) + frame(VIOLET, 0.22, 54, 32, 1.5));
    case "potw":
      return svg(rays(GOLD, 14, 0.03) + frame(GOLD, 0.32));
    case "boot":
      return svg(
        frame(VIOLET, 0.34) +
          `<g transform="translate(600 1260) rotate(-18)" fill="none" stroke="${VIOLET}" stroke-opacity="0.07" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"><path d="M-380 40 L-380 -180 L-160 -180 L-120 -40 C40 -10 220 20 330 90 C370 115 360 170 320 170 L-380 170 Z"/></g>`,
      );
    case "playmaker":
    case "maestro":
    case "aotw": {
      const c = art === "playmaker" ? VIOLET : "#8AB4FF";
      const nodes: [number, number][] = [[170, 1560], [420, 1290], [260, 900], [700, 1080], [880, 700]];
      let paths = "";
      for (let k = 0; k < nodes.length - 1; k++) {
        const [x1, y1] = nodes[k];
        const [x2, y2] = nodes[k + 1];
        const mx = (x1 + x2) / 2 + (k % 2 ? 120 : -120);
        paths += `<path d="M${x1} ${y1} Q${mx} ${(y1 + y2) / 2} ${x2} ${y2}" fill="none" stroke="${c}" stroke-opacity="0.1" stroke-width="3" stroke-dasharray="10 14" stroke-linecap="round"/>`;
      }
      const dots = nodes.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="${c}" fill-opacity="0.14"/>`).join("");
      return svg(paths + dots + frame(c, art === "playmaker" ? 0.32 : 0.22));
    }
    case "hattrick": {
      let stripes = "";
      for (let k = 0; k < 3; k++) stripes += `<rect x="${760 + k * 70}" y="-300" width="14" height="2600" fill="${accent}" opacity="0.05" transform="rotate(24 540 960)"/>`;
      return svg(stripes + frame(accent, 0.2));
    }
    case "milestone": {
      let rings = "";
      for (let k = 1; k <= 5; k++) rings += `<circle cx="540" cy="760" r="${k * 120}" fill="none" stroke="#fff" stroke-opacity="${0.06 - k * 0.008}" stroke-width="2"/>`;
      return svg(rings + frame("#3D6FD9", 0.25));
    }
    case "weak":
      return svg(frame("#FF453A", 0.22));
    case "gotw":
      return svg(rays(GOLD, 12, 0.03) + frame(GOLD, 0.3));
    case "notw":
      return svg(frame("#FF453A", 0.22));
    case "match":
    case "pitch":
      return svg(pitch(0.045));
    case "rival":
      return svg(`<line x1="${W}" y1="0" x2="0" y2="${H}" stroke="#fff" stroke-opacity="0.06" stroke-width="2"/>`);
    case "night":
      return svg(
        `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${accent}" stop-opacity="0.14"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></linearGradient></defs><polygon points="160,0 280,0 700,1400 300,1400" fill="url(#s)"/><polygon points="${W - 280},0 ${W - 160},0 ${W - 300},1400 ${W - 700},1400" fill="url(#s)"/>`,
      );
    default:
      return null;
  }
}

/** Shared story frame: glow, art layer, crest header, footer. NB Satori: any element with >1 child needs display:flex. */
export function Frame({
  crest,
  eyebrow,
  accent = C.volt,
  glow = "rgba(215,255,58,0.18)",
  art = "plain",
  overlay,
  children,
}: {
  crest: string | null;
  eyebrow: string;
  accent?: string;
  glow?: string;
  art?: Art;
  /** absolutely positioned layer measured from the canvas' top-left corner (not the content column) */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const layer = artLayer(art, accent);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        position: "relative",
        background: `radial-gradient(90% 45% at 50% 0%, ${glow}, ${C.bg} 70%)`,
        color: C.chalk,
        padding: "150px 70px 130px",
      }}
    >
      {layer ? <img src={layer} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0 }} /> : null}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        {crest ? <img src={crest} width={88} height={88} alt="" /> : <div style={{ display: "flex" }} />}
        <div style={{ display: "flex", fontSize: 34, letterSpacing: 10, fontWeight: 700 }}>{"REVORFEST"}</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 26, gap: 18 }}>
        <div style={{ display: "flex", width: 46, height: 3, background: accent, opacity: 0.6 }} />
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 7, fontWeight: 800, color: accent }}>{eyebrow}</div>
        <div style={{ display: "flex", width: 46, height: 3, background: accent, opacity: 0.6 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1, width: "100%" }}>{children}</div>
      <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: C.mute, letterSpacing: 1 }}>{"#WeAreRevorfest"}</div>
      {overlay}
    </div>
  );
}

export function Avatar({ src, name, size, ring }: { src: string | null; name: string; size: number; ring: string }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        border: `8px solid ${ring}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        background: "#1C1C1F",
        fontSize: size * 0.36,
        fontWeight: 700,
      }}
    >
      {src ? <img src={src} width={size} height={size} alt="" style={{ objectFit: "cover" }} /> : name.slice(0, 2).toUpperCase()}
    </div>
  );
}

/**
 * Avatar + name + gamertag, with the shirt number huge and faint behind them (painted first, so it
 * sits under the avatar and peeks out around the name).
 */
export function Hero({
  avatar,
  name,
  gamertag,
  number,
  size,
  ring,
  nameColor = C.chalk,
  tint = "rgba(255,255,255,0.07)",
  nameSize = 130,
  marginTop = 90,
}: {
  avatar: string | null;
  name: string;
  gamertag: string | null;
  number: number | null;
  size: number;
  ring: string;
  nameColor?: string;
  tint?: string;
  nameSize?: number;
  marginTop?: number;
}) {
  const fit = name.length > 10 ? Math.round(nameSize * (10 / name.length)) : nameSize;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative", marginTop, width: "100%" }}>
      {number != null ? (
        <div
          style={{
            position: "absolute",
            left: -70,
            right: -70,
            top: -size * 0.42,
            display: "flex",
            justifyContent: "center",
            fontSize: Math.round(size * 1.9),
            fontWeight: 900,
            letterSpacing: -Math.round(size * 0.12),
            lineHeight: 1,
            color: "transparent",
            backgroundImage: `linear-gradient(180deg, ${tint} 0%, ${tint.replace(/[\d.]+\)$/, "0.05)")} 62%, rgba(0,0,0,0) 80%)`,
            backgroundClip: "text",
          }}
        >
          {String(number)}
        </div>
      ) : null}
      <Avatar src={avatar} name={name} size={size} ring={ring} />
      <div style={{ display: "flex", marginTop: 50, fontSize: fit, fontWeight: 800, letterSpacing: -5, lineHeight: 1, color: nameColor }}>{name}</div>
      {gamertag && gamertag.toLowerCase() !== name.toLowerCase() ? (
        <div style={{ display: "flex", marginTop: 16, fontSize: 34, color: C.mute, letterSpacing: 1 }}>{`@${gamertag}`}</div>
      ) : null}
    </div>
  );
}

export function Stat({ label, value, width = 230, color = C.chalk }: { label: string; value: string; width?: number; color?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width }}>
      <div style={{ display: "flex", fontSize: 84, fontWeight: 800, letterSpacing: -2, color }}>{value}</div>
      <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, color: C.mute, marginTop: 4 }}>{label}</div>
    </div>
  );
}

type El = { $$typeof: symbol; type: unknown; key: unknown; props: Record<string, unknown> };

/**
 * Satori in Next's ImageResponse chokes on custom function components ("a is not iterable"),
 * so expand them into plain host elements and drop empty children before rendering.
 */
function resolve(n: unknown): unknown {
  if (Array.isArray(n)) return n.map(resolve).filter((c) => c !== null && c !== undefined && c !== false && c !== true && c !== "");
  if (n && typeof n === "object" && "type" in n && "props" in n) {
    const el = n as El;
    if (typeof el.type === "function") return resolve((el.type as (p: unknown) => unknown)(el.props));
    const { children, ...rest } = el.props ?? {};
    const kids = children === undefined ? undefined : resolve(children);
    const flat = Array.isArray(kids) ? (kids.length === 0 ? undefined : kids.length === 1 ? kids[0] : kids) : kids;
    return { ...el, props: flat === undefined ? rest : { ...rest, children: flat } };
  }
  return n === false || n === true ? null : n;
}

export function story(node: ReactNode) {
  return new ImageResponse(resolve(node) as React.ReactElement, { ...STORY, emoji: "twemoji", headers: { "cache-control": "no-store" } });
}
