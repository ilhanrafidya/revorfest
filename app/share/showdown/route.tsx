import { winners } from "@/lib/clips";
import { thumbUrl } from "@/lib/clip-url";
import { C, Frame, Hero, Mini, asset, avatarBySlug, avatarData, remoteImage, story } from "@/lib/share";
import { getPlayerBySlug } from "@/lib/players";
import { REACTIONS } from "@/lib/reactions";
import { CLIP_RECT as R } from "@/lib/story-layout";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const cat = u.searchParams.get("cat") === "notw" ? "notw" : "gotw";
  const week = u.searchParams.get("week");
  const asAssist = cat === "gotw" && u.searchParams.get("as") === "assist";
  // hole=1: leave the clip window empty — the phone paints the playing video into it
  const hole = u.searchParams.get("hole") === "1";
  // poster: archive weeks — a player poster instead of the clip window (old thumbnails are often blank)
  const poster = u.searchParams.get("style") === "poster";
  const list = await winners(cat);
  const w = week ? list.find((x) => x.weekKey === week) : list[0];
  if (!w) return new Response("No winner", { status: 404 });
  const fame = cat === "gotw";
  const accent = fame ? C.gold : C.red;
  const star = asAssist && w.assist ? w.assist : (w.featuring ?? { name: w.submitter.name, slug: w.submitter.slug });
  const [crest, thumb, av] = await Promise.all([asset(req, "/brand/crest.png"), hole ? Promise.resolve(null) : remoteImage(thumbUrl(w.provider, w.embedId)), avatarBySlug(star.slug)]);
  const who = star.name;
  const sideNote = asAssist ? `Goal by ${w.featuring?.name ?? w.submitter.name}` : fame && w.assist ? `Assist by ${w.assist.name}` : null;

  if (poster) {
    const p = await getPlayerBySlug(star.slug);
    const [crest2, avatar] = await Promise.all([asset(req, "/brand/crest.png"), p ? avatarData(p.id) : Promise.resolve(null)]);
    const top = REACTIONS.filter((r) => w.reactions?.[r.key]).sort((a, b) => (w.reactions?.[b.key] ?? 0) - (w.reactions?.[a.key] ?? 0)).slice(0, 3);
    return story(
      <Frame crest={crest2} art={asAssist ? "aotw" : fame ? "gotw" : "notw"} eyebrow={asAssist ? "ASSIST OF THE WEEK" : fame ? "GOAL OF THE WEEK" : "NYUNDA OF THE WEEK"} accent={accent} glow={fame ? "rgba(221,177,104,0.38)" : "rgba(255,69,58,0.32)"}>
        <div style={{ display: "flex", marginTop: 14, fontSize: 30, color: C.mute }}>{w.weekLabel}</div>
        <Hero avatar={avatar} name={who} gamertag={p?.ea_gamertag ?? null} number={p?.jersey_number ?? null} size={400} ring={accent} nameColor={fame ? "#F7E2B0" : C.chalk} tint={fame ? "rgba(221,177,104,0.5)" : "rgba(255,69,58,0.42)"} nameSize={120} marginTop={150} />
        {w.caption && (
          <div style={{ display: "flex", marginTop: 46, width: 900, justifyContent: "center", textAlign: "center", fontSize: 56, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1 }}>{`“${w.caption}”`}</div>
        )}
        {sideNote && <div style={{ display: "flex", marginTop: 18, fontSize: 38, fontWeight: 700, color: C.mute }}>{sideNote}</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: "auto", marginBottom: 50 }}>
          <div style={{ display: "flex", fontSize: 42, fontWeight: 800, color: "#000", background: accent, padding: "14px 40px", borderRadius: 60 }}>{`${w.votes ?? 0} VOTES`}</div>
          {top.map((r) => (
            <div key={r.key} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 800, letterSpacing: 2, color: r.color, background: "rgba(255,255,255,0.07)", padding: "16px 24px", borderRadius: 60 }}>
              {`${r.label.toUpperCase()} ${w.reactions?.[r.key]}`}
            </div>
          ))}
        </div>
      </Frame>,
    );
  }

  return story(
    <Frame crest={crest} art={asAssist ? "aotw" : fame ? "gotw" : "notw"} eyebrow={asAssist ? "ASSIST OF THE WEEK" : fame ? "GOAL OF THE WEEK" : "NYUNDA OF THE WEEK"} accent={accent} glow={fame ? "rgba(221,177,104,0.38)" : "rgba(255,69,58,0.32)"}
      overlay={
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: 1080, height: 1920 }}>
      <div style={{ display: "flex", position: "absolute", left: R.x, top: R.y, width: R.w, height: R.h, borderRadius: R.radius, overflow: "hidden", border: `${R.border}px solid ${accent}`, background: "#000", alignItems: "center", justifyContent: "center" }}>
        {thumb ? (
          <img src={thumb} width={R.w} height={R.h} alt="" style={{ objectFit: "cover" }} />
        ) : hole ? (
          <div style={{ display: "flex" }} />
        ) : (
          <div style={{ display: "flex", fontSize: 44, fontWeight: 800, letterSpacing: 6, color: C.mute }}>{fame ? "WORLDIE" : "NYUNDA"}</div>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: 0, width: 1080, top: R.y + R.h + 50, height: 1920 - 140 - (R.y + R.h + 50) }}>
        {w.caption && (
          <div style={{ display: "flex", width: 900, justifyContent: "center", textAlign: "center", fontSize: 60, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1 }}>{`“${w.caption}”`}</div>
        )}
        <div style={{ display: "flex", alignItems: "center", marginTop: 40, gap: 30 }}>
          <Mini src={av} name={who} size={140} ring={accent} />
          <div style={{ display: "flex", fontSize: who.length > 10 ? 72 : 92, fontWeight: 900, letterSpacing: -3, color: fame ? "#F7E2B0" : C.chalk }}>{who}</div>
        </div>
        {sideNote && <div style={{ display: "flex", marginTop: 14, fontSize: 38, fontWeight: 700, color: C.mute }}>{sideNote}</div>}
        <div style={{ display: "flex", marginTop: "auto", marginBottom: 40, fontSize: 42, fontWeight: 800, color: "#000", background: accent, padding: "14px 44px", borderRadius: 60 }}>
          {`${w.votes ?? 0} VOTES`}
        </div>
      </div>
        </div>
      }
    >
      <div style={{ display: "flex", marginTop: 14, fontSize: 30, color: C.mute }}>{w.weekLabel}</div>
    </Frame>,
  );
}
