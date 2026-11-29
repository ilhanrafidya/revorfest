import { MILESTONES, milestonesFor, type MilestoneStat } from "@/lib/awards";
import { getPlayerBySlug } from "@/lib/players";
import { C, Frame, Hero, asset, avatarData, story } from "@/lib/share";
import { memberStats } from "@/lib/stats";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const p = await getPlayerBySlug(u.searchParams.get("slug") ?? "");
  const stat = u.searchParams.get("stat") as MilestoneStat;
  const n = Number(u.searchParams.get("n"));
  if (!p || !(stat in MILESTONES)) return new Response("Bad request", { status: 400 });
  const career = await memberStats(p.ea_gamertag);
  if (!milestonesFor(career).some((m) => m.stat === stat && m.n === n)) return new Response("Not reached", { status: 404 });
  const [crest, av] = await Promise.all([asset(req, "/brand/crest.png"), avatarData(p.id)]);
  const label = MILESTONES[stat].label.toUpperCase();
  const c = career as unknown as { goals?: number; assists?: number; gamesPlayed?: number } | null;

  return story(
    <Frame crest={crest} art="milestone" eyebrow="CAREER MILESTONE" accent={C.volt} glow="rgba(61,111,217,0.42)">
      <div style={{ display: "flex", marginTop: 14, fontSize: 30, color: C.mute }}>{"Club career · Revorfest"}</div>
      {/* the milestone number is the giant figure behind the portrait */}
      <Hero avatar={av} name={p.display_name} gamertag={p.ea_gamertag} number={n} size={420} ring={C.volt} nameSize={130} marginTop={200} tint="rgba(215,255,58,0.6)" />
      <div style={{ display: "flex", alignItems: "center", marginTop: 50, gap: 18, background: C.volt, color: "#000", padding: "16px 40px", borderRadius: 60 }}>
        <div style={{ display: "flex", fontSize: 54, fontWeight: 900, letterSpacing: -1 }}>{String(n)}</div>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 800, letterSpacing: 6 }}>{label}</div>
      </div>
      {c && (
        <div style={{ display: "flex", width: 860, marginTop: "auto", marginBottom: 70 }}>
          {[
            { k: "MATCHES", v: c.gamesPlayed },
            { k: "GOALS", v: c.goals },
            { k: "ASSISTS", v: c.assists },
          ]
            .filter((x) => typeof x.v === "number")
            .map((x) => (
              <div key={x.k} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
                <div style={{ display: "flex", fontSize: 72, fontWeight: 900, letterSpacing: -2 }}>{String(x.v)}</div>
                <div style={{ display: "flex", fontSize: 22, letterSpacing: 5, color: C.mute, marginTop: 6 }}>{x.k}</div>
              </div>
            ))}
        </div>
      )}
    </Frame>,
  );
}
