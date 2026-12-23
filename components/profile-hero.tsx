"use client";

import { useOpened } from "@/lib/reveals";
import { hideResults } from "@/lib/seals";
import { PlayerAvatar } from "./player-avatar";
import { TINT, type SquadPlayer } from "./squad-card";
import { ViewCardButton } from "./view-card-button";

const LINE = { default: null, gold: "Player of the Week", violet: "Player of the Season", weak: "Player of the Weak" } as const;

/** The top of a player's page: the squad tile, opened up. */
export function ProfileHero({ p: raw, eaId, joined }: { p: Omit<SquadPlayer, "clips" | "me">; eaId: string; joined: string }) {
  const p = hideResults(raw, useOpened());
  const t = TINT[p.finish];
  return (
    <div className="tile p-6 md:p-10">
      <span aria-hidden className={`text-display pointer-events-none absolute -right-3 -top-6 select-none text-[12rem] md:text-[20rem] ${t.ghost}`}>
        {p.number}
      </span>
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:gap-9">
        <PlayerAvatar name={p.name} src={p.avatar} className={`size-28 text-4xl md:size-44 ${t.ring}`} />
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            <span className={`font-bold tabular-nums ${t.num}`}>#{p.number}</span>
            {LINE[p.finish] && <span className="ml-2 text-white/70">{LINE[p.finish]}</span>}
          </p>
          <h1 className="text-display mt-1 truncate pb-1 text-5xl md:text-7xl">{p.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[15px] font-semibold">
            {p.positions.map((x, i) => (
              <span key={x} className={i ? "text-mute" : ""}>
                {x}
              </span>
            ))}
            {p.captain && (
              <span title="Captain" aria-label="Captain" className="grid size-[18px] place-items-center rounded-[5px] bg-gold text-[11px] font-extrabold leading-none text-[#2b1d03]">
                C
              </span>
            )}
          </p>
          <p className="mt-2 text-sm text-mute">
            EA ID <span className="font-medium text-chalk">{eaId}</span> · Joined {joined}
          </p>
          <div className="mt-5">
            <ViewCardButton slug={p.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}
