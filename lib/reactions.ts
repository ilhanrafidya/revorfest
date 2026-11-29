/** Reactions you attach to your Showdown vote. Shared by server + client. */
export const REACTIONS = [
  { key: "fire", label: "Fire", color: "#FF7A1A" },
  { key: "wow", label: "No way", color: "#FFC53D" },
  { key: "lol", label: "LOL", color: "#FFD60A" },
  { key: "skull", label: "Dead", color: "#C7C7D1" },
  { key: "clap", label: "Respect", color: "#F2CF8A" },
] as const;
export type ReactionKey = (typeof REACTIONS)[number]["key"];
export const isReaction = (k: unknown): k is ReactionKey => REACTIONS.some((r) => r.key === k);
export const reactionColor = (k: string) => REACTIONS.find((r) => r.key === k)?.color ?? "#F5F5F7";
