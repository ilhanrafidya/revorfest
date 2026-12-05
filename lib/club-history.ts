import "server-only";
import { seasonWinners } from "./awards";
import { db, ensureSchema } from "./db";
import { seasonTable } from "./honors";
import { finishedSeasons, seasonAt } from "./seasons";
import { clubOverall, recordBetween } from "./stats";
import { currentDivision } from "./club-division";

/** EA's division field → in-game division (0 = Elite). Same mapping as the Home tiles. */
const toDiv = (d: number | null) => (d == null ? null : Math.min(Math.max(d - 1, 0), 5));

export type SeasonRow = {
  n: number;
  name: string;
  live: boolean;
  gp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  division: number | null;
  winners: { pots: string | null; boot: string | null; assist: string | null } | null;
};

/** Clubs are locked into their division when the playoffs start, so that's the "finished" division. */
async function finishedDivision(n: number, start: Date, end: Date) {
  const [manual] = (await db()`SELECT division FROM season_finish WHERE season = ${n}`) as { division: number }[];
  if (manual) return manual.division;
  const [first] = (await db()`SELECT min(played_at) AS at FROM ea_matches
    WHERE match_type = 'playoffMatch' AND played_at >= ${start.toISOString()} AND played_at < ${end.toISOString()}`) as { at: string | null }[];
  return divisionAt(first?.at ? new Date(first.at) : end);
}

async function divisionAt(end: Date) {
  const [r] = (await db()`SELECT division FROM club_history WHERE at < ${end.toISOString()} AND division IS NOT NULL ORDER BY at DESC LIMIT 1`) as {
    division: number | null;
  }[];
  return toDiv(r?.division ?? null);
}

/** One row per EA season (current first) from synced matches, plus EA's all-time totals. */
export async function clubSeasons() {
  await ensureSchema();
  const now = new Date();
  const o = await clubOverall();
  const nowDiv = await currentDivision(o);
  const current = seasonAt(now);
  const seasons = [current, ...finishedSeasons(now)];
  const rows: SeasonRow[] = await Promise.all(
    seasons.map(async (s) => {
      const live = s.n === current.n;
      const end = live ? now : s.end;
      const [rec, division, table] = await Promise.all([
        recordBetween(s.start, end),
        live ? Promise.resolve(nowDiv) : finishedDivision(s.n, s.start, s.end),
        live ? Promise.resolve(null) : seasonTable(s, s.end),
      ]);
      const win = table ? seasonWinners(table) : null;
      return {
        n: s.n,
        name: s.name,
        live,
        ...rec,
        division,
        winners: win ? { pots: win.pots?.name ?? null, boot: win.boot?.name ?? null, assist: win.assist?.name ?? null } : null,
      };
    }),
  );
  const allTime = o
    ? { gp: o.gamesPlayed, w: o.wins, d: o.ties, l: o.losses, gf: o.goals, ga: o.goalsAgainst, best: toDiv(o.bestDivision) }
    : null;
  return { rows: rows.filter((r) => r.gp > 0 || r.live), allTime };
}
