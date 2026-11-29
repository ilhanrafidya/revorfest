/** Reactions you attach to your Showdown vote. Shared by server + client. */
export const REACTIONS = [
  { key: "fire", label: "Fire" },
  { key: "wow", label: "No way" },
  { key: "lol", label: "LOL" },
  { key: "skull", label: "Dead" },
  { key: "clap", label: "Respect" },
] as const;
export type ReactionKey = (typeof REACTIONS)[number]["key"];
export const isReaction = (k: unknown): k is ReactionKey => REACTIONS.some((r) => r.key === k);
