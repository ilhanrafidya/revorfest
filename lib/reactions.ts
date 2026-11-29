/** Reactions you attach to your Showdown vote. Shared by server + client. */
export const REACTIONS = [
  { key: "fire", label: "Fire", emoji: "🔥", color: "#FF7A1A" },
  { key: "wow", label: "No way", emoji: "😱", color: "#FFC53D" },
  { key: "lol", label: "LOL", emoji: "😂", color: "#FFD60A" },
  { key: "skull", label: "Dead", emoji: "💀", color: "#C7C7D1" },
  { key: "clap", label: "Respect", emoji: "👏", color: "#F2CF8A" },
] as const;
export type ReactionKey = (typeof REACTIONS)[number]["key"];
export const isReaction = (k: unknown): k is ReactionKey => REACTIONS.some((r) => r.key === k);
export const reactionColor = (k: string) => REACTIONS.find((r) => r.key === k)?.color ?? "#F5F5F7";
