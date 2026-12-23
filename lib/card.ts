import "server-only";
import { allAwards, seasonStats, type CardStats, type PlayerAwards } from "./awards";
import { avatarUrl, type PlayerCard } from "./players";
import { memberStats } from "./stats";
import { cardFinish, type Finish } from "./card-finish";
import { weekKey, weekStart } from "./honors";
import { announced, weekSeal } from "./seals";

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
  /** a weekly finish is a result: until this seal is opened the card wears `resting` */
  seal: string | null;
  resting: Finish;
  /** the last season, while its winners may still be unopened */
  sealedSeason: number | null;
};

/** The finish, and what it falls back to while last week's result is sealed. */
export function finishOf(a: PlayerAwards, lastWeek: string, latest: number): Pick<CardData, "finish" | "seal" | "resting" | "sealedSeason"> {
  const finish = cardFinish(a, lastWeek, latest);
  const weekly = finish === "gold" || finish === "weak";
  return {
    finish,
    seal: weekly ? weekSeal(lastWeek, finish === "gold" ? "potw" : "wpotw") : null,
    resting: cardFinish({ ...a, potwWeeks: [], weakWeeks: [] }, lastWeek, latest),
    sealedSeason: latest > 0 && !announced(latest) ? latest : null,
  };
}

export async function cardFor(p: PlayerCard, awardsMap?: Map<string, PlayerAwards>): Promise<CardData> {
  const [map, season, m] = await Promise.all([
    awardsMap ? Promise.resolve(awardsMap) : allAwards(),
    seasonStats(p.ea_gamertag),
    memberStats(p.ea_gamertag).catch(() => null),
  ]);
  const career: CardStats | null = m
    ? { scope: "All-time", matches: m.gamesPlayed, goals: m.goals, assists: m.assists, motm: m.motm, winRate: m.winRate, rating: m.ratingAve || null }
    : null;
  const a = map.get(p.id) ?? { potw: 0, weak: 0, potwWeeks: [], weakWeeks: [], season: [], notes: {} };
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
    ...finishOf(a, lastWeek, latest),
  };
}
