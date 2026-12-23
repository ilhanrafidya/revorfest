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

export const FOIL: Record<Finish, { cls: string; ink: string; ring: string }> = {
  default: { cls: "foil-kit", ink: "text-white", ring: "ring-white/70" },
  gold: { cls: "foil-gold", ink: "text-[#ffe9bd]", ring: "ring-[#ffe2a6]" },
  violet: { cls: "foil-violet", ink: "text-[#e6dcff]", ring: "ring-[#cdbdff]" },
  weak: { cls: "foil-weak", ink: "text-[#ffb4a8]", ring: "ring-[#b3a6a8]" },
};
const TONE = { violet: "text-violet-hi", gold: "text-gold", win: "text-win", sky: "text-[#8AB4FF]", red: "text-[#FF6B61]" };

/** A player's card in the roster: the same material as the 3D card that opens on their page. */
export function SquadCard({ p: raw }: { p: SquadPlayer }) {
  const p = hideResults(raw, useOpened());
  const f = FOIL[p.finish];
  const n = (k: string) => p.awards.season.filter((s) => s.kind === k).length;
  const badges = (
    [
      ["crown", "Player of the Season", n("pots"), "violet"],
      ["cleat", "Golden Boot", n("boot"), "violet"],
      ["assist", "Playmaker", n("assist"), "violet"],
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
      className={`foil ${f.cls} group flex h-full min-h-[272px] flex-col rounded-[24px] p-4 transition duration-300 active:scale-[0.97] md:min-h-[330px] md:p-5 md:hover:-translate-y-1`}
    >
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(0_0_0/0.58),rgb(0_0_0/0.12)_30%,rgb(0_0_0/0.30)_50%,rgb(0_0_0/0.80)_64%)]" />
      <span className="flex items-start justify-between">
        <span>
          <span className={`text-display block text-4xl tabular-nums md:text-5xl ${f.ink}`}>{p.number}</span>
          <span className="mt-1 block text-xs font-bold tracking-[0.1em] text-white/85">{p.positions[0]}</span>
        </span>
        {p.captain && (
          // armband-style "C", like the captain marker in-game
          <span title="Captain" aria-label="Captain" className="grid size-6 place-items-center rounded-[7px] bg-white text-[13px] font-extrabold leading-none text-black">
            C
          </span>
        )}
      </span>
      <PlayerAvatar name={p.name} src={p.avatar} className={`mx-auto mt-1 size-[92px] text-2xl shadow-[0_14px_30px_-8px_rgb(0_0_0/0.8)] ring-2 transition duration-500 group-hover:scale-[1.04] md:size-32 ${f.ring}`} />
      <span className="mt-auto block pt-3 text-center">
        <span className="block truncate text-lg font-bold tracking-tight md:text-xl">{p.name}</span>
        <span className="block truncate text-xs text-white/65">{p.finish === "violet" && p.champion ? `${p.champion} Champion` : p.positions.join(" · ")}</span>
        <span className="mt-2.5 flex min-h-5 flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          {badges.map(([icon, title, k, tone]) => (
            <span key={title} title={title} className={`flex items-center gap-0.5 text-[13px] font-semibold tabular-nums ${TONE[tone]}`}>
              <AwardIcon kind={icon} className="size-3.5" />
              {k}
            </span>
          ))}
        </span>
      </span>
      {p.me && <span aria-hidden className="absolute bottom-0 left-1/2 h-1 w-12 -translate-x-1/2 rounded-t-full bg-accent" />}
    </Link>
  );
}
