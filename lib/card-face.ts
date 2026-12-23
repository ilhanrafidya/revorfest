import type { Finish } from "./card-finish";
import type { CardFace } from "./three/card-texture";

type S = { scope: string; matches: number; goals: number; assists: number; motm: number; winRate: number | null; rating: number | null };
type Data = {
  name: string;
  number: number;
  positions: string[];
  stats: S;
  finish: Finish;
  awards: { potw: number; weak: number; season: { kind: "pots" | "boot" | "assist"; season: string; value: number }[] };
};
const SHORT = { pots: ["crown", "POTS"], boot: ["cleat", "Boot"], assist: ["assist", "Playmaker"] } as const;

/** What a card prints. Shared by the flat card and the 3D one, so they always agree. */
export function cardFace(c: Data): CardFace {
  const s = c.stats;
  const titles = c.awards.season.filter((a) => a.kind === "pots");
  return {
    name: c.name,
    number: c.number,
    positions: c.positions,
    finish: c.finish,
    scope: s.scope,
    rating: s.rating ? s.rating.toFixed(1) : "—",
    stats: [
      ["MP", String(s.matches)],
      ["GOL", String(s.goals)],
      ["AST", String(s.assists)],
      ["MOTM", String(s.motm)],
      ["WIN", s.winRate != null ? `${s.winRate}%` : "—"],
      ["G+A/MP", s.matches ? ((s.goals + s.assists) / s.matches).toFixed(1) : "—"],
    ],
    badges: [
      ...c.awards.season.map((a) => ({ icon: SHORT[a.kind][0] as string, text: `${SHORT[a.kind][1]} ${a.season.replace("Season ", "S")}`, tone: ({ pots: "violet", boot: "boot", assist: "teal" } as const)[a.kind] })),
      ...(c.awards.potw ? [{ icon: "trophy", text: `POTW ×${c.awards.potw}`, tone: "gold" as const }] : []),
      ...(c.awards.weak ? [{ icon: "sad", text: `Weak ×${c.awards.weak}`, tone: "red" as const }] : []),
    ],
    season: c.finish === "violet" ? titles[titles.length - 1]?.season : undefined,
  };
}

type Line = { name: string; number: number | null; role: "gk" | "def" | "mid" | "att"; matches: number; goals: number; assists: number; motm: number; tackles: number; saves: number; avgRating: number };
const ROLE = { gk: "GK", def: "DEF", mid: "MID", att: "ATT" } as const;

/** A card for one week or one season, from its stat line (weekly honours, Awards Night). */
export function lineFace(l: Line, finish: Finish, scope: string): CardFace {
  return {
    name: l.name,
    number: l.number ?? 0,
    positions: [ROLE[l.role]],
    finish,
    scope,
    rating: l.avgRating.toFixed(1),
    stats: [
      ["MP", String(l.matches)],
      ["GOL", String(l.goals)],
      ["AST", String(l.assists)],
      ["MOTM", String(l.motm)],
      l.role === "gk" ? ["SAVES", String(l.saves)] : ["TKL", String(l.tackles)],
      ["G+A/MP", l.matches ? ((l.goals + l.assists) / l.matches).toFixed(1) : "—"],
    ],
    badges: [],
  };
}
