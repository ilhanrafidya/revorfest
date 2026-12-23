"use client";

import Link from "next/link";
import type { Finish } from "@/lib/card-finish";
import { useOpened } from "@/lib/reveals";
import { hideResults } from "@/lib/seals";
import { PlayerAvatar } from "./player-avatar";
import { AwardIcon } from "./player-card";

export type SquadPlayer = {
  slug: string;
  name: string;
  number: number;
  positions: string[];
  avatar: string | null;
  captain: boolean;
  me: boolean;
  finish: Finish;
  resting: Finish;
  seal: string | null;
  sealedSeason: number | null;
  awards: { potw: number; weak: number; season: { kind: "pots" | "boot" | "assist"; n: number }[] };
  clips: { gotw: number; aotw: number; nyunda: number };
  /** "S2" for the reigning Player of the Season */
  champion: string | null;
};

/** Finish tints: only the number carries them, the tile itself stays dark. */
export const TINT: Record<Finish, { ghost: string; num: string; ring: string }> = {
  default: { ghost: "text-white/[0.05]", num: "text-accent", ring: "" },
  gold: { ghost: "bg-gradient-to-b from-[#F7E2B0]/45 via-[#DDB168]/25 to-transparent bg-clip-text text-transparent", num: "bg-gradient-to-b from-[#FFF1C9] to-[#C9973F] bg-clip-text text-transparent", ring: "ring-2 ring-gold/50" },
  violet: { ghost: "bg-gradient-to-b from-[#C4B5FD]/55 via-[#7C3AED]/15 to-transparent bg-clip-text text-transparent", num: "text-violet-hi", ring: "ring-2 ring-[#A78BFA]/60" },
  weak: { ghost: "text-depleted/[0.16]", num: "text-depleted", ring: "" },
};
const PILL = { solid: "bg-gradient-to-r from-[#C4B5FD] to-[#8B5CF6] text-[#1a0b3d]", boot: "bg-black text-boot ring-1 ring-inset ring-boot/45", play: "bg-play/15 text-play", gold: "bg-gold/15 text-gold", win: "bg-win/15 text-win", sky: "bg-[#8AB4FF]/15 text-[#8AB4FF]", red: "bg-depleted/15 text-[#FF6B61]" };

export function SquadCard({ p: raw }: { p: SquadPlayer }) {
  const p = hideResults(raw, useOpened());
  const champ = !!p.champion && p.awards.season.some((s) => s.kind === "pots");
  // the number says what last week was; being champion shows on the tile
  const tint = TINT[champ && p.finish === "default" ? "violet" : p.finish];
  const n = (k: string) => p.awards.season.filter((s) => s.kind === k).length;
  const badges = (
    [
      ["crown", "Player of the Season", n("pots"), "solid"],
      ["cleat", "Golden Boot", n("boot"), "boot"],
      ["assist", "Playmaker", n("assist"), "play"],
      ["trophy", "Player of the Week", p.awards.potw, "gold"],
      ["ball", "Goal of the Week", p.clips.gotw, "win"],
      ["pass", "Assist of the Week", p.clips.aotw, "sky"],
      ["sad", "Player of the Weak", p.awards.weak, "red"],
      ["banana", "Nyunda of the Week", p.clips.nyunda, "red"],
    ] as const
  ).filter((b) => b[2] > 0);
  return (
    <Link
      href={`/squad/${p.slug}`}
      className={`tile group block h-full p-4 transition hover:border-white/20 active:scale-[0.98] md:p-5 ${champ ? "!border-[#A78BFA]/45" : p.me ? "ring-1 ring-accent/40" : ""}`}
    >
      <span aria-hidden className={`text-display pointer-events-none absolute -right-2 -top-3 text-[6.5rem] md:text-[8rem] ${tint.ghost}`}>
        {p.number}
      </span>
      <span className="relative flex h-full flex-col gap-4">
        <PlayerAvatar name={p.name} src={p.avatar} className={`size-16 text-lg md:size-20 ${champ ? TINT.violet.ring : ""}`} />
        <span className="mt-auto block">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`text-sm font-bold tabular-nums ${p.finish === "default" || p.finish === "violet" ? "text-accent" : tint.num}`}>#{p.number}</span>
            {champ && <span className="whitespace-nowrap rounded-full bg-gradient-to-r from-[#C4B5FD] to-[#8B5CF6] px-2 py-0.5 text-[11px] font-semibold leading-4 text-[#1a0b3d]">{p.champion} Champion</span>}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-lg font-semibold tracking-tight">
            <span className="truncate">{p.name}</span>
            {p.captain && (
              // armband-style "C", like the captain marker in-game
              <span title="Captain" aria-label="Captain" className="grid size-[18px] shrink-0 place-items-center rounded-[5px] bg-gold text-[11px] font-extrabold leading-none text-[#2b1d03]">
                C
              </span>
            )}
          </span>
          <span className="mt-1 block truncate text-xs text-mute">{p.positions.join(" · ")}</span>
          {badges.length > 0 && (
            <span className="mt-2 flex flex-wrap gap-1">
              {badges.map(([icon, title, k, tone]) => (
                <span key={title} title={title} className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${PILL[tone]}`}>
                  <AwardIcon kind={icon} className="size-3" />
                  {k}
                </span>
              ))}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
