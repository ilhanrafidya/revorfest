/** Ids of results that stay hidden until someone opens them. Pure: safe on server and client. */
export const weekSeal = (weekKey: string, kind: "potw" | "wpotw") => `w:${weekKey}:${kind}`;
export const seasonSeal = (n: number, key: string) => `s:${n}:${key}`;
/** Everyone already knew these winners when sealing was added, so only the ceremony hides them. */
export const announced = (season: number) => season <= 2;

type Awarded = { potw: number; weak: number; season: { kind: string; n: number }[] };
type Sealable<F extends string, A extends Awarded> = { finish: F; resting: F; seal: string | null; sealedSeason: number | null; awards: A };

/** A player as they looked before the results that haven't been opened yet. */
export function hideResults<F extends string, A extends Awarded, T extends Sealable<F, A>>(c: T, open: (id: string) => boolean): T {
  const week = !!c.seal && !open(c.seal);
  const season = c.sealedSeason;
  const lost = season == null ? [] : c.awards.season.filter((a) => a.n === season && !open(seasonSeal(season, a.kind)));
  if (!week && !lost.length) return c;
  const crown = lost.some((a) => a.kind === "pots");
  const gold = c.finish === "gold";
  return {
    ...c,
    finish: week ? (c.resting === "violet" && crown ? "default" : c.resting) : c.finish === "violet" && crown ? "default" : c.finish,
    awards: { ...c.awards, potw: c.awards.potw - (week && gold ? 1 : 0), weak: c.awards.weak - (week && !gold ? 1 : 0), season: c.awards.season.filter((a) => !lost.includes(a)) },
  } as T;
}
