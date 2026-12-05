import "server-only";
import { allAwards, seasonStats, type CardStats, type PlayerAwards } from "./awards";
import { avatarUrl, type PlayerCard } from "./players";
import { memberStats } from "./stats";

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
  gold: boolean;
};

export async function cardFor(p: PlayerCard, awardsMap?: Map<string, PlayerAwards>): Promise<CardData> {
  const [awards, season, m] = await Promise.all([
    awardsMap ? Promise.resolve(awardsMap) : allAwards(),
    seasonStats(p.ea_gamertag),
    memberStats(p.ea_gamertag).catch(() => null),
  ]);
  const career: CardStats | null = m
    ? { scope: "All-time", matches: m.gamesPlayed, goals: m.goals, assists: m.assists, motm: m.motm, winRate: m.winRate, rating: m.ratingAve || null }
    : null;
  const a = awards.get(p.id) ?? { potw: 0, weak: 0, potwWeeks: [], weakWeeks: [], season: [] };
  return {
    slug: p.slug,
    name: p.display_name,
    number: p.jersey_number,
    positions: [p.primary_position, ...p.secondary_positions],
    avatar: avatarUrl(p),
    stats: season,
    career,
    awards: a,
    gold: a.season.some((s) => s.kind === "pots"),
  };
}
