import "server-only";
import { db, ensureSchema } from "./db";
import type { ClubOverall } from "./ea";
import { seasonAt } from "./seasons";

/**
 * In-game division right now (0 = Elite, 5 = Div 5).
 * EA's leaderboard division is frozen between seasons, so we keep an anchor ("Div 3 when promotions was 5")
 * and move it by the promotions / relegations EA reports since then.
 */
export async function currentDivision(o: ClubOverall | null): Promise<number | null> {
  await ensureSchema();
  const [a] = (await db()`SELECT id, division, promotions, relegations FROM division_anchor ORDER BY at DESC, id DESC LIMIT 1`) as {
    id: number;
    division: number;
    promotions: number;
    relegations: number | null;
  }[];
  if (!a) return null;
  if (!o || o.promotions == null) return a.division;
  const releg = o.relegations ?? 0;
  if (a.relegations == null) {
    // first read after seeding: pin the relegation count the anchor was taken at
    await db()`UPDATE division_anchor SET relegations = ${releg} WHERE id = ${a.id} AND relegations IS NULL`;
    a.relegations = releg;
  }
  const d = a.division - (o.promotions - a.promotions) + (releg - a.relegations);
  return Math.min(Math.max(d, 0), 5);
}

/** Admin correction ("we're actually in Div 4") — becomes the new anchor. */
export async function setDivision(division: number, o: ClubOverall | null, note: string) {
  await ensureSchema();
  await db()`INSERT INTO division_anchor (division, promotions, relegations, note)
             VALUES (${division}, ${o?.promotions ?? 0}, ${o?.relegations ?? 0}, ${note})`;
}

/** Clubs are locked into their division when the playoffs start: remember it as the season's finish. */
export async function lockSeasonFinish(o: ClubOverall | null) {
  const s = seasonAt();
  const [p] = (await db()`SELECT 1 AS x FROM ea_matches WHERE match_type = 'playoffMatch'
                          AND played_at >= ${s.start.toISOString()} AND played_at < ${s.end.toISOString()} LIMIT 1`) as { x: number }[];
  if (!p) return;
  const d = await currentDivision(o);
  if (d == null) return;
  await db()`INSERT INTO season_finish (season, division, note) VALUES (${s.n}, ${d}, 'locked at playoffs') ON CONFLICT (season) DO NOTHING`;
}
