"use client";

import Link from "next/link";
import type { Finish } from "@/lib/card-finish";
import { useOpened } from "@/lib/reveals";
import { hideResults } from "@/lib/seals";
import { Reveal } from "./motion-primitives";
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
const TONE = { solid: "text-[#C4B5FD]", boot: "text-boot", play: "text-play", gold: "text-gold", win: "text-win", sky: "text-[#8AB4FF]", red: "text-[#FF6B61]" };

function awardsOf(p: SquadPlayer) {
  const n = (k: string) => p.awards.season.filter((s) => s.kind === k).length;
  return (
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
}

/** The whole club: every player the same size, in shirt order. */
export function SquadGrid({ players }: { players: SquadPlayer[] }) {
  const opened = useOpened();
  return (
    <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-3 md:mt-14 md:gap-4 lg:grid-cols-4">
      {players.map((p, i) => (
        <Reveal key={p.slug} delay={Math.min(i * 0.04, 0.4)}>
          <SquadCard p={hideResults(p, opened)} />
        </Reveal>
      ))}
    </div>
  );
}

function SquadCard({ p }: { p: SquadPlayer }) {
  const champ = !!p.champion && p.awards.season.some((s) => s.kind === "pots");
  // the number tells the story: gold had the week, red slipped, violet is the reigning champion
  const finish = champ && p.finish === "default" ? "violet" : p.finish;
  const awards = awardsOf(p);
  const shown = awards.slice(0, 3);
  return (
    <Link
      href={`/squad/${p.slug}`}
      className={`tile group flex h-[196px] flex-col justify-between p-4 transition hover:border-white/20 active:scale-[0.98] md:h-[228px] md:p-5 ${champ ? "!border-[#A78BFA]/45" : ""}`}
    >
      <span aria-hidden className={`text-display pointer-events-none absolute right-3.5 top-3 text-[5.25rem] !leading-[0.82] tabular-nums md:right-5 md:top-4 md:text-[6.75rem] ${finish === "default" ? "text-white/[0.09]" : TINT[finish].ghost}`}>
        {p.number}
      </span>
      <PlayerAvatar name={p.name} src={p.avatar} className="relative size-14 text-base md:size-[72px]" />
      <span className="relative block">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[17px] font-semibold leading-tight tracking-tight md:text-lg">{p.name}</span>
          {p.captain && (
            // armband-style "C", like the captain marker in-game
            <span title="Captain" aria-label="Captain" className="grid size-[17px] shrink-0 place-items-center rounded-[5px] bg-gold text-[10.5px] font-extrabold leading-none text-[#2b1d03]">
              C
            </span>
          )}
          {p.me && <span className="shrink-0 text-[12px] font-medium text-mute">You</span>}
        </span>
        <span className="mt-1 block truncate text-xs text-mute">{p.positions.join(" · ")}</span>
        {/* always there, so every name sits on the same line */}
        <span className="mt-2.5 flex h-4 items-center gap-3">
          {shown.map(([icon, title, k, tone]) => (
            <span key={title} title={title} aria-label={`${title}: ${k}`} className={`flex items-center gap-1 text-[12px] font-semibold tabular-nums ${TONE[tone]}`}>
              <AwardIcon kind={icon} className="size-[15px]" />
              {k}
            </span>
          ))}
          {awards.length > shown.length && <span className="text-[12px] font-semibold text-mute">+{awards.length - shown.length}</span>}
        </span>
      </span>
    </Link>
  );
}
