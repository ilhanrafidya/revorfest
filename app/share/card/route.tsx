import { cardFor } from "@/lib/card";
import { hideResults } from "@/lib/seals";
import { getPlayerBySlug } from "@/lib/players";
import { C, Frame, asset, avatarData, story } from "@/lib/share";

const AWARD = { pots: "Player of the Season", boot: "Golden Boot", assist: "Playmaker" } as const;

// same finishes as the card in the app
const THEME = {
  default: { ink: C.volt, edge: "rgba(61,111,217,0.8)", bg: "#0d1a33", soft: "rgba(255,255,255,0.6)", name: C.chalk, photo: "#1d3566", ring: C.volt, line: "rgba(255,255,255,0.1)", ghost: "rgba(255,255,255,0.06)", accent: C.volt, glow: "rgba(61,111,217,0.35)", foot: "rgba(255,255,255,0.45)", eyebrow: "PLAYER CARD" },
  gold: { ink: C.goldHi, edge: C.gold, bg: "#1f1708", soft: C.gold, name: "#F7E2B0", photo: "#3a2b0e", ring: C.gold, line: "rgba(221,177,104,0.25)", ghost: "rgba(221,177,104,0.10)", accent: C.gold, glow: "rgba(221,177,104,0.35)", foot: "rgba(221,177,104,0.7)", eyebrow: "PLAYER OF THE WEEK" },
  violet: { ink: "#D9CCFF", edge: "#A78BFA", bg: "#160b33", soft: "#C4B5FD", name: "#EDE7FF", photo: "#2a1760", ring: "#A78BFA", line: "rgba(167,139,250,0.28)", ghost: "rgba(167,139,250,0.14)", accent: "#A78BFA", glow: "rgba(139,92,246,0.42)", foot: "rgba(196,181,253,0.7)", eyebrow: "CHAMPION EDITION" },
  weak: { ink: "#FF6B61", edge: "rgba(255,69,58,0.7)", bg: "#170d0d", soft: "rgba(255,255,255,0.6)", name: C.chalk, photo: "#2a1c1d", ring: "#8d8587", line: "rgba(255,69,58,0.25)", ghost: "rgba(255,69,58,0.10)", accent: C.red, glow: "rgba(255,69,58,0.30)", foot: "rgba(255,255,255,0.45)", eyebrow: "PLAYER OF THE WEAK" },
} as const;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const slug = u.searchParams.get("slug") ?? "";
  const allTime = u.searchParams.get("scope") === "all";
  const p = await getPlayerBySlug(slug);
  if (!p) return new Response("Not found", { status: 404 });
  const [full, crest, avatar] = await Promise.all([cardFor(p), asset(req, "/brand/crest.png"), avatarData(p.id)]);
  // shared by someone who hasn't opened the latest results: the picture keeps them hidden too
  const c = u.searchParams.has("sealed") ? hideResults(full, () => false) : full;
  const s = allTime && c.career ? c.career : c.stats;
  const t = THEME[c.finish];
  const ga = s.matches ? ((s.goals + s.assists) / s.matches).toFixed(1) : "—";
  const stats: [string, string][] = [
    ["MP", String(s.matches)],
    ["GOL", String(s.goals)],
    ["AST", String(s.assists)],
    ["MOTM", String(s.motm)],
    ["WIN", s.winRate != null ? `${s.winRate}%` : "—"],
    ["G+A/MP", ga],
  ];
  const badges = [
    ...c.awards.season.map((a) => `${AWARD[a.kind]} ${a.season.replace("Season ", "S")}`),
    ...(c.awards.potw ? [`POTW ×${c.awards.potw}`] : []),
    ...(c.awards.weak ? [`Weak ×${c.awards.weak}`] : []),
  ];

  return story(
    <Frame crest={crest} eyebrow={t.eyebrow} accent={t.accent} glow={t.glow}>
      <div
        style={{
          marginTop: 80,
          width: 820,
          display: "flex",
          flexDirection: "column",
          position: "relative",
          overflow: "hidden",
          borderRadius: 64,
          border: `3px solid ${t.edge}`,
          background: t.bg,
          padding: "50px 56px",
        }}
      >
        <div style={{ position: "absolute", right: -10, top: -60, fontSize: 420, fontWeight: 800, letterSpacing: -20, color: t.ghost, display: "flex" }}>
          {String(c.number)}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 130, fontWeight: 800, letterSpacing: -5, lineHeight: 0.9, color: t.ink }}>{s.rating ? s.rating.toFixed(1) : "—"}</div>
            <div style={{ display: "flex", marginTop: 12, fontSize: 38, fontWeight: 800, letterSpacing: 6, color: t.soft }}>{c.positions[0]}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 800 }}>{`#${c.number}`}</div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 10 }}>
          <div style={{ width: 400, height: 400, borderRadius: 400, border: `8px solid ${t.ring}`, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: t.photo, fontSize: 140, fontWeight: 700 }}>
            {avatar ? <img src={avatar} width={400} height={400} alt="" style={{ objectFit: "cover" }} /> : c.name.slice(0, 2).toUpperCase()}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 34, fontSize: 96, fontWeight: 800, letterSpacing: -3, color: t.name }}>{c.name.toUpperCase()}</div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 6, fontSize: 30, color: t.soft }}>{c.positions.join(" · ")}</div>
        <div style={{ display: "flex", flexWrap: "wrap", marginTop: 40, paddingTop: 34, borderTop: `2px solid ${t.line}` }}>
          {stats.map(([k, v]) => (
            <div key={k} style={{ width: "33.33%", display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 26 }}>
              <div style={{ display: "flex", fontSize: 66, fontWeight: 800 }}>{v}</div>
              <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, color: "rgba(255,255,255,0.55)" }}>{k}</div>
            </div>
          ))}
        </div>
        {badges.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 6 }}>
            {badges.map((b) => (
              <div key={b} style={{ display: "flex", fontSize: 24, fontWeight: 700, padding: "8px 20px", borderRadius: 40, background: b.startsWith("Weak") ? "rgba(255,69,58,0.18)" : b.startsWith("POTW") ? "rgba(221,177,104,0.2)" : "rgba(167,139,250,0.2)", color: b.startsWith("Weak") ? "#FF6B61" : b.startsWith("POTW") ? C.gold : "#C4B5FD" }}>
                {b}
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 30, fontSize: 24, letterSpacing: 4, color: t.foot }}>
          <div style={{ display: "flex" }}>{s.scope.toUpperCase()}</div>
          <div style={{ display: "flex" }}>{"REVORFEST"}</div>
        </div>
      </div>
    </Frame>,
  );
}
