import { db } from "@/lib/db";
import { C, Frame, Mini, Score, asset, avatarData, story } from "@/lib/share";

/** Head-to-head story vs one opponent club. */
export async function GET(req: Request) {
  const opp = new URL(req.url).searchParams.get("opp") ?? "";
  const sql = db();
  const [matches, scorers, crest] = await Promise.all([
    sql`SELECT match_id, goals_for, goals_against, result, opponent_name, played_at FROM ea_matches
        WHERE opponent_id = ${opp} ORDER BY played_at DESC` as unknown as Promise<
      { match_id: string; goals_for: number; goals_against: number; result: "W" | "D" | "L"; opponent_name: string | null; played_at: string }[]
    >,
    sql`SELECT coalesce(p.display_name, mp.gamertag) AS name, p.id, sum(mp.goals)::int AS goals
        FROM ea_match_players mp JOIN ea_matches m USING (match_id)
        LEFT JOIN players p ON lower(p.ea_gamertag) = lower(mp.gamertag) AND p.active
        WHERE m.opponent_id = ${opp}
        GROUP BY 1, 2 HAVING sum(mp.goals) > 0 ORDER BY 3 DESC LIMIT 1` as unknown as Promise<{ name: string; id: string | null; goals: number }[]>,
    asset(req, "/brand/crest.png"),
  ]);
  if (!matches.length) return new Response("No matches", { status: 404 });
  const name = matches[0].opponent_name ?? "Unknown";
  const n = (r: string) => matches.filter((m) => m.result === r).length;
  const [w, d, l] = [n("W"), n("D"), n("L")];
  const gf = matches.reduce((a, m) => a + m.goals_for, 0);
  const ga = matches.reduce((a, m) => a + m.goals_against, 0);
  const last = matches[0];
  const form = matches.slice(0, 8).reverse();
  const top = scorers[0];
  const topAv = top?.id ? await avatarData(top.id) : null;
  const verdict = w > l ? { t: "WE OWN THIS ONE", c: C.volt } : l > w ? { t: "UNFINISHED BUSINESS", c: C.red } : { t: "DEAD EVEN", c: C.chalk };
  const total = matches.length;

  return story(
    <Frame crest={crest} art="rival" eyebrow="HEAD TO HEAD" accent={verdict.c} glow={w >= l ? "rgba(215,255,58,0.2)" : "rgba(255,69,58,0.24)"}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 70 }}>
        <div style={{ display: "flex", fontSize: 92, fontWeight: 900, letterSpacing: -4, lineHeight: 1 }}>{"Revorfest"}</div>
        <div style={{ display: "flex", alignItems: "center", margin: "22px 0", gap: 24 }}>
          <div style={{ display: "flex", width: 120, height: 3, background: "rgba(255,255,255,0.2)" }} />
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800, letterSpacing: 10, color: C.mute }}>{"VS"}</div>
          <div style={{ display: "flex", width: 120, height: 3, background: "rgba(255,255,255,0.2)" }} />
        </div>
        <div style={{ display: "flex", fontSize: name.length > 14 ? 70 : 92, fontWeight: 900, letterSpacing: -4, lineHeight: 1, color: C.mute, textAlign: "center" }}>{name}</div>
      </div>

      <div style={{ display: "flex", marginTop: 56, fontSize: 30, fontWeight: 800, letterSpacing: 7, color: verdict.c }}>{verdict.t}</div>

      {/* W / D / L split bar */}
      <div style={{ display: "flex", width: 940, height: 26, marginTop: 30, borderRadius: 26, overflow: "hidden", background: "rgba(255,255,255,0.06)" }}>
        {w > 0 && <div style={{ display: "flex", width: `${(w / total) * 100}%`, background: C.volt }} />}
        {d > 0 && <div style={{ display: "flex", width: `${(d / total) * 100}%`, background: "rgba(255,255,255,0.35)" }} />}
        {l > 0 && <div style={{ display: "flex", width: `${(l / total) * 100}%`, background: C.red }} />}
      </div>
      <div style={{ display: "flex", width: 940, marginTop: 28 }}>
        {[
          { k: "WINS", v: String(w), c: C.volt },
          { k: "DRAWS", v: String(d), c: C.chalk },
          { k: "LOSSES", v: String(l), c: C.red },
          { k: "GOALS", v: `${gf}:${ga}`, c: C.chalk },
        ].map((x) => (
          <div key={x.k} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 88, fontWeight: 900, letterSpacing: -3, color: x.c, lineHeight: 1 }}>{x.v}</div>
            <div style={{ display: "flex", fontSize: 22, letterSpacing: 5, color: C.mute, marginTop: 10 }}>{x.k}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 940, marginTop: 64, padding: "36px 40px", borderRadius: 44, background: "rgba(255,255,255,0.05)" }}>
        <div style={{ display: "flex", fontSize: 24, letterSpacing: 6, color: C.mute, fontWeight: 700 }}>{"LAST MEETING"}</div>
        <div style={{ display: "flex", marginTop: 14 }}>
          <Score gf={last.goals_for} ga={last.goals_against} size={130} color={last.result === "W" ? C.volt : last.result === "L" ? C.red : C.chalk} />
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 30 }}>
          {form.map((m) => (
            <div key={m.match_id} style={{ display: "flex", width: 72, height: 72, borderRadius: 72, alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 900, background: m.result === "W" ? C.volt : m.result === "L" ? C.red : "rgba(255,255,255,0.18)", color: m.result === "L" ? "#fff" : m.result === "W" ? "#000" : C.chalk }}>
              {m.result}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 14, fontSize: 24, color: C.dim }}>{"oldest → latest"}</div>
      </div>

      {top && (
        <div style={{ display: "flex", alignItems: "center", marginTop: "auto", marginBottom: 50, gap: 24 }}>
          <Mini src={topAv} name={top.name} size={92} ring={C.volt} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 24, letterSpacing: 6, color: C.volt, fontWeight: 800 }}>{"THEIR NIGHTMARE"}</div>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800, marginTop: 4 }}>{`${top.name} · ${top.goals} goal${top.goals === 1 ? "" : "s"}`}</div>
          </div>
        </div>
      )}
    </Frame>,
  );
}
