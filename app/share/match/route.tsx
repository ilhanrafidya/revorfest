import { MATCH_TYPE_LABEL } from "@/lib/format";
import { C, Frame, Mini, Score, asset, avatarBySlug, story } from "@/lib/share";
import { matchDetail } from "@/lib/stats";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const d = await matchDetail(id);
  if (!d) return new Response("Not found", { status: 404 });
  const m = d.match;
  const res =
    m.result === "W"
      ? { t: "WIN", c: C.volt, g: "rgba(215,255,58,0.24)", fg: "#000" }
      : m.result === "L"
        ? { t: "LOSS", c: C.red, g: "rgba(255,69,58,0.26)", fg: "#fff" }
        : { t: "DRAW", c: C.chalk, g: "rgba(255,255,255,0.14)", fg: "#000" };
  const when = new Date(m.played_at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
  const motm = d.players.find((p) => p.motm) ?? [...d.players].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))[0];
  const contributors = d.players
    .filter((p) => (p.goals > 0 || p.assists > 0) && p !== motm)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 4);
  const opp = m.opponent_name ?? "Unknown";
  const [crest, motmAv, ...avs] = await Promise.all([asset(req, "/brand/crest.png"), avatarBySlug(motm?.who.slug ?? null), ...contributors.map((p) => avatarBySlug(p.who.slug))]);
  const ga = (p: { goals: number; assists: number }) => [p.goals ? `${p.goals} G` : "", p.assists ? `${p.assists} A` : ""].filter(Boolean).join("  ·  ");

  return story(
    <Frame crest={crest} art="match" eyebrow={`FULL TIME · ${(MATCH_TYPE_LABEL[m.match_type] ?? m.match_type).toUpperCase()}`} accent={res.c} glow={res.g}>
      <div style={{ display: "flex", marginTop: 14, fontSize: 30, color: C.mute }}>{when}</div>

      <div style={{ display: "flex", marginTop: 90 }}>
        <Score gf={m.goals_for} ga={m.goals_against} size={290} color={C.chalk} fade="rgba(245,245,247,0.35)" />
      </div>
      <div style={{ display: "flex", width: 940, marginTop: 18, alignItems: "center" }}>
        <div style={{ display: "flex", flex: 1, fontSize: 42, fontWeight: 800 }}>{"Revorfest"}</div>
        <div style={{ display: "flex", fontSize: 30, fontWeight: 800, letterSpacing: 8, color: res.fg, background: res.c, padding: "10px 30px", borderRadius: 60 }}>{res.t}</div>
        <div style={{ display: "flex", flex: 1, justifyContent: "flex-end", fontSize: 42, fontWeight: 800, color: C.mute }}>{opp.length > 16 ? `${opp.slice(0, 15)}…` : opp}</div>
      </div>

      {motm && (
        <div style={{ display: "flex", alignItems: "center", width: 940, marginTop: 80, padding: "34px 40px", borderRadius: 44, border: "2px solid rgba(221,177,104,0.45)", background: "linear-gradient(120deg, rgba(221,177,104,0.20), rgba(221,177,104,0.04) 70%)" }}>
          <Mini src={motmAv} name={motm.who.name} size={170} ring={C.gold} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 36, flex: 1 }}>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 800, letterSpacing: 6, color: C.gold }}>{motm.motm ? "MAN OF THE MATCH" : "TOP RATED"}</div>
            <div style={{ display: "flex", marginTop: 8, fontSize: motm.who.name.length > 12 ? 62 : 76, fontWeight: 800, letterSpacing: -2, lineHeight: 1 }}>{motm.who.name}</div>
            <div style={{ display: "flex", marginTop: 12, fontSize: 32, color: C.mute }}>{ga(motm) || "Ran the show"}</div>
          </div>
          {motm.rating != null && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ display: "flex", fontSize: 92, fontWeight: 900, letterSpacing: -3, color: C.goldHi, lineHeight: 1 }}>{Number(motm.rating).toFixed(1)}</div>
              <div style={{ display: "flex", fontSize: 22, letterSpacing: 5, color: C.mute, marginTop: 6 }}>{"RATING"}</div>
            </div>
          )}
        </div>
      )}

      {contributors.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", width: 940, marginTop: 28, borderRadius: 44, background: "rgba(255,255,255,0.05)", padding: "12px 40px" }}>
          {contributors.map((p, i) => (
            <div key={p.gamertag} style={{ display: "flex", alignItems: "center", padding: "20px 0", borderBottom: i < contributors.length - 1 ? "1px solid rgba(255,255,255,0.08)" : "none" }}>
              <Mini src={avs[i]} name={p.who.name} size={76} />
              <div style={{ display: "flex", flex: 1, marginLeft: 24, fontSize: 40, fontWeight: 700 }}>{p.who.name}</div>
              <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: C.chalk, background: "rgba(255,255,255,0.08)", padding: "8px 22px", borderRadius: 40 }}>{ga(p)}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", marginTop: "auto" }} />
    </Frame>,
  );
}
