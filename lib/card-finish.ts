/** Which material a player card is made of. Pure: safe on server and client. */
export type Finish = "default" | "gold" | "violet" | "weak";

type AwardsLike = {
  potwWeeks: string[];
  weakWeeks: string[];
  season: { kind: string; n: number }[];
};

/**
 * Weak last week (forced) > Player of the Week last week > reigning Player of the Season > club kit.
 * Weekly finishes last one week; the violet one until the next season is decided.
 */
export function cardFinish(a: AwardsLike, lastWeekKey: string, latestSeason: number): Finish {
  if (a.weakWeeks.includes(lastWeekKey)) return "weak";
  if (a.potwWeeks.includes(lastWeekKey)) return "gold";
  if (latestSeason > 0 && a.season.some((s) => s.kind === "pots" && s.n === latestSeason)) return "violet";
  return "default";
}

/** Text shown on the card for each finish. */
export const FINISH_LABEL: Record<Finish, { top: [string, string] | null; edition: string }> = {
  default: { top: null, edition: "REVORFEST" },
  gold: { top: ["PLAYER OF", "THE WEEK"], edition: "GOLD EDITION" },
  violet: { top: ["PLAYER OF", "THE SEASON"], edition: "CHAMPION EDITION" },
  weak: { top: ["PLAYER OF", "THE WEAK"], edition: "STAMINA DEPLETED" },
};
