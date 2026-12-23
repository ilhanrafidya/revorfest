import { seasonWinners } from "@/lib/awards";
import { seasonTable } from "@/lib/honors";
import { seasonByNumber } from "@/lib/seasons";
import { C, Hero, Frame, Stat, asset, avatarData, story } from "@/lib/share";

const META = {
  pots: { eyebrow: "PLAYER OF THE SEASON", glow: "rgba(139,92,246,0.42)" },
  boot: { eyebrow: "GOLDEN BOOT", glow: "rgba(242,196,100,0.26)" },
  assist: { eyebrow: "PLAYMAKER", glow: "rgba(95,224,192,0.30)" },
} as const;

// each season award has its own colour, the same as on its card
const INK = {
  pots: { V: "#A78BFA", VHI: "#D9CCFF", name: "#EDE7FF", tint: "rgba(167,139,250,0.55)" },
  boot: { V: "#F2C464", VHI: "#FFE3A3", name: "#FFF3D6", tint: "rgba(242,196,100,0.45)" },
  assist: { V: "#5FE0C0", VHI: "#C4F7E9", name: "#E6FFF8", tint: "rgba(95,224,192,0.45)" },
};

/** One season award, one player — only once the EA season has finished. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const kind = (["pots", "boot", "assist"] as const).find((k) => k === u.searchParams.get("kind"));
  const season = seasonByNumber(Number(u.searchParams.get("season")));
  if (!kind || !season) return new Response("Bad request", { status: 400 });
  // ?preview=1 renders a running season so far (internal QA only — the UI never links it)
  const preview = u.searchParams.get("preview") === "1";
  if (season.end > new Date() && !preview) return new Response("Season still running", { status: 404 });
  const w = seasonWinners(await seasonTable(season, season.end > new Date() ? new Date() : season.end));
  const l = w[kind];
  const { V, VHI, name, tint } = INK[kind];
  if (!l) return new Response("No winner", { status: 404 });
  const [crest, av] = await Promise.all([asset(req, "/brand/crest.png"), avatarData(l.playerId)]);
  const per = (v: number) => (v / Math.max(l.matches, 1)).toFixed(2);
  const hero = kind === "boot" ? { v: String(l.goals), k: "GOALS" } : kind === "assist" ? { v: String(l.assists), k: "ASSISTS" } : { v: l.avgRating.toFixed(1), k: "AVG RATING" };

  return story(
    <Frame crest={crest} art={kind === "pots" ? "pots" : kind === "boot" ? "boot" : "playmaker"} eyebrow={META[kind].eyebrow} accent={V} glow={META[kind].glow}>
      <div style={{ display: "flex", marginTop: 14, fontSize: 30, color: C.mute }}>{`EA FC 27 · ${season.name}`}</div>
      <Hero avatar={av} name={l.name} gamertag={l.gamertag} number={l.number} size={460} ring={V} nameColor={name} tint={tint} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 60 }}>
        <div style={{ display: "flex", fontSize: 200, fontWeight: 800, letterSpacing: -8, lineHeight: 1, color: VHI }}>{hero.v}</div>
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 8, color: V, fontWeight: 700 }}>{hero.k}</div>
      </div>
      <div style={{ display: "flex", marginTop: "auto", marginBottom: 70 }}>
        {kind === "pots" ? (
          <div style={{ display: "flex" }}>
            <Stat label="GOALS" value={String(l.goals)} />
            <Stat label="ASSISTS" value={String(l.assists)} />
            <Stat label="MOTM" value={String(l.motm)} />
            <Stat label="MATCHES" value={String(l.matches)} />
          </div>
        ) : (
          <div style={{ display: "flex" }}>
            <Stat label="PER MATCH" value={per(kind === "boot" ? l.goals : l.assists)} width={300} />
            <Stat label="MATCHES" value={String(l.matches)} width={300} />
            <Stat label="RATING" value={l.avgRating.toFixed(1)} width={300} />
          </div>
        )}
      </div>
    </Frame>,
  );
}
