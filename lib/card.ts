import "server-only";
import { allAwards, seasonStats, type CardStats, type PlayerAwards } from "./awards";
import { avatarUrl, type PlayerCard } from "./players";
import { memberStats } from "./stats";
import { cardFinish, type Finish } from "./card-finish";
import { weekKey, weekStart } from "./honors";

export type CardData = {
  slug: string;
  name: string;
  number: number;
  positions: string[];
  avatar: string | null;
  /** this season (league + playoff from S3) */
  stats: CardStats;
  /** all-time in the club, from EA (null if EA has nothing) */
  career: CardStats | null;
  awards: PlayerAwards;
  /** what the card is made of right now */
  finish: Finish;
};

export async function cardFor(p: PlayerCard, awardsMap?: Map<string, PlayerAwards>): Promise<CardData> {
  const [map, season, m] = await Promise.all([
    awardsMap ? Promise.resolve(awardsMap) : allAwards(),
    seasonStats(p.ea_gamertag),
    memberStats(p.ea_gamertag).catch(() => null),
  ]);
  const career: CardStats | null = m
    ? { scope: "All-time", matches: m.gamesPlayed, goals: m.goals, assists: m.assists, motm: m.motm, winRate: m.winRate, rating: m.ratingAve || null }
    : null;
  const a = map.get(p.id) ?? { potw: 0, weak: 0, potwWeeks: [], weakWeeks: [], season: [] };
  const lastWeek = weekKey(new Date(weekStart().getTime() - 7 * 86400000));
  const latest = Math.max(0, ...[...map.values()].flatMap((x) => x.season.filter((s) => s.kind === "pots").map((s) => s.n)));
  return {
    slug: p.slug,
    name: p.display_name,
    number: p.jersey_number,
    positions: [p.primary_position, ...p.secondary_positions],
    avatar: avatarUrl(p),
    stats: season,
    career,
    awards: a,
    finish: cardFinish(a, lastWeek, latest),
  };
}
