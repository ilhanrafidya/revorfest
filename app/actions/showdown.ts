"use server";

import { revalidatePath } from "next/cache";
import { db, ensureSchema } from "@/lib/db";
import { currentPlayer } from "@/lib/session";
import { parseClipUrl } from "@/lib/clip-url";
import { windowState } from "@/lib/clips";
import { deleteStored } from "@/lib/clip-storage";
import { isReaction } from "@/lib/reactions";

type Result = { ok: true } | { ok: false; error: string };

const MAX_PER_WEEK = 3;

export async function submitClip(category: string, url: string, caption: string, featuring: string, assist = "", toVoting = false): Promise<Result> {
  const me = await currentPlayer();
  if (!me) return { ok: false, error: "Log in to submit a clip." };
  if (category !== "gotw" && category !== "notw") return { ok: false, error: "Pick a category." };
  const w = windowState();
  const parsed = parseClipUrl(url);
  if (!parsed) {
    return {
      ok: false,
      error: "Paste a full YouTube, Streamable or TikTok link (for TikTok short links, open it first and copy the full URL).",
    };
  }
  await ensureSchema();
  const sql = db();
  const into = toVoting && me.role === "admin" && w.votingKey ? w.votingKey : null;
  const key = into ?? w.key;
  const [{ n }] = (await sql`SELECT count(*)::int AS n FROM clips WHERE week_key = ${key} AND category = ${category} AND submitted_by = ${me.id}`) as { n: number }[];
  if (!into && n >= MAX_PER_WEEK) return { ok: false, error: `Max ${MAX_PER_WEEK} clips per category per week.` };
  const feat = /^[0-9a-f-]{36}$/i.test(featuring) ? featuring : null;
  if (!feat) return { ok: false, error: "Pick who it's dedicated to — they get the award if it wins." };
  const ast = category === "gotw" && /^[0-9a-f-]{36}$/i.test(assist) && assist !== feat ? assist : null;
  await sql`INSERT INTO clips (week_key, category, submitted_by, featuring, assisted_by, url, provider, embed_id, caption)
            VALUES (${key}, ${category}, ${me.id}, ${feat}, ${ast}, ${url.trim()}, ${parsed.provider}, ${parsed.id}, ${caption.trim().slice(0, 120) || null})`;
  revalidatePath("/showdown");
  revalidatePath("/");
  return { ok: true };
}

export async function voteClip(clipId: string, reaction: string | null = null): Promise<Result> {
  const me = await currentPlayer();
  if (!me) return { ok: false, error: "Log in to vote." };
  const sql = db();
  const [clip] = (await sql`SELECT id, week_key, category, submitted_by, featuring FROM clips WHERE id = ${clipId}`) as {
    id: string;
    week_key: string;
    category: string;
    submitted_by: string;
    featuring: string | null;
  }[];
  if (!clip) return { ok: false, error: "Clip not found." };
  const w = windowState();
  if (!w.votingKey || clip.week_key !== w.votingKey) return { ok: false, error: "Voting only happens on Monday, for last week's clips." };
  // uploading someone else's clip is fine (PC players record through a mate) — you just can't vote for your own moment
  if ((clip.featuring ?? clip.submitted_by) === me.id) return { ok: false, error: "You can't vote for your own goal." };
  const r = isReaction(reaction) ? reaction : null;
  await ensureSchema();
  await sql`INSERT INTO clip_votes (week_key, category, voter_id, clip_id, reaction) VALUES (${clip.week_key}, ${clip.category}, ${me.id}, ${clip.id}, ${r})
            ON CONFLICT (week_key, category, voter_id) DO UPDATE SET clip_id = excluded.clip_id, reaction = excluded.reaction, created_at = now()`;
  revalidatePath("/showdown");
  return { ok: true };
}

export async function removeClip(clipId: string): Promise<Result> {
  const me = await currentPlayer();
  if (!me) return { ok: false, error: "Log in first." };
  const sql = db();
  const gone = (me.role === "admin"
    ? await sql`DELETE FROM clips WHERE id = ${clipId} RETURNING provider, url, embed_id`
    : await sql`DELETE FROM clips WHERE id = ${clipId} AND submitted_by = ${me.id} AND week_key = ${windowState().key} RETURNING provider, url, embed_id`) as {
    provider: string;
    url: string;
    embed_id: string;
  }[];
  if (gone[0]?.provider === "upload") await deleteStored([gone[0].url, gone[0].embed_id]);
  revalidatePath("/showdown");
  return { ok: true };
}

/** The submitter (or an admin) can add / change the assist on a Goal of the Week clip — until voting closes. */
export async function setClipAssist(clipId: string, assist: string): Promise<Result> {
  const me = await currentPlayer();
  if (!me) return { ok: false, error: "Log in first." };
  await ensureSchema();
  const sql = db();
  const [clip] = (await sql`SELECT submitted_by, featuring, category, week_key FROM clips WHERE id = ${clipId}`) as {
    submitted_by: string;
    featuring: string | null;
    category: string;
    week_key: string;
  }[];
  if (!clip || clip.category !== "gotw") return { ok: false, error: "Clip not found." };
  if (clip.submitted_by !== me.id && me.role !== "admin") return { ok: false, error: "Only whoever submitted it can change this." };
  const w = windowState();
  if (me.role !== "admin" && clip.week_key !== w.key && clip.week_key !== w.votingKey) return { ok: false, error: "This week is closed." };
  const ast = /^[0-9a-f-]{36}$/i.test(assist) && assist !== clip.featuring ? assist : null;
  await sql`UPDATE clips SET assisted_by = ${ast} WHERE id = ${clipId}`;
  revalidatePath("/showdown");
  revalidatePath("/");
  return { ok: true };
}

/** Takes back your vote in that clip's category (voting day only). */
export async function unvoteClip(clipId: string): Promise<Result> {
  const me = await currentPlayer();
  if (!me) return { ok: false, error: "Log in first." };
  const w = windowState();
  if (!w.votingKey) return { ok: false, error: "Voting is closed." };
  await db()`DELETE FROM clip_votes WHERE clip_id = ${clipId} AND voter_id = ${me.id} AND week_key = ${w.votingKey}`;
  revalidatePath("/showdown");
  revalidatePath("/");
  return { ok: true };
}
