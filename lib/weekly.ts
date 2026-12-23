import "server-only";
import { lineFace } from "./card-face";
import { weekFromKey, weekLabel, type WeeklyLine } from "./honors";
import type { WeeklyWinner } from "@/components/weekly-reveal";

export function weeklyWinner(l: WeeklyLine | null, kind: "potw" | "wpotw", week: string): WeeklyWinner | null {
  if (!l) return null;
  return {
    face: lineFace(l, kind === "potw" ? "gold" : "weak", weekLabel(weekFromKey(week))),
    name: l.name,
    slug: l.slug,
    avatar: l.avatar,
    matches: l.matches,
    rating: l.avgRating.toFixed(1),
    goals: l.goals,
    assists: l.assists,
  };
}
