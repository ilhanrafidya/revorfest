// Shared (client + server) Awards Night types.
import type { CardFace } from "./three/card-texture";

export type Nominee = {
  name: string;
  slug: string | null;
  playerId: string | null;
  avatar: string | null;
  number: number | null;
  matches: number;
  value: string;
};

export type NightAward = {
  key: "weak" | "engine" | "motm" | "assist" | "boot" | "pots";
  title: string;
  tagline: string;
  color: string;
  unit: string;
  /** winner first */
  nominees: Nominee[];
  /** the winner's card */
  card: CardFace;
  /** what the entrance counts up to, if the award is a tally */
  count: number;
};
