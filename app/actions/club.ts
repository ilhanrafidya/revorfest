"use server";

import { revalidatePath } from "next/cache";
import { setDivision } from "@/lib/club-division";
import { currentPlayer } from "@/lib/session";
import { clubOverall } from "@/lib/stats";

/** Admin fix for the current division (0 = Elite … 5 = Div 5). */
export async function fixDivision(division: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await currentPlayer();
  if (!me || me.role !== "admin") return { ok: false, error: "Only the captain can change this." };
  if (!Number.isInteger(division) || division < 0 || division > 5) return { ok: false, error: "Pick a division." };
  await setDivision(division, await clubOverall(), `set by ${me.display_name}`);
  revalidatePath("/");
  revalidatePath("/stats");
  return { ok: true };
}
