import "server-only";
import { matchdayRecap } from "./recap";
import { matchdayById } from "./matchday";
import { seasonWinners } from "./awards";
import { db, ensureSchema } from "./db";
import { pickHonors, rangeTable, seasonTable, weekKey, weekLabel, weekStart } from "./honors";
import { finishedSeasons } from "./seasons";
import { clipCounts, windowState } from "./clips";
import { sendPush, type PushSub } from "./webpush";

export type PushMsg = { title: string; body: string; url: string; tag: string };

function vapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const raw = process.env.VAPID_PRIVATE_JWK;
  if (!publicKey || !raw) return null;
  return { publicKey, privateJwk: JSON.parse(raw) as JsonWebKey, subject: "https://revorfest.vercel.app" };
}

/** Sends a (possibly per-player) message to every subscribed device. Dead subscriptions are pruned. */
export async function notify(msgFor: (playerId: string) => PushMsg | null): Promise<{ sent: number; failed: number }> {
  const v = vapid();
  if (!v) return { sent: 0, failed: 0 };
  await ensureSchema();
  const subs = (await db()`SELECT endpoint, player_id, p256dh, auth FROM push_subs`) as (PushSub & { player_id: string })[];
  let sent = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      const msg = msgFor(s.player_id);
      if (!msg) return;
      try {
        const status = await sendPush(s, msg, v);
        if (status === 404 || status === 410) await db()`DELETE FROM push_subs WHERE endpoint = ${s.endpoint}`;
        if (status >= 200 && status < 300) sent++;
        else failed++;
      } catch {
        failed++;
      }
    }),
  );
  return { sent, failed };
}

function whenText(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
}

export async function notifyMatchday(creator: { id: string; display_name: string }, whenIso: string, note: string | null) {
  return notify((pid) =>
    pid === creator.id
      ? null
      : {
          title: note ? `⚽ ${note}` : "⚽ New matchday",
          body: `${creator.display_name} scheduled a matchday · ${whenText(whenIso)} WIB. Are you in?`,
          url: "/matchday",
          tag: "matchday",
        },
  );
}

export async function notifyMatchdayMoved(editor: { id: string; display_name: string }, whenIso: string, note: string | null) {
  return notify((pid) =>
    pid === editor.id
      ? null
      : {
          title: note ? `Moved · ${note}` : "Matchday moved",
          body: `${editor.display_name} moved the matchday to ${whenText(whenIso)} WIB. Still in?`,
          url: "/matchday",
          tag: "matchday",
        },
  );
}

/** Atomically moves a flag forward; returns true only for the caller that moved it (no double announcements). */
async function claim(kind: string, value: string): Promise<"claimed" | "seeded" | "done"> {
  const rows = (await db()`
    INSERT INTO ea_state (kind, data, fetched_at) VALUES (${kind}, ${JSON.stringify({ v: value, seeded: true })}::jsonb, now())
    ON CONFLICT (kind) DO NOTHING RETURNING kind`) as unknown[];
  if (rows.length) return "seeded"; // first ever run: remember where we are, don't announce the past
  const moved = (await db()`
    UPDATE ea_state SET data = ${JSON.stringify({ v: value })}::jsonb, fetched_at = now()
    WHERE kind = ${kind} AND data->>'v' IS DISTINCT FROM ${value} RETURNING kind`) as unknown[];
  return moved.length ? "claimed" : "done";
}

/** Like claim(), but the very first value counts as new (used for things that only ever happen going forward). */
async function claimFresh(kind: string, value: string) {
  const rows = (await db()`
    INSERT INTO ea_state (kind, data, fetched_at) VALUES (${kind}, ${JSON.stringify({ v: value })}::jsonb, now())
    ON CONFLICT (kind) DO UPDATE SET data = EXCLUDED.data, fetched_at = now()
    WHERE ea_state.data->>'v' IS DISTINCT FROM ${value}
    RETURNING kind`) as unknown[];
  return rows.length > 0;
}

/** Called after every EA sync: announces last week's POTW / Player of the Weak and finished-season awards once. */
export async function announcePending() {
  if (!vapid()) return;
  await ensureSchema();
  const out: string[] = [];

  // Weekly honours — for the most recently completed Mon–Sun week.
  const last = new Date(weekStart().getTime() - 7 * 86400000);
  const key = weekKey(last);
  if ((await claim("announced_week", key)) === "claimed") {
    const { potw, wpotw } = pickHonors(await rangeTable(last, weekStart()));
    const label = weekLabel(last);
    if (potw) {
      const stats = `${potw.avgRating.toFixed(1)} avg · ${potw.goals} G · ${potw.assists} A`;
      await notify((pid) => ({
        title: "🏆 Player of the Week",
        body: pid === potw.playerId ? `You're Player of the Week, ${potw.name}! ${stats} (${label}). Go flex it 👀` : `${potw.name} is Player of the Week (${label}) · ${stats}`,
        url: "/stats",
        tag: `potw-${key}`,
      }));
      out.push("potw");
    }
    if (wpotw) {
      await notify((pid) => ({
        title: "😴 Player of the Weak",
        body:
          pid === wpotw.playerId
            ? `Stamina depleted, ${wpotw.name}… you're Player of the Weak (${label}) · ${wpotw.avgRating.toFixed(1)} avg`
            : `Stamina depleted… ${wpotw.name} is Player of the Weak (${label}) · ${wpotw.avgRating.toFixed(1)} avg`,
        url: "/stats",
        tag: `weak-${key}`,
      }));
      out.push("weak");
    }
  }

  // Showdown voting — Monday from 12:00 WIB, once, only if clips were submitted.
  const w = windowState();
  const wibHour = new Date(Date.now() + 7 * 3600000).getUTCHours();
  if (w.votingKey && wibHour >= 12) {
    const counts = await clipCounts(w.votingKey);
    const total = counts.gotw + counts.notw;
    if (total > 0 && (await claimFresh("announced_vote", w.votingKey))) {
      const parts = [counts.gotw ? `${counts.gotw} goal${counts.gotw > 1 ? "s" : ""}` : "", counts.notw ? `${counts.notw} blunder${counts.notw > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
      await notify(() => ({
        title: "🗳️ Voting is open",
        body: `Goal of the Week & Nyunda of the Week · ${parts}. Closes tonight 23:59.`,
        url: "/showdown",
        tag: `vote-${w.votingKey}`,
      }));
      out.push("vote");
    }
  }

  // Showdown last call — Monday from 21:00 WIB, once, only to people who still have a category to vote in.
  if (w.votingKey && wibHour >= 21 && (await claimFresh("announced_vote_last", w.votingKey))) {
    const clips = (await db()`SELECT category, coalesce(featuring, submitted_by) AS submitted_by FROM clips WHERE week_key = ${w.votingKey}`) as { category: string; submitted_by: string }[];
    const votes = (await db()`SELECT category, voter_id FROM clip_votes WHERE week_key = ${w.votingKey}`) as { category: string; voter_id: string }[];
    if (clips.length) {
      await notify((pid) => {
        // a category counts only if it has a clip that isn't starring you
        const open = ["gotw", "notw"].filter((c) => clips.some((x) => x.category === c && x.submitted_by !== pid));
        const left = open.filter((c) => !votes.some((v) => v.category === c && v.voter_id === pid));
        if (!left.length) return null;
        const what = left.length === 2 ? "Goal and Nyunda of the Week" : left[0] === "gotw" ? "Goal of the Week" : "Nyunda of the Week";
        return { title: "Last chance to vote", body: `You haven't voted for ${what} yet. Voting closes at 23:59 WIB.`, url: "/showdown", tag: `vote-last-${w.votingKey}` };
      });
      out.push("vote_last");
    }
  }

  // Matchday recap — after the first sync that started after "Full time".
  const [pend] = (await db()`SELECT data FROM ea_state WHERE kind = 'recap_pending'`) as { data: { id: string; at: string } }[];
  if (pend && Date.now() - new Date(pend.data.at).getTime() >= 45_000) {
    const md = await matchdayById(pend.data.id);
    const r = md ? await matchdayRecap(md) : null;
    const stale = Date.now() - new Date(pend.data.at).getTime() > 20 * 60_000;
    // nothing synced yet? keep waiting for the next ingest (up to 20 min)
    const gone = r && (r.matches.length || stale) ? ((await db()`DELETE FROM ea_state WHERE kind = 'recap_pending' AND data->>'id' = ${pend.data.id} RETURNING kind`) as unknown[]) : [];
    if (md && r && gone.length) {
      if (r.matches.length) {
        const mvp = r.awards.mvp;
        const title = md.note?.trim() || "Matchday";
        const rec = `${r.record.W}W ${r.record.D}D ${r.record.L}L`;
        await notify((pid) => ({
          title: `📋 Matchday recap · ${title}`,
          body: mvp
            ? pid === mvp.playerId
              ? `${rec} · You're the MVP, ${mvp.name}! ${mvp.avgRating.toFixed(1)} avg in ${mvp.matches} MP`
              : `${rec} · MVP ${mvp.name} (${mvp.avgRating.toFixed(1)} avg · ${mvp.matches} MP)`
            : rec,
          url: "/matchday/history",
          tag: `recap-${md.id}`,
        }));
        out.push(`recap-${md.id}`);
      }
    }
  }

  // Season awards — once per finished EA season.
  const season = finishedSeasons()[0];
  if (season && (await claim("announced_season", String(season.n))) === "claimed") {
    const w = seasonWinners(await seasonTable(season, season.end));
    const awards = [
      w.pots && { who: w.pots, title: `👑 Player of ${season.name}`, other: `${w.pots.name} is Player of ${season.name} · ${w.pots.avgRating.toFixed(1)} avg`, me: `You're Player of ${season.name}, ${w.pots.name}! 👑` },
      w.boot && { who: w.boot, title: "⚽ Golden Boot", other: `${w.boot.name} wins the ${season.name} Golden Boot · ${w.boot.goals} goals`, me: `Golden Boot is yours, ${w.boot.name}! ${w.boot.goals} goals in ${season.name}` },
      w.assist && { who: w.assist, title: "🎯 Playmaker", other: `${w.assist.name} is ${season.name} Playmaker · ${w.assist.assists} assists`, me: `You're the ${season.name} Playmaker, ${w.assist.name}! ${w.assist.assists} assists` },
    ].filter(Boolean) as { who: { playerId: string | null }; title: string; other: string; me: string }[];
    for (const [i, a] of awards.entries()) {
      await notify((pid) => ({ title: a.title, body: pid === a.who.playerId ? a.me : a.other, url: "/stats", tag: `season-${season.n}-${i}` }));
    }
    out.push(`season-${season.n}`);
  }

  // Season Wrapped — personal, only for members who played that season.
  if (season && (await claim("announced_wrapped", String(season.n))) === "claimed") {
    const played = (await db()`
      SELECT DISTINCT p.id, p.slug, p.display_name FROM players p
      JOIN ea_match_players mp ON lower(mp.gamertag) = lower(p.ea_gamertag)
      JOIN ea_matches m USING (match_id)
      WHERE p.active AND m.played_at >= ${season.start.toISOString()} AND m.played_at < ${season.end.toISOString()}`) as {
      id: string;
      slug: string;
      display_name: string;
    }[];
    const who = new Map(played.map((p) => [p.id, p]));
    await notify((pid) => {
      const p = who.get(pid);
      return p
        ? { title: `🎁 Your ${season.name} Wrapped is ready`, body: `${p.display_name}, your season in one story. Tap to open.`, url: `/wrapped/${season.n}/${p.slug}`, tag: `wrapped-${season.n}` }
        : null;
    });
    out.push(`wrapped-${season.n}`);
  }
  return out;
}
